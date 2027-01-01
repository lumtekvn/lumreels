#!/usr/bin/env node
// Kiểm plugin/skill cho agent (Claude Code, Codex CLI, Gemini CLI, npx skills) + mô tả tool MCP tiếng Anh.
//   node server/test/skill-check.mjs
// 1. Manifest hợp lệ: .claude-plugin/{plugin,marketplace}.json, .codex-plugin/plugin.json (+ mcp.json),
//    .agents/plugins/marketplace.json, gemini-extension.json; version = app; đường dẫn tồn tại, không thoát ra ngoài repo.
// 2. skills/<tên>/SKILL.md: frontmatter name/description đúng chuẩn Agent Skills; tool nhắc tới đều có thật.
// 3. Mô tả tool MCP: tiếng Anh, có ví dụ ở tool chính; tên tool + schema (bỏ phần mô tả) không đổi so với HEAD.
// 4. Chạy đúng lệnh MCP mà từng agent sẽ chạy: có bản cài → đủ tool; không có bản cài → vẫn đủ tool, tool báo cách cài.
// 5. Có `claude` CLI thì chạy `claude plugin validate . --strict`.
// 6. README (EN + VI) có lệnh cài plugin/skill.
// Không gọi mạng, không gọi API trả tiền, không ghi gì vào repo.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const rel = (p) => path.join(ROOT, p);
function readJson(p) { try { return JSON.parse(fs.readFileSync(rel(p), 'utf8')); } catch (e) { return { __error: e.message }; } }
const inside = (p) => { const r = path.relative(ROOT, path.resolve(ROOT, p)); return !r.startsWith('..') && !path.isAbsolute(r); };
const appVersion = readJson('package.json').version;
const VI = /[ạảãàáâầấẩẫậăằắẳẵặẹẻẽèéêềếểễệịỉĩìíọỏõòóôồốổỗộơờớởỡợụủũùúưừứửữựỵỷỹỳýđĐ]/;
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ---- 1. manifest ----
const files = ['.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', '.codex-plugin/plugin.json', '.codex-plugin/mcp.json', '.agents/plugins/marketplace.json', 'gemini-extension.json'];
const J = {};
for (const f of files) { J[f] = readJson(f); ok(!J[f].__error, `${f} là JSON hợp lệ`, J[f].__error || ''); }

const cp = J['.claude-plugin/plugin.json'];
const CLAUDE_FIELDS = new Set(['$schema', 'name', 'displayName', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'metadata', 'icon', 'documentationUrl', 'supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl', 'defaultEnabled', 'engines', 'dependencies', 'network', 'userConfig', 'channels', 'skills', 'commands', 'agents', 'hooks', 'mcpServers', 'lspServers', 'outputStyles', 'workflows', 'experimental']);
ok(cp.name === 'lumreels' && KEBAB.test(cp.name), 'Claude plugin name = lumreels (kebab-case) → lệnh /lumreels:make-video');
ok(!/^(claude|anthropic)/i.test(cp.name), 'Claude plugin name không trùng tên dành riêng của Anthropic');
ok(Object.keys(cp).every((k) => CLAUDE_FIELDS.has(k)), 'Claude plugin.json không có trường lạ', Object.keys(cp).filter((k) => !CLAUDE_FIELDS.has(k)).join(','));
ok(!!cp.author?.name && !!cp.description, 'Claude plugin.json có author.name + description');
const cMcp = cp.mcpServers?.lumreels;
const cArg = cMcp?.args?.[0] || '';
ok(cMcp?.command === 'node' && cArg.startsWith('${CLAUDE_PLUGIN_ROOT}/'), 'Claude: MCP lumreels chạy node ${CLAUDE_PLUGIN_ROOT}/…', cArg);
const launcherRel = cArg.replace('${CLAUDE_PLUGIN_ROOT}/', '');
ok(launcherRel === 'packages/lumreels-mcp/bin/lumreels-mcp.mjs' && fs.existsSync(rel(launcherRel)), 'Claude: MCP trỏ đúng launcher của gói lumreels-mcp (có file)');

const cm = J['.claude-plugin/marketplace.json'];
ok(KEBAB.test(cm.name || '') && !!cm.owner?.name && Array.isArray(cm.plugins), 'marketplace.json có name, owner.name, plugins[]');
const entry = (cm.plugins || []).find((p) => p.name === cp.name);
ok(!!entry, 'marketplace có mục trùng tên plugin.json (cài: lumreels@lumreels)');
ok(entry?.source === './' && !String(entry?.source).includes('..'), 'marketplace source = gốc repo, không có ".."', entry?.source);
for (const s of entry?.skills || []) ok(inside(s) && fs.existsSync(rel(path.join(s, 'SKILL.md'))), `marketplace skill ${s} có SKILL.md`);
ok(fs.existsSync(rel('.claude-plugin/icon.png')), 'có .claude-plugin/icon.png cho danh bạ plugin');

const xp = J['.codex-plugin/plugin.json'];
ok(xp.name === cp.name, 'Codex plugin cùng tên');
ok(xp.skills === './skills/' && fs.existsSync(rel('skills')), 'Codex: skills ./skills/');
ok(typeof xp.mcpServers === 'string' && inside(xp.mcpServers) && fs.existsSync(rel(xp.mcpServers)), 'Codex: mcpServers trỏ file có thật trong repo', xp.mcpServers);
const xMcp = J['.codex-plugin/mcp.json'].mcpServers?.lumreels;
ok(xMcp?.command === 'node' && xMcp?.cwd === '.' && xMcp?.args?.[0] === './' + launcherRel, 'Codex: node ./packages/lumreels-mcp/bin/lumreels-mcp.mjs, cwd = gốc plugin');
ok((xMcp?.tool_timeout_sec || 0) >= 150, 'Codex: tool_timeout_sec đủ cho render_job (~110 s)', xMcp?.tool_timeout_sec);
ok(['logo', 'composerIcon'].every((k) => !xp.interface?.[k] || fs.existsSync(rel(xp.interface[k]))), 'Codex: logo/icon có file');
const xm = J['.agents/plugins/marketplace.json'];
const xe = (xm.plugins || []).find((p) => p.name === cp.name);
ok(!!xe && xe.source?.source === 'local' && xe.source?.path === './' && !!xe.policy?.installation && !!xe.policy?.authentication && !!xe.category, 'Codex marketplace: mục lumreels có source, policy, category');

const gx = J['gemini-extension.json'];
ok(KEBAB.test(gx.name || '') && gx.name === cp.name, 'Gemini: name chữ thường-gạch ngang');
const gArgs = gx.mcpServers?.lumreels?.args || [];
const gResolved = (gArgs[0] || '').replaceAll('${extensionPath}', ROOT).replaceAll('${/}', path.sep);
ok(gx.mcpServers?.lumreels?.command === 'node' && (gArgs[0] || '').startsWith('${extensionPath}') && fs.existsSync(gResolved), 'Gemini: MCP chạy launcher qua ${extensionPath} (có file)', gResolved);
ok(!gx.contextFileName || fs.existsSync(rel(gx.contextFileName)), 'Gemini: contextFileName (nếu có) tồn tại');

const versions = { claude: cp.version, codex: xp.version, gemini: gx.version, mcp: readJson('packages/lumreels-mcp/package.json').version };
ok(Object.values(versions).every((v) => v === appVersion), `version plugin = app ${appVersion}`, JSON.stringify(versions));
ok(fs.readFileSync(rel('packages/lumreels-mcp/scripts/sync.mjs'), 'utf8').includes('.claude-plugin/plugin.json'), 'sync.mjs cập nhật version manifest plugin mỗi lần ra bản');

// ---- 2. SKILL.md ----
const tools = readJson('packages/lumreels-mcp/tools.json').tools || [];
const toolNames = new Set(tools.map((t) => t.name));
const skillDirs = fs.readdirSync(rel('skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
ok(skillDirs.includes('make-video'), 'có skills/make-video');
for (const dir of skillDirs) {
  const md = fs.readFileSync(rel(`skills/${dir}/SKILL.md`), 'utf8').replace(/\r\n/g, '\n');
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(md);
  ok(!!fm, `${dir}: SKILL.md có frontmatter YAML`);
  const meta = Object.fromEntries((fm?.[1] || '').split('\n').map((l) => /^([a-z-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
  ok(meta.name === dir && /^[a-z0-9-]{1,64}$/.test(meta.name), `${dir}: name = tên thư mục, chữ thường-gạch ngang ≤64`, meta.name);
  ok(!!meta.description && meta.description.length <= 1024 && /\bUse when\b/.test(meta.description), `${dir}: description ≤1024 ký tự, nói rõ khi nào dùng`, String(meta.description?.length));
  ok(!VI.test(md), `${dir}: SKILL.md tiếng Anh`);
  const mentioned = [...md.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1]);
  const STATUSES = new Set(['waiting_agent']); // trạng thái job, không phải tool
  const unknown = [...new Set(mentioned)].filter((n) => !toolNames.has(n) && !STATUSES.has(n));
  ok(mentioned.length >= 10 && unknown.length === 0, `${dir}: mọi tool nhắc tới đều có trong MCP (${new Set(mentioned).size} tool)`, unknown.join(','));
  ok(md.split('\n').length <= 500, `${dir}: SKILL.md ≤500 dòng`);
}

// ---- 3. mô tả tool tiếng Anh, schema không đổi ----
const ALLOWED_VI = /Hải Đăng|Trúc Ly|edge:vi-VN-HoaiMyNeural/g;
const viHits = [];
const walk = (o, where) => {
  if (!o || typeof o !== 'object') return;
  for (const [k, v] of Object.entries(o)) {
    if ((k === 'description' || k === 'title') && typeof v === 'string') {
      // edit_video liệt kê tên kiểu edit (dữ liệu, tên riêng tiếng Việt) sau "Styles:", bỏ qua phần đó
      const txt = v.replace(ALLOWED_VI, '').replace(/Styles: [\s\S]*$/, '');
      if (VI.test(txt)) viHits.push(`${where}.${k}`);
    }
    walk(v, `${where}.${k}`);
  }
};
for (const t of tools) walk(t, t.name);
ok(tools.length >= 21 && viHits.length === 0, `mô tả + title của ${tools.length} tool (cả tham số) là tiếng Anh`, viHits.join(', '));
const MAIN = ['list_templates', 'get_template', 'create_video', 'rewrite_script', 'submit_scene', 'set_audio', 'edit_video', 'add_broll', 'revise_edit', 'cut_long_video', 'build_reels', 'inspect_pack'];
const noEx = MAIN.filter((n) => !/Example: \{/.test(tools.find((t) => t.name === n)?.description || ''));
ok(noEx.length === 0, 'tool chính có ví dụ tham số (Example: {...})', noEx.join(','));
// thêm giá trị vào enum (vd nhóm mẫu mới) vẫn tương thích ngược: giá trị cũ vẫn hợp lệ
const sameOrWider = (v, w) => {
  if (JSON.stringify(v) === JSON.stringify(w)) return true;
  if (!w || !Array.isArray(v.enum) || !Array.isArray(w.enum)) return false;
  const { enum: ev, ...rv } = v; const { enum: ew, ...rw } = w;
  return JSON.stringify(rv) === JSON.stringify(rw) && ev.every((x) => ew.includes(x));
};
const stripDesc = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === 'description' || k === 'title' ? undefined : v)));
let head = null;
try { head = JSON.parse(execFileSync('git', ['show', 'HEAD:packages/lumreels-mcp/tools.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).tools; } catch { /* không có git */ }
if (head) {
  const gone = head.map((t) => t.name).filter((n) => !tools.some((t) => t.name === n));
  ok(gone.length === 0, 'mọi tool của HEAD vẫn còn (tool mới được phép)', gone.join(','));
  const changed = head.filter((h) => { const t = tools.find((x) => x.name === h.name); if (!t) return false; const a = stripDesc(h.inputSchema), b = stripDesc(t.inputSchema);
    const props = Object.entries(a.properties || {}).some(([k, v]) => !sameOrWider(v, (b.properties || {})[k]));
    const req = (b.required || []).some((k) => !(a.required || []).includes(k));
    return props || req; }).map((h) => h.name);
  ok(changed.length === 0, 'inputSchema tương thích ngược với HEAD (tham số cũ giữ nguyên, không thêm tham số bắt buộc)', changed.join(','));
} else console.log('SKIP  so schema với HEAD (không chạy được git)');

// ---- 4. chạy lệnh MCP như từng agent ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-skill-check-'));
const empty = path.join(tmp, 'home'); fs.mkdirSync(empty);
const baseEnv = { ...process.env, LUMREELS_SKIP_UPDATE: '1', ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: '', LUMREELS_HOME: path.join(tmp, 'lumreels-home') };
const noInstall = { ...baseEnv, LUMREELS_DIR: path.join(tmp, 'khong-co'), LOCALAPPDATA: empty, USERPROFILE: empty, HOME: empty };
async function probe(label, command, args, env, cwd) {
  const transport = new StdioClientTransport({ command, args, env, cwd, stderr: 'ignore' });
  const client = new Client({ name: 'skill-check', version: '1.0.0' });
  try {
    await client.connect(transport);
    const names = (await client.listTools()).tools.map((t) => t.name);
    const r = await client.callTool({ name: 'list_templates', arguments: { query: 'pixel' } });
    return { names, r };
  } catch (e) { return { error: e.message }; } finally { await client.close().catch(() => {}); }
}
const agents = [
  ['Claude Code', process.execPath, [cArg.replace('${CLAUDE_PLUGIN_ROOT}', ROOT)], tmp],
  ['Codex CLI', process.execPath, xMcp?.args || [], ROOT],
  ['Gemini CLI', process.execPath, [gResolved], ROOT],
];
for (const [label, cmd, args, cwd] of agents) {
  const a = await probe(label, cmd, args, { ...baseEnv, LUMREELS_DIR: ROOT }, cwd);
  const n = a.r && !a.r.isError ? JSON.parse(a.r.content[0].text).count : -1;
  ok(a.names?.length === tools.length && n > 0, `${label}: có bản cài → ${a.names?.length} tool, list_templates chạy thật (${n} mẫu)`, a.error || '');
  const b = await probe(label, cmd, args, noInstall, cwd);
  const msg = b.r?.content?.[0]?.text || '';
  ok(b.names?.length === tools.length && b.r?.isError && msg.includes('LumReels was not found') && msg.includes('LUMREELS_DIR'), `${label}: không có bản cài → vẫn đủ tool, tool báo cách cài`, b.error || msg.slice(0, 80));
}
fs.rmSync(tmp, { recursive: true, force: true });

// ---- 5. claude plugin validate ----
const claudeBin = [path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude'), 'claude'].find((c) => spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0);
if (claudeBin) {
  const v = spawnSync(claudeBin, ['plugin', 'validate', '.', '--strict'], { cwd: ROOT, encoding: 'utf8' });
  ok(v.status === 0 && /Validation passed/.test(v.stdout + v.stderr), '`claude plugin validate . --strict` passed', (v.stdout + v.stderr).split('\n').filter((l) => /✘|⚠|error/i.test(l)).join(' | '));
} else console.log('SKIP  claude plugin validate (không có claude CLI)');

// ---- 6. README ----
for (const f of ['README.md', 'README.vi.md']) {
  const s = fs.readFileSync(rel(f), 'utf8');
  ok(s.includes('/plugin marketplace add lumtekvn/lumreels') && s.includes('/plugin install lumreels@lumreels'), `${f}: có lệnh cài plugin Claude Code`);
  ok(s.includes('codex plugin marketplace add lumtekvn/lumreels') && s.includes('gemini extensions install https://github.com/lumtekvn/lumreels') && s.includes('npx skills add lumtekvn/lumreels'), `${f}: có lệnh cài cho Codex, Gemini CLI, npx skills`);
  ok(/16:9/.test(s) && /4:3/.test(s) && /3:4/.test(s), `${f}: ghi đủ khung 9:16 / 16:9 / 4:3 / 3:4`);
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
