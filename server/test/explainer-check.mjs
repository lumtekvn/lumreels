#!/usr/bin/env node
// Kiểm nhóm mẫu giải thích (category `explainer`) + module bản đồ dùng chung engine/runtime/worldmap.js:
//   catalog (name_en/blurb_en, nhóm phụ `also` cho mẫu cũ), guidance VI + EN (lint gói, đủ 12 mục, ≥ 3 biến thể),
//   ảnh đại diện, cảnh demo (lintScene, 3 biến thể, render(t) tất định), nhóm explainer ở mọi chỗ lọc,
//   luật tên/từ cấm, số liệu có nguồn hoặc ghi "minh hoạ"; worldmap.js thuần, tất định, ra đúng nước.
//   node server/test/explainer-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, lintGuidance, lintWebp } from '../../packs/lint.mjs';
import { lintScene } from '../../engine/lib.mjs';
import { slimAuthoring } from '../../generator/prompt.mjs';
import { checkPair } from '../../scripts/guidance-en.mjs';
import { listTemplates } from '../../packs/registry.mjs';
import { BEATS } from '../../scripts/explainer-keyframes.mjs';
import { hubTextIssues } from '../../packs/hub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const has = (p) => fs.existsSync(path.join(ROOT, p));
let pass = 0; let fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };

const NEW_IDS = ['201', '202', '203', '204', '205', '206', '207', '208'];
const OLD_ALSO = ['001', '005', '009', '011', '027', '106', '109', '118', '131', '132', '141'];
const BANNED = /roblox|blox|obby|robux|\br6\b|\br15\b/i;

// ---------- catalog ----------
const catalog = JSON.parse(rd('templates/catalog.json'));
const byId = Object.fromEntries(catalog.map((t) => [t.id, t]));
ok(new Set(catalog.map((t) => t.id)).size === catalog.length, 'id trong catalog không trùng');
ok(CATEGORIES.includes('explainer'), 'packs/lint CATEGORIES có explainer');
ok(catalog.every((t) => CATEGORIES.includes(t.category)), 'mọi category nằm trong CATEGORIES');
ok(catalog.every((t) => !('also' in t) || (Array.isArray(t.also) && t.also.length > 0 && t.also.every((c) => CATEGORIES.includes(c) && c !== t.category))), 'also (nếu có) là mảng nhóm hợp lệ, khác category chính');
ok(NEW_IDS.every((id) => byId[id]?.category === 'explainer'), 'catalog có 8 mẫu explainer 201–208', NEW_IDS.filter((id) => byId[id]?.category !== 'explainer').join(','));
ok(OLD_ALSO.every((id) => byId[id] && byId[id].category !== 'explainer' && byId[id].also?.includes('explainer')), 'mẫu cũ hợp nhóm giữ category gốc + also explainer');
const list = listTemplates();
const explainerList = list.filter((t) => t.category === 'explainer' || (t.also || []).includes('explainer')).map((t) => t.id);
ok([...NEW_IDS, ...OLD_ALSO].every((id) => explainerList.includes(id)), 'listTemplates: lọc explainer ra cả mẫu mới lẫn mẫu cũ có also');
ok(list.filter((t) => t.category === 'faceless').some((t) => t.id === '009'), 'mẫu cũ vẫn nằm ở nhóm gốc (009 vẫn là faceless)');

for (const id of NEW_IDS) {
  const t = byId[id];
  if (!t) { ok(false, `${id}: có trong catalog`); continue; }
  ok(['name', 'blurb', 'genre', 'name_en', 'blurb_en', 'genre_en'].every((f) => typeof t[f] === 'string' && t[f].trim().length > 0), `${id}: đủ tên/mô tả/thể loại VI + EN`);
  ok(Number.isInteger(t.difficulty) && t.difficulty >= 1 && t.difficulty <= 5 && Array.isArray(t.technique) && t.technique.length > 0, `${id}: difficulty + technique hợp lệ`);
  ok(!BANNED.test(JSON.stringify(t)), `${id}: catalog không có từ cấm`);

  // ---------- guidance VI + EN ----------
  const vf = `templates/guidance/${id}.md`, ef = `templates/guidance-en/${id}.md`;
  ok(has(vf) && has(ef), `${id}: có guidance VI + EN`);
  if (!has(vf) || !has(ef)) continue;
  const vi = rd(vf), en = rd(ef);
  const lg = lintGuidance(vi);
  ok(lg.errors.length === 0, `${id}: guidance VI qua lint gói`, lg.errors.join('; '));
  const hv = hubTextIssues(vi, `${id}.md`), he = hubTextIssues(en, `${id}.md`);
  ok(!hv.errors.length && !he.errors.length, `${id}: guidance VI + EN qua luật Hub (viral-check)`, [...hv.errors, ...he.errors].join('; '));
  ok(/^category: explainer$/m.test(vi) && /^category: explainer$/m.test(en), `${id}: guidance khai category: explainer`);
  const fmTitle = (vi.match(/^title:\s*(.+)$/m) || [])[1]?.trim();
  const enTitle = (en.match(/^title:\s*(.+)$/m) || [])[1]?.trim();
  ok(fmTitle === t.name && enTitle === t.name_en, `${id}: title VI/EN khớp name/name_en trong catalog`, `${fmTitle} | ${enTitle}`);
  const lines = vi.split('\n').length;
  ok(lines >= 80 && lines <= 160, `${id}: guidance VI dài 80–160 dòng`, String(lines));
  const pe = checkPair(vi, en);
  ok(pe.length === 0, `${id}: bản Anh qua guidance-en check`, pe.join('; '));
  const rows = (vi.match(/^\| [abc] · /gm) || []).length, rowsEn = (en.match(/^\| [abc] · /gm) || []).length;
  ok(rows >= 3 && rowsEn >= 3, `${id}: guidance có ≥ 3 biến thể (a/b/c) cả VI lẫn EN`, `${rows}/${rowsEn}`);
  ok(!BANNED.test(vi) && !BANNED.test(en), `${id}: guidance không có từ cấm`);
  ok(/[Nn]guồn|minh hoạ/.test(vi) && /[Ss]ource|illustrative/.test(en), `${id}: guidance nói rõ nguồn số liệu / số minh hoạ`);

  // ---------- thumb ----------
  const th = path.join(ROOT, 'templates', 'thumbs', `${id}.webp`);
  const thOk = fs.existsSync(th);
  ok(thOk && lintWebp(fs.readFileSync(th)).errors.length === 0 && fs.statSync(th).size > 2000, `${id}: có ảnh đại diện thumbs/${id}.webp hợp lệ`);

  // ---------- cảnh demo ----------
  const dir = path.join(ROOT, 'scripts', 'explainer-demo', id);
  const html = fs.existsSync(path.join(dir, 'index.html')) ? fs.readFileSync(path.join(dir, 'index.html'), 'utf8') : '';
  ok(html.length > 0, `${id}: có cảnh demo`);
  if (!html) continue;
  const r = lintScene(dir);
  ok(r.errors.length === 0, `${id}: cảnh demo qua lintScene`, r.errors.join('; '));
  ok(r.meta && r.meta.width === 1080 && r.meta.height === 1920, `${id}: cảnh demo khung 1080×1920`);
  ok(/const VARIANT = 'a';/.test(html) && ['a', 'b', 'c'].every((v) => new RegExp(`\\b${v}: \\{`).test(html)), `${id}: cảnh demo có 3 biến thể a/b/c chọn bằng VARIANT`);
  ok(!BANNED.test(html), `${id}: cảnh demo không có từ cấm`);
  ok(/[Nn]guồn|minh hoạ/.test(html), `${id}: cảnh demo ghi nguồn hoặc "minh hoạ"`);
  ok(BEATS[id] && BEATS[id].hook < BEATS[id].mid && BEATS[id].mid < BEATS[id].peak && BEATS[id].peak < BEATS[id].end && BEATS[id].end <= 8, `${id}: có 4 mốc keyframe tăng dần trong 0–8 s`);
}

// ---------- render(t) tất định: chạy cảnh demo trong DOM giả, ghi mọi lệnh vẽ canvas ----------
function fakeCtx(log) {
  const target = {
    measureText: (s) => ({ width: String(s).length * 20 }),
    createLinearGradient: () => ({ addColorStop: () => {} }), createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}), getLineDash: () => [], isPointInPath: () => false,
  };
  return new Proxy(target, {
    get(_, k) { if (k in target) return target[k]; return (...a) => { log.push(String(k) + '(' + a.map((x) => (typeof x === 'number' ? x.toFixed(2) : typeof x === 'object' ? '#' : String(x))).join(',') + ')'); }; },
    set(_, k, v) { if (typeof v !== 'function') log.push(String(k) + '=' + (typeof v === 'object' ? '#' : v)); return true; },
  });
}
function fakeEl(log) {
  const style = new Proxy({}, { set(o, k, v) { log.push('css.' + String(k) + '=' + v); o[k] = v; return true; } });
  const el = {
    style, dataset: {}, children: [], classList: { add() {}, remove() {}, toggle() {} },
    getContext: () => fakeCtx(log), setAttribute(k, v) { log.push('attr.' + k + '=' + v); }, getAttribute: () => null,
    appendChild(c) { return c; }, append() {}, querySelector: () => fakeEl(log), querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 100, height: 40, left: 0, top: 0 }),
    set textContent(v) { log.push('text=' + v); }, get textContent() { return ''; }, set innerHTML(v) { log.push('html=' + v); }, get innerHTML() { return ''; },
    offsetWidth: 100, offsetHeight: 40, width: 1080, height: 1920,
  };
  return el;
}
function runScene(id, variant) {
  const html = rd(`scripts/explainer-demo/${id}/index.html`).replace(/const VARIANT = '[abc]';/, `const VARIANT = '${variant}';`);
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim());
  const libs = [...html.matchAll(/<script src="\.\/lib\/runtime\/([\w.-]+)"/g)].map((m) => rd(`engine/runtime/${m[1]}`));
  const log = [];
  let def = null;
  const els = {};
  const document = { getElementById: (k) => (els[k] ||= fakeEl(log)), querySelector: () => fakeEl(log), querySelectorAll: () => [], createElement: () => fakeEl(log), fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]), forEach() {} }, body: fakeEl(log) };
  const sandbox = { window: {}, document, console: { log() {}, error() {}, warn() {} }, Math, Promise, Object, Array, JSON, Number, String, Set, Map, isFinite, setTimeout: () => 0 };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const s of libs) vm.runInContext(s, sandbox);
  // thay define để lấy render(t)/setup mà không cần GSAP
  sandbox.VideoScene.define = (o) => { def = o; };
  for (const s of scripts) vm.runInContext(s, sandbox, { filename: `${id}.html` });
  return { def, log };
}
for (const id of NEW_IDS) {
  if (!has(`scripts/explainer-demo/${id}/index.html`)) continue;
  let det = true; let moves = true; let errMsg = '';
  try {
    for (const v of ['a', 'b', 'c']) {
      const A = runScene(id, v), B = runScene(id, v);
      if (A.def.setup) { try { A.def.setup(); B.def.setup(); } catch { /* setup chỉ chờ font */ } }
      const snap = (S, t) => { S.log.length = 0; S.def.render(t); return S.log.join('|'); };
      const times = [0.6, 3.3, 6.0, 7.7, 2.2];
      const a1 = times.map((t) => snap(A, t));
      const b1 = [...times].reverse().map((t) => snap(B, t)).reverse(); // thứ tự seek ngược vẫn ra cùng khung
      if (a1.some((x, i) => x !== b1[i]) || snap(A, 3.3) !== a1[1]) det = false;
      if (new Set(a1).size < 4) moves = false;
    }
  } catch (e) { det = false; errMsg = e.message; }
  ok(det, `${id}: render(t) tất định (seek xuôi/ngược/lặp ra cùng lệnh vẽ, 3 biến thể)`, errMsg);
  ok(moves, `${id}: các mốc hook/giữa/cao trào/kết khác nhau (cảnh có chuyển động)`);
}

// ---------- nhóm explainer ở mọi chỗ lọc ----------
const i18n = rd('server/public/i18n.js');
ok((i18n.match(/'cat\.explainer':/g) || []).length === 2 && i18n.includes("'cat.explainer': 'Giải thích'") && i18n.includes("'cat.explainer': 'Explainer'"), 'i18n có cat.explainer VI + EN');
const app = rd('server/public/app.js');
ok(/const CATS = \[[^\]]*'explainer'/.test(app) && /\(x\.also \|\| \[\]\)\.includes\(cat\)/.test(app), 'app.js CATS có explainer + lọc theo also');
ok(/data-cat="explainer"[^>]*data-i18n="cat\.explainer"/.test(rd('server/public/index.html')), 'index.html có chip Giải thích');
ok(/'explainer'\]\.map/.test(rd('server/public/learn-panel.js')), 'learn-panel có lựa chọn explainer');
ok(/explainer: 'Giải thích'/.test(rd('server/server.mjs')) && /also: t\.also/.test(rd('server/server.mjs')), 'server CAT_LABEL có explainer + trả also');
const mcp = rd('mcp/server.mjs');
ok(/z\.enum\(\[[^\]]*'explainer'\]/.test(mcp) && /\(t\.also \|\| \[\]\)\.includes\(category\)/.test(mcp), 'MCP list_templates nhận explainer + lọc theo also');
const lt = JSON.parse(rd('packages/lumreels-mcp/tools.json')).tools.find((x) => x.name === 'list_templates');
ok(lt && lt.inputSchema.properties.category.enum.includes('explainer'), 'tools.json list_templates có explainer');
ok(/faceless\|ads\|multi-style\|viet-nam\|explainer/.test(rd('cli.mjs')), 'CLI learn --category có explainer');
ok(/data-value="explainer"/.test(rd('site/src/index.html')) && /COUNT_EXPLAINER/.test(rd('site/build.mjs')) && /dataset\.group\.split/.test(rd('site/src/app.js')), 'site có chip + đếm + lọc nhiều nhóm');
ok(/`explainer`/.test(rd('skills/make-video/SKILL.md')), 'SKILL.md nhắc category explainer');
ok(/also/.test(rd('scripts/sync-catalog.mjs')), 'sync-catalog giữ also');

// ---------- worldmap.js ----------
const wsrc = rd('engine/runtime/worldmap.js');
ok(!/Math\.random|Date\.now|performance\.now|new Date\s*\(|fetch\s*\(/.test(wsrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'worldmap.js không random/đồng hồ/mạng');
const sb = { window: {} }; vm.runInNewContext(wsrc, sb);
const WM = sb.window.WorldMap;
ok(WM && typeof WM.grid === 'function', 'worldmap.js gắn window.WorldMap');
const probes = [['VNM', 106, 16], ['USA', -98, 39], ['BRA', -50, -10], ['AUS', 134, -25], ['IND', 78, 22], ['GBR', -1.5, 52.5], ['JPN', 139.5, 36], ['ZAF', 24, -30], ['FRA', 2.5, 46.5], ['EGY', 30, 26], ['CHN', 105, 34], ['RUS', 90, 62]];
const wrong = probes.filter(([iso, lon, lat]) => WM.countryAt(lon, lat) !== iso).map(([iso, lon, lat]) => `${iso}→${WM.countryAt(lon, lat)}`);
ok(wrong.length === 0, 'countryAt đúng ở tâm 12 nước lớn', wrong.join(','));
ok(WM.countryAt(-150, 0) === null && WM.countryAt(-30, 30) === null && WM.countryAt(80, -20) === null, 'giữa đại dương không có nước');
const g2 = WM.grid(2);
ok(g2.length > 2500 && g2.length < 6000 && WM.grid(2) === g2, `grid(2) ra ${g2.length} ô đất và có cache`);
ok(WM.ISOS.length >= 140 && WM.ISOS.every((i) => WM.name(i, 'vi') && WM.name(i, 'en') && WM.center(i)), `${WM.ISOS.length} nước có tên VI/EN + tâm`);
const v = { cx: 540, cy: 960, lon: 10, lat: 20, ppd: 4 };
const pr = WM.project(10, 20, v); const pr2 = WM.project(20, 30, v);
ok(pr[0] === 540 && pr[1] === 960 && pr2[0] === 580 && pr2[1] === 920, 'project: tâm view ra tâm khung, bắc lên trên');
const mid = WM.lerpView({ cx: 0, cy: 0, lon: 0, lat: 0, ppd: 2 }, { cx: 0, cy: 0, lon: 10, lat: 0, ppd: 8 }, 0.5);
ok(Math.abs(mid.ppd - 4) < 1e-9 && mid.lon === 5, 'lerpView: zoom theo hàm mũ, tâm tuyến tính');
const auth = rd('engine/AUTHORING.md');
ok(/## 12\. Bản đồ thế giới dùng chung/.test(auth), 'AUTHORING có mục bản đồ thế giới');
ok(slimAuthoring(auth, rd('templates/guidance/201.md')).includes('## 12. Bản đồ thế giới') && !slimAuthoring(auth, rd('templates/guidance/009.md')).includes('## 12. Bản đồ thế giới'), 'đề chỉ nạp mục bản đồ cho mẫu có WorldMap');

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
