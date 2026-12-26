// Giọng VieNeu qua API (https://docs.vieneu.io): đọc trên máy chủ VieNeu, không cần cài mô hình, cần khoá + mạng.
// Tuỳ chọn: chỉ gọi khi người dùng tự chọn giọng "vnapi:<id>". Không có khoá thì các giọng này không hiện trong app.
// Khoá: nhập trong app (generator/user-key.mjs) → VIENEU_API_KEY. KHÔNG BAO GIỜ ghi khoá ra log/lỗi.
import fs from 'node:fs';
import { readVieneuKey, vieneuKeyShapeOk, keyHint } from '../../generator/user-key.mjs';

const DEFAULT_BASE = 'https://api.vieneu.io/api/v1';
const TIMEOUT_MS = 120_000;
const MAX_WAIT_S = 20; // máy chủ bảo chờ lâu hơn (vd hết hạn mức ngày) thì báo lỗi luôn, không ngồi chờ

/** "vnapi:thuy-chi" | "vnapi:clone_…" (giọng nhân bản trong tài khoản VieNeu của chính người dùng). */
export const isApiVoice = (v) => /^vnapi:[a-z0-9_-]{1,80}$/i.test(String(v || ''));
/** Vài giọng chọn sẵn cho ô chọn. Mọi id trong GET /voices?engine=v4 đều dùng được dưới dạng "vnapi:<id>". */
export const VIENEU_API_VOICES = [
  ['thuy-chi', 'Thúy Chi', 'nữ', 'Bắc', 'tự nhiên'], ['ban-mai', 'Ban Mai', 'nữ', 'Bắc', 'tin tức'],
  ['phuong-nghi', 'Phương Nghi', 'nữ', 'Nam', 'kể chuyện'], ['duyen-ha-my', 'Duyên Hà My', 'nữ', 'Nam', 'rõ ràng'],
  ['thanh-sen', 'Thành Sen', 'nữ', 'Trung', 'gần gũi'],
  ['tuan-huy', 'Tuấn Huy', 'nam', 'Bắc', 'trầm ấm'], ['son-ha', 'Sơn Hà', 'nam', 'Bắc', 'trầm ấm'],
  ['ngoc-tuan', 'Ngọc Tuấn', 'nam', 'Bắc', 'tin tức'], ['thien-minh', 'Thiện Minh', 'nam', 'Bắc', 'kể chuyện'],
  ['trung-dung', 'Trung Dũng', 'nam', 'Trung', 'gần gũi'],
].map(([id, n, gender, region, style]) => ({ id: 'vnapi:' + id, name: `${n} (VieNeu API)`, gender, region, style, engine: 'vieneu-api', lang: 'vi' }));

/** Địa chỉ API: https://, hoặc http:// chỉ cho localhost (để test). Sai luật → null (không gửi khoá đi đâu cả). */
export function vieneuBaseURL() {
  try {
    const u = new URL(String(process.env.VIENEU_BASE_URL || '').trim() || DEFAULT_BASE);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    if (!(u.protocol === 'https:' || (u.protocol === 'http:' && local)) || u.username || u.password || u.search || u.hash) return null;
    return (u.origin + u.pathname).replace(/\/+$/, '');
  } catch { return null; }
}
const originOf = (base) => (base ? new URL(base).origin : null);
export const vieneuOrigin = () => originOf(vieneuBaseURL());

/** { key, source: 'app'|'env' } hoặc null. Khoá trong app chỉ gửi tới đúng máy chủ lúc lưu. */
function currentKey() {
  const saved = readVieneuKey();
  if (saved && saved.origin === vieneuOrigin()) return { key: saved.key, source: 'app' };
  const env = String(process.env.VIENEU_API_KEY || '').trim();
  return vieneuKeyShapeOk(env) ? { key: env, source: 'env' } : null;
}
export const vieneuApiReady = () => !!currentKey() && !!vieneuBaseURL();
/** Trạng thái cho UI: không có khoá, chỉ 4 ký tự cuối. */
export function vieneuApiInfo() {
  const k = currentKey();
  return { present: !!k, source: k?.source || null, hint: k ? keyHint(k.key) : null };
}

/** Câu lỗi dễ hiểu từ trả lời của máy chủ ({message} hoặc kiểu OpenAI {error:{message}}). Che khoá nếu máy chủ nhắc lại. */
async function apiError(r) {
  const j = await r.json().catch(() => null);
  let m = j?.error?.message ?? j?.message ?? '';
  if (Array.isArray(m)) m = m.join('; ');
  m = String(m).replace(/vn_(sk|test)_[\w-]+/g, 'vn_$1_…').slice(0, 300);
  if (r.status === 401) return `VieNeu API: khoá không hợp lệ hoặc đã thu hồi (401)`;
  return `VieNeu API lỗi ${r.status}${m ? ': ' + m : ''}`;
}

/** Kiểm khoá bằng GET /balance (không tốn token). → { valid: true|false|null, code } */
export async function checkVieneuKey(key, { timeoutMs = 10_000 } = {}) {
  const base = vieneuBaseURL();
  if (!base) return { valid: null, code: 'bad_url' };
  try {
    const r = await fetch(`${base}/balance`, { headers: { authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    await r.body?.cancel().catch(() => {});
    if (r.ok) return { valid: true, code: 'ok' };
    if (r.status === 401 || r.status === 403) return { valid: false, code: 'invalid' };
    return { valid: null, code: 'server' };
  } catch { return { valid: null, code: 'network' }; }
}

const sleep = (s) => new Promise((res) => setTimeout(res, s * 1000));
/** Đọc 1 câu ra file WAV. Ném lỗi có câu dễ hiểu. Thử lại tối đa 2 lần khi máy chủ bận (429 chờ ngắn, 502/503/504). */
export async function synthApi(text, voice, out, { timeoutMs = TIMEOUT_MS } = {}) {
  const base = vieneuBaseURL(), k = currentKey();
  if (!base) throw new Error('VIENEU_BASE_URL không hợp lệ (cần https://)');
  if (!k) throw new Error('chưa có khoá VieNeu API (Kiểm tra máy → Giọng đọc, hoặc VIENEU_API_KEY)');
  for (let i = 0; ; i++) {
    let r;
    try {
      r = await fetch(`${base}/audio/speech`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: { authorization: `Bearer ${k.key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'vieneu-v4', input: text, voice: String(voice).replace(/^vnapi:/i, ''), response_format: 'wav' }),
      });
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 100 || buf.toString('latin1', 0, 4) !== 'RIFF') throw new Error('không trả về file WAV');
        fs.writeFileSync(out, buf);
        return;
      }
    } catch (e) {
      throw new Error(`VieNeu API: ${e.name === 'TimeoutError' ? `quá ${Math.round(timeoutMs / 1000)} giây chưa đọc xong` : e.name === 'TypeError' ? 'không kết nối được' : e.message}`);
    }
    const busy = [502, 503, 504].includes(r.status);
    const wait = Number(r.headers.get('retry-after')) || 2; // 429 của proxy không kèm Retry-After
    if (i >= 2 || !(busy || r.status === 429) || wait > MAX_WAIT_S) throw new Error(await apiError(r));
    await r.body?.cancel().catch(() => {});
    await sleep(wait);
  }
}
