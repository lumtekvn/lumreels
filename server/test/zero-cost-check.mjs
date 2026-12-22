#!/usr/bin/env node
// Kiểm "Video 0 đồng, không cần AI" (generator/starters.mjs + chế độ starter trong jobs.mjs) và màn chọn đường AI miễn phí:
//   - gói cảnh starters/: đủ file, chữ mẫu vi/en nằm trong giới hạn, mốc thời gian + audio.json khớp nhau
//   - chữ người dùng không thành code: thẻ script, http://, Math.random(, eval( … đều bị viết \uXXXX, cảnh vẫn qua lintScene
//   - createJob({ mode: 'starter' }): ghi sẵn scene/index.html + audio.json, không cần AI; sai khung/lô/chữ dài → lỗi rõ
//   - server riêng (cổng 4413, LUMREELS_HOME tạm, KHÔNG khoá, KHÔNG thấy Claude Code): /api/doctor có renderOk
//     (dựng được dù thiếu AI), /api/starters, ảnh thẻ, /api/doctor/free đúng dạng, POST /api/jobs { starter } tạo được job
//   - giao diện: starter-panel.js nạp trong index.html, đủ chữ VI + EN; dòng Ollama hết chữ "sắp có"
//   node server/test/zero-cost-check.mjs            (không render, khoảng 15 giây)
//   node server/test/zero-cost-check.mjs --render   (thêm: dựng thật 1 video qua server mới tinh, chờ ra MP4)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 4413;
const RENDER = process.argv.includes('--render');
let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumreels-zero-'));
const lrHome = path.join(tmp, 'lumreels');
process.env.LUMREELS_HOME = lrHome;
process.env.ANTHROPIC_API_KEY = '';
process.env.ANTHROPIC_BASE_URL = '';
const made = []; // job tạo trong test → xoá cuối

const S = await import('../../generator/starters.mjs');
const J = await import('../../generator/jobs.mjs');
const { lintScene } = await import('../../engine/lib.mjs');

// ---- 1. gói cảnh ----
const list = S.loadStarters();
ok(list.length >= 3 && ['chat', 'terminal', 'poster'].every((id) => list.some((s) => s.id === id)), 'có đủ 3 cảnh dựng sẵn chat/terminal/poster', list.map((s) => s.id).join(','));
const L = S.STARTER_LIMITS;
for (const s of list) {
  const files = ['index.html', 'thumb.webp'].every((f) => fs.existsSync(path.join(S.STARTERS_DIR, s.id, f)));
  ok(files, `${s.id}: có index.html + thumb.webp`);
  ok(!!J.templateName(s.templateId), `${s.id}: mẫu gốc ${s.templateId} có thật (dùng cho tên, ảnh, nhạc dự phòng)`);
  for (const lg of ['vi', 'en']) {
    const d = s.defaults[lg];
    const fine = d && d.title && [...d.title].length <= L.title && d.lines.length >= 1 && d.lines.length <= L.lines && d.lines.every((x) => [...x].length <= L.line) && [...d.cta].length <= L.cta;
    ok(fine, `${s.id}: chữ mẫu ${lg} nằm trong giới hạn`);
    ok(!!(s.name[lg] && s.blurb[lg] && s.labels[lg]?.title && s.labels[lg]?.lines && s.labels[lg]?.cta), `${s.id}: tên/mô tả/nhãn ô có bản ${lg}`);
  }
  for (const n of [1, 2, 3, 4]) {
    const tm = S.starterTimes(s, n);
    const inc = tm.lines.every((t, i) => i === 0 || t > tm.lines[i - 1]);
    ok(inc && tm.title < tm.lines[0] && tm.lines.at(-1) < tm.cta - 0.5 && tm.cta < s.durationS - 1.5, `${s.id}: mốc thời gian hợp lệ với ${n} dòng`, JSON.stringify(tm));
  }
  const b = S.buildStarterScene(s.id, {}, 'vi');
  const a = b.audio;
  const sorted = a.sfx.every((x, i) => i === 0 || x.t >= a.sfx[i - 1].t);
  ok(a.music?.style === s.music && a.voice === null && a.sfx.length >= 4 && sorted && a.sfx.every((x) => x.t >= 0 && x.t < s.durationS), `${s.id}: audio.json có nhạc ${s.music}, ${a.sfx.length} tiếng động đúng mốc, không lời đọc`);
  ok(a.sfx.some((x) => x.t === b.times.cta) && b.times.lines.every((t) => a.sfx.some((x) => x.t === t)), `${s.id}: mỗi dòng + câu chốt có tiếng động đúng giây xuất hiện`);
}
for (const s of list) {
  const e = S.buildStarterScene(s.id, { title: 'X', lines: ['a'], cta: '   ' }, 'vi');
  ok(e.fields.cta === s.defaults.vi.cta, `${s.id}: câu chốt trống → dùng câu mẫu (khung cuối không trống)`, e.fields.cta);
}
// UI: không còn xưng mày/tao trong chữ giao diện; mô tả tool MCP make_video_free chỉ tiếng Anh
{
  const i18n = fs.readFileSync(path.join(ROOT, 'server/public/i18n.js'), 'utf8');
  ok(!/[\s(](mày|tao)[\s).,]/i.test(i18n), 'i18n.js không còn chữ "mày"/"tao"');
  const css = fs.readFileSync(path.join(ROOT, 'server/public/starter-panel.css'), 'utf8');
  ok(!/white-space:\s*nowrap/.test(css), 'starter-panel.css không còn white-space: nowrap (tránh cuộn ngang ở 375px)');
  const mcp = fs.readFileSync(path.join(ROOT, 'mcp/server.mjs'), 'utf8');
  const blk = mcp.slice(mcp.indexOf("registerTool('make_video_free'"), mcp.indexOf('async ({ starterId'));
  ok(blk.length > 50 && !/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏốồổỗộớờởỡợụủứừửữựđơưăâêô]/i.test(blk), 'make_video_free: mô tả MCP chỉ tiếng Anh');
}

// ---- 2. chữ người dùng không thành code ----
const EVIL = ['</script><script>alert(1)</script>', 'xem https://evil.example/x.js', 'Math.random() + eval(1)', '<img src=x onerror=alert(1)>'];
for (const s of list) {
  const b = S.buildStarterScene(s.id, { title: EVIL[0], lines: EVIL.slice(1), cta: 'file:///C:/x' }, 'vi');
  const dir = path.join(tmp, 'lint', s.id); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), b.html);
  const lint = lintScene(dir, { restricted: true, expect: { width: 1080, height: 1920 } });
  const raw = ['alert(1)', 'evil.example', 'Math.random()', 'onerror', 'file:///'].filter((x) => b.html.includes(x));
  ok(!raw.length, `${s.id}: chữ độc không xuất hiện thô trong HTML`, raw.join(', '));
  ok(lint.errors.length === 0, `${s.id}: cảnh có chữ độc vẫn qua lintScene (cả chế độ khoá)`, lint.errors.join(' | '));
  const m = /<script id="lr-data" type="application\/json">([\s\S]*?)<\/script>/.exec(b.html);
  let back = null; try { back = JSON.parse(m[1]); } catch { /* sai */ }
  ok(back && back.title === EVIL[0] && back.lines[2] === EVIL[3] && back.cta === 'file:///C:/x', `${s.id}: dữ liệu đọc lại đúng nguyên chữ người dùng`);
  ok((b.html.match(/<\/script>/g) || []).length === (fs.readFileSync(path.join(S.STARTERS_DIR, s.id, 'index.html'), 'utf8').match(/<\/script>/g) || []).length, `${s.id}: không thêm thẻ </script> nào`);
}
ok(S.safeJson('a\u2028b') === '"\\u0061\\u2028\\u0062"', 'safeJson: mọi ký tự thành \\uXXXX (cả U+2028)');

// ---- 3. kiểm chữ ----
const s0 = list[0];
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };
ok(throws(() => S.normalizeFields(s0, { title: 'x'.repeat(L.title + 1) }), /Tiêu đề dài quá/), 'tiêu đề quá dài → lỗi rõ');
ok(throws(() => S.normalizeFields(s0, { lines: ['1', '2', '3', '4', '5'] }), /Tối đa 4 dòng/), '5 dòng → lỗi rõ');
ok(throws(() => S.normalizeFields(s0, { title: '   ' }), /Thiếu tiêu đề/), 'tiêu đề rỗng → lỗi');
ok(throws(() => S.normalizeFields(s0, { lines: ['ok', 'y'.repeat(L.line + 1)] }), /Dòng 2 dài quá/), 'dòng quá dài → báo đúng dòng');
const nf = S.normalizeFields(s0, { title: '  A\u200b\nB  ', lines: 'một\n\n  hai  \n' });
ok(nf.title === 'A B' && nf.lines.join('|') === 'một|hai', 'bỏ ký tự ẩn, dòng trống, khoảng trắng thừa', JSON.stringify(nf));
ok(S.normalizeFields(s0, {}, 'en').title === s0.defaults.en.title, 'ô bỏ trống → chữ mẫu theo ngôn ngữ');
ok(!S.getStarter('../x') && !S.getStarter('constructor') && !S.getStarter(''), 'id cảnh lạ / path traversal → không có');

// ---- 4. job chế độ starter ----
const job = J.createJob({ mode: 'starter', starter: { id: 'terminal', lang: 'en', fields: { title: 'npm i lumreels', lines: ['one', 'two'], cta: 'done' } }, source: 'test', runAt: new Date(Date.now() + 86400000).toISOString() });
made.push(job.id);
const jd = J.jobDir(job.id);
ok(job.mode === 'starter' && job.engine === 'starter' && job.cost === 0 && job.durationS === 10 && job.aspect === '9:16' && job.templateId === '009', 'createJob starter: chế độ starter, 0 đồng, 10 s, 9:16, mẫu 009', JSON.stringify({ mode: job.mode, cost: job.cost }));
ok(fs.existsSync(path.join(jd, 'scene', 'index.html')) && fs.existsSync(path.join(jd, 'scene', 'audio.json')) && fs.existsSync(path.join(jd, 'PROMPT.md')), 'job starter: có sẵn scene/index.html, audio.json, PROMPT.md');
ok(job.status === 'scheduled' && job.starter?.id === 'terminal' && job.content.includes('npm i lumreels'), 'job starter: hẹn giờ được, lưu chữ để sửa lại');
ok(J.resolveMode('starter') === 'starter' && J.MODES.includes('starter'), 'resolveMode(starter) = starter (không rơi về manual/AI)');
ok(/^[\w-]{1,80}$/.test(job.id), 'id job hợp lệ cho jobDir');
ok(throws(() => J.createJob({ mode: 'starter', starter: { id: 'chat' }, aspect: '16:9' }), /chỉ có khung dọc 9:16/), 'starter khung 16:9 → lỗi rõ');
ok(throws(() => J.createJob({ mode: 'starter', starter: { id: 'khong-co' } }), /Không có mẫu dựng sẵn/), 'starter id sai → lỗi rõ');
ok(throws(() => J.validateBatch({ templateIds: ['009'], content: 'x', mode: 'starter' }), /không chạy theo lô/), 'lô + starter → từ chối');
const hasScene = J.createJob({ templateId: '009', content: 'thử', mode: 'manual', source: 'test' });
made.push(hasScene.id);
ok(hasScene.mode === 'manual' && !hasScene.starter, 'job thường không bị ảnh hưởng');

// ---- 5. giao diện tĩnh ----
const idx = fs.readFileSync(path.join(ROOT, 'server', 'public', 'index.html'), 'utf8');
ok(idx.includes('/starter-panel.js') && idx.includes('/starter-panel.css') && idx.indexOf('/starter-panel.js') < idx.indexOf('/doctor-panel.js'), 'index.html nạp starter-panel trước doctor-panel');
function extendKeys(file) {
  const calls = [];
  const sandbox = { window: { I18N: { extend: (vi, en) => calls.push([vi, en]), t: (k) => k, lang: 'vi' }, addEventListener() {} }, document: { createElement: () => ({ append() {}, setAttribute() {}, addEventListener() {}, querySelector: () => ({}), insertAdjacentHTML() {}, classList: { toggle() {} } }), body: { append() {} }, querySelector: () => null, getElementById: () => null }, console };
  try { vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { timeout: 2000 }); } catch { /* chỉ cần lượt extend đầu */ }
  return calls[0] || [{}, {}];
}
for (const f of ['starter-panel.js', 'doctor-panel.js']) {
  const [vi, en] = extendKeys(path.join(ROOT, 'server', 'public', f));
  const kv = Object.keys(vi); const ke = Object.keys(en);
  const miss = kv.filter((k) => !ke.includes(k)).concat(ke.filter((k) => !kv.includes(k)));
  ok(kv.length > 10 && miss.length === 0, `${f}: chữ VI và EN đủ cặp (${kv.length} khoá)`, miss.join(', '));
  if (f === 'doctor-panel.js') {
    ok(!/sắp có/.test(vi['dr.ollama.ok'] + vi['dr.ollama.off']) && !/upcoming/.test(en['dr.ollama.ok'] + en['dr.ollama.off']), 'dòng Ollama hết chữ "sắp có"/"upcoming"');
    ok(['ap.h', 'ap.free.n', 'ap.ol.use', 'ap.or.use', 'dr.sumPart', 'fv.stSub'].every((k) => vi[k] && en[k]), 'có chữ cho 3 đường AI + thẻ video 0 đồng');
  }
}

// ---- 6. server mới tinh: không khoá, không Claude Code ----
const fakeClaude = path.join(tmp, 'claude-gia.cmd');
fs.writeFileSync(fakeClaude, '@echo 1.0.0\r\n');
const env = { ...process.env, PORT: String(PORT), LUMREELS_SKIP_UPDATE: '1', LUMREELS_HOME: lrHome, ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: '',
  // không đổi USERPROFILE/HOME (Chrome của puppeteer lỗi "browser is already running" khi hồ sơ người dùng giả).
  // Claude Code thật bị thay bằng lệnh giả chỉ in số phiên bản → "chưa rõ đăng nhập" = không dùng được (như doctor-check V7).
  CLAUDE_BIN: fakeClaude, LLM_PROVIDER: '', LLM_API_KEY: '' };
const srv = spawn(process.execPath, ['server/server.mjs'], { cwd: ROOT, env, windowsHide: true });
let srvLog = '';
srv.stdout.on('data', (d) => { srvLog += d; });
srv.stderr.on('data', (d) => { srvLog += d; });
const H = { Host: `127.0.0.1:${PORT}` };
function req(method, p, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: { ...H, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers } }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => { const buf = Buffer.concat(chunks); const s = buf.toString('utf8'); let j = null; try { j = JSON.parse(s); } catch { /* không phải JSON */ } resolve({ status: res.statusCode, type: res.headers['content-type'] || '', size: buf.length, text: s, json: j }); });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}
try {
  for (let i = 0; i < 60; i++) { try { if ((await req('GET', '/api/version')).status === 200) break; } catch { /* chưa lên */ } await sleep(500); }
  const d = (await req('GET', '/api/doctor')).json || {};
  const st = (id) => d.items?.find((i) => i.id === id)?.status;
  const machineOk = ['node', 'ffmpeg', 'chrome', 'disk'].every((id) => st(id) !== 'missing');
  ok(typeof d.renderOk === 'boolean' && d.renderOk === machineOk, `/api/doctor: renderOk = Node/ffmpeg/Chrome/ổ đĩa (${d.renderOk})`);
  ok(st('ai') === 'missing' && d.requiredOk === false, 'máy mới không khoá, không Claude Code: AI viết cảnh = thiếu (đúng như trước)', st('ai'));
  ok(d.renderOk === true, 'máy này vẫn dựng được video không AI (renderOk) dù thiếu AI');
  ok(d.starters === list.length, '/api/doctor báo số cảnh dựng sẵn', d.starters);
  const ls = await req('GET', '/api/starters');
  ok(ls.status === 200 && Array.isArray(ls.json) && ls.json.length === list.length && ls.json.every((x) => x.thumb && x.defaults?.vi && x.limits?.lines === L.lines), 'GET /api/starters: đủ cảnh, có ảnh, chữ mẫu, giới hạn');
  const th = await req('GET', '/starter-thumbs/chat.webp');
  ok(th.status === 200 && th.type.startsWith('image/webp') && th.size > 1000, 'ảnh thẻ /starter-thumbs/chat.webp');
  ok((await req('GET', '/starter-thumbs/..%2Fstarters.webp')).status !== 200, 'ảnh thẻ: chặn đường dẫn lạ');
  ok(ls.json.every((x) => x.thumbEn === `/starter-thumbs/${x.id}.en.webp`), 'GET /api/starters: có thumbEn (ảnh thẻ chữ tiếng Anh) cho mọi cảnh');
  const thEn = await req('GET', '/starter-thumbs/poster.en.webp');
  ok(thEn.status === 200 && thEn.type.startsWith('image/webp') && thEn.size > 1000 && thEn.size !== th.size, 'ảnh thẻ EN /starter-thumbs/poster.en.webp phục vụ được');
  ok((await req('GET', '/starter-thumbs/..%2Fposter.en.webp')).status !== 200 && (await req('GET', '/starter-thumbs/nope.en.webp')).status !== 200, 'ảnh thẻ EN: đường dẫn lạ / cảnh không có → không 200');
  const fr = await req('GET', '/api/doctor/free');
  const F = fr.json || {};
  ok(fr.status === 200 && typeof F.ollama?.running === 'boolean' && Array.isArray(F.ollama.models) && Array.isArray(F.openrouter?.models), 'GET /api/doctor/free: dạng { ollama, openrouter }', fr.text.slice(0, 200));
  ok((F.openrouter?.models || []).every((m) => m.id.endsWith(':free')), `OpenRouter: chỉ model :free (${F.openrouter?.models?.length ?? 0} model${F.openrouter?.error ? ', lỗi mạng: ' + F.openrouter.error : ''})`);
  ok((await req('GET', '/api/doctor/free', undefined, { 'Sec-Fetch-Site': 'cross-site' })).status === 403, '/api/doctor/free: trang lạ gọi → 403');
  const later = new Date(Date.now() + 86400000).toISOString();
  const pj = await req('POST', '/api/jobs', { mode: 'starter', starter: { id: 'poster', lang: 'vi', fields: { title: '<img src=x onerror=alert(1)>', lines: ['Một', 'Hai'], cta: 'Ba' } }, runAt: later });
  if (pj.json?.id) made.push(pj.json.id);
  ok(pj.status === 201 && pj.json?.mode === 'starter' && pj.json?.status === 'scheduled', 'POST /api/jobs { starter }: tạo job không AI', pj.text.slice(0, 200));
  const bad = await req('POST', '/api/jobs', { mode: 'starter', starter: { id: 'chat', fields: { lines: ['1', '2', '3', '4', '5'] } } });
  ok(bad.status === 400 && /Tối đa 4 dòng/.test(bad.json?.error || ''), 'POST /api/jobs starter 5 dòng → 400 + câu rõ', bad.text.slice(0, 160));
  const ev = await req('POST', '/api/jobs', { mode: 'starter', starter: { id: 'chat' } }, { Origin: 'https://evil.example' });
  ok(ev.status === 403, 'trang lạ không tạo được job starter (Origin)');

  if (RENDER) {
    const t0 = Date.now();
    const rj = await req('POST', '/api/jobs', { mode: 'starter', starter: { id: 'terminal', lang: 'en', fields: {} } });
    const id = rj.json?.id; if (id) made.push(id);
    let v = null;
    for (let i = 0; i < 240 && id; i++) { await sleep(1000); v = (await req('GET', `/api/jobs/${id}`)).json; if (['done', 'error'].includes(v?.status)) break; }
    const secs = Math.round((Date.now() - t0) / 1000);
    ok(v?.status === 'done' && v.links?.mp4 && Math.abs((v.output?.duration || 0) - 10) < 0.2 && v.output.width === 1080 && v.output.height === 1920, `--render: server mới tinh, không khoá → ra MP4 1080×1920 10 s sau ${secs} s`, JSON.stringify({ status: v?.status, error: v?.error }));
    const mp4 = id ? path.join(J.jobDir(id), 'out.mp4') : '';
    ok(mp4 && fs.existsSync(mp4) && fs.statSync(mp4).size > 100_000, '--render: file out.mp4 có thật');
    ok(secs < 180, `--render: xong dưới 3 phút (${secs} s)`);
    ok(!/api\.anthropic\.com|openrouter\.ai\/api\/v1\/chat/.test(srvLog) && !(v?.log || []).some((l) => /claude|api lỗi/i.test(l)), '--render: không gọi AI nào');
  }
} finally {
  srv.kill();
  await sleep(300);
  for (const id of made) { try { fs.rmSync(J.jobDir(id), { recursive: true, force: true }); } catch { /* bỏ qua */ } }
  fs.rmSync(tmp, { recursive: true, force: true });
}
// ---- 7. giao diện EN (lượt sửa 57): ảnh thẻ EN, nhãn ô, dòng log / lỗi server dịch được, số ít ----
{
  for (const s of list) ok(fs.existsSync(S.starterThumb(s.id, 'en')) && S.starterThumb(s.id, 'en').endsWith('thumb-en.webp'), `${s.id}: có thumb-en.webp`);
  ok(S.publicStarters().every((x) => x.thumb && x.thumbEn), 'publicStarters: thumb + thumbEn');
  // nạp i18n.js + slot-labels.js thật trong vm
  const ctx = (lang) => {
    const store = { 'lumreels.lang': lang };
    const sb = { navigator: { language: lang }, localStorage: { getItem: (k) => store[k] ?? null, setItem() {} }, CustomEvent: class {}, console };
    sb.window = sb; sb.addEventListener = () => {}; sb.dispatchEvent = () => {};
    sb.document = { querySelectorAll: () => [], addEventListener() {}, documentElement: {} };
    vm.createContext(sb);
    for (const f of ['i18n.js', 'slot-labels.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'server', 'public', f), 'utf8'), sb, { timeout: 2000 });
    return sb;
  };
  const en = ctx('en'); const vi = ctx('vi');
  const T = en.LumJobText; const Tv = vi.LumJobText;
  const VI = /[ăâđêôơưạảãấầẩẫậắằẳẵặẹẻẽếềểễệỉĩịọỏõốồổỗộớờởỡợụủũứừửữựỳỵỷỹ]/i;
  const body = 'tieu_de_nho: Làm video?\nnhan_vat: Minh\ncau_2: Câu hai\nla_ma_hiem: x\nNormal sentence: giữ nguyên\n<img src=x onerror=alert(1)>';
  ok(T.formatSlots(body) === 'Small title: Làm video?\nCharacter: Minh\nLine 2: Câu hai\nLa ma hiem: x\nNormal sentence: giữ nguyên\n<img src=x onerror=alert(1)>', 'formatSlots EN: nhãn tiếng Anh, số cuối giữ, câu thường và HTML giữ nguyên (chỗ gọi tự esc)', T.formatSlots(body));
  ok(Tv.formatSlots(body).startsWith('Tiêu đề nhỏ: Làm video?\nNhân vật: Minh\nCâu 2: Câu hai'), 'formatSlots VI: nhãn tiếng Việt có dấu');
  ok(T.formatSlots('__proto__: a\nconstructor: b\ncau2: c') === '__proto__: a\nconstructor: b\ncau2: c', 'formatSlots: khoá lạ (__proto__, constructor, không "_") giữ nguyên');
  const logs = ['[14:41:34] tạo job dựng sẵn: cảnh poster (mẫu 042), 10s, khung 9:16, 3 dòng, không AI, 0 đồng (từ starter)', '[14:41:35] trạng thái → previewing',
    '[14:41:40] render 45% render 12/30', '[14:41:41] trạng thái → error: server khởi động lại khi job đang chạy', '[14:41:42] một dòng lạ chưa có bản dịch', 'đã nối 3 đoạn'];
  const outEn = logs.map((l) => T.liveLine(l, 'Rendering'));
  ok(outEn.every((s) => !VI.test(s)) && outEn[0].startsWith('[14:41:34] created ready-made job: scene poster (template 042)') && outEn[1] === '[14:41:35] status → Building preview' && outEn[3].endsWith('the server restarted while the job was running') && outEn[4] === '[14:41:42] Working: Rendering',
    'dòng log cuối ở EN: dịch dòng hay gặp, dòng lạ → trạng thái đã dịch, không còn chữ Việt', outEn.join(' | '));
  ok(logs.every((l) => Tv.liveLine(l, 'x') === l), 'dòng log cuối ở VI giữ nguyên như cũ');
  const srv = en.I18N.srv;
  const errs = { 'phân tích lỗi: NeedSetup: x': 'analysis failed: NeedSetup: x', 'xem trước lỗi: FileNotFoundError: y': 'preview failed: FileNotFoundError: y', 'bản xem trước lỗi: z': 'preview failed: z',
    'server khởi động lại khi job đang chạy': 'the server restarted while the job was running',
    'Cảnh chạy khoá không được dùng iframe / frames[…] (chỉ dùng ./lib, không gọi mạng, không mở trang khác).': 'Locked scenes may not use iframe / frames[…] (only ./lib, no network, no other pages).' };
  ok(Object.entries(errs).every(([a, b]) => srv(a) === b) && Object.keys(errs).every((a) => vi.I18N.srv(a) === a), 'lỗi server hay gặp: EN dịch, VI giữ nguyên', Object.keys(errs).map(srv).join(' | '));
  ok(en.I18N.t('br.upOk', { n: 1 }).startsWith('Added 1 clip.') && en.I18N.t('br.upOk', { n: 2 }).startsWith('Added 2 clips.') && en.I18N.t('br.ytDone', { n: 1 }).startsWith('Added 1 clip from'), '"Added 1 clip." số ít / số nhiều đúng');
  ok(!/Vietnamese/.test(en.I18N.t('glang.hint.autoEmpty')) && !/Vietnamese/.test(en.I18N.t('glang.hint.fixedEmpty', { lang: 'English' })), 'gợi ý bản hướng dẫn khi ô trống (EN) không khẳng định "Vietnamese"');
  ok(en.I18N.t('job.starting') === 'Starting…' && en.I18N.t('ed.starting') === 'Starting…' && /before it/.test(en.I18N.t('job.queued')), 'queued: có câu trung tính "Starting…" khi không có job phía trước');
  ok(/Technical log/.test(en.I18N.t('job.log', { n: 3 })) && /kỹ thuật/.test(vi.I18N.t('job.log', { n: 3 })), 'mục Log ghi rõ là log kỹ thuật');
  // L2: withCsp bị ngắt giữa chừng → index.html còn thẻ CSP + script chặn app chèn; bộ kiểm chỉ bỏ qua đúng thẻ đó
  const { injectCsp, stripInjectedCsp } = await import('../../engine/sandbox.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumreels-csp-'));
  const html = S.buildStarterScene('chat', {}, 'en').html;
  const lintW = (h) => { fs.writeFileSync(path.join(dir, 'index.html'), h); return lintScene(dir, { restricted: true }).errors; };
  ok(lintW(html).length === 0 && lintW(injectCsp(html)).length === 0, 'cảnh $0 còn thẻ chặn do app chèn (bị ngắt giữa chừng) → vẫn qua bộ kiểm khoá');
  ok(stripInjectedCsp(injectCsp(html)) === html, 'stripInjectedCsp trả đúng bản gốc');
  ok(lintW(injectCsp(html).replace('</body>', '<iframe src="x"></iframe></body>')).some((e) => /<iframe/.test(e)), 'thẻ app chèn + iframe thật của cảnh → vẫn bị chặn');
  ok(lintW(injectCsp(html).replace("var DROP = 'iframe,", "var DROP = 'iframe ,")).some((e) => /iframe/.test(e)), 'thẻ chặn bị sửa 1 ký tự (không phải bản app chèn) → không được bỏ qua');
  const crlf = (h) => h.replace(/\r?\n/g, '\r\n');
  ok(lintW(crlf(injectCsp(html))).length === 0 && stripInjectedCsp(crlf(injectCsp(html))) === crlf(html), 'P1: thẻ sót bị đổi sang CRLF → vẫn gỡ được, qua bộ kiểm khoá');
  ok(lintW(crlf(injectCsp(html)).replace("var DROP = 'iframe,", "var DROP = 'iframe ,")).some((e) => /iframe/.test(e)) && lintW(crlf(injectCsp(html)).replace('</body>', '<iframe src="x"></iframe></body>')).some((e) => /<iframe/.test(e)), 'P1: bản CRLF sửa 1 ký tự hoặc kèm iframe thật → vẫn bị chặn');
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
