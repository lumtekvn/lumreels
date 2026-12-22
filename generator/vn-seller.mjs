// Gói bán hàng cho người Việt (tính năng #9, _final/54-feature-research/06 + 10):
//   1. Video sản phẩm dọc từ ảnh/clip thật của người bán: 4 mẫu (giới thiệu, giá/khuyến mãi, so sánh, review).
//      Cảnh do CODE dựng (không gọi AI, không tốn tiền), ảnh sản phẩm giữ nguyên (không AI-hoá: sàn cấm làm sai sản phẩm).
//      Giọng đọc dùng hệ giọng sẵn có (VieNeu / edge-tts / giọng nhân bản); luôn NÓI tên sản phẩm (TikTok Shop VN không tính chữ overlay),
//      ô "phiên âm" đổi cách đọc tên mà chữ trên màn giữ nguyên (voice.lines[].say).
//   2. Bộ soát trước khi xuất (TikTok Shop / Shopee): chỉ CẢNH BÁO, không chặn. Luật ở generator/vn-seller-rules.json (sửa tay, có nguồn).
//   3. Nhãn "Nội dung có sử dụng AI" (NĐ 142/2026/NĐ-CP Điều 18, theo research 06): dòng chữ cố định trên khung hình,
//      bật mặc định khi video có thành phần AI (giọng đọc AI, giọng nhân bản, ảnh AI).
// Chữ người dùng vào cảnh qua JSON (escape "<") rồi textContent, không bao giờ thành HTML.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { JOBS, jobDir, readJob, logTo } from './jobs.mjs';
import { run } from '../engine/lib.mjs';
import { normalizeAudioPrefs } from '../engine/audio/prefs.mjs';
import { MUSIC_STYLES } from '../engine/audio/music.mjs';
import { isCloneVoice } from '../engine/audio/voice-store.mjs';
import { DEFAULT_VOICE } from '../engine/audio/voice.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RULES_FILE = path.join(HERE, 'vn-seller-rules.json');

export const SELLER_TEMPLATES = ['intro', 'price', 'compare', 'review'];
export const SELLER_LIMITS = { maxFiles: 8, maxImageBytes: 30 * 1024 ** 2, maxClipBytes: 300 * 1024 ** 2, clipSeconds: 4, clipFps: 12, maxBenefits: 3, maxCompareRows: 3 };
export const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const CLIP_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm']);
const TEMPLATE_NAME = { intro: ['Giới thiệu', 'Intro'], price: ['Giá / khuyến mãi', 'Price / promo'], compare: ['So sánh', 'Compare'], review: ['Review khách', 'Customer review'] };

let rulesCache = null;
/** Đọc luật (đọc lại mỗi lần file đổi, để sửa tay là có hiệu lực ngay). */
export function loadRules() {
  const st = fs.statSync(RULES_FILE);
  if (rulesCache && rulesCache.mtime === st.mtimeMs) return rulesCache.rules;
  const rules = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));
  for (const p of rules.phrases || []) for (const s of p.sources || []) if (!rules.sources?.[s]) throw new Error(`vn-seller-rules.json: luật ${p.id} trỏ nguồn "${s}" không có`);
  rulesCache = { mtime: st.mtimeMs, rules };
  return rules;
}

// ---------- tiền ----------
/** "199k" | "199.000" | "199.000đ" | "1,2tr" | "1.2 triệu" | 199000 → 199000. Trống → null. Sai → lỗi. */
export function parsePrice(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') { if (!Number.isFinite(v) || v < 0) throw new Error('Giá không hợp lệ'); return Math.round(v); }
  const s = String(v).trim().toLowerCase().replace(/\s+/g, '').replace(/(vnđ|vnd|đồng|dong|đ|₫)$/u, '');
  if (!s) return null;
  let m;
  if ((m = /^(\d+(?:[.,]\d+)?)(k|nghìn|ngàn|ngan|nghin)$/u.exec(s))) return Math.round(Number(m[1].replace(',', '.')) * 1e3);
  if ((m = /^(\d+(?:[.,]\d+)?)(tr|triệu|trieu|m)$/u.exec(s))) return Math.round(Number(m[1].replace(',', '.')) * 1e6);
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  if (/^\d+$/.test(s)) return Number(s);
  throw new Error(`Giá "${v}" không hiểu được (gõ 199000, 199k, 199.000 hoặc 1,2tr)`);
}
/** 199000 → "199.000đ". */
export const fmtVnd = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;

const DIG = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function group3(n, full) {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10, out = [];
  if (full || h) out.push(DIG[h], 'trăm');
  if (t === 0) { if (u && (full || h)) out.push('linh'); }
  else if (t === 1) out.push('mười');
  else out.push(DIG[t], 'mươi');
  if (u) out.push(u === 1 && t >= 2 ? 'mốt' : u === 5 && t >= 1 ? 'lăm' : DIG[u]);
  return out.join(' ');
}
/** Số nguyên → chữ tiếng Việt (tới hàng nghìn tỷ). 199000 → "một trăm chín mươi chín nghìn". */
export function viNumber(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n === 0) return 'không';
  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ'];
  const groups = [];
  while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
  const out = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i]) continue;
    out.push(group3(groups[i], i < groups.length - 1), units[i]);
  }
  return out.filter(Boolean).join(' ');
}
/** 199000 → "một trăm chín mươi chín nghìn đồng". */
export const viPrice = (n) => `${viNumber(n)} đồng`;

// ---------- chuẩn hoá đầu vào ----------
const strict = (v, max, what) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (s.length > max) throw new Error(`${what} quá dài (tối đa ${max} ký tự)`);
  return s;
};
/** Lỗi ô nhập (tiếng Việt) → câu tiếng Anh cho giao diện EN. */
const FIELD_EN = { 'Tên sản phẩm': 'Product name', 'Phiên âm tên': 'Pronunciation', 'Câu mở đầu': 'Opening line', 'Khuyến mãi': 'Promo', 'Hàng so sánh': 'Compared product', 'Ô so sánh': 'Comparison cell', 'Đánh giá': 'Review', 'Người đánh giá': 'Reviewer', 'Lời kêu gọi': 'Call to action' };
const inputErrorEn = (msg) => {
  let m;
  if (/^Giá gốc phải cao hơn/.test(msg)) return 'the old price must be higher than the price (or leave it empty)';
  if ((m = /^Dòng so sánh "(.*)" phải có 3 phần/.exec(msg))) return `comparison row "${m[1]}" needs 3 parts: criterion | ours | theirs`;
  if (/^Mẫu "Giá/.test(msg)) return 'the Price template needs a price';
  if (/^Mẫu "So sánh"/.test(msg)) return 'the Compare template needs at least 1 comparison row';
  if (/^Mẫu "Review"/.test(msg)) return 'the Review template needs the customer quote';
  if ((m = /^(.*) quá dài \(tối đa (\d+) ký tự\)/.exec(msg))) return `${FIELD_EN[m[1]] || (/^Ý \d/.test(m[1]) ? m[1].replace('Ý', 'Point') : 'A field')} is too long (max ${m[2]} characters)`;
  if ((m = /^Giá "(.*)" không hiểu được/.exec(msg))) return `price "${m[1]}" not understood (try 199000, 199k, 199.000 or 1,2tr)`;
  return msg;
};
/**
 * Đầu vào người dùng → spec sạch. Sai → lỗi tiếng Việt rõ ràng.
 * lenient = true (bộ soát): lỗi ô nhập (giá, dòng so sánh, thiếu ô theo mẫu, chữ quá dài) không ném mà gom vào spec.inputErrors,
 * ô sai bị bỏ trống, để các cảnh báo khác vẫn hiện đủ. Thiếu tên / mẫu lạ / giọng lạ vẫn ném lỗi.
 */
export function normalizeSellerSpec(input = {}, { lenient = false } = {}) {
  const inputErrors = [];
  const soft = (fn, fallback) => { try { return fn(); } catch (e) { if (!lenient) throw e; inputErrors.push(e.message); return fallback; } };
  const bad = (msg) => { if (!lenient) throw new Error(msg); inputErrors.push(msg); };
  const str = (v, max, what) => soft(() => strict(v, max, what), String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max));
  const rules = loadRules();
  const template = String(input.template || 'intro');
  if (!SELLER_TEMPLATES.includes(template)) throw new Error(`Mẫu bán hàng "${template}" không có (${SELLER_TEMPLATES.join(' | ')})`);
  const name = strict(input.name, 60, 'Tên sản phẩm');
  if (!name) throw new Error('Thiếu tên sản phẩm');
  const say = str(input.say, 80, 'Phiên âm tên');
  const category = rules.categories[input.category] ? input.category : 'general';
  const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/\n/)).map((x) => String(x ?? '').trim()).filter(Boolean);
  const benefits = list(input.benefits).slice(0, SELLER_LIMITS.maxBenefits).map((b, i) => str(b, 70, `Ý ${i + 1}`));
  const price = soft(() => parsePrice(input.price), null);
  let oldPrice = soft(() => parsePrice(input.oldPrice), null);
  if (oldPrice !== null && price !== null && oldPrice <= price) { bad('Giá gốc phải cao hơn giá bán (hoặc bỏ trống giá gốc)'); oldPrice = null; }
  const rows = list(input.compareRows).slice(0, SELLER_LIMITS.maxCompareRows).map((r) => {
    const [label, ours, theirs] = r.split('|').map((x) => str(x, 28, 'Ô so sánh'));
    if (!label || !ours || !theirs) { bad(`Dòng so sánh "${r}" phải có 3 phần: tiêu chí | của mình | hàng khác`); return null; }
    return { label, ours, theirs };
  }).filter(Boolean);
  const voice = String(input.voice ?? DEFAULT_VOICE).trim() || DEFAULT_VOICE;
  const music = String(input.music ?? 'upbeat').trim() || 'upbeat';
  normalizeAudioPrefs({ voice: voice === 'auto' ? DEFAULT_VOICE : voice, music }); // kiểm sớm (ném lỗi nếu sai)
  const platforms = (Array.isArray(input.platforms) ? input.platforms : String(input.platforms || 'tiktok,shopee').split(/[\s,]+/))
    .filter((p) => ['tiktok', 'shopee'].includes(p));
  const spec = {
    template, name, say, category,
    tagline: str(input.tagline, 80, 'Câu mở đầu'),
    benefits, price, oldPrice,
    promo: str(input.promo, 40, 'Khuyến mãi'),
    compareWith: str(input.compareWith, 28, 'Hàng so sánh') || 'Hàng thường',
    compareRows: rows,
    review: str(input.review, 160, 'Đánh giá'),
    reviewer: str(input.reviewer, 40, 'Người đánh giá'),
    reviewReal: input.reviewReal === true || input.reviewReal === 'true' || input.reviewReal === 'on',
    cta: str(input.cta, 40, 'Lời kêu gọi') || 'Bấm giỏ hàng bên dưới',
    voice: voice === 'auto' ? DEFAULT_VOICE : voice,
    music,
    aiImages: input.aiImages === true || input.aiImages === 'true' || input.aiImages === 'on',
    aiLabel: input.aiLabel === undefined || input.aiLabel === null || input.aiLabel === '' || input.aiLabel === 'auto' ? 'auto' : !(input.aiLabel === false || input.aiLabel === 'false' || input.aiLabel === 'off' || input.aiLabel === 0),
    aiLabelSpoken: input.aiLabelSpoken === true || input.aiLabelSpoken === 'true' || input.aiLabelSpoken === 'on',
    platforms: platforms.length ? platforms : ['tiktok', 'shopee'],
    durationS: input.durationS ? Math.max(6, Math.min(60, Math.round(Number(input.durationS) || 0))) : null,
  };
  if (template === 'price' && spec.price === null) bad('Mẫu "Giá / khuyến mãi" cần giá bán');
  if (template === 'compare' && !rows.length) bad('Mẫu "So sánh" cần ít nhất 1 dòng so sánh (tiêu chí | của mình | hàng khác)');
  if (template === 'review' && !spec.review) bad('Mẫu "Review" cần câu đánh giá của khách');
  if (inputErrors.length) spec.inputErrors = inputErrors;
  return spec;
}

/** Video có thành phần AI không: giọng đọc AI (mọi giọng TTS), giọng nhân bản, hoặc người dùng đánh dấu ảnh do AI tạo. */
export function aiParts(spec) {
  const parts = [];
  if (spec.voice && spec.voice !== 'none') parts.push(isCloneVoice(spec.voice) ? 'clone-voice' : 'tts-voice');
  if (spec.aiImages) parts.push('ai-images');
  return parts;
}
export const aiLabelOn = (spec) => (spec.aiLabel === 'auto' ? aiParts(spec).length > 0 : !!spec.aiLabel);

// ---------- kịch bản ----------
const sayName = (spec) => spec.say || spec.name;
const syl = (s) => String(s).split(/\s+/).filter(Boolean).length;
const MIN_DUR = { hook: 2.6, benefit: 2.4, price: 3.0, compare: 3.8, review: 3.6, cta: 2.6 };

/**
 * Spec → nhịp cảnh: [{kind, start, dur, text…, line:{text, say}}] + tổng thời lượng.
 * Thời lượng mỗi nhịp đủ để đọc xong câu (~4,2 âm tiết/giây), muốn dài hơn (durationS) thì giãn đều.
 */
export function buildScript(spec) {
  const n = spec.name, sn = sayName(spec);
  const ln = (text, say) => ({ text, say: say && say !== text ? say : undefined });
  const priceLine = () => {
    if (spec.price === null) return null;
    const t = spec.oldPrice ? `Giá gốc ${fmtVnd(spec.oldPrice)}, nay chỉ còn ${fmtVnd(spec.price)}.` : `Giá chỉ ${fmtVnd(spec.price)}.`;
    const s = spec.oldPrice ? `Giá gốc ${viPrice(spec.oldPrice)}, nay chỉ còn ${viPrice(spec.price)}.` : `Giá chỉ ${viPrice(spec.price)}.`;
    return ln(t, s);
  };
  const hookText = spec.tagline ? `${n}. ${spec.tagline}` : `Đây là ${n}.`;
  const beats = [{ kind: 'hook', title: n, sub: spec.tagline, line: ln(hookText, hookText.replaceAll(n, sn)) }];
  const benefit = (b, i, total) => ({ kind: 'benefit', idx: i + 1, total, title: b, line: ln(b) });
  if (spec.template === 'intro') spec.benefits.forEach((b, i, a) => beats.push(benefit(b, i, a.length)));
  if (spec.template === 'price') {
    if (spec.price !== null) beats.push({ kind: 'price', price: spec.price, oldPrice: spec.oldPrice, promo: spec.promo, line: priceLine() });
    spec.benefits.slice(0, 1).forEach((b) => beats.push(benefit(b, 0, 1)));
  }
  if (spec.template === 'compare') {
    const t = `So sánh nhanh ${n} với ${spec.compareWith.toLowerCase()}.`;
    if (spec.compareRows.length) beats.push({ kind: 'compare', other: spec.compareWith, rows: spec.compareRows, line: ln(t, t.replaceAll(n, sn)) });
  }
  if (spec.template === 'review') {
    const who = spec.reviewer ? `${spec.reviewer} nói: ` : 'Khách nói: ';
    if (spec.review) beats.push({ kind: 'review', quote: spec.review, who: spec.reviewer, real: spec.reviewReal, line: ln(`${who}${spec.review}`, `${who}${spec.review}`.replaceAll(n, sn)) });
    spec.benefits.slice(0, 1).forEach((b) => beats.push(benefit(b, 0, 1)));
  }
  const ctaText = `${n}. ${spec.cta}.`.replace(/\.\.$/, '.');
  beats.push({ kind: 'cta', title: n, price: spec.price, cta: spec.cta, line: ln(ctaText, ctaText.replaceAll(n, sn)) });

  // nhãn AI bằng lời ở đầu audio (tuỳ chọn): kéo dài nhịp đầu
  const rules = loadRules();
  const spokenLabel = aiLabelOn(spec) && spec.aiLabelSpoken ? rules.aiLabel.spoken.vi : null;
  let t = 0;
  for (const b of beats) {
    const words = syl(b.line.say || b.line.text) + (b === beats[0] && spokenLabel ? syl(spokenLabel) : 0);
    b.dur = Math.max(MIN_DUR[b.kind], words / 4.2 + 0.8);
  }
  const need = beats.reduce((a, b) => a + b.dur, 0);
  const target = spec.durationS && spec.durationS > need ? spec.durationS : need;
  const k = target / need;
  for (const b of beats) { b.dur = Math.round(b.dur * k * 100) / 100; b.start = Math.round(t * 100) / 100; t += b.dur; }
  const duration = Math.ceil(t * 10) / 10;
  const lines = [];
  if (spokenLabel) lines.push({ t: 0.1, text: spokenLabel });
  for (const b of beats) {
    const lt = b === beats[0] && spokenLabel ? b.start + 0.25 + syl(spokenLabel) / 4.2 : b.start + 0.2;
    lines.push({ t: Math.round(lt * 100) / 100, text: b.line.text, ...(b.line.say ? { say: b.line.say } : {}) });
  }
  return { beats, duration, lines, spokenLabel };
}

// ---------- bộ soát ----------
const LETTER = '[\\p{L}\\p{N}]';
function phraseRe(p) {
  // mẫu trong rules là nguồn regex (được dùng \d+); " ?" = có hoặc không khoảng trắng, khoảng trắng = mọi khoảng trắng
  const body = String(p).trim().replace(/ \?/g, '\\s*').replace(/ +/g, '\\s+');
  return new RegExp(`(?<!${LETTER})${body}(?!${LETTER})`, 'iu');
}
const reCache = new Map();
const reOf = (p) => { if (!reCache.has(p)) reCache.set(p, phraseRe(p)); return reCache.get(p); };

/**
 * Soát 1 video bán hàng. input: { texts:[{where:'screen'|'voice', text}], name, category, durationS, aspect,
 *   platforms, hasAI, aiLabel, imageCount, clipCount, voice, template, reviewReal, notice }.
 * Trả { items:[{id, level:'warn'|'info'|'ok', vi, en, match?, where?, sources:[{id,title,url}]}], counts, disclaimer }.
 * Chỉ cảnh báo, KHÔNG chặn.
 */
export function checkSeller(input) {
  const rules = loadRules();
  const items = [];
  const src = (ids) => (ids || []).map((id) => ({ id, title: rules.sources[id]?.title || id, url: rules.sources[id]?.url || '' }));
  const add = (o) => items.push({ level: 'warn', ...o, sources: src(o.sources) });
  const texts = (input.texts || []).filter((x) => String(x.text || '').trim());

  // 1. cụm từ hay bị gỡ
  for (const p of rules.phrases) {
    const found = new Map(); // chữ khớp (thường) → {match, where}
    for (const tx of texts) {
      // mọi chỗ khớp của mọi mẫu trong câu này, rồi gộp các đoạn chồng nhau ("Rẻ nhất" + "nhất thị trường" → "Rẻ nhất thị trường")
      const spans = [];
      for (const pat of p.patterns) {
        const re = new RegExp(reOf(pat).source, 'giu');
        for (const m of tx.text.matchAll(re)) if (m[0]) spans.push([m.index, m.index + m[0].length]);
      }
      spans.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
      const merged = [];
      for (const sp of spans) { const last = merged.at(-1); if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]); else merged.push([...sp]); }
      for (const [st, en] of merged) {
        const text = tx.text.slice(st, en);
        if (!found.has(text.toLowerCase())) found.set(text.toLowerCase(), { match: text, where: tx.where });
      }
    }
    // cùng cụm đã báo ở câu khác dài hơn thì bỏ
    const keys = [...found.keys()];
    for (const k of keys) {
      if (keys.some((o) => o !== k && o.includes(k))) continue;
      const f = found.get(k);
      add({ id: `phrase.${p.id}`, group: p.group, match: f.match, where: f.where, vi: p.vi, en: p.en, suggestVi: p.suggestVi, suggestEn: p.suggestEn, sources: p.sources });
    }
  }

  // 2. giọng có nói tên sản phẩm (chữ overlay không được tính)
  const name = String(input.name || '').trim();
  const voiceTexts = texts.filter((x) => x.where === 'voice');
  if (name && input.voice !== 'none') {
    const said = voiceTexts.some((x) => x.text.toLowerCase().includes(name.toLowerCase()));
    if (!said) add({ id: 'voice.name', vi: 'Giọng đọc chưa nói tên sản phẩm. TikTok Shop VN không tính tên chỉ hiện bằng chữ.', en: 'The voice-over never says the product name. TikTok Shop VN does not count on-screen text only.', sources: ['tiktok-shop-vn-2025'] });
  }
  if (input.voice === 'none') add({ id: 'voice.none', vi: 'Video không có lời đọc: TikTok Shop VN nêu video "không mặt, không giọng" là dạng nội dung không lôi cuốn.', en: 'No voice-over: TikTok Shop VN lists "no face, no voice" videos as unengaging.', sources: ['tiktok-shop-vn-2025'] });

  // 3. ảnh tĩnh / slide
  if ((input.clipCount || 0) === 0 && (input.imageCount || 0) > 0) add({ level: 'info', id: 'media.static', vi: 'Video chỉ có ảnh tĩnh. TikTok Shop VN tăng xử lý nội dung chủ yếu là ảnh tĩnh, slide từ 24/04/2026: nên thêm 1 clip quay thật (cầm, dùng thử sản phẩm).', en: 'Stills only. TikTok Shop VN cracks down on mostly-static slideshow content since 24/04/2026: add one real clip.', sources: ['tiktok-shop-vn-2025'] });
  if ((input.clipCount || 0) + (input.imageCount || 0) === 0) add({ id: 'media.none', vi: 'Chưa có ảnh hay clip sản phẩm thật.', en: 'No real product photo or clip yet.', sources: ['tiktok-shop-vn-2025'] });
  if (input.voice && input.voice !== 'none' && !isCloneVoice(input.voice)) add({ level: 'info', id: 'voice.tts', vi: 'Dùng giọng đọc AI có sẵn: TikTok Shop VN nêu "lạm dụng TTS chung chung" là dấu hiệu nội dung lặp. Đổi câu chữ giữa các video, hoặc dùng giọng của chính bạn.', en: 'Stock AI voice: TikTok Shop VN flags overused generic TTS. Vary the script, or use your own voice.', sources: ['tiktok-shop-vn-2025'] });

  // 4. thời lượng, tỉ lệ
  const f = rules.format;
  if (input.aspect && input.aspect !== f.ratio.want) add({ id: 'format.ratio', vi: `Khung ${input.aspect}: video bán hàng trên TikTok/Shopee nên là dọc ${f.ratio.want}.`, en: `Frame ${input.aspect}: shop videos should be vertical ${f.ratio.want}.`, sources: f.ratio.sources });
  const d = Number(input.durationS);
  if (d && (d < f.durationS.min || d > f.durationS.max)) add({ level: 'info', id: 'format.duration', vi: `Dài ${Math.round(d)} giây, ngoài khoảng gợi ý ${f.durationS.min}–${f.durationS.max} giây.`, en: `${Math.round(d)}s long, outside the suggested ${f.durationS.min}–${f.durationS.max}s.`, sources: f.durationS.sources });

  // 5. ngành hàng
  const cat = rules.categories[input.category];
  if (cat?.notice) {
    const all = texts.map((x) => x.text).join(' ').toLowerCase();
    const has = all.includes('không phải là thuốc') || String(input.notice || '').toLowerCase().includes('không phải là thuốc');
    if (!has) add({ id: 'category.notice', vi: `Thực phẩm chức năng cần câu khuyến cáo: "${cat.notice.vi}"`, en: `Supplements need the notice: "${cat.notice.en}"`, sources: cat.sources });
    else add({ level: 'ok', id: 'category.notice', vi: 'Đã có câu khuyến cáo thực phẩm chức năng trên màn hình.', en: 'Supplement notice is on screen.', sources: cat.sources });
  }

  // 6. review
  if (input.template === 'review' && !input.reviewReal) add({ id: 'review.real', vi: 'Chưa xác nhận đây là đánh giá thật của khách. Sàn cấm dựng câu chuyện/đánh giá giả để thúc mua.', en: 'Review not confirmed as real. Platforms ban fabricated stories/reviews.', sources: ['shopee-sg-ai-label'] });

  // 7. nhãn AI
  if (input.hasAI && !input.aiLabel) add({ id: 'ai.label.off', vi: 'Video có thành phần AI mà đang TẮT nhãn "Nội dung có sử dụng AI".', en: 'Video has AI parts but the "AI content" label is OFF.', sources: rules.aiLabel.sources });
  if (input.hasAI && input.aiLabel) add({ level: 'ok', id: 'ai.label.on', vi: 'Đã gắn dòng chữ "Nội dung có sử dụng AI" cố định trên khung hình.', en: 'Fixed "AI content" text label is on every frame.', sources: rules.aiLabel.sources });
  if (input.cloneVoice) add({ level: 'info', id: 'ai.clone', vi: 'Giọng nhân bản là mô phỏng giọng người thật: chỉ dùng giọng của bạn hoặc người đã đồng ý, và giữ nhãn AI.', en: 'A cloned voice imitates a real person: only your own or a consenting person\'s voice, keep the AI label.', sources: ['nd-142-2026-d18'] });
  if (input.hasAI) {
    const pf = input.platforms || ['tiktok', 'shopee'];
    if (pf.includes('tiktok')) add({ level: 'info', id: 'ai.platform.tiktok', vi: 'Khi đăng TikTok: bật nhãn "Nội dung do AI tạo" (AIGC) trong phần cài đặt bài đăng. Nhãn không làm nội dung bị cấm thành hợp lệ.', en: 'When posting on TikTok: turn on the AI-generated (AIGC) label in post settings.', sources: ['tiktok-aigc-bigseller'] });
    if (pf.includes('shopee')) add({ level: 'info', id: 'ai.platform.shopee', vi: 'Khi đăng Shopee Video: bật nhãn AI-generated trước khi đăng (trang Shopee SG ghi không khai báo bị 12 điểm phạt).', en: 'When posting on Shopee Video: turn on the AI-generated label before posting.', sources: ['shopee-sg-ai-label'] });
  }
  const counts = { warn: items.filter((i) => i.level === 'warn').length, info: items.filter((i) => i.level === 'info').length, ok: items.filter((i) => i.level === 'ok').length };
  return { items, counts, disclaimer: rules.disclaimer, rulesVersion: rules.version, rulesUpdated: rules.updated };
}

/** Soát từ spec bán hàng (+ số ảnh/clip). Trả { check, script }. */
export function checkSpec(spec, { imageCount = 0, clipCount = 0 } = {}) {
  const script = buildScript(spec);
  const rules = loadRules();
  const cat = rules.categories[spec.category];
  const screen = [spec.name, spec.tagline, ...spec.benefits, spec.promo, spec.review, spec.reviewer, spec.cta, spec.compareWith,
    ...spec.compareRows.flatMap((r) => [r.label, r.ours, r.theirs])].filter(Boolean); // câu khuyến cáo TPCN không soát (chính nó có chữ "chữa bệnh")
  const texts = [...screen.map((text) => ({ where: 'screen', text })), ...script.lines.map((l) => ({ where: 'voice', text: l.text }))];
  const hasAI = aiParts(spec).length > 0;
  const check = checkSeller({
    texts, name: spec.name, category: spec.category, durationS: script.duration, aspect: '9:16', platforms: spec.platforms,
    hasAI, aiLabel: aiLabelOn(spec), imageCount, clipCount, voice: spec.voice, template: spec.template, reviewReal: spec.reviewReal,
    notice: cat?.notice?.vi, cloneVoice: isCloneVoice(spec.voice),
  });
  if (spec.inputErrors?.length) {
    check.items.unshift(...spec.inputErrors.map((msg) => ({ level: 'warn', id: 'input', vi: msg, en: `Fix this field before making the video: ${inputErrorEn(msg)}`, sources: [] })));
    check.counts.warn += spec.inputErrors.length;
  }
  return { check, script: { duration: script.duration, lines: script.lines, beats: script.beats.map((b) => ({ kind: b.kind, start: b.start, dur: b.dur })) }, aiParts: aiParts(spec), aiLabel: aiLabelOn(spec) };
}

// ---------- ảnh / clip ----------
/** Chép + chuẩn hoá ảnh/clip vào <scene>/media. files: [{path, filename}]. Trả [{id, kind, frames:[rel], fps}]. */
export async function prepareMedia(files, sceneDir, log = () => {}) {
  if (!files.length) throw new Error('Cần ít nhất 1 ảnh hoặc clip sản phẩm thật');
  if (files.length > SELLER_LIMITS.maxFiles) throw new Error(`Tối đa ${SELLER_LIMITS.maxFiles} ảnh/clip`);
  const dir = path.join(sceneDir, 'media');
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const [i, f] of files.entries()) {
    const ext = path.extname(f.filename || f.path).toLowerCase();
    const size = fs.statSync(f.path).size;
    if (IMAGE_EXT.has(ext)) {
      if (size > SELLER_LIMITS.maxImageBytes) throw new Error(`Ảnh ${f.filename} quá lớn (tối đa 30 MB)`);
      const rel = `media/i${i}.jpg`;
      const r = await run('ffmpeg', ['-y', '-v', 'error', '-i', f.path, '-frames:v', '1', '-vf', "scale='min(1080,iw)':-2:flags=lanczos", '-q:v', '3', path.join(sceneDir, rel)]);
      if (r.code !== 0) throw new Error(`Không đọc được ảnh ${f.filename}: ${r.out.slice(-200)}`);
      out.push({ id: `m${i}`, kind: 'img', frames: [rel], fps: 0, name: f.filename });
    } else if (CLIP_EXT.has(ext)) {
      if (size > SELLER_LIMITS.maxClipBytes) throw new Error(`Clip ${f.filename} quá lớn (tối đa 300 MB)`);
      const { clipSeconds: secs, clipFps: fps } = SELLER_LIMITS;
      const r = await run('ffmpeg', ['-y', '-v', 'error', '-t', String(secs), '-i', f.path, '-an', '-vf', `fps=${fps},scale='min(720,iw)':-2`, '-q:v', '4', path.join(dir, `c${i}_%03d.jpg`)]);
      const frames = fs.readdirSync(dir).filter((x) => x.startsWith(`c${i}_`)).sort().map((x) => `media/${x}`);
      if (r.code !== 0 || !frames.length) throw new Error(`Không đọc được clip ${f.filename}: ${r.out.slice(-200)}`);
      out.push({ id: `m${i}`, kind: 'clip', frames, fps, name: f.filename });
    } else throw new Error(`Định dạng ${ext || '?'} chưa hỗ trợ (ảnh jpg/png/webp, clip mp4/mov/webm)`);
    log(`media ${i + 1}/${files.length}: ${f.filename} → ${out.at(-1).kind}${out.at(-1).kind === 'clip' ? ` ${out.at(-1).frames.length} khung` : ''}`);
  }
  return out;
}

/** Gán ảnh/clip cho từng nhịp: clip đầu tiên vào nhịp mở (người xem thấy sản phẩm thật ngay), còn lại xoay vòng. */
function assignMedia(beats, media) {
  const clips = media.filter((m) => m.kind === 'clip'), imgs = media.filter((m) => m.kind === 'img');
  const order = [...(clips.length ? [clips[0]] : []), ...imgs, ...clips.slice(1)];
  return beats.map((b, i) => order[i % order.length].id);
}

// ---------- cảnh HTML ----------
/** Dựng scene/index.html từ nhịp + media. Mọi chữ đi qua JSON → textContent. */
export function sceneHtml({ beats, duration, media, spec, label, notice }) {
  const W = 1080, H = 1920;
  const data = {
    W, H, duration, label, notice,
    media: media.map((m) => ({ id: m.id, kind: m.kind, frames: m.frames, fps: m.fps })),
    beats: beats.map((b, i) => ({ ...b, line: undefined, media: b.media, i,
      priceText: b.price != null ? fmtVnd(b.price) : null, oldText: b.oldPrice != null ? fmtVnd(b.oldPrice) : null,
      off: b.price != null && b.oldPrice ? Math.round((1 - b.price / b.oldPrice) * 100) : null })),
    name: spec.name,
  };
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<link rel="stylesheet" href="./lib/fonts/fonts.css" />
<script src="./lib/vendor/gsap.min.js"></script>
<script src="./lib/runtime/scene.js"></script>
<style>
  html, body { margin:0; width:${W}px; height:${H}px; overflow:hidden; background:#14110F; }
  #root { position:relative; width:${W}px; height:${H}px; overflow:hidden; background:linear-gradient(170deg,#1E1712 0%,#14110F 55%,#0E0C0B 100%); font-family:'Be Vietnam Pro', sans-serif; color:#FFF8EE; }
  .bg { position:absolute; inset:-80px; background-size:cover; background-position:center; filter:blur(48px) saturate(1.2); opacity:0; }
  .shade { position:absolute; inset:0; background:linear-gradient(180deg,rgba(14,12,11,.55) 0%,rgba(14,12,11,.2) 40%,rgba(14,12,11,.85) 72%,rgba(14,12,11,.95) 100%); }
  .card { position:absolute; left:90px; top:250px; width:900px; height:900px; border-radius:40px; overflow:hidden; background:#F6F1E8; box-shadow:0 30px 80px rgba(0,0,0,.45); }
  .card img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; opacity:0; transform-origin:50% 50%; }
  .card img.clip { object-fit:cover; }
  .blk { position:absolute; left:70px; width:830px; top:1190px; opacity:0; }
  .title { font-family:'Montserrat', sans-serif; font-weight:800; font-size:84px; line-height:1.05; letter-spacing:-.01em; }
  .sub { margin-top:18px; font-size:44px; font-weight:500; line-height:1.3; color:#E9DDCB; }
  .idx { display:inline-block; font-family:'Barlow Condensed', sans-serif; font-weight:700; font-size:40px; color:#1A0B03; background:#FFC83D; border-radius:12px; padding:4px 16px; margin-bottom:18px; }
  .ben { font-family:'Montserrat', sans-serif; font-weight:800; font-size:70px; line-height:1.12; }
  .bar { height:10px; border-radius:5px; background:#FFC83D; margin-top:22px; width:0; }
  .old { font-family:'Barlow Condensed', sans-serif; font-weight:600; font-size:64px; color:#B9AC98; text-decoration:line-through; text-decoration-thickness:6px; }
  .new { font-family:'Barlow Condensed', sans-serif; font-weight:800; font-size:180px; line-height:.95; color:#FFC83D; }
  .promo { margin-top:8px; font-size:44px; font-weight:700; }
  .sticker { position:absolute; right:60px; top:190px; width:230px; height:230px; border-radius:50%; background:#FF4D3A; color:#fff; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family:'Barlow Condensed', sans-serif; font-weight:800; font-size:92px; line-height:.9; opacity:0; box-shadow:0 16px 40px rgba(0,0,0,.4); }
  .sticker small { font-size:40px; font-weight:700; }
  .cmp { position:absolute; left:70px; top:1140px; width:860px; opacity:0; }
  .cmp .row { display:grid; grid-template-columns:1.1fr 1fr 1fr; gap:12px; align-items:center; margin-bottom:12px; }
  .cmp .h { font-family:'Barlow Condensed', sans-serif; font-weight:700; font-size:40px; color:#E9DDCB; }
  .cmp .h.us { color:#FFC83D; }
  .cmp .c { font-size:36px; font-weight:600; line-height:1.2; padding:14px 16px; border-radius:16px; background:rgba(255,255,255,.08); }
  .cmp .c.us { background:rgba(255,200,61,.18); color:#FFE6A3; font-weight:800; }
  .cmp .lbl { font-size:36px; font-weight:700; }
  .quote { background:#FFF8EE; color:#1E1712; border-radius:32px; padding:34px 40px; box-shadow:0 20px 50px rgba(0,0,0,.35); }
  .quote .q { font-family:'Be Vietnam Pro', sans-serif; font-size:46px; font-weight:600; line-height:1.3; }
  .quote .who { margin-top:16px; font-size:34px; font-weight:500; color:#6B5E4E; }
  .stars { display:flex; gap:8px; margin-bottom:14px; }
  .cta-name { font-family:'Montserrat', sans-serif; font-weight:800; font-size:72px; line-height:1.08; }
  .cta-price { font-family:'Barlow Condensed', sans-serif; font-weight:800; font-size:110px; color:#FFC83D; line-height:1; margin-top:6px; }
  .pill { display:inline-flex; align-items:center; gap:16px; margin-top:24px; background:#FFC83D; color:#1A0B03; font-weight:800; font-size:46px; padding:20px 36px; border-radius:999px; }
  .ai { position:absolute; left:54px; top:150px; display:flex; align-items:center; gap:12px; background:rgba(14,12,11,.72); border:2px solid rgba(255,255,255,.55); color:#fff; font-size:30px; font-weight:600; padding:8px 20px 8px 12px; border-radius:999px; }
  .ai b { font-family:'Barlow Condensed', sans-serif; font-weight:800; font-size:30px; background:#fff; color:#14110F; border-radius:8px; padding:0 8px; }
  .notice { position:absolute; left:90px; width:900px; top:1150px; transform:translateY(-100%); box-sizing:border-box; padding:12px 24px; border-radius:0 0 40px 40px; background:rgba(14,12,11,.82); font-size:30px; font-weight:600; color:#FFE6A3; line-height:1.3; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-fps="30" data-width="${W}" data-height="${H}">
  <div class="bg" id="bgA"></div>
  <div class="shade"></div>
  <div class="card" id="card"></div>
  <div class="sticker" id="sticker"></div>
  <div id="blocks"></div>
</div>
<script id="data" type="application/json">${json}</script>
<script>
(function () {
  var D = JSON.parse(document.getElementById('data').textContent);
  var VS = window.VideoScene, E = VS.ease;
  var root = document.getElementById('root'), card = document.getElementById('card'), blocks = document.getElementById('blocks');
  var bgA = document.getElementById('bgA'), sticker = document.getElementById('sticker');
  var imgs = {}, blk = [], loads = [];
  function mk(tag, cls, text, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function star(parent) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'); s.setAttribute('width', '44'); s.setAttribute('height', '44'); s.setAttribute('viewBox', '0 0 24 24');
    var p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z'); p.setAttribute('fill', '#F5A623'); s.appendChild(p); parent.appendChild(s);
  }
  function setup() {
    D.media.forEach(function (m) {
      imgs[m.id] = m.frames.map(function (src) {
        var im = mk('img', m.kind === 'clip' ? 'clip' : '', null, card); im.alt = ''; im.src = './' + src;
        loads.push(im.decode ? im.decode().catch(function () {}) : Promise.resolve());
        return im;
      });
    });
    D.beats.forEach(function (b) {
      var el;
      if (b.kind === 'hook') { el = mk('div', 'blk', null, blocks); mk('div', 'title', b.title, el); if (b.sub) mk('div', 'sub', b.sub, el); }
      else if (b.kind === 'benefit') { el = mk('div', 'blk', null, blocks); if (b.total > 1) mk('div', 'idx', b.idx + '/' + b.total, el); mk('div', 'ben', b.title, el); el._bar = mk('div', 'bar', null, el); }
      else if (b.kind === 'price') { el = mk('div', 'blk', null, blocks); if (b.oldText) mk('div', 'old', b.oldText, el); mk('div', 'new', b.priceText, el); if (b.promo) mk('div', 'promo', b.promo, el); }
      else if (b.kind === 'compare') {
        el = mk('div', 'cmp', null, blocks); var hr = mk('div', 'row', null, el); mk('div', 'h', '', hr); mk('div', 'h us', D.name, hr); mk('div', 'h', b.other, hr);
        el._rows = b.rows.map(function (r) { var row = mk('div', 'row', null, el); mk('div', 'lbl', r.label, row); mk('div', 'c us', r.ours, row); mk('div', 'c', r.theirs, row); return row; });
      }
      else if (b.kind === 'review') { el = mk('div', 'blk', null, blocks); var q = mk('div', 'quote', null, el); var st = mk('div', 'stars', null, q); for (var i = 0; i < 5; i++) star(st); mk('div', 'q', '\\u201C' + b.quote + '\\u201D', q); if (b.who) mk('div', 'who', b.who, q); }
      else if (b.kind === 'cta') { el = mk('div', 'blk', null, blocks); mk('div', 'cta-name', b.title, el); if (b.priceText) mk('div', 'cta-price', b.priceText, el); var pill = mk('div', 'pill', null, el); mk('span', null, b.cta, pill); el._pill = pill; }
      blk.push(el);
    });
    var pb = D.beats.filter(function (b) { return b.kind === 'price' && (b.off || b.promo); })[0];
    if (pb) { if (pb.off) { mk('div', null, '-' + pb.off + '%', sticker); mk('small', null, 'GIẢM', sticker); } else { sticker.style.fontSize = '46px'; sticker.style.padding = '20px'; sticker.style.textAlign = 'center'; mk('div', null, pb.promo, sticker); } sticker._beat = pb.i; }
    if (D.notice) mk('div', 'notice', D.notice, root);
    if (D.label) { var a = mk('div', 'ai', null, root); mk('b', null, 'AI', a); mk('span', null, D.label, a); }
    return Promise.all(loads);
  }
  function beatAt(t) { for (var i = D.beats.length - 1; i >= 0; i--) if (t >= D.beats[i].start) return i; return 0; }
  function frameOf(id, local) { var fr = imgs[id]; if (!fr) return null; if (fr.length === 1) return fr[0]; var m = D.media.filter(function (x) { return x.id === id; })[0]; return fr[Math.min(fr.length - 1, Math.floor(local * m.fps) % fr.length)]; }
  function render(t) {
    var bi = beatAt(t), b = D.beats[bi], local = t - b.start;
    // ảnh/clip: nhịp hiện tại + mờ dần nhịp trước 0,35 giây
    Object.keys(imgs).forEach(function (k) { imgs[k].forEach(function (im) { im.style.opacity = 0; }); });
    var cur = frameOf(b.media, local), fade = VS.prog(local, 0, 0.35);
    var kb = 1.03 + 0.07 * VS.prog(local, 0, b.dur);
    if (cur) { cur.style.opacity = bi === 0 ? 1 : E.outCubic(fade); cur.style.transform = 'scale(' + kb.toFixed(4) + ')'; cur.style.zIndex = 2; }
    if (bi > 0 && fade < 1) { var pb = D.beats[bi - 1], prev = frameOf(pb.media, t - pb.start); if (prev && prev !== cur) { prev.style.opacity = 1; prev.style.zIndex = 1; prev.style.transform = 'scale(1.1)'; } }
    if (cur && cur.src) { if (bgA._src !== cur.src) { bgA.style.backgroundImage = 'url("' + cur.getAttribute('src') + '")'; bgA._src = cur.src; } bgA.style.opacity = 0.45; }
    var ci = VS.prog(t, 0, 0.5); card.style.transform = 'translateY(' + ((1 - E.outCubic(ci)) * 40).toFixed(1) + 'px)';
    // khối chữ: vào 0,4 giây (trượt lên), ra 0,25 giây cuối nhịp
    blk.forEach(function (el, i) {
      var bb = D.beats[i], l = t - bb.start;
      if (l < 0 || l > bb.dur) { el.style.opacity = 0; return; }
      var inP = i === 0 ? 1 : E.outCubic(VS.prog(l, 0, 0.4)), outP = i === D.beats.length - 1 ? 0 : VS.prog(l, bb.dur - 0.25, 0.25);
      el.style.opacity = (inP * (1 - outP)).toFixed(3);
      el.style.transform = 'translateY(' + ((1 - inP) * 50 - outP * 20).toFixed(1) + 'px)';
      if (el._bar) el._bar.style.width = (E.outCubic(VS.prog(l, 0.3, 0.8)) * 260).toFixed(1) + 'px';
      if (el._rows) el._rows.forEach(function (r, k) { var p = E.outCubic(VS.prog(l, 0.5 + k * 0.45, 0.4)); r.style.opacity = p.toFixed(3); r.style.transform = 'translateX(' + ((1 - p) * 60).toFixed(1) + 'px)'; });
      if (el._pill) el._pill.style.transform = 'translateY(' + (Math.sin(l * 6) * 6).toFixed(1) + 'px)';
    });
    // sticker giảm giá: bật ra ở nhịp giá, giữ tới hết video
    if (sticker._beat !== undefined) {
      var sb = D.beats[sticker._beat], sl = t - sb.start, on = t >= sb.start;
      var sp = on ? E.outBack(VS.prog(sl, 0.2, 0.45)) : 0;
      sticker.style.opacity = on ? Math.min(1, sp).toFixed(3) : 0;
      sticker.style.transform = 'rotate(-12deg) scale(' + Math.max(0, sp).toFixed(3) + ')';
    }
  }
  VideoScene.define({ duration: D.duration, fps: 30, width: D.W, height: D.H, setup: setup, render: render });
})();
</script>
</body>
</html>
`;
}

// ---------- job ----------
/**
 * Tạo job bán hàng: chuẩn hoá spec, chép media, dựng cảnh + audio.json, ghi job.json (status queued, mode manual).
 * files: [{path, filename}] (ảnh/clip thật). Trả job. Render: renderJob(job.id) (server xếp hàng).
 */
export async function createSellerJob(input, files, { source = 'web' } = {}) {
  const spec = normalizeSellerSpec(input);
  const rules = loadRules();
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(2, 14);
  const id = `${stamp}-seller-${crypto.randomBytes(2).toString('hex')}`;
  const dir = path.join(JOBS, id);
  const sceneDir = path.join(dir, 'scene');
  fs.mkdirSync(sceneDir, { recursive: true });
  const logLines = [];
  try {
    const media = await prepareMedia(files, sceneDir, (l) => logLines.push(l));
    const imageCount = media.filter((m) => m.kind === 'img').length, clipCount = media.length - imageCount;
    const res = checkSpec(spec, { imageCount, clipCount });
    const script = buildScript(spec);
    const ids = assignMedia(script.beats, media);
    script.beats.forEach((b, i) => { b.media = ids[i]; });
    const label = aiLabelOn(spec) ? rules.aiLabel.text.vi : null;
    const notice = rules.categories[spec.category]?.notice?.vi || null;
    fs.writeFileSync(path.join(sceneDir, 'index.html'), sceneHtml({ beats: script.beats, duration: script.duration, media, spec, label, notice }));
    const sfx = script.beats.map((b, i) => ({ t: Math.round((b.start + (i ? 0.05 : 0.1)) * 100) / 100, name: b.kind === 'price' ? 'coin' : b.kind === 'cta' ? 'pop' : i ? 'swoosh' : 'whoosh', gain: -12 }));
    const audio = {
      music: spec.music === 'none' ? null : { style: MUSIC_STYLES.includes(spec.music) ? spec.music : 'upbeat' },
      sfx,
      voice: spec.voice === 'none' ? null : { speaker: spec.voice, lines: script.lines },
    };
    fs.writeFileSync(path.join(sceneDir, 'audio.json'), JSON.stringify(audio, null, 2));
    const [vi] = TEMPLATE_NAME[spec.template];
    const job = {
      id, templateId: `seller-${spec.template}`, templateTitle: `Video bán hàng · ${vi}`, templateSource: 'builtin', restricted: false,
      content: `${spec.name}${spec.tagline ? ' · ' + spec.tagline : ''}`, durationS: Math.ceil(script.duration), aspect: '9:16', width: 1080, height: 1920,
      mode: 'manual', hasRef: false, audio: { music: spec.music === 'none' ? 'none' : audio.music.style, voice: spec.voice, sfx: true },
      model: { alias: 'none', id: 'none', why: 'cảnh dựng bằng code, không gọi AI' }, guidanceLang: 'vi',
      status: 'queued', runAt: null, source, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      seller: { spec, aiParts: res.aiParts, aiLabel: res.aiLabel, check: res.check, media: media.map((m) => ({ kind: m.kind, name: m.name, frames: m.frames.length })) },
    };
    fs.writeFileSync(path.join(dir, 'PROMPT.md'), `# Video bán hàng (${vi})\n\nCảnh dựng bằng code (generator/vn-seller.mjs), không gọi AI.\n\nSản phẩm: ${spec.name}${spec.say ? ` (đọc: ${spec.say})` : ''}\n\nLời đọc:\n${script.lines.map((l) => `- ${l.t}s: ${l.text}${l.say ? `  (đọc: ${l.say})` : ''}`).join('\n')}\n`);
    fs.writeFileSync(path.join(dir, 'brief.json'), JSON.stringify({ seller: spec, beats: script.beats, check: res.check }, null, 2));
    fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job, null, 2));
    const log = logTo(job);
    log(`tạo video bán hàng: mẫu ${spec.template}, ${script.duration}s, ${media.length} ảnh/clip, giọng ${spec.voice}, nhãn AI ${label ? 'bật' : 'tắt'} (thành phần AI: ${res.aiParts.join(', ') || 'không'}) (từ ${source})`);
    for (const l of logLines) log(l);
    log(`soát: ${res.check.counts.warn} cảnh báo, ${res.check.counts.info} lưu ý`);
    return readJob(id);
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}

/** Kiểm job có phải video bán hàng không. */
export const isSellerJob = (job) => !!job?.seller;
export { jobDir };
