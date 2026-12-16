// Video người dùng tự chọn trên máy để đăng (tab Đăng: "Dùng file video"; CLI publish --file; MCP publish_video.file).
// Dùng khi máy chưa dựng video nào (vd. đối tác thử tích hợp Zernio) hoặc muốn đăng video làm ở chỗ khác.
//   Lưu: <LUMREELS_HOME|~/.lumreels>/publish-uploads/<id>/video.<mp4|mov> + meta.json. Tên file trên đĩa do app đặt (không lấy tên người dùng).
//   Kiểm: đuôi .mp4/.mov · ≤ 1 GB · magic bytes ISO-BMFF (hộp "ftyp", .mov cũ: moov/mdat/wide/free/skip) · ffprobe có luồng hình, độ dài > 0
//   (máy chưa có ffprobe: chỉ kiểm magic bytes). Cùng nội dung (sha256) tải lên 2 lần → trả lại video cũ, không nhân bản.
// Ref: "file/<id>" (như job/<id>, edit/<id>).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { userHome } from '../generator/user-key.mjs';

export const MAX_FILE_BYTES = 1024 ** 3; // 1 GB: đủ cho video ngắn, tránh đầy ổ
export const FILE_TYPES = Object.freeze({ '.mp4': 'video/mp4', '.mov': 'video/quicktime' });
const ID_RE = /^up-[\w-]{1,70}$/;
export const uploadsDir = () => path.join(userHome(), 'publish-uploads');

const fileErr = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
export const FILE_MSG = {
  file_type: 'Chỉ nhận file video .mp4 hoặc .mov.',
  file_big: `File quá lớn (tối đa ${MAX_FILE_BYTES / 1024 ** 3} GB).`,
  file_empty: 'File rỗng.',
  file_bad: 'File này không phải video đọc được (hỏng hoặc đổi đuôi).',
  file_missing: 'Không thấy file này trên máy.',
  file_short: 'Tải lên bị ngắt giữa chừng. Chọn lại file.',
  upload_busy: 'Đang nhận 1 file khác. Chờ xong rồi chọn tiếp.',
  disk_full: 'Ổ đĩa không đủ chỗ trống để lưu video này.',
};
const err = (code, status) => fileErr(code, FILE_MSG[code], status);

/** Đuôi hợp lệ của tên file (chữ thường) hoặc ném file_type. */
export function extOf(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  if (!FILE_TYPES[ext]) throw err('file_type', 415);
  return ext;
}

/** Tên hiển thị: bỏ thư mục, đuôi, ký tự điều khiển; ≤ 100 ký tự. */
export function displayName(name) {
  const base = path.basename(String(name || '').replace(/\\/g, '/'));
  const s = base.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, 100) || 'video';
}

/** Magic bytes: hộp đầu tiên của ISO-BMFF (mp4/mov). .mp4 phải có "ftyp"; .mov chấp nhận cả các hộp đầu của QuickTime cũ. */
export function sniffVideo(head, ext) {
  if (!head || head.length < 12) return false;
  const size = head.readUInt32BE(0);
  const type = head.toString('latin1', 4, 8);
  if (size !== 1 && size !== 0 && size < 8) return false;
  if (type === 'ftyp') return true;
  return ext === '.mov' && ['moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(type);
}
function readHead(file, n = 64) {
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(n); const got = fs.readSync(fd, b, 0, n, 0); return b.subarray(0, got); } finally { fs.closeSync(fd); }
}

/** ffprobe: { durationS, width, height } | null (máy chưa có ffprobe). File không có hình / độ dài 0 → ném file_bad. */
export function probeVideo(file, { bin = process.env.LUMREELS_FFPROBE || 'ffprobe' } = {}) {
  return new Promise((resolve, reject) => {
    let out = ''; let done = false;
    const p = spawn(bin, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', file], { windowsHide: true });
    const t = setTimeout(() => { p.kill(); finish(() => reject(err('file_bad', 422))); }, 30000);
    const finish = (fn) => { if (done) return; done = true; clearTimeout(t); fn(); };
    p.stdout.on('data', (d) => { out += d; if (out.length > 1e6) p.kill(); });
    p.on('error', (e) => finish(() => (e.code === 'ENOENT' ? resolve(null) : reject(err('file_bad', 422)))));
    p.on('close', (code) => finish(() => {
      let j = null;
      try { j = JSON.parse(out); } catch { /* bên dưới */ }
      const s = j?.streams?.[0];
      const durationS = Number(j?.format?.duration);
      if (code !== 0 || !s || s.codec_type !== 'video' || !(durationS > 0)) return reject(err('file_bad', 422));
      resolve({ durationS: Math.round(durationS * 10) / 10, width: Number(s.width) || null, height: Number(s.height) || null });
    }));
  });
}

/** Kiểm 1 file video trên máy (đuôi, cỡ, magic bytes, ffprobe). Trả { file, ext, size, contentType, probe }. */
export async function checkVideoFile(file, { ext } = {}) {
  ext = ext || extOf(file);
  let st;
  try { st = fs.statSync(file); } catch { throw err('file_missing', 404); }
  if (!st.isFile()) throw err('file_missing', 404);
  if (!st.size) throw err('file_empty');
  if (st.size > MAX_FILE_BYTES) throw err('file_big', 413);
  if (!sniffVideo(readHead(file), ext)) throw err('file_bad', 422);
  const probe = await probeVideo(file);
  return { file, ext, size: st.size, contentType: FILE_TYPES[ext], probe };
}

const aspectOf = (p) => {
  if (!p?.width || !p?.height) return '9:16';
  const r = p.width / p.height;
  return r > 1.2 ? '16:9' : r < 0.85 ? '9:16' : '1:1';
};
function readMeta(id) {
  if (!ID_RE.test(String(id))) return null;
  try {
    const m = JSON.parse(fs.readFileSync(path.join(uploadsDir(), id, 'meta.json'), 'utf8'));
    if (m?.id !== id || !FILE_TYPES[m.ext]) return null;
    return fs.existsSync(path.join(uploadsDir(), id, 'video' + m.ext)) ? m : null;
  } catch { return null; }
}
/** { id, name, ext, size, hash, durationS, width, height, aspect, createdAt, file } hoặc null. */
export function readUpload(id) {
  const m = readMeta(id);
  return m ? { ...m, file: path.join(uploadsDir(), id, 'video' + m.ext) } : null;
}
/** Video đã tải lên, mới trước. */
export function listUploads(limit = 60) {
  let names = [];
  try { names = fs.readdirSync(uploadsDir()); } catch { return []; }
  return names.filter((n) => ID_RE.test(n)).map(readUpload).filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
}
/** Dạng dùng chung với listVideos() của publish.mjs. */
export function uploadView(u) {
  return {
    ref: `file/${u.id}`, kind: 'file', id: u.id, title: u.name, template: null, caption: '',
    mp4: `/api/publish/uploads/${u.id}/video${u.ext}`, poster: null, durationS: u.durationS ?? null, aspect: u.aspect || '9:16', createdAt: u.createdAt,
  };
}

const newId = () => {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  return `up-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${crypto.randomBytes(3).toString('hex')}`;
};
function freeBytes(dir) {
  try { const s = fs.statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return Infinity; }
}

/**
 * Nhận 1 file (luồng byte) vào kho: ghi ra file tạm, đếm byte, băm sha256 → kiểm → chuyển vào <id>/video.<ext>.
 * stream: Readable (req của HTTP). name: tên gốc (chỉ để hiện). size: số byte khai báo (Content-Length).
 * Trả { upload, again }: again = cùng nội dung đã có, trả lại video cũ.
 */
let receiving = false;
export async function saveUpload(stream, { name, size }) {
  const ext = extOf(name);
  if (!Number.isFinite(size) || size <= 0) throw err('file_empty');
  if (size > MAX_FILE_BYTES) throw err('file_big', 413);
  if (receiving) throw err('upload_busy', 429);
  receiving = true;
  const dir = uploadsDir();
  const tmp = path.join(dir, `.part-${process.pid}-${crypto.randomBytes(4).toString('hex')}${ext}`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (freeBytes(dir) < size * 2 + 200 * 1024 ** 2) throw err('disk_full', 507);
    const hash = crypto.createHash('sha256');
    let got = 0;
    await new Promise((resolve, reject) => {
      const out = fs.createWriteStream(tmp, { flags: 'wx' });
      let failed = false;
      const fail = (e) => { if (failed) return; failed = true; stream.unpipe?.(out); out.destroy(); reject(e); };
      stream.on('data', (c) => {
        got += c.length;
        if (got > size || got > MAX_FILE_BYTES) { fail(err(got > MAX_FILE_BYTES ? 'file_big' : 'file_short', 413)); return; }
        hash.update(c);
      });
      stream.on('aborted', () => fail(err('file_short')));
      stream.on('close', () => { if (stream.complete === false) fail(err('file_short')); });
      stream.on('error', () => fail(err('file_short')));
      out.on('error', (e) => fail(e?.code === 'ENOSPC' ? err('disk_full', 507) : e));
      out.on('finish', () => { if (!failed) resolve(); });
      stream.pipe(out);
    });
    if (got !== size) throw err('file_short');
    const digest = hash.digest('hex');
    const same = listUploads(500).find((u) => u.hash === digest);
    if (same) { fs.rmSync(tmp, { force: true }); return { upload: same, again: true }; }
    const chk = await checkVideoFile(tmp, { ext });
    const id = newId();
    const d = path.join(dir, id);
    fs.mkdirSync(d);
    fs.renameSync(tmp, path.join(d, 'video' + ext));
    const meta = {
      id, name: displayName(name), ext, size, hash: digest, durationS: chk.probe?.durationS ?? null, width: chk.probe?.width ?? null, height: chk.probe?.height ?? null,
      aspect: aspectOf(chk.probe), probed: !!chk.probe, createdAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify(meta, null, 1));
    return { upload: readUpload(id), again: false };
  } finally {
    receiving = false;
    fs.rmSync(tmp, { force: true });
  }
}

/** File trên máy (CLI / MCP) → video để đăng thẳng (không chép vào kho). { file, title, caption, ref:null, ext, contentType }. */
export async function localVideo(file) {
  const abs = path.resolve(String(file || ''));
  const chk = await checkVideoFile(abs);
  return { ref: null, file: abs, title: displayName(abs), caption: '', ext: chk.ext, contentType: chk.contentType };
}
