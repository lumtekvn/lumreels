// Báo trước chi phí + thời gian TRƯỚC khi bấm dựng (UI màn tạo, REST /api/estimate, MCP estimate_video / create_video).
// Ước, không hứa: luôn trả khoảng [thấp, cao].
//  - Token / tiền theo nhà cung cấp AI đang chọn: Claude API → $ theo bảng giá (config.PRICES); nhà khác → $ theo giá người dùng nhập,
//    không nhập thì "không rõ giá"; máy chủ trên máy (Ollama, LM Studio) → 0; Claude Code → "trong gói" (không trừ tiền API);
//    Agent ngoài → app không gọi AI.
//  - Thời gian: dựa trên lịch sử job đã xong trên CHÍNH máy này (job.timing, job cũ thì đọc mốc trong log.txt); chưa có thì số mặc định
//    đo trên máy CPU không GPU rời (12/2026).
// Không đọc / trả khoá API ra ngoài: chỉ dùng nhãn, model, giá, cờ "local" của providerConfig().
import fs from 'node:fs';
import path from 'node:path';
import { config, PRICES, resolveModel } from './config.mjs';
import { buildPrompt, normGuidanceLang } from './prompt.mjs';
import { providerConfig } from './llm.mjs';
import { resolveTemplate } from '../packs/registry.mjs';
import { normRatio } from '../engine/ratio.mjs';
import { planSegments } from '../engine/segments.mjs';
import { listJobs, jobDir, refSheetPath, resolveMode, parseDuration, parseTemplateIds, MAX_BATCH } from './jobs.mjs';

// ---- hằng số ước (giải thích trong cost-resume.md) ----
const CHARS_PER_TOKEN = 3;          // PROMPT.md trộn Việt + Anh + mã: ~3 ký tự / token
const IMG_TOKENS = 1600;            // 1 ảnh lưới 4×4 (≈ 1,15 MP) theo cách tính ảnh của Anthropic
const HTML_CHARS = (D) => 18000 + 550 * D; // đo từ job thật: 8s ≈ 22k ký tự, 40s ≈ 30k, 96s ≈ 72k
const HTML_CHARS_PER_TOKEN = 3.2;
const API_NOTE_TOKENS = 200;
const GEN_MAX_TOKENS = 64000;       // api.mjs xin tối đa 64000 token ra mỗi lượt
const RENDER_OVERHEAD_S = 12;       // khởi động HyperFrames mỗi lượt render
const SEG_OVERHEAD_S = 12;          // mỗi đoạn thêm (render theo cảnh) tốn thêm 1 lần khởi động
const DEFAULT_RENDER_PER_S = 2.6;   // giây render / giây video (CPU, 1080×1920)
const DEFAULT_PREVIEW_S = 12;
const DEFAULT_GEN = { claude: [240, 600], api: [60, 240] };
const HISTORY_MAX = 40;

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r5 = (x) => Math.max(5, Math.round(x / 5) * 5);

/** Mốc trạng thái trong log.txt ("[HH:MM:SS] trạng thái → rendering") → giây, cho job cũ chưa có job.timing. */
function timingFromLog(id) {
  let lines;
  try { lines = fs.readFileSync(path.join(jobDir(id), 'log.txt'), 'utf8').split('\n'); } catch { return null; }
  const at = (st) => {
    const l = lines.find((x) => x.includes('trạng thái → ' + st));
    const m = l && /^\[(\d\d):(\d\d):(\d\d)\]/.exec(l);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
  };
  const d = (a, b) => (a === null || b === null ? null : (b - a + 86400) % 86400);
  const g = at('generating'), pv = at('previewing'), r = at('rendering'), dn = at('done');
  return { genS: d(g, pv), previewS: d(pv, r), renderS: d(r, dn) };
}

let histCache = null;
/** Lịch sử máy này: { render: [{D, s}], preview: [s], gen: {claude: [s], api: [s]} } — từ tối đa 40 job xong gần nhất, nhớ 30 giây. */
export function machineHistory({ fresh = false } = {}) {
  if (!fresh && histCache && Date.now() - histCache.at < 30_000) return histCache.h;
  const h = { render: [], preview: [], gen: { claude: [], api: [] } };
  for (const j of listJobs().filter((x) => x.status === 'done').slice(0, HISTORY_MAX)) {
    const t = j.timing && j.timing.renderS !== undefined ? j.timing : timingFromLog(j.id);
    if (!t) continue;
    if (t.renderS > 0 && !t.resumed && j.durationS > 0) h.render.push({ D: j.durationS, s: t.renderS });
    if (t.previewS > 0) h.preview.push(t.previewS);
    const eng = j.timing?.engine || j.engine;
    if (t.genS > 0 && h.gen[eng]) h.gen[eng].push(t.genS);
  }
  histCache = { at: Date.now(), h };
  return h;
}

/** Thời gian render ước cho video D giây, nSeg đoạn: [lo, hi] giây + nguồn số. */
export function renderEta(D, { nSeg = 1, heavy = false, history = machineHistory() } = {}) {
  const rates = history.render.map((x) => Math.max(0.3, (x.s - RENDER_OVERHEAD_S) / x.D)).filter(Number.isFinite);
  const basis = rates.length >= 2 ? 'history' : 'default';
  const perS = basis === 'history' ? Math.min(30, median(rates)) : DEFAULT_RENDER_PER_S;
  const pv = median(history.preview) ?? DEFAULT_PREVIEW_S;
  const mid = pv + RENDER_OVERHEAD_S + perS * D + (nSeg - 1) * SEG_OVERHEAD_S;
  return { s: [r5(mid * 0.75), r5(mid * (heavy ? 2.5 : 1.6))], basis, samples: rates.length, perS: +perS.toFixed(2) };
}

/** Thời gian AI viết cảnh: [lo, hi] giây theo engine (claude | api). manual → null (agent ngoài tự làm). */
export function generateEta(engine, D, { history = machineHistory() } = {}) {
  if (engine !== 'claude' && engine !== 'api') return null;
  const xs = history.gen[engine] || [];
  const extra = Math.max(0, D - 30) * 3; // video dài: AI viết nhiều cảnh hơn
  if (xs.length >= 2) { const m = median(xs); return { s: [r5(m * 0.7), r5(m * 1.4 + extra)], basis: 'history', samples: xs.length }; }
  const [lo, hi] = DEFAULT_GEN[engine];
  return { s: [lo, r5(hi + extra)], basis: 'default', samples: xs.length };
}

/** Token dự kiến của chế độ API (api.mjs): 1 lượt viết cảnh + (tuỳ) 1 lượt sửa lỗi kiểm tĩnh + tối đa REVIEW_ROUNDS lượt duyệt bằng ảnh. */
export function apiTokens({ promptTokens, D, scenes, hasRef, vision = true, rounds = config.maxReviewRounds(), maxOut = GEN_MAX_TOKENS }) {
  const H = Math.min(maxOut, Math.round(HTML_CHARS(D) / HTML_CHARS_PER_TOKEN));
  const B = 800 + 150 * scenes;
  const refImg = hasRef && vision ? IMG_TOKENS : 0;
  const gen = { in: promptTokens + API_NOTE_TOKENS + refImg, out: Math.min(maxOut, H + B) };
  const fix = { in: promptTokens + API_NOTE_TOKENS + H, out: Math.min(maxOut, H + B) };
  const reviewIn = promptTokens + H + 400 + (vision ? IMG_TOKENS + refImg : 0);
  const reviewOk = { in: reviewIn, out: 600 };
  const reviewFix = { in: reviewIn, out: Math.min(maxOut, H + 600) };
  // thấp: viết 1 lần + duyệt vòng 1 nói OK. cao: viết + sửa lỗi kiểm tĩnh + mọi vòng duyệt đều trả bản sửa.
  const low = { gen: [gen], review: rounds > 0 ? [reviewOk] : [] };
  const high = { gen: [gen, fix], review: Array.from({ length: rounds }, () => reviewFix) };
  return { low, high, htmlTokens: H };
}

const sumTok = (calls) => calls.reduce((a, c) => ({ in: a.in + c.in, out: a.out + c.out }), { in: 0, out: 0 });

/** $ của 1 kịch bản gọi (gen + review) theo giá: {in,out} USD / 1 triệu token. */
function usdOf(plan, genPrice, reviewPrice) {
  const g = sumTok(plan.gen), r = sumTok(plan.review);
  return (g.in * genPrice.in + g.out * genPrice.out + r.in * reviewPrice.in + r.out * reviewPrice.out) / 1e6;
}

/** Chuẩn hoá đầu vào giống createJob (không tạo job). Sai → ném lỗi như createJob. */
function normInput(input) {
  const raw = String(input.templateId || '').trim();
  const t = resolveTemplate(raw);
  if (!t) throw new Error(`Không có mẫu ${raw}`);
  if (!t.file) throw new Error(`Mẫu ${t.ref} chưa có guidance`);
  const durationS = parseDuration(input.durationS);
  const aspect = normRatio(input.aspect ?? input.ratio);
  const mode = input.mode === 'agent' ? 'manual' : (input.mode || 'auto');
  if (!['auto', 'api', 'claude', 'manual'].includes(mode)) throw new Error(`Chế độ không hợp lệ: ${mode} (auto|api|claude|manual|agent)`);
  const model = resolveModel(input.model, t.meta.technique);
  const hasRef = t.source === 'builtin' && fs.existsSync(refSheetPath(t.ref));
  return { t, durationS, aspect, mode, model, hasRef, content: String(input.content || '').trim(), guidanceLang: normGuidanceLang(input.guidanceLang) };
}

/** Số token của PROMPT.md mà job này sẽ có (dựng prompt thật, không ghi file). */
function promptTokensFor(n) {
  const fake = {
    id: 'estimate', templateId: n.t.ref, templateTitle: n.t.meta.name, templateSource: n.t.source, content: n.content || 'x'.repeat(200),
    durationS: n.durationS, aspect: n.aspect, hasRef: n.hasRef, audio: { music: 'auto', voice: 'auto', sfx: true }, guidanceLang: n.guidanceLang, model: n.model,
  };
  try { return Math.round(buildPrompt(fake).length / CHARS_PER_TOKEN); } catch { return 15000; }
}

/**
 * Ước 1 video. input như createJob: {templateId, content, durationS, aspect|ratio, mode, model, guidanceLang}.
 * Trả {
 *   engine: api|claude|manual, provider:{id,label,local}, models:{gen,review}|null, durationS, aspect, scenes, segments,
 *   tokens: {input:[lo,hi], output:[lo,hi], rough?:true} | null,
 *   cost: {kind: usd|free|subscription|unknown|agent, usd:[lo,hi]|null},
 *   time: {generateS:[lo,hi]|null, renderS:[lo,hi], totalS:[lo,hi], basis:{generate,render}, samples:{generate,render}},
 *   summary: chuỗi tiếng Việt 1 dòng (cho MCP / CLI)
 * }
 */
export function estimateJob(input, { history = machineHistory() } = {}) {
  const n = normInput(input);
  const D = n.durationS;
  const engine = resolveMode(n.mode);
  const scenes = D > 12 ? Math.max(2, Math.round(D / 8)) : 1;
  // cảnh dự kiến (AI chia đều ~8s/cảnh) → số đoạn render
  const fakeBrief = scenes > 1 ? { scenes: Array.from({ length: scenes }, (_, k) => ({ from: (k * D) / scenes, to: ((k + 1) * D) / scenes })) } : null;
  const segments = Math.max(1, planSegments({ duration: D, brief: fakeBrief }).length);
  const heavy = (n.t.meta.technique || []).some((x) => /three|webgl|shader/i.test(String(x)));
  const cfg = providerConfig();
  const provider = { id: cfg.id, label: cfg.label, local: !!cfg.local };

  let tokens = null, cost, models = null;
  const P = promptTokensFor(n);
  if (engine === 'api') {
    const official = cfg.kind === 'anthropic';
    models = official ? { gen: n.model.id, review: config.reviewModel() } : { gen: cfg.models.gen, review: cfg.models.review };
    const plan = apiTokens({ promptTokens: P, D, scenes, hasRef: n.hasRef, vision: official || cfg.vision !== false, maxOut: Math.min(GEN_MAX_TOKENS, cfg.maxTokens || GEN_MAX_TOKENS) });
    const lo = { g: sumTok(plan.low.gen), r: sumTok(plan.low.review) }, hi = { g: sumTok(plan.high.gen), r: sumTok(plan.high.review) };
    tokens = { input: [lo.g.in + lo.r.in, hi.g.in + hi.r.in], output: [lo.g.out + lo.r.out, hi.g.out + hi.r.out] };
    if (official) {
      const gp = PRICES[models.gen] || PRICES['claude-opus-5-5'], rp = PRICES[models.review] || PRICES['claude-opus-5-5'];
      cost = { kind: 'usd', usd: [usdOf(plan.low, gp, rp), usdOf(plan.high, gp, rp)].map((x) => +x.toFixed(4)) };
    } else if (cfg.local) cost = { kind: 'free', usd: [0, 0] };
    else if (cfg.price) cost = { kind: 'usd', usd: [usdOf(plan.low, cfg.price, cfg.price), usdOf(plan.high, cfg.price, cfg.price)].map((x) => +x.toFixed(4)) };
    else cost = { kind: 'unknown', usd: null };
  } else if (engine === 'claude') {
    // Claude Code chạy bằng gói đăng ký (claude.mjs bỏ ANTHROPIC_API_KEY khỏi môi trường): không trừ tiền API.
    // Token chỉ để hình dung mức dùng gói: agent đọc thêm file, chạy preview, xem ảnh nên khoảng rất rộng.
    const H = Math.round(HTML_CHARS(D) / HTML_CHARS_PER_TOKEN);
    tokens = { input: [P + H, 3 * (P + H) + 4 * IMG_TOKENS], output: [H, Math.round(2.5 * H)], rough: true };
    cost = { kind: 'subscription', usd: null };
    models = { gen: n.model.alias, review: null };
  } else cost = { kind: 'agent', usd: null };

  const gen = generateEta(engine, D, { history });
  const ren = renderEta(D, { nSeg: segments, heavy, history });
  const totalS = [ren.s[0] + (gen?.s[0] || 0), ren.s[1] + (gen?.s[1] || 0)];
  const est = {
    templateId: n.t.ref, engine, provider, models, durationS: D, aspect: n.aspect, scenes, segments,
    tokens, cost,
    time: { generateS: gen?.s || null, renderS: ren.s, totalS, basis: { generate: gen?.basis || null, render: ren.basis }, samples: { generate: gen?.samples || 0, render: ren.samples } },
  };
  est.summary = summaryVi(est);
  return est;
}

/** Giá + thời gian của lượt AI viết lại cảnh cho 1 job đã có (nút "Sửa cảnh bằng AI"). Lỗi (mẫu đã gỡ…) → null. */
export function estimateForJob(job) {
  try {
    const e = estimateJob({ templateId: job.templateId, content: job.content, durationS: job.durationS, aspect: job.aspect, mode: job.mode, model: job.model?.choice, guidanceLang: job.guidanceLang });
    return { cost: e.cost, totalS: e.time.totalS, summary: e.summary };
  } catch { return null; }
}

/** Nhiều mẫu (lô): ước từng job + tổng (hàng đợi chạy lần lượt nên thời gian cộng dồn). */
export function estimateJobs(input) {
  const ids = parseTemplateIds(input.templateIds ?? input.templateId);
  if (!ids.length) throw new Error('Thiếu templateId');
  if (ids.length > MAX_BATCH) throw new Error(`Tối đa ${MAX_BATCH} mẫu mỗi lô`);
  const history = machineHistory();
  const jobs = ids.map((templateId) => estimateJob({ ...input, templateId }, { history }));
  if (jobs.length === 1) return { ...jobs[0], count: 1, queueAhead: queueAhead() };
  const add = (k, sub) => jobs.reduce((a, j) => (j[k]?.[sub] ? [a[0] + j[k][sub][0], a[1] + j[k][sub][1]] : a), [0, 0]);
  const kinds = [...new Set(jobs.map((j) => j.cost.kind))];
  const total = {
    count: jobs.length,
    tokens: jobs.some((j) => j.tokens) ? { input: add('tokens', 'input'), output: add('tokens', 'output'), rough: jobs.some((j) => j.tokens?.rough) } : null,
    cost: kinds.length === 1 && kinds[0] === 'usd' ? { kind: 'usd', usd: add('cost', 'usd').map((x) => +x.toFixed(4)) } : { kind: kinds.length === 1 ? kinds[0] : 'mixed', usd: null },
    time: { totalS: add('time', 'totalS') },
  };
  return { count: jobs.length, jobs, total, queueAhead: queueAhead(), summary: `${jobs.length} video, chạy lần lượt: ${fmtRange(total.time.totalS)}. ${costVi(total.cost)}` };
}

/** Số job đang chạy / chờ trước (hàng đợi chạy từng job một). */
export function queueAhead() {
  return listJobs().filter((j) => ['queued', 'generating', 'previewing', 'rendering'].includes(j.status)).length;
}

const fmtS = (s) => (s < 90 ? `${s} giây` : `${Math.round(s / 60)} phút`);
export const fmtRange = ([a, b]) => (a === b ? fmtS(a) : `${fmtS(a)}–${fmtS(b)}`);
const fmtTok = (x) => (x >= 1000 ? `${Math.round(x / 1000)}k` : String(x));
const fmtUsd = (x) => (x < 0.01 ? '<$0.01' : `$${x.toFixed(2)}`);
function costVi(c) {
  switch (c.kind) {
    case 'usd': return `Tiền AI: ${fmtUsd(c.usd[0])}–${fmtUsd(c.usd[1])}.`;
    case 'free': return 'Tiền AI: 0 đồng (model chạy trên máy).';
    case 'subscription': return 'Tiền AI: trong gói Claude Code, không trừ tiền API.';
    case 'unknown': return 'Tiền AI: không rõ (chưa nhập giá của nhà cung cấp trong Kiểm tra máy).';
    case 'agent': return 'Tiền AI: app không gọi AI, agent của bạn tự viết cảnh.';
    default: return 'Tiền AI: tuỳ từng mẫu.';
  }
}
function summaryVi(e) {
  const tok = e.tokens ? ` Token ${e.tokens.rough ? 'ước thô ' : ''}vào ${fmtTok(e.tokens.input[0])}–${fmtTok(e.tokens.input[1])}, ra ${fmtTok(e.tokens.output[0])}–${fmtTok(e.tokens.output[1])}.` : '';
  const gen = e.time.generateS ? `AI viết cảnh ${fmtRange(e.time.generateS)}, ` : '';
  return `${e.scenes} cảnh, ${e.durationS}s. ${costVi(e.cost)}${tok} Thời gian: ${gen}render ${fmtRange(e.time.renderS)}${e.time.basis.render === 'history' ? ' (theo các video đã dựng trên máy này)' : ' (số mặc định, máy chưa có lịch sử)'}.`;
}
