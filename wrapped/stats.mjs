// "Claude Code Wrapped": đọc log Claude Code trên máy (~/.claude/projects/**/*.jsonl) → số liệu tổng kết năm.
// Chạy hoàn toàn trên máy, không gửi gì ra mạng. KHÔNG giữ nội dung tin nhắn, lệnh, kết quả tool hay đường dẫn đầy đủ:
// kết quả chỉ gồm số đếm, tên tool, tên model và tên THƯ MỤC cuối của dự án (có tuỳ chọn ẩn).
// Đọc theo luồng từng dòng (file có thể vài trăm MB), dòng hỏng / không phải JSON thì đếm vào badLines rồi bỏ qua.
//
// Cấu trúc log (Claude Code 2.x, đọc 12/2026): mỗi dòng 1 object JSON, có `type`:
//   user       → message.role 'user', message.content là chuỗi (lời người gõ) hoặc mảng khối (text | tool_result | image).
//                Bỏ: isMeta, isSidechain (lời agent con), toolUseResult, khối tool_result.
//   assistant  → MỖI khối nội dung 1 dòng, cùng message.id; message.model, message.usage (lặp lại ở mọi khối → gộp theo id).
//                Khối tool_use có name (tên tool).
//   cost-state → totalLinesAdded / totalLinesRemoved cộng dồn của phiên (lấy số lớn nhất mỗi phiên).
//   Còn lại (attachment, api-request-blob, file-history-snapshot…) bỏ qua, không parse cho nhanh.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

export const WRAPPED_ITEMS = ['volume', 'days', 'hours', 'projects', 'tools', 'models', 'tokens'];

/** Năm mặc định: nửa đầu tháng 1 thì lấy năm vừa qua (Wrapped hay làm vào tuần đầu năm mới), còn lại năm hiện tại. */
export function defaultYear(now = new Date()) {
  return now.getMonth() === 0 && now.getDate() <= 15 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Thư mục log mặc định: $CLAUDE_CONFIG_DIR/projects hoặc ~/.claude/projects. */
export function defaultLogDir(env = process.env) {
  const base = env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR) : path.join(os.homedir(), '.claude');
  return path.join(base, 'projects');
}

/** Liệt kê *.jsonl (đệ quy tối đa 4 tầng, bỏ symlink). sidechain = nằm trong thư mục subagents/. */
export function listLogFiles(dir, { maxDepth = 4 } = {}) {
  const out = [];
  const walk = (d, depth) => {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.isSymbolicLink()) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < maxDepth) walk(p, depth + 1); }
      else if (e.isFile() && e.name.endsWith('.jsonl')) out.push(p);
    }
  };
  walk(dir, 0);
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
/** Ngày theo giờ máy: '2026-12-18'. */
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Tên tool để hiện: mcp__<server>__<tool> → <tool> (tên server MCP có thể là id riêng của máy, không đưa lên video). */
export function toolLabel(name) {
  const s = String(name || '').trim();
  const m = /^mcp__.+?__(.+)$/.exec(s);
  const base = (m ? m[1] : s).replace(/[^\w.\- ]+/g, '').slice(0, 32);
  return base || 'tool';
}
/** Tên model gọn: claude-opus-4-5-20251101 → Opus 4.5; lạ thì trả nguyên (cắt 32 ký tự). */
export function modelLabel(id) {
  const s = String(id || '').trim().toLowerCase();
  const m = /^claude-(?:(\d+)-(\d+)-)?(opus|sonnet|haiku|fable)(?:-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?)?/.exec(s);
  if (m) {
    const fam = m[3][0].toUpperCase() + m[3].slice(1);
    const ver = m[4] ? `${m[4]}${m[5] ? '.' + m[5] : ''}` : m[1] ? `${m[1]}.${m[2]}` : '';
    return ver ? `${fam} ${ver}` : fam;
  }
  return s.replace(/[^\w.\- ]+/g, '').slice(0, 32) || 'model';
}
/** Tên thư mục cuối của cwd (Windows hoặc POSIX), không bao giờ cả đường dẫn. */
export function projectLabel(cwd) {
  const s = String(cwd || '').replace(/[\\/]+$/, '');
  const base = s.split(/[\\/]/).pop() || '';
  return base.replace(/[\u0000-\u001f<>]/g, '').slice(0, 40) || null;
}

/** Lời người gõ thật? (không phải tool_result, meta, lời agent con, output lệnh cục bộ). */
function isHumanPrompt(o) {
  if (o.isMeta || o.isSidechain || o.toolUseResult !== undefined) return false;
  const c = o.message?.content;
  if (typeof c === 'string') return c.trim() !== '' && !/^<(local-command-stdout|local-command-stderr|local-command-caveat)/.test(c.trimStart());
  if (Array.isArray(c)) return c.some((b) => b?.type === 'text' && String(b.text || '').trim()) && !c.some((b) => b?.type === 'tool_result');
  return false;
}

/** Tạo bộ cộng dồn rỗng cho 1 năm. */
function newAcc(year) {
  return {
    year, files: 0, filesSkipped: 0, lines: 0, badLines: 0,
    sessions: new Set(), subagents: 0, prompts: 0, promptIds: new Set(),
    replyIds: new Set(), toolIds: new Set(),
    tokens: new Map(), // message.id → {in, cacheW, cacheR, out}
    models: new Map(), tools: new Map(),
    days: new Map(), hours: Array(24).fill(0), weekdays: Array(7).fill(0),
    sessProject: new Map(), projPrompts: new Map(),
    linesBySess: new Map(), modelIds: new Set(), // sessionId → {add, del}
    first: null, last: null,
  };
}

/** Xử lý 1 object log đã parse. */
function feed(acc, o, sidechainFile) {
  const ts = o.timestamp ? new Date(o.timestamp) : null;
  const inYear = ts && !Number.isNaN(ts.getTime()) && ts.getFullYear() === acc.year;
  if (o.type === 'cost-state') {
    // không có timestamp: tính theo startTime của phiên
    const st = Number(o.startTime);
    if (!o.sessionId || !Number.isFinite(st) || new Date(st).getFullYear() !== acc.year) return;
    const cur = acc.linesBySess.get(o.sessionId) || { add: 0, del: 0 };
    acc.linesBySess.set(o.sessionId, { add: Math.max(cur.add, Number(o.totalLinesAdded) || 0), del: Math.max(cur.del, Number(o.totalLinesRemoved) || 0) });
    return;
  }
  if (!inYear) return;
  const side = sidechainFile || !!o.isSidechain;
  if (side) acc._sideHit = true;
  else if (o.sessionId) acc.sessions.add(o.sessionId);
  if (o.sessionId && !side && o.cwd && !acc.sessProject.has(o.sessionId)) {
    const p = projectLabel(o.cwd);
    if (p) acc.sessProject.set(o.sessionId, p);
  }
  if (!acc.first || ts < acc.first) acc.first = ts;
  if (!acc.last || ts > acc.last) acc.last = ts;

  if (o.type === 'user' && o.message?.role === 'user') {
    if (side || !isHumanPrompt(o)) return;
    // phiên tiếp tục (--resume / --continue) có thể chép lại lời cũ sang file mới: gộp theo uuid
    if (o.uuid) { if (acc.promptIds.has(o.uuid)) return; acc.promptIds.add(o.uuid); }
    acc.prompts++;
    const k = dayKey(ts);
    acc.days.set(k, (acc.days.get(k) || 0) + 1);
    acc.hours[ts.getHours()]++;
    acc.weekdays[ts.getDay()]++;
    if (o.sessionId) acc.projPrompts.set(o.sessionId, (acc.projPrompts.get(o.sessionId) || 0) + 1);
    return;
  }
  if (o.type === 'assistant' && o.message) {
    const m = o.message;
    const id = m.id || o.requestId || o.uuid;
    if (id && !side) acc.replyIds.add(id);
    if (id && m.model && m.model !== '<synthetic>' && !acc.modelIds.has(id)) {
      acc.modelIds.add(id);
      const lbl = modelLabel(m.model);
      acc.models.set(lbl, (acc.models.get(lbl) || 0) + 1);
    }
    const u = m.usage;
    if (id && u) {
      const prev = acc.tokens.get(id);
      const cur = { in: Number(u.input_tokens) || 0, cw: Number(u.cache_creation_input_tokens) || 0, cr: Number(u.cache_read_input_tokens) || 0, out: Number(u.output_tokens) || 0 };
      if (!prev) acc.tokens.set(id, cur);
      else acc.tokens.set(id, { in: Math.max(prev.in, cur.in), cw: Math.max(prev.cw, cur.cw), cr: Math.max(prev.cr, cur.cr), out: Math.max(prev.out, cur.out) });
    }
    if (Array.isArray(m.content)) {
      for (const b of m.content) {
        if (b?.type !== 'tool_use' || !b.name) continue;
        const bid = b.id || `${id}:${b.name}`;
        if (acc.toolIds.has(bid)) continue;
        acc.toolIds.add(bid);
        const lbl = toolLabel(b.name);
        acc.tools.set(lbl, (acc.tools.get(lbl) || 0) + 1);
      }
    }
  }
}

/** Đọc 1 file theo luồng. Trả số dòng đã đọc. */
async function readFile(acc, file, sidechainFile) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    acc.lines++;
    if (!line) continue;
    // lọc nhanh trước khi parse: chỉ 3 loại dòng có ích (dòng api-request-blob rất to mà vô ích)
    const head = line.slice(0, 400);
    if (!(line.includes('"type":"user"') || line.includes('"type":"assistant"') || head.includes('"type":"cost-state"'))) {
      if (line[0] !== '{') acc.badLines++;
      continue;
    }
    let o;
    try { o = JSON.parse(line); } catch { acc.badLines++; continue; }
    if (!o || typeof o !== 'object') { acc.badLines++; continue; }
    try { feed(acc, o, sidechainFile); } catch { acc.badLines++; }
  }
}

function topN(map, n) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([name, count]) => ({ name, count }));
}

/** Chuỗi ngày liên tiếp dài nhất trong danh sách 'YYYY-MM-DD' (đã sort). */
export function longestStreak(keys) {
  let best = 0, cur = 0, prev = null, bestEnd = null;
  for (const k of [...keys].sort()) {
    const d = new Date(k + 'T12:00:00');
    cur = prev && Math.round((d - prev) / 86400000) === 1 ? cur + 1 : 1;
    if (cur > best) { best = cur; bestEnd = k; }
    prev = d;
  }
  if (!best) return { days: 0, from: null, to: null };
  const end = new Date(bestEnd + 'T12:00:00');
  return { days: best, from: dayKey(new Date(end - (best - 1) * 86400000)), to: bestEnd };
}

/** Kiểu người code theo giờ cao điểm. */
export function persona(hour) {
  if (hour == null) return null;
  if (hour >= 22 || hour < 4) return 'owl';
  if (hour < 9) return 'early';
  if (hour < 17) return 'day';
  return 'evening';
}

/**
 * Đọc log và trả số liệu năm `year` (mặc định năm hiện tại).
 * opts: { dir, year, onProgress({done,total}) }. Không ném lỗi khi thư mục không có: trả found=false.
 */
export async function collectStats({ dir = defaultLogDir(), year = defaultYear(), onProgress } = {}) {
  year = Number(year);
  if (!Number.isInteger(year) || year < 2024 || year > 2100) throw new Error('năm không hợp lệ: ' + year);
  const acc = newAcc(year);
  const found = fs.existsSync(dir);
  const files = found ? listLogFiles(dir) : [];
  const yearStart = new Date(year, 0, 1).getTime();
  const t0 = Date.now();
  let done = 0;
  if (onProgress) onProgress({ done: 0, total: files.length });
  for (const f of files) {
    done++;
    let st;
    try { st = fs.statSync(f); } catch { continue; }
    // file sửa lần cuối trước năm → chắc chắn không có dòng nào của năm
    if (st.mtimeMs < yearStart) { acc.filesSkipped++; if (onProgress) onProgress({ done, total: files.length }); continue; }
    acc.files++;
    const side = /[\\/]subagents[\\/]/.test(f);
    acc._sideHit = false;
    try { await readFile(acc, f, side); } catch { acc.badLines++; }
    if (side && acc._sideHit) acc.subagents++;
    if (onProgress) onProgress({ done, total: files.length });
  }
  return summarize(acc, { found, totalFiles: files.length, ms: Date.now() - t0 });
}

function summarize(acc, { found, totalFiles, ms }) {
  const tok = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
  for (const v of acc.tokens.values()) { tok.input += v.in; tok.cacheWrite += v.cw; tok.cacheRead += v.cr; tok.output += v.out; }
  const totalTokens = tok.input + tok.cacheWrite + tok.cacheRead + tok.output;
  const dayKeys = [...acc.days.keys()].sort();
  const streak = longestStreak(dayKeys);
  let busiest = null;
  for (const [k, n] of acc.days) if (!busiest || n > busiest.count || (n === busiest.count && k < busiest.date)) busiest = { date: k, count: n };
  const maxH = Math.max(...acc.hours);
  const peakHour = maxH > 0 ? acc.hours.indexOf(maxH) : null;
  const maxW = Math.max(...acc.weekdays);
  // dự án: số lời nhắn theo tên thư mục cuối (gộp các phiên cùng tên)
  const proj = new Map(), projSess = new Map();
  for (const [sid, name] of acc.sessProject) {
    proj.set(name, (proj.get(name) || 0) + (acc.projPrompts.get(sid) || 0));
    projSess.set(name, (projSess.get(name) || 0) + 1);
  }
  const projects = [...proj.entries()].map(([name, prompts]) => ({ name, prompts, sessions: projSess.get(name) || 0 }))
    .sort((a, b) => b.prompts - a.prompts || b.sessions - a.sessions || (a.name < b.name ? -1 : 1));
  let linesAdded = 0, linesRemoved = 0;
  for (const v of acc.linesBySess.values()) { linesAdded += v.add; linesRemoved += v.del; }
  const toolUses = [...acc.tools.values()].reduce((a, b) => a + b, 0);
  return {
    year: acc.year, found, generatedAt: new Date().toISOString(),
    range: { first: acc.first ? dayKey(acc.first) : null, last: acc.last ? dayKey(acc.last) : null },
    sessions: acc.sessions.size, subagents: acc.subagents, prompts: acc.prompts, replies: acc.replyIds.size,
    activeDays: acc.days.size, longestStreak: streak, busiestDay: busiest,
    days: Object.fromEntries(dayKeys.map((k) => [k, acc.days.get(k)])),
    hours: acc.hours, peakHour, persona: persona(peakHour),
    weekdays: acc.weekdays, peakWeekday: maxW > 0 ? acc.weekdays.indexOf(maxW) : null,
    projectCount: projects.length, projects: projects.slice(0, 5),
    toolUses, tools: topN(acc.tools, 6),
    models: topN(acc.models, 4),
    tokens: { ...tok, total: totalTokens, hasData: totalTokens > 0 },
    linesAdded, linesRemoved,
    scan: { files: acc.files, filesSkipped: acc.filesSkipped, totalFiles, lines: acc.lines, badLines: acc.badLines, ms },
  };
}

// ---- cache trong tiến trình (UI xem trước rồi bấm dựng: khỏi đọc lại 2 lần) ----
// Mỗi (dir, năm) chỉ 1 lượt quét chạy cùng lúc; fresh=1 bị bỏ qua khi đang quét hoặc lượt trước mới xong < 2 phút
// (chặn trang lạ / bấm liên tục ép quét lại cả trăm MB log).
const cache = new Map();
const FRESH_MIN_MS = 2 * 60 * 1000;
const keyOf = (dir, year) => `${path.resolve(dir)}|${year}`;
/** collectStats có nhớ 10 phút theo (dir, year). fresh=true → đọc lại (nếu được). */
export function cachedStats({ dir = defaultLogDir(), year = defaultYear(), fresh = false } = {}) {
  const k = keyOf(dir, year);
  const hit = cache.get(k);
  if (hit && (!hit.settled || Date.now() - hit.at < (fresh ? FRESH_MIN_MS : 10 * 60 * 1000))) return hit.p;
  const e = { at: Date.now(), settled: false, progress: { done: 0, total: 0 } };
  e.p = collectStats({ dir, year, onProgress: (pr) => { e.progress = pr; } });
  e.p.then(() => { e.settled = true; e.at = Date.now(); }, () => cache.delete(k));
  cache.set(k, e);
  return e.p;
}
/** Tiến độ lượt quét đang chạy / vừa xong: { running, done, total }. */
export function statsProgress({ dir = defaultLogDir(), year = defaultYear() } = {}) {
  const e = cache.get(keyOf(dir, year));
  if (!e) return { running: false, done: 0, total: 0 };
  return { running: !e.settled, done: e.progress.done, total: e.progress.total };
}

const HIDE_FIELDS = {
  volume: ['prompts', 'sessions', 'replies', 'subagents', 'linesAdded', 'linesRemoved'],
  days: ['activeDays', 'longestStreak', 'busiestDay', 'days', 'weekdays', 'peakWeekday'],
  hours: ['hours', 'peakHour', 'persona'],
  projects: ['projects', 'projectCount'],
  tools: ['tools', 'toolUses'],
  models: ['models'],
  tokens: ['tokens'],
};
/** Bản số liệu đưa ra ngoài máy (vd. ngữ cảnh agent MCP): bỏ mục bị ẩn, ẩn tên dự án, bỏ bảng từng ngày. */
export function redactStats(stats, { hide = [], anonProjects = true } = {}) {
  const out = { ...stats };
  delete out.days;
  for (const h of hide) for (const f of HIDE_FIELDS[h] || []) delete out[f];
  if (out.projects && anonProjects) out.projects = out.projects.map((p, i) => ({ ...p, name: 'Project ' + 'ABCDE'[i] }));
  return out;
}
