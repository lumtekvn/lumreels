#!/usr/bin/env node
// Kiểm phần đăng video qua Zernio (publish/), KHÔNG gọi Zernio thật: máy chủ giả publish/mock-zernio.mjs trên 127.0.0.1.
//   - client: địa chỉ API, khoá (lưu/ẩn/gắn origin), kiểm khoá, tài khoản, tải lên presigned (PUT không kèm khoá), tạo bài, trạng thái
//   - publishVideo: TikTok cần xác nhận, tài khoản cần kết nối lại, giới hạn 25 bài/giờ, hẹn giờ, nhánh lỗi + đăng lại, 429
//   - REST /api/publish/* (router thật, server http tối giản): chặn origin lạ, không response nào chứa khoá
//   node publish/test/zernio-check.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const GOOD = 'sk_' + 'a1'.repeat(32);
const DEAD = 'sk_dead' + '0'.repeat(60);
const SLOW = 'sk_slow' + '1'.repeat(60);
const leaks = (s) => [GOOD, DEAD, SLOW].some((k) => String(s).includes(k));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumreels-zernio-'));
process.env.LUMREELS_HOME = path.join(tmp, 'home');
delete process.env.ZERNIO_API_KEY;
const { startMockZernio } = await import('../mock-zernio.mjs');
const mock = await startMockZernio();
process.env.ZERNIO_BASE_URL = mock.url;

const Z = await import('../zernio.mjs');
const P = await import('../publish.mjs');
const K = await import('../../generator/user-key.mjs');
const { handlePublishRoute } = await import('../http.mjs');

// ---- 1. địa chỉ API ----
const withBase = (v, fn) => { const old = process.env.ZERNIO_BASE_URL; process.env.ZERNIO_BASE_URL = v; try { return fn(); } finally { process.env.ZERNIO_BASE_URL = old; } };
ok(withBase('', () => Z.zernioBase().url) === 'https://api.zernio.com/v2', 'mặc định https://api.zernio.com/v2');
ok(withBase('http://evil.example/v2', () => Z.zernioBase()) === null, 'chặn http:// tới máy khác');
ok(withBase('https://u:p@api.zernio.com/v2', () => Z.zernioBase()) === null, 'chặn user:pass trong địa chỉ');
ok(Z.zernioBase().local === true, 'máy chủ giả 127.0.0.1 được nhận');

// ---- 2. hàm thuần ----
ok(Z.composeCaption('Xin chào', 'tien, #meo  tiet_kiem #tien') === 'Xin chào\n\n#tien #meo #tiet_kiem', 'composeCaption: gộp hashtag, bỏ trùng', JSON.stringify(Z.composeCaption('Xin chào', 'tien, #meo  tiet_kiem #tien')));
ok(Z.composeCaption('x'.repeat(5000), 'a').length === Z.CAPTION_MAX && Z.composeCaption('x'.repeat(5000), 'a').endsWith('#a'), 'composeCaption: cắt ≤ 2200, giữ hashtag');
ok(JSON.stringify(P.parseRef('job/261213-164-bd1f')) === '{"kind":"job","id":"261213-164-bd1f"}' && P.parseRef('edit:abc').kind === 'edit' && P.parseRef('../x') === null && P.parseRef('job/a b') === null, 'parseRef: chỉ job/<id> | edit/<id>');
ok(P.captionFromScript('Mặc đẹp mà không cháy ví.\nTiêu đề: Mặc đẹp.\nKênh: Lumfin. CTA: Tải Lumfin miễn phí') === 'Mặc đẹp mà không cháy ví.\nMặc đẹp.\nTải Lumfin miễn phí', 'captionFromScript: bỏ "Kênh:", giữ CTA', P.captionFromScript('Mặc đẹp mà không cháy ví.\nTiêu đề: Mặc đẹp.\nKênh: Lumfin. CTA: Tải Lumfin miễn phí'));
const NOW = Date.parse('2026-12-16T10:00:00Z');
ok(P.parseWhen('', NOW).now === true, 'parseWhen: rỗng = đăng ngay');
ok(P.parseWhen('2026-12-16T18:30:00+07:00', NOW).at === '2026-12-16T11:30:00.000Z', 'parseWhen: giờ có múi giờ → ISO UTC');
const badTime = (v) => { try { P.parseWhen(v, NOW); return false; } catch (e) { return e.code === 'bad_time'; } };
ok(badTime('2026-12-16T09:00:00Z') && badTime('2026-12-16 18:00') && badTime('2028-01-01T00:00:00Z') && badTime('2026-12-16T18:00'), 'parseWhen: chặn giờ quá khứ / sai dạng / > 1 năm / thiếu múi giờ');
const tt = Z.buildPostBody({ mediaUrl: 'https://x/m.mp4', accounts: [{ id: 'a', platform: 'tiktok' }, { id: 'b', platform: 'youtube' }], caption: 'Dòng 1\nDòng 2', title: '', when: { now: true }, tiktokConsent: true });
ok(tt.publishNow === true && !tt.scheduledFor && tt.platforms[0].platformOptions.contentPreviewConfirmed === true && tt.platforms[0].platformOptions.expressConsentGiven === true && tt.platforms[1].platformOptions.title === 'Dòng 1', 'buildPostBody: TikTok có xác nhận, YouTube lấy tiêu đề dòng đầu');
ok(Z.mapError(401, {}) === 'bad_key' && Z.mapError(400, { error: { code: 'reconnect_required' } }) === 'reconnect' && Z.mapError(429, {}) === 'rate_limited' && Z.mapError(503, {}) === 'server', 'mapError: mã Zernio / HTTP → mã app');

// ---- 3. chưa có khoá ----
let e0 = null; try { await Z.listAccounts(); } catch (e) { e0 = e; }
ok(e0?.code === 'no_key' && /zernio\.com/.test(e0.message), 'chưa có khoá → no_key, câu hướng dẫn', e0?.message);
ok(!mock.state.requests.length, 'chưa có khoá → không gọi mạng');

// ---- 4. khoá ----
ok(!K.zernioKeyShapeOk('sk_short') && !K.zernioKeyShapeOk('pk_' + 'a'.repeat(64)) && !K.zernioKeyShapeOk(GOOD + ' x') && K.zernioKeyShapeOk(GOOD), 'zernioKeyShapeOk: lọc khoá sai dạng');
const dead = await Z.verifyKey(DEAD);
ok(dead.valid === false && dead.code === 'bad_key' && !leaks(JSON.stringify(dead)), 'verifyKey: khoá bị thu hồi → không hợp lệ', JSON.stringify(dead));
K.saveZernioKey(GOOD, Z.zernioBase().origin);
const info = Z.keyInfo();
ok(info.present && info.usable && info.source === 'app' && info.hint === '…' + GOOD.slice(-4) && !leaks(JSON.stringify(info)), 'keyInfo: khoá trong app, chỉ lộ 4 ký tự cuối', JSON.stringify(info));
const good = await Z.verifyKey();
ok(good.valid === true && good.code === 'ok' && good.plan === 'free', 'verifyKey: khoá đúng (GET /auth/verify)', JSON.stringify(good));
ok(mock.state.requests.at(-1).path === '/v2/auth/verify' && mock.state.requests.at(-1).auth === 'Bearer ' + GOOD, 'gửi khoá qua Authorization: Bearer');
// khoá lưu cho origin khác → không gửi
await withBase('http://127.0.0.1:1/v2', async () => {
  const n = mock.state.requests.length;
  const ki = Z.keyInfo();
  let ex = null; try { await Z.zfetch('/accounts'); } catch (e) { ex = e; }
  ok(ki.present && !ki.usable && ki.reason === 'origin' && ex?.code === 'key_origin' && mock.state.requests.length === n, 'khoá gắn origin: đổi địa chỉ API thì không gửi khoá');
});

// ---- 5. tài khoản ----
const accs = await Z.listAccounts();
ok(accs.length === 4 && accs[0].platform === 'tiktok' && accs.every((a) => a.platformName), 'listAccounts: 4 tài khoản, TikTok trước', JSON.stringify(accs.map((a) => a.platform)));
const fb = accs.find((a) => a.platform === 'facebook');
ok(fb.needsReconnect && !fb.ok, 'listAccounts: tài khoản cần kết nối lại được đánh dấu');

// ---- 6. đăng ----
const vid = path.join(tmp, 'out.mp4');
fs.writeFileSync(vid, Buffer.alloc(256 * 1024, 7));
const video = { file: vid, title: 'Mặc đẹp không cháy ví', ref: 'job/test-1', caption: 'Mặc đẹp mà không cháy ví.' };
const err = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
const postsBefore = () => mock.state.requests.filter((r) => r.path === '/v2/posts').length;

let n0 = postsBefore();
let ex = await err(() => P.publishVideo({ video, accountIds: ['acc_tt_1', 'acc_ig_1'] }));
ok(ex?.code === 'tiktok_consent' && postsBefore() === n0 && !mock.state.uploads.size, 'TikTok chưa xác nhận → từ chối, chưa tải lên/tạo bài', ex?.code);
ex = await err(() => P.publishVideo({ video, accountIds: ['acc_fb_1'] }));
ok(ex?.code === 'need_reconnect' && /Facebook @lumreels\.page/.test(ex.message), 'tài khoản cần kết nối lại → từ chối, nêu tên', ex?.message);
ex = await err(() => P.publishVideo({ video, accountIds: [] }));
ok(ex?.code === 'no_account', 'không chọn tài khoản → no_account');
ex = await err(() => P.publishVideo({ video, accountIds: ['acc_khong_co'] }));
ok(ex?.code === 'unknown_account', 'tài khoản lạ → unknown_account');
ex = await err(() => P.publishVideo({ video: 'job/../../etc', accountIds: ['acc_yt_1'] }));
ok(ex?.code === 'no_video', 'ref video sai dạng → no_video');

const rec = await P.publishVideo({ video, accountIds: ['acc_tt_1', 'acc_ig_1', 'acc_yt_1'], hashtags: 'tien meo', tiktokConsent: true, aiLabel: true });
const created = [...mock.state.requests].reverse().find((r) => r.path === '/v2/posts');
ok(rec.postId && rec.status === 'publishing' && rec.legs.length === 3 && rec.legs.every((l) => l.state === 'publishing'), 'đăng ngay: 3 nền tảng đang đăng', JSON.stringify(rec.legs));
ok(mock.state.putAuth.length === 1 && mock.state.putAuth[0] === null, 'PUT presigned KHÔNG kèm khoá');
ok([...mock.state.uploads.values()][0].bytes === 256 * 1024, 'tải đủ byte của file');
ok(mock.state.requests.some((r) => /\/complete$/.test(r.path)), 'gọi xác nhận tải lên (complete)');
ok(created?.idem && mock.state.requests.find((r) => r.path === '/v2/media/uploads')?.idem, 'gửi Idempotency-Key khi tạo upload + bài');
const sentBody = [...mock.state.posts.values()].at(-1)._body;
ok(sentBody.content === 'Mặc đẹp mà không cháy ví.\n\n#tien #meo' && sentBody.publishNow === true && sentBody.platforms.find((d) => d.platform === 'tiktok').platformOptions.videoMadeWithAi === true, 'thân bài: chú thích + hashtag, nhãn AI', JSON.stringify(sentBody.content));
const done = await P.refreshPost(rec.postId);
ok(done.legs.every((l) => l.state === 'published' && /^https:\/\//.test(l.url)), 'hỏi lại: đã đăng + link từng nền tảng', JSON.stringify(done.legs));
ok(P.readHistory()[0].postId === rec.postId && P.readHistory()[0].legs[0].state === 'published', 'lịch sử lưu trạng thái mới');

// lỗi 1 nhánh + đăng lại
const r2 = await P.publishVideo({ video, accountIds: ['acc_ig_1', 'acc_yt_1'], caption: 'FAILME thử lỗi' });
const s2 = await P.refreshPost(r2.postId);
const ig = s2.legs.find((l) => l.platform === 'instagram');
ok(s2.status === 'partial' && ig.state === 'failed' && ig.category === 'user_content' && /Sửa rồi đăng lại/.test(ig.fix) && /too short/.test(ig.error), 'nhánh lỗi: lý do + cách sửa', JSON.stringify(ig));
const s3 = await P.retry(r2.postId);
const s4 = s3.legs.every((l) => l.state !== 'failed') ? await P.refreshPost(r2.postId) : s3;
ok(s4.legs.every((l) => l.state === 'published'), 'đăng lại → đã đăng', JSON.stringify(s4.legs));

// hẹn giờ
const at = new Date(Date.now() + 3 * 3600_000).toISOString();
const r5 = await P.publishVideo({ video, accountIds: ['acc_yt_1'], scheduledFor: at });
const b5 = [...mock.state.posts.values()].at(-1)._body;
ok(r5.status === 'scheduled' && r5.legs[0].state === 'pending' && b5.scheduledFor === at && !b5.publishNow && r5.scheduledFor === at, 'hẹn giờ: scheduledFor, chưa đăng', JSON.stringify({ st: r5.status, b5: { s: b5.scheduledFor, n: b5.publishNow } }));

// giới hạn trên máy: 25 bài/giờ
const fake = Array.from({ length: 25 }, (_, i) => ({ postId: 'f' + i, createdAt: new Date().toISOString(), legs: [{ accountId: 'acc_yt_1', state: 'published' }] }));
ex = await err(async () => P.checkLocalLimits([{ id: 'acc_yt_1', platform: 'youtube', platformName: 'YouTube', username: 'x' }], Date.now(), fake));
ok(ex?.code === 'local_hour_cap', '25 bài/giờ mỗi tài khoản → chặn trước khi gọi Zernio');
const tk = Array.from({ length: 15 }, (_, i) => ({ postId: 't' + i, createdAt: `2026-12-16T${String(i + 1).padStart(2, '0')}:00:00Z`, legs: [{ accountId: 'acc_tt_1', state: 'published' }] }));
const tkAcc = [{ id: 'acc_tt_1', platform: 'tiktok', username: 'x' }];
ex = await err(async () => P.checkLocalLimits(tkAcc, Date.parse('2026-12-16T20:00:00Z'), tk));
ok(ex?.code === 'local_tiktok_day', 'TikTok 15 video/ngày (UTC) → chặn', ex?.code);
ex = await err(async () => P.checkLocalLimits(tkAcc, Date.parse('2026-12-17T03:00:00Z'), tk));
ok(ex === null, 'TikTok sang ngày UTC mới → cho đăng', ex?.code);
ex = await err(async () => P.checkLocalLimits(tkAcc, Date.parse('2026-12-16T20:00:00Z'), tk.map((r) => ({ ...r, legs: [{ accountId: 'acc_tt_1', state: 'failed' }] }))));
ok(ex === null, 'bài lỗi không tính vào giới hạn');

// 429 của Zernio
K.saveZernioKey(SLOW, Z.zernioBase().origin);
ex = await err(() => P.publishVideo({ video, accountIds: ['acc_yt_1'] }));
ok(ex?.code === 'rate_limited' && ex.retryAfter === 120 && /2 phút/.test(ex.message) && !leaks(ex.message), '429 → câu dễ hiểu + thời gian chờ', ex?.message);
K.saveZernioKey(GOOD, Z.zernioBase().origin);

// ---- 7. REST (router thật) ----
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const readBody = (req) => new Promise((resolve, reject) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(c).toString() || '{}')); } catch { reject(new Error('JSON không hợp lệ')); } }); });
const app = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const originOk = (r) => !r.headers.origin || r.headers.origin === 'http://127.0.0.1:4400';
  if (!(await handlePublishRoute(req, res, p, { send, readBody, originOk }))) send(res, 404, { error: 'x' });
});
await new Promise((r) => app.listen(0, '127.0.0.1', r));
const A = `http://127.0.0.1:${app.address().port}`;
const all = [];
const call = async (method, p, body, headers = {}) => { const r = await fetch(A + p, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); all.push(t); let j = {}; try { j = JSON.parse(t); } catch { /* */ } return { status: r.status, j }; };
let r = await call('GET', '/api/publish/state');
ok(r.status === 200 && r.j.key.usable && r.j.mock === true && r.j.refUrl === 'https://zernio.com' && r.j.limits.perAccountHour === 25, 'GET /api/publish/state', JSON.stringify(r.j));
r = await call('GET', '/api/publish/accounts', null, { origin: 'https://evil.example' });
ok(r.status === 403, 'origin lạ → 403');
r = await call('GET', '/api/publish/accounts', null, { 'sec-fetch-site': 'cross-site' });
ok(r.status === 403, 'Sec-Fetch-Site cross-site → 403');
r = await call('GET', '/api/publish/accounts');
ok(r.status === 200 && r.j.accounts.length === 4, 'GET /api/publish/accounts');
r = await call('POST', '/api/publish/key', { key: 'abc' });
ok(r.status === 400 && r.j.code === 'shape', 'POST key sai dạng → 400');
await new Promise((x) => setTimeout(x, 1100));
r = await call('POST', '/api/publish/key', { key: DEAD });
ok(r.status === 200 && r.j.check.valid === false && r.j.check.code === 'bad_key' && r.j.key.hint === '…' + DEAD.slice(-4), 'POST key bị thu hồi → lưu + báo không hợp lệ', JSON.stringify(r.j.check));
r = await call('GET', '/api/publish/accounts');
ok(r.status === 401 && r.j.code === 'bad_key' && /Tạo khoá mới/.test(r.j.error), 'khoá sai → 401 + cách sửa', JSON.stringify(r.j));
await new Promise((x) => setTimeout(x, 1100));
r = await call('POST', '/api/publish/key', { key: GOOD });
ok(r.status === 200 && r.j.check.valid === true, 'POST key đúng → hợp lệ');
r = await call('POST', '/api/publish', { video: 'job/khong-co-job-nay', accountIds: ['acc_yt_1'] });
ok(r.status === 404 && r.j.code === 'no_video', 'POST /api/publish video không có → 404 no_video', JSON.stringify(r.j));
r = await call('GET', '/api/publish/posts');
ok(r.status === 200 && r.j.posts.length >= 3, 'GET /api/publish/posts (lịch sử)');
r = await call('GET', '/api/publish/posts/' + rec.postId);
ok(r.status === 200 && r.j.legs.length === 3, 'GET /api/publish/posts/:id');
r = await call('GET', '/api/publish/videos');
ok(r.status === 200 && Array.isArray(r.j.videos), 'GET /api/publish/videos');
await new Promise((x) => setTimeout(x, 1100));
r = await call('DELETE', '/api/publish/key');
ok(r.status === 200 && r.j.removed === true && r.j.key.present === false, 'DELETE key → xoá');

// ---- 8. không lộ khoá ----
ok(!all.some(leaks), 'không response REST nào chứa khoá');
ok(!leaks(fs.readFileSync(P.historyFile(), 'utf8')), 'lịch sử đăng không chứa khoá');

await new Promise((x) => app.close(x));
await mock.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
