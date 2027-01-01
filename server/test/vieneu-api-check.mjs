#!/usr/bin/env node
// Kiểm giọng VieNeu API (engine/audio/vieneu-api.mjs) với máy chủ giả trên 127.0.0.1, không gọi mạng, không tốn token.
//   node server/test/vieneu-api-check.mjs      (cần ffmpeg)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumreels-vnapi-'));
const KEY = 'vn_sk_GOODcheck0000000000000000ok77', BAD = 'vn_sk_BADcheck00000000000000000zz11';
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };

// WAV 0,5 s 440 Hz, 48 kHz mono
const n = 24000, wav = Buffer.alloc(44 + n * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(48000, 24); wav.writeUInt32LE(96000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(i * 2 * Math.PI * 440 / 48000)), 44 + i * 2);

let script = []; const calls = [];
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
    calls.push({ url: req.url, auth: req.headers.authorization, body: b ? JSON.parse(b) : null });
    const json = (s, j, h = {}) => { res.writeHead(s, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(j)); };
    if (req.headers.authorization !== 'Bearer ' + KEY) return json(401, { message: 'bad key ' + req.headers.authorization });
    if (req.url.endsWith('/balance')) return json(200, { remaining: 1000 });
    const s = script.shift();
    if (s) return json(s.status, s.body || {}, s.headers);
    res.writeHead(200, { 'content-type': 'audio/wav' }); res.end(wav);
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
process.env.LUMREELS_HOME = path.join(tmp, 'home');
process.env.VIENEU_BASE_URL = `http://127.0.0.1:${mock.address().port}/api/v1`;
delete process.env.VIENEU_API_KEY;

const A = await import('../../engine/audio/vieneu-api.mjs');
const U = await import('../../generator/user-key.mjs');
const P = await import('../../engine/audio/prefs.mjs');
const { synthVoice } = await import('../../engine/audio/voice.mjs');
const speech = () => calls.filter((c) => c.url.endsWith('/audio/speech'));
const apiVoices = () => P.audioOptions().voices.filter((v) => v.engine === 'vieneu-api');
const dir = path.join(tmp, 'w'), quiet = () => {};
const say = (text, o = {}) => synthVoice([{ t: 0, text }], dir, { engine: 'vieneu-api', voice: 'vnapi:thuy-chi', log: quiet, fallback: false, ...o });
const err = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

ok(apiVoices().length === 0, 'chưa có khoá: không hiện giọng VieNeu API');
ok(/chưa có khoá/.test(await err(say('Xin chào'))) && speech().length === 0, 'chưa có khoá: báo rõ, không gọi mạng');

ok((await A.checkVieneuKey(KEY)).valid === true && (await A.checkVieneuKey(BAD)).valid === false, 'kiểm khoá qua /balance: đúng / sai');
U.saveVieneuKey(KEY, A.vieneuOrigin());
ok(A.vieneuApiInfo().source === 'app' && !JSON.stringify(A.vieneuApiInfo()).includes(KEY), 'lưu khoá: UI chỉ thấy 4 ký tự cuối');
ok(apiVoices().length === A.VIENEU_API_VOICES.length, 'có khoá: hiện giọng VieNeu API');

const [r] = await say('Giảm 20% hôm nay');
ok(fs.existsSync(r.file) && r.dur > 0.4 && r.dur < 0.7, 'đọc ra WAV đúng độ dài', JSON.stringify(r));
ok(speech().length === 1 && speech()[0].body.voice === 'thuy-chi' && speech()[0].body.model === 'vieneu-v4' && /phần trăm/.test(speech()[0].body.input) && speech()[0].auth === 'Bearer ' + KEY, 'yêu cầu gửi đi đúng', JSON.stringify(speech()[0]?.body));
await say('Giảm 20% hôm nay');
ok(speech().length === 1, 'câu đã đọc lấy từ cache, không tính tiền lần nữa');

script = [{ status: 429, headers: { 'retry-after': '1' } }, { status: 503, headers: { 'retry-after': '1' } }];
ok(!(await err(say('Câu bận'))) && speech().length === 4, 'máy chủ bận: chờ rồi thử lại');
script = [{ status: 429, headers: { 'retry-after': '3600' }, body: { error: { message: 'Hết hạn mức ngày' } } }];
ok(/429.*Hết hạn mức ngày/.test(await err(say('Câu hết hạn mức'))) && speech().length === 5, 'hết hạn mức: báo luôn, không thử lại');
script = [{ status: 403, body: { message: ['Hết token', KEY] } }];
const e403 = await err(say('Câu hết token'));
ok(/403.*Hết token/.test(e403) && !e403.includes(KEY), 'câu lỗi không chứa khoá', e403);

// dự phòng edge-tts: giả bằng file đã có sẵn trong cache để không gọi mạng
const crypto = await import('node:crypto');
const h = crypto.createHash('sha1').update('vieneu-api|vnapi:thuy-chi|Câu dự phòng').digest('hex').slice(0, 12);
fs.writeFileSync(path.join(dir, `voice-edge-${h}.wav`), wav);
script = [{ status: 403, body: { message: 'Hết token' } }];
const warns = [];
const [fb] = await say('Câu dự phòng', { fallback: true, warn: (m) => warns.push(m) });
ok(/voice-edge-/.test(fb.file) && warns.length === 1 && /edge-tts/.test(warns[0]), 'API lỗi: dùng edge-tts kèm cảnh báo', JSON.stringify(warns));
const [again] = await say('Câu dự phòng', { fallback: true });
ok(!/voice-edge-/.test(again.file), 'lần sau gọi lại API, không kẹt ở giọng dự phòng');

ok(P.normalizeAudioPrefs({ voice: 'vnapi:clone_ab12' }).voice === 'vnapi:clone_ab12', 'nhận id ngoài danh sách');
ok(/không có/.test(await err((async () => P.normalizeAudioPrefs({ voice: 'vnapi:../x' }))())), 'id lạ bị chặn');
const spec = { music: null, sfx: [], voice: { speaker: 'vnapi:thuy-chi', engine: 'vieneu-api', lines: [{ t: 0, text: 'a' }] } };
const auto = P.applyAudioPrefs(spec, { voice: 'auto' });
ok(!auto.voice.speaker && !auto.voice.engine && auto.voice.lines.length === 1, 'cảnh tự ghi giọng API mà người dùng để "auto": không dùng giọng tính tiền');
ok(P.applyAudioPrefs(spec, { voice: 'vnapi:tuan-huy' }).voice.engine === 'vieneu-api', 'người dùng tự chọn: dùng');

process.env.VIENEU_BASE_URL = 'https://khac.example/api/v1';
ok(A.vieneuApiInfo().present === false, 'đổi máy chủ: khoá cũ không được gửi đi');
process.env.VIENEU_BASE_URL = 'http://khac.example/api/v1';
ok(A.vieneuBaseURL() === null, 'http:// ra ngoài máy bị chặn');

mock.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${fail ? 'FAIL' : 'tất cả PASS'}: ${pass} đạt, ${fail} hỏng`);
process.exit(fail ? 1 : 0);
