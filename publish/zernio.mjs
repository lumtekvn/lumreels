// Client API Zernio v2 (https://docs.zernio.com/v2): đăng video lên TikTok / Instagram Reels / YouTube Shorts / nền tảng khác.
// Không thêm thư viện: fetch có sẵn của Node 22 (SDK @zernio/node nặng hơn mà chỉ cần 6 lệnh gọi).
//   Xác thực: Authorization: Bearer sk_… · Lỗi: { error: { code, message, retryable, requestId } } · Ghi: header Idempotency-Key.
//   GET  /auth/verify                     kiểm khoá (không đọc dữ liệu khác)
//   GET  /accounts                        tài khoản mạng xã hội đã kết nối trên zernio.com
//   POST /media/uploads                   → { id, uploadUrl (presigned), url (công khai), expiresIn }
//   PUT  <uploadUrl>                      byte của file, cùng Content-Type, KHÔNG gửi khoá
//   POST /media/uploads/{id}/complete     xác nhận file đã lên
//   POST /posts                           { content, mediaItems, platforms[{platform, accountId, platformOptions}], publishNow | scheduledFor }
//   GET  /posts/{id}                      trạng thái từng nền tảng: platforms[].status, platformPostUrl, error{message, category, source}
//   POST /posts/{id}/retries              đăng lại các nền tảng lỗi
//   GET  /accounts/{id}/publishing-limits TikTok: chế độ hiển thị được phép + bình luận/duet/stitch creator đã tắt (luật TikTok: không đặt sẵn)
// Khoá: ~/.lumreels/credentials.json (nhập trong app, generator/user-key.mjs) thắng biến môi trường ZERNIO_API_KEY.
// KHÔNG BAO GIỜ ghi khoá ra log/response: ra ngoài chỉ có 4 ký tự cuối.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { readZernioKey, keyHint, zernioKeyShapeOk } from '../generator/user-key.mjs';

export const DEFAULT_BASE = 'https://api.zernio.com/v2';
/** Link đăng ký Zernio: link giới thiệu (affiliate, qua Dub) của LumReels. Ghi đè bằng biến môi trường ZERNIO_REF_URL. */
export const ZERNIO_REF_URL = process.env.ZERNIO_REF_URL || 'https://zernio.link/nam-nguyen';
export const ZERNIO_KEYS_URL = 'https://zernio.com/dashboard/api-keys';
export const ZERNIO_DASH_URL = 'https://zernio.com/dashboard';
/** Giới hạn của Zernio (docs/guides/rate-limits): 25 bài/giờ mỗi tài khoản; TikTok 15 video/ngày (UTC). */
export const LIMITS = Object.freeze({ perAccountHour: 25, tiktokPerDay: 15 });
export const CAPTION_MAX = 2200; // TikTok + Instagram: 2200 ký tự
export const TITLE_MAX = 100; // YouTube
/** Số ký tự tối đa của phần chữ bài đăng theo nền tảng (chữ + hashtag). Không có trong bảng → CAPTION_MAX. */
export const TEXT_MAX = Object.freeze({
  twitter: 280, bluesky: 300, snapchat: 160, threads: 500, pinterest: 500, tiktok: 2200, instagram: 2200, facebook: 2200, linkedin: 3000, youtube: 5000,
});
/** Giới hạn nhỏ nhất trong các nền tảng (bỏ tên lạ). Rỗng → CAPTION_MAX. */
export const textLimit = (platforms = []) => Math.min(CAPTION_MAX, ...[].concat(platforms).filter((p) => Object.hasOwn(TEXT_MAX, p)).map((p) => TEXT_MAX[p]));

/** Nền tảng đăng được video dọc, theo thứ tự hiện. Tên hiển thị không dịch. */
export const PLATFORMS = Object.freeze({
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', threads: 'Threads', twitter: 'X',
  linkedin: 'LinkedIn', pinterest: 'Pinterest', bluesky: 'Bluesky', snapchat: 'Snapchat',
});

/**
 * Địa chỉ API: ZERNIO_BASE_URL (máy chủ giả khi kiểm thử / chế độ demo) hoặc mặc định.
 * Chỉ nhận https://, hoặc http:// tới máy này; không user:pass, ?query, #. Sai luật → null (không gửi khoá đi đâu cả).
 */
export function zernioBase() {
  const raw = String(process.env.ZERNIO_BASE_URL || '').trim() || DEFAULT_BASE;
  try {
    const u = new URL(raw);
    const local = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(u.hostname);
    if (!(u.protocol === 'https:' || (u.protocol === 'http:' && local)) || u.username || u.password || u.search || u.hash) return null;
    return { url: (u.origin + u.pathname).replace(/\/+$/, ''), origin: u.origin, local };
  } catch { return null; }
}

/** Khoá đang dùng: { key, source: 'app'|'env', hint } hoặc null. Khoá lưu cho host khác thì không dùng (reason 'origin'). */
export function currentKey() {
  const base = zernioBase();
  const saved = readZernioKey();
  if (saved) {
    if (base && saved.origin === base.origin) return { key: saved.key, source: 'app', hint: keyHint(saved.key) };
    let savedFor = null;
    try { savedFor = new URL(saved.origin).host; } catch { /* origin hỏng */ }
    return { key: null, source: 'app', hint: keyHint(saved.key), reason: 'origin', savedFor };
  }
  const env = String(process.env.ZERNIO_API_KEY || '').trim();
  if (zernioKeyShapeOk(env)) return { key: env, source: 'env', hint: keyHint(env) };
  return null;
}
/** Thông tin khoá để hiện ra (không có khoá). */
export function keyInfo() {
  const k = currentKey();
  return k ? { present: true, usable: !!k.key, source: k.source, hint: k.hint, reason: k.reason || null, savedFor: k.savedFor || null }
    : { present: false, usable: false, source: null, hint: null, reason: null, savedFor: null };
}

/** Che khoá Zernio trong chuỗi: sk_… (đủ quyền) và zrk_… (khoá bị giới hạn nhóm quyền). */
export const hideKeys = (s) => String(s ?? '').replace(/\b(sk|zrk)_[A-Za-z0-9_-]{8,}/g, '$1_…');

// ---- lỗi: mã ổn định + câu tiếng Việt dễ hiểu (giao diện dịch theo mã) ----
export const ERR_MSG = {
  no_key: 'Chưa có khoá Zernio. Tạo khoá ở zernio.com (Dashboard > API keys) rồi dán vào ô Khoá.',
  key_origin: 'Khoá Zernio đã lưu cho địa chỉ API khác. Dán lại khoá.',
  bad_url: 'ZERNIO_BASE_URL không hợp lệ (cần https://). Sửa hoặc xoá biến này.',
  bad_key: 'Khoá Zernio sai hoặc đã bị thu hồi. Tạo khoá mới ở zernio.com (Dashboard > API keys) rồi dán lại.',
  reconnect: 'Một tài khoản mạng xã hội cần kết nối lại. Vào zernio.com, mục Accounts, bấm Reconnect.',
  payment: 'Tài khoản Zernio đang tạm dừng hoặc cần thanh toán. Kiểm tra mục Billing trên zernio.com.',
  forbidden: 'Khoá này không có quyền đăng bài. Tạo khoá có quyền ghi (Read & write) trên zernio.com.',
  rate_limited: 'Đăng quá nhanh. Zernio cho tối đa 25 bài/giờ mỗi tài khoản, TikTok 15 video/ngày. Thử lại sau.',
  too_large: 'Video quá lớn để tải lên. Dựng bản ngắn hơn rồi thử lại.',
  bad_media: 'Zernio không đọc được file video. Dựng lại video rồi thử lại.',
  account_restricted: 'Tài khoản này vừa đăng lỗi nhiều lần nên Zernio tạm chặn. Kiểm tra tài khoản trên zernio.com rồi thử lại.',
  busy: 'Bài này đang được gửi. Chờ vài giây rồi xem lại.',
  duplicate: 'Bài giống hệt đã đăng hoặc đã hẹn trên tài khoản này trong 24 giờ qua. Đổi chữ hoặc đợi 24 giờ.',
  not_found: 'Không thấy bài này trên Zernio (có thể đã bị xoá).',
  invalid: 'Zernio từ chối yêu cầu: {detail}',
  network: 'Không kết nối được Zernio. Kiểm tra mạng rồi thử lại.',
  server: 'Zernio đang lỗi tạm thời. Thử lại sau ít phút.',
  upload: 'Tải video lên Zernio không xong. Thử lại.',
  zernio: 'Zernio báo lỗi: {detail}',
  // lỗi phía app (kiểm trước khi gọi Zernio)
  no_video: 'Không thấy video này, hoặc video chưa dựng xong.',
  no_account: 'Chọn ít nhất 1 tài khoản để đăng.',
  unknown_account: 'Có tài khoản không còn trên Zernio. Bấm Tải lại danh sách rồi chọn lại.',
  need_reconnect: 'Tài khoản {detail} cần kết nối lại trên zernio.com trước khi đăng.',
  tiktok_privacy: 'Chọn ai được xem video trên TikTok {detail} rồi bấm Đăng.',
  tiktok_limits: 'Không đọc được cài đặt đăng của TikTok {detail}. Thử lại sau ít phút.',
  tiktok_consent: 'TikTok yêu cầu bạn xác nhận đã xem lại video và đồng ý đăng. Tick ô xác nhận rồi bấm Đăng.',
  bad_time: 'Giờ hẹn không hợp lệ: chọn 1 thời điểm trong tương lai (tối đa 1 năm).',
  local_hour_cap: 'Tài khoản {detail} đã có 25 bài trong 1 giờ qua (giới hạn của Zernio). Zernio sẽ giữ bài và tự đăng khi có chỗ trống.',
  idem_reused: 'Mã chống đăng trùng (Idempotency-Key) này vừa dùng cho 1 bài khác trong 24 giờ qua. Bấm Đăng lần nữa để gửi với mã mới.',
  local_tiktok_day: 'TikTok {detail} đã có 15 video trong 24 giờ qua. Zernio sẽ giữ bài và tự đăng khi có chỗ trống.',
  publish_busy: 'Đang đăng 1 video khác. Chờ xong rồi bấm tiếp.',
};
/**
 * Bản tiếng Anh của ERR_MSG / FIX_MSG cho đầu ra CLI + MCP (đối tác, agent). REST giữ câu tiếng Việt: giao diện tự dịch theo mã.
 * Ngôn ngữ: LUMREELS_LANG, rồi LC_ALL / LC_MESSAGES / LANG; bắt đầu bằng "vi" → tiếng Việt, còn lại (kể cả không đặt) → tiếng Anh.
 */
export const ERR_MSG_EN = {
  no_key: 'No Zernio API key yet. Create one on zernio.com (Dashboard > API keys) and paste it in the app (Publish tab), or set ZERNIO_API_KEY.',
  key_origin: 'The saved Zernio key belongs to a different API address. Paste the key again.',
  bad_url: 'ZERNIO_BASE_URL is invalid (needs https://). Fix or remove it.',
  bad_key: 'The Zernio key is wrong or revoked. Create a new key on zernio.com (Dashboard > API keys) and paste it again.',
  reconnect: 'A social account needs reconnecting. On zernio.com open Accounts and press Reconnect.',
  payment: 'The Zernio account is paused or needs payment. Check Billing on zernio.com.',
  forbidden: 'This key cannot post. Create a key with read & write access on zernio.com.',
  rate_limited: 'Posting too fast. Zernio allows 25 posts an hour per account and 15 TikTok videos a day. Try again later.',
  too_large: 'The video is too large to upload. Use a shorter or smaller file.',
  bad_media: 'Zernio could not read the video file. Export it again and retry.',
  account_restricted: 'Zernio paused this account after repeated failures. Check the account on zernio.com, then retry.',
  busy: 'This post is still being sent. Wait a few seconds and check again.',
  duplicate: 'The same post was already posted or scheduled on this account in the last 24 hours. Change the text or wait 24 hours.',
  idem_reused: 'This Idempotency-Key was just used for a different post in the last 24 hours. Publish again to send it with a new key.',
  not_found: 'This post was not found on Zernio (it may have been deleted).',
  invalid: 'Zernio rejected the request: {detail}',
  network: 'Could not reach Zernio. Check your connection and try again.',
  server: 'Zernio has a temporary error. Try again in a few minutes.',
  upload: 'Uploading the video to Zernio did not finish. Try again.',
  zernio: 'Zernio error: {detail}',
  no_video: 'Video not found, or it is not finished yet.',
  no_account: 'Pick at least one account to post to.',
  unknown_account: 'An account is no longer on Zernio. Reload the account list and pick again.',
  need_reconnect: 'Account {detail} must be reconnected on zernio.com before posting.',
  tiktok_privacy: 'Choose who can watch the video on TikTok {detail}, then publish again.',
  tiktok_limits: 'Could not read the posting settings of TikTok {detail}. Try again in a few minutes.',
  tiktok_consent: 'TikTok requires you to confirm you reviewed the video and agree to post it.',
  bad_time: 'Invalid schedule time: pick a moment in the future (at most 1 year ahead).',
  local_hour_cap: 'Account {detail} already has 25 posts in the last hour (Zernio limit). Zernio holds the post and publishes it when a slot frees.',
  local_tiktok_day: 'TikTok {detail} already has 15 videos in the last 24 hours. Zernio holds the post and publishes it when a slot frees.',
  publish_busy: 'Another video is being published. Wait for it to finish, then try again.',
};
export const FIX_MSG_EN = {
  auth_expired: 'The account connection expired. Reconnect it on zernio.com, then retry.',
  user_content: 'The video or text does not meet the platform rules (length, format, characters). Fix it and post again.',
  user_abuse: 'The platform thinks you post too often. Wait a few hours, then retry.',
  platform_rate_limit: 'The platform is limiting posts. Try again later.',
  quota_exhausted: 'The platform daily quota is used up. Retry tomorrow.',
  account_issue: 'Wrong account type (Instagram needs a professional account). Fix it on the platform.',
  platform_rejected: 'The platform rejected the content under its policy. Change the content and post again.',
  platform_error: 'Temporary platform error. Retry in a few minutes.',
  system_error: 'Temporary Zernio error. Retry; if it keeps failing, contact Zernio.',
  unknown: 'Unknown error. Check the details and retry.',
};
export function outLang(env = process.env) {
  const v = String(env.LUMREELS_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG || '').trim().toLowerCase();
  return v.startsWith('vi') ? 'vi' : 'en';
}
/** Câu lỗi theo ngôn ngữ đầu ra (CLI/MCP). Lỗi khác ZernioError: dùng bảng .en của lỗi nếu có (file video), không thì message gốc. */
export function errText(e, lang = outLang()) {
  if (lang !== 'en' || !e) return String(e?.message || e);
  if (e instanceof ZernioError && ERR_MSG_EN[e.code]) {
    let m = ERR_MSG_EN[e.code].replace('{detail}', e.detail || 'unknown');
    if (e.code === 'rate_limited' && e.retryAfter) m += ` (wait about ${Math.max(1, Math.ceil(e.retryAfter / 60))} min)`;
    return m;
  }
  return String(e.messageEn || e.message || e);
}
/** Câu cảnh báo tiếng Việt do app sinh (lịch sử dùng chung với giao diện) → tiếng Anh cho CLI/MCP. */
export function warnText(w, lang = outLang()) {
  const s = String(w || '');
  if (lang !== 'en') return s;
  let m = /^Tài khoản (.+) đã có 25 bài trong 1 giờ qua/.exec(s);
  if (m) return ERR_MSG_EN.local_hour_cap.replace('{detail}', m[1]);
  m = /^TikTok (.+) đã có 15 video trong 24 giờ qua/.exec(s);
  if (m) return ERR_MSG_EN.local_tiktok_day.replace('{detail}', m[1]);
  m = /^TikTok (.+) đã tắt (.+) trong app TikTok nên Lumreels để tắt\.$/.exec(s);
  if (m) return `TikTok ${m[1]} turned off ${m[2]} in the TikTok app, so LumReels leaves it off.`;
  return s;
}
/** Bản ghi bài đăng (lịch sử / summarizePost) → bản để in ra CLI/MCP theo ngôn ngữ đầu ra. */
export function localizePost(rec, lang = outLang()) {
  if (lang !== 'en' || !rec || typeof rec !== 'object') return rec;
  return {
    ...rec,
    legs: (rec.legs || []).map((l) => (l.state === 'failed' ? { ...l, error: l.error === 'không rõ' ? 'unknown' : l.error, fix: FIX_MSG_EN[l.category] || FIX_MSG_EN.unknown } : l)),
    warnings: (rec.warnings || []).map((w) => warnText(w, lang)),
  };
}

export class ZernioError extends Error {
  constructor(code, { status = null, detail = '', retryAfter = null, requestId = null, retryable = null, param = null, issues = null, docUrl = null } = {}) {
    const d = hideKeys(detail || '').slice(0, 240);
    let msg = (ERR_MSG[code] || ERR_MSG.zernio).replace('{detail}', d || 'không rõ');
    if (code === 'rate_limited' && retryAfter) msg += ` (đợi khoảng ${Math.max(1, Math.ceil(retryAfter / 60))} phút)`;
    super(msg);
    this.name = 'ZernioError'; this.code = code; this.status = status; this.detail = d; this.retryAfter = retryAfter; this.requestId = requestId;
    this.retryable = typeof retryable === 'boolean' ? retryable : null;
    this.param = typeof param === 'string' ? hideKeys(param).slice(0, 120) : null;
    // issues: [{ path, message }] của lỗi kiểm dữ liệu (tối đa 10)
    this.issues = Array.isArray(issues) ? issues.slice(0, 10).map((i) => ({
      path: Array.isArray(i?.path) ? i.path.map(String).join('.').slice(0, 120) : typeof i?.path === 'string' ? i.path.slice(0, 120) : null,
      message: hideKeys(i?.message || '').slice(0, 200),
    })) : null;
    this.docUrl = typeof docUrl === 'string' && /^https:\/\/([a-z0-9-]+\.)*zernio\.com\//.test(docUrl) ? docUrl.slice(0, 200) : null;
  }
  toJSON() {
    return { error: this.message, code: this.code, status: this.status, detail: this.detail || null, retryAfter: this.retryAfter,
      retryable: this.retryable, param: this.param, issues: this.issues, docUrl: this.docUrl, requestId: this.requestId };
  }
}
const CODE_MAP = {
  invalid_credentials: 'bad_key', reconnect_required: 'reconnect', payment_required: 'payment', insufficient_permissions: 'forbidden',
  rate_limited: 'rate_limited', payload_too_large: 'too_large', media_empty_or_corrupt: 'bad_media', account_restricted: 'account_restricted',
  idempotency_conflict: 'busy', idempotency_key_reused: 'idem_reused', duplicate_content: 'duplicate', post_not_found: 'not_found',
  invalid_field_value: 'invalid', missing_required_field: 'invalid', unknown_field: 'invalid', invalid_json_body: 'invalid', platform_not_supported: 'invalid',
};
/** Mã lỗi Zernio + HTTP status → mã của app. */
export function mapError(status, body) {
  const e = body && typeof body === 'object' && body.error && typeof body.error === 'object' ? body.error : {};
  const zc = typeof e.code === 'string' ? e.code : '';
  if (CODE_MAP[zc]) return CODE_MAP[zc];
  if (status === 401) return 'bad_key';
  if (status === 402) return 'payment';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'busy';
  if (status === 413) return 'too_large';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  if (status === 400 || status === 422) return 'invalid';
  return 'zernio';
}

/** Gọi API Zernio. Trả JSON (hoặc {} khi không có body). Lỗi → ném ZernioError. */
export async function zfetch(pathname, { method = 'GET', body, idem, key, timeoutMs = 30000, query } = {}) {
  const base = zernioBase();
  if (!base) throw new ZernioError('bad_url');
  let k = key;
  if (!k) {
    const cur = currentKey();
    if (!cur) throw new ZernioError('no_key');
    if (!cur.key) throw new ZernioError('key_origin');
    k = cur.key;
  }
  const u = new URL(base.url + pathname);
  for (const [a, b] of Object.entries(query || {})) if (b !== undefined && b !== null && b !== '') u.searchParams.set(a, String(b));
  const headers = { Authorization: `Bearer ${k}`, Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idem) headers['Idempotency-Key'] = idem;
  let r;
  try {
    r = await fetch(u, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' }); // không theo chuyển hướng: khoá không đi sang host khác
  } catch { throw new ZernioError('network'); }
  const text = await r.text().catch(() => '');
  let j = {};
  try { j = text ? JSON.parse(text) : {}; } catch { j = {}; }
  if (r.status >= 300) {
    const code = mapError(r.status, j);
    const ra = Number(r.headers.get('retry-after'));
    const e = j?.error && typeof j.error === 'object' ? j.error : {};
    throw new ZernioError(code, {
      status: r.status, detail: e.message || (r.status >= 300 && r.status < 400 ? 'chuyển hướng lạ' : ''), retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null,
      requestId: e.requestId || null, retryable: e.retryable, param: e.param, issues: e.issues, docUrl: e.docUrl,
    });
  }
  return j;
}

/** Kiểm khoá (GET /auth/verify, không tốn lượt đăng). Trả { valid: true|false|null, code, plan, user, checkedAt }. Không ném lỗi. */
export async function verifyKey(key) {
  const at = new Date().toISOString();
  try {
    const j = await zfetch('/auth/verify', { key, timeoutMs: 10000 });
    const readOnly = !!j?.access?.readOnly;
    return { valid: true, code: readOnly ? 'read_only' : 'ok', readOnly, plan: j?.team?.plan || null, user: j?.user?.name || null, checkedAt: at };
  } catch (e) {
    const code = e instanceof ZernioError ? e.code : 'network';
    return { valid: ['bad_key', 'forbidden'].includes(code) ? false : null, code, message: e.message, checkedAt: at };
  }
}

/** Tài khoản đã kết nối, chỉ nền tảng đăng được video (PLATFORMS). Tối đa 300 tài khoản (3 trang). */
export async function listAccounts() {
  const out = [];
  let cursor = null;
  for (let page = 0; page < 3; page++) {
    const j = await zfetch('/accounts', { query: { limit: 100, cursor, excludeHidden: 'true', platform: Object.keys(PLATFORMS).join(',') } });
    for (const a of Array.isArray(j.data) ? j.data : []) {
      if (!a || typeof a.id !== 'string' || !Object.hasOwn(PLATFORMS, a.platform) || a.isEnabled === false) continue;
      const pic = typeof a.profilePicture === 'string' && /^https:\/\//.test(a.profilePicture) ? a.profilePicture : null;
      out.push({
        id: a.id, platform: a.platform, platformName: PLATFORMS[a.platform],
        username: String(a.username || '').slice(0, 80), displayName: a.displayName ? String(a.displayName).slice(0, 80) : null,
        picture: pic, profileUrl: typeof a.profileUrl === 'string' && /^https:\/\//.test(a.profileUrl) ? a.profileUrl : null,
        ok: a.status !== 'disconnected' && a.status !== 'parked' && !a.needsReconnection && a.isActive !== false,
        needsReconnect: !!a.needsReconnection || a.status === 'disconnected',
      });
    }
    cursor = j?.pagination?.nextCursor || null;
    if (!cursor) break;
  }
  const order = Object.keys(PLATFORMS);
  return out.sort((a, b) => order.indexOf(a.platform) - order.indexOf(b.platform) || a.username.localeCompare(b.username));
}

/**
 * Cài đặt đăng của 1 tài khoản TikTok, đọc trực tiếp từ TikTok (GET /accounts/{id}/publishing-limits).
 * Trả { accountId, canPostMore, nickname, privacyLevels[{value,label}], maxVideoDurationSec, interactions{comment,duet,stitch: true = creator cho bật} }.
 * Luật TikTok: không đặt sẵn chế độ hiển thị; ô bình luận/duet/stitch creator đã tắt thì không được bật.
 */
export async function getPublishingLimits(accountId) {
  const j = await zfetch(`/accounts/${encodeURIComponent(accountId)}/publishing-limits`, { query: { mediaType: 'video' }, timeoutMs: 15000 });
  const levels = (Array.isArray(j?.privacyLevels) ? j.privacyLevels : [])
    .filter((l) => l && typeof l.value === 'string' && /^[A-Z_]{3,40}$/.test(l.value))
    .map((l) => ({ value: l.value, label: String(l.label || l.value).slice(0, 60) }));
  const inter = j?.postingLimits?.interactionSettings && typeof j.postingLimits.interactionSettings === 'object' ? j.postingLimits.interactionSettings : {};
  const on = (k) => inter[k] == null ? false : inter[k] && typeof inter[k] === 'object' ? inter[k].enabled !== false : !!inter[k];
  return {
    accountId, platform: j?.platform || 'tiktok', canPostMore: j?.canPostMore !== false,
    nickname: j?.creator?.nickname ? String(j.creator.nickname).slice(0, 80) : null,
    privacyLevels: levels,
    maxVideoDurationSec: Number(j?.postingLimits?.maxVideoDurationSec) || null,
    interactions: { comment: on('allow_comment'), duet: on('allow_duet'), stitch: on('allow_stitch') },
  };
}

/** Địa chỉ tải lên presigned: chỉ https (hoặc http tới máy này khi đang dùng máy chủ giả). */
function uploadUrlOk(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && zernioBase()?.local && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(u.hostname);
  } catch { return false; }
}

/**
 * Tải 1 file lên Zernio: xin URL presigned → PUT byte (không kèm khoá) → xác nhận. Trả { id, url } (url công khai cho mediaItems).
 * MAX 2 GB. Đọc file theo luồng (không nạp cả file vào RAM).
 */
export async function uploadFile(file, { filename, contentType = 'video/mp4', idem = crypto.randomUUID() } = {}) {
  const st = fs.statSync(file);
  if (st.size > 2 * 1024 ** 3) throw new ZernioError('too_large');
  const start = await zfetch('/media/uploads', { method: 'POST', idem, body: { filename: String(filename || 'video.mp4').slice(0, 120), contentType, size: st.size } });
  if (start.status === 'completed' && start.url) return { id: start.id, url: start.url };
  if (!start.uploadUrl || !uploadUrlOk(start.uploadUrl)) throw new ZernioError('upload', { detail: 'địa chỉ tải lên lạ' });
  let put;
  try {
    const body = Readable.toWeb(fs.createReadStream(file));
    put = await fetch(start.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType, 'Content-Length': String(st.size) }, body, duplex: 'half', signal: AbortSignal.timeout(15 * 60 * 1000), redirect: 'manual' });
    await put.body?.cancel().catch(() => {});
  } catch { throw new ZernioError('upload', { detail: 'mất kết nối khi tải lên' }); }
  if (!put.ok) throw new ZernioError('upload', { status: put.status, detail: `máy lưu trữ trả ${put.status}` });
  const done = await zfetch(`/media/uploads/${encodeURIComponent(start.id)}/complete`, { method: 'POST', idem: idem + ':done' });
  return { id: start.id, url: done.url || start.url };
}

/** Ghép chú thích + hashtag ("a, #b c" → "#a #b #c"), cắt ≤ CAPTION_MAX. */
export function composeCaption(caption, hashtags) {
  const tags = (Array.isArray(hashtags) ? hashtags : String(hashtags || '').split(/[\s,;]+/))
    .map((h) => String(h).trim().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean);
  const uniq = [...new Set(tags)].slice(0, 30).map((h) => '#' + h);
  const text = String(caption || '').replace(/\r\n/g, '\n').trim();
  const tail = uniq.length ? (text ? '\n\n' : '') + uniq.join(' ') : '';
  return (text.slice(0, CAPTION_MAX - tail.length) + tail).slice(0, CAPTION_MAX);
}

/**
 * Thân POST /posts. accounts: [{ id, platform }]. when: { now: true } | { at: ISO có múi giờ }.
 * TikTok bắt buộc người dùng xác nhận đã xem video + đồng ý đăng (luật TikTok): tiktokConsent.
 * tiktok: map accountId → { privacyLevel, allowComment, allowDuet, allowStitch } do NGƯỜI DÙNG chọn (không có giá trị mặc định),
 *   hoặc { draft: true } = gửi vào hộp nháp TikTok (chế độ Tự động đăng: không chọn hộ quyền riêng tư).
 */
export function buildPostBody({ mediaUrl, accounts, caption, title, when, tiktokConsent = false, aiLabel = false, tiktok = {} }) {
  const platforms = accounts.map((a) => {
    const d = { platform: a.platform, accountId: a.id };
    if (a.platform === 'tiktok') {
      const o = tiktok[a.id] || {};
      // Hộp nháp (Creator Inbox): TikTok bỏ qua các cài đặt khác, người dùng tự chọn + bấm đăng trong app
      if (o.draft === true) { d.platformOptions = { draft: true, ...(aiLabel ? { videoMadeWithAi: true } : {}) }; return d; }
      d.platformOptions = {
        privacyLevel: o.privacyLevel, allowComment: !!o.allowComment, allowDuet: !!o.allowDuet, allowStitch: !!o.allowStitch,
        contentPreviewConfirmed: !!tiktokConsent, expressConsentGiven: !!tiktokConsent, ...(aiLabel ? { videoMadeWithAi: true } : {}),
      };
    } else if (a.platform === 'youtube') {
      d.platformOptions = { title: String(title || caption || 'Video').split('\n')[0].slice(0, TITLE_MAX), visibility: 'public', ...(aiLabel ? { containsSyntheticMedia: true } : {}) };
    } else if (a.platform === 'instagram' && aiLabel) {
      d.platformOptions = { isAiGenerated: true };
    }
    return d;
  });
  const body = { content: caption, mediaItems: [{ type: 'video', url: mediaUrl }], platforms };
  if (title) body.title = String(title).slice(0, TITLE_MAX);
  if (when?.at) body.scheduledFor = when.at; else body.publishNow = true;
  return body;
}

export async function createPost(body, { idem }) {
  if (!idem) throw new Error('createPost cần Idempotency-Key cố định cho mỗi lần đăng');
  return zfetch('/posts', { method: 'POST', body, idem, timeoutMs: 120000 });
}
export async function getPost(postId) {
  return zfetch(`/posts/${encodeURIComponent(postId)}`);
}
/** Đăng lại các nền tảng lỗi. idem: khoá cố định cho LẦN thử này (publish.mjs: lumreels-retry-<postId>-<n>), bấm 2 lần không gửi 2 lệnh. */
export async function retryPost(postId, { idem } = {}) {
  if (!idem) throw new Error('retryPost cần Idempotency-Key cố định cho mỗi lần thử');
  return zfetch(`/posts/${encodeURIComponent(postId)}/retries`, { method: 'POST', idem });
}

// ---- trạng thái bài: gọn lại cho giao diện / agent ----
/** Cách sửa theo errorCategory của Zernio (docs/guides/post-lifecycle). Giao diện dịch theo mã. */
export const FIX_MSG = {
  auth_expired: 'Kết nối tài khoản đã hết hạn. Vào zernio.com kết nối lại rồi bấm Đăng lại.',
  user_content: 'Video hoặc chữ chưa hợp yêu cầu của nền tảng (độ dài, định dạng, số ký tự). Sửa rồi đăng lại.',
  user_abuse: 'Nền tảng cho là đăng quá dày. Đợi vài giờ rồi đăng lại.',
  platform_rate_limit: 'Nền tảng đang giới hạn lượt đăng. Thử lại sau.',
  quota_exhausted: 'Hết lượt đăng trong ngày của nền tảng. Mai đăng lại.',
  account_issue: 'Tài khoản chưa đúng loại (ví dụ Instagram cần tài khoản chuyên nghiệp). Sửa trên nền tảng.',
  platform_rejected: 'Nền tảng từ chối nội dung theo chính sách. Đổi nội dung rồi đăng lại.',
  platform_error: 'Nền tảng lỗi tạm thời. Bấm Đăng lại sau ít phút.',
  system_error: 'Zernio lỗi tạm thời. Bấm Đăng lại; vẫn lỗi thì báo Zernio.',
  unknown: 'Lỗi chưa rõ. Xem chi tiết rồi thử lại.',
};
const LEG_STATE = { pending: 'pending', scheduled: 'pending', processing: 'publishing', uploading: 'publishing', published: 'published', failed: 'failed', cancelled: 'cancelled' };
/**
 * Bài Zernio → { postId, status, scheduledFor, legs[{ platform, platformName, accountId, account, state, url, error, category, fix }] }.
 * state: pending (chờ giờ hẹn hoặc Zernio đang giữ vì đủ lượt) | publishing | published | failed | cancelled.
 * Zernio để nhánh "pending" cả khi bài đăng ngay mà chưa tới lượt xử lý: không có giờ hẹn trong tương lai → coi là đang đăng.
 * accounts: map id → tài khoản (tên hiển thị).
 */
export function summarizePost(post, accounts = {}, nowMs = Date.now()) {
  const p = post && typeof post === 'object' ? (post.post && typeof post.post === 'object' ? post.post : post) : {};
  const legs = (Array.isArray(p.platforms) ? p.platforms : []).map((l) => {
    const err = l.error && typeof l.error === 'object' ? l.error : null;
    // v2: error { message, category, source }; v1 (dự phòng): errorMessage / errorCategory
    const message = err?.message || l.errorMessage || null;
    const category = err?.category || l.errorCategory || (message ? 'unknown' : null);
    let state = LEG_STATE[l.status] || 'pending';
    const held = l.deferral?.reason || l.hold?.reason || null;
    const due = Date.parse(l.deferral?.estimatedPublishAt || l.scheduledFor || p.scheduledFor || '');
    if (state === 'pending' && !held && !(Number.isFinite(due) && due > nowMs + 30000)) state = 'publishing';
    const acc = accounts[l.accountId] || null;
    return {
      platform: l.platform, platformName: PLATFORMS[l.platform] || l.platform, accountId: l.accountId || null,
      account: acc ? acc.username || acc.displayName : null,
      state, url: typeof l.platformPostUrl === 'string' && /^https:\/\//.test(l.platformPostUrl) ? l.platformPostUrl : null,
      error: state === 'failed' ? hideKeys(message || 'không rõ').slice(0, 300) : null,
      category: state === 'failed' ? category || 'unknown' : null,
      fix: state === 'failed' ? FIX_MSG[category] || FIX_MSG.unknown : null,
      held,
      scheduledFor: l.deferral?.estimatedPublishAt || l.scheduledFor || null,
    };
  });
  return { postId: p.id || p._id || null, status: p.status || null, scheduledFor: p.scheduledFor || null, legs, warnings: Array.isArray(p.warnings) ? p.warnings.slice(0, 10).map((w) => String(w).slice(0, 200)) : [] };
}
/** Bài đã xong hẳn (không cần hỏi lại trạng thái). */
export const postSettled = (s) => !!s && s.legs.length > 0 && s.legs.every((l) => ['published', 'failed', 'cancelled'].includes(l.state));
