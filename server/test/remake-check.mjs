#!/usr/bin/env node
// Kiểm "Làm lại từ video mẫu" (packs/remake.mjs + route /api/drafts/url, /refine, mode=quick).
//   node server/test/remake-check.mjs
// Chạy thật ffmpeg trên clip có sẵn (edit-styles/demos/*.mp4 trong repo; thêm clip reel 25 s trong _final nếu có).
// Không gọi mạng, không gọi AI: LUMREELS_LEARN_MODE=none; phần AI thay bằng hàm giả; tải link thay bằng chép file.
// Mọi thứ ghi vào 1 thư mục LUMREELS_HOME tạm, xoá khi xong.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-remake-check-'));
process.env.LUMREELS_HOME = TMP;
process.env.LUMREELS_LEARN_MODE = 'none';
process.env.ANTHROPIC_API_KEY = '';
process.env.ANTHROPIC_BASE_URL = '';

const R = await import('../../packs/remake.mjs');
const D = await import('../../packs/drafts.mjs');
const { lintGuidance, lintWebp, SECTIONS } = await import('../../packs/lint.mjs');
const { readPackManifest, itemFile } = await import('../../packs/registry.mjs');
const { handleDraftRoute, setRemakeDownloader } = await import('../../packs/drafts-http.mjs');

let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitStatus(id, want, ms = 120e3) {
  const t0 = Date.now(); const seen = new Set();
  for (;;) {
    const d = D.readDraft(id); if (d) seen.add(d.status);
    if (d && want.includes(d.status) && !D.activeDraft()) return { d, seen };
    if (Date.now() - t0 > ms) return { d, seen, timeout: true };
    await sleep(150);
  }
}

const CLIP = path.join(ROOT, 'edit-styles', 'demos', 'top-danh-sach.mp4');
const REEL = path.join(ROOT, '_final', '24-reel-20-mau', 'video', '03-r03-143-mau.mp4');
const REEL_ALT = path.join('F:', 'Video AI', '_final', '24-reel-20-mau', 'video', '03-r03-143-mau.mp4');
const reel = [REEL, REEL_ALT].find((f) => fs.existsSync(f));
const FONTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'fonts', 'fonts.json'), 'utf8')).map((f) => f.family);

try {
  // ---- 1. link ----
  const good = [
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://youtube.com/shorts/dQw4w9WgXcQ', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://www.tiktok.com/@ten.kenh_1/video/7312345678901234567?is_from_webapp=1', 'tiktok', 'https://www.tiktok.com/@ten.kenh_1/video/7312345678901234567'],
    ['https://vm.tiktok.com/ZMabc123/', 'tiktok', 'https://vm.tiktok.com/ZMabc123/'],
    ['https://www.instagram.com/reel/C1a2B3c4D5e/?igsh=abc', 'instagram', 'https://www.instagram.com/reel/C1a2B3c4D5e/'],
    ['https://instagram.com/reels/C1a2B3c4D5e', 'instagram', 'https://www.instagram.com/reel/C1a2B3c4D5e/'],
  ];
  for (const [u, plat, canon] of good) { const r = R.parseRemakeUrl(u); ok(r && r.platform === plat && r.url === canon, `link nhận: ${plat} ${u.slice(0, 48)}`, JSON.stringify(r)); }
  const bad = ['https://evil.com/watch?v=dQw4w9WgXcQ', 'https://www.tiktok.com.evil.com/@a/video/7312345678901234567', 'https://user:pw@www.tiktok.com/@a/video/7312345678901234567',
    'file:///C:/x.mp4', 'https://www.tiktok.com/@a/video/123;rm -rf', 'https://www.instagram.com/stories/abc/123/', 'https://www.tiktok.com:8443/@a/video/7312345678901234567',
    'javascript:alert(1)', 'https://www.instagram.com/reel/a b/', '--exec=calc'];
  for (const u of bad) ok(R.parseRemakeUrl(u) === null, `link từ chối: ${u.slice(0, 50)}`);

  // ---- 2. đo nhanh, chạy thật ffmpeg ----
  const clips = [CLIP, ...(reel ? [reel] : [])];
  if (!reel) console.log('(bỏ qua clip reel 25 s: không thấy', REEL, ')');
  const scans = {};
  for (const f of clips) {
    const name = path.basename(f);
    const s = await R.quickScan(f);
    scans[name] = s;
    console.log(`      ${name}: ${s.seconds} s đo · ${s.rhythm.shots.length} cảnh · ${s.rhythm.shotsPerMin} cảnh/phút (${s.rhythm.pace}) · màu ${s.palette.map((c) => c.hex).join(' ')} · chữ ${s.text.main ? `${s.text.main.top}–${s.text.main.bottom}%` : '-'} ~${s.text.fontPx}px ${s.text.align} ${s.text.tone} · font ${s.font.family}`);
    ok(s.seconds < 60, `${name}: đo nhanh < 60 s (${s.seconds} s)`);
    ok(s.rhythm.shots.length >= 1 && Math.abs(s.rhythm.shots.reduce((a, b) => a + b, 0) - s.source.duration) < 0.6, `${name}: độ dài các cảnh cộng lại = độ dài video`);
    ok(s.palette.length >= 2 && s.palette.length <= 6 && s.palette.every((c) => /^#[0-9A-F]{6}$/.test(c.hex)), `${name}: bảng màu 2–6 mã hex`);
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const close = s.palette.some((a, i) => s.palette.some((b, j) => j > i && Math.hypot(...rgb(a.hex).map((v, k) => v - rgb(b.hex)[k])) < 20));
    ok(!close, `${name}: bảng màu không có 2 màu gần trùng`);
    ok(s.text.zones.every((z) => z.top >= 0 && z.bottom <= 100 && z.top < z.bottom), `${name}: vùng chữ trong 0–100%`);
    ok(FONTS.includes(s.font.family), `${name}: font đoán có trong engine (${s.font.family})`);
    ok(s.window.from >= 0 && s.window.from + s.window.dur <= s.source.duration + 0.01, `${name}: cửa sổ 8 s nằm trong video`);
    const g = R.measuredGuidance(s, { id: 'thu-remake', title: 'Thử đo' });
    const l = lintGuidance(g);
    const heads = g.split('\n').filter((x) => x.startsWith('## ')).map((x) => x.slice(3));
    ok(l.errors.length === 0, `${name}: guidance từ số đo qua lint L6`, l.errors.join(' | '));
    ok(heads.join('|') === SECTIONS.join('|'), `${name}: đủ 12 mục đúng thứ tự`);
    const n = g.trim().split('\n').length;
    ok(n >= 80 && n <= 160, `${name}: guidance ${n} dòng (80–160)`);
    ok(g.includes(s.roles.bg) && (!s.text.main || g.includes(`${s.text.main.top}–${s.text.main.bottom}%`)), `${name}: guidance chép đúng số đo (nền, vùng chữ)`);
  }
  // clip reel biết trước đáp án: nền kem sáng, CTA cam, chữ tối canh giữa, tiêu đề ở nửa dưới
  if (reel) {
    const s = scans[path.basename(reel)];
    const hue = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); if (mx === mn) return null; const d = mx - mn; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
    ok(s.brightness > 0.7, 'reel mẫu: khung sáng (nền kem)', String(s.brightness));
    ok(s.roles.accent && hue(s.roles.accent) >= 5 && hue(s.roles.accent) <= 30, `reel mẫu: tìm ra màu nhấn cam (${s.roles.accent})`);
    ok(s.text.tone === 'dark' && s.text.align === 'center', `reel mẫu: chữ tối canh giữa (${s.text.tone}, ${s.text.align})`);
    ok(s.text.main && s.text.main.top >= 55 && s.text.main.bottom <= 85, `reel mẫu: vùng chữ chính ở nửa dưới (${s.text.main?.top}–${s.text.main?.bottom}%)`);
    ok(s.rhythm.shots.length >= 3 && s.rhythm.hardCuts === 0, `reel mẫu: thấy ${s.rhythm.shots.length} cảnh dù chỉ chuyển mềm (study.py cũ đo 8 s đầu ra 0 cắt)`);
  }

  // ---- 3. ảnh đại diện vẽ từ số đo ----
  const thumb = path.join(TMP, 'thumb-test.webp');
  ok(await R.paletteThumb(Object.values(scans)[0], thumb) && lintWebp(fs.readFileSync(thumb)).errors.length === 0, 'ảnh đại diện từ bảng màu: webp hợp lệ');

  // ---- 4. nháp chế độ nhanh: tạo → đo → lưu vào Của tôi ----
  const d1 = await D.prepareDraft({ src: CLIP, filename: 'top-danh-sach.mp4', consent: '1', name: 'Mẫu đo thử', mode: 'quick' });
  ok(JSON.stringify(D.draftView(d1).stepOrder) === '["scanning"]', 'nháp nhanh: chỉ 1 bước "đo nhanh"');
  const r1 = await R.runRemake(d1.id);
  ok(r1.status === 'ready' && r1.tested === false && r1.remake?.v === R.SCAN_VERSION, 'nháp nhanh: sẵn sàng, chưa dựng thử, có số đo', `${r1.status} ${r1.error || ''}`);
  ok(r1.thumbFrom === 'palette' && fs.existsSync(path.join(D.draftDir(d1.id), 'thumb.webp')), 'nháp nhanh: có ảnh đại diện vẽ từ bảng màu');
  ok((r1.totals?.costUSD || 0) === 0, 'nháp nhanh: chi phí AI = 0');
  const v1 = D.draftView(D.readDraft(d1.id), { withText: true });
  ok(v1.remake && v1.guidance && lintGuidance(v1.guidance).errors.length === 0, 'draftView trả số đo + guidance qua lint');
  const saved = D.saveDraft(d1.id, { slug: 'mau-do-thu', name: 'Mẫu đo thử' });
  const item = readPackManifest(D.MINE)?.items?.find((x) => x.slug === 'mau-do-thu');
  ok(saved.ref === 'local.mine/mau-do-thu' && fs.existsSync(itemFile(D.MINE, 'template', 'mau-do-thu')) && item?.thumbFrom === 'palette', 'lưu thành mẫu Của tôi (có ảnh, ghi nguồn ảnh)');
  ok(!fs.existsSync(path.join(D.draftDir(d1.id), 'ref.mp4')), 'lưu xong: video tham khảo đã xoá');

  // ---- 5. chế độ AI (giả): khoá giữ suốt, AI ghi đè guidance ----
  const d2 = await D.prepareDraft({ src: CLIP, filename: 'a.mp4', consent: '1', mode: 'ai' });
  ok(D.draftView(d2).stepOrder.join(',') === ['scanning', ...D.STEPS].join(','), 'nháp AI: bước = đo nhanh + 5 bước AI');
  let lockedDuringAI = false; let sawMeasured = false;
  const fakeAI = async (id) => {
    lockedDuringAI = D.activeDraft() === id;
    sawMeasured = fs.readFileSync(path.join(D.draftDir(id), 'work', 'guidance.md'), 'utf8').includes('dựng từ số đo bằng máy');
    const g = fs.readFileSync(path.join(D.draftDir(id), 'guidance.measured.md'), 'utf8').replace('dựng từ số đo bằng máy', 'AI đã xem khung');
    fs.writeFileSync(path.join(D.draftDir(id), 'work', 'guidance.md'), g);
    D.releaseRun(id);
    return D.finishDraft(id, Date.now(), { tested: true });
  };
  const r2 = await R.runRemake(d2.id, { runFull: fakeAI });
  ok(lockedDuringAI && sawMeasured, 'nháp AI: AI chạy khi khoá còn giữ, thấy bản đo sẵn');
  ok(r2.status === 'ready' && fs.readFileSync(path.join(D.draftDir(d2.id), 'work', 'guidance.md'), 'utf8').includes('AI đã xem khung'), 'nháp AI: guidance của AI được giữ');
  ok(!D.activeDraft(), 'nháp AI: nhả khoá sau khi xong');

  // ---- 6. AI thật nhưng máy không có AI (LUMREELS_LEARN_MODE=none): runDraft lỗi ở bước viết → quay về bản đo ----
  const d3 = await D.prepareDraft({ src: CLIP, filename: 'b.mp4', consent: '1', mode: 'ai' });
  const r3 = await R.runRemake(d3.id); // runFull = D.runDraft thật: đo study.py rồi gọi AI → lỗi "Chưa có AI"
  ok(r3.status === 'ready' && r3.aiError && r3.mode === 'quick', 'AI lỗi → nháp vẫn sẵn sàng với bản đo, ghi lý do', `${r3.status} ${r3.aiError || r3.error || ''}`);
  ok(fs.readFileSync(path.join(D.draftDir(d3.id), 'work', 'guidance.md'), 'utf8') === fs.readFileSync(path.join(D.draftDir(d3.id), 'guidance.measured.md'), 'utf8'), 'AI lỗi → guidance là bản đo');
  ok(fs.existsSync(path.join(D.draftDir(d3.id), 'work', 'do-nhanh.json')), 'AI nhận thêm do-nhanh.json (nhịp cả video, vùng chữ)');
  D.discardDraft(d3.id);
  D.discardDraft(d2.id);

  // ---- 6b. QA #2: "Dựng thử" trên nháp đo nhanh (không có study) — trước đây ném TypeError sau khi đã tốn tiền AI ----
  const J = await import('../../generator/jobs.mjs');
  const jobsMade = [];
  const fakeTest = (ok) => async (jobId) => {
    jobsMade.push(jobId);
    const dir = J.jobDir(jobId); const job = J.readJob(jobId);
    if (ok) fs.copyFileSync(CLIP, path.join(dir, 'out.mp4'));
    Object.assign(job, ok ? { status: 'done' } : { status: 'error', error: 'AI dựng cảnh lỗi (giả)' });
    fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job));
    return job;
  };
  const d4 = await D.prepareDraft({ src: CLIP, filename: 'q.mp4', consent: '1', mode: 'quick' });
  await R.runRemake(d4.id);
  ok(!D.readDraft(d4.id).study, 'QA#2: nháp đo nhanh chưa có study (đúng điều kiện gây lỗi cũ)');
  const r4 = await D.retestDraft(d4.id, { runTest: fakeTest(true) });
  ok(r4.status === 'ready' && r4.tested === true && !r4.error, 'QA#2: Dựng thử nháp đo nhanh → sẵn sàng, không TypeError', `${r4.status} ${r4.error || ''}`);
  ok(D.readDraft(d4.id).study && r4.compare?.rows?.length, 'QA#2: đo video gốc TRƯỚC khi dựng thử, có bảng so số');
  ok(r4.thumbFrom === jobsMade.at(-1), 'QA#2: ảnh đại diện lấy từ bản dựng thử');
  ok(D.draftView(D.readDraft(d4.id)).stepOrder.join(',') === 'testing,comparing', 'QA#2: tiến độ hiện đúng 2 bước dựng thử + so');
  const r5 = await D.retestDraft(d4.id, { runTest: fakeTest(false) });
  ok(r5.status === 'ready' && r5.testError && !r5.error, 'QA#2: dựng thử lỗi → nháp nhanh quay về sẵn sàng (không kẹt error)', `${r5.status} ${r5.testError || r5.error}`);
  const sv = D.saveDraft(d4.id, { slug: 'mau-sau-dung-thu', name: 'Sau dựng thử' });
  ok(sv.ref === 'local.mine/mau-sau-dung-thu', 'QA#2: nháp vẫn lưu được sau lần dựng thử lỗi');
  for (const j of jobsMade) fs.rmSync(J.jobDir(j), { recursive: true, force: true, maxRetries: 3 });

  // ---- 7. HTTP: route thật, server mini trong tiến trình ----
  const PORT = 4414 + 40; // tránh đụng server dev 4414
  const HOST = `127.0.0.1:${PORT}`;
  const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
  const readBody = (req, limit) => new Promise((resolve, reject) => { const c = []; let n = 0; req.on('data', (x) => { n += x.length; if (n > limit) reject(new Error('body quá lớn')); else c.push(x); }); req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(c).toString('utf8') || '{}')); } catch { reject(new Error('JSON không hợp lệ')); } }); });
  const serveFile = (req, res, dir, rel) => { const f = path.join(dir, rel); res.writeHead(200); fs.createReadStream(f).pipe(res); };
  setRemakeDownloader(async (url, dir) => { await sleep(300); const f = path.join(dir, 'src.mp4'); fs.copyFileSync(CLIP, f); return f; });
  const srv = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, `http://${HOST}`).pathname);
    if (!(await handleDraftRoute(req, res, p, { send, readBody, serveFile, allowedHosts: new Set([HOST]), runTest: async () => null }))) send(res, 404, { error: 'no' });
  });
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
  const call = (method, p, body, { origin = `http://${HOST}`, headers = {} } = {}) => new Promise((resolve) => {
    const buf = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    const rq = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: { Host: HOST, ...(origin ? { Origin: origin } : {}), ...(buf && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...(buf ? { 'Content-Length': String(buf.length) } : {}), ...headers } }, (res) => {
      const c = []; res.on('data', (x) => c.push(x)); res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(c).toString('utf8')); } catch { /* */ } resolve({ code: res.statusCode, json: j }); });
    });
    rq.on('error', (e) => resolve({ code: -1, json: { error: e.message } }));
    rq.end(buf || undefined);
  });
  const URLV = 'https://www.tiktok.com/@kenh.thu/video/7312345678901234567';
  ok((await call('POST', '/api/drafts/url', { url: URLV, consent: true }, { origin: 'https://evil.example' })).code === 403, 'HTTP: Origin lạ → 403');
  ok((await call('POST', '/api/drafts/url', { url: 'https://evil.com/v.mp4', consent: true })).code === 400, 'HTTP: link lạ → 400');
  ok((await call('POST', '/api/drafts/url', { url: URLV, consent: false })).code === 400, 'HTTP: chưa tick xác nhận → 400');
  ok((await call('POST', '/api/drafts/url', { url: URLV, consent: true, mode: 'ai' })).code === 503, 'HTTP: mode=ai khi máy không có AI → 503');
  const list0 = await call('GET', '/api/drafts');
  ok(list0.code === 200 && list0.json.remake?.platforms?.join(',') === 'youtube,tiktok,instagram' && list0.json.engine === null, 'HTTP: GET /api/drafts báo nền tảng + máy chưa có AI');
  const c1 = await call('POST', '/api/drafts/url', { url: URLV, consent: true, name: 'Từ link' });
  ok(c1.code === 202 && c1.json?.source?.platform === 'tiktok' && c1.json.stepOrder.join(',') === 'fetching,scanning', 'HTTP: dán link → 202, bước tải + đo', JSON.stringify(c1.json).slice(0, 200));
  ok((await call('POST', '/api/drafts/url', { url: URLV, consent: true })).code === 429, 'HTTP: đang chạy 1 nháp → nháp thứ 2 bị 429');
  const w1 = await waitStatus(c1.json.id, ['ready', 'error']);
  ok(w1.d.status === 'ready' && w1.seen.has('fetching') && w1.d.remake && w1.d.autoSegment, 'HTTP: link → tải → đo → sẵn sàng', `${w1.d.status} ${w1.d.error || ''} ${[...w1.seen]}`);
  ok(w1.d.segment.from === w1.d.remake.window.from, 'link: đoạn 8 s cho AI = cửa sổ nhiều đổi cảnh nhất');
  const g1 = await call('GET', `/api/drafts/${c1.json.id}`);
  ok(g1.code === 200 && g1.json.remake && typeof g1.json.guidance === 'string' && g1.json.links.thumb, 'HTTP: xem nháp có số đo, guidance, ảnh');
  ok((await call('POST', `/api/drafts/${c1.json.id}/refine`)).code === 503, 'HTTP: Làm kỹ bằng AI khi không có AI → 503');
  // tải lỗi (video riêng tư) → nháp lỗi, có lý do
  setRemakeDownloader(async () => { throw Object.assign(new Error('Video cần đăng nhập hoặc để riêng tư: tải video về máy rồi chọn file'), { code: 422 }); });
  const c2 = await call('POST', '/api/drafts/url', { url: 'https://youtu.be/dQw4w9WgXcQ', consent: true });
  const w2 = await waitStatus(c2.json.id, ['ready', 'error']);
  ok(w2.d.status === 'error' && /riêng tư/.test(w2.d.error), 'HTTP: tải lỗi → nháp lỗi kèm lý do dễ hiểu');
  // upload file chế độ nhanh không cần AI; upload kiểu cũ (không mode) vẫn 503 khi không có AI
  const mp = (fields, vidBuf = fs.readFileSync(CLIP)) => { const b = 'LumRemakeB'; const parts = Object.entries(fields).map(([k, v]) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)); const vid = vidBuf; return { body: Buffer.concat([...parts, Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="video"; filename="clip.mp4"\r\nContent-Type: video/mp4\r\n\r\n`), vid, Buffer.from(`\r\n--${b}--\r\n`)]), ct: `multipart/form-data; boundary=${b}` }; };
  const m1 = mp({ kind: 'template', consent: '1', mode: 'quick' });
  const u1 = await call('POST', '/api/drafts?mode=quick', m1.body, { headers: { 'Content-Type': m1.ct } });
  ok(u1.code === 202 && u1.json?.mode === 'quick', 'HTTP: tải file lên chế độ nhanh → 202 dù không có AI', `${u1.code} ${u1.json?.error || ''}`);
  if (u1.code === 202) { const w3 = await waitStatus(u1.json.id, ['ready', 'error']); ok(w3.d.status === 'ready', 'HTTP: file chế độ nhanh → sẵn sàng'); }
  const m2 = mp({ kind: 'template', consent: '1' }, Buffer.alloc(64)); // server từ chối trước khi đọc file
  const u2 = await call('POST', '/api/drafts', m2.body, { headers: { 'Content-Type': m2.ct } });
  ok(u2.code === 503, 'HTTP: tải file kiểu cũ (không mode) khi không có AI → 503 như trước', `${u2.code} ${u2.json?.error || ''}`);
  await new Promise((r) => srv.close(r));
} catch (e) {
  fail++; console.log('FAIL lỗi không bắt được:', e.stack);
} finally {
  setTimeout(() => { try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* */ } }, 10);
}
console.log(`\nremake-check: ${pass} PASS, ${fail} FAIL`);
setTimeout(() => process.exit(fail ? 1 : 0), 300);
