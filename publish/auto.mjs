// Chế độ "Tự động đăng" (tab Đăng): mỗi video dựng từ mẫu render XONG → AI viết chú thích + hashtag → đăng lên các tài khoản đã chọn.
// Cài đặt + trạng thái: ~/.lumreels/publish-auto.json (chỉ trên máy này). Mặc định TẮT.
//   { enabled, accountIds[], when: 'now'|'at', time: 'HH:MM' (giờ cố định trên máy, lần tới), aiLabel }
// Luật TikTok: chế độ tự động KHÔNG chọn hộ quyền riêng tư → TikTok luôn gửi vào hộp nháp (Creator Inbox, platformOptions.draft),
//   người dùng tự chọn ai xem + bấm đăng trong app TikTok. Các mạng khác đăng thẳng.
// Chống đăng trùng: mỗi video chỉ tự đăng 1 lần (done[ref]); lần thử đầu lưu chú thích + giờ hẹn + keyAt (captions[ref]),
//   lần thử lại dùng ĐÚNG các giá trị đó → cùng Idempotency-Key (publishVideo keyAt), kể cả khi giờ hẹn đã qua (khi đó đăng ngay).
//   Lỗi ghi vào lịch sử (recordAutoError) để hiện ở mục "Đã gửi"; Đăng lại (force) CHỈ cho video đang có dòng lỗi đó.
// Server tắt giữa chừng: pending[ref] còn lại → lúc khởi động recoverAuto() đổi thành dòng lỗi (Đăng lại dùng khoá cũ).
// File hỏng (JSON sai): đổi tên .bak-<giờ>, ghi cảnh báo, coi như Tự động TẮT.
// Gắn vào server: generator/jobs.mjs onJobDone → autoOnJobDone (chỉ khi server đang chạy; lệnh CLI không tự đăng).
import fs from 'node:fs';
import path from 'node:path';
import { userHome } from '../generator/user-key.mjs';
import { ZernioError, listAccounts } from './zernio.mjs';
import { publishVideo, recordAutoError, clearAutoError, parseRef, readHistory } from './publish.mjs';
import { writeCaption } from './caption-ai.mjs';

export const autoFile = () => path.join(userHome(), 'publish-auto.json');
const ID_RE = /^[\w-]{1,80}$/;
const KEEP = 5000; // số video nhớ đã tự đăng / chú thích đã viết (vài trăm KB)
export const AUTO_DEFAULT = Object.freeze({ enabled: false, accountIds: [], when: 'now', time: '19:00', aiLabel: false });

function readRaw() {
  let txt;
  try { txt = fs.readFileSync(autoFile(), 'utf8'); } catch { return {}; } // chưa có file
  try {
    const j = JSON.parse(txt);
    if (j && typeof j === 'object' && !Array.isArray(j)) return j;
  } catch { /* hỏng: xử lý dưới */ }
  const bak = `${autoFile()}.bak-${Date.now()}`;
  try { fs.renameSync(autoFile(), bak); } catch { /* không đổi tên được: vẫn coi là tắt */ }
  console.warn(`[publish/auto] ${autoFile()} hỏng, đã đổi tên thành ${path.basename(bak)}. Tự động đăng TẮT cho tới khi bật lại.`);
  return {};
}
function writeRaw(j) {
  fs.mkdirSync(userHome(), { recursive: true });
  const tmp = autoFile() + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(j, null, 1));
  fs.renameSync(tmp, autoFile());
}
const trim = (obj) => Object.fromEntries(Object.entries(obj && typeof obj === 'object' ? obj : {}).slice(-KEEP));

/** Cài đặt đã chuẩn hoá (không có trạng thái nội bộ). */
export function normAuto(x = {}) {
  const ids = Array.isArray(x.accountIds) ? [...new Set(x.accountIds.map(String).filter((s) => ID_RE.test(s)))].slice(0, 20) : [];
  const time = typeof x.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) ? x.time : AUTO_DEFAULT.time;
  return { enabled: x.enabled === true, accountIds: ids, when: x.when === 'at' ? 'at' : 'now', time, aiLabel: x.aiLabel === true };
}
export const readAuto = () => normAuto(readRaw());
/** Lưu cài đặt (giữ trạng thái done/captions). Trả cài đặt mới. */
export function saveAuto(input = {}) {
  const raw = readRaw();
  const next = normAuto({ ...normAuto(raw), ...input });
  writeRaw({ ...raw, ...next, done: trim(raw.done), captions: trim(raw.captions), pending: raw.pending || {} });
  return next;
}
function patchState(fn) {
  const raw = readRaw();
  const st = { done: { ...(raw.done || {}) }, captions: { ...(raw.captions || {}) }, pending: { ...(raw.pending || {}) } };
  fn(st);
  writeRaw({ ...raw, done: trim(st.done), captions: trim(st.captions), pending: st.pending });
}
/** Video này đang có dòng lỗi Tự động đăng trong lịch sử? (điều kiện để bấm Đăng lại) */
export const hasAutoError = (ref) => readHistory().some((r) => r.autoError && r.ref === ref);

/** Lúc server khởi động: lần tự đăng nào còn dở (server tắt giữa chừng) → dòng lỗi "Đã gửi" + nút Đăng lại (cùng khoá). */
export function recoverAuto({ log = console.log } = {}) {
  const raw = readRaw();
  const refs = Object.keys(raw.pending || {});
  if (!refs.length) return [];
  for (const ref of refs) {
    recordAutoError({ ref, title: raw.captions?.[ref]?.caption?.split('\n')[0] || ref, code: 'interrupted',
      error: 'Lumreels tắt khi đang tự đăng video này. Không rõ đã gửi chưa: kiểm trên Zernio, hoặc bấm Đăng lại (không tạo bài trùng).' });
    log(`[publish/auto] ${ref}: lần tự đăng trước bị ngắt, ghi lỗi để Đăng lại`);
  }
  patchState((s) => { s.pending = {}; });
  return refs;
}

/** Lần tới của giờ cố định HH:MM (giờ máy), cách bây giờ ít nhất 2 phút. Trả ISO UTC. */
export function nextAt(time, nowMs = Date.now()) {
  const [h, m] = String(time).split(':').map(Number);
  const d = new Date(nowMs);
  d.setHours(h, m, 0, 0);
  if (d.getTime() < nowMs + 2 * 60_000) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

let chain = Promise.resolve();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Tự đăng 1 video. opts: { force (nút Đăng lại: CHỈ được khi video đang có dòng lỗi Tự động đăng; bỏ qua công tắc), log, now, busyWaitMs,
 *   ai / brief / video: chỉ kiểm thử (hàm AI giả, thông tin video, file video thay cho job thật) }.
 * Trả { skipped } | { record } | { error }. Không ném lỗi: lỗi ghi vào lịch sử.
 * Chạy lần lượt (1 video 1 lúc) vì publishVideo chỉ cho 1 lần đăng cùng lúc.
 */
export function autoPost(ref, opts = {}) {
  const run = chain.then(() => autoPostNow(ref, opts));
  chain = run.catch(() => {});
  return run;
}
async function autoPostNow(ref, { force = false, ai, brief, video, log = () => {}, now = Date.now(), busyWaitMs = 5000 } = {}) {
  const r = parseRef(ref);
  if (!r) return { skipped: 'bad_ref' };
  ref = `${r.kind}/${r.id}`;
  const cfg = readAuto();
  const raw = readRaw();
  if (force && !hasAutoError(ref)) return { skipped: 'not_failed' };
  if (!cfg.enabled && !force) return { skipped: 'off' };
  if (raw.done?.[ref]) return { skipped: 'done' };
  patchState((s) => { s.pending[ref] = new Date(now).toISOString(); });
  try { return await autoPostSteps(ref, { cfg, raw, ai, brief, video, log, now, busyWaitMs }); }
  finally { patchState((s) => { delete s.pending[ref]; }); }
}
async function autoPostSteps(ref, { cfg, raw, ai, brief, video, log, now, busyWaitMs }) {
  const fail = (e, title = ref) => {
    const code = e?.code || 'error';
    log(`[publish/auto] ${ref}: không tự đăng được (${code}) ${e?.message || ''}`);
    return { error: recordAutoError({ ref, title, error: e?.message || String(e), code }) };
  };
  if (!cfg.accountIds.length) return fail(new ZernioError('no_account'));

  // 1) chú thích + hashtag + giờ hẹn: lần đầu viết + lưu; thử lại dùng đúng bản đã lưu (cùng chữ, cùng keyAt → cùng khoá chống trùng)
  let cap = raw.captions?.[ref];
  if (!cap?.caption || !cap.keyAt) {
    try {
      let platforms = [];
      try { const by = Object.fromEntries((await listAccounts()).map((a) => [a.id, a.platform])); platforms = cfg.accountIds.map((id) => by[id]).filter(Boolean); } catch { /* lỗi khoá/mạng: publishVideo báo sau */ }
      log(`[publish/auto] ${ref}: AI viết chú thích`);
      const w = cap?.caption ? cap : await writeCaption(ref, { ai, brief, platforms });
      const at = cfg.when === 'at' ? nextAt(cfg.time, now) : null;
      cap = { caption: w.caption, tags: w.tags, scheduledFor: at, keyAt: at || `now:${new Date(now).toISOString()}` };
      patchState((s) => { s.captions[ref] = cap; });
    } catch (e) { return fail(e); }
  }
  // 2) đăng: TikTok vào hộp nháp; giờ hẹn đã qua (thử lại muộn) → đăng ngay, vẫn khoá cũ; đang có lần đăng khác thì chờ (tối đa ~5 phút)
  const input = {
    video: video || ref, accountIds: cfg.accountIds, caption: cap.caption, hashtags: cap.tags, keyAt: cap.keyAt,
    scheduledFor: cap.scheduledFor && Date.parse(cap.scheduledFor) > now + 90_000 ? cap.scheduledFor : undefined,
    tiktokDraft: true, aiLabel: cfg.aiLabel, source: 'auto',
  };
  for (let i = 0; ; i++) {
    try {
      const rec = await publishVideo(input, { log });
      patchState((s) => { s.done[ref] = { postId: rec.postId, at: new Date().toISOString() }; });
      clearAutoError(ref);
      log(`[publish/auto] ${ref}: đã gửi bài ${rec.postId}${rec.again ? ' (đã gửi trước đó)' : ''}`);
      return { record: rec };
    } catch (e) {
      if (e?.code === 'publish_busy' && i < 60) { await sleep(busyWaitMs); continue; }
      return fail(e, cap.caption.split('\n')[0]);
    }
  }
}

/** Gắn với generator/jobs.mjs onJobDone: job dựng từ mẫu vừa render xong. */
export function autoOnJobDone(job, { log = console.log, ...test } = {}) {
  if (!job?.id || !readAuto().enabled) return null;
  return autoPost(`job/${job.id}`, { log, ...test });
}
