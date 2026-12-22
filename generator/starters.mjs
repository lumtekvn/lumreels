// Gói cảnh dựng sẵn ("chế độ không AI"): cảnh HTML viết sẵn trong starters/<id>/index.html, người dùng chỉ sửa chữ
// (tiêu đề, 1–4 dòng, câu chốt), app điền chữ vào cảnh rồi render luôn trên máy. 0 đồng, không cần khoá, khoảng 1 phút.
//
// Mỗi cảnh đọc dữ liệu từ <script id="lr-data" type="application/json"> (file gốc có sẵn chữ mẫu nên tự chạy được).
// Mốc thời gian (tiêu đề, từng dòng, câu chốt) tính MỘT chỗ ở đây rồi đưa cho cả cảnh lẫn scene/audio.json,
// nên tiếng động luôn khớp chuyển động.
//
// An toàn: chữ người dùng không bao giờ thành code. Mọi ký tự của chữ được viết dạng \uXXXX trong JSON
// (không có "<", "(", ":", chữ cái thô…), nên không thoát được khỏi thẻ script và không vấp luật quét tĩnh của engine
// (cấm http://, Math.random(, eval(…). Cảnh dựng chữ bằng textContent, không dùng innerHTML.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const STARTERS_DIR = path.join(ROOT, 'starters');

export const STARTER_LIMITS = { title: 48, line: 64, lines: 4, cta: 44 };
const ID_RE = /^[a-z][a-z0-9-]{1,31}$/;

let cache = null;
/** Danh mục gói cảnh (starters/starters.json), đọc 1 lần. */
export function loadStarters() {
  if (!cache) {
    const list = JSON.parse(fs.readFileSync(path.join(STARTERS_DIR, 'starters.json'), 'utf8'));
    cache = list.filter((s) => ID_RE.test(s.id) && fs.existsSync(path.join(STARTERS_DIR, s.id, 'index.html')));
  }
  return cache;
}
export function getStarter(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  return loadStarters().find((s) => s.id === id) || null;
}
/** Ảnh thẻ: thumb.webp (chữ mẫu tiếng Việt) · thumb-en.webp (chữ mẫu tiếng Anh, cho giao diện EN). */
export const starterThumb = (id, lang = 'vi') => path.join(STARTERS_DIR, id, lang === 'en' ? 'thumb-en.webp' : 'thumb.webp');

/** Bản công khai cho UI / CLI / MCP. */
export function publicStarters() {
  return loadStarters().map((s) => ({
    id: s.id, templateId: s.templateId, name: s.name, blurb: s.blurb, labels: s.labels, defaults: s.defaults,
    durationS: s.durationS, aspect: '9:16', music: s.music, limits: STARTER_LIMITS,
    thumb: fs.existsSync(starterThumb(s.id)) ? `/starter-thumbs/${s.id}.webp` : null,
    thumbEn: fs.existsSync(starterThumb(s.id, 'en')) ? `/starter-thumbs/${s.id}.en.webp` : null,
  }));
}

const clean = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Chuẩn hoá chữ người dùng. fields = { title, lines: string[] | "dòng\ndòng", cta }.
 * Trường bỏ trống lấy chữ mẫu theo lang. Quá dài / quá nhiều dòng → lỗi (câu tiếng Việt, kèm giới hạn).
 */
export function normalizeFields(starter, fields = {}, lang = 'vi') {
  const L = STARTER_LIMITS;
  const def = starter.defaults[lang] || starter.defaults.vi;
  const f = fields && typeof fields === 'object' ? fields : {};
  const title = f.title === undefined ? def.title : clean(f.title);
  // câu chốt trống → dùng câu mẫu (cảnh chốt không bao giờ ra khung trống)
  const cta = clean(f.cta ?? '') || def.cta;
  let lines = f.lines === undefined ? def.lines : Array.isArray(f.lines) ? f.lines : String(f.lines).split(/\r?\n/);
  lines = lines.map(clean).filter(Boolean);
  if (!title) throw new Error('Thiếu tiêu đề');
  if ([...title].length > L.title) throw new Error(`Tiêu đề dài quá (tối đa ${L.title} ký tự)`);
  if (!lines.length) throw new Error('Cần ít nhất 1 dòng chữ');
  if (lines.length > L.lines) throw new Error(`Tối đa ${L.lines} dòng (đang có ${lines.length})`);
  const long = lines.findIndex((x) => [...x].length > L.line);
  if (long >= 0) throw new Error(`Dòng ${long + 1} dài quá (tối đa ${L.line} ký tự)`);
  if ([...cta].length > L.cta) throw new Error(`Câu chốt dài quá (tối đa ${L.cta} ký tự)`);
  return { title, lines, cta };
}

/** Mốc thời gian: tiêu đề → các dòng rải đều tới trước câu chốt → câu chốt. Làm tròn 0,01 s. */
export function starterTimes(starter, nLines) {
  const T = starter.timing;
  const r = (x) => Math.round(x * 100) / 100;
  const span = T.cta - T.tail - T.first;
  const gap = Math.min(T.maxGap, span / Math.max(1, nLines));
  return { title: T.title, lines: Array.from({ length: nLines }, (_, i) => r(T.first + i * gap)), gap: r(gap), cta: T.cta, duration: starter.durationS };
}

/** JSON mà mọi ký tự trong chuỗi đều viết dạng \uXXXX (xem đầu file). Chỉ nhận chuỗi/số/mảng/object thường. */
export function safeJson(v) {
  if (typeof v === 'string') { let s = '"'; for (let i = 0; i < v.length; i++) s += '\\u' + v.charCodeAt(i).toString(16).padStart(4, '0'); return s + '"'; }
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('số không hợp lệ'); return String(v); }
  if (typeof v === 'boolean' || v === null) return String(v);
  if (Array.isArray(v)) return '[' + v.map(safeJson).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => { if (!/^[a-zA-Z]\w{0,30}$/.test(k)) throw new Error('khoá JSON lạ'); return `"${k}":${safeJson(x)}`; }).join(',') + '}';
  throw new Error('kiểu dữ liệu không hỗ trợ');
}

const DATA_RE = /(<script id="lr-data" type="application\/json">)[\s\S]*?(<\/script>)/;

/** scene/audio.json: nhạc + tiếng động đặt đúng mốc chuyển động (AUTHORING §9). Không lời đọc (không cần TTS). */
export function starterAudio(starter, times) {
  const S = starter.sfx;
  const sfx = [];
  if (S.title) sfx.push({ t: times.title, name: S.title, gain: -8 });
  times.lines.forEach((t, i) => {
    if (S.linePre) sfx.push({ t: Math.max(0, Math.round((t - S.linePreLead) * 100) / 100), name: S.linePre, gain: -14 });
    sfx.push({ t, name: S.line, gain: i === times.lines.length - 1 ? -7 : -10 });
  });
  if (S.ctaRiser) sfx.push({ t: Math.max(0, times.cta - 1.5), name: 'riser', gain: -12 });
  sfx.push({ t: times.cta, name: S.cta, gain: -5 });
  return { music: { style: starter.music, gain: -7 }, sfx: sfx.sort((a, b) => a.t - b.t), voice: null };
}

/** Điền chữ vào cảnh. Trả { html, audio, fields, times, content } (content = chữ ghép, để hiện ở danh sách video). */
export function buildStarterScene(starterId, fields, lang = 'vi') {
  const s = getStarter(starterId);
  if (!s) throw new Error(`Không có mẫu dựng sẵn "${starterId}"`);
  const lg = lang === 'en' ? 'en' : 'vi';
  const f = normalizeFields(s, fields, lg);
  const times = starterTimes(s, f.lines.length);
  const src = fs.readFileSync(path.join(STARTERS_DIR, s.id, 'index.html'), 'utf8');
  if (!DATA_RE.test(src)) throw new Error(`Cảnh ${s.id} thiếu thẻ lr-data`);
  const data = safeJson({ title: f.title, lines: f.lines, cta: f.cta, lang: lg, times });
  const html = src.replace(DATA_RE, (_, a, b) => a + data + b);
  const content = [f.title, ...f.lines, f.cta].filter(Boolean).join('\n');
  return { starter: s, html, audio: starterAudio(s, times), fields: f, times, content, lang: lg };
}
