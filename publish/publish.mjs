// Đăng video đã dựng lên mạng xã hội qua Zernio (publish/zernio.mjs). Dùng chung cho REST (publish/http.mjs), CLI và MCP.
//   listVideos()          video đã dựng xong: job dựng từ mẫu (jobs/<id>/out.mp4) + edit (edits/<id>/out*.mp4)
//                         + file người dùng tự tải lên (publish/uploads.mjs: ~/.lumreels/publish-uploads/<id>)
//   publishVideo(input)   kiểm → tải file lên → tạo bài → lưu lịch sử (~/.lumreels/publish-history.json)
//   refreshPost(id)       hỏi lại trạng thái từng nền tảng · retry(id): đăng lại các nền tảng lỗi
// Video được chỉ bằng ref: "job/<id>", "edit/<id>" hoặc "file/<id>" (id chữ/số/gạch). Đường dẫn file trên máy chỉ qua input.file
// (CLI --file, MCP file): phải là video .mp4/.mov thật (kiểm magic bytes + ffprobe, publish/uploads.mjs), không gửi được file bất kỳ.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { userHome } from '../generator/user-key.mjs';
import { listUploads, readUpload, uploadView, localVideo } from './uploads.mjs';
import {
  ZernioError, listAccounts, uploadFile, buildPostBody, createPost, getPost, retryPost, summarizePost, composeCaption, getPublishingLimits,
  LIMITS, CAPTION_MAX, ERR_MSG,
} from './zernio.mjs';

const ID_RE = /^[\w-]{1,80}$/;
const HISTORY_MAX = 200;
export const historyFile = () => path.join(userHome(), 'publish-history.json');

/** "job/<id>" | "edit/<id>" | "file/<id>" | "<id>" (= job) → { kind, id } hoặc null. */
export function parseRef(ref) {
  const m = /^(?:(job|edit|file)[/:])?([\w-]{1,80})$/.exec(String(ref || '').trim());
  return m ? { kind: m[1] || 'job', id: m[2] } : null;
}

/** Chú thích gợi ý từ kịch bản: bỏ dòng "Kênh:", "CTA: x" → "x", "Tiêu đề: x" → x. */
export function captionFromScript(content) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => {
      if (/^(kênh|channel)\s*:/i.test(l)) { const m = /\bcta\s*:\s*(.+)$/i.exec(l); return m ? m[1].trim() : ''; } // "Kênh: X. CTA: Y" → "Y"
      return l.replace(/^(cta|tiêu đề|title)\s*:\s*/i, '');
    })
    .filter(Boolean);
  return lines.join('\n').slice(0, CAPTION_MAX);
}
const firstLine = (s) => String(s || '').split('\n').map((l) => l.trim()).find(Boolean) || '';

/** Video đã dựng xong, mới trước. { ref, kind, id, title, caption, mp4, poster, durationS, aspect, createdAt }. */
export async function listVideos({ limit = 60 } = {}) {
  const { listJobs, JOBS } = await import('../generator/jobs.mjs');
  const out = [];
  for (const j of listJobs()) {
    if (j.status !== 'done' || !fs.existsSync(path.join(JOBS, j.id, 'out.mp4'))) continue;
    const caption = captionFromScript(j.content);
    out.push({
      ref: `job/${j.id}`, kind: 'job', id: j.id, title: firstLine(caption).slice(0, 100) || j.templateTitle || j.id, template: j.templateTitle || j.templateId,
      caption, mp4: `/jobs/${j.id}/out.mp4`, poster: fs.existsSync(path.join(JOBS, j.id, 'preview.jpg')) ? `/jobs/${j.id}/preview.jpg` : null,
      durationS: j.output?.duration ?? j.durationS ?? null, aspect: j.aspect || '9:16', createdAt: j.updatedAt || j.createdAt,
    });
  }
  try {
    const E = await import('../edit/jobs.mjs');
    for (const e of E.listEdits(60)) {
      const f = E.currentOut(e.id);
      if (e.status !== 'done' || !f) continue;
      const name = String(e.sourceName || e.id).replace(/\.[a-z0-9]{2,4}$/i, '');
      out.push({
        ref: `edit/${e.id}`, kind: 'edit', id: e.id, title: name.slice(0, 100), template: e.styleName || e.style || null,
        caption: '', mp4: `/edits/${e.id}/${f}`, poster: null, durationS: e.sourceSeconds ?? null, aspect: e.ratio || '9:16', createdAt: e.updatedAt || e.createdAt,
      });
    }
  } catch { /* chưa cài phần edit: chỉ liệt kê job */ }
  for (const u of listUploads(limit)) out.push(uploadView(u));
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
}

/** ref → { file, title, caption, ref } hoặc ném no_video. */
export async function resolveVideo(ref) {
  const r = parseRef(ref);
  if (!r) throw new ZernioError('no_video');
  if (r.kind === 'job') {
    const { readJob, JOBS } = await import('../generator/jobs.mjs');
    const j = readJob(r.id);
    const file = path.join(JOBS, r.id, 'out.mp4');
    if (!j || j.status !== 'done' || !fs.existsSync(file)) throw new ZernioError('no_video');
    const caption = captionFromScript(j.content);
    return { ref: `job/${r.id}`, file, title: firstLine(caption).slice(0, 100) || j.templateTitle || r.id, caption };
  }
  if (r.kind === 'file') {
    const u = readUpload(r.id);
    if (!u) throw new ZernioError('no_video');
    return { ref: `file/${r.id}`, file: u.file, title: u.name, caption: '', ext: u.ext, contentType: u.ext === '.mov' ? 'video/quicktime' : 'video/mp4' };
  }
  const E = await import('../edit/jobs.mjs');
  const e = E.readEditJob(r.id);
  const f = e && E.currentOut(r.id);
  if (!e || e.status !== 'done' || !f) throw new ZernioError('no_video');
  return { ref: `edit/${r.id}`, file: path.join(E.editDir(r.id), f), title: String(e.sourceName || r.id).replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 100), caption: '' };
}

// ---- lịch sử đăng (chỉ trên máy này) ----
export function readHistory() {
  try { const j = JSON.parse(fs.readFileSync(historyFile(), 'utf8')); return Array.isArray(j) ? j : []; } catch { return []; }
}
function writeHistory(list) {
  fs.mkdirSync(userHome(), { recursive: true });
  const tmp = historyFile() + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list.slice(0, HISTORY_MAX), null, 1));
  fs.renameSync(tmp, historyFile());
}
/** Thay bản ghi cùng postId, hoặc cùng "base" (bản ghi đang gửi chưa có postId), đưa lên đầu. */
function upsertHistory(rec) {
  const same = (r) => (rec.postId && r.postId === rec.postId) || (rec.base && r.base === rec.base);
  const list = readHistory().filter((r) => !same(r));
  list.unshift(rec);
  writeHistory(list);
  return rec;
}

/**
 * Kiểm giới hạn từ lịch sử trên máy (chỉ thấy bài đăng từ máy này).
 *   25 bài/giờ mỗi tài khoản: Zernio từ chối → ném ZernioError (chặn trước cho đỡ tốn lượt tải file).
 *   TikTok 15 video / 24 giờ trượt: Zernio KHÔNG từ chối mà giữ bài, tự đăng khi có chỗ → chỉ trả cảnh báo.
 * Trả mảng câu cảnh báo (có thể rỗng).
 */
export function checkLocalLimits(accounts, whenMs, history = readHistory()) {
  const warnings = [];
  for (const a of accounts) {
    let hour = 0; let day = 0;
    for (const r of history) {
      const leg = (r.legs || []).find((l) => l.accountId === a.id);
      if (!leg || leg.state === 'failed' || leg.state === 'cancelled') continue;
      const t = Date.parse(r.scheduledFor || r.createdAt);
      if (!Number.isFinite(t)) continue;
      if (Math.abs(whenMs - t) < 3600_000) hour++;
      if (Math.abs(whenMs - t) < 86400_000) day++;
    }
    const name = `${a.platformName || a.platform} @${a.username}`;
    // Zernio không từ chối khi quá 25 bài/giờ: giữ bài và tự đăng khi có chỗ → chỉ cảnh báo
    if (hour >= LIMITS.perAccountHour) warnings.push(ERR_MSG.local_hour_cap.replace('{detail}', name));
    if (a.platform === 'tiktok' && day >= LIMITS.tiktokPerDay) warnings.push(ERR_MSG.local_tiktok_day.replace('{detail}', '@' + a.username));
  }
  return warnings;
}

/** Giờ hẹn: rỗng → đăng ngay; chuỗi ISO (có múi giờ) trong tương lai ≤ 1 năm. Trả { now } | { at, ms }. */
export function parseWhen(scheduledFor, nowMs = Date.now()) {
  if (scheduledFor === undefined || scheduledFor === null || scheduledFor === '' || scheduledFor === 'now') return { now: true, ms: nowMs };
  const s = String(scheduledFor).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-](\d{2}):(\d{2}))$/.exec(s);
  if (!m) throw new ZernioError('bad_time');
  // Date.parse "lăn" ngày sai (30/02 → 02/03): tự kiểm lịch + giờ phút trước
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4], m[5], m[6] || '0'].map(Number);
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(); // số ngày của tháng mo
  if (mo < 1 || mo > 12 || d < 1 || d > dim || h > 23 || mi > 59 || se > 59) throw new ZernioError('bad_time');
  if (m[8] !== undefined && (Number(m[8]) > 14 || Number(m[9]) > 59)) throw new ZernioError('bad_time');
  const ms = Date.parse(s);
  if (!Number.isFinite(ms) || ms < nowMs + 60_000 || ms > nowMs + 366 * 86400_000) throw new ZernioError('bad_time');
  return { at: new Date(ms).toISOString(), ms };
}

/**
 * Lựa chọn TikTok của người dùng cho từng tài khoản. Nhận:
 *   input.tiktok = { [accountId]: { privacyLevel, allowComment, allowDuet, allowStitch } }   (giao diện: chọn riêng từng tài khoản)
 *   input.tiktokPrivacy + tiktokAllowComment/Duet/Stitch                                        (CLI, MCP: áp cho mọi tài khoản TikTok)
 * Không có giá trị mặc định cho chế độ hiển thị: thiếu → lỗi tiktok_privacy (luật TikTok).
 */
function tiktokChoice(input, id) {
  const per = input.tiktok && typeof input.tiktok === 'object' && input.tiktok[id] && typeof input.tiktok[id] === 'object' ? input.tiktok[id] : {};
  const pick = (k, g) => (per[k] !== undefined ? per[k] : input[g]);
  const privacy = pick('privacyLevel', 'tiktokPrivacy');
  return {
    privacyLevel: typeof privacy === 'string' ? privacy.trim().toUpperCase() : '',
    allowComment: pick('allowComment', 'tiktokAllowComment') === true,
    allowDuet: pick('allowDuet', 'tiktokAllowDuet') === true,
    allowStitch: pick('allowStitch', 'tiktokAllowStitch') === true,
  };
}
/** Đọc cài đặt đăng của từng tài khoản TikTok, kiểm lựa chọn. Trả { [id]: options } + cảnh báo khi phải tắt ô creator đã khoá. */
async function checkTikTok(picked, input) {
  const out = {}; const warnings = [];
  for (const a of picked.filter((x) => x.platform === 'tiktok')) {
    // Gửi vào hộp nháp TikTok (Creator Inbox): người dùng tự chọn ai xem + bấm đăng trong app TikTok → không chọn hộ gì ở đây
    if (input.tiktokDraft === true) { out[a.id] = { draft: true }; continue; }
    const name = '@' + a.username;
    const c = tiktokChoice(input, a.id);
    if (!c.privacyLevel) throw new ZernioError('tiktok_privacy', { detail: name });
    let lim;
    try { lim = await getPublishingLimits(a.id); } catch (e) {
      if (e instanceof ZernioError && ['bad_key', 'reconnect', 'rate_limited', 'network', 'payment', 'forbidden'].includes(e.code)) throw e;
      throw new ZernioError('tiktok_limits', { detail: name });
    }
    if (!lim.canPostMore) throw new ZernioError('account_restricted');
    if (!lim.privacyLevels.some((l) => l.value === c.privacyLevel)) throw new ZernioError('tiktok_privacy', { detail: name });
    const off = [];
    for (const [k, n] of [['allowComment', 'comment'], ['allowDuet', 'duet'], ['allowStitch', 'stitch']]) {
      if (c[k] && !lim.interactions[n]) { c[k] = false; off.push(n); }
    }
    if (off.length) warnings.push(`TikTok ${name} đã tắt ${off.join(', ')} trong app TikTok nên Lumreels để tắt.`);
    out[a.id] = c;
  }
  return { options: out, warnings };
}

/**
 * Khoá chống đăng trùng: cùng video + tài khoản + chữ + giờ + lựa chọn → cùng khoá (Zernio trả lại bài cũ thay vì tạo bài thứ 2).
 * hash: sha256 nội dung file (CLI/MCP --file): cùng nội dung ở tên/đường dẫn khác vẫn cùng khoá.
 */
export function publishKey({ ref, file, hash, accountIds, caption, title, at, tiktok, aiLabel }) {
  let fileSig = hash ? 'sha256:' + hash : '';
  if (!fileSig) { try { const st = fs.statSync(file); fileSig = `${st.size}:${Math.round(st.mtimeMs)}`; } catch { /* file đã kiểm trước */ } }
  const tt = Object.keys(tiktok || {}).sort().map((k) => [k, tiktok[k]]);
  const raw = JSON.stringify([ref || (hash ? 'file' : path.basename(String(file || ''))), fileSig, [...accountIds].sort(), caption, title, at || 'now', tt, !!aiLabel]);
  return 'lumreels-' + crypto.createHash('sha256').update(raw).digest('hex').slice(0, 40);
}
/**
 * Lỗi chắc chắn chưa tạo bài (Zernio từ chối hẳn): lần bấm sau dùng khoá mới. Lỗi mạng/5xx/409 đang xử lý: giữ khoá cũ để không đăng trùng.
 * idem_reused (khoá đã dùng cho yêu cầu khác): lần trước có thể đã tạo bài → KHÔNG tự đổi khoá (người dùng xem zernio.com hoặc đổi chữ).
 */
const definitive = (e) => e instanceof ZernioError && e.code !== 'idem_reused' && Number.isFinite(e.status) && e.status >= 400 && e.status < 500 && ![408, 409, 425, 429].includes(e.status);
/** Tiêu đề bài (YouTube): dòng đầu chú thích (bỏ hashtag); chú thích trống mới lấy tên video. */
export function postTitle(caption, fallback) {
  const line = String(caption || '').split('\n').map((l) => l.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '').trim()).find(Boolean) || '';
  return (line || String(fallback || '')).slice(0, 100);
}

let busy = false;
const inflight = new Set(); // khoá (base) đang gửi trong tiến trình này
export const STALE_MS = 5 * 60_000; // bản ghi 'sending' quá 5 phút mà không còn đang gửi → "Không rõ, kiểm trên Zernio"
/**
 * Đăng 1 video. input: { video: ref | file (chỉ dùng nội bộ/kiểm thử: { file, title }) | file: đường dẫn .mp4/.mov trên máy (CLI, MCP),
 *   accountIds[], caption?, hashtags?, title?,
 *   scheduledFor?: ISO, tiktokConsent?: bool, tiktok?: { [accountId]: { privacyLevel, allowComment, allowDuet, allowStitch } },
 *   tiktokPrivacy?, tiktokAllowComment?, tiktokAllowDuet?, tiktokAllowStitch?, aiLabel?: bool, source?: 'web'|'cli'|'mcp'|'auto',
 *   tiktokDraft?: bool (TikTok vào hộp nháp), fileRoots?: string[] (input.file chỉ nhận trong các thư mục này: MCP),
 *   idemBase?: khoá chống trùng cố định, chỉ dùng nội bộ (Tự động đăng: theo ref; Đăng lại bản ghi kẹt: khoá cũ) — lần thử lại giữ đúng khoá dù giờ đăng đổi }
 * Tiêu đề (YouTube): input.title, không có thì dòng đầu chú thích, chú thích trống thì tên video.
 * opts.lang: 'vi' | 'en' cho dòng log (CLI/MCP tiếng Anh).
 * Trả bản ghi lịch sử: { postId, ref, title, caption, createdAt, scheduledFor, status, legs[], warnings, again? }.
 *   again: true = bài y hệt đã gửi trước đó, trả lại bài cũ (không đăng lần 2).
 */
export async function publishVideo(input = {}, { log = () => {}, lang = 'vi' } = {}) {
  if (busy) throw new ZernioError('publish_busy');
  busy = true;
  const L = (vi, en) => (lang === 'en' ? en : vi);
  try {
    const v = input.file ? await localVideo(input.file, { roots: Array.isArray(input.fileRoots) ? input.fileRoots : null })
      : input.video && typeof input.video === 'object' ? input.video : await resolveVideo(input.video);
    if (!v?.file || !fs.existsSync(v.file)) throw new ZernioError('no_video');
    const ids = [...new Set((Array.isArray(input.accountIds) ? input.accountIds : []).map(String).filter((x) => ID_RE.test(x)))].slice(0, 20);
    if (!ids.length) throw new ZernioError('no_account');
    const when = parseWhen(input.scheduledFor);
    const all = await listAccounts();
    const byId = Object.fromEntries(all.map((a) => [a.id, a]));
    const picked = ids.map((id) => byId[id]);
    if (picked.some((a) => !a)) throw new ZernioError('unknown_account');
    const bad = picked.find((a) => a.needsReconnect);
    if (bad) throw new ZernioError('need_reconnect', { detail: `${bad.platformName} @${bad.username}` });
    const ttDraft = input.tiktokDraft === true;
    if (picked.some((a) => a.platform === 'tiktok') && !ttDraft && input.tiktokConsent !== true) throw new ZernioError('tiktok_consent');
    const tt = await checkTikTok(picked, input);
    const limitWarn = checkLocalLimits(picked, when.ms);
    const caption = composeCaption(input.caption ?? v.caption ?? '', input.hashtags);
    const title = input.title ? String(input.title).slice(0, 100) : postTitle(input.caption ?? v.caption ?? '', v.title);
    const aiLabel = input.aiLabel === true;

    // Khoá chống trùng: tính từ nội dung, GHI vào lịch sử trước khi gửi (bấm 2 lần / mất mạng giữa chừng → cùng khoá)
    const fixed = typeof input.idemBase === 'string' && /^[\w-]{8,80}$/.test(input.idemBase) ? input.idemBase : null;
    const base = fixed || publishKey({ ref: v.ref, file: v.file, hash: v.hash, accountIds: ids, caption, title, at: when.at, tiktok: tt.options, aiLabel });
    if (inflight.has(base)) throw new ZernioError('publish_busy');
    let prev = readHistory().find((r) => r.base === base);
    if (!fixed && prev?.postId && Date.now() - Date.parse(prev.createdAt) > 86400_000) {
      // Bài y hệt đã đăng hơn 24 giờ trước (hết hạn khoá của Zernio): cho đăng lại, bản ghi cũ đổi tên để không bị ghi đè
      upsertHistoryKeepOrder({ ...prev, base: `${prev.base}~${Date.parse(prev.createdAt)}` }, prev.postId);
      prev = null;
    }
    if (prev?.postId) {
      log(L(`[publish] bài này đã gửi rồi (${prev.postId}): trả lại bài cũ, không đăng lần 2`, `[publish] already sent as ${prev.postId}: returning that post, not posting again`));
      let rec = prev;
      try { rec = await refreshPost(prev.postId); } catch { /* giữ bản ghi cũ */ }
      return { ...rec, again: true };
    }
    const attempts = prev ? (prev.retryNew ? (prev.attempts || 1) + 1 : prev.attempts || 1) : 1;
    const idem = attempts > 1 ? `${base}-${attempts}` : base;
    const common = {
      base, idem, attempts, ref: v.ref || null, title: String(v.title || title || '').slice(0, 100), postTitle: title, caption: caption.slice(0, 300), source: input.source || 'web',
      createdAt: prev?.createdAt || new Date().toISOString(), scheduledFor: when.at || null, ...(ttDraft && picked.some((a) => a.platform === 'tiktok') ? { tiktokDraft: true } : {}),
      accounts: picked.map((a) => ({ id: a.id, platform: a.platform, username: a.username })), sentAt: new Date().toISOString(),
      // đủ để bấm "Đăng lại" đúng khoá cũ khi bản ghi kẹt 'sending' (server tắt giữa chừng): resendPost(base)
      ...(v.ref ? { resend: {
        video: v.ref, accountIds: ids, caption: input.caption ?? v.caption ?? '', hashtags: input.hashtags, title: input.title, scheduledFor: when.at || undefined, idemBase: base,
        tiktok: input.tiktok, tiktokPrivacy: input.tiktokPrivacy, tiktokAllowComment: input.tiktokAllowComment, tiktokAllowDuet: input.tiktokAllowDuet, tiktokAllowStitch: input.tiktokAllowStitch,
        tiktokConsent: input.tiktokConsent === true, tiktokDraft: ttDraft, aiLabel,
      } } : {}),
    };
    inflight.add(base);
    upsertHistory({ ...common, postId: null, status: 'sending', legs: [], warnings: [] });

    let s;
    try {
      const mb = (fs.statSync(v.file).size / 1048576).toFixed(1);
      log(L(`[publish] tải ${path.basename(v.file)} (${mb} MB) lên Zernio`, `[publish] uploading ${path.basename(v.file)} (${mb} MB) to Zernio`));
      const ext = v.ext === '.mov' ? '.mov' : '.mp4';
      const media = await uploadFile(v.file, { filename: `${(v.ref || 'video').replace(/[^\w-]/g, '-')}${ext}`, contentType: v.contentType || 'video/mp4', idem: idem + ':up' });
      const body = buildPostBody({ mediaUrl: media.url, accounts: picked, caption, title, when, tiktokConsent: input.tiktokConsent === true, aiLabel, tiktok: tt.options });
      log(L(`[publish] tạo bài: ${picked.map((a) => a.platform).join(', ')} · ${when.at ? 'hẹn ' + when.at : 'đăng ngay'}`,
        `[publish] creating post: ${picked.map((a) => a.platform).join(', ')} · ${when.at ? 'scheduled ' + when.at : 'post now'}`));
      const post = await createPost(body, { idem });
      s = summarizePost(post, byId);
      if (!s.postId) throw new ZernioError('zernio', { detail: 'không nhận được mã bài' });
    } catch (e) {
      upsertHistory({ ...common, postId: null, status: 'sending', legs: [], warnings: [], retryNew: definitive(e), lastError: e instanceof ZernioError ? e.code : 'unknown' });
      throw e;
    }
    return upsertHistory({
      ...common, postId: s.postId, status: s.status, legs: s.legs, warnings: [...tt.warnings, ...limitWarn, ...s.warnings].slice(0, 10),
    });
  } finally { busy = false; inflight.clear(); }
}

/** Bản ghi 'sending' không có mã bài, không còn đang gửi, quá STALE_MS: không rõ Zernio đã nhận chưa. */
export const isStale = (r, nowMs = Date.now()) => !r.postId && !r.autoError && r.status === 'sending' && !inflight.has(r.base)
  && nowMs - Date.parse(r.sentAt || r.createdAt || 0) > STALE_MS;

/**
 * Bài đã gửi + lỗi của Tự động đăng (autoError) + bản ghi kẹt 'sending' (stale: true, hiện "Không rõ, kiểm trên Zernio" + Đăng lại).
 * Bản ghi kẹt của Tự động đăng không hiện riêng: lúc khởi động đã thành dòng autoError (auto.mjs recoverAuto), Đăng lại dùng đúng khoá cũ.
 */
export const listPosts = (limit = 30, nowMs = Date.now()) => readHistory()
  .filter((r) => r.postId || r.autoError || (r.resend && r.source !== 'auto' && isStale(r, nowMs)))
  .map((r) => (!r.postId && !r.autoError ? { ...r, stale: true, status: r.retryNew ? 'failed' : 'unknown' } : r))
  .slice(0, limit);

/**
 * Đăng lại 1 bản ghi kẹt 'sending' với ĐÚNG khoá cũ (Zernio đã nhận → trả bài cũ, chưa nhận → tạo bài).
 * Giờ hẹn đã qua → đăng ngay, khoá vẫn giữ (resend.idemBase = khoá cũ).
 */
export async function resendPost(base, { log = () => {}, nowMs = Date.now() } = {}) {
  const rec = readHistory().find((r) => r.base === base && !r.postId && r.resend);
  if (!rec) throw new ZernioError('not_found');
  const sf = rec.resend.scheduledFor;
  const scheduledFor = sf && Date.parse(sf) > nowMs + 90_000 ? sf : undefined;
  return publishVideo({ ...rec.resend, scheduledFor, source: rec.source || 'web' }, { log });
}

/**
 * Ghi 1 lần Tự động đăng không thành (AI lỗi, Zernio từ chối…) vào lịch sử để hiện ở mục "Đã gửi".
 * Cùng ref chỉ giữ 1 dòng lỗi mới nhất; đăng được rồi thì clearAutoError(ref).
 */
export function recordAutoError({ ref, title, error, code }) {
  const list = readHistory().filter((r) => !(r.autoError && r.ref === ref));
  list.unshift({ postId: null, autoId: 'auto-' + crypto.randomBytes(5).toString('hex'), ref, title: String(title || ref || '').slice(0, 100), source: 'auto', autoError: true,
    status: 'failed', error: String(error || '').slice(0, 300), code: code || 'error', createdAt: new Date().toISOString(), legs: [], warnings: [] });
  writeHistory(list);
  return list[0];
}
export function clearAutoError(ref) {
  const list = readHistory();
  const keep = list.filter((r) => !(r.autoError && r.ref === ref));
  if (keep.length !== list.length) writeHistory(keep);
}

/** Hỏi lại trạng thái 1 bài, cập nhật lịch sử. */
export async function refreshPost(postId) {
  if (!ID_RE.test(String(postId))) throw new ZernioError('not_found');
  const old = readHistory().find((r) => r.postId === postId);
  const names = Object.fromEntries((old?.accounts || []).map((a) => [a.id, a]));
  const s = summarizePost(await getPost(postId), names);
  const rec = { ...(old || { postId, createdAt: new Date().toISOString(), ref: null, title: '', caption: '' }), status: s.status, legs: s.legs, checkedAt: new Date().toISOString() };
  return old ? upsertHistoryKeepOrder(rec) : rec;
}
function upsertHistoryKeepOrder(rec, postId = rec.postId) {
  const list = readHistory().map((r) => (r.postId === postId ? rec : r));
  writeHistory(list);
  return rec;
}
/**
 * Đăng lại các nền tảng lỗi của 1 bài. Chống gửi trùng:
 *   - hỏi trạng thái trước: không còn nền tảng nào lỗi (đã đăng lại rồi / đang đăng) → không gửi, trả { retried: false };
 *   - Idempotency-Key cố định theo bài + số lần thử (lumreels-retry-<postId>-<n>), ghi vào lịch sử TRƯỚC khi gửi;
 *     gửi lỗi giữa chừng → lần bấm sau dùng lại đúng khoá đó (Zernio không chạy lại 2 lần);
 *   - 1 bài chỉ 1 lần đăng lại cùng lúc trên máy này.
 */
const retrying = new Set();
export async function retry(postId) {
  if (!ID_RE.test(String(postId))) throw new ZernioError('not_found');
  if (retrying.has(postId)) throw new ZernioError('busy');
  retrying.add(postId);
  try {
    const cur = await refreshPost(postId);
    if (!(cur.legs || []).some((l) => l.state === 'failed')) return { ...cur, retried: false };
    const old = readHistory().find((r) => r.postId === postId) || null;
    const n = old?.retryNext || (old?.retries || 0) + 1;
    if (old) upsertHistoryKeepOrder({ ...old, retryNext: n });
    await retryPost(postId, { idem: `lumreels-retry-${postId}-${n}` });
    const now = readHistory().find((r) => r.postId === postId);
    if (now) upsertHistoryKeepOrder({ ...now, retries: n, retryNext: null });
    return { ...(await refreshPost(postId)), retried: true };
  } finally { retrying.delete(postId); }
}
