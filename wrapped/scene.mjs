// Dựng cảnh "Claude Code Wrapped" từ số liệu (wrapped/stats.mjs): 1 file index.html tự chứa + audio.json. Không cần LLM.
// 3–7 phân cảnh tuỳ mục người dùng bật: mở đầu · số lời nhắn · ngày + chuỗi · giờ vàng · dự án · tool + model · thẻ tổng kết.
// Chữ người dùng (tên thư mục dự án, tên tool) chỉ vào DOM bằng textContent; dữ liệu nhúng JSON đã thoát '<'.
import { WRAPPED_ITEMS, dayKey } from './stats.mjs';
import { MUSIC_STYLES } from '../engine/audio/music.mjs';

export const W = 1080, H = 1920;
export const MIN_DURATION = 10, MAX_DURATION = 90, DEFAULT_DURATION = 30;
export const WRAPPED_MUSIC = ['upbeat', 'epic', 'retro-8bit', 'chill', 'none'];

const T = {
  vi: {
    sub: 'Một năm code cùng Claude', range: (a, b) => `Log trên máy: ${a} – ${b}`,
    volK: 'Bạn đã nhắn Claude', volU: 'lời nhắn', sessions: 'phiên làm việc', replies: 'câu trả lời', tokens: 'token đã qua tay',
    daysU: 'ngày', daysK: 'có code cùng Claude', streak: (n) => `Chuỗi dài nhất: ${n} ngày liền`, busiest: (d, n) => `Ngày bận nhất ${d}: ${n} lời nhắn`,
    hoursK: 'Giờ vàng của bạn', persona: { owl: 'Cú đêm', early: 'Chim dậy sớm', day: 'Dân giờ hành chính', evening: 'Ca tối chăm chỉ' },
    projK: 'Nơi bạn ở lâu nhất', projU: 'lời nhắn', projN: (n) => `${n} dự án trong năm`, anon: (i) => `Dự án ${'ABCDE'[i]}`,
    toolK: 'Tool Claude dùng nhiều nhất', toolU: (n) => `${n} lần gọi tool`, model: 'Model ruột',
    outK: (y) => `${y} của bạn`, tPrompts: 'lời nhắn', tDays: 'ngày code', tStreak: 'ngày liền', tTool: 'tool số 1', tTokens: 'token', tHour: 'giờ vàng', tSessions: 'phiên',
    foot: 'Dựng bằng LumReels · số liệu đọc ngay trên máy',
    months: ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'],
    date: (k) => `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`,
  },
  en: {
    sub: 'Your year of coding with Claude', range: (a, b) => `Local logs: ${a} – ${b}`,
    volK: 'You sent Claude', volU: 'prompts', sessions: 'sessions', replies: 'replies', tokens: 'tokens processed',
    daysU: 'days', daysK: 'coding with Claude', streak: (n) => `Longest streak: ${n} days in a row`, busiest: (d, n) => `Busiest day ${d}: ${n} prompt${n === '1' ? '' : 's'}`,
    hoursK: 'Your power hour', persona: { owl: 'Night owl', early: 'Early bird', day: 'Nine-to-fiver', evening: 'Evening shifter' },
    projK: 'Where you spent your time', projU: 'prompts', projN: (n) => `${n} project${n === '1' ? '' : 's'} this year`, anon: (i) => `Project ${'ABCDE'[i]}`,
    toolK: "Claude's favourite tools", toolU: (n) => `${n} tool call${n === '1' ? '' : 's'}`, model: 'Go-to model',
    outK: (y) => `Your ${y}`, tPrompts: 'prompts', tDays: 'active days', tStreak: 'day streak', tTool: 'top tool', tTokens: 'tokens', tHour: 'power hour', tSessions: 'sessions',
    foot: 'Made with LumReels · stats read on your machine',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    date: (k) => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8))}`,
  },
};

/** 1947 → '1.947' (vi) / '1,947' (en). */
export function fmtInt(n, lang = 'vi') {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'vi' ? '.' : ',');
}
/** 12914188116 → '12,9 tỷ' (vi) / '12.9B' (en). */
export function fmtCompact(n, lang = 'vi') {
  n = Number(n) || 0;
  const units = lang === 'vi' ? [[1e9, ' tỷ'], [1e6, ' triệu'], [1e3, ' nghìn']] : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [v, u] of units) {
    if (n >= v) {
      const x = n / v;
      const s = x >= 100 ? String(Math.round(x)) : x.toFixed(1).replace(/\.0$/, '');
      return (lang === 'vi' ? s.replace('.', ',') : s) + u;
    }
  }
  return fmtInt(n, lang);
}

/** Chuẩn hoá tuỳ chọn dựng. hide: mảng mục trong WRAPPED_ITEMS. */
export function normalizeOptions(o = {}) {
  const lang = o.lang === 'en' ? 'en' : 'vi';
  const hide = new Set((Array.isArray(o.hide) ? o.hide : String(o.hide || '').split(',')).map((x) => String(x).trim()).filter(Boolean));
  for (const h of hide) if (!WRAPPED_ITEMS.includes(h)) throw new Error(`mục không có: ${h} (có: ${WRAPPED_ITEMS.join(', ')})`);
  let durationS = o.durationS === undefined || o.durationS === null || o.durationS === '' ? DEFAULT_DURATION : Math.round(Number(o.durationS));
  if (!Number.isFinite(durationS) || durationS < MIN_DURATION || durationS > MAX_DURATION) throw new Error(`thời lượng phải từ ${MIN_DURATION} đến ${MAX_DURATION} giây`);
  const music = o.music === undefined || o.music === null || o.music === '' ? 'upbeat' : String(o.music);
  if (!WRAPPED_MUSIC.includes(music) || (music !== 'none' && !MUSIC_STYLES.includes(music))) throw new Error(`nhạc không có: ${music} (có: ${WRAPPED_MUSIC.join(', ')})`);
  return { lang, hide: [...hide], anonProjects: o.anonProjects === undefined || o.anonProjects === null ? true : !!o.anonProjects, durationS, music }; // tên dự án mặc định ẩn
}

/** Ô lịch nhiệt: 2 nửa năm (T1–T6, T7–T12), cột = tuần (thứ Hai đầu tuần), hàng = thứ. */
function heatCells(stats) {
  const y = stats.year;
  const counts = stats.days || {};
  const vals = Object.values(counts).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => vals.length ? vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] : 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  const st = stats.longestStreak || {};
  const cells = [];
  for (const half of [0, 1]) {
    const start = new Date(y, half ? 6 : 0, 1, 12);
    const end = new Date(y, half ? 12 : 6, 1, 12);
    const wd0 = (start.getDay() + 6) % 7; // thứ Hai = 0
    for (let d = new Date(start), i = 0; d < end; d.setDate(d.getDate() + 1), i++) {
      const k = dayKey(d);
      const n = counts[k] || 0;
      const lv = n <= 0 ? 0 : n <= q1 ? 1 : n <= q2 ? 2 : n <= q3 ? 3 : 4;
      cells.push({ h: half, c: Math.floor((i + wd0) / 7), r: (d.getDay() + 6) % 7, lv, s: st.from && k >= st.from && k <= st.to ? 1 : 0 });
    }
  }
  return cells;
}

/** Lên kế hoạch phân cảnh từ số liệu + tuỳ chọn. Trả { scenes:[{kind,…}], hidden }. */
export function planScenes(stats, opts) {
  const o = normalizeOptions(opts);
  const L = T[o.lang];
  const on = (k) => !o.hide.includes(k);
  const fi = (n) => fmtInt(n, o.lang);
  const out = [];
  out.push({ kind: 'intro', year: String(stats.year), sub: L.sub, range: stats.range?.first ? L.range(L.date(stats.range.first), L.date(stats.range.last)) : '' });
  if (on('volume') && stats.prompts > 0) {
    const rows = [[fi(stats.sessions), L.sessions], [fi(stats.replies), L.replies]];
    if (on('tokens') && stats.tokens?.hasData) rows.push([fmtCompact(stats.tokens.total, o.lang), L.tokens]);
    out.push({ kind: 'volume', k: L.volK, n: stats.prompts, u: L.volU, rows });
  }
  if (on('days') && stats.activeDays > 0) {
    out.push({ kind: 'days', n: stats.activeDays, u: L.daysU, k: L.daysK, streak: stats.longestStreak?.days > 1 ? L.streak(stats.longestStreak.days) : '',
      busiest: stats.busiestDay ? L.busiest(L.date(stats.busiestDay.date), fi(stats.busiestDay.count)) : '', cells: heatCells(stats), months: L.months });
  }
  if (on('hours') && stats.peakHour != null) {
    out.push({ kind: 'hours', k: L.hoursK, hour: `${String(stats.peakHour).padStart(2, '0')}:00`, peak: stats.peakHour, persona: L.persona[stats.persona] || '', bars: stats.hours });
  }
  if (on('projects') && stats.projects?.length) {
    const list = stats.projects.slice(0, 3).map((p, i) => ({ name: o.anonProjects ? L.anon(i) : p.name, n: p.prompts, v: fi(p.prompts) + ' ' + L.projU }));
    out.push({ kind: 'projects', k: L.projK, list, note: L.projN(fi(stats.projectCount)) });
  }
  const showTools = on('tools') && stats.tools?.length;
  const showModel = on('models') && stats.models?.length;
  if (showTools || showModel) {
    const m = showModel ? stats.models[0] : null;
    const share = m ? Math.round((m.count / stats.models.reduce((a, b) => a + b.count, 0)) * 100) : 0;
    out.push({ kind: 'tools', k: showTools ? L.toolK : L.model, list: showTools ? stats.tools.slice(0, 5).map((x) => ({ name: x.name, n: x.count, v: fi(x.count) })) : [],
      total: showTools ? L.toolU(fi(stats.toolUses)) : '', model: m ? { label: L.model, name: m.name, share: `${share}%` } : null });
  }
  // thẻ cuối: tối đa 4 ô, theo mục đang bật
  const tiles = [];
  if (on('volume') && stats.prompts) tiles.push([stats.prompts < 100000 ? fi(stats.prompts) : fmtCompact(stats.prompts, o.lang), L.tPrompts]);
  if (on('days') && stats.activeDays) tiles.push([fi(stats.activeDays), L.tDays]);
  if (on('days') && stats.longestStreak?.days > 1) tiles.push([fi(stats.longestStreak.days), L.tStreak]);
  if (on('tools') && stats.tools?.[0]) tiles.push([stats.tools[0].name, L.tTool]);
  if (on('tokens') && stats.tokens?.hasData) tiles.push([fmtCompact(stats.tokens.total, o.lang), L.tTokens]);
  if (on('hours') && stats.peakHour != null) tiles.push([`${String(stats.peakHour).padStart(2, '0')}:00`, L.tHour]);
  if (on('volume') && stats.sessions) tiles.push([fi(stats.sessions), L.tSessions]);
  out.push({ kind: 'outro', k: L.outK(stats.year), tiles: tiles.slice(0, 4), foot: L.foot });
  return { scenes: out, opts: o };
}

const PALETTE = {
  intro: { bg: '#111015', ink: '#FFFFFF', acc: '#FF6B2C' },
  volume: { bg: '#FF6B2C', ink: '#170A03', acc: '#170A03' },
  days: { bg: '#2B28D9', ink: '#FFFFFF', acc: '#FFE14D' },
  hours: { bg: '#0E0E13', ink: '#FFFFFF', acc: '#3DDC97' },
  projects: { bg: '#FFE14D', ink: '#141414', acc: '#141414' },
  tools: { bg: '#3DDC97', ink: '#0B1F16', acc: '#0B1F16' },
  outro: { bg: '#111015', ink: '#FFFFFF', acc: '#FF6B2C' },
};

/** Gắn mốc thời gian cho từng phân cảnh: mở đầu 0.8, thẻ cuối 1.3, còn lại 1 (theo trọng số). */
export function timeline(scenes, durationS) {
  const wt = (k) => (k === 'intro' ? 0.8 : k === 'outro' ? 1.3 : 1);
  const sum = scenes.reduce((a, s) => a + wt(s.kind), 0);
  let t = 0;
  return scenes.map((s) => { const d = (durationS * wt(s.kind)) / sum; const r = { ...s, start: +t.toFixed(3), end: +(t + d).toFixed(3) }; t += d; return r; });
}

/** audio.json: nhạc + whoosh mỗi lần chuyển cảnh + tiếng chốt số. */
export function buildAudio(scenes, music) {
  const sfx = [{ t: 0.15, name: 'impact', gain: -8 }];
  for (const s of scenes) {
    if (s.kind === 'intro') continue;
    sfx.push({ t: Math.max(0, s.start - 0.05), name: 'whoosh', gain: -9 });
    if (s.kind === 'outro') sfx.push({ t: s.start + 0.7, name: 'success', gain: -6 });
    else if (s.kind === 'volume' || s.kind === 'days') sfx.push({ t: s.start + 1.25, name: 'pop', gain: -10 });
  }
  return { music: music === 'none' ? null : { style: music, gain: -7 }, sfx, voice: null };
}

/** Thoát JSON để nhúng an toàn trong <script>. */
const safeJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** Dựng { html, audio, plan } từ số liệu. */
export function buildScene(stats, options = {}) {
  const { scenes, opts } = planScenes(stats, options);
  const tl = timeline(scenes, opts.durationS).map((s) => ({ ...s, pal: PALETTE[s.kind] }));
  const data = { dur: opts.durationS, lang: opts.lang, scenes: tl };
  const html = SCENE_HTML(opts.durationS, opts.lang, safeJson(data));
  return { html, audio: buildAudio(tl, opts.music), plan: tl.map(({ kind, start, end }) => ({ kind, start, end })), opts };
}

const SCENE_HTML = (dur, lang, dataJson) => `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<link rel="stylesheet" href="./lib/fonts/fonts.css" />
<script src="./lib/vendor/gsap.min.js"></script>
<script src="./lib/runtime/scene.js"></script>
<style>
  html, body { margin:0; width:${W}px; height:${H}px; overflow:hidden; background:#111015; }
  #root { position:relative; width:${W}px; height:${H}px; overflow:hidden; font-family:'Be Vietnam Pro', sans-serif; }
  .sc { position:absolute; inset:0; overflow:hidden; display:none; }
  .ghost { position:absolute; left:-80px; top:120px; font:400 520px/0.9 'Anton', sans-serif; color:transparent; -webkit-text-stroke:3px currentColor; paint-order:stroke fill; opacity:.13; white-space:nowrap; transform-origin:0 0; }
  .pad { position:absolute; left:80px; right:80px; }
  .kick { font:700 46px/1.2 'Space Grotesk', sans-serif; letter-spacing:.02em; text-transform:uppercase; }
  .big { font:400 300px/0.95 'Anton', sans-serif; letter-spacing:-.01em; white-space:nowrap; }
  .unit { font:800 72px/1.1 'Be Vietnam Pro', sans-serif; }
  .row { display:flex; align-items:baseline; gap:24px; font:700 52px/1.25 'Be Vietnam Pro', sans-serif; margin-top:18px; }
  .row b { font:400 96px/1 'Anton', sans-serif; min-width:0; }
  .rule { height:10px; border-radius:5px; margin:36px 0 28px; transform-origin:0 50%; }
  .note { font:500 40px/1.35 'Be Vietnam Pro', sans-serif; opacity:.85; }
  .cell { position:absolute; width:28px; height:28px; border-radius:6px; }
  .bar { position:absolute; bottom:0; width:30px; border-radius:8px 8px 3px 3px; transform-origin:50% 100%; }
  .lst { display:flex; flex-direction:column; gap:34px; }
  .it .nm { font:800 62px/1.15 'Be Vietnam Pro', sans-serif; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .it .rk { font:400 62px/1 'Anton', sans-serif; margin-right:22px; }
  .it .trk { height:22px; border-radius:11px; margin-top:14px; position:relative; overflow:hidden; }
  .it .fill { position:absolute; left:0; top:0; bottom:0; border-radius:11px; transform-origin:0 50%; }
  .it .v { font:700 38px/1.2 'Space Grotesk', sans-serif; margin-top:10px; opacity:.85; }
  .chip { display:inline-flex; align-items:baseline; gap:18px; padding:22px 34px; border-radius:999px; font:700 44px/1.1 'Be Vietnam Pro', sans-serif; }
  .chip b { font:800 56px/1 'Be Vietnam Pro', sans-serif; }
  .card { position:absolute; left:70px; right:70px; top:300px; bottom:330px; border-radius:48px; padding:72px 64px; box-sizing:border-box; display:flex; flex-direction:column; justify-content:center; }
  .tiles { display:grid; grid-template-columns:1fr 1fr; gap:72px 40px; margin-top:80px; }
  .tile b { display:block; font:400 120px/1 'Anton', sans-serif; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .tile span { display:block; font:700 40px/1.25 'Be Vietnam Pro', sans-serif; margin-top:12px; opacity:.8; }
  .foot { position:absolute; left:80px; right:80px; bottom:150px; font:600 36px/1.35 'Be Vietnam Pro', sans-serif; opacity:.75; text-align:center; }
  .mlabel { position:absolute; font:700 32px/1 'Space Grotesk', sans-serif; opacity:.8; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${dur}" data-fps="30" data-width="${W}" data-height="${H}"></div>
<script>
(function () {
  var D = ${dataJson};
  var root = document.getElementById('root');
  var E = VideoScene.ease, P = VideoScene.prog;
  var TR = 0.38; // thời gian quét chuyển cảnh
  var SEP = D.lang === 'vi' ? '.' : ',';
  function fmt(n) { return String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, SEP); }
  function el(tag, cls, text, parent, style) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    if (style) for (var k in style) e.style[k] = style[k];
    if (parent) parent.appendChild(e);
    return e;
  }
  // phần tử bay vào: [el, trễ, dy]
  function inn(x, lt) { var k = E.outCubic(P(lt, x.d, 0.45)); x.e.style.opacity = k; x.e.style.transform = 'translateY(' + ((1 - k) * x.dy) + 'px)'; }
  var S = [];
  function setup() {
    D.scenes.forEach(function (s, i) {
      var p = s.pal;
      var box = el('div', 'sc', null, root, { background: p.bg, color: p.ink, zIndex: String(i + 1) });
      var ghost = el('div', 'ghost', s.kind === 'intro' || s.kind === 'outro' ? D.scenes[0].year : String(i).padStart(2, '0'), box);
      var a = { s: s, box: box, ghost: ghost, ins: [], fx: [] };
      var add = function (e, d, dy) { a.ins.push({ e: e, d: d, dy: dy == null ? 60 : dy }); return e; };
      if (s.kind === 'intro') {
        var w = el('div', 'pad', null, box, { top: '520px' });
        add(el('div', 'kick', 'Claude Code', w, { color: p.acc, fontSize: '64px' }), -0.45); // khung đầu (ảnh bìa) đã có chữ
        add(el('div', 'big', 'WRAPPED', w, { fontSize: '210px', marginTop: '20px' }), -0.3, 90);
        a.year = add(el('div', 'big', s.year, w, { color: p.acc, fontSize: '360px', marginTop: '10px' }), -0.15, 120);
        add(el('div', 'unit', s.sub, w, { fontSize: '56px', marginTop: '40px' }), 0.4);
        if (s.range) add(el('div', 'note', s.range, w, { marginTop: '24px' }), 0.6);
      } else if (s.kind === 'volume') {
        var w2 = el('div', 'pad', null, box, { top: '520px' });
        add(el('div', 'kick', s.k, w2), 0.2);
        a.num = add(el('div', 'big', '0', w2, { marginTop: '30px' }), 0.3, 80);
        a.numTarget = s.n;
        add(el('div', 'unit', s.u, w2), 0.55);
        a.rule = el('div', 'rule', null, w2, { background: p.acc });
        s.rows.forEach(function (r, j) { var row = add(el('div', 'row', null, w2), 0.9 + j * 0.18); el('b', null, r[0], row); el('span', null, r[1], row); });
      } else if (s.kind === 'days') {
        var w3 = el('div', 'pad', null, box, { top: '260px' });
        var top = add(el('div', null, null, w3, { display: 'flex', alignItems: 'baseline', gap: '28px' }), 0.2, 80);
        a.num = el('div', 'big', '0', top, { fontSize: '280px' }); a.numTarget = s.n;
        el('div', 'unit', s.u, top);
        add(el('div', 'kick', s.k, w3, { marginTop: '10px' }), 0.4);
        if (s.streak) add(el('div', 'chip', s.streak, w3, { background: p.acc, color: '#141414', marginTop: '40px' }), 1.3);
        var grid = el('div', null, null, box, { position: 'absolute', left: '81px', top: '1000px', width: '918px', height: '560px' });
        a.cells = s.cells.map(function (c) {
          var e = el('div', 'cell', null, grid, { left: (c.c * 34) + 'px', top: (c.h * 290 + c.r * 34) + 'px',
            background: c.lv ? p.acc : 'rgba(255,255,255,.14)', opacity: '0' });
          if (c.s) e.style.boxShadow = '0 0 16px 3px rgba(255,225,77,.85)'; // chuỗi dài nhất: phát sáng
          return { e: e, c: c, lv: c.lv ? (0.4 + c.lv * 0.15) : 1 };
        });
        if (s.busiest) add(el('div', 'note', s.busiest, box, { position: 'absolute', left: '80px', right: '80px', top: '1620px' }), 1.6);
      } else if (s.kind === 'hours') {
        var w4 = el('div', 'pad', null, box, { top: '300px' });
        add(el('div', 'kick', s.k, w4, { color: p.acc }), 0.2);
        add(el('div', 'big', s.hour, w4, { marginTop: '30px' }), 0.35, 90);
        if (s.persona) add(el('div', 'chip', s.persona, w4, { background: p.acc, color: '#0B1F16', marginTop: '40px' }), 0.7);
        var chart = el('div', null, null, box, { position: 'absolute', left: '80px', width: '920px', top: '1080px', height: '520px' });
        var mx = Math.max.apply(null, s.bars) || 1;
        a.bars = s.bars.map(function (v, h) {
          var e = el('div', 'bar', null, chart, { left: (h * 38.4 + 4) + 'px', height: Math.max(8, v / mx * 520) + 'px',
            background: h === s.peak ? '#FFE14D' : p.acc, opacity: h === s.peak ? '1' : '0.75' });
          return { e: e, h: h };
        });
        [0, 6, 12, 18].forEach(function (h) { el('div', 'mlabel', String(h).padStart(2, '0') + 'h', box, { left: (80 + h * 38.4) + 'px', top: '1625px' }); });
      } else if (s.kind === 'projects') {
        var w5 = el('div', 'pad', null, box, { top: '480px' });
        add(el('div', 'kick', s.k, w5), 0.2);
        var lst = el('div', 'lst', null, w5, { marginTop: '80px' });
        var mx2 = s.list[0] ? s.list[0].n || 1 : 1;
        a.fills = [];
        s.list.forEach(function (it, j) {
          var row = add(el('div', 'it', null, lst), 0.45 + j * 0.22, 70);
          var nm = el('div', 'nm', null, row); el('span', 'rk', '#' + (j + 1), nm); el('span', null, it.name, nm);
          var trk = el('div', 'trk', null, row, { background: 'rgba(0,0,0,.12)' });
          a.fills.push({ e: el('div', 'fill', null, trk, { background: p.acc, width: Math.max(4, it.n / mx2 * 100) + '%' }), d: 0.6 + j * 0.22 });
          el('div', 'v', it.v, row);
        });
        add(el('div', 'note', s.note, w5, { marginTop: '70px' }), 1.4);
      } else if (s.kind === 'tools') {
        var w6 = el('div', 'pad', null, box, { top: '300px' });
        add(el('div', 'kick', s.k, w6), 0.2);
        var lst2 = el('div', 'lst', null, w6, { marginTop: '64px', gap: '26px' });
        var mx3 = s.list[0] ? s.list[0].n || 1 : 1;
        a.fills = [];
        s.list.forEach(function (it, j) {
          var row = add(el('div', 'it', null, lst2), 0.4 + j * 0.15, 60);
          var nm = el('div', 'nm', null, row, { fontSize: '54px' }); el('span', 'rk', '#' + (j + 1), nm, { fontSize: '54px' }); el('span', null, it.name, nm);
          var trk = el('div', 'trk', null, row, { background: 'rgba(0,0,0,.12)', height: '18px' });
          a.fills.push({ e: el('div', 'fill', null, trk, { background: p.acc, width: Math.max(4, it.n / mx3 * 100) + '%' }), d: 0.5 + j * 0.15 });
          el('div', 'v', it.v, row, { fontSize: '34px', marginTop: '6px' });
        });
        if (s.total) add(el('div', 'note', s.total, w6, { marginTop: '44px' }), 1.3);
        if (s.model) {
          var ch = add(el('div', 'chip', null, w6, { background: '#0B1F16', color: '#3DDC97', marginTop: s.list.length ? '44px' : '120px' }), s.list.length ? 1.5 : 0.5);
          el('span', null, s.model.label, ch); el('b', null, s.model.name, ch); el('span', null, s.model.share, ch);
        }
      } else if (s.kind === 'outro') {
        var card = add(el('div', 'card', null, box, { background: '#1E1C26', border: '4px solid ' + p.acc }), 0.15, 120);
        el('div', 'kick', s.k, card, { color: p.acc, fontSize: '60px' });
        el('div', 'big', 'WRAPPED', card, { fontSize: '170px', marginTop: '18px' });
        var tiles = el('div', 'tiles', null, card);
        s.tiles.forEach(function (tl, j) { var x = add(el('div', 'tile', null, tiles), 0.6 + j * 0.15, 50); el('b', null, tl[0], x); el('span', null, tl[1], x); });
        add(el('div', 'foot', s.foot, box), 1.3, 30);
      }
      S.push(a);
    });
  }
  function render(t) {
    for (var i = 0; i < S.length; i++) {
      var a = S[i], s = a.s, lt0 = t - s.start;
      // cảnh ngắn (video ngắn, nhiều mục) thì tăng tốc chuyển động cho kịp xong: nhịp gốc thiết kế cho cảnh ~3,6 s
      var lt = lt0 * Math.max(1, 3.6 / (s.end - s.start));
      var next = S[i + 1];
      var visible = lt0 >= 0 && (!next || t < next.s.start + TR + 0.02);
      a.box.style.display = visible ? 'block' : 'none';
      if (!visible) continue;
      // quét từ dưới lên khi vào cảnh (trừ cảnh đầu)
      var k = i === 0 ? 1 : E.inOutCubic(P(lt0, 0, TR));
      a.box.style.clipPath = k >= 1 ? 'none' : 'inset(' + ((1 - k) * 100) + '% 0 0 0)';
      a.ghost.style.transform = 'translateX(' + (-lt0 * 60) + 'px) rotate(-8deg)';
      for (var j = 0; j < a.ins.length; j++) inn(a.ins[j], lt);
      if (a.num) a.num.textContent = fmt(a.numTarget * E.outExpo(P(lt, 0.35, 1.0)));
      if (a.rule) a.rule.style.transform = 'scaleX(' + E.outCubic(P(lt, 0.7, 0.5)) + ')';
      if (a.cells) for (var c = 0; c < a.cells.length; c++) {
        var x = a.cells[c], kk = E.outCubic(P(lt, 0.5 + x.c.h * 0.35 + x.c.c * 0.025, 0.3));
        x.e.style.opacity = kk * x.lv; x.e.style.transform = 'scale(' + (0.4 + 0.6 * kk) + ')';
      }
      if (a.bars) for (var b = 0; b < a.bars.length; b++) {
        var y = a.bars[b]; y.e.style.transform = 'scaleY(' + E.outCubic(P(lt, 0.5 + b * 0.035, 0.45)) + ')';
      }
      if (a.fills) for (var f = 0; f < a.fills.length; f++) a.fills[f].e.style.transform = 'scaleX(' + E.outCubic(P(lt, a.fills[f].d, 0.6)) + ')';
      if (a.year) a.year.style.letterSpacing = (0.12 - 0.13 * E.outExpo(P(lt, 0, 1.4))) + 'em';
    }
  }
  VideoScene.define({ duration: ${dur}, fps: 30, width: ${W}, height: ${H}, setup: setup, render: render });
})();
</script>
</body>
</html>
`;
