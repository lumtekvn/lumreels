// Render theo đoạn để "Làm tiếp" được: chia video theo cảnh (brief.json → scenes[{from,to}]), mỗi đoạn render riêng
// bằng HyperFrames --start/--end ra <job>/segments/seg-NN.mp4, xong hết thì nối (ffmpeg concat, không mã hoá lại).
// Đoạn nào hỏng thì dừng; lần sau chỉ render lại đoạn hỏng và các đoạn sau, đoạn đã xong (cùng khoá) giữ nguyên.
// Mỗi lượt HyperFrames tốn ~10–20 giây khởi động, nên cảnh ngắn được gộp thành đoạn ≥ max(16 giây, D/6) (tối đa ~6 đoạn).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const FPS = 30;
/** Tối đa ~6 đoạn mỗi video (mỗi đoạn thêm ~10–20 giây khởi động HyperFrames). */
export const MAX_SEGMENTS = 6;
/**
 * Đoạn ngắn nhất (giây) cho video D giây: max(16, D/6). LUMREELS_SEGMENT_MIN_S đặt cứng (0 = mỗi cảnh 1 đoạn, dùng cho test).
 */
export function segmentMinS(D = 0) {
  const raw = process.env.LUMREELS_SEGMENT_MIN_S;
  const v = Number(raw);
  if (raw !== undefined && raw !== '' && Number.isFinite(v) && v >= 0) return v;
  return Math.max(16, (Number(D) || 0) / MAX_SEGMENTS);
}
/** Không có brief.scenes: video dài hơn mức này thì cắt đều theo chunkS giây. */
const CHUNK_S = 12;

const snap = (x) => Math.round(x * FPS) / FPS;

/** brief.json → danh sách cảnh hợp lệ [{from,to}] (đã sắp xếp), hoặc [] nếu không dùng được. */
export function briefScenes(brief, duration) {
  const raw = Array.isArray(brief?.scenes) ? brief.scenes : [];
  const list = raw.map((s) => ({ from: Number(s?.from), to: Number(s?.to) }))
    .filter((s) => Number.isFinite(s.from) && Number.isFinite(s.to) && s.to > s.from && s.from >= -0.01 && s.to <= duration + 0.51)
    .sort((a, b) => a.from - b.from);
  return list.length >= 2 ? list : [];
}

/**
 * Chia [0, duration] thành các đoạn render. Ranh giới = điểm kết thúc từng cảnh (làm tròn theo khung 1/30 s).
 * Trả [{ i, from, to, scenes: [đầu, cuối] (số cảnh, đếm từ 1) | null (không có brief.scenes) }]. Luôn phủ kín 0 → duration, không đoạn nào rỗng.
 */
export function planSegments({ duration, brief = null, minS }) {
  const D = snap(Number(duration) || 0);
  if (minS === undefined) minS = segmentMinS(D);
  if (!(D > 0)) return [];
  const scenes = briefScenes(brief, D);
  let cuts;
  if (scenes.length) cuts = scenes.slice(0, -1).map((s) => snap(s.to));
  else if (D > 2 * CHUNK_S) cuts = Array.from({ length: Math.ceil(D / CHUNK_S) - 1 }, (_, k) => snap((k + 1) * CHUNK_S));
  else cuts = [];
  cuts = [...new Set(cuts.filter((c) => c > 0 && c < D))].sort((a, b) => a - b);
  // k đoạn gần bằng nhau, mỗi đoạn ≥ minS giây; ranh giới chọn trong các điểm hết cảnh, gần mốc j·D/k nhất
  const k = minS > 0 ? Math.max(1, Math.min(cuts.length + 1, Math.floor(D / minS))) : cuts.length + 1;
  const chosen = [];
  for (let j = 1; j < k; j++) {
    const target = (j * D) / k;
    const prev = chosen.length ? chosen[chosen.length - 1] : -1;
    let best = -1;
    cuts.forEach((c, ci) => { if (ci > prev && ci < cuts.length - (k - 1 - j) && (best < 0 || Math.abs(c - target) < Math.abs(cuts[best] - target))) best = ci; });
    if (best >= 0) chosen.push(best);
  }
  const edges = [0, ...chosen.map((ci) => cuts[ci]), D];
  const sceneAt = (t) => cuts.filter((c) => c <= t + 1e-6).length + 1; // số cảnh chứa mốc t (đếm từ 1)
  const parts = edges.slice(0, -1).map((from, j) => ({ from, to: edges[j + 1], scenes: [sceneAt(from), sceneAt(edges[j + 1] - 1e-3)] }));
  // không có brief.scenes: chỉ là khúc cắt đều theo thời gian, không gắn số cảnh
  return parts.map((p, i) => ({ i, from: p.from, to: p.to, scenes: scenes.length ? p.scenes : null }));
}

/** Nhãn người đọc: "cảnh 3" / "cảnh 3–4". */
export function segLabel(seg) {
  if (!seg.scenes) return `đoạn ${seg.i + 1}`;
  return seg.scenes[0] === seg.scenes[1] ? `cảnh ${seg.scenes[0]}` : `cảnh ${seg.scenes[0]}–${seg.scenes[1]}`;
}

/**
 * Khoá của bản render hình: đổi cảnh (index.html, file tự thêm cạnh nó), chất lượng, khung hay cách chia đoạn
 * → khoá khác → đoạn cũ không dùng lại được. Bỏ qua lib/ (engine chép), audio.json và file âm thanh (không vào hình).
 */
export function renderKey(sceneDir, { quality = 'looks', segments = [] } = {}) {
  const h = crypto.createHash('sha256');
  const walk = (d, rel = '') => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name.startsWith('.')) continue;
      if (!rel && (e.name === 'lib' || e.name === 'audio.json')) continue;
      if (e.isDirectory()) { walk(path.join(d, e.name), r); continue; }
      if (/\.(wav|mp3|m4a|aac|ogg|flac)$/i.test(e.name)) continue;
      h.update(r + '\0'); h.update(fs.readFileSync(path.join(d, e.name))); h.update('\0');
    }
  };
  walk(sceneDir);
  h.update(JSON.stringify({ quality, fps: FPS, seg: segments.map((s) => [s.from, s.to]) }));
  return h.digest('hex').slice(0, 16);
}

export const segFile = (segDir, i) => path.join(segDir, `seg-${String(i).padStart(2, '0')}.mp4`);
