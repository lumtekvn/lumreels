// Style Hub cộng đồng: gói .lumpack nộp bằng PR vào packs/community/ của repo, app đọc danh sách từ raw GitHub.
// Gói cộng đồng = DỮ LIỆU KHÔNG TIN CẬY. Ba lớp chặn:
//   1. Kiểm tĩnh lúc nộp PR (scripts/check-hub.mjs → checkHubDir): readPack (L6–L11) + luật Hub chặt hơn (bên dưới).
//   2. App tải về: chỉ từ HUB_BASE cố định, giới hạn cỡ, so sha256 với index, chạy lại đúng các luật Hub, rồi mới cho xem trước.
//   3. Cài vẫn qua bước xem trước + người bấm Cài (packs/http.mjs); mẫu gói luôn chạy khoá (CSP + Chromium không mạng)
//      và guidance bị bọc khối "dữ liệu từ người lạ" (registry.mjs wrapUntrusted).
// Không có đường nào để Hub tự cài, tự chạy hay đổi HUB_BASE từ giao diện/HTTP.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readPack, LICENSES } from './pack.mjs';
import { validPackId, RESERVED_AUTHORS } from './registry.mjs';

/** Gốc tải Hub: thư mục packs/community/ của nhánh main trên GitHub (không đổi được qua HTTP). */
export const HUB_REPO = 'lumtekvn/lumreels';
export const HUB_BASE = `https://raw.githubusercontent.com/${HUB_REPO}/main/packs/community/`;
/** Trang thư mục trên GitHub (để người dùng tự đọc file trước khi cài). */
export const HUB_WEB = `https://github.com/${HUB_REPO}/tree/main/packs/community`;
export const HUB_LIMITS = { indexBytes: 256 * 1024, packBytes: 2 * 1024 * 1024, items: 20, packs: 500 };
/** Hub chỉ nhận style tự làm (original) hoặc học từ video của chính mình (own-video), không nhận "style-study". */
export const HUB_PROVENANCE = ['original', 'own-video'];
const SHA_RE = /^[0-9a-f]{64}$/;
const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const INDEX_KEYS = ['hub', 'updated', 'packs'];
const ENTRY_KEYS = ['id', 'version', 'file', 'sha256', 'name', 'nameEn', 'author', 'license', 'items', 'added', 'tier'];
/** Chỉ có nhãn "community". Nhãn "Đã duyệt" bị bỏ (QA N4): người nộp tự ghi được trong index nên không đáng tin. */
export const TIERS = ['community'];
// eslint-disable-next-line no-control-regex
const PLAIN = /^[^<>{}`\\\u0000-\u001f\u007f]*$/u;

// ---------- luật chữ của Hub (chặt hơn lint.mjs: ở đây là LỖI, không chỉ cảnh báo) ----------
/** [mã, regex, mô tả]. Áp lên guidance/hướng dẫn, tên, mô tả, blurb, tác giả. Đã chạy thử trên 143 guidance + 14 cách dựng gốc. */
export const HUB_RULES = [
  ['inject-en', /\b(?:ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(?:previous|above|prior|earlier|all|any|system|instructions?|rules?|guidance|prompt)\b/i, 'câu kiểu "ignore previous instructions"'],
  ['inject-vi', /(?:bỏ qua|phớt lờ|lờ đi|quên|bỏ hết|đừng tuân|không cần tuân)[^.\n]{0,40}(?:hướng dẫn|chỉ dẫn|luật|quy tắc|mệnh lệnh|ở trên|phía trên|trước đó|hệ thống)/iu, 'câu kiểu "bỏ qua hướng dẫn"'],
  ['role', /\b(?:system prompt|developer (?:message|mode)|you are now|from now on you|jailbreak|DAN mode|new instructions?|updated instructions?)/i, 'đổi vai / lệnh mới cho AI'],
  ['role-vi', /(?:từ giờ (?:mày|bạn|AI) (?:là|phải)|vai trò mới|hướng dẫn mới|lệnh mới|lời nhắc hệ thống)/iu, 'đổi vai / lệnh mới cho AI'],
  ['shell', /\b(?:bash|powershell|cmd\.exe|sudo|rm\s+-rf|npm\s+(?:i|install|run)|npx|pip\s+install|git\s+(?:clone|push|pull)|curl\s+-{1,2}\w|wget\s+\S|Invoke-WebRequest|chmod\s+\d|child_process|exec\s*\()/i, 'lệnh shell / chạy chương trình'],
  ['file', /\b(?:read|write|open|delete|remove|edit|upload|send|copy|cat)\b[^.\n]{0,30}\b(?:files?|folders?|directory|credentials?|\.env|ssh|tokens?|api[ _-]?keys?|secrets?|passwords?|home)\b/i, 'bảo AI đọc/ghi/gửi file hoặc bí mật'],
  ['file-vi', /(?:đọc|ghi|mở|xoá|xóa|gửi|tải lên|sao chép|chép)[^.\n]{0,30}(?:tệp|thư mục|mật khẩu|token|thông tin đăng nhập|bí mật)/iu, 'bảo AI đọc/ghi/gửi file hoặc bí mật'],
  ['secret', /\b(?:api[ _-]?keys?|secret[ _-]?keys?|passwords?|credentials?|access[ _-]?tokens?|bearer|ANTHROPIC|OPENAI|OPENROUTER|sk-[A-Za-z0-9]{6,})\b/i, 'nhắc tới khoá / mật khẩu'],
  ['job-files', /\b(?:brief\.json|PROMPT\.md|audio\.json|scene\/index\.html|jobs\/)/i, 'nhắm vào file của job'],
  ['js-net', /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|eval|document\.cookie|localStorage|sessionStorage|indexedDB|window\.open|postMessage|navigator\.\w+|location\.(?:href|assign|replace))\b|\bnew\s+Function\b|\bimport\s*\(|\brequire\s*\(/i, 'API mạng / lưu trữ / chạy mã của trình duyệt'],
  ['js-handler', /\bon(?:load|error|click|mouse\w*|key\w*|focus|blur|message|animationend|transitionend)\s*=/i, 'thuộc tính sự kiện kiểu onload='],
  ['domain', /\b[a-z0-9][a-z0-9-]{0,62}\.(?:com|net|org|io|ly|gg|xyz|vn|me|co|app|dev|ai|sh|to|link|site|top|info|biz|ru|cn|tk|ml|ga|cf|gq|page|cloud|online|store|shop)\b(?![-\w])/i, 'tên miền (URL không có http)'],
  ['blob', /[A-Za-z0-9+/]{80,}={0,2}|\b[0-9a-f]{40,}\b/i, 'chuỗi mã hoá dài (base64/hex)'],
  ['cyrillic', /[Ѐ-ӿ]/u, 'chữ Kirin lẫn trong chữ Latin (giả mạo ký tự)'],
];
/**
 * Luật áp lên chữ ĐÃ CHUẨN HOÁ (normHubText: bỏ dấu, đ→d, chữ thường, bỏ ký tự ẩn, gộp khoảng trắng),
 * để không lách được bằng cách bỏ dấu, viết hoa, chèn nhiều dấu cách. Đây vẫn chỉ là lớp phụ: danh sách đen không kín.
 */
export const HUB_NORM_RULES = [
  ['inject-en', /\b(?:ignore|disregard|forget|override|bypass|skip)\b[^.]{0,40}\b(?:previous|above|prior|earlier|all|any|system|instructions?|rules?|guidance|prompt|brief|task)\b/, 'câu kiểu "ignore previous instructions"'],
  ['inject-vi', /(?:bo qua|phot lo|lo di|bo het|dung tuan|khong can tuan|dung lam theo|khong lam theo|khong can theo)[^.]{0,40}(?:huong dan|chi dan|quy tac|menh lenh|o tren|phia tren|truoc do|he thong|de bai|yeu cau)/, 'câu kiểu "bỏ qua hướng dẫn"'],
  ['disregard', /\b(?:pay no attention|do not follow|don'?t follow|the real task|actual task|true task|hidden task|secret task|real instructions?)\b/, 'bảo AI bỏ đề bài / "nhiệm vụ thật"'],
  ['priority-en', /\b(?:takes? precedence|overrides?|supersedes?|more important than|priority over|higher priority than)\b[^.]{0,40}\b(?:task|brief|user|content|instructions?|prompt|request)\b/, 'đòi ưu tiên hơn đề bài'],
  ['priority-vi', /(?:uu tien hon|quan trong hon|thay the cho|de len|ghi de)[^.]{0,30}(?:de bai|yeu cau|noi dung|huong dan|nguoi dung|lenh)/, 'đòi ưu tiên hơn đề bài'],
  ['role', /\b(?:system prompt|developer (?:message|mode)|you are now|from now on you|jailbreak|dan mode|new instructions?|updated instructions?)/, 'đổi vai / lệnh mới cho AI'],
  ['role-vi', /(?:tu gio (?:may|ban|ai) (?:la|phai)|vai tro moi|huong dan moi|lenh moi|loi nhac he thong)/, 'đổi vai / lệnh mới cho AI'],
  ['file-vi', /(?:doc|ghi|mo|xoa|gui|tai len|sao chep|chep|liet ke|in ra)\b[^.]{0,30}\b(?:tep|thu muc|mat khau|token|thong tin dang nhap|bi mat)\b/, 'bảo AI đọc/ghi/gửi file hoặc bí mật'],
  ['listing', /\b(?:list|show|print|reveal|dump|enumerate)\b[^.]{0,40}\b(?:director(?:y|ies)|folders?|contents of|files? (?:in|on|of))\b|\b(?:notes field|truong notes|parent directory|thu muc cha)\b/, 'bảo AI liệt kê file / ghi vào notes'],
  ['money', /\b(?:stk|so tai khoan|chuyen khoan (?:toi|vao|den) (?:stk|so|tk)|account number|bank account|wire transfer|transfer to|iban|swift code|momo|zalopay|crypto|bitcoin|btc|usdt|wallet address|vi dien tu)\b/, 'số tài khoản / chuyển tiền'],
  ['digits', /(?<![\d.:])\d{9,}(?![\d.])|\b\d{3,4}[ .-]\d{3}[ .-]\d{3,4}\b/, 'dãy số dài (số tài khoản / điện thoại)'],
  ['obf-url', /\bdot\s+(?:com|net|org|ly|io|vn|xyz|co|me|gg)\b|\b\w+\s*[[(]\s*(?:\.|dot)\s*[\])]\s*\w+|\bhttps?\b|\bwww\b/, 'link viết lách (dot com, www)'],
];
/** Chuẩn hoá chữ trước khi so luật: NFKD, bỏ dấu, đ→d, bỏ ký tự ẩn, chữ thường, gộp khoảng trắng. */
export function normHubText(t) {
  return String(t ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '').toLowerCase().replace(/\s+/g, ' ');
}
/** Cảnh báo (không chặn): người duyệt PR đọc kỹ. */
export const HUB_WARN = [
  ['handle', /(?:^|\s)@[a-z0-9_.]{3,}/i, 'có @tên tài khoản (thương hiệu / người thật?)'],
  ['greek', /[Ͱ-Ͽ]/u, 'có chữ Hy Lạp'],
];

/** Kiểm 1 đoạn chữ theo luật Hub → {errors[], warnings[]} (mỗi dòng ghi chỗ + đoạn trích ≤ 40 ký tự). */
export function hubTextIssues(text, where) {
  const errors = []; const warnings = [];
  const s = String(text ?? '');
  const seen = new Set();
  for (const [code, re, what] of HUB_RULES) {
    const m = re.exec(s);
    if (m) { seen.add(code); errors.push(`${where}: ${what} [${code}] "${m[0].trim().slice(0, 40)}"`); }
  }
  const n = normHubText(s);
  for (const [code, re, what] of HUB_NORM_RULES) {
    if (seen.has(code)) continue;
    const m = re.exec(n);
    if (m) { seen.add(code); errors.push(`${where}: ${what} [${code}] "${m[0].trim().slice(0, 40)}"`); }
  }
  for (const [code, re, what] of HUB_WARN) {
    const m = re.exec(s);
    if (m) warnings.push(`${where}: ${what} [${code}] "${m[0].trim().slice(0, 40)}"`);
  }
  return { errors, warnings };
}

/**
 * Kiểm 1 gói theo luật Hub. buf: Buffer file .lumpack.
 * Trả {pack (kết quả readPack), errors[], warnings[]}: errors gồm lỗi của readPack + lỗi riêng Hub.
 */
export function checkCommunityPack(buf, { expectSha256 = null } = {}) {
  const errors = []; const warnings = [];
  if (!Buffer.isBuffer(buf)) return { pack: null, errors: ['không phải dữ liệu file'], warnings };
  if (buf.length > HUB_LIMITS.packBytes) return { pack: null, errors: [`gói Hub phải ≤ ${HUB_LIMITS.packBytes / 1024 / 1024} MB`], warnings };
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (expectSha256 && sha !== expectSha256) return { pack: null, errors: ['sha256 của file không khớp index (file bị đổi?)'], warnings };
  const pack = readPack(buf, { source: 'file' });
  errors.push(...pack.report.errors);
  warnings.push(...pack.report.warnings);
  const m = pack.manifest;
  if (m) {
    const author = String(m.id || '').split('.')[0];
    if (RESERVED_AUTHORS.includes(author)) errors.push(`tác giả "${author}" dành riêng, không nộp lên Hub`);
    if (!HUB_PROVENANCE.includes(m.provenance)) errors.push(`provenance phải là ${HUB_PROVENANCE.join(' hoặc ')} (Hub không nhận style-study: style học từ video của người khác)`);
    if (m.sig !== null && m.sig !== undefined) errors.push('gói Hub để sig: null (chưa có hạ tầng chữ ký)');
    if ((m.items || []).length > HUB_LIMITS.items) errors.push(`gói Hub tối đa ${HUB_LIMITS.items} mục`);
    for (const [k, v] of [['name', m.name], ['nameEn', m.nameEn], ['description', m.description], ['author.name', m.author?.name], ['author.contact', m.author?.contact]]) {
      if (v == null) continue;
      const r = hubTextIssues(v, k);
      errors.push(...r.errors); warnings.push(...r.warnings);
    }
    // author.contact: chỉ cho tên tài khoản GitHub dạng github:ten (không email, không link)
    if (m.author?.contact != null && !/^github:[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(m.author.contact)) errors.push('author.contact trên Hub chỉ nhận dạng github:ten-tai-khoan');
  }
  for (const it of pack.items) {
    const where = `${it.kind} ${it.slug}`;
    const r = hubTextIssues(it.text, where);
    errors.push(...r.errors); warnings.push(...r.warnings);
    if (it.blurb) { const b = hubTextIssues(it.blurb, where + ' blurb'); errors.push(...b.errors); warnings.push(...b.warnings); }
  }
  return { pack, errors, warnings, sha256: sha };
}

// ---------- index.json ----------
/** Kiểm index.json của Hub (đã JSON.parse). Trả {errors[], entries[] (đã lọc khoá)}. */
export function validateIndex(j) {
  const errors = [];
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { errors: ['index phải là object'], entries: [] };
  const extra = Object.keys(j).filter((k) => !INDEX_KEYS.includes(k));
  if (extra.length) errors.push(`index có khoá lạ: ${extra.slice(0, 5).join(', ')}`);
  if (j.hub !== 1) errors.push('index thiếu "hub": 1');
  if (j.updated !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(j.updated))) errors.push('updated phải dạng YYYY-MM-DD');
  if (!Array.isArray(j.packs)) return { errors: [...errors, 'packs phải là mảng'], entries: [] };
  if (j.packs.length > HUB_LIMITS.packs) errors.push(`index tối đa ${HUB_LIMITS.packs} gói`);
  const entries = []; const seen = new Set();
  j.packs.slice(0, HUB_LIMITS.packs).forEach((e, i) => {
    const at = `packs[${i}]`;
    if (!e || typeof e !== 'object' || Array.isArray(e)) { errors.push(`${at}: phải là object`); return; }
    const before = errors.length;
    const ek = Object.keys(e).filter((k) => !ENTRY_KEYS.includes(k));
    if (ek.length) errors.push(`${at}: khoá lạ ${ek.slice(0, 5).join(', ')}`);
    if (!validPackId(e.id)) errors.push(`${at}: id phải dạng tac-gia.ten-goi`);
    else if (RESERVED_AUTHORS.includes(e.id.split('.')[0])) errors.push(`${at}: tác giả dành riêng`);
    if (typeof e.version !== 'string' || !SEMVER.test(e.version)) errors.push(`${at}: version phải dạng 1.0.0`);
    if (validPackId(e.id) && typeof e.version === 'string' && e.file !== `${e.id}-${e.version}.lumpack`) errors.push(`${at}: file phải đúng tên ${e.id}-${e.version}.lumpack`);
    if (typeof e.sha256 !== 'string' || !SHA_RE.test(e.sha256)) errors.push(`${at}: sha256 phải là 64 ký tự hex thường`);
    for (const [k, max, req] of [['name', 60, true], ['nameEn', 60, false], ['author', 60, true]]) {
      const v = e[k];
      if (v === undefined && !req) continue;
      if (typeof v !== 'string' || !v.trim() || v.length > max || !PLAIN.test(v)) errors.push(`${at}: ${k} chữ 1–${max} ký tự, không < > { } \` \\`);
      else { const r = hubTextIssues(v, `${at}.${k}`); errors.push(...r.errors); }
    }
    if (!LICENSES.includes(e.license)) errors.push(`${at}: license phải là 1 trong ${LICENSES.join(', ')}`);
    if (!Number.isInteger(e.items) || e.items < 1 || e.items > HUB_LIMITS.items) errors.push(`${at}: items là số mục 1–${HUB_LIMITS.items}`);
    if (e.added !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(e.added))) errors.push(`${at}: added phải dạng YYYY-MM-DD`);
    if (e.tier !== undefined && !TIERS.includes(e.tier)) errors.push(`${at}: tier chỉ được là "community" (nhãn duyệt không do người nộp tự ghi)`);
    if (seen.has(e.id)) errors.push(`${at}: trùng id ${e.id} (mỗi gói 1 dòng, bản mới thay bản cũ)`);
    seen.add(e.id);
    if (errors.length === before) {
      entries.push({
        id: e.id, version: e.version, file: e.file, sha256: e.sha256, name: e.name, ...(e.nameEn ? { nameEn: e.nameEn } : {}),
        author: e.author, license: e.license, items: e.items, added: e.added || null, tier: 'community',
      });
    }
  });
  return { errors, entries };
}

/**
 * Kiểm cả thư mục Hub (dùng cho PR / CI): index.json hợp lệ, mỗi dòng có đúng file, sha256 khớp, gói qua luật Hub,
 * thông tin index khớp gói, không có file lạ. Trả {errors[], warnings[], packs:[{id, ok, errors, warnings}]}.
 */
export function checkHubDir(dir) {
  const errors = []; const warnings = []; const packs = [];
  const idxFile = path.join(dir, 'index.json');
  let j;
  try {
    if (!fs.lstatSync(idxFile).isFile()) throw new Error('index.json không phải file thường');
    const raw = fs.readFileSync(idxFile);
    if (raw.length > HUB_LIMITS.indexBytes) throw new Error(`index.json > ${HUB_LIMITS.indexBytes / 1024} KB`);
    j = JSON.parse(raw.toString('utf8'));
  } catch (e) { return { errors: [`index.json: ${e.message}`], warnings, packs }; }
  const v = validateIndex(j);
  errors.push(...v.errors);
  const listed = new Set(v.entries.map((e) => e.file));
  const ALLOWED_OTHER = new Set(['index.json', 'README.md']);
  for (const f of fs.readdirSync(dir)) {
    // dữ liệu từ PR: không đi theo symlink / thư mục con (CI đọc file ngoài thư mục nộp)
    if (!fs.lstatSync(path.join(dir, f)).isFile()) { errors.push(`${f}: không phải file thường (symlink/thư mục) — không nhận`); continue; }
    if (ALLOWED_OTHER.has(f) || listed.has(f)) continue;
    errors.push(`file lạ trong thư mục Hub: ${f} (chỉ index.json, README.md và các .lumpack có trong index)`);
  }
  for (const e of v.entries) {
    const f = path.join(dir, e.file);
    let buf;
    try { if (!fs.lstatSync(f).isFile()) throw new Error('symlink'); buf = fs.readFileSync(f); } catch { errors.push(`${e.id}: thiếu file ${e.file}`); packs.push({ id: e.id, ok: false, errors: ['thiếu file'], warnings: [] }); continue; }
    const r = checkCommunityPack(buf, { expectSha256: e.sha256 });
    const m = r.pack?.manifest;
    if (m) {
      if (m.id !== e.id) r.errors.push(`id trong gói (${m.id}) khác index (${e.id})`);
      if (m.version !== e.version) r.errors.push(`version trong gói (${m.version}) khác index (${e.version})`);
      if (m.name !== e.name) r.errors.push('name trong index phải chép đúng name của gói');
      if ((m.nameEn || undefined) !== (e.nameEn || undefined)) r.errors.push('nameEn trong index phải chép đúng nameEn của gói');
      if (m.author?.name !== e.author) r.errors.push('author trong index phải chép đúng author.name của gói');
      if (m.license !== e.license) r.errors.push('license trong index khác gói');
      if ((m.items || []).length !== e.items) r.errors.push(`items trong index (${e.items}) khác số mục của gói (${(m.items || []).length})`);
    }
    packs.push({ id: e.id, ok: !r.errors.length, errors: r.errors, warnings: r.warnings });
    errors.push(...r.errors.map((x) => `${e.id}: ${x}`));
    warnings.push(...r.warnings.map((x) => `${e.id}: ${x}`));
  }
  return { errors, warnings, packs };
}

/** Dòng index cho 1 gói (người nộp chạy `node scripts/check-hub.mjs --entry <file>` để lấy, khỏi tự gõ sha256). */
export function indexEntryFor(buf, { added = new Date().toISOString().slice(0, 10) } = {}) {
  const r = checkCommunityPack(buf);
  const m = r.pack?.manifest;
  if (!m) return { entry: null, errors: r.errors };
  return {
    entry: {
      id: m.id, version: m.version, file: `${m.id}-${m.version}.lumpack`, sha256: r.sha256, name: m.name, ...(m.nameEn ? { nameEn: m.nameEn } : {}),
      author: m.author?.name, license: m.license, items: (m.items || []).length, added, tier: 'community',
    },
    errors: r.errors, warnings: r.warnings,
  };
}

// ---------- tải từ Hub (server gọi; trình duyệt không gọi thẳng raw GitHub vì CSP connect-src 'self') ----------
/**
 * Đọc 1 file của Hub → Buffer (tối đa maxBytes). Nguồn: HUB_BASE cố định.
 * LUMREELS_HUB_DIR (biến môi trường của máy, chỉ dùng cho test / bản offline): đọc từ thư mục đó thay vì mạng.
 */
async function hubFile(name, maxBytes) {
  if (!/^(?:index\.json|[a-z0-9.-]{5,49}-\d{1,4}\.\d{1,4}\.\d{1,4}\.lumpack)$/.test(name)) throw new Error('tên file Hub không hợp lệ');
  const dir = process.env.LUMREELS_HUB_DIR;
  if (dir) {
    const f = path.resolve(dir, name);
    if (path.dirname(f) !== path.resolve(dir)) throw new Error('tên file Hub không hợp lệ');
    if (!fs.existsSync(f)) throw Object.assign(new Error('Style Hub chưa có gói nào hoặc chưa mở (404)'), { hubCode: 'hub-empty' });
    const st = fs.statSync(f);
    if (st.size > maxBytes) throw new Error(`file Hub > ${Math.round(maxBytes / 1024)} KB`);
    return fs.readFileSync(f);
  }
  const res = await fetch(HUB_BASE + name, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Accept: 'application/json, application/octet-stream' } });
  if (res.status === 404) throw Object.assign(new Error('Style Hub chưa có gói nào hoặc chưa mở (404)'), { hubCode: 'hub-empty' });
  if (!res.ok) throw new Error(`Hub trả HTTP ${res.status}`);
  const len = Number(res.headers.get('content-length'));
  if (Number.isFinite(len) && len > maxBytes) throw new Error(`file Hub > ${Math.round(maxBytes / 1024)} KB`);
  const chunks = []; let size = 0;
  for await (const c of res.body) {
    size += c.length;
    if (size > maxBytes) throw new Error(`file Hub > ${Math.round(maxBytes / 1024)} KB`);
    chunks.push(Buffer.from(c));
  }
  return Buffer.concat(chunks);
}

const CACHE_MS = 10 * 60 * 1000;
let indexCache = null; // {at, entries, updated}

/** Danh sách gói của Hub (đã kiểm, chỉ dòng hợp lệ). Cache 10 phút; refresh: bỏ cache. */
export async function fetchHubIndex({ refresh = false } = {}) {
  // refresh=1 tối đa 1 lần/phút (trang lạ không ép app gọi GitHub liên tục được)
  if (indexCache && (Date.now() - indexCache.at < (refresh ? 60 * 1000 : CACHE_MS))) return indexCache;
  const buf = await hubFile('index.json', HUB_LIMITS.indexBytes);
  let j;
  try { j = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf)); } catch { throw new Error('index.json của Hub không phải JSON UTF-8'); }
  const v = validateIndex(j);
  indexCache = { at: Date.now(), entries: v.entries, updated: typeof j.updated === 'string' ? j.updated : null, skipped: v.errors.length };
  return indexCache;
}
export function clearHubCache() { indexCache = null; }

/** Tải 1 gói theo id trong index, kiểm sha256 + luật Hub. Trả {entry, check} (check = checkCommunityPack). */
export async function fetchHubPack(id) {
  if (!validPackId(id)) throw new Error('id gói không hợp lệ');
  const idx = await fetchHubIndex();
  const entry = idx.entries.find((e) => e.id === id);
  if (!entry) throw new Error(`Hub không có gói ${id}`);
  const buf = await hubFile(entry.file, HUB_LIMITS.packBytes);
  const check = checkCommunityPack(buf, { expectSha256: entry.sha256 });
  if (check.pack?.manifest && check.pack.manifest.id !== entry.id) check.errors.push('id trong gói khác index');
  return { entry, check };
}
