#!/usr/bin/env node
// Kiểm "Claude Code Wrapped" (wrapped/): bộ đọc log với log giả (dòng hỏng, file to, agent con, năm cũ), riêng tư
// (không lọt nội dung tin nhắn / đường dẫn đầy đủ vào video), dựng cảnh qua lint của engine, tạo job.
//   node server/test/wrapped-check.mjs              → phần không cần server, không render
//   node server/test/wrapped-check.mjs --real       → thêm: đọc log thật của máy, CHỈ in số tổng
//   node server/test/wrapped-check.mjs 4417         → thêm: HTTP trên server đang chạy (server phải chạy với CLAUDE_CONFIG_DIR
//                                                     trỏ vào thư mục log giả mà lệnh này in ra ở lần chạy trước, hoặc log thật)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { collectStats, listLogFiles, toolLabel, modelLabel, projectLabel, longestStreak, persona, defaultLogDir, defaultYear, redactStats, cachedStats, statsProgress } from '../../wrapped/stats.mjs';
import { sameApp } from '../../wrapped/http.mjs';
import { buildScene, normalizeOptions, planScenes, fmtInt, fmtCompact, timeline } from '../../wrapped/scene.mjs';
import { createWrappedJob } from '../../wrapped/job.mjs';
import { jobDir, readJob } from '../../generator/jobs.mjs';
import { lintScene, syncLib } from '../../engine/lib.mjs';

let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const args = process.argv.slice(2);
const PORT = Number(args.find((a) => /^\d+$/.test(a))) || 0;

// ---------- 1. log giả ----------
const BASE = path.join(os.tmpdir(), 'lr-wrapped-check', 'claude');
const PROJ = path.join(BASE, 'projects');
fs.rmSync(path.join(os.tmpdir(), 'lr-wrapped-check'), { recursive: true, force: true });
const SECRET = 'TOPSECRET_PROMPT_TEXT_42';
const SECRET_PATH = 'C:\\Users\\alice\\clients\\acme-secret';
const iso = (d, h, m = 0) => new Date(2026, d[0] - 1, d[1], h, m).toISOString();
let uid = 0;
const U = (sid, cwd, ts, content, extra = {}) => JSON.stringify({ type: 'user', sessionId: sid, cwd, timestamp: ts, uuid: 'u' + uid++, message: { role: 'user', content }, ...extra });
const A = (sid, cwd, ts, id, model, blocks, usage) => blocks.map((b) => JSON.stringify({ type: 'assistant', sessionId: sid, cwd, timestamp: ts, uuid: 'a' + uid++, requestId: 'req_' + id, message: { id, model, role: 'assistant', content: [b], usage } }));
const usage = { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 };

function writeLog(rel, lines) { const f = path.join(PROJ, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, lines.join('\n') + '\n'); return f; }

// phiên 1: dự án acme-secret (đường dẫn đầy đủ không được lọt), 5 ngày liền 1–5/3, giờ 23h
const s1 = [];
for (let d = 1; d <= 5; d++) {
  s1.push(U('S1', SECRET_PATH, iso([3, d], 23, 10), `${SECRET} ngày ${d}`));
  s1.push(...A('S1', SECRET_PATH, iso([3, d], 23, 11), `msg_1_${d}`, 'claude-opus-4-5-20251101', [
    { type: 'thinking', thinking: SECRET }, { type: 'text', text: SECRET }, { type: 'tool_use', id: `tu_1_${d}`, name: 'Bash', input: { command: SECRET } },
  ], usage));
  s1.push(U('S1', SECRET_PATH, iso([3, d], 23, 12), [{ type: 'tool_result', tool_use_id: `tu_1_${d}`, content: SECRET }], { toolUseResult: { stdout: SECRET } }));
}
s1.push(U('S1', SECRET_PATH, iso([3, 1], 23, 30), '<local-command-stdout>' + SECRET + '</local-command-stdout>'));
s1.push(U('S1', SECRET_PATH, iso([3, 1], 23, 31), 'Caveat: meta', { isMeta: true }));
s1.push('{ đây là dòng hỏng "type":"user" không phải JSON');
s1.push('rác hoàn toàn');
s1.push(JSON.stringify({ type: 'cost-state', sessionId: 'S1', startTime: new Date(2026, 2, 1, 23).getTime(), totalLinesAdded: 120, totalLinesRemoved: 30 }));
s1.push(JSON.stringify({ type: 'cost-state', sessionId: 'S1', startTime: new Date(2026, 2, 1, 23).getTime(), totalLinesAdded: 300, totalLinesRemoved: 40 }));
writeLog('C--Users-alice-clients-acme-secret/S1.jsonl', s1);

// phiên 2: dự án "</script><img src=x onerror=alert(1)>" (thử thoát HTML), 7/3 + 10/3 lúc 9h, tool MCP + Sonnet; có dòng to 2 MB vô ích
const EVIL = '</script><img src=x onerror=alert(1)>';
const s2 = [];
s2.push(JSON.stringify({ type: 'api-request-blob', sessionId: 'S2', message: { role: 'system', content: [{ type: 'text', text: 'x'.repeat(2_000_000) }] } }));
for (const d of [7, 10]) {
  s2.push(U('S2', '/home/bob/' + EVIL, iso([3, d], 9), [{ type: 'text', text: SECRET }]));
  s2.push(...A('S2', '/home/bob/' + EVIL, iso([3, d], 9, 1), `msg_2_${d}`, 'claude-sonnet-4-5', [
    { type: 'tool_use', id: `tu_2_${d}a`, name: 'mcp__1a59c906-04da-521d-bda7__read_page', input: {} },
    { type: 'tool_use', id: `tu_2_${d}b`, name: 'Edit', input: { old_string: SECRET } },
  ], usage));
}
writeLog('-home-bob-evil/S2.jsonl', s2);

// agent con của phiên 1: không tính lời nhắn/phiên, vẫn tính tool + token
const sub = [U('S1', SECRET_PATH, iso([3, 2], 23, 20), SECRET, { isSidechain: true }),
  ...A('S1', SECRET_PATH, iso([3, 2], 23, 21), 'msg_sub', 'claude-haiku-4-5', [{ type: 'tool_use', id: 'tu_sub', name: 'Read', input: {} }], usage).map((l) => l.replace('"type":"assistant"', '"type":"assistant","isSidechain":true'))];
writeLog('C--Users-alice-clients-acme-secret/S1/subagents/agent-x.jsonl', sub);

// năm cũ: phải bị loại
const old = [U('S0', '/old', new Date(2025, 5, 1, 10).toISOString(), 'cũ'), ...A('S0', '/old', new Date(2025, 5, 1, 10).toISOString(), 'msg_old', 'claude-opus-4-5', [{ type: 'tool_use', id: 'tu_old', name: 'Grep', input: {} }], usage)];
const oldF = writeLog('-old/S0.jsonl', old);
// file đã cũ (mtime năm trước) thì bỏ qua cả file
const oldF2 = writeLog('-old/S9.jsonl', old);
fs.utimesSync(oldF2, new Date(2025, 5, 2), new Date(2025, 5, 2));

console.log('log giả:', BASE);
const st = await collectStats({ dir: PROJ, year: 2026 });

ok(listLogFiles(PROJ).length === 5, 'tìm đủ 5 file jsonl (kể cả subagents/)', listLogFiles(PROJ).length);
ok(st.found === true && st.year === 2026, 'found + năm');
ok(st.scan.filesSkipped === 1, 'bỏ qua file có mtime trước năm', st.scan.filesSkipped);
ok(st.sessions === 2, 'số phiên = 2 (không tính agent con, năm cũ)', st.sessions);
ok(st.subagents === 1, 'đếm 1 agent con', st.subagents);
ok(st.prompts === 7, 'lời nhắn = 7 (bỏ tool_result, meta, local-command, agent con, năm cũ)', st.prompts);
ok(st.replies === 7, 'câu trả lời = 7 (gộp các khối cùng message.id)', st.replies);
ok(st.badLines === undefined && st.scan.badLines === 2, 'đếm 2 dòng hỏng, không vỡ', st.scan.badLines);
ok(st.activeDays === 7, 'ngày hoạt động = 7', st.activeDays);
ok(st.longestStreak.days === 5 && st.longestStreak.from === '2026-03-01' && st.longestStreak.to === '2026-03-05', 'chuỗi dài nhất 5 ngày 1–5/3', JSON.stringify(st.longestStreak));
ok(st.peakHour === 23 && st.persona === 'owl', 'giờ vàng 23h → cú đêm', `${st.peakHour} ${st.persona}`);
ok(st.tools[0].name === 'Bash' && st.tools[0].count === 5, 'tool số 1 Bash ×5', JSON.stringify(st.tools[0]));
ok(st.tools.some((t) => t.name === 'read_page') && !st.tools.some((t) => /mcp__|1a59c906/.test(t.name)), 'tool MCP bỏ tiền tố server', st.tools.map((t) => t.name).join(','));
ok(st.tools.some((t) => t.name === 'Read') && !st.tools.some((t) => t.name === 'Grep'), 'tool của agent con có, của năm cũ không');
ok(st.toolUses === 5 + 4 + 1, 'tổng lần gọi tool = 10', st.toolUses);
ok(st.models[0].name === 'Opus 4.5' && st.models[0].count === 5, 'model ruột Opus 4.5 ×5', JSON.stringify(st.models));
ok(st.tokens.total === 8 * 1160 && st.tokens.output === 8 * 50, 'token gộp theo message.id (8 tin × 1160)', st.tokens.total);
ok(st.linesAdded === 300 && st.linesRemoved === 40, 'dòng code lấy số lớn nhất mỗi phiên', `${st.linesAdded}/${st.linesRemoved}`);
ok(st.projects[0].name === 'acme-secret' && st.projects[0].prompts === 5, 'dự án = tên thư mục cuối', JSON.stringify(st.projects[0]));
ok(st.range.first === '2026-03-01' && st.range.last === '2026-03-10', 'khoảng ngày của log', JSON.stringify(st.range));
const sj = JSON.stringify(st);
ok(!sj.includes(SECRET), 'số liệu KHÔNG chứa nội dung tin nhắn / lệnh / kết quả tool');
ok(!sj.includes('alice') && !sj.includes('clients') && !sj.includes('/home/bob'), 'số liệu KHÔNG chứa đường dẫn đầy đủ');
ok((await collectStats({ dir: path.join(BASE, 'khong-co'), year: 2026 })).found === false, 'thư mục log không có → found=false, không ném lỗi');
const st25 = await collectStats({ dir: PROJ, year: 2025 });
ok(st25.prompts === 1 && st25.sessions === 1, 'năm 2025 chỉ thấy phiên cũ', `${st25.prompts}/${st25.sessions}`);

// ---------- 1b. sửa sau QA: ẩn tên mặc định, statsOnly MCP, cache, tiến độ, Sec-Fetch-Site ----------
ok(normalizeOptions({}).anonProjects === true && normalizeOptions({ anonProjects: false }).anonProjects === false, 'ẩn tên dự án BẬT mặc định');
const def = buildScene(st, { lang: 'vi' });
ok(!def.html.includes('acme-secret') && def.html.includes('Dự án A'), 'mặc định video không có tên dự án thật');
const red = redactStats(st, { hide: ['tokens', 'hours'], anonProjects: true });
ok(!JSON.stringify(red).includes('acme-secret') && red.projects[0].name === 'Project A' && !('tokens' in red) && !('peakHour' in red) && !('days' in red), 'statsOnly: ẩn tên dự án + bỏ mục bị ẩn + bỏ bảng ngày');
ok(!('projects' in redactStats(st, { hide: ['projects'] })), 'statsOnly: hide projects → không có projects');
ok(redactStats(st, { anonProjects: false }).projects[0].name === 'acme-secret', 'statsOnly: anonProjects=false → tên thật');
const p1 = cachedStats({ dir: PROJ, year: 2026 });
const pr = statsProgress({ dir: PROJ, year: 2026 });
ok(pr.running === true && pr.total === 5, 'tiến độ quét: đang chạy, biết tổng số file', JSON.stringify(pr));
const p2 = cachedStats({ dir: PROJ, year: 2026, fresh: true });
ok(p1 === p2, 'fresh=1 khi đang quét → dùng chung lượt đang chạy');
await p1;
const pr2 = statsProgress({ dir: PROJ, year: 2026 });
ok(!pr2.running && pr2.done === 5, 'tiến độ quét: xong 5/5', JSON.stringify(pr2));
ok(cachedStats({ dir: PROJ, year: 2026, fresh: true }) === p1, 'fresh=1 ngay sau lượt quét (< 2 phút) → không quét lại');
const okO = () => false;
ok(!sameApp({ headers: { 'sec-fetch-site': 'cross-site' } }, okO) && !sameApp({ headers: { origin: 'https://evil.example' } }, okO)
  && sameApp({ headers: { 'sec-fetch-site': 'same-origin' } }, okO) && sameApp({ headers: {} }, okO), 'sameApp: chặn cross-site / Origin lạ, cho chính app và curl');

// ---------- 2. hàm nhỏ ----------
ok(toolLabel('mcp__claude-in-chrome__navigate') === 'navigate' && toolLabel('Bash') === 'Bash', 'toolLabel');
ok(modelLabel('claude-opus-4-5-20251101') === 'Opus 4.5' && modelLabel('claude-3-5-sonnet-20241022') === 'Sonnet 3.5' && modelLabel('claude-opus-5-5') === 'Opus 5.5' && modelLabel('claude-haiku-5-5') === 'Haiku 5.5', 'modelLabel', [modelLabel('claude-opus-4-5-20251101'), modelLabel('claude-3-5-sonnet-20241022'), modelLabel('claude-opus-5-5')].join('|'));
ok(projectLabel('F:\\Video AI-f-wrapped\\') === 'Video AI-f-wrapped' && projectLabel('/home/x/repo') === 'repo', 'projectLabel chỉ lấy thư mục cuối');
ok(longestStreak(['2026-12-30', '2026-12-31', '2026-01-01']).days === 2, 'longestStreak');
ok(persona(6) === 'early' && persona(14) === 'day' && persona(19) === 'evening' && persona(2) === 'owl', 'persona');
ok(fmtInt(1234567, 'vi') === '1.234.567' && fmtInt(1234567, 'en') === '1,234,567', 'fmtInt');
ok(fmtCompact(12914188116, 'vi') === '12,9 tỷ' && fmtCompact(12914188116, 'en') === '12.9B' && fmtCompact(950, 'en') === '950', 'fmtCompact', fmtCompact(12914188116, 'vi'));
let threw = 0;
for (const bad of [{ hide: 'abc' }, { durationS: 5 }, { durationS: 200 }, { music: 'metal' }]) { try { normalizeOptions(bad); } catch { threw++; } }
ok(threw === 4, 'normalizeOptions từ chối mục/thời lượng/nhạc sai');
ok(defaultLogDir({ CLAUDE_CONFIG_DIR: BASE }) === PROJ, 'CLAUDE_CONFIG_DIR đổi thư mục log');
ok(defaultYear(new Date(2027, 0, 3)) === 2026 && defaultYear(new Date(2026, 11, 18)) === 2026 && defaultYear(new Date(2027, 0, 20)) === 2027, 'năm mặc định: đầu tháng 1 → năm vừa qua');

// ---------- 3. cảnh ----------
const full = planScenes(st, { lang: 'vi' });
ok(full.scenes.length === 7 && full.scenes[0].kind === 'intro' && full.scenes[6].kind === 'outro', 'đủ 7 cảnh khi bật hết', full.scenes.map((s) => s.kind).join(','));
const few = planScenes(st, { hide: ['volume', 'days', 'hours', 'projects', 'tools', 'models', 'tokens'] });
ok(few.scenes.length === 2, 'tắt hết → còn mở đầu + thẻ cuối', few.scenes.length);
const tl = timeline(full.scenes, 30);
ok(Math.abs(tl[tl.length - 1].end - 30) < 0.01 && tl.every((s, i) => i === 0 || Math.abs(s.start - tl[i - 1].end) < 0.01), 'mốc cảnh liền nhau, hết đúng 30 s');

const sceneDir = path.join(os.tmpdir(), 'lr-wrapped-check', 'scene');
for (const [name, opt] of [['vi đủ mục', { lang: 'vi' }], ['en ẩn dự án + token', { lang: 'en', hide: ['projects', 'tokens'] }], ['vi ẩn tên dự án', { lang: 'vi', anonProjects: true, durationS: 12 }]]) {
  const b = buildScene(st, opt);
  fs.rmSync(sceneDir, { recursive: true, force: true }); fs.mkdirSync(sceneDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'index.html'), b.html);
  syncLib(sceneDir);
  const lint = lintScene(sceneDir, { restricted: true, expect: { width: 1080, height: 1920 } });
  ok(!lint.errors.length, `cảnh (${name}) qua lint engine, kể cả luật chạy khoá`, lint.errors.join('; '));
  ok(!b.html.includes(SECRET) && !b.html.includes('alice') && !b.html.includes('/home/bob'), `cảnh (${name}) không chứa nội dung/đường dẫn`);
  ok(!b.html.includes('</script><img'), `cảnh (${name}) thoát chuỗi </script> trong tên dự án`);
  if (opt.anonProjects) ok(!b.html.includes('acme-secret') && b.html.includes('Dự án A'), 'ẩn tên dự án → "Dự án A"');
  if (opt.hide?.includes('projects')) ok(!b.html.includes('acme-secret') && !b.plan.some((p) => p.kind === 'projects'), 'tắt mục dự án → không có cảnh/tên dự án');
  if (opt.hide?.includes('tokens')) ok(!/tokens processed|"token"/.test(b.html), 'tắt token → không có số token');
  ok(b.audio.sfx.length >= b.plan.length && (!b.audio.music || b.audio.music.style === 'upbeat'), `audio.json (${name}): nhạc + sfx mỗi lần chuyển cảnh`);
}

// ---------- 4. job ----------
const job = createWrappedJob(st, { lang: 'en', durationS: 12, source: 'test' });
const jd = jobDir(job.id);
ok(job.status === 'queued' && job.templateId === 'wrapped' && job.durationS === 12, 'tạo job Wrapped (queued, 12 s)');
ok(fs.existsSync(path.join(jd, 'scene', 'index.html')) && fs.existsSync(path.join(jd, 'scene', 'audio.json')) && fs.existsSync(path.join(jd, 'brief.json')), 'job có index.html + audio.json + brief.json');
const brief = fs.readFileSync(path.join(jd, 'brief.json'), 'utf8') + fs.readFileSync(path.join(jd, 'job.json'), 'utf8') + fs.readFileSync(path.join(jd, 'log.txt'), 'utf8');
ok(!brief.includes(SECRET) && !brief.includes('alice'), 'job.json/brief.json/log không chứa nội dung hay đường dẫn');
ok(readJob(job.id)?.wrapped?.scenes === 7, 'job ghi số cảnh');
fs.rmSync(jd, { recursive: true, force: true });
let empty = 0;
try { createWrappedJob({ ...st, prompts: 0, replies: 0 }); } catch { empty++; }
try { createWrappedJob({ found: false }); } catch { empty++; }
ok(empty === 2, 'không có log / năm trống → báo lỗi dễ hiểu, không tạo job');

// ---------- 5. log thật (chỉ số tổng) ----------
if (args.includes('--real')) {
  const r = await collectStats({ year: new Date().getFullYear() });
  console.log(`log thật: found=${r.found} file=${r.scan.files}/${r.scan.totalFiles} dòng=${r.scan.lines} hỏng=${r.scan.badLines} ${(r.scan.ms / 1000).toFixed(1)}s · phiên=${r.sessions} lời nhắn=${r.prompts} trả lời=${r.replies} ngày=${r.activeDays} chuỗi=${r.longestStreak.days} giờ=${r.peakHour} dự án=${r.projectCount} tool=${r.toolUses} model=${r.models.length} token=${r.tokens.total}`);
  ok(r.found && r.sessions > 0, 'đọc được log thật của máy');
  const b = buildScene(r, { lang: 'vi' });
  fs.rmSync(sceneDir, { recursive: true, force: true }); fs.mkdirSync(sceneDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'index.html'), b.html); syncLib(sceneDir);
  ok(!lintScene(sceneDir, { restricted: true, expect: { width: 1080, height: 1920 } }).errors.length, 'cảnh từ log thật qua lint');
  ok(!b.html.includes(os.homedir()) && !b.html.includes(os.homedir().replace(/\\/g, '\\\\')), 'cảnh từ log thật không chứa thư mục nhà');
}

// ---------- 6. HTTP ----------
function req(method, p, body, headers = {}) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers } }, (res) => {
      let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { /* */ } resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', (e) => resolve({ status: 0, error: e.message }));
    if (data) r.write(data);
    r.end();
  });
}
if (PORT) {
  const s = await req('GET', '/api/wrapped/stats?year=2026');
  ok(s.status === 200 && typeof s.json?.prompts === 'number', 'GET /api/wrapped/stats', s.status);
  ok(s.status === 200 && !JSON.stringify(s.json).includes(SECRET), 'API không trả nội dung tin nhắn');
  const xs = await req('GET', '/api/wrapped/stats?fresh=1', null, { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' });
  ok(xs.status === 403, 'GET stats từ trang lạ (Sec-Fetch-Site cross-site) → 403', xs.status);
  const pg = await req('GET', '/api/wrapped/progress?year=2026');
  ok(pg.status === 200 && typeof pg.json?.total === 'number', 'GET /api/wrapped/progress', pg.status);
  const bad = await req('GET', '/api/wrapped/stats?year=1999');
  ok(bad.status === 400, 'năm sai → 400', bad.status);
  const evil = await req('POST', '/api/wrapped', { year: 2026 }, { Origin: 'http://evil.example' });
  ok(evil.status === 403, 'POST từ trang lạ (Origin khác) → 403', evil.status);
  const badOpt = await req('POST', '/api/wrapped', { year: 2026, hide: ['x'] });
  ok(badOpt.status === 400, 'mục ẩn sai → 400', badOpt.status);
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
