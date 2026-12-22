#!/usr/bin/env node
// Kiểm "Cú AI trong cảnh" (generator/ai-shots.mjs + server/ai-shots-http.mjs), KHÔNG gọi OpenRouter thật:
//   - OpenRouter giả (http loopback): /videos/models (giá theo giây + 1 model giá theo token), POST /videos, poll, /content,
//     /images/models/<id>/endpoints, POST /images. Server "lạ" thứ 2 để xem khoá có bị gửi sang host khác không.
//   - luồng đủ: báo giá → (từ chối khi sai số tiền / hết hạn / vượt trần / chạy lại) → xác nhận → tải kết quả → chèn cảnh (ai.mp4)
//   - REST qua server LumReels thật (cổng 4415, LUMREELS_HOME tạm): Origin lạ bị chặn, không response/log nào chứa khoá.
//   node server/test/ai-byok-check.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.AI_BYOK_PORT) || 4415;
const KEY = 'sk-or-v1-TESTaibyok00000000000000000000000000000000000000000000ab12';
let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const leaks = (s) => String(s).includes(KEY) || String(s).includes(KEY.slice(10, 40));
const ff = (args) => spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { windowsHide: true, encoding: 'utf8' });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-ai-byok-'));
// ---- file mẫu: clip AI giả (đỏ), ảnh AI giả (xanh lá) ----
const RED = path.join(tmp, 'red.mp4'); ff(['-f', 'lavfi', '-i', 'color=c=red:s=360x640:r=24:d=6', '-pix_fmt', 'yuv420p', RED]);
const GREEN = path.join(tmp, 'green.png'); ff(['-f', 'lavfi', '-i', 'color=c=0x00ff00:s=540x960', '-frames:v', '1', GREEN]);
const redBuf = fs.readFileSync(RED); const greenB64 = fs.readFileSync(GREEN).toString('base64');

// ---- server "lạ": ghi lại có ai gửi khoá tới không ----
const evilSeen = [];
const evil = http.createServer((req, res) => { evilSeen.push({ url: req.url, auth: req.headers.authorization || null }); res.writeHead(200, { 'content-type': 'video/mp4' }); res.end(redBuf); });
await new Promise((r) => evil.listen(0, '127.0.0.1', r));
const EVIL = `http://127.0.0.1:${evil.address().port}`;

// ---- OpenRouter giả ----
const seen = []; // { method, path, auth, body }
const mode = { content: 'ok', remote: 'completed', post: 202 }; // content: ok | foreign | redirect ; remote: completed | failed
const jobsRemote = new Map();
let nextId = 1;
const mock = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  let body = null; try { body = raw ? JSON.parse(raw) : null; } catch { /* bỏ qua */ }
  const u = new URL(req.url, 'http://x');
  seen.push({ method: req.method, path: u.pathname, auth: req.headers.authorization || null, body });
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  // /big: file ~2 MB phát theo luồng, không Content-Length (kiểm trần tải)
  if (u.pathname === '/big') { res.writeHead(200, { 'content-type': 'video/mp4' }); for (let i = 0; i < 64 && !res.destroyed; i++) res.write(Buffer.alloc(32 * 1024)); return res.end(); }
  if (req.headers.authorization !== `Bearer ${KEY}`) return json(401, { error: { message: 'No auth credentials found' } });
  if (u.pathname === '/api/v1/videos/models') return json(200, { data: [
    { id: 'google/veo-3.1-lite', name: 'Veo 3.1 Lite', supported_durations: [4, 6, 8], supported_resolutions: ['720p', '1080p'], supported_aspect_ratios: ['16:9', '9:16'], supported_frame_images: ['first_frame', 'last_frame'],
      pricing_skus: { duration_seconds_without_audio: '0.03', duration_seconds_with_audio: '0.05', duration_seconds_without_audio_1080p: '0.05' } },
    { id: 'bytedance/seedance-2.5', name: 'Seedance 2.5', supported_durations: [5], supported_resolutions: ['720p'], supported_aspect_ratios: ['9:16'], supported_frame_images: ['first_frame'], pricing_skus: { completion_tokens: '0.0000043' } },
    { id: 'acme/no-dur', name: 'No durations', supported_frame_images: ['first_frame'], pricing_skus: { duration_seconds_without_audio: '0.05' } },
    { id: 'acme/free', name: 'Free', supported_durations: [4], supported_frame_images: ['first_frame'], pricing_skus: { duration_seconds_without_audio: '0' } },
    { id: '../evil', name: 'bad id' },
  ] });
  if (u.pathname === '/api/v1/images/models') return json(200, { data: [{ id: 'google/nano-banana' }, { id: 'acme/token-img' }] });
  if (u.pathname === '/api/v1/images/models/google/nano-banana/endpoints') return json(200, { data: { endpoints: [{ pricing: [{ billable: 'output_image', unit: 'image', cost_usd: 0.04 }, { billable: 'output_image', unit: 'image', cost_usd: 0.12, variant: '4k' }] }] } });
  if (u.pathname === '/api/v1/images/models/acme/token-img/endpoints') return json(200, { data: { endpoints: [{ pricing: [{ billable: 'output', unit: 'token', cost_usd: 0.00003 }] }] } });
  if (u.pathname === '/api/v1/images' && req.method === 'POST') return json(200, { created: 1, data: [{ b64_json: greenB64, media_type: 'image/png' }], usage: { cost: 0.04 } });
  if (u.pathname === '/api/v1/key') return json(200, { data: { label: 'sk-or-v1-x', usage: 0 } });
  if (u.pathname === '/api/v1/videos' && req.method === 'POST' && mode.post !== 202) return json(mode.post, { error: { message: 'Insufficient credits' } });
  if (u.pathname === '/api/v1/videos' && req.method === 'POST') {
    const id = 'vid' + nextId++;
    jobsRemote.set(id, { polls: 0 });
    return json(202, { id, polling_url: `http://127.0.0.1:${mock.address().port}/api/v1/videos/${id}`, status: 'pending' });
  }
  let m = /^\/api\/v1\/videos\/(vid\d+)$/.exec(u.pathname);
  if (m && jobsRemote.has(m[1])) {
    const j = jobsRemote.get(m[1]); j.polls++;
    if (j.polls < 2) return json(200, { id: m[1], status: 'in_progress' });
    if (mode.remote === 'failed') return json(200, { id: m[1], status: 'failed', error: 'content policy (key ' + KEY + ')' });
    const origin = `http://127.0.0.1:${mock.address().port}`;
    const url = mode.content === 'foreign' ? `${EVIL}/steal?index=0` : `${origin}/api/v1/videos/${m[1]}/content?index=0`;
    return json(200, { id: m[1], status: 'completed', unsigned_urls: [url], usage: { cost: 0.18, is_byok: false } });
  }
  m = /^\/api\/v1\/videos\/(vid\d+)\/content$/.exec(u.pathname);
  if (m) {
    if (mode.content === 'redirect') { res.writeHead(302, { location: `${EVIL}/signed?index=0` }); return res.end(); }
    res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': redBuf.length }); return res.end(redBuf);
  }
  json(404, { error: 'not found' });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const MOCK = `http://127.0.0.1:${mock.address().port}`;

// ---- môi trường ----
const lrHome = path.join(tmp, 'lumreels');
process.env.LUMREELS_HOME = lrHome;
process.env.LUMREELS_OPENROUTER_ORIGIN = MOCK;
process.env.LUMREELS_AI_POLL_MS = '40';
process.env.ANTHROPIC_API_KEY = ''; process.env.ANTHROPIC_BASE_URL = '';

const S = await import('../../generator/ai-shots.mjs');
const K = await import('../../generator/user-key.mjs');
const { JOBS } = await import('../../generator/jobs.mjs');

// job thử: out.mp4 6 giây 180×320 (testsrc + tiếng sine)
const made = [];
function makeJob(tag, D = 6) {
  const id = `zz-aibyok-${tag}-${process.pid}`;
  const dir = path.join(JOBS, id); fs.mkdirSync(path.join(dir, 'scene'), { recursive: true }); made.push(dir);
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify({ id, templateId: '009', templateSource: 'builtin', content: 'Tiết kiệm 2 triệu mỗi tháng', durationS: D, aspect: '9:16', width: 1080, height: 1920, status: 'done', mode: 'manual', createdAt: new Date().toISOString() }));
  const r = ff(['-f', 'lavfi', '-i', `testsrc=s=180x320:r=24:d=${D}`, '-f', 'lavfi', '-i', `sine=f=440:d=${D}`, '-shortest', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(dir, 'out.mp4')]);
  if (r.status !== 0) throw new Error('ffmpeg tạo out.mp4 lỗi ' + r.stderr);
  return id;
}
/** Màu trung bình 1 khung (r,g,b) tại giây t. */
function colorAt(file, t) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true });
  return [...(r.stdout || [])];
}
const dur = (f) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8', windowsHide: true }).stdout);
const streams = (f) => spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', f], { encoding: 'utf8', windowsHide: true }).stdout;
const posts = (p) => seen.filter((s) => s.method === 'POST' && s.path === p).length;
const err = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

try {
  // ===== A. origin + khoá =====
  process.env.LUMREELS_OPENROUTER_ORIGIN = 'https://evil.example.com';
  ok((await err(() => S.apiOrigin()))?.code === 'bad_origin', 'A1: biến origin trỏ host lạ (không phải loopback) → từ chối, không gửi khoá');
  process.env.LUMREELS_OPENROUTER_ORIGIN = MOCK + '/api';
  ok((await err(() => S.apiOrigin()))?.code === 'bad_origin', 'A2: origin có path → từ chối');
  process.env.LUMREELS_OPENROUTER_ORIGIN = MOCK;
  delete process.env.LUMREELS_OPENROUTER_ORIGIN;
  ok(S.apiOrigin() === 'https://openrouter.ai', 'A3: mặc định chỉ https://openrouter.ai');
  process.env.LUMREELS_OPENROUTER_ORIGIN = MOCK;

  const job1 = makeJob('a');
  ok((await err(() => S.quoteShots(job1, { model: 'google/veo-3.1-lite', count: 1 })))?.code === 'no_key', 'A4: chưa có khoá → báo giá từ chối (no_key)');
  ok((await err(() => K.saveAiKey('short key')))?.code === 'shape', 'A5: khoá sai dạng → không lưu');
  const sv = K.saveAiKey(KEY);
  ok(sv.hint === '…' + KEY.slice(-4) && !leaks(JSON.stringify(sv)), 'A6: lưu khoá, chỉ trả 4 ký tự cuối', JSON.stringify(sv));
  const cred = JSON.parse(fs.readFileSync(path.join(lrHome, 'credentials.json'), 'utf8'));
  ok(cred.aiKeys?.openrouter?.key === KEY && cred.aiKeys.openrouter.origin === 'https://openrouter.ai', 'A7: khoá nằm trong LUMREELS_HOME/credentials.json (aiKeys.openrouter, origin openrouter.ai)');
  if (process.platform === 'win32') {
    const ic = spawnSync('icacls', [path.join(lrHome, 'credentials.json')], { encoding: 'utf8', windowsHide: true }).stdout || '';
    ok(!/\(I\)/.test(ic) && !/Everyone|BUILTIN\\Users/i.test(ic), 'A8: file khoá đã siết quyền (icacls không còn kế thừa)', ic);
  }
  K.removeAiKey();
  fs.writeFileSync(path.join(lrHome, 'credentials.json'), JSON.stringify({ llmKeys: { openrouter: { key: KEY, origin: 'https://other.example' } } }));
  ok(K.readAiKey() === null, 'A9: khoá LLM OpenRouter lưu với origin khác → KHÔNG dùng lại');
  fs.writeFileSync(path.join(lrHome, 'credentials.json'), JSON.stringify({ llmKeys: { openrouter: { key: KEY, origin: 'https://openrouter.ai' } } }));
  ok(K.readAiKey()?.source === 'llm', 'A10: chưa nhập riêng → dùng lại khoá LLM OpenRouter (cùng origin openrouter.ai)');
  fs.rmSync(path.join(lrHome, 'credentials.json'));
  K.saveAiKey(KEY);

  // ===== B. hàm thuần =====
  ok(JSON.stringify(S.placeShots(30, 2, 5)) === JSON.stringify([6.66, 18.33]) && JSON.stringify(S.placeShots(10, 2, 4)) === JSON.stringify([0.66, 5.33]), 'B1: rải đều, khoảng cảnh code bằng nhau (30s/2×5s → 6.66s, 18.33s; 10s/2×4s không chồng)', JSON.stringify([S.placeShots(30, 2, 5), S.placeShots(10, 2, 4)]));
  ok((await err(() => S.placeShots(6, 3, 8)))?.code === 'too_long', 'B2: tổng cú dài hơn 4/5 video → từ chối');
  ok((await err(() => S.placeShots(30, 2, 5, [3, 5])))?.code === 'overlap', 'B3: mốc chồng nhau → từ chối');
  ok(S.videoPrice({ duration_seconds_without_audio: 0.03, duration_seconds_without_audio_1080p: 0.05 }, { resolution: '1080p' }).perSecond === 0.05
    && S.videoPrice({ duration_seconds_without_audio: 0.03 }, { resolution: '1080p' }).perSecond === 0.03
    && S.videoPrice({ completion_tokens: 0.000004 }, {}) === null, 'B4: chọn SKU giá đúng độ phân giải, giá theo token → không báo giá');

  ok(S.isBlockedIp('10.1.2.3') && S.isBlockedIp('192.168.0.1') && S.isBlockedIp('169.254.169.254') && S.isBlockedIp('100.64.0.1') && S.isBlockedIp('127.0.0.1')
    && S.isBlockedIp('::1') && S.isBlockedIp('fd00::1') && S.isBlockedIp('fe80::1') && S.isBlockedIp('::ffff:10.0.0.1') && S.isBlockedIp('2002:7f00:1::') && S.isBlockedIp('2001:0:1::1')
    && !S.isBlockedIp('8.8.8.8') && !S.isBlockedIp('2606:4700::1111'), 'B5: bảng IP nội bộ (v4, v6, mapped, 6to4, Teredo) bị chặn, IP công khai cho qua');
  const dlf = path.join(tmp, 'dl.bin');
  ok((await err(() => S.download('https://10.0.0.5/x.mp4', dlf, null)))?.code === 'blocked_ip', 'B6: link kết quả là IP nội bộ → chặn, không kết nối');
  delete process.env.LUMREELS_OPENROUTER_ORIGIN; // giả bản thật: localhost phân giải ra 127.0.0.1 phải bị chặn
  ok((await err(() => S.download('https://localhost:1/x.mp4', dlf, null)))?.code === 'blocked_ip', 'B7: tên miền phân giải ra IP nội bộ (localhost → 127.0.0.1) → chặn sau phân giải');
  ok((await err(() => S.download(MOCK + '/x.mp4', dlf, null)))?.code === 'bad_url', 'B8: bản thật không tải http (kể cả loopback)');
  process.env.LUMREELS_OPENROUTER_ORIGIN = MOCK;
  ok((await err(() => S.download(MOCK + '/big', dlf, null, { maxBytes: 1024 * 1024 })))?.code === 'too_big' && !fs.existsSync(dlf), 'B9: luồng không Content-Length vượt trần → dừng đọc, không ghi file');

  // ===== C. báo giá → xác nhận → tải → chèn (clip) =====
  for (const [o, code, name] of [
    [{ model: 'acme/no-dur', durS: 0.4 }, 'bad_duration', 'durS 0.4'], [{ model: 'acme/no-dur', durS: -5 }, 'bad_duration', 'durS -5'], [{ model: 'acme/no-dur', durS: 31 }, 'bad_duration', 'durS 31'],
    [{ model: 'acme/no-dur', durS: 'abc' }, 'bad_duration', 'durS chữ'], [{ model: 'acme/no-dur', count: 0 }, 'bad_count', 'count 0'], [{ model: 'acme/no-dur', count: 4 }, 'bad_count', 'count 4'],
    [{ model: 'acme/no-dur', count: 1.5 }, 'bad_count', 'count 1.5'], [{ model: 'acme/free', durS: 4 }, 'zero_price', 'model giá $0'],
  ]) ok((await err(() => S.quoteShots(job1, { count: 1, ...o })))?.code === code, `C0: báo giá từ chối ${name} (${code})`);

  ok((await err(() => S.quoteShots(job1, { model: 'bytedance/seedance-2.5', count: 1 })))?.code === 'no_price', 'C1: model giá theo token → không báo giá, không chạy');
  ok((await err(() => S.quoteShots(job1, { model: 'acme/not-there', count: 1 })))?.code === 'bad_model', 'C2: model không có trong danh sách → từ chối');
  ok((await err(() => S.quoteShots(job1, { model: 'google/veo-3.1-lite', count: 3, durS: 8 })))?.code === 'too_long', 'C3: 3 cú × 8s trên video 6s → từ chối');
  // video 6s, 1 cú 2s → model chỉ có 4/6/8 → làm tròn lên 4s: 1 × 4 × 0.03 = 0.12
  const q = await S.quoteShots(job1, { model: 'google/veo-3.1-lite', count: 1, durS: 2, prompt: 'slow push-in' });
  ok(q.totalUsd === 0.12 && q.durS === 4 && q.formula === '1 × 4s × $0.03/s' && !q.overCap && q.status === 'pending', 'C4: báo giá theo model: 1 × 4s × $0.03 = $0.12 (độ dài làm tròn theo model)', JSON.stringify(q));
  ok(posts('/api/v1/videos') === 0, 'C5: báo giá không gọi API trả phí (0 POST /videos)');
  ok((await err(() => S.confirmShots(job1, { quoteId: q.id, totalUsd: 0.05 })))?.code === 'amount_mismatch', 'C6: xác nhận sai số tiền → từ chối');
  { // báo giá bị sửa thành $0 / âm (file quote.json) → xác nhận từ chối
    const qf0 = path.join(JOBS, job1, 'ai', 'quote.json'); const orig = fs.readFileSync(qf0, 'utf8');
    for (const tot of [0, -0.75]) {
      fs.writeFileSync(qf0, JSON.stringify({ ...JSON.parse(orig), totalUsd: tot }));
      ok((await err(() => S.confirmShots(job1, { quoteId: q.id, totalUsd: tot })))?.code === 'bad_amount', `C6b: xác nhận báo giá $${tot} → từ chối`);
    }
    fs.writeFileSync(qf0, orig);
  }
  ok((await err(() => S.confirmShots(job1, { quoteId: 'deadbeef0000', totalUsd: 0.12 })))?.code === 'stale_quote', 'C7: xác nhận mã báo giá cũ → từ chối');
  ok(posts('/api/v1/videos') === 0, 'C8: các lần từ chối không gửi POST nào');
  const c = S.confirmShots(job1, { quoteId: q.id, totalUsd: 0.12 });
  ok((await err(() => S.quoteShots(job1, { model: 'google/veo-3.1-lite', count: 1 })))?.code === 'busy', 'C9: đang chạy → không báo giá chồng');
  const st = await c.done;
  ok(st.status === 'done' && st.actualUsd === 0.18 && st.overQuote === true, 'C10: chạy xong, ghi giá thực OpenRouter tính ($0.18), đánh dấu tính cao hơn báo giá > 20%', JSON.stringify(st));
  const vpost = seen.find((s) => s.method === 'POST' && s.path === '/api/v1/videos');
  ok(posts('/api/v1/videos') === 1 && vpost.body.frame_images?.[0]?.frame_type === 'first_frame' && /^data:image\/jpeg;base64,/.test(vpost.body.frame_images[0].image_url.url)
    && vpost.body.duration === 4 && vpost.body.aspect_ratio === '9:16' && vpost.body.generate_audio === false && vpost.body.prompt === 'slow push-in', 'C11: 1 POST /videos, khung đầu = ảnh chụp cảnh (data URL), 4s, 9:16, không audio');
  const aiMp4 = path.join(JOBS, job1, 'ai.mp4');
  ok(fs.existsSync(aiMp4) && Math.abs(dur(aiMp4) - 6) < 0.15, 'C12: có ai.mp4, độ dài giữ nguyên 6s', String(dur(aiMp4)));
  const sj = JSON.parse(streams(aiMp4));
  ok(sj.streams.some((s) => s.codec_type === 'audio') && sj.streams.some((s) => s.width === 180 && s.height === 320), 'C13: ai.mp4 giữ tiếng gốc + đúng khung 180×320');
  const shotStart = q.shots[0].startS; // rải đều: (6/2 - 2) = 1s → cú 1s..5s
  const [r1, g1, b1] = colorAt(aiMp4, shotStart + 2);
  ok(r1 > 200 && g1 < 60 && b1 < 60, `C14: giữa cú AI (giây ${shotStart + 2}) là clip AI (đỏ)`, `${r1},${g1},${b1}`);
  const [r0, g0, b0] = colorAt(aiMp4, 0.2); const [ro, go, bo] = colorAt(path.join(JOBS, job1, 'out.mp4'), 0.2);
  ok(Math.abs(r0 - ro) < 25 && Math.abs(g0 - go) < 25 && Math.abs(b0 - bo) < 25, 'C15: ngoài cú AI giữ nguyên cảnh code', `${r0},${g0},${b0} vs ${ro},${go},${bo}`);
  ok(fs.existsSync(path.join(JOBS, job1, 'out.mp4')), 'C16: out.mp4 gốc vẫn còn');
  const meta = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format_tags=comment', '-of', 'csv=p=0', aiMp4], { encoding: 'utf8', windowsHide: true }).stdout;
  ok(/AI-generated/.test(meta), 'C17: metadata ghi "Contains AI-generated shots"', meta);
  ok(seen.filter((s) => s.path !== '/big').every((s) => s.auth === `Bearer ${KEY}`) && evilSeen.length === 0, 'C18: mọi request có khoá đều tới server OpenRouter (giả), host lạ không nhận gì');
  ok((await err(() => S.confirmShots(job1, { quoteId: q.id, totalUsd: 0.12 })))?.code === 'used_quote', 'C19: chạy lại cùng báo giá → từ chối (không trừ tiền 2 lần)');
  ok(S.spentUsd(job1) === 0.18, 'C20: sổ chi lấy số lớn hơn giữa báo giá và thực tính ($0.18)', String(S.spentUsd(job1)));

  // ===== D. trần chi + hết hạn =====
  S.saveSettings({ capUsd: 0.25 });
  const q2 = await S.quoteShots(job1, { model: 'google/veo-3.1-lite', count: 1, durS: 4 });
  ok(q2.overCap === true && q2.spentUsd === 0.18, 'D1: đã chi $0.18 + $0.12 > trần $0.25 → báo giá đánh dấu vượt trần');
  const before = posts('/api/v1/videos');
  ok((await err(() => S.confirmShots(job1, { quoteId: q2.id, totalUsd: q2.totalUsd })))?.code === 'over_cap' && posts('/api/v1/videos') === before, 'D2: xác nhận khi vượt trần → từ chối, không POST');
  S.saveSettings({ capUsd: 5 });
  ok((await err(() => S.saveSettings({ capUsd: 500 })))?.code === 'bad_cap', 'D3: trần > $20 → từ chối');
  const q3 = await S.quoteShots(job1, { model: 'google/veo-3.1-lite', count: 1, durS: 4 });
  const qf = path.join(JOBS, job1, 'ai', 'quote.json');
  fs.writeFileSync(qf, JSON.stringify({ ...JSON.parse(fs.readFileSync(qf, 'utf8')), expiresAt: new Date(Date.now() - 1000).toISOString() }));
  ok((await err(() => S.confirmShots(job1, { quoteId: q3.id, totalUsd: q3.totalUsd })))?.code === 'expired', 'D4: báo giá quá 15 phút → từ chối');

  // ===== E. an toàn khi tải + lỗi phía OpenRouter =====
  mode.content = 'foreign';
  const job2 = makeJob('e');
  const qe = await S.quoteShots(job2, { model: 'google/veo-3.1-lite', count: 1, durS: 4 });
  const se = await S.confirmShots(job2, { quoteId: qe.id, totalUsd: qe.totalUsd }).done;
  ok(evilSeen.length === 1 && evilSeen[0].auth === null, 'E1: link kết quả ở host khác → tải KHÔNG kèm khoá', JSON.stringify(evilSeen));
  ok(se.status === 'done', 'E2: (host khác vẫn tải được file, không có khoá)', JSON.stringify(se));
  mode.content = 'redirect';
  const qr = await S.quoteShots(job2, { model: 'google/veo-3.1-lite', count: 1, durS: 4 });
  await S.confirmShots(job2, { quoteId: qr.id, totalUsd: qr.totalUsd }).done;
  ok(evilSeen.length === 2 && evilSeen[1].auth === null && evilSeen[1].url.startsWith('/signed'), 'E3: /content chuyển hướng 302 sang host khác → đi tiếp KHÔNG kèm khoá');
  mode.content = 'ok'; mode.remote = 'failed';
  const n0 = posts('/api/v1/videos');
  const job2b = makeJob('e2', 12);
  const qx = await S.quoteShots(job2b, { model: 'google/veo-3.1-lite', count: 2, durS: 2 });
  const sx = await S.confirmShots(job2b, { quoteId: qx.id, totalUsd: qx.totalUsd }).done;
  ok(sx.status === 'error' && posts('/api/v1/videos') === n0 + 1, 'E4: OpenRouter báo failed → dừng, KHÔNG tự thử lại, không gửi cú thứ 2', `${sx.status} posts ${posts('/api/v1/videos') - n0}`);
  ok(!leaks(sx.error) && /failed/.test(sx.error), 'E5: câu lỗi không chứa khoá (dù OpenRouter dội lại khoá)', sx.error);
  ok(sx.refundedUsd === qx.perShotUsd && S.spentUsd(job2b) === qx.perShotUsd, 'E6: cú 2 chưa gửi → hoàn phần giữ chỗ của nó vào trần chi', JSON.stringify({ r: sx.refundedUsd, s: S.spentUsd(job2b) }));
  mode.remote = 'completed';
  mode.post = 402; // hết tiền: POST bị từ chối rõ ràng → chưa bị tính
  const sp0 = S.spentUsd(job2b);
  const qp = await S.quoteShots(job2b, { model: 'google/veo-3.1-lite', count: 2, durS: 2 });
  const spp = await S.confirmShots(job2b, { quoteId: qp.id, totalUsd: qp.totalUsd }).done;
  ok(spp.status === 'error' && /402/.test(spp.error) && spp.refundedUsd === qp.totalUsd && S.spentUsd(job2b) === sp0, 'E7: POST bị từ chối (402) → hoàn đủ giữ chỗ, trần chi không bị ăn', JSON.stringify({ e: spp.error, r: spp.refundedUsd, before: sp0, after: S.spentUsd(job2b) }));
  mode.post = 504; // cổng hết giờ: OpenRouter có thể đã nhận job → coi như đã tính, KHÔNG hoàn cú đã gửi
  const sg0 = S.spentUsd(job2b);
  const qg = await S.quoteShots(job2b, { model: 'google/veo-3.1-lite', count: 2, durS: 2 });
  const sg = await S.confirmShots(job2b, { quoteId: qg.id, totalUsd: qg.totalUsd }).done;
  ok(sg.status === 'error' && /504/.test(sg.error) && sg.refundedUsd === qg.perShotUsd && Math.abs(S.spentUsd(job2b) - (sg0 + qg.perShotUsd)) < 1e-9, 'E7b: POST lỗi 504 → cú đã gửi giữ nguyên trong trần chi, chỉ hoàn cú chưa gửi', JSON.stringify({ e: sg.error, r: sg.refundedUsd, before: sg0, after: S.spentUsd(job2b) }));
  const A = await import('../../generator/ai-shots.mjs');
  const mk = (st) => new A.AiShotError('x', 'api_' + st, 502);
  ok([400, 401, 402, 403, 404, 422, 429].every((st) => A.surelyNotCharged(mk(st))) && [301, 302, 500, 502, 503, 504, 408, 409].every((st) => !A.surelyNotCharged(mk(st))) && !A.surelyNotCharged(new Error('ECONNRESET')), 'E7c: chỉ 400/401/402/403/404/422/429 mới chắc chưa tính; 3xx/5xx/khác coi như đã tính');
  mode.post = 202;

  // ===== F. ảnh AI =====
  const job3 = makeJob('f');
  ok((await err(() => S.quoteShots(job3, { kind: 'image', model: 'acme/token-img', count: 1 })))?.code === 'no_price', 'F1: model ảnh giá theo token → không báo giá');
  const qi = await S.quoteShots(job3, { kind: 'image', model: 'google/nano-banana', count: 1, durS: 3 });
  ok(qi.totalUsd === 0.04 && qi.unit.kind === 'image', 'F2: ảnh: 1 × $0.04/ảnh (bỏ qua bậc 4k)', JSON.stringify(qi));
  const si = await S.confirmShots(job3, { quoteId: qi.id, totalUsd: qi.totalUsd }).done;
  const ipost = seen.find((s) => s.method === 'POST' && s.path === '/api/v1/images');
  ok(si.status === 'done' && /^data:image\/jpeg;base64,/.test(ipost?.body?.input_references?.[0]?.image_url?.url || ''), 'F3: ảnh AI dùng ảnh chụp cảnh làm tham chiếu, chạy xong');
  const aiImg = path.join(JOBS, job3, 'ai.mp4');
  const [ri, gi, bi] = colorAt(aiImg, qi.shots[0].startS + 1.5);
  ok(Math.abs(dur(aiImg) - 6) < 0.15 && gi > 200 && ri < 60 && bi < 60, 'F4: ảnh AI (xanh lá) được chèn đúng đoạn, video vẫn 6s', `${ri},${gi},${bi} ${dur(aiImg)}`);

  // ===== G. không file nào trong job chứa khoá =====
  const scan = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? scan(path.join(d, e.name)) : /\.(json|txt|md)$/.test(e.name) ? [path.join(d, e.name)] : []));
  const files = made.flatMap(scan);
  ok(files.length > 5 && files.every((f) => !leaks(fs.readFileSync(f, 'utf8'))), `G1: ${files.length} file job (log, quote, run, spend) không chứa khoá`);

  // server tắt giữa chừng: run.json còn "running" mà không ai chạy → báo bị ngắt, không treo
  const rf = path.join(JOBS, job3, 'ai', 'run.json');
  fs.writeFileSync(rf, JSON.stringify({ ...JSON.parse(fs.readFileSync(rf, 'utf8')), status: 'running' }));
  const stI = S.shotsState(job3);
  ok(stI.run.status === 'interrupted' && /ngắt/.test(stI.run.error) && !stI.busy, 'G2: lượt chạy dở khi server tắt → "interrupted", không tự chạy lại');

  // ===== H. REST qua server LumReels thật =====
  const job4 = makeJob('h');
  const env = { ...process.env, PORT: String(PORT), LUMREELS_HOME: path.join(tmp, 'srv-home'), LUMREELS_SKIP_UPDATE: '1', ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: '', LUMREELS_OPENROUTER_ORIGIN: MOCK, LUMREELS_AI_POLL_MS: '40', VIDEOAI_MODE: 'manual' };
  const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'server.mjs')], { env, windowsHide: true });
  let srvOut = '';
  srv.stdout.on('data', (d) => { srvOut += d; }); srv.stderr.on('data', (d) => { srvOut += d; });
  const base = `http://127.0.0.1:${PORT}`;
  for (let i = 0; i < 720 && !/LumReels: http/.test(srvOut); i++) await sleep(250);
  if (!/LumReels: http/.test(srvOut)) console.log("server chưa lên:", srvOut.slice(-500));
  const H = { 'content-type': 'application/json', origin: base };
  const call = async (method, p, body, headers = H) => { const r = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* */ } return { status: r.status, j, t }; };
  try {
    ok((await call('POST', '/api/ai-shots/key', { key: KEY }, { 'content-type': 'application/json', origin: 'https://evil.example' })).status === 403, 'H1: Origin lạ → 403, không lưu khoá');
    ok((await call('GET', '/api/ai-shots/key', null, { 'sec-fetch-site': 'cross-site' })).status === 403, 'H2: GET từ trang lạ (Sec-Fetch-Site cross-site) → 403');
    const bk = await call('POST', '/api/ai-shots/key', { key: 'sk-or-v1-WRONGkey000000000000000000000000000000' });
    const gk0 = await call('GET', '/api/ai-shots/key');
    ok(bk.status === 400 && bk.j.code === 'invalid_key' && gk0.j.saved === false, 'H3a: khoá sai → OpenRouter (giả) trả 401 → báo ngay, KHÔNG lưu', bk.t);
    await sleep(1100); // giới hạn 1 lần/giây cho thao tác khoá
    const sk = await call('POST', '/api/ai-shots/key', { key: KEY });
    ok(sk.status === 200 && sk.j.saved && sk.j.verified === true && sk.j.hint === '…' + KEY.slice(-4) && !leaks(sk.t), 'H3: POST khoá → kiểm với OpenRouter rồi lưu (verified), response chỉ có 4 ký tự cuối', sk.t);
    const gk = await call('GET', '/api/ai-shots/key');
    ok(gk.j?.saved === true && !leaks(gk.t), 'H4: GET khoá không trả khoá');
    const md = await call('GET', '/api/ai-shots/models?kind=video');
    ok(md.status === 200 && md.j.models.length === 4 && md.j.models.find((m) => m.id === 'google/veo-3.1-lite').perSecond720 === 0.03 && !md.j.models.some((m) => m.id === '../evil'), 'H5: danh sách model có giá $/giây, bỏ id lạ', md.t.slice(0, 300));
    const hq = await call('POST', `/api/jobs/${job4}/ai-shots/quote`, { kind: 'video', model: 'google/veo-3.1-lite', count: 1, durS: 4, resolution: '720p' });
    ok(hq.status === 200 && hq.j.totalUsd === 0.12, 'H6: REST báo giá $0.12', hq.t.slice(0, 300));
    const bad = await call('POST', `/api/jobs/${job4}/ai-shots/confirm`, { quoteId: hq.j.id, totalUsd: 0.01 });
    ok(bad.status === 409 && bad.j.code === 'amount_mismatch', 'H7: REST xác nhận sai số tiền → 409');
    const hc = await call('POST', `/api/jobs/${job4}/ai-shots/confirm`, { quoteId: hq.j.id, totalUsd: hq.j.totalUsd });
    ok(hc.status === 202 && hc.j.started, 'H8: REST xác nhận → 202 chạy nền');
    let state = null;
    for (let i = 0; i < 120; i++) { state = (await call('GET', `/api/jobs/${job4}/ai-shots`)).j; if (state?.run && state.run.status !== 'running') break; await sleep(250); }
    ok(state?.run?.status === 'done' && state.output === `/jobs/${job4}/ai.mp4`, 'H9: trạng thái done + link ai.mp4', JSON.stringify(state?.run));
    const vf = await fetch(base + state.output);
    ok(vf.status === 200 && vf.headers.get('content-type') === 'video/mp4' && (await vf.arrayBuffer()).byteLength > 1000, 'H10: tải được /jobs/<id>/ai.mp4');
    ok((await call('POST', '/api/ai-shots/settings', { capUsd: 999 })).status === 400 && (await call('POST', '/api/ai-shots/settings', { capUsd: 2 })).j.capUsd === 2, 'H11: lưu trần chi (chặn > $20)');
    const dk = await call('DELETE', '/api/ai-shots/key');
    ok(dk.j?.removed === true && dk.j.saved === false, 'H12: xoá khoá');
    ok(!leaks(srvOut), 'H13: log server không chứa khoá');
  } finally { srv.kill(); await sleep(300); }
} catch (e) {
  fail++; console.log('FAIL lỗi bất ngờ:', e.stack || e.message);
} finally {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
  mock.close(); evil.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* bỏ qua */ }
}
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
