// Máy chủ Zernio GIẢ (chỉ 127.0.0.1) cho kiểm thử và chế độ demo của giao diện (LUMREELS_ZERNIO_MOCK=1).
// Bắt chước đúng các lệnh publish/zernio.mjs gọi, theo docs.zernio.com/v2. Không lưu gì ra đĩa.
//   Khoá: bắt đầu "sk_" hoặc "zrk_"; chứa "dead" → 401 invalid_credentials; chứa "slow" → POST /posts trả 429 (Retry-After 120);
//     chứa "readonly" → /auth/verify báo access.readOnly.
//   Nội dung chứa "FAILME" → nhánh Instagram thất bại (user_content) cho tới khi gọi /retries.
//   publishNow → 202, các nhánh "pending" (như Zernio thật lúc bài chưa tới lượt); GET lần 1 → "processing", lần 2 → "published" + URL.
//   Idempotency-Key trùng → trả lại đúng kết quả cũ (không tạo bài/upload mới). Cùng tài khoản + cùng chữ + cùng file trong 24 giờ
//     với khoá khác → 409 duplicate_content.
//   TikTok platformOptions.draft = true → hộp nháp (Creator Inbox): không cần privacyLevel/xác nhận; khi xong nhánh "published" không có URL.
//   GET /accounts/{id}/publishing-limits: 2 tài khoản TikTok, acc_tt_2 đã tắt bình luận + stitch và không cho "công khai".
import http from 'node:http';
import crypto from 'node:crypto';

const LEVEL_LABEL = { PUBLIC_TO_EVERYONE: 'Public To Everyone', MUTUAL_FOLLOW_FRIENDS: 'Mutual Follow Friends', FOLLOWER_OF_CREATOR: 'Follower Of Creator', SELF_ONLY: 'Self Only' };
const TT_LIMITS = {
  acc_tt_1: { levels: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'], comment: true, duet: true, stitch: true },
  acc_tt_2: { levels: ['FOLLOWER_OF_CREATOR', 'SELF_ONLY'], comment: false, duet: true, stitch: false },
};
const ACCOUNTS = [
  { id: 'acc_tt_1', platform: 'tiktok', username: 'lumreels.demo', displayName: 'LumReels Demo' },
  { id: 'acc_tt_2', platform: 'tiktok', username: 'lumreels.shop', displayName: 'LumReels Shop' },
  { id: 'acc_ig_1', platform: 'instagram', username: 'lumreels.demo', displayName: 'LumReels Demo' },
  { id: 'acc_yt_1', platform: 'youtube', username: 'LumReelsDemo', displayName: 'LumReels Demo' },
  { id: 'acc_fb_1', platform: 'facebook', username: 'lumreels.page', displayName: 'LumReels Page', needsReconnection: true },
];

export async function startMockZernio({ port = 0 } = {}) {
  const state = { requests: [], uploads: new Map(), posts: new Map(), putAuth: [], idem: new Map(), putLength: [] };
  const srv = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const u = new URL(req.url, 'http://x');
    const base = `http://127.0.0.1:${srv.address().port}`;
    state.requests.push({ method: req.method, path: u.pathname, idem: req.headers['idempotency-key'] || null, auth: req.headers.authorization || null });
    const send = (code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
    const err = (code, zc, message, headers) => send(code, { error: { code: zc, type: 'invalid_request_error', message, param: null, issues: [], requestId: 'req_mock', retryable: code >= 500 || code === 429, docUrl: 'https://docs.zernio.com/v2/errors' } }, headers);

    // ---- presigned PUT: không có khoá ----
    let m = /^\/upload\/(\w+)$/.exec(u.pathname);
    if (m && req.method === 'PUT') {
      state.putAuth.push(req.headers.authorization || null);
      state.putLength.push(req.headers['content-length'] || null);
      const up = state.uploads.get(m[1]);
      if (!up) return err(404, 'not_found', 'no upload');
      if (req.headers['content-type'] !== up.contentType) return err(400, 'invalid_field_value', 'content-type mismatch');
      up.bytes = raw.length; up.put = true;
      res.writeHead(200); return res.end();
    }
    if (!u.pathname.startsWith('/v2/')) return err(404, 'not_found', 'not found');
    const p = u.pathname.slice(3);
    const auth = /^Bearer ((?:sk|zrk)_\S+)$/.exec(req.headers.authorization || '');
    if (!auth || auth[1].includes('dead')) return err(401, 'invalid_credentials', 'Invalid API key');
    const key = auth[1];
    let body = {};
    try { body = raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch { return err(400, 'invalid_json_body', 'bad json'); }

    if (p === '/auth/verify' && req.method === 'GET') {
      return send(200, { apiKeyId: 'key_mock', key: {}, oauthToken: null, user: { id: 'u1', name: 'Demo', email: null }, team: { ownerId: 'u1', plan: 'free' }, workspace: null, access: { disabledResourceGroups: [], readOnlyResourceGroups: [], readOnly: key.includes('readonly'), restricted: key.startsWith('zrk_') }, limits: { requestsPerMinute: 60, remaining: 59, resetAt: null } });
    }
    if (p === '/accounts' && req.method === 'GET') {
      const want = (u.searchParams.get('platform') || '').split(',').filter(Boolean);
      const data = ACCOUNTS.filter((a) => !want.length || want.includes(a.platform)).map((a) => ({
        id: a.id, platform: a.platform, profileId: 'prof_1', platformUserId: a.id, username: a.username, displayName: a.displayName, profilePicture: null, profileUrl: null,
        status: 'connected', parkedAt: null, platformStatus: 'active', parentAccountId: null, isActive: true, needsReconnection: !!a.needsReconnection, tokenExpiresAt: null,
        isEnabled: true, managedByZernio: false, requestedScopeAreas: null, oauthAppId: null, rateLimitedUntil: null, messagingRestriction: null, xCapabilities: null, xCapabilitiesAutoDisabled: null,
        createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
      }));
      return send(200, { data, pagination: { nextCursor: null, hasMore: false } });
    }
    m = /^\/accounts\/(\w+)\/publishing-limits$/.exec(p);
    if (m && req.method === 'GET') {
      const acc = ACCOUNTS.find((a) => a.id === m[1]);
      if (!acc) return err(404, 'not_found', 'Account not found');
      if (acc.platform !== 'tiktok') return err(400, 'platform_not_supported', 'Only Instagram or TikTok');
      const L = TT_LIMITS[acc.id];
      const t = (on, label) => ({ enabled: on, required: true, default: false, label });
      return send(200, {
        platform: 'tiktok', canPostMore: true, creator: { nickname: acc.username, avatarUrl: null, isVerified: false },
        privacyLevels: L.levels.map((v) => ({ value: v, label: LEVEL_LABEL[v] })),
        postingLimits: { maxVideoDurationSec: 600, interactionSettings: { allow_comment: t(L.comment, 'Allow Comment'), allow_duet: t(L.duet, 'Allow Duet'), allow_stitch: t(L.stitch, 'Allow Stitch') } },
        commercialContentTypes: [{ value: 'none', label: 'No Commercial Content' }],
      });
    }
    // Idempotency-Key đã dùng (24 giờ) → trả lại đúng kết quả lần đầu
    const ik = req.headers['idempotency-key'];
    const bodyHash = crypto.createHash('sha256').update(raw).digest('hex');
    if (req.method === 'POST' && ik && state.idem.has(`${p}|${ik}`)) {
      const prev = state.idem.get(`${p}|${ik}`);
      // cùng khoá mà thân khác → 422 idempotency_key_reused (như Zernio thật)
      if (prev.bh && prev.bh !== bodyHash) return err(422, 'idempotency_key_reused', 'Idempotency-Key was already used with a different request body');
      return send(prev.code === 201 || prev.code === 202 ? 200 : prev.code, typeof prev.body === 'function' ? prev.body() : prev.body);
    }
    const remember = (code, b, headers) => { if (ik) state.idem.set(`${p}|${ik}`, { code, body: b, bh: bodyHash }); return send(code, typeof b === 'function' ? b() : b, headers); };

    if (p === '/media/uploads' && req.method === 'POST') {
      if (!ik) return err(400, 'missing_required_field', 'Idempotency-Key header is required');
      if (!body.filename || !body.contentType) return err(400, 'missing_required_field', 'filename and contentType are required');
      const id = crypto.randomBytes(6).toString('hex');
      state.uploads.set(id, { contentType: body.contentType, size: body.size, put: false, bytes: 0 });
      return remember(201, { id, uploadUrl: `${base}/upload/${id}`, url: `${base}/media/${id}.mp4`, expiresIn: 3600 });
    }
    m = /^\/media\/uploads\/(\w+)\/complete$/.exec(p);
    if (m && req.method === 'POST') {
      const up = state.uploads.get(m[1]);
      if (!up || !up.put) return err(404, 'not_found', 'file not uploaded yet');
      return send(200, { id: m[1], url: `${base}/media/${m[1]}.mp4`, status: 'completed' });
    }
    if (p === '/posts' && req.method === 'POST') {
      if (!req.headers['idempotency-key']) return err(400, 'missing_required_field', 'Idempotency-Key header is required');
      if (key.includes('slow')) return err(429, 'rate_limited', 'Posting velocity limit reached', { 'retry-after': '120' });
      if (!Array.isArray(body.platforms) || !body.platforms.length) return err(400, 'missing_required_field', 'platforms is required');
      const media = body.mediaItems?.[0]?.url || '';
      if (!/\/media\/\w+\.mp4$/.test(media)) return err(400, 'invalid_field_value', 'mediaItems[0].url is not a known media url');
      for (const d of body.platforms) {
        const acc = ACCOUNTS.find((a) => a.id === d.accountId && a.platform === d.platform);
        if (!acc) return err(404, 'not_found', `account ${d.accountId} not found`);
        if (d.platform === 'tiktok') {
          const o = d.platformOptions || {};
          if (o.draft === true) continue; // hộp nháp: TikTok bỏ qua các cài đặt khác
          if (!(o.contentPreviewConfirmed && o.expressConsentGiven)) return err(400, 'invalid_field_value', 'TikTok requires contentPreviewConfirmed and expressConsentGiven');
          const L = TT_LIMITS[d.accountId];
          if (!L.levels.includes(o.privacyLevel)) return err(400, 'invalid_field_value', `privacyLevel must be one of ${L.levels.join(', ')}`);
          if ((o.allowComment && !L.comment) || (o.allowDuet && !L.duet) || (o.allowStitch && !L.stitch)) return err(400, 'invalid_field_value', 'interaction disabled by the creator');
          for (const k of ['allowComment', 'allowDuet', 'allowStitch']) if (typeof o[k] !== 'boolean') return err(400, 'missing_required_field', `${k} is required`);
        }
      }
      for (const d of body.platforms) {
        const dup = [...state.posts.values()].find((q) => q.content === (body.content || null) && q.mediaItems?.[0]?.url === media && q.platforms.some((l) => l.accountId === d.accountId) && Date.now() - Date.parse(q.createdAt) < 86400_000);
        if (dup) return send(409, { error: { code: 'duplicate_content', type: 'invalid_request_error', message: 'The same content is already scheduled, publishing or posted on this account within 24 hours.', param: null, issues: [], requestId: 'req_mock', retryable: false, docUrl: 'https://docs.zernio.com/v2/errors#duplicate_content', existingPostId: dup.id } });
      }
      const now = body.publishNow === true || !body.scheduledFor;
      const id = crypto.randomBytes(12).toString('hex');
      const post = {
        id, status: now ? 'publishing' : 'scheduled', title: body.title || null, content: body.content || null, contentNotRetained: false, profileId: 'prof_1', createdBy: 'u1',
        queueId: null, fromQueue: false, externalId: null, scheduledFor: body.scheduledFor || new Date().toISOString(), timezone: 'UTC', visibility: 'public', tags: [], hashtags: [], mentions: [],
        mediaItems: body.mediaItems, recycling: null, recycledFromPostId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        platforms: body.platforms.map((d) => ({ id: 'leg_' + d.accountId, accountId: d.accountId, profileId: 'prof_1', platform: d.platform, status: 'pending', scheduledFor: body.scheduledFor || null, publishedAt: null, platformPostId: null, platformPostUrl: null, customContent: null, customMedia: [], error: null, publishAttempts: 0, publishRetries: 0, removedFromPlatformAt: null, platformError: null, deferral: null })),
        _fail: String(body.content || '').includes('FAILME'), _body: body,
      };
      state.posts.set(id, post);
      state.idem.set(`${p}|${ik}`, { code: now ? 202 : 201, body: () => ({ post: strip(post) }) });
      return send(now ? 202 : 201, strip(post), { location: now ? `/v2/jobs/job_post_${id}` : `/v2/posts/${id}` });
    }
    m = /^\/posts\/(\w+)$/.exec(p);
    if (m && req.method === 'GET') {
      const post = state.posts.get(m[1]);
      if (!post) return err(404, 'post_not_found', 'Post not found');
      if (post.status === 'publishing') advance(post);
      return send(200, strip(post));
    }
    m = /^\/posts\/(\w+)\/retries$/.exec(p);
    if (m && req.method === 'POST') {
      const post = state.posts.get(m[1]);
      if (!post) return err(404, 'post_not_found', 'Post not found');
      post._fail = false; post.status = 'publishing'; post._retries = (post._retries || 0) + 1;
      for (const l of post.platforms) if (l.status === 'failed') { l.status = 'pending'; l.error = null; }
      return remember(202, strip(post), { location: `/v2/jobs/job_post_${post.id}` });
    }
    return err(404, 'not_found', 'not found');
  });
  function advance(post) {
    for (const l of post.platforms) {
      if (l.status === 'pending') { l.status = 'processing'; continue; } // lần hỏi đầu: mới bắt đầu xử lý
      if (l.status !== 'processing') continue;
      if (post._fail && l.platform === 'instagram') { l.status = 'failed'; l.error = { message: 'Media processing failed: video too short for Reels', category: 'user_content', source: 'user' }; continue; }
      l.status = 'published'; l.publishedAt = new Date().toISOString(); l.platformPostId = 'pp_' + l.accountId;
      if (l.platform === 'tiktok' && post._body?.platforms?.find((d) => d.accountId === l.accountId)?.platformOptions?.draft === true) continue; // nằm trong hộp nháp, chưa có link
      l.platformPostUrl = l.platform === 'tiktok' ? `https://www.tiktok.com/@lumreels.demo/video/${post.id.slice(0, 10)}` : l.platform === 'youtube' ? `https://youtube.com/shorts/${post.id.slice(0, 11)}` : `https://www.instagram.com/reel/${post.id.slice(0, 11)}/`;
    }
    const st = post.platforms.map((l) => l.status);
    post.status = st.every((s) => s === 'published') ? 'published' : st.every((s) => s === 'failed') ? 'failed' : st.some((s) => s === 'processing' || s === 'pending') ? 'publishing' : 'partial';
  }
  const strip = (post) => { const { _fail, _body, ...rest } = post; return rest; };
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/v2`;
  return { url, state, close: () => new Promise((r) => srv.close(r)) };
}
