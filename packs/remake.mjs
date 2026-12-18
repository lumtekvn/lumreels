// "Làm lại từ video mẫu" (Remake any video): đo nhanh 1 video tham khảo CHỈ bằng ffmpeg (không Python, không AI, 0 đồng)
// → bảng số phong cách (nhịp cắt cả video, bảng màu đã gộp màu trùng, vùng chữ trên màn, cỡ/màu/canh chữ, tốc độ)
// → guidance đúng khuôn GUIDANCE-SPEC (qua lint L6) để lưu thành mẫu "Của tôi" ngay, AI làm kỹ thêm nếu có.
// Nhận link YouTube / TikTok / Instagram (tải bằng yt-dlp đã có của phần Edit) hoặc file.
//
//   parseRemakeUrl(raw)          → {platform, id, url} | null      (chỉ host trong danh sách, dựng lại URL chuẩn)
//   quickScan(video, opts)       → số đo (xem cuối hàm)            (ffmpeg/ffprobe trong PATH)
//   measuredGuidance(scan, opt)  → chữ guidance 12 mục
//   runRemake(id, opts)          → chạy nháp: [tải] → đo nhanh → (AI kỹ nếu mode=ai) → ready
//   startFromUrl(opts)           → tạo nháp từ link, tải nền rồi runRemake
//
// Không đo được bằng code: font chính xác (chỉ đoán nhóm font theo cỡ/độ đậm nét), chất liệu, kiểu chuyển động từng phần tử.
// Chữ đọc được trong video KHÔNG được đọc ra (không OCR): mẫu chỉ giữ vị trí, cỡ, màu chữ, không giữ nội dung.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as D from './drafts.mjs';
import { lintGuidance } from './lint.mjs';
import { parseYouTubeUrl } from '../edit/ytdlp.mjs';

const httpErr = (code, msg) => Object.assign(new Error(msg), { code });
export const SCAN_VERSION = 1;
export const PLATFORMS = ['youtube', 'tiktok', 'instagram'];
const MAX_SAMPLES = 120; // khung mẫu tối đa cho màu / chữ / chuyển động

// ---------- link ----------
const TT_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
const TT_SHORT = new Set(['vm.tiktok.com', 'vt.tiktok.com']);
const IG_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']);

/** Link người dùng dán → {platform, id, url (dạng chuẩn, không tham số lạ)} hoặc null. */
export function parseRemakeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 500 || /\s/.test(s)) return null;
  const yt = parseYouTubeUrl(s);
  if (yt) return { platform: 'youtube', id: yt.id, url: yt.url };
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password || (u.port && !['80', '443'].includes(u.port))) return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);
  if (TT_HOSTS.has(host)) {
    // /@tenkenh/video/<số>
    if (parts.length >= 3 && /^@[A-Za-z0-9._]{1,30}$/.test(parts[0]) && parts[1] === 'video' && /^\d{8,25}$/.test(parts[2])) {
      return { platform: 'tiktok', id: parts[2], url: `https://www.tiktok.com/${parts[0]}/video/${parts[2]}` };
    }
    return null;
  }
  if (TT_SHORT.has(host)) {
    if (parts.length === 1 && /^[A-Za-z0-9]{5,16}$/.test(parts[0])) return { platform: 'tiktok', id: parts[0], url: `https://${host}/${parts[0]}/` };
    return null;
  }
  if (IG_HOSTS.has(host)) {
    if (parts.length >= 2 && ['reel', 'reels', 'p', 'tv'].includes(parts[0]) && /^[A-Za-z0-9_-]{5,40}$/.test(parts[1])) {
      return { platform: 'instagram', id: parts[1], url: `https://www.instagram.com/${parts[0] === 'p' || parts[0] === 'tv' ? parts[0] : 'reel'}/${parts[1]}/` };
    }
    return null;
  }
  return null;
}

// ---------- chạy ffmpeg ----------
function run(cmd, args, { timeoutMs = 5 * 60 * 1000, binary = false } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { windowsHide: true });
    const out = []; let err = '';
    const timer = setTimeout(() => p.kill(), timeoutMs);
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err += d; if (err.length > 4e6) err = err.slice(-2e6); });
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out: Buffer.alloc(0), err: String(e.message) }); });
    p.on('close', (code) => { clearTimeout(timer); const b = Buffer.concat(out); resolve({ code, out: binary ? b : b.toString('utf8'), err }); });
  });
}
async function probe(video) {
  const r = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', video], { timeoutMs: 60e3 });
  let j; try { j = JSON.parse(r.out); } catch { throw new Error('ffprobe không đọc được video (cài ffmpeg chưa?)'); }
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  if (!v) throw new Error('file không có hình');
  const [n, d] = String(v.r_frame_rate || '30/1').split('/').map(Number);
  return {
    duration: +(Number(j.format?.duration) || 0).toFixed(3), width: Number(v.width) || 0, height: Number(v.height) || 0,
    fps: d ? +(n / d).toFixed(3) : 30, hasAudio: (j.streams || []).some((s) => s.codec_type === 'audio'),
  };
}

/** Điểm đổi cảnh (scene score ffmpeg) trên TOÀN video, đủ khung hình. → [{t, s}] */
async function sceneScores(video) {
  const r = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', video, '-an', '-sn', '-vf', "scale=96:-2,select='gte(scene,0)',metadata=print:key=lavfi.scene_score", '-f', 'null', '-'], { timeoutMs: 8 * 60e3 });
  if (r.code !== 0) throw new Error('ffmpeg đo cắt cảnh lỗi: ' + r.err.trim().split(/\r?\n/).pop());
  const out = []; let t = null;
  for (const line of r.err.split(/\r?\n/)) {
    const mt = /pts_time:([\d.]+)/.exec(line);
    if (mt) { t = Number(mt[1]); continue; }
    const ms = /lavfi\.scene_score=([\d.]+)/.exec(line);
    if (ms && t != null) { out.push({ t, s: Number(ms[1]) }); t = null; }
  }
  return out;
}

/** n khung RGB đều nhau, cao H, rộng giữ tỉ lệ. → {frames: Buffer[], w, h, times} */
async function sampleFrames(video, meta, n, H = 240) {
  const W = Math.max(16, Math.min(480, Math.round((H * meta.width) / Math.max(1, meta.height) / 2) * 2));
  const fps = Math.max(0.05, n / Math.max(0.5, meta.duration));
  const r = await run('ffmpeg', ['-hide_banner', '-v', 'error', '-i', video, '-an', '-sn', '-vf', `fps=${fps.toFixed(4)},scale=${W}:${H}:flags=area`, '-frames:v', String(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { timeoutMs: 8 * 60e3, binary: true });
  const size = W * H * 3;
  const frames = [];
  for (let i = 0; i + size <= r.out.length; i += size) frames.push(r.out.subarray(i, i + size));
  if (!frames.length) throw new Error('ffmpeg không lấy được khung hình: ' + String(r.err).trim().split(/\r?\n/).pop());
  return { frames, w: W, h: H, times: frames.map((_, i) => +((i + 0.5) / fps).toFixed(2)) };
}

// ---------- màu ----------
const hex = (c) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function sat([r, g, b]) { const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; }
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Tỉ lệ tương phản WCAG giữa 2 màu RGB. */
export function contrast(a, b) {
  const L = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** k-means tất định (khởi tạo maximin từ màu trung bình), gộp cụm gần nhau (< 28 RGB). → [{hex, rgb, share}] */
export function paletteOf(pixels, k = 8, mergeDist = 28) {
  const n = pixels.length / 3;
  if (!n) return [];
  const P = (i) => [pixels[i * 3], pixels[i * 3 + 1], pixels[i * 3 + 2]];
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) { mean[0] += pixels[i * 3]; mean[1] += pixels[i * 3 + 1]; mean[2] += pixels[i * 3 + 2]; }
  mean.forEach((_, j) => { mean[j] /= n; });
  const C = [];
  // maximin: điểm xa nhất so với các tâm đã chọn (bước nhảy để đỡ tốn)
  // mẫu 4000 điểm rải đều bằng bước nguyên tố (bước chia hết bề rộng khung sẽ chỉ lấy 1 cột ảnh)
  const S = Math.min(n, 4000); const idx = new Array(S);
  for (let j = 0; j < S; j++) idx[j] = S === n ? j : (j * 7919 + 13) % n;
  let far = 0; let best = -1;
  for (const i of idx) { const d = dist(P(i), mean); if (d > best) { best = d; far = i; } }
  C.push(P(far));
  while (C.length < k) {
    best = -1; far = 0;
    for (const i of idx) { const p = P(i); const d = Math.min(...C.map((c) => dist(p, c))); if (d > best) { best = d; far = i; } }
    if (best < 8) break;
    C.push(P(far));
  }
  const assign = new Uint8Array(n);
  for (let it = 0; it < 8; it++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const p = P(i); let bi = 0; let bd = Infinity;
      for (let c = 0; c < C.length; c++) { const d = (p[0] - C[c][0]) ** 2 + (p[1] - C[c][1]) ** 2 + (p[2] - C[c][2]) ** 2; if (d < bd) { bd = d; bi = c; } }
      assign[i] = bi; const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    sum.forEach((s, c) => { if (s[3]) C[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const cnt = new Array(C.length).fill(0);
  for (let i = 0; i < n; i++) cnt[assign[i]]++;
  let cl = C.map((c, i) => ({ rgb: c, w: cnt[i] })).filter((x) => x.w > 0).sort((a, b) => b.w - a.w);
  // gộp màu gần trùng (study.py cũ hay ra 2 màu trắng lệch nhau vài đơn vị)
  const merged = [];
  for (const c of cl) {
    const m = merged.find((x) => dist(x.rgb, c.rgb) < mergeDist);
    if (m) { const W = m.w + c.w; m.rgb = m.rgb.map((v, j) => (v * m.w + c.rgb[j] * c.w) / W); m.w = W; } else merged.push({ ...c });
  }
  cl = merged.sort((a, b) => b.w - a.w);
  return cl.map((c) => ({ hex: hex(c.rgb), rgb: c.rgb.map(Math.round), share: +(c.w / n).toFixed(3) })).filter((c) => c.share >= 0.01).slice(0, 6);
}

/** Vai trò màu: nền (nhiều nhất), chữ (tương phản cao nhất với nền), nhấn (bão hoà nhất, khác nền/chữ). */
function colorRoles(pal, textRgb) {
  if (!pal.length) return {};
  const bg = pal[0];
  const text = textRgb ? { hex: hex(textRgb), rgb: textRgb } : [...pal.slice(1)].sort((a, b) => contrast(b.rgb, bg.rgb) - contrast(a.rgb, bg.rgb))[0] || null;
  const acc = pal.filter((c) => c !== bg && (!text || dist(c.rgb, text.rgb) > 40) && sat(c.rgb) > 0.35)
    .sort((a, b) => sat(b.rgb) * Math.sqrt(b.share) - sat(a.rgb) * Math.sqrt(a.share))[0] || null;
  return { bg: bg.hex, text: text?.hex || null, accent: acc?.hex || null, textContrast: text ? +contrast(text.rgb, bg.rgb).toFixed(1) : null };
}

// ---------- chữ trên màn (không OCR: chỉ tìm hàng có nét chữ) ----------
const BANDS = 24;
/** Tìm vùng chữ: hàng có nhiều cạnh sắc ngang liền nhau (nét chữ) → vùng theo % chiều cao, cỡ, canh, màu chữ. */
export function textLayout(frames, w, h) {
  const bandHits = new Array(BANDS).fill(0);
  let rowsTexty = 0; const runs = []; const lefts = []; const rights = [];
  const textPx = { light: [], dark: [] }; let lightVotes = 0; let darkVotes = 0; let framesAny = 0;
  const bandChanged = new Array(BANDS).fill(0); let prev = null;
  const thr = 48; const minTrans = Math.max(6, Math.round(w * 0.05));
  for (const f of frames) {
    const g = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) g[i] = lum([f[i * 3], f[i * 3 + 1], f[i * 3 + 2]]);
    // vùng nào đổi theo thời gian (phụ đề, ý từng cảnh) / đứng yên (tiêu đề, nhãn, logo)
    if (prev) {
      const bd = new Array(BANDS).fill(0); const bn = new Array(BANDS).fill(0);
      for (let y = 0; y < h; y += 2) { const b = Math.min(BANDS - 1, Math.floor((y / h) * BANDS)); for (let x = 0; x < w; x += 2) { bd[b] += Math.abs(g[y * w + x] - prev[y * w + x]); bn[b]++; } }
      bd.forEach((d, b) => { if (d / Math.max(1, bn[b]) / 255 > 0.04) bandChanged[b]++; });
    }
    prev = g;
    const texty = new Uint8Array(h); const ext = [];
    for (let y = 0; y < h; y++) {
      let t = 0; let l = -1; let r = -1;
      for (let x = 0; x < w - 1; x++) if (Math.abs(g[y * w + x + 1] - g[y * w + x]) >= thr) { t++; if (l < 0) l = x; r = x; }
      // nét chữ: đủ nhiều chuyển sáng/tối, gom trong 1 khoảng (không phải hoa văn phủ kín ngang)
      if (t >= minTrans && r - l > w * 0.08 && t / (r - l + 1) > 0.12) { texty[y] = 1; ext[y] = [l, r]; }
    }
    // bỏ hàng lẻ (nhiễu): hàng chữ thật đi thành cụm ≥ 2 hàng
    const keep = new Uint8Array(h);
    for (let y = 0; y < h; y++) if (texty[y] && (texty[y - 1] || texty[y + 1])) keep[y] = 1;
    const bandRows = new Array(BANDS).fill(0);
    let run = 0;
    for (let y = 0; y <= h; y++) {
      if (y < h && keep[y]) {
        run++; rowsTexty++;
        bandRows[Math.min(BANDS - 1, Math.floor((y / h) * BANDS))]++;
        lefts.push(ext[y][0] / w); rights.push(ext[y][1] / w);
        // màu chữ: điểm ảnh khác hẳn trung vị của hàng (nền) — phía ít hơn là chữ
        const row = Array.from(g.subarray(y * w + ext[y][0], y * w + ext[y][1] + 1));
        const med = [...row].sort((a, b) => a - b)[row.length >> 1];
        let hi = 0; let lo = 0;
        for (const v of row) { if (v > med + 60) hi++; else if (v < med - 60) lo++; }
        const light = hi && (hi <= lo || !lo) ? true : lo ? false : null;
        if (light === true) lightVotes++; else if (light === false) darkVotes++;
        const bucket = light ? textPx.light : textPx.dark;
        if (light !== null && bucket.length < 90000) {
          for (let x = ext[y][0]; x <= ext[y][1]; x++) {
            const v = g[y * w + x];
            if (light ? v > med + 80 : v < med - 80) { const i = (y * w + x) * 3; bucket.push(f[i], f[i + 1], f[i + 2]); }
          }
        }
      } else if (run) { runs.push({ len: run, mid: (y - run / 2) / h }); run = 0; }
    }
    const rowsPerBand = h / BANDS;
    let any = false;
    bandRows.forEach((c, b) => { if (c >= rowsPerBand * 0.3) { bandHits[b]++; any = true; } });
    if (any) framesAny++;
  }
  const F = frames.length || 1;
  const presence = bandHits.map((c) => +(c / F).toFixed(2));
  const zones = [];
  for (let b = 0; b < BANDS; b++) {
    if (presence[b] < 0.2) continue;
    const last = zones.at(-1);
    if (last && last.b1 === b - 1) { last.b1 = b; last.presence = Math.max(last.presence, presence[b]); } else zones.push({ b0: b, b1: b, presence: presence[b] });
  }
  const pct = (b) => Math.round((b / BANDS) * 100);
  // số lần vùng đổi hẳn giữa 2 khung mẫu: ≥ 2 lần (và ≥ 4% số cặp khung) = chữ đổi theo cảnh, ít hơn = chữ cố định
  const changes = (z) => Math.max(...Array.from({ length: z.b1 - z.b0 + 1 }, (_, i) => bandChanged[z.b0 + i]));
  const Z = zones.map((z) => { const ch = changes(z); return { top: pct(z.b0), bottom: pct(z.b1 + 1), presence: z.presence, changes: ch, kind: ch >= 2 && ch >= (F - 1) * 0.04 ? 'changing' : 'fixed' }; })
    .sort((a, b) => b.presence - a.presence).slice(0, 4);
  // vùng chữ chính: vùng chữ ĐỔI theo cảnh (phụ đề / ý chính) có mặt nhiều nhất, ưu tiên nửa dưới (chỗ phụ đề hay nằm);
  // không có vùng đổi thì lấy vùng cố định có mặt nhiều nhất
  const score = (z) => z.presence * ((z.top + z.bottom) / 2 > 50 ? 1.5 : 1) * (z.bottom - z.top) ** 0.15;
  const mainZ = [...Z].filter((z) => z.kind === 'changing').sort((a, b) => score(b) - score(a))[0] || Z[0] || null;
  const tone = lightVotes + darkVotes ? (lightVotes >= darkVotes ? 'light' : 'dark') : null;
  const tcols = paletteOf(tone === 'dark' ? textPx.dark : textPx.light, 4, 40);
  // cỡ chữ: dòng chữ trong vùng chính (không lẫn nhãn nhỏ ở vùng khác)
  const inMain = mainZ ? runs.filter((r) => r.len >= 2 && r.mid * 100 >= mainZ.top && r.mid * 100 <= mainZ.bottom) : [];
  const runPx = median((inMain.length >= 3 ? inMain : runs.filter((r) => r.len >= 2)).map((r) => r.len));
  const lineH = runPx ? Math.round((runPx / h) * 1920) : null;
  const l = median(lefts); const r = median(rights);
  const center = l != null ? (l + r) / 2 : null;
  const align = center == null ? null : Math.abs(center - 0.5) < 0.08 ? 'center' : center < 0.5 ? 'left' : 'right';
  return {
    coverage: +(rowsTexty / (F * h)).toFixed(3),
    framesWithText: +(framesAny / F).toFixed(2),
    zones: Z,
    main: mainZ,
    lineHeightPx: lineH, // chiều cao 1 dòng chữ ước lượng trên khung 1920
    fontPx: lineH ? Math.round(lineH * 1.15) : null,
    align, widthPct: l != null ? Math.round((r - l) * 100) : null, leftPct: l != null ? Math.round(l * 100) : null,
    tone,
    colorRgb: tcols[0]?.rgb || null,
    // màu chữ thứ 2 (cụm nhấn trong câu) nếu rõ và khác màu chính
    highlight: tcols.find((c, i) => i > 0 && c.share >= 0.08 && sat(c.rgb) > 0.4 && dist(c.rgb, tcols[0].rgb) > 80)?.hex || null,
  };
}

// ---------- nhịp ----------
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);
/** Mốc đổi cảnh: cắt cứng (scene ≥ 0,3) ∪ chuyển mềm (khung mẫu đổi màu mạnh) — gộp mốc gần nhau < 0,4 s. */
function changePoints(scores, soft, duration) {
  const hard = []; let lastT = -1;
  for (const { t, s } of scores) if (s >= 0.3 && t > 0.2 && t < duration - 0.2 && t - lastT > 0.25) { hard.push(+t.toFixed(2)); lastT = t; }
  const all = [...hard.map((t) => ({ t, hard: true })), ...soft.map((t) => ({ t, hard: false }))].sort((a, b) => a.t - b.t);
  const out = [];
  for (const c of all) { const p = out.at(-1); if (p && c.t - p.t < 0.4) { if (c.hard && !p.hard) out[out.length - 1] = c; } else out.push(c); }
  return { hard, all: out };
}
export function paceLabel(shotsPerMin) {
  if (shotsPerMin >= 40) return 'hyper';
  if (shotsPerMin >= 20) return 'fast';
  if (shotsPerMin >= 8) return 'medium';
  return 'slow';
}
const PACE_VI = { hyper: 'rất nhanh', fast: 'nhanh', medium: 'vừa', slow: 'chậm' };

/** Cửa sổ 8 s có nhiều đổi cảnh + chữ nhất (để AI học đúng đoạn đặc trưng). */
function bestWindow(changes, duration, segS = 8) {
  if (duration <= segS + 0.5) return 0;
  let best = 0; let bestN = -1;
  for (let s = 0; s <= duration - segS; s += 0.5) {
    const n = changes.filter((t) => t >= s && t < s + segS).length;
    if (n > bestN) { bestN = n; best = s; }
  }
  return +best.toFixed(1);
}

/**
 * Đo nhanh cả video. → {
 *   v, source:{duration,width,height,fps,hasAudio,aspect}, seconds,
 *   rhythm:{hardCuts, changes, shots, shotMean, shotMedian, shotMin, shotMax, shotsPerMin, pace},
 *   palette:[{hex,share}], roles:{bg,text,accent,textContrast}, brightness, saturation,
 *   motion:{mean, stillShare}, text:{coverage, zones, main, fontPx, align, tone, color, widthPct}, font:{family, why}, window:{from, dur}
 * }
 */
export async function quickScan(video, { log = () => {} } = {}) {
  const t0 = Date.now();
  const meta = await probe(video);
  if (!meta.duration) throw new Error('không đọc được độ dài video');
  log('đo nhanh: cắt cảnh trên toàn video');
  const scores = await sceneScores(video);
  const n = Math.max(8, Math.min(MAX_SAMPLES, Math.round(meta.duration * 2)));
  log(`đo nhanh: ${n} khung mẫu (màu, chữ, chuyển động)`);
  const { frames, w, h, times } = await sampleFrames(video, meta, n);
  // điểm ảnh cho bảng màu: bỏ bớt (mỗi 3 điểm 1) cho nhẹ
  const px = [];
  for (const f of frames) for (let i = 0; i < f.length; i += 9) px.push(f[i], f[i + 1], f[i + 2]);
  const pal = paletteOf(px);
  // độ sáng / bão hoà / chuyển động giữa 2 khung mẫu liền nhau
  let L = 0; let S = 0; let cnt = 0;
  const grays = frames.map((f) => { const g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { const c = [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]]; g[i] = lum(c); if (i % 7 === 0) { L += g[i] / 255; S += sat(c); cnt++; } } return g; });
  const diffs = [];
  for (let i = 1; i < grays.length; i++) { let d = 0; for (let j = 0; j < grays[i].length; j += 3) d += Math.abs(grays[i][j] - grays[i - 1][j]); diffs.push(d / (grays[i].length / 3) / 255); }
  // chuyển mềm: khung mẫu đổi mạnh (> 0,12) mà scene score cắt cứng không thấy
  const soft = [];
  diffs.forEach((d, i) => { if (d > 0.12 && (diffs[i - 1] ?? 0) <= d && (diffs[i + 1] ?? 0) <= d) soft.push(+((times[i] + times[i + 1]) / 2).toFixed(2)); });
  const cp = changePoints(scores, soft, meta.duration);
  const bounds = [0, ...cp.all.map((c) => c.t), meta.duration];
  const shots = bounds.slice(1).map((t, i) => +(t - bounds[i]).toFixed(2)).filter((x) => x > 0.05);
  const spm = +((shots.length / meta.duration) * 60).toFixed(1);
  const text = textLayout(frames, w, h);
  const roles = colorRoles(pal, text.colorRgb);
  const font = guessFont(text);
  const changes = cp.all.map((c) => c.t);
  const out = {
    v: SCAN_VERSION,
    source: { ...meta, aspect: meta.width && meta.height ? +(meta.width / meta.height).toFixed(3) : null },
    rhythm: {
      hardCuts: cp.hard.length, changes, shots: shots.slice(0, 200), shotMean: +(meta.duration / shots.length).toFixed(2), shotMedian: median(shots),
      shotMin: Math.min(...shots), shotMax: Math.max(...shots), shotsPerMin: spm, pace: paceLabel(spm),
    },
    palette: pal.map(({ hex: x, share }) => ({ hex: x, share })),
    roles,
    brightness: +(L / cnt).toFixed(3), saturation: +(S / cnt).toFixed(3),
    motion: { mean: +(diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length)).toFixed(4), stillShare: +(diffs.filter((d) => d < 0.01).length / Math.max(1, diffs.length)).toFixed(2) },
    text: { ...text, color: text.colorRgb ? hex(text.colorRgb) : null, colorRgb: undefined },
    font,
    window: { from: bestWindow(changes, meta.duration), dur: Math.min(8, meta.duration) },
    samples: frames.length,
  };
  out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
  log(`đo nhanh xong ${out.seconds} s: ${shots.length} cảnh, ${spm} cảnh/phút, ${pal.length} màu, chữ phủ ${Math.round(text.coverage * 100)}%`);
  return out;
}

/** Đoán nhóm font từ cỡ chữ đo được (không đo được font thật bằng code). Chỉ trả font engine có. */
export function guessFont(text) {
  const px = text?.fontPx;
  if (!px || !text.coverage) return { family: 'Be Vietnam Pro', weight: 700, why: 'không thấy chữ rõ, dùng font sans mặc định' };
  if (px >= 110) return { family: 'Anton', weight: 400, why: `chữ rất to (~${px} px), kiểu tiêu đề hẹp đậm` };
  if (px >= 70) return { family: 'Barlow Condensed', weight: 800, why: `chữ to (~${px} px), sans hẹp đậm in hoa` };
  if (px >= 44) return { family: 'Be Vietnam Pro', weight: 700, why: `chữ vừa (~${px} px), sans đậm dễ đọc` };
  return { family: 'Be Vietnam Pro', weight: 500, why: `chữ nhỏ (~${px} px), sans thường` };
}

// ---------- guidance từ số đo (không AI) ----------
const f1 = (x) => String(+Number(x).toFixed(1)).replace('.', ',');
const pctS = (x) => `${Math.round(x * 100)}%`;
/** Dòng thời gian 0–8 s: mốc đổi cảnh thật trong cửa sổ đặc trưng; ít mốc quá thì chia đều theo độ dài cảnh trung vị. */
function timeline(scan) {
  const { from } = scan.window;
  let marks = scan.rhythm.changes.filter((t) => t > from + 0.3 && t < from + 7.7).map((t) => +(t - from).toFixed(1));
  if (marks.length < 2) {
    const L = Math.max(0.5, Math.min(4, scan.rhythm.shotMedian || 2));
    marks = []; for (let t = L; t < 7.7 && marks.length < 14; t += L) marks.push(+t.toFixed(1));
  }
  return marks.slice(0, 14);
}

export function measuredGuidance(scan, { id = 'remake', title = 'Phong cách đo từ video mẫu', category = 'faceless' } = {}) {
  const r = scan.rhythm; const tx = scan.text; const ro = scan.roles; const pal = scan.palette;
  const pace = PACE_VI[r.pace];
  const marks = timeline(scan);
  const main = tx.main;
  const zoneTxt = (z) => `${z.top}–${z.bottom}% chiều cao`;
  const font = scan.font;
  const bigFont = Math.max(40, Math.min(160, tx.fontPx || 72));
  const alignVi = { center: 'canh giữa', left: 'canh trái', right: 'canh phải' }[tx.align] || 'canh giữa';
  const toneVi = tx.tone === 'dark' ? 'chữ tối trên nền sáng' : 'chữ sáng trên nền tối hoặc trên ảnh';
  const hasText = tx.coverage >= 0.01 && main;
  const motionVi = scan.motion.mean < 0.01 ? 'gần như đứng im giữa các lần đổi cảnh' : scan.motion.mean < 0.04 ? 'trôi nhẹ liên tục' : 'chuyển động mạnh, nhiều chuyển cảnh';
  const tech = scan.motion.mean >= 0.06 ? '[dom, svg, canvas2d]' : '[dom, svg]';
  const L = [];
  const p = (...x) => L.push(...x);
  p('---', `id: "${id}"`, `title: ${String(title).replace(/["#\n]/g, '').slice(0, 60)}`, `category: ${category}`, 'genre: reel chữ to theo nhịp video mẫu',
    `technique: ${tech}`, 'difficulty: 2', 'aspect: "9:16"', 'duration_s: 8', `narration: ${scan.source.hasAudio ? 'true' : 'false'}`, '---', '');
  p('## 1. Một câu',
    `Reel dọc nhịp ${pace} (khoảng ${f1(r.shotsPerMin)} lần đổi cảnh mỗi phút, mỗi cảnh trung bình ${f1(r.shotMean)} giây), ${hasText ? `chữ ${bigFont >= 70 ? 'to' : 'cỡ vừa'} ${alignVi} nằm ở vùng ${zoneTxt(main)}` : 'gần như không có chữ trên màn'}, bảng màu lấy từ video mẫu. Người xem dừng lại vì khung đổi đúng nhịp và chữ luôn ở cùng một chỗ dễ đọc.`,
    'Mẫu này dựng từ số đo bằng máy (chưa có AI nhìn khung), nên chỉ giữ nhịp, màu, vị trí và cỡ chữ; hình minh hoạ tự vẽ bằng khối màu.', '');
  p('## 2. Hợp với nội dung nào',
    '- Danh sách mẹo, top 3–5, các bước ngắn: mỗi ý một cảnh.',
    '- Một thông điệp chia thành nhiều câu ngắn, mỗi câu một khung.',
    '- Giới thiệu sản phẩm hoặc dịch vụ bằng chữ to và số liệu gọn.',
    r.pace === 'slow' ? '- Trích dẫn, câu nói hay, chuyện kể chậm có khoảng lặng.' : '- Nội dung cần năng lượng cao, đổi ý liên tục.',
    '- Không hợp: cảnh cần nhân vật diễn hoặc người thật nói vào máy quay.',
    `- Không hợp: đoạn chữ dài trên 2 dòng mỗi cảnh (cảnh chỉ dài khoảng ${f1(r.shotMedian || r.shotMean)} giây).`, '');
  p('## 3. Ô nội dung', 'Ví dụ chỉ để hiểu định dạng ô; không chép ví dụ vào video.',
    '| Ô | Bắt buộc | Giới hạn | Ví dụ (trung tính) |', '|---|---|---|---|',
    '| tieu_de | có | ≤ 32 ký tự, 1–2 dòng | 3 mẹo dọn bàn trong 2 phút |',
    `| cac_y | có | ${Math.max(2, Math.min(8, marks.length))} ý, mỗi ý ≤ 40 ký tự | Dọn giấy trước, Gom bút vào cốc, Lau mặt bàn |`,
    '| so_nhan | không | 1 con số hoặc phần trăm | 2 phút |',
    '| ten_kenh | không | ≤ 20 ký tự | <tên kênh> |',
    '| cta | có | ≤ 28 ký tự | Lưu lại để làm theo |', '');
  p('## 4. Phong cách hình',
    `- Bảng màu đo từ video mẫu (theo diện tích): ${pal.map((c) => `\`${c.hex}\` ${pctS(c.share)}`).join(', ')}.`,
    `- Nền chính \`${ro.bg}\`.${ro.accent ? ` Màu nhấn \`${ro.accent}\` cho số, gạch chân, khối nổi bật (dùng ít, dưới 15% khung).` : ' Không có màu nhấn bão hoà rõ: nhấn bằng độ sáng thay vì đổi màu.'}`,
    `- Chữ: ${toneVi}${tx.color ? `, màu chữ đo được khoảng \`${tx.color}\`` : ''}${ro.textContrast ? ` (tương phản với nền ${f1(ro.textContrast)}:1)` : ''}.`,
    ...(tx.highlight ? [`- Cụm nhấn trong câu (1–2 từ, thường là số) đổi sang màu \`${tx.highlight}\`, cùng font, cùng cỡ.`] : []),
    `- Font: ${font.family} ${font.weight} (đoán: ${font.why}). Số liệu dùng cùng font, chữ số đều.`,
    `- Độ sáng trung bình ${pctS(scan.brightness)}, độ bão hoà ${pctS(scan.saturation)}: ${scan.brightness > 0.6 ? 'khung sáng, thoáng' : scan.brightness < 0.3 ? 'khung tối, chữ nổi' : 'độ sáng vừa'}.`,
    '- Không dùng ảnh ngoài, không logo, không nhân vật. Hình minh hoạ là khối màu, đường kẻ, icon vẽ bằng SVG.', '');
  p('## 5. Bố cục', '| Vùng (từ trên) | Nội dung |', '|---|---|', '| 0–8% | vùng an toàn trên, để trống |');
  if (hasText) {
    for (const z of [...tx.zones].sort((a, b) => a.top - b.top)) {
      if (z === main) p(`| ${z.top}–${z.bottom}% | VÙNG CHỮ CHÍNH: ý của từng cảnh, ${alignVi}, rộng khoảng ${tx.widthPct || 80}% khung, tối đa 2 dòng |`);
      else p(`| ${z.top}–${z.bottom}% | ${z.kind === 'fixed' ? 'chữ hoặc nhãn đứng yên suốt video (tiêu đề, tên kênh)' : 'chữ phụ hoặc hình có nét (thẻ, biểu đồ, icon) đổi theo cảnh'} |`);
    }
  } else p('| 30–70% | khối hình chính, chữ nếu có đặt giữa khung |');
  p('| 88–100% | vùng an toàn dưới (nút của app che), không đặt chữ |',
    `- Cỡ chữ ý chính khoảng ${bigFont} px trên khung 1080×1920 (đo gần đúng từ chiều cao dòng chữ${tx.lineHeightPx ? ` ~${tx.lineHeightPx} px` : ''}).`,
    `- Chữ phủ khoảng ${pctS(tx.coverage)} diện tích khung theo chiều cao; giữ mức này, đừng lấp kín khung.`,
    '- Lề trái phải tối thiểu 7% (75 px).', '');
  p('## 6. Dòng thời gian', '| Giây | Chuyện gì xảy ra | Chuyển động |', '|---|---|---|',
    '| 0,0 | hook: tieu_de hiện ngay trên nền màu chính | chữ trồi lên 0,25 s, easing ra nhanh |');
  const endAt = marks.length && marks.at(-1) >= 6.5 ? null : 7;
  marks.forEach((t, i) => p(`| ${f1(t)} | ${i === marks.length - 1 && !endAt ? 'khung kết: cta + ten_kenh' : `đổi cảnh, ý ${i + 1} của cac_y`} | ${i % 2 ? 'nền đổi sang màu kế tiếp trong bảng' : 'khung trượt ngang 0,2 s'} |`));
  if (endAt) p(`| ${f1(endAt)} | khung kết: cta + ten_kenh | chữ bật nhẹ 0,2 s |`);
  p('| 8,0 | giữ khung kết đứng yên 0,3 s cuối | không chuyển động |', '');
  p('## 7. Luật chuyển động',
    `- Nhịp: đổi cảnh mỗi khoảng ${f1(r.shotMedian || r.shotMean)} giây (ngắn nhất ${f1(r.shotMin)} s, dài nhất ${f1(r.shotMax)} s trong video mẫu).`,
    `- Video mẫu có ${r.hardCuts} lần cắt cứng, còn lại là chuyển mềm: ${r.hardCuts >= r.changes.length / 2 ? 'ưu tiên cắt thẳng, không hiệu ứng chuyển' : 'ưu tiên chuyển trượt hoặc mờ dần 0,2–0,3 s'}.`,
    `- Mức chuyển động: ${motionVi} (đo ${f1(scan.motion.mean * 100)}%, ${pctS(scan.motion.stillShare)} thời gian đứng im).`,
    '- Chữ vào bằng trượt lên hoặc bật nhẹ, ra nhanh hơn vào.',
    '- Nền luôn có một chi tiết nhỏ chuyển động chậm (dải màu trôi, chấm sáng) để khung không chết.', '');
  p('## 8. Cách dựng bằng code',
    '- Mỗi cảnh là một lớp DOM full khung; đổi cảnh theo mốc giây ở mục 6, tính từ thời gian t của scene.',
    '- Nền: khối màu đặc lấy từ bảng màu mục 4, xen kẽ giữa các cảnh; hoạ tiết vẽ bằng SVG hoặc gradient CSS.',
    `- Chữ: font ${font.family}, ${alignVi}, cỡ gốc ${bigFont} px, tối đa 2 dòng; tự co chữ nếu dòng quá rộng.`,
    '- Số liệu trong so_nhan đếm lên trong 0,6 s.', '');
  p('## 9. Âm thanh (đề xuất)',
    `- Nhạc nền ${{ slow: 'chậm, nhẹ', medium: 'nhịp vừa, đều', fast: 'nhịp rõ, năng lượng cao', hyper: 'nhịp rất nhanh, dồn dập' }[r.pace]}; mỗi lần đổi cảnh có tiếng vút ngắn.`,
    scan.source.hasAudio ? '- Video mẫu có tiếng: nên có lời đọc theo từng ý (đoán).' : '- Video mẫu không có tiếng: chỉ nhạc nền.', '');
  p('## 10. Khi nội dung dài hơn 8 giây',
    `- Lặp khuôn cảnh: mỗi ý thêm một cảnh dài khoảng ${f1(r.shotMedian || r.shotMean)} giây, giữ nguyên vị trí chữ và bảng màu.`,
    '- Tiêu đề chỉ hiện ở cảnh đầu; khung kết luôn là cta.', '');
  p('## 11. Đừng làm',
    `- Đừng để một cảnh đứng quá ${f1(Math.max(r.shotMax, 2))} giây.`,
    '- Đừng đặt chữ ra ngoài vùng ở mục 5 hoặc vào vùng an toàn dưới.',
    '- Đừng thêm màu ngoài bảng màu mục 4.',
    '- Đừng chép chữ, logo, tên kênh của video mẫu.', '');
  p('## 12. Tự kiểm',
    `- Khung đổi cảnh khoảng mỗi ${f1(r.shotMedian || r.shotMean)} giây?`,
    hasText ? `- Chữ chính nằm trong vùng ${zoneTxt(main)}?` : '- Khung chủ yếu là hình, ít chữ?',
    `- Màu nền chính là \`${ro.bg}\`?`,
    `- Chữ ${alignVi}, cỡ khoảng ${bigFont} px?`,
    '- Không có chữ hay logo nào của video mẫu?');
  return L.join('\n') + '\n';
}

// ---------- ảnh đại diện từ số đo ----------
/**
 * Ảnh đại diện 360×640 VẼ từ số đo (nền, khối chữ đúng vùng, màu nhấn, dải bảng màu) — không lấy điểm ảnh nào của
 * video tham khảo (§4.3 luật 3: ảnh mẫu không bao giờ cắt từ video người khác). thumbFrom = 'palette'.
 */
export async function paletteThumb(scan, out) {
  const c = (h) => '0x' + String(h || '#222222').slice(1);
  const W = 360; const H = 640;
  const z = scan.text?.main;
  const boxes = [];
  if (z) {
    const y = Math.round((z.top / 100) * H); const h = Math.max(18, Math.round(((z.bottom - z.top) / 100) * H * 0.7));
    const w = Math.round(((scan.text.widthPct || 70) / 100) * W);
    const x = scan.text.align === 'left' ? 26 : scan.text.align === 'right' ? W - 26 - w : Math.round((W - w) / 2);
    boxes.push(`drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${c(scan.text.color || scan.roles.text || '#FFFFFF')}:t=fill`);
    if (scan.roles.accent) boxes.push(`drawbox=x=${x}:y=${y + h + 10}:w=${Math.round(w * 0.4)}:h=8:color=${c(scan.roles.accent)}:t=fill`);
  }
  const pal = scan.palette.slice(0, 6);
  const sw = Math.floor((W - 52) / Math.max(1, pal.length));
  pal.forEach((p, i) => boxes.push(`drawbox=x=${26 + i * sw}:y=${H - 70}:w=${sw - 6}:h=28:color=${c(p.hex)}:t=fill`));
  boxes.push(`drawbox=x=26:y=${H - 70}:w=${W - 52}:h=28:color=0x000000@0.25:t=1`);
  const r = await run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${c(scan.roles.bg)}:s=${W}x${H}`, '-frames:v', '1', '-vf', boxes.join(','), '-c:v', 'libwebp', '-quality', '80', out], { timeoutMs: 30e3 });
  return r.code === 0 && fs.existsSync(out);
}

// ---------- chạy nháp ----------
/** Bước đo nhanh: quickScan + guidance từ số đo (qua lint) → work/guidance.md + guidance.measured.md. */
async function scanStep(id, log) {
  const d = D.readDraft(id);
  const dir = D.draftDir(id);
  const done = D.beginStep(id, 'scanning');
  const scan = await quickScan(path.join(dir, d.video.file), { log });
  const g = D.setFrontmatter(measuredGuidance(scan, { id, title: d.name || 'Phong cách đo từ video mẫu', category: d.category || 'faceless' }), { id, title: d.name });
  const chk = lintGuidance(g);
  if (chk.errors.length) throw new Error('guidance từ số đo không qua bộ kiểm: ' + chk.errors[0]);
  fs.mkdirSync(path.join(dir, 'work'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work', 'guidance.md'), chk.text);
  fs.writeFileSync(path.join(dir, 'guidance.measured.md'), chk.text);
  fs.writeFileSync(path.join(dir, 'remake.json'), JSON.stringify(scan, null, 1));
  const thumb = await paletteThumb(scan, path.join(dir, 'thumb.webp'));
  const patch = { remake: scan, lint: { errors: [], warnings: chk.warnings }, ...(thumb ? { thumbFrom: 'palette' } : {}) };
  // link không chọn đoạn: AI học đúng cửa sổ 8 s nhiều đổi cảnh nhất
  if (d.autoSegment) patch.segment = { from: scan.window.from, dur: scan.window.dur };
  D.patchDraft(id, patch);
  done({ note: `${scan.seconds} s` });
  return scan;
}

/**
 * Chạy nháp "làm lại từ video": đo nhanh (luôn) → mode quick: ready ngay (0 đồng, chưa dựng thử);
 * mode ai: chạy tiếp quy trình AI cũ (runDraft). AI lỗi → giữ guidance đo được, nháp vẫn dùng được (aiError).
 * opts: {log, runTest, runFull (mặc định D.runDraft, test thay bằng bản giả)}
 */
export async function runRemake(id, { log: extLog = () => {}, runTest, runFull = D.runDraft } = {}) {
  if (!D.claimRun(id)) throw httpErr(429, 'Đang tạo 1 mẫu khác, chờ xong rồi thử tiếp');
  const log = (l) => { D.logLine(id, l); extLog(l); };
  const t0 = Date.now();
  try {
    if (!D.readDraft(id)?.remake) await scanStep(id, log);
    if (D.readDraft(id).mode !== 'ai') { D.releaseRun(id); return D.finishDraft(id, t0, { tested: false }); }
  } catch (e) {
    log('LỖI: ' + e.message);
    D.failDraft(id, e, t0);
    D.releaseRun(id);
    return D.readDraft(id);
  }
  // AI kỹ: quy trình cũ (đo study.py → AI viết → dựng thử → so → sửa). Khoá vẫn giữ; runDraft tự nhả khi xong.
  let r;
  try { r = await runFull(id, { log: extLog, runTest }); } catch (e) { D.failDraft(id, e, t0); r = D.readDraft(id); } finally { D.releaseRun(id); }
  if (r?.status === 'error') {
    const dir = D.draftDir(id);
    try {
      fs.copyFileSync(path.join(dir, 'guidance.measured.md'), path.join(dir, 'work', 'guidance.md'));
      D.patchDraft(id, { aiError: String(D.readDraft(id).error || 'AI lỗi').slice(0, 400), lint: { errors: [], warnings: [] }, mode: 'quick' });
      log('AI lỗi → giữ mẫu đo bằng máy, vẫn lưu được');
      return D.finishDraft(id, t0, { tested: false });
    } catch (e) { log('không khôi phục được bản đo: ' + e.message); }
  }
  return D.readDraft(id);
}

/** "Làm kỹ bằng AI" cho nháp đã đo nhanh (đang ready, chưa lưu): chạy quy trình AI, lỗi thì quay về bản đo. */
export function refineWithAI(id, opts = {}) {
  const d = D.readDraft(id);
  if (!d) throw httpErr(404, 'không thấy nháp');
  if (d.status !== 'ready' || !d.remake) throw httpErr(409, 'Chỉ làm kỹ được nháp đã đo xong và chưa lưu');
  if (!d.video?.file || !fs.existsSync(path.join(D.draftDir(id), d.video.file))) throw httpErr(409, 'Video tham khảo đã xoá');
  if (!D.learnEngine()) throw httpErr(503, 'Chưa có AI để viết guidance (cài Claude Code hoặc đặt ANTHROPIC_API_KEY)');
  if (D.activeDraft()) throw httpErr(429, 'Đang tạo 1 mẫu khác, chờ xong rồi thử tiếp');
  D.patchDraft(id, { mode: 'ai', aiError: null, tested: null });
  return runRemake(id, opts);
}

// ---------- tải từ link ----------
/** Tải bằng yt-dlp (venv của Edit) vào dir/src.<ext>. → đường dẫn file. Không có yt-dlp → lỗi 503 kèm cách cài. */
export async function ytdlpDownload(url, dir, { log = () => {}, signal } = {}) {
  const Y = await import('../edit/ytdlp.mjs');
  const st = Y.ytdlpStatus();
  if (!st.installed) throw httpErr(503, 'Máy chưa có yt-dlp để tải link. Mở tab Cắt clip dài, bấm Cài yt-dlp, hoặc tải video về rồi chọn file.');
  const args = ['-f', 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b[height<=720]/b',
    '--merge-output-format', 'mp4', '--max-filesize', '200M', '--match-filters', `duration<=${D.LIMITS.maxS} & !is_live`,
    '--no-mtime', '--restrict-filenames', '-o', path.join(dir, 'src.%(ext)s'), '--print', 'after_move:filepath', url];
  let last = '';
  const r = await Y.runYtDlp(args, { signal, timeoutMs: 6 * 60e3, onLine: (l) => { if (/\[download\]\s+\d/.test(l) && l !== last) { last = l; } } });
  if (last) log('tải: ' + last.replace(/\s+/g, ' ').slice(0, 120));
  const f = fs.readdirSync(dir).find((x) => /^src\.(mp4|mov|webm|m4v)$/i.test(x));
  if (r.code !== 0 || !f) {
    const why = Y.lastErr(r.err).replace(/^ERROR:\s*/, '');
    if (/does not pass filter|duration/i.test(why)) throw httpErr(422, `Video dài quá ${D.LIMITS.maxS / 60} phút hoặc đang phát trực tiếp`);
    if (/login|cookies|private|sign in/i.test(why)) throw httpErr(422, 'Video cần đăng nhập hoặc để riêng tư: tải video về máy rồi chọn file');
    throw httpErr(422, 'Không tải được video: ' + why.slice(0, 200));
  }
  return path.join(dir, f);
}

/**
 * Tạo nháp từ link: nháp hiện ngay ở trạng thái "fetching", tải nền, rồi đo. opts: {url, consent, name, note, category, mode,
 * log, runTest, download (thay ytdlpDownload trong test), runFull}. Trả nháp vừa tạo (chưa có video).
 */
export function startFromUrl({ url, consent, name, note, category, mode = 'quick', log = () => {}, runTest, download = ytdlpDownload, runFull } = {}) {
  const link = parseRemakeUrl(url);
  if (!link) throw httpErr(400, 'Link chưa hỗ trợ: dán link video YouTube, TikTok hoặc Instagram Reels');
  if (D.activeDraft()) throw httpErr(429, 'Đang tạo 1 mẫu khác, chờ xong rồi thử tiếp');
  const d = D.createEmptyDraft({ consent, name, note, category, mode, source: { platform: link.platform, url: link.url } });
  (async () => {
    const id = d.id;
    if (!D.claimRun(id)) return;
    const t0 = Date.now();
    let ok = false;
    try {
      const done = D.beginStep(id, 'fetching');
      const tmp = path.join(D.draftDir(id), '_dl');
      fs.mkdirSync(tmp, { recursive: true });
      const file = await download(link.url, tmp, { log: (l) => { D.logLine(id, l); log(l); } });
      await D.attachVideo(id, { src: file, filename: `${link.platform}-${link.id}${path.extname(file)}`, move: true, autoSegment: true });
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      done({ note: link.platform });
      ok = true;
    } catch (e) {
      D.logLine(id, 'LỖI: ' + e.message);
      D.failDraft(id, e, t0);
    } finally { D.releaseRun(id); }
    if (ok) await runRemake(id, { log, runTest, runFull }).catch((e) => log('[remake] ' + e.message));
  })();
  return d;
}
