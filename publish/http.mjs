// REST cho tab "Đăng" (đăng video qua Zernio). Chỉ nhận từ chính app (Origin / Sec-Fetch-Site) hoặc curl/agent cục bộ.
//   GET    /api/publish/state            { key{present,usable,source,hint}, check, refUrl, keysUrl, dashUrl, mock, limits }
//   POST   /api/publish/key   { key }    kiểm khoá (GET /auth/verify) rồi MỚI lưu vào ~/.lumreels/credentials.json; khoá hỏng thì giữ khoá cũ
//   POST   /api/publish/key/test         kiểm khoá đang dùng
//   DELETE /api/publish/key              xoá khoá đã lưu trong app
//   GET    /api/publish/accounts         tài khoản mạng xã hội đã kết nối trên Zernio
//   GET    /api/publish/accounts/:id/limits  TikTok: chế độ hiển thị được chọn + bình luận/duet/stitch creator cho bật
//   GET    /api/publish/videos           video đã dựng xong (job + edit)
//   POST   /api/publish   { video: "job/<id>"|"edit/<id>", accountIds[], caption, hashtags, title?, scheduledFor?, tiktokConsent,
//                           tiktok: { <accountId>: { privacyLevel, allowComment, allowDuet, allowStitch } }, aiLabel }
//   GET    /api/publish/posts            lịch sử đăng trên máy này
//   GET    /api/publish/posts/:id        hỏi lại trạng thái từng nền tảng
//   POST   /api/publish/posts/:id/retry  đăng lại các nền tảng lỗi
//   POST   /api/publish/caption  { video, accountIds? }   AI (nhà cung cấp đang cấu hình) viết chú thích + 3–6 hashtag, vừa giới hạn
//                                     ký tự nhỏ nhất của các tài khoản chọn (X 280, Bluesky 300…) → { caption, tags[], max, engine }
//   GET    /api/publish/auto                 cài đặt Tự động đăng { enabled, accountIds, when, time, aiLabel }
//   POST   /api/publish/auto  { …cài đặt }   lưu cài đặt (mặc định tắt)
//   POST   /api/publish/auto/run { video }   chạy lại Tự động đăng cho 1 video ĐANG có dòng lỗi (nút Đăng lại); không có lỗi → 409
//   POST   /api/publish/resend { base }      đăng lại bản ghi kẹt "Không rõ" với đúng khoá chống trùng cũ
// Lỗi: { error: câu tiếng Việt, code } (giao diện dịch theo code). Không bao giờ trả khoá: chỉ 4 ký tự cuối.
import { saveZernioKey, removeZernioKey, zernioKeyShapeOk } from '../generator/user-key.mjs';
import { ZernioError, verifyKey, listAccounts, keyInfo, zernioBase, getPublishingLimits, ZERNIO_REF_URL, ZERNIO_KEYS_URL, ZERNIO_DASH_URL, LIMITS, CAPTION_MAX, TEXT_MAX } from './zernio.mjs';
import { listVideos, publishVideo, listPosts, refreshPost, retry, resendPost } from './publish.mjs';
import { writeCaption } from './caption-ai.mjs';
import { readAuto, saveAuto, autoPost } from './auto.mjs';

let lastCheck = null; // { hint, result }
let lastKeyOp = 0;
let captionBusy = false;
/** Lỗi AI (caption-ai.mjs) → HTTP status. */
const AI_STATUS = { no_ai: 409, ai_auth: 502, ai_error: 502, ai_format: 502 };
const CRED_ERR = new Set(['cred_corrupt', 'cred_unreadable', 'restrict']);

function sameApp(req, originOk) {
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site && !['same-origin', 'none'].includes(site)) return false;
  if (req.headers.origin !== undefined && !originOk(req)) return false;
  return true;
}
const errBody = (e) => (e instanceof ZernioError ? e.toJSON() : { error: String(e?.message || e), code: e?.code || 'error' });
const errStatus = (e) => {
  if (!(e instanceof ZernioError)) return CRED_ERR.has(e?.code) ? 409 : e?.code === 'shape' ? 400 : 500;
  if (['no_key', 'key_origin', 'bad_key'].includes(e.code)) return 401;
  if (['rate_limited', 'local_hour_cap', 'publish_busy'].includes(e.code)) return 429;
  if (['duplicate', 'busy'].includes(e.code)) return 409;
  if (['network', 'server', 'upload'].includes(e.code)) return 502;
  if (e.code === 'not_found' || e.code === 'no_video') return 404;
  if (e.code === 'payment') return 402;
  if (e.code === 'forbidden') return 403;
  return 400;
};

function state() {
  const key = keyInfo();
  const base = zernioBase();
  return {
    key, check: lastCheck && lastCheck.hint === key.hint ? lastCheck.result : null,
    refUrl: ZERNIO_REF_URL, keysUrl: ZERNIO_KEYS_URL, dashUrl: ZERNIO_DASH_URL,
    mock: !!base?.local, apiHost: base ? new URL(base.origin).host : null, limits: LIMITS, captionMax: CAPTION_MAX, textMax: TEXT_MAX, auto: readAuto(),
  };
}
/** { <accountId>: { privacyLevel, allowComment, allowDuet, allowStitch } } từ trình duyệt: chỉ giữ đúng dạng. */
function tiktokInput(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return undefined;
  const out = {};
  for (const [id, o] of Object.entries(t).slice(0, 20)) {
    if (!/^[\w-]{1,80}$/.test(id) || !o || typeof o !== 'object') continue;
    out[id] = {
      privacyLevel: typeof o.privacyLevel === 'string' ? o.privacyLevel.slice(0, 40) : '',
      allowComment: o.allowComment === true, allowDuet: o.allowDuet === true, allowStitch: o.allowStitch === true,
    };
  }
  return out;
}

/** Router. Trả true nếu đã xử lý. */
export async function handlePublishRoute(req, res, p, { send, readBody, originOk }) {
  if (p !== '/api/publish' && !p.startsWith('/api/publish/')) return false;
  if (originOk && !sameApp(req, originOk)) { send(res, 403, { error: 'origin không hợp lệ' }); return true; }
  try {
    if (p === '/api/publish/state' && req.method === 'GET') { send(res, 200, state()); return true; }
    if (p === '/api/publish/key' || p === '/api/publish/key/test') {
      if (!['POST', 'DELETE'].includes(req.method) || (p.endsWith('/test') && req.method !== 'POST')) { send(res, 405, { error: 'method' }); return true; }
      if (Date.now() - lastKeyOp < 1000) { send(res, 429, { error: 'Bấm chậm lại chút (cách nhau 1 giây)', code: 'slow_down' }); return true; }
      lastKeyOp = Date.now();
      if (req.method === 'DELETE') {
        const removed = removeZernioKey();
        lastCheck = null;
        console.log(`[publish] xoá khoá Zernio trong app (${removed ? 'đã xoá' : 'không có'})`);
        send(res, 200, { removed, ...state() });
        return true;
      }
      if (p === '/api/publish/key') {
        const body = await readBody(req, 4096);
        const k = typeof body.key === 'string' ? body.key.trim() : '';
        if (!zernioKeyShapeOk(k)) { send(res, 400, { error: 'Khoá Zernio không đúng dạng: dán nguyên khoá bắt đầu bằng sk_ hoặc zrk_, không có dấu cách.', code: 'shape' }); return true; }
        const base = zernioBase();
        if (!base) { send(res, 400, errBody(new ZernioError('bad_url'))); return true; }
        // Kiểm TRƯỚC, lưu SAU: khoá dán nhầm/hỏng/chỉ đọc không được đè lên khoá đang chạy tốt
        const result = await verifyKey(k);
        if (result.valid !== true || result.readOnly) {
          console.log(`[publish] khoá Zernio mới …${k.slice(-4)} không dùng được (${result.code}): giữ khoá cũ`);
          const code = result.readOnly ? 'read_only' : result.valid === false ? 'bad_key' : result.code;
          send(res, result.valid === null ? 502 : 400, { saved: false, tried: { ...result, code }, error: result.readOnly ? 'Khoá này chỉ đọc, không đăng được.' : result.message || 'Khoá không dùng được', code, ...state() });
          return true;
        }
        const saved = saveZernioKey(k, base.origin);
        lastCheck = { hint: saved.hint, result };
        console.log(`[publish] lưu khoá Zernio ${saved.hint} (siết quyền file: ${saved.restricted ? 'có' : 'không'}), kiểm: ${result.code}`);
        send(res, 200, { saved: true, restricted: saved.restricted, ...state() });
        return true;
      }
      const info = keyInfo();
      const result = info.usable ? await verifyKey() : { valid: false, code: info.present ? 'key_origin' : 'no_key', checkedAt: new Date().toISOString() };
      lastCheck = { hint: info.hint, result };
      console.log(`[publish] kiểm khoá Zernio ${info.hint || '(không có)'}: ${result.code}`);
      send(res, 200, state());
      return true;
    }
    if (p === '/api/publish/accounts' && req.method === 'GET') { send(res, 200, { accounts: await listAccounts() }); return true; }
    if (p === '/api/publish/videos' && req.method === 'GET') { send(res, 200, { videos: await listVideos() }); return true; }
    let m = /^\/api\/publish\/accounts\/([\w-]{1,80})\/limits$/.exec(p);
    if (m && req.method === 'GET') { send(res, 200, await getPublishingLimits(m[1])); return true; }
    if (p === '/api/publish/posts' && req.method === 'GET') { send(res, 200, { posts: listPosts(30) }); return true; }
    if (p === '/api/publish' && req.method === 'POST') {
      const b = await readBody(req, 32 * 1024);
      const rec = await publishVideo({
        video: typeof b.video === 'string' ? b.video : '', accountIds: Array.isArray(b.accountIds) ? b.accountIds : [],
        caption: typeof b.caption === 'string' ? b.caption : undefined, hashtags: typeof b.hashtags === 'string' || Array.isArray(b.hashtags) ? b.hashtags : undefined,
        title: typeof b.title === 'string' ? b.title : undefined, scheduledFor: typeof b.scheduledFor === 'string' ? b.scheduledFor : undefined,
        tiktokConsent: b.tiktokConsent === true, tiktok: tiktokInput(b.tiktok), aiLabel: b.aiLabel === true, source: 'web',
      }, { log: (l) => console.log(l) });
      console.log(`[publish] bài ${rec.postId}${rec.again ? ' (đã gửi trước đó, không đăng lại)' : ''}: ${rec.legs.map((l) => `${l.platform}=${l.state}`).join(', ')}`);
      send(res, rec.again ? 200 : 201, rec);
      return true;
    }
    if (p === '/api/publish/caption' && req.method === 'POST') {
      const b = await readBody(req, 4096);
      if (captionBusy) { send(res, 429, { error: 'AI đang viết chú thích khác. Chờ xong rồi bấm lại.', code: 'caption_busy' }); return true; }
      captionBusy = true;
      try {
        const ids = Array.isArray(b.accountIds) ? b.accountIds.map(String).slice(0, 20) : [];
        let platforms = [];
        if (ids.length) { try { const by = Object.fromEntries((await listAccounts()).map((a) => [a.id, a.platform])); platforms = ids.map((id) => by[id]).filter(Boolean); } catch { /* không lấy được: dùng giới hạn chung */ } }
        const r = await writeCaption(typeof b.video === 'string' ? b.video : '', { platforms });
        console.log(`[publish] AI viết chú thích cho ${r.ref} (${r.engine || '?'}, ${r.lang}, ${r.tags.length} hashtag)`);
        send(res, 200, r);
      } catch (e) {
        if (e instanceof ZernioError) throw e;
        console.log(`[publish] AI viết chú thích lỗi (${e?.code || 'error'}): ${String(e?.message || e).slice(0, 200)}`);
        send(res, AI_STATUS[e?.code] || 500, { error: String(e?.message || e).slice(0, 300), code: e?.code || 'ai_error' });
      } finally { captionBusy = false; }
      return true;
    }
    if (p === '/api/publish/auto' && req.method === 'GET') { send(res, 200, readAuto()); return true; }
    if (p === '/api/publish/auto' && req.method === 'POST') {
      const b = await readBody(req, 4096);
      const next = saveAuto(b && typeof b === 'object' ? b : {});
      console.log(`[publish] Tự động đăng: ${next.enabled ? 'BẬT' : 'tắt'}, ${next.accountIds.length} tài khoản, ${next.when === 'at' ? 'giờ ' + next.time : 'đăng ngay'}`);
      send(res, 200, next);
      return true;
    }
    if (p === '/api/publish/auto/run' && req.method === 'POST') {
      const b = await readBody(req, 4096);
      const r = await autoPost(typeof b.video === 'string' ? b.video : '', { force: true, log: (l) => console.log(l) });
      if (r.skipped === 'not_failed' || r.skipped === 'done') { send(res, 409, { error: 'Video này không có lỗi Tự động đăng để đăng lại.', code: 'not_failed' }); return true; }
      if (r.skipped) { send(res, 400, { error: 'Không thấy video này.', code: 'no_video' }); return true; }
      send(res, r.error ? 200 : 201, r.record || r.error);
      return true;
    }
    if (p === '/api/publish/resend' && req.method === 'POST') {
      const b = await readBody(req, 4096);
      const rec = await resendPost(typeof b.base === 'string' ? b.base : '', { log: (l) => console.log(l) });
      console.log(`[publish] đăng lại bản ghi kẹt (khoá cũ): bài ${rec.postId}${rec.again ? ' (Zernio đã có từ trước)' : ''}`);
      send(res, rec.again ? 200 : 201, rec);
      return true;
    }
    m = /^\/api\/publish\/posts\/([\w-]{1,80})$/.exec(p);
    if (m && req.method === 'GET') { send(res, 200, await refreshPost(m[1])); return true; }
    m = /^\/api\/publish\/posts\/([\w-]{1,80})\/retry$/.exec(p);
    if (m && req.method === 'POST') { const r = await retry(m[1]); console.log(`[publish] đăng lại ${m[1]}`); send(res, 200, r); return true; }
    send(res, 404, { error: 'không có API này' });
  } catch (e) {
    if (!(e instanceof ZernioError) && !CRED_ERR.has(e?.code) && e?.code !== 'shape') console.error('[publish]', e?.message);
    send(res, errStatus(e), errBody(e));
  }
  return true;
}
