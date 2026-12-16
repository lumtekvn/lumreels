// Chế độ "Tự động đăng" (tab Đăng): mỗi video dựng từ mẫu render XONG → AI viết chú thích + hashtag → đăng lên các tài khoản đã chọn.
// Cài đặt + trạng thái: ~/.lumreels/publish-auto.json (chỉ trên máy này). Mặc định TẮT.
//   { enabled, accountIds[], when: 'now'|'at', time: 'HH:MM' (giờ cố định trên máy, lần tới), aiLabel }
// Luật TikTok: chế độ tự động KHÔNG chọn hộ quyền riêng tư → TikTok luôn gửi vào hộp nháp (Creator Inbox, platformOptions.draft),
//   người dùng tự chọn ai xem + bấm đăng trong app TikTok. Các mạng khác đăng thẳng.
// Chống đăng trùng: mỗi video chỉ tự đăng 1 lần (done[ref]); chú thích AI lưu lại (captions[ref]) để lần thử lại dùng đúng chữ cũ
//   → cùng Idempotency-Key (publishVideo). Lỗi ghi vào lịch sử (recordAutoError) để hiện ở mục "Đã gửi".
// Gắn vào server: generator/jobs.mjs onJobDone → autoOnJobDone (chỉ khi server đang chạy; lệnh CLI không tự đăng).
import fs from 'node:fs';
import path from 'node:path';
import { userHome } from '../generator/user-key.mjs';
import { ZernioError } from './zernio.mjs';
import { publishVideo, recordAutoError, clearAutoError, parseRef } from './publish.mjs';
import { writeCaption } from './caption-ai.mjs';

export const autoFile = () => path.join(userHome(), 'publish-auto.json');
const ID_RE = /^[\w-]{1,80}$/;
const KEEP = 200; // số video nhớ đã tự đăng / chú thích đã viết
export const AUTO_DEFAULT = Object.freeze({ enabled: false, accountIds: [], when: 'now', time: '19:00', aiLabel: false });

function readRaw() {
  try { const j = JSON.parse(fs.readFileSync(autoFile(), 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; }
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
  writeRaw({ ...raw, ...next, done: trim(raw.done), captions: trim(raw.captions) });
  return next;
}
function patchState(fn) {
  const raw = readRaw();
  const st = { done: { ...(raw.done || {}) }, captions: { ...(raw.captions || {}) } };
  fn(st);
  writeRaw({ ...raw, done: trim(st.done), captions: trim(st.captions) });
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
 * Tự đăng 1 video. opts: { force (bỏ qua công tắc + "đã đăng", dùng cho nút Đăng lại), log, now, busyWaitMs,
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
  if (!cfg.enabled && !force) return { skipped: 'off' };
  if (raw.done?.[ref] && !force) return { skipped: 'done' };
  const fail = (e, title = ref) => {
    const code = e?.code || 'error';
    log(`[publish/auto] ${ref}: không tự đăng được (${code}) ${e?.message || ''}`);
    return { error: recordAutoError({ ref, title, error: e?.message || String(e), code }) };
  };
  if (!cfg.accountIds.length) return fail(new ZernioError('no_account'));

  // 1) chú thích + hashtag: dùng lại bản đã viết cho video này (thử lại → cùng chữ → cùng khoá chống trùng)
  let cap = raw.captions?.[ref];
  if (!cap?.caption) {
    try {
      log(`[publish/auto] ${ref}: AI viết chú thích`);
      const w = await writeCaption(ref, { ai, brief });
      cap = { caption: w.caption, tags: w.tags };
      patchState((s) => { s.captions[ref] = cap; });
    } catch (e) { return fail(e); }
  }
  // 2) đăng: TikTok vào hộp nháp; đang có lần đăng khác thì chờ (tối đa ~5 phút)
  const input = {
    video: video || ref, accountIds: cfg.accountIds, caption: cap.caption, hashtags: cap.tags,
    scheduledFor: cfg.when === 'at' ? nextAt(cfg.time, now) : undefined, tiktokDraft: true, aiLabel: cfg.aiLabel, source: 'auto',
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
