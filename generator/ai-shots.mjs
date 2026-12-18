// "Cú AI trong cảnh" (tự mang key OpenRouter): chèn 1–3 cú AI vào video đã dựng (jobs/<id>/out.mp4 → jobs/<id>/ai.mp4).
//   - clip AI: POST /api/v1/videos (image-to-video), khung đầu = ảnh chụp cảnh code đúng tại mốc chèn → cú AI nối liền cảnh.
//   - ảnh AI: POST /api/v1/images (ảnh chụp cảnh làm ảnh tham chiếu) → chèn ảnh tĩnh có lia chậm, làm nền/chất liệu cho đoạn đó.
// Luồng bắt buộc: báo giá (quote) → người dùng bấm xác nhận đúng số tiền (confirm) → mới gọi API trả phí.
//   - Giá lấy từ OpenRouter lúc báo (GET /api/v1/videos/models: pricing_skus $/giây; ảnh: /images/models/<id>/endpoints, đơn vị "image").
//     Không quy được ra $/cú (giá theo token, megapixel...) → KHÔNG báo giá, KHÔNG cho chạy.
//   - Trần chi mỗi video (mặc định $1, người dùng đổi được, tối đa $20): đã chi (lấy số lớn hơn giữa báo giá và thực tính) + báo giá mới ≤ trần.
//   - Báo giá hết hạn sau 15 phút, mỗi báo giá chỉ chạy 1 lần; KHÔNG tự thử lại POST trả phí (lỗi là dừng, báo lại).
// Khoá: generator/user-key.mjs (aiKeys.openrouter, hoặc dùng lại llmKeys.openrouter). Chỉ gửi tới https://openrouter.ai;
//   tải kết quả: chỉ gửi khoá khi URL cùng origin, chuyển hướng thì đi tiếp KHÔNG kèm khoá; không bao giờ ghi khoá ra log/job/response.
// Thử nghiệm: LUMREELS_OPENROUTER_ORIGIN chỉ nhận http(s)://localhost|127.0.0.1|[::1]:<port> (server giả), host khác → từ chối.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import dns from 'node:dns';
import { run, probe } from '../engine/lib.mjs';
import { readAiKey, userHome, AI_KEY_ORIGIN } from './user-key.mjs';
import { readJob, jobDir, logTo } from './jobs.mjs';

export const MAX_SHOTS = 3;
export const DEFAULT_CAP_USD = 1;
export const MAX_CAP_USD = 20;
export const QUOTE_TTL_MS = 15 * 60 * 1000;
export const MAX_DOWNLOAD_BYTES = 300 * 1024 ** 2;
export const KINDS = ['video', 'image'];
export const RESOLUTIONS = ['480p', '720p', '1080p'];
const POLL_MS = () => Math.max(50, Number(process.env.LUMREELS_AI_POLL_MS) || 5000);
const POLL_TIMEOUT_MS = () => Math.max(1000, Number(process.env.LUMREELS_AI_TIMEOUT_MS) || 15 * 60 * 1000);
const MODEL_RE = /^[a-z0-9][\w.-]{0,63}\/[\w.:-]{1,96}$/i;

export class AiShotError extends Error {
  constructor(message, code, status = 400) { super(message); this.code = code; this.status = status; }
}

/** Origin gọi API: https://openrouter.ai; biến thử nghiệm chỉ được trỏ vào loopback. */
export function apiOrigin() {
  const raw = String(process.env.LUMREELS_OPENROUTER_ORIGIN || '').trim();
  if (!raw) return AI_KEY_ORIGIN;
  let u;
  try { u = new URL(raw); } catch { throw new AiShotError('LUMREELS_OPENROUTER_ORIGIN sai dạng', 'bad_origin'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (!local || !['http:', 'https:'].includes(u.protocol) || u.username || u.password || (u.pathname && u.pathname !== '/') || u.search || u.hash) {
    throw new AiShotError('LUMREELS_OPENROUTER_ORIGIN chỉ được trỏ vào localhost (server thử nghiệm); không gửi khoá', 'bad_origin');
  }
  return u.origin;
}

// ---- cài đặt (không bí mật): <LUMREELS_HOME>/ai-shots.json { capUsd } ----
const settingsFile = () => path.join(userHome(), 'ai-shots.json');
export function readSettings() {
  try {
    const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    const cap = Number(j.capUsd);
    return { capUsd: Number.isFinite(cap) && cap > 0 && cap <= MAX_CAP_USD ? cap : DEFAULT_CAP_USD };
  } catch { return { capUsd: DEFAULT_CAP_USD }; }
}
export function saveSettings({ capUsd }) {
  const cap = Math.round(Number(capUsd) * 100) / 100;
  if (!Number.isFinite(cap) || cap <= 0 || cap > MAX_CAP_USD) throw new AiShotError(`Trần chi mỗi video phải từ $0.01 đến $${MAX_CAP_USD}`, 'bad_cap');
  fs.mkdirSync(userHome(), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify({ capUsd: cap }, null, 2));
  return readSettings();
}

// ---- gọi API (khoá chỉ đi tới apiOrigin()) ----
function needKey() {
  const k = readAiKey();
  if (!k) throw new AiShotError('Chưa có khoá OpenRouter. Dán khoá trong mục "Cú AI" rồi thử lại.', 'no_key', 412);
  return k.key;
}
/** Xoá khoá khỏi chuỗi lỗi trả về (phòng API dội lại khoá). */
function scrub(s, key) {
  let t = String(s ?? '').slice(0, 300);
  if (key) t = t.split(key).join('••••');
  return t.replace(/\bsk-or-[A-Za-z0-9_-]{8,}/g, 'sk-or-••••').replace(/(bearer\s+)\S+/gi, '$1••••');
}
async function api(pathname, { method = 'GET', body, key, timeoutMs = 30000 } = {}) {
  const origin = apiOrigin();
  const r = await fetch(origin + pathname, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://github.com/lumtekvn/lumreels', 'X-Title': 'LumReels' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual', // không theo chuyển hướng: khoá không đi sang host khác
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await r.text();
  let j = null;
  try { j = JSON.parse(text); } catch { /* không phải JSON */ }
  if (r.status >= 300) {
    const msg = j?.error?.message || j?.error || text;
    const human = r.status === 401 ? 'Khoá OpenRouter không hợp lệ (401). Bấm "Xoá khoá" rồi dán lại khoá đúng'
      : r.status === 402 ? 'Tài khoản OpenRouter không đủ tiền (402). Nạp thêm hoặc chọn model rẻ hơn'
      : r.status === 429 ? 'OpenRouter đang giới hạn lượt gọi (429), thử lại sau'
      : `OpenRouter trả lỗi ${r.status}`;
    throw new AiShotError(`${human}: ${scrub(typeof msg === 'string' ? msg : JSON.stringify(msg), key)}`, 'api_' + r.status, r.status === 401 ? 401 : 502);
  }
  if (!j || typeof j !== 'object') throw new AiShotError('OpenRouter trả về dữ liệu không đọc được', 'bad_json', 502);
  return j;
}

// ---- tải file kết quả: chặn IP nội bộ (kể cả sau khi phân giải tên, ghim đúng IP đã kiểm vào kết nối), đếm byte theo luồng ----
/** IP không được tải về: loopback, mạng riêng, link-local, CGNAT, multicast, IPv6 ULA/link-local, 6to4/Teredo/NAT64 bọc IP khác. */
export function isBlockedIp(ip) {
  const v = net.isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (v === 6) {
    const x = ip.toLowerCase().replace(/^\[|\]$/g, '');
    const mapped = /^(?:0{0,4}:){0,5}:?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x) || /^::(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapped) return isBlockedIp(mapped[1]);
    if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(x)) return true; // ::ffff:7f00:1 dạng hex
    return x === '::' || x === '::1' || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || /^ff/.test(x) || /^2002:/.test(x) || /^2001:0{0,4}:/.test(x) || /^64:ff9b:/.test(x);
  }
  return true; // không phải IP → chặn
}
const LOOP_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1'];
const isLoopHost = (h) => LOOP_HOSTS.includes(h);
/** Chế độ thử (origin API là loopback) thì cho loopback; còn lại mọi IP nội bộ đều bị chặn. */
function ipAllowed(ip, testMode) {
  if (testMode && (ip === '127.0.0.1' || ip === '::1')) return true;
  return !isBlockedIp(ip);
}
/** GET 1 URL bằng http/https của Node, lookup tự kiểm IP (kết nối dùng đúng IP vừa kiểm, không phân giải lại). Trả IncomingMessage. */
function getPinned(u, headers, testMode, timeoutMs) {
  return new Promise((resolve, reject) => {
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && !ipAllowed(host, testMode)) return reject(new AiShotError('Link kết quả trỏ vào mạng nội bộ, không tải', 'blocked_ip', 502));
    const lookup = (hostname, opts, cb) => {
      dns.lookup(hostname, { all: true }, (err, addrs) => {
        if (err) return cb(err);
        const ok = addrs.find((a) => ipAllowed(a.address, testMode));
        if (!ok || addrs.some((a) => !ipAllowed(a.address, testMode))) return cb(new AiShotError('Link kết quả trỏ vào mạng nội bộ, không tải', 'blocked_ip', 502));
        if (opts && opts.all) return cb(null, [ok]);
        cb(null, ok.address, ok.family);
      });
    };
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.get(u, { headers, lookup, timeout: timeoutMs }, resolve);
    req.on('timeout', () => req.destroy(new AiShotError('Tải kết quả quá lâu', 'download', 504)));
    req.on('error', (e) => reject(e instanceof AiShotError ? e : new AiShotError('Tải kết quả lỗi mạng: ' + String(e.message || e).slice(0, 120), 'download', 502)));
  });
}

/**
 * Tải file kết quả: cùng origin → kèm khoá; bị chuyển hướng → đi tiếp KHÔNG kèm khoá (tối đa 3 bước).
 * Chỉ https (loopback http chỉ khi origin API là loopback = chế độ thử). Chặn IP nội bộ sau phân giải.
 * Đọc theo luồng, vượt maxBytes thì huỷ ngay (không cần Content-Length), không ghi file dở.
 */
export async function download(urlStr, file, key, { maxBytes = MAX_DOWNLOAD_BYTES, timeoutMs = 5 * 60 * 1000 } = {}) {
  const origin = apiOrigin();
  const testMode = isLoopHost(new URL(origin).hostname);
  let u;
  try { u = new URL(urlStr); } catch { throw new AiShotError('Link kết quả sai dạng', 'bad_url', 502); }
  const okProto = (x) => x.protocol === 'https:' || (testMode && x.protocol === 'http:' && isLoopHost(x.hostname));
  if (!okProto(u) || u.username || u.password) throw new AiShotError('Link kết quả không phải https', 'bad_url', 502);
  let res = await getPinned(u, u.origin === origin && key ? { Authorization: `Bearer ${key}` } : {}, testMode, timeoutMs);
  for (let hop = 0; res.statusCode >= 300 && res.statusCode < 400; hop++) {
    const loc = res.headers.location;
    res.resume();
    if (!loc || hop >= 3) throw new AiShotError('Chuyển hướng quá nhiều lần', 'download', 502);
    const next = new URL(loc, u);
    if (!okProto(next) || next.username || next.password) throw new AiShotError('Link chuyển hướng không phải https', 'bad_url', 502);
    res = await getPinned(next, {}, testMode, timeoutMs); // KHÔNG kèm khoá
    u = next;
  }
  if (res.statusCode !== 200) { res.resume(); throw new AiShotError(`Tải kết quả lỗi ${res.statusCode}`, 'download', 502); }
  if (Number(res.headers['content-length'] || 0) > maxBytes) { res.destroy(); throw new AiShotError('File kết quả quá lớn', 'too_big', 502); }
  const chunks = []; let size = 0;
  try {
    for await (const c of res) {
      size += c.length;
      if (size > maxBytes) { res.destroy(); throw new AiShotError('File kết quả quá lớn', 'too_big', 502); }
      chunks.push(c);
    }
  } catch (e) { throw e instanceof AiShotError ? e : new AiShotError('Tải kết quả bị ngắt', 'download', 502); }
  if (size < 100) throw new AiShotError('File kết quả rỗng', 'too_big', 502);
  fs.writeFileSync(file, Buffer.concat(chunks, size));
  return size;
}

/**
 * Kiểm khoá trước khi lưu: GET /api/v1/key (miễn phí, không tốn credit). Chỉ gửi tới apiOrigin().
 * Trả { valid: true|false|null, status, code }: null = không kết luận được (mất mạng, OpenRouter lỗi). Không ném, không trả khoá.
 */
export async function checkAiKey(key) {
  try {
    const r = await fetch(apiOrigin() + '/api/v1/key', { headers: { Authorization: `Bearer ${key}` }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    try { await r.body?.cancel(); } catch { /* bỏ qua */ }
    const s = r.status;
    return { valid: s === 200 ? true : s === 401 || s === 403 ? false : null, status: s, code: s === 200 ? 'ok' : s === 401 ? 'invalid' : s === 403 ? 'forbidden' : s === 429 ? 'rate_limited' : 'unknown' };
  } catch (e) {
    if (e instanceof AiShotError) throw e; // origin thử nghiệm sai luật
    return { valid: null, status: null, code: 'network' };
  }
}

// ---- danh sách model + giá ----
const modelCache = new Map(); // kind → { at, list }
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < 100 ? n : null; };

/** Model clip: [{ id, name, durations[], resolutions[], aspects[], skus{} }] (cache 10 phút). */
export async function listModels(kind = 'video', { fresh = false } = {}) {
  if (!KINDS.includes(kind)) throw new AiShotError('kind phải là video|image', 'bad_kind');
  const hit = modelCache.get(kind);
  if (!fresh && hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.list;
  const key = needKey();
  const j = await api(kind === 'video' ? '/api/v1/videos/models' : '/api/v1/images/models', { key });
  const data = Array.isArray(j.data) ? j.data : [];
  const list = data.filter((m) => m && typeof m.id === 'string' && MODEL_RE.test(m.id)).slice(0, 200).map((m) => (kind === 'video' ? {
    id: m.id, name: String(m.name || m.id).slice(0, 80),
    durations: (Array.isArray(m.supported_durations) ? m.supported_durations : []).map(Number).filter((d) => Number.isInteger(d) && d > 0 && d <= 30),
    resolutions: (Array.isArray(m.supported_resolutions) ? m.supported_resolutions : []).map(String).slice(0, 10),
    aspects: (Array.isArray(m.supported_aspect_ratios) ? m.supported_aspect_ratios : []).map(String).slice(0, 10),
    firstFrame: Array.isArray(m.supported_frame_images) ? m.supported_frame_images.includes('first_frame') : true,
    skus: Object.fromEntries(Object.entries(m.pricing_skus && typeof m.pricing_skus === 'object' ? m.pricing_skus : {}).map(([k, v]) => [String(k).slice(0, 60), num(v)]).filter(([, v]) => v !== null)),
  } : { id: m.id, name: String(m.name || m.id).slice(0, 80) }));
  modelCache.set(kind, { at: Date.now(), list });
  return list;
}

/** Giá clip $/giây theo SKU: ưu tiên SKU đúng độ phân giải, rồi SKU chung. Trả { sku, perSecond } hoặc null. */
export function videoPrice(skus, { resolution = '720p', audio = false } = {}) {
  const base = audio ? 'duration_seconds_with_audio' : 'duration_seconds_without_audio';
  const res = String(resolution).toLowerCase();
  for (const sku of [`${base}_${res}`, base, 'duration_seconds']) if (skus && skus[sku] != null) return { sku, perSecond: skus[sku] };
  return null;
}
/** Giá ảnh: chỉ nhận đơn vị "image" (giá cố định/ảnh). Trả { unit, perImage } hoặc null. */
export async function imagePrice(model) {
  if (!MODEL_RE.test(model)) throw new AiShotError('Mã model sai dạng', 'bad_model');
  const key = needKey();
  const j = await api(`/api/v1/images/models/${model.split('/').map(encodeURIComponent).join('/')}/endpoints`, { key });
  const eps = Array.isArray(j.data) ? j.data : Array.isArray(j.data?.endpoints) ? j.data.endpoints : Array.isArray(j.endpoints) ? j.endpoints : [j];
  let best = null;
  for (const ep of eps) {
    for (const p of Array.isArray(ep?.pricing) ? ep.pricing : []) {
      const c = num(p.cost_usd);
      if (p.unit === 'image' && c !== null && !p.variant && (best === null || c > best)) best = c; // lấy giá cao nhất: báo dư còn hơn báo thiếu
    }
  }
  return best === null ? null : { unit: 'image', perImage: best };
}

// ---- thư mục + sổ chi của từng video ----
const aiDir = (id) => path.join(jobDir(id), 'ai');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); };
const quoteFile = (id) => path.join(aiDir(id), 'quote.json');
const spendFile = (id) => path.join(aiDir(id), 'spend.json');
const runFile = (id) => path.join(aiDir(id), 'run.json');
const round4 = (x) => Math.round(x * 10000) / 10000;

/** Đã chi cho video này (USD): mỗi lượt tính số lớn hơn giữa báo giá và thực tính (chưa có thực tính → báo giá). */
export function spentUsd(id) {
  const s = readJson(spendFile(id), { entries: [] });
  return round4((s.entries || []).reduce((a, e) => a + Math.max(Number(e.quotedUsd) || 0, Number(e.actualUsd) || 0), 0));
}

/** Mốc chèn: n cú dài d giây, khoảng cảnh code giữa các cú bằng nhau, không chồng nhau. at[] (giây) người dùng nhập thì kiểm rồi dùng. */
export function placeShots(D, n, d, at) {
  if (!(D > 0)) throw new AiShotError('Không đọc được độ dài video', 'no_video');
  if (n * d > D * 0.8 + 1e-9) throw new AiShotError(`${n} cú × ${d} giây dài quá so với video ${D.toFixed(1)} giây (tổng cú AI tối đa 4/5 video)`, 'too_long');
  let starts;
  if (Array.isArray(at) && at.length) {
    if (at.length !== n) throw new AiShotError('Số mốc chèn phải bằng số cú', 'bad_at');
    starts = at.map(Number);
    if (starts.some((s) => !Number.isFinite(s) || s < 0 || s + d > D + 1e-6)) throw new AiShotError('Mốc chèn nằm ngoài video', 'bad_at');
  } else {
    const gap = (D - n * d) / (n + 1); // chia đều phần cảnh code còn lại ra trước/giữa/sau các cú
    starts = Array.from({ length: n }, (_, i) => gap * (i + 1) + d * i);
  }
  starts = starts.map((s) => Math.floor(s * 100) / 100).sort((a, b) => a - b);
  for (let i = 1; i < starts.length; i++) if (starts[i] < starts[i - 1] + d - 1e-6) throw new AiShotError('Các cú AI chồng lên nhau, chọn mốc cách xa hơn', 'overlap');
  return starts;
}

async function videoInfo(file) {
  const pr = await probe(file);
  const v = pr?.streams?.find((s) => s.width) || null;
  const D = Number(pr?.format?.duration);
  if (!v || !(D > 0)) return null;
  const [a, b] = String(v.r_frame_rate || '30/1').split('/').map(Number);
  return { width: v.width, height: v.height, fps: a && b ? Math.round((a / b) * 1000) / 1000 : 30, duration: D, hasAudio: !!pr.streams.find((s) => s.codec_name && !s.width) };
}
const outFile = (id) => path.join(jobDir(id), 'out.mp4');
const ratioOf = (job) => (['9:16', '16:9', '4:3', '3:4'].includes(job.aspect) ? job.aspect : '9:16');

/**
 * Báo giá. opts = { kind: video|image, model, count 1–3, durS, resolution, prompt, at? }.
 * Không gọi API trả phí (chỉ đọc bảng giá). Ghi jobs/<id>/ai/quote.json; trả quote (không có khoá).
 */
export async function quoteShots(id, opts = {}) {
  const job = readJob(id);
  if (!job) throw new AiShotError('Không thấy video', 'no_job', 404);
  if (!fs.existsSync(outFile(id))) throw new AiShotError('Video chưa dựng xong (chưa có out.mp4)', 'no_video', 409);
  if (busy.has(id)) throw new AiShotError('Video này đang chạy cú AI, chờ xong đã', 'busy', 409);
  const kind = KINDS.includes(opts.kind) ? opts.kind : 'video';
  const model = String(opts.model || '').trim();
  if (!MODEL_RE.test(model)) throw new AiShotError('Chọn model', 'bad_model');
  const count = Number(opts.count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > MAX_SHOTS) throw new AiShotError(`Số cú AI từ 1 đến ${MAX_SHOTS}`, 'bad_count');
  const prompt = String(opts.prompt || '').trim().slice(0, 800) || `Bring this frame to life with subtle cinematic camera motion. Keep the same colors, layout and on-screen text. Topic: ${String(job.content).slice(0, 300)}`;
  const resolution = RESOLUTIONS.includes(opts.resolution) ? opts.resolution : '720p';
  const info = await videoInfo(outFile(id));
  if (!info) throw new AiShotError('Không đọc được out.mp4', 'no_video', 409);
  const aspect = ratioOf(job);
  // độ dài mỗi cú: số nguyên 1–30 giây (không làm tròn ngầm: 0.4 → lỗi, không thành 0 → báo giá $0)
  const rawDur = opts.durS === undefined || opts.durS === null || opts.durS === '' || (typeof opts.durS === 'number' && Number.isNaN(opts.durS)) ? (kind === 'video' ? 5 : 3) : Number(opts.durS);
  if (!Number.isInteger(rawDur) || rawDur < 1 || rawDur > 30) throw new AiShotError('Độ dài mỗi cú phải là số giây nguyên từ 1 đến 30', 'bad_duration');
  let durS = rawDur;
  let unit;
  if (kind === 'video') {
    const m = (await listModels('video')).find((x) => x.id === model);
    if (!m) throw new AiShotError('Model không có trong danh sách video của OpenRouter', 'bad_model');
    if (!m.firstFrame) throw new AiShotError('Model này không nhận khung đầu (first_frame)', 'no_first_frame');
    if (m.aspects.length && !m.aspects.includes(aspect)) throw new AiShotError(`Model không hỗ trợ khung ${aspect}`, 'bad_aspect');
    if (m.resolutions.length && !m.resolutions.map((r) => r.toLowerCase()).includes(resolution)) throw new AiShotError(`Model không có độ phân giải ${resolution}`, 'bad_resolution');
    if (m.durations.length) { const ds = [...m.durations].sort((a, b) => a - b); durS = ds.find((d) => d >= durS) ?? ds.at(-1); }
    const p = videoPrice(m.skus, { resolution, audio: false });
    if (!p) throw new AiShotError('Model này tính giá kiểu khác (theo token...), app chưa quy ra $/cú được nên không chạy. Chọn model có giá theo giây.', 'no_price', 422);
    unit = { kind: 'second', usd: p.perSecond, sku: p.sku };
  } else {
    durS = Math.min(Math.max(durS, 2), 8);
    const p = await imagePrice(model);
    if (!p) throw new AiShotError('Model ảnh này không có giá cố định theo ảnh, app chưa quy ra $/ảnh được nên không chạy.', 'no_price', 422);
    unit = { kind: 'image', usd: p.perImage, sku: 'output_image' };
  }
  if (!Number.isInteger(durS) || durS < 1 || durS > 30) throw new AiShotError('Model trả độ dài không hợp lệ', 'bad_duration');
  const starts = placeShots(info.duration, count, durS, opts.at);
  const perShotUsd = round4(unit.kind === 'second' ? unit.usd * durS : unit.usd);
  const totalUsd = round4(perShotUsd * count);
  if (!(totalUsd > 0)) throw new AiShotError('Báo giá ra $0, app không chạy khi không quy được giá thật', 'zero_price', 422);
  const { capUsd } = readSettings();
  const spent = spentUsd(id);
  const quote = {
    id: crypto.randomBytes(6).toString('hex'), jobId: id, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + QUOTE_TTL_MS).toISOString(),
    kind, model, resolution, aspect, prompt, durS, count,
    shots: starts.map((s, i) => ({ i, startS: s, durS })),
    unit, perShotUsd, totalUsd, capUsd, spentUsd: spent, overCap: spent + totalUsd > capUsd + 1e-9, status: 'pending',
    formula: unit.kind === 'second' ? `${count} × ${durS}s × $${unit.usd}/s` : `${count} × $${unit.usd}/ảnh`,
  };
  writeJson(quoteFile(id), quote);
  logTo(job)(`cú AI: báo giá ${quote.id} ${kind} ${model} ${quote.formula} = $${totalUsd} (đã chi $${spent}, trần $${capUsd}${quote.overCap ? ', VƯỢT TRẦN' : ''})`);
  return quote;
}

// ---- chạy (sau khi xác nhận) ----
const busy = new Set();
export const aiBusy = (id) => busy.has(id);

/** Trạng thái cho UI: báo giá đang chờ, lượt chạy gần nhất, đã chi, file ra. */
export function shotsState(id) {
  const job = readJob(id);
  if (!job) return null;
  const q = readJson(quoteFile(id), null);
  let run = readJson(runFile(id), null);
  if (run?.status === 'running' && !busy.has(id)) { // server tắt giữa chừng: không còn ai chạy → báo bị ngắt (không tự chạy lại vì tốn tiền)
    run = { ...run, status: 'interrupted', error: run.error || 'Bị ngắt giữa chừng (server tắt). Kiểm lịch sử trên openrouter.ai trước khi chạy lại.' };
    writeJson(runFile(id), run);
  }
  return {
    quote: q, run, busy: busy.has(id), spentUsd: spentUsd(id), settings: readSettings(),
    output: fs.existsSync(path.join(jobDir(id), 'ai.mp4')) ? `/jobs/${id}/ai.mp4` : null,
  };
}

/**
 * Người dùng xác nhận báo giá: phải gửi đúng quoteId + totalUsd đang hiện trên màn (chống bấm vào báo giá cũ).
 * Ghi sổ chi TRƯỚC khi gọi API (giữ chỗ trong trần), rồi chạy nền. Trả { started, quote }.
 */
export function confirmShots(id, { quoteId, totalUsd } = {}, { log } = {}) {
  const job = readJob(id);
  if (!job) throw new AiShotError('Không thấy video', 'no_job', 404);
  if (busy.has(id)) throw new AiShotError('Video này đang chạy cú AI', 'busy', 409);
  const q = readJson(quoteFile(id), null);
  if (!q || q.id !== quoteId) throw new AiShotError('Báo giá không còn, bấm Báo giá lại', 'stale_quote', 409);
  if (q.status !== 'pending') throw new AiShotError('Báo giá này đã chạy rồi, bấm Báo giá lại nếu muốn chạy tiếp', 'used_quote', 409);
  if (Date.parse(q.expiresAt) < Date.now()) throw new AiShotError('Báo giá đã hết hạn (15 phút), bấm Báo giá lại', 'expired', 409);
  if (!(Number(q.totalUsd) > 0) || !(Number(totalUsd) > 0)) throw new AiShotError('Số tiền báo giá phải lớn hơn $0', 'bad_amount', 409);
  if (Math.abs(Number(totalUsd) - q.totalUsd) > 1e-6) throw new AiShotError('Số tiền xác nhận không khớp báo giá', 'amount_mismatch', 409);
  const { capUsd } = readSettings();
  const spent = spentUsd(id);
  if (spent + q.totalUsd > capUsd + 1e-9) throw new AiShotError(`Vượt trần chi mỗi video: đã chi $${spent} + $${q.totalUsd} > $${capUsd}`, 'over_cap', 402);
  needKey();
  busy.add(id);
  q.status = 'running'; q.confirmedAt = new Date().toISOString();
  writeJson(quoteFile(id), q);
  const s = readJson(spendFile(id), { entries: [] });
  s.entries.push({ quoteId: q.id, quotedUsd: q.totalUsd, actualUsd: null, at: q.confirmedAt });
  writeJson(spendFile(id), s);
  const done = runShots(id, q, { log: log || logTo(job) }).finally(() => busy.delete(id));
  return { started: true, quote: q, done };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function grabFrame(src, t, file) {
  const r = await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', src, '-frames:v', '1', '-vf', "scale='min(1280,iw)':-2", '-q:v', '3', file], { timeoutMs: 60000 });
  if (r.code !== 0 || !fs.existsSync(file)) throw new AiShotError('Không chụp được khung cảnh: ' + r.out.slice(-200), 'frame', 500);
  return 'data:image/jpeg;base64,' + fs.readFileSync(file).toString('base64');
}

/**
 * POST trả phí, KHÔNG thử lại. charged(): gọi khi POST có thể đã bị tính tiền (OpenRouter nhận job, hoặc lỗi mạng giữa chừng
 * nên không biết). Chỉ những mã từ chối chắc chắn chưa tính tiền (NOT_CHARGED: yêu cầu sai 400, khoá sai 401, hết tiền 402,
 * cấm 403, không có model 404, dữ liệu sai 422, quá tải lượt 429) mới không gọi. 3xx/5xx (vd 502/504 cổng hết giờ khi
 * OpenRouter có thể đã nhận job) và mọi lỗi khác: coi như có thể đã tính → không hoàn giữ chỗ.
 */
export const NOT_CHARGED_STATUS = new Set([400, 401, 402, 403, 404, 422, 429]);
/** Lỗi từ api() có chắc là OpenRouter từ chối trước khi tính tiền không. */
export function surelyNotCharged(e) {
  const m = e instanceof AiShotError && /^api_(\d+)$/.exec(String(e.code || ''));
  return !!m && NOT_CHARGED_STATUS.has(Number(m[1]));
}
async function paidPost(pathname, body, key, timeoutMs, charged) {
  try {
    const j = await api(pathname, { method: 'POST', body, key, timeoutMs });
    charged();
    return j;
  } catch (e) {
    if (!surelyNotCharged(e)) charged(); // 3xx/5xx, lỗi mạng/timeout/JSON lạ: coi như có thể đã tính
    throw e;
  }
}

async function genVideoShot(q, shot, frameUrl, dir, key, setRun, charged) {
  const body = {
    model: q.model, prompt: q.prompt, duration: q.durS, resolution: q.resolution, aspect_ratio: q.aspect, generate_audio: false,
    frame_images: [{ type: 'image_url', image_url: { url: frameUrl }, frame_type: 'first_frame' }],
  };
  const sub = await paidPost('/api/v1/videos', body, key, 60000, charged); // KHÔNG thử lại: POST tốn tiền
  const vid = String(sub.id || '');
  if (!/^[\w-]{1,128}$/.test(vid)) throw new AiShotError('OpenRouter trả mã job lạ', 'bad_id', 502);
  setRun({ remoteId: vid, state: 'pending' });
  const until = Date.now() + POLL_TIMEOUT_MS();
  let st;
  for (;;) {
    await sleep(POLL_MS());
    try { st = await api(`/api/v1/videos/${encodeURIComponent(vid)}`, { key }); } catch (e) {
      if (Date.now() > until) throw e;
      continue; // GET hỏi trạng thái không tốn tiền: lỗi mạng thì hỏi tiếp
    }
    setRun({ state: String(st.status || '') });
    if (['completed', 'failed', 'cancelled', 'expired'].includes(st.status)) break;
    if (Date.now() > until) throw new AiShotError('Chờ quá lâu, job vẫn chưa xong (xem trên openrouter.ai)', 'timeout', 504);
  }
  if (st.status !== 'completed') throw new AiShotError(`Clip AI ${st.status}: ${scrub(typeof st.error === 'string' ? st.error : st.error?.message || '', key)}`, 'remote_' + st.status, 502);
  const url = Array.isArray(st.unsigned_urls) && st.unsigned_urls[0];
  if (!url) throw new AiShotError('Không có link tải kết quả', 'no_url', 502);
  const file = path.join(dir, `shot-${shot.i + 1}.mp4`);
  await download(url, file, key);
  return { file, costUsd: num(st.usage?.cost) };
}

async function genImageShot(q, shot, frameUrl, dir, key, charged) {
  const body = { model: q.model, prompt: q.prompt, n: 1, aspect_ratio: q.aspect, response_format: 'b64_json', input_references: [{ type: 'image_url', image_url: { url: frameUrl } }] };
  const j = await paidPost('/api/v1/images', body, key, 180000, charged);
  const d = Array.isArray(j.data) && j.data[0];
  if (!d) throw new AiShotError('OpenRouter không trả ảnh', 'no_image', 502);
  const file = path.join(dir, `shot-${shot.i + 1}.png`);
  if (typeof d.b64_json === 'string') {
    const buf = Buffer.from(d.b64_json, 'base64');
    if (buf.length < 100 || buf.length > 50 * 1024 ** 2) throw new AiShotError('Ảnh trả về rỗng hoặc quá lớn', 'too_big', 502);
    fs.writeFileSync(file, buf);
  } else if (typeof d.url === 'string') await download(d.url, file, key);
  else throw new AiShotError('Ảnh trả về không đọc được', 'no_image', 502);
  return { file, costUsd: num(j.usage?.cost) };
}

/** Ghép: thay các đoạn [start, start+d) của out.mp4 bằng cú AI (co/cắt về đúng khung, đủ độ dài), giữ nguyên tiếng gốc. */
export async function spliceShots(src, shots, dst, { kind = 'video', label = '' } = {}) {
  const info = await videoInfo(src);
  if (!info) throw new AiShotError('Không đọc được video gốc', 'no_video', 500);
  const { width: W, height: H, fps, duration: D } = info;
  const sorted = [...shots].sort((a, b) => a.startS - b.startS);
  const args = ['-y', '-v', 'error', '-i', src];
  for (const s of sorted) {
    if (kind === 'image') args.push('-loop', '1', '-t', String(s.durS), '-i', s.file);
    else args.push('-i', s.file);
  }
  const parts = []; const labels = [];
  let cur = 0;
  const norm = `setsar=1,fps=${fps},format=yuv420p`;
  sorted.forEach((s, k) => {
    if (s.startS > cur + 0.01) { parts.push(`[0:v]trim=start=${cur}:end=${s.startS},setpts=PTS-STARTPTS,${norm}[a${k}]`); labels.push(`[a${k}]`); }
    const d = s.durS;
    const fit = kind === 'image'
      ? `scale=${Math.ceil(W * 1.12)}:${Math.ceil(H * 1.12)}:force_original_aspect_ratio=increase,crop=${W}:${H}:x='(iw-ow)*t/${d}':y='(ih-oh)/2'`
      : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`;
    parts.push(`[${k + 1}:v]${fit},${norm},tpad=stop_mode=clone:stop_duration=${d},trim=duration=${d},setpts=PTS-STARTPTS[s${k}]`);
    labels.push(`[s${k}]`);
    cur = s.startS + d;
  });
  if (cur < D - 0.01) { parts.push(`[0:v]trim=start=${cur},setpts=PTS-STARTPTS,${norm}[tail]`); labels.push('[tail]'); }
  parts.push(`${labels.join('')}concat=n=${labels.length}:v=1:a=0[v]`);
  args.push('-filter_complex', parts.join(';'), '-map', '[v]');
  if (info.hasAudio) args.push('-map', '0:a:0', '-c:a', 'copy');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-t', String(D), '-movflags', '+faststart',
    '-metadata', `comment=Contains AI-generated shots${label ? ': ' + label : ''}`, dst);
  const r = await run('ffmpeg', args, { timeoutMs: 10 * 60 * 1000 });
  if (r.code !== 0 || !fs.existsSync(dst)) throw new AiShotError('Ghép cú AI lỗi: ' + r.out.slice(-300), 'splice', 500);
  return videoInfo(dst);
}

async function runShots(id, q, { log }) {
  const dir = aiDir(id);
  const state = { quoteId: q.id, startedAt: new Date().toISOString(), status: 'running', shots: q.shots.map((s) => ({ ...s, state: 'waiting' })), error: null, actualUsd: null };
  const save = () => writeJson(runFile(id), state);
  save();
  let key;
  const made = [];
  let chargedShots = 0; // số cú đã gửi POST mà có thể đã bị tính tiền
  const charged = () => { chargedShots++; };
  try {
    key = needKey();
    for (const shot of q.shots) {
      const rs = state.shots[shot.i];
      const setRun = (p) => { Object.assign(rs, p); save(); };
      setRun({ state: 'frame' });
      const frameUrl = await grabFrame(outFile(id), shot.startS, path.join(dir, `frame-${shot.i + 1}.jpg`));
      setRun({ state: 'submitting' });
      log(`cú AI ${shot.i + 1}/${q.count}: gửi ${q.kind} ${q.model} (khung đầu tại ${shot.startS}s, ${shot.durS}s)`);
      const r = q.kind === 'image' ? await genImageShot(q, shot, frameUrl, dir, key, charged) : await genVideoShot(q, shot, frameUrl, dir, key, setRun, charged);
      setRun({ state: 'done', costUsd: r.costUsd });
      made.push({ ...shot, file: r.file });
      log(`cú AI ${shot.i + 1}: xong${r.costUsd != null ? `, OpenRouter tính $${r.costUsd}` : ''}`);
    }
  } catch (e) {
    state.error = scrub(e.message, key);
    log(`cú AI lỗi (không tự thử lại): ${state.error}`);
  }
  const costs = state.shots.map((s) => s.costUsd).filter((c) => c != null);
  state.actualUsd = costs.length ? round4(costs.reduce((a, b) => a + b, 0)) : null;
  // OpenRouter tính cao hơn báo giá > 20% (sai SKU, đổi giá...) → ghi lại để UI báo rõ, sổ chi tính theo số thực
  if (state.actualUsd != null && state.actualUsd > q.totalUsd * 1.2 + 1e-9) { state.overQuote = true; log(`cú AI: OpenRouter tính $${state.actualUsd}, cao hơn báo giá $${q.totalUsd}`); }
  const sp = readJson(spendFile(id), { entries: [] });
  const ent = sp.entries.find((x) => x.quoteId === q.id);
  if (ent) {
    ent.actualUsd = state.actualUsd; ent.shotsDone = made.length;
    // hoàn phần giữ chỗ chỉ cho các cú chắc chắn chưa bị tính (mã trong NOT_CHARGED_STATUS, lỗi trước khi gửi); 5xx/3xx không hoàn
    const kept = round4(chargedShots * q.perShotUsd);
    if (kept < ent.quotedUsd) { state.refundedUsd = round4(ent.quotedUsd - kept); ent.refundedUsd = state.refundedUsd; ent.quotedUsd = kept; log(`cú AI: hoàn $${state.refundedUsd} vào trần chi (${q.count - chargedShots} cú chưa bị tính tiền)`); }
  }
  writeJson(spendFile(id), sp);
  if (made.length) {
    try {
      const tmp = path.join(jobDir(id), 'ai.tmp.mp4');
      const out = await spliceShots(outFile(id), made, tmp, { kind: q.kind, label: q.model });
      fs.renameSync(tmp, path.join(jobDir(id), 'ai.mp4'));
      state.output = { file: 'ai.mp4', width: out?.width, height: out?.height, duration: out?.duration, shots: made.length };
      log(`cú AI: đã ghép ${made.length} cú → ai.mp4 (bản gốc out.mp4 giữ nguyên)`);
    } catch (e) { state.error = (state.error ? state.error + ' · ' : '') + scrub(e.message, key); }
  }
  state.status = made.length === q.count && !state.error ? 'done' : made.length ? 'partial' : 'error';
  state.finishedAt = new Date().toISOString();
  save();
  const qq = readJson(quoteFile(id), q); qq.status = state.status; writeJson(quoteFile(id), qq);
  return state;
}
