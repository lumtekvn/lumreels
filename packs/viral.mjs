// Vòng lan truyền (research 08): mã style + "Remix video này" + dòng "Made with LumReels" trong chú thích (mặc định TẮT).
//
// Mã style: chuỗi đọc được, gõ lại được từ chú thích video, KHÔNG chứa dữ liệu cá nhân hay khoá:
//   LR1~<mẫu>[~<giây>[~<khung>[~<nhạc>[~<giọng>[~<sfx 1|0>[~<bản hướng dẫn>]]]]]]
//   vd. LR1~045~30~9x16~chill~af_heart  ·  LR1~tac-gia.goi/slug~20
// Chỉ có: mã mẫu (gốc hoặc gói cộng đồng), thời lượng, khung, nhạc, giọng có sẵn, tiếng động, bản hướng dẫn.
// Không bao giờ có: nội dung video, giọng nhân bản (giọng của chính người dùng), mẫu tự tạo (local.*) hay nháp, đường dẫn, khoá.
// Ô để trống = mặc định. Giải mã kiểm từng ô theo danh sách trắng; ô lạ thì từ chối cả mã.
import fs from 'node:fs';
import path from 'node:path';
import { home, parsePackRef, resolveTemplate } from './registry.mjs';
import { normalizeAudioPrefs, VIENEU_VOICES } from '../engine/audio/prefs.mjs';
import { isCloneVoice } from '../engine/audio/voice-store.mjs';

export const CODE_PREFIX = 'LR1';
export const CODE_MAX = 160;
const RATIOS = { '9x16': '9:16', '16x9': '16:9', '4x3': '4:3', '3x4': '3:4' };
const RATIO_OUT = Object.fromEntries(Object.entries(RATIOS).map(([k, v]) => [v, k]));
const GLANGS = ['auto', 'vi', 'en'];
const DUR_MIN = 3, DUR_MAX = 600;
/** Trang đích của dòng "Made with" (thư viện style công khai). UTM để đo trong báo cáo nguồn truy cập. */
export const MADE_WITH_URL = 'https://reels.lumtek.net/';

/** Ô giọng chỉ chứa ký tự an toàn (không dấu cách, không dấu tiếng Việt) để mã dán lại được từ chú thích. */
const SAFE_FIELD = /^[A-Za-z0-9.:_-]+$/;
/** "Hải Đăng" → "hai-dang" (bỏ dấu, đ→d, chữ thường, dấu cách → gạch nối). */
export function slugVoice(name) {
  return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
/**
 * Giọng → ô mã. Giọng VieNeu (tên có dấu, có dấu cách) → "vn.<slug>" (vd. vn.hai-dang).
 * Giọng có id an toàn (Kokoro af_heart, edge:vi-VN-…Neural) giữ nguyên. Giọng lạ khác → "u.<base64url>".
 */
export function encodeVoice(v) {
  const s = String(v);
  if (VIENEU_VOICES.some((x) => x.id === s)) return 'vn.' + slugVoice(s);
  if (SAFE_FIELD.test(s) && !/^(?:vn|u)\./.test(s)) return s;
  return 'u.' + Buffer.from(s, 'utf8').toString('base64url');
}
/** Ô mã → tên giọng (throw nếu không giải được). */
export function decodeVoice(f) {
  const s = String(f);
  if (s.startsWith('vn.')) {
    const v = VIENEU_VOICES.find((x) => slugVoice(x.id) === s.slice(3).toLowerCase());
    if (!v) throw new Error(`giọng "${s}" không có trên máy này`);
    return v.id;
  }
  if (s.startsWith('u.')) {
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(s.slice(2))) throw new Error('ô giọng không hợp lệ');
    return Buffer.from(s.slice(2), 'base64url').toString('utf8');
  }
  return s;
}
/** Job chạy bằng mẫu AI thật? Cảnh dựng sẵn (starter, nhánh zero-cost) hay chế độ lạ → không rõ → không ra mã. */
const AI_MODES = ['auto', 'api', 'claude', 'manual', 'agent'];
function realTemplateJob(job) {
  if (job.starter || job.mode === 'starter' || job.engine === 'starter') return false;
  if (job.mode !== undefined && !AI_MODES.includes(job.mode)) return false;
  if (job.engine !== undefined && job.engine !== null && !['api', 'claude', 'manual', 'agent'].includes(job.engine)) return false;
  return ['builtin', 'pack', undefined].includes(job.templateSource);
}

/** Mã mẫu đem chia sẻ được: mẫu gốc "045" hoặc mục gói cộng đồng "tac-gia.goi/slug" (không phải local.*). */
function shareableTemplate(ref) {
  const r = String(ref ?? '').trim();
  if (/^\d{3}$/.test(r)) return r;
  const p = parsePackRef(r);
  if (p && !p.packId.startsWith('local.')) return r;
  return null;
}

/**
 * Job → mã style | null (null kèm lý do khi mẫu không chia sẻ được).
 * Trả {code, reason}. reason: 'local' (mẫu tự tạo/nháp) | 'starter' (cảnh dựng sẵn / không rõ là mẫu AI) | 'template' (không có mẫu).
 */
export function encodeStyleCode(job) {
  if (!job?.templateId) return { code: null, reason: 'template' };
  if (job.templateSource === 'local' || job.templateSource === 'draft' || String(job.templateId).startsWith('draft:')) return { code: null, reason: 'local' };
  if (!realTemplateJob(job)) return { code: null, reason: 'starter' };
  const tpl = shareableTemplate(job.templateId);
  if (!tpl) return { code: null, reason: 'local' };
  const a = job.audio || {};
  const voice = a.voice && !isCloneVoice(a.voice) ? a.voice : 'auto'; // giọng nhân bản = giọng thật của người dùng → không đưa vào mã
  const f = [
    tpl,
    Number.isInteger(job.durationS) ? String(job.durationS) : '',
    RATIO_OUT[job.aspect] && job.aspect !== '9:16' ? RATIO_OUT[job.aspect] : '',
    a.music && a.music !== 'auto' ? a.music : '',
    voice !== 'auto' ? encodeVoice(voice) : '',
    a.sfx === false ? '0' : '',
    GLANGS.includes(job.guidanceLang) && job.guidanceLang !== 'auto' ? job.guidanceLang : '',
  ];
  while (f.length > 1 && f[f.length - 1] === '') f.pop();
  if (f.some((x) => x.includes('~'))) return { code: null, reason: 'template' };
  return { code: [CODE_PREFIX, ...f].join('~'), reason: null };
}

/**
 * Mã style → {templateId, durationS?, aspect?, audio:{music, voice, sfx}, guidanceLang} hoặc throw Error (chữ tiếng Việt).
 * Nhận cả mã dán kèm chữ thừa quanh nó (vd. "Style: LR1~045~30 #reels").
 */
export function decodeStyleCode(input) {
  const raw = String(input ?? '');
  if (raw.length > 2000) throw new Error('chuỗi quá dài');
  const m = /(?:^|[^A-Za-z0-9])(LR1~[A-Za-z0-9.:/_~-]{1,150})/i.exec(raw);
  if (!m) throw new Error('không thấy mã style (dạng LR1~045~30)');
  const code = m[1].replace(/[.:/_~-]+$/, '').slice(0, CODE_MAX);
  const parts = code.split('~').slice(1);
  if (parts.length > 7) throw new Error('mã style có quá nhiều ô');
  const [tpl, dur, ratio, music, voice, sfx, glang] = parts;
  const out = { templateId: null, audio: { music: 'auto', voice: 'auto', sfx: true }, guidanceLang: 'auto' };
  const t = String(tpl || '').toLowerCase();
  if (/^\d{1,3}$/.test(t)) out.templateId = t.padStart(3, '0');
  else if (parsePackRef(t) && !t.startsWith('local.')) out.templateId = t;
  else throw new Error('ô mẫu không hợp lệ (cần số mẫu như 045 hoặc tac-gia.goi/slug)');
  if (dur) {
    if (!/^\d{1,3}$/.test(dur) || Number(dur) < DUR_MIN || Number(dur) > DUR_MAX) throw new Error(`thời lượng phải là số giây ${DUR_MIN}–${DUR_MAX}`);
    out.durationS = Number(dur);
  }
  if (ratio) {
    const r = RATIOS[ratio.toLowerCase()];
    if (!r) throw new Error('khung phải là 9x16, 16x9, 4x3 hoặc 3x4');
    out.aspect = r;
  }
  const audio = { music: music || 'auto', voice: voice ? decodeVoice(voice) : 'auto', sfx: sfx ? sfx !== '0' : true };
  if (sfx && !['0', '1'].includes(sfx)) throw new Error('ô tiếng động phải là 1 hoặc 0');
  if (isCloneVoice(audio.voice)) throw new Error('mã không được chứa giọng nhân bản');
  try { out.audio = normalizeAudioPrefs(audio); } catch (e) { throw new Error('nhạc/giọng trong mã không có trên máy này: ' + e.message); }
  if (glang) {
    if (!GLANGS.includes(glang.toLowerCase())) throw new Error('bản hướng dẫn phải là auto, vi hoặc en');
    out.guidanceLang = glang.toLowerCase();
  }
  out.code = [CODE_PREFIX, ...parts].join('~');
  return out;
}

/** Mã đã giải → thông tin mẫu trên máy này: {installed, name, source, packId} (không cài gì). */
export function templateStatus(templateId) {
  const r = resolveTemplate(templateId);
  const p = parsePackRef(templateId);
  if (!r) return { installed: false, name: null, source: p ? 'pack' : 'builtin', packId: p?.packId || null };
  return { installed: !!r.file, name: r.meta?.name || null, source: r.source, packId: r.packId || null };
}

// ---------- cài đặt chia sẻ (~/.lumreels/settings.json, khoá "share") ----------
const DEFAULTS = { madeWith: false };
function settingsFile() { return path.join(home(), 'settings.json'); }
function readAll() { try { const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } }
/** {madeWith:boolean} — mặc định TẮT. */
export function shareSettings() {
  const s = readAll().share;
  return { madeWith: s?.madeWith === true };
}
/** Ghi cài đặt chia sẻ (chỉ khoá đã biết, kiểu boolean). Giữ nguyên khoá khác trong settings.json. */
export function setShareSettings(patch = {}) {
  const cur = { ...DEFAULTS, ...shareSettings() };
  if ('madeWith' in patch) {
    if (typeof patch.madeWith !== 'boolean') throw new Error('madeWith phải là true/false');
    cur.madeWith = patch.madeWith;
  }
  const all = readAll();
  all.share = cur;
  fs.mkdirSync(home(), { recursive: true });
  const tmp = settingsFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
  fs.renameSync(tmp, settingsFile());
  return cur;
}

/** Link "Made with" có UTM. utm_content chỉ ghi số mẫu gốc (mẫu gói → "pack") để không lộ gì của người dùng. */
export function madeWithLink(templateId) {
  const u = new URL(MADE_WITH_URL);
  u.searchParams.set('utm_source', 'lumreels_app');
  u.searchParams.set('utm_medium', 'caption');
  u.searchParams.set('utm_campaign', 'made_with');
  u.searchParams.set('utm_content', /^\d{3}$/.test(String(templateId)) ? `tpl_${templateId}` : 'pack');
  return u.toString();
}

/**
 * Phần chia sẻ của 1 job: {code, codeReason, madeWith, line, caption}.
 *  - code: mã style (luôn tính, người dùng tự chép nếu muốn).
 *  - line/caption: dòng "Made with LumReels" — CHỈ có khi người dùng đã bật trong cài đặt (mặc định null).
 */
export function shareFor(job, settings = shareSettings()) {
  const { code, reason } = encodeStyleCode(job);
  const on = settings.madeWith === true;
  const line = on ? `Made with LumReels${code ? ` · style ${code}` : ''} · ${madeWithLink(job?.templateId)}` : null;
  return { code, codeReason: reason, madeWith: on, line, caption: line ? `${line}\n#LumReels` : null };
}
