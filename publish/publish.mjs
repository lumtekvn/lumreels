// Đăng video đã dựng lên mạng xã hội qua Zernio (publish/zernio.mjs). Dùng chung cho REST (publish/http.mjs), CLI và MCP.
//   listVideos()          video đã dựng xong: job dựng từ mẫu (jobs/<id>/out.mp4) + edit (edits/<id>/out*.mp4)
//   publishVideo(input)   kiểm → tải file lên → tạo bài → lưu lịch sử (~/.lumreels/publish-history.json)
//   refreshPost(id)       hỏi lại trạng thái từng nền tảng · retry(id): đăng lại các nền tảng lỗi
// Video được chỉ bằng ref: "job/<id>" hoặc "edit/<id>" (id chữ/số/gạch). Không nhận đường dẫn file tuỳ ý.
import fs from 'node:fs';
import path from 'node:path';
import { userHome } from '../generator/user-key.mjs';
import {
  ZernioError, listAccounts, uploadFile, buildPostBody, createPost, getPost, retryPost, summarizePost, composeCaption, LIMITS, CAPTION_MAX,
} from './zernio.mjs';

const ID_RE = /^[\w-]{1,80}$/;
const HISTORY_MAX = 200;
export const historyFile = () => path.join(userHome(), 'publish-history.json');

/** "job/<id>" | "edit/<id>" | "<id>" (= job) → { kind, id } hoặc null. */
export function parseRef(ref) {
  const m = /^(?:(job|edit)[/:])?([\w-]{1,80})$/.exec(String(ref || '').trim());
  return m ? { kind: m[1] || 'job', id: m[2] } : null;
}

/** Chú thích gợi ý từ kịch bản: bỏ dòng "Kênh:", "CTA: x" → "x", "Tiêu đề: x" → x. */
export function captionFromScript(content) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => {
      if (/^(kênh|channel)\s*:/i.test(l)) { const m = /\bcta\s*:\s*(.+)$/i.exec(l); return m ? m[1].trim() : ''; } // "Kênh: X. CTA: Y" → "Y"
      return l.replace(/^(cta|tiêu đề|title)\s*:\s*/i, '');
    })
    .filter(Boolean);
  return lines.join('\n').slice(0, CAPTION_MAX);
}
const firstLine = (s) => String(s || '').split('\n').map((l) => l.trim()).find(Boolean) || '';

/** Video đã dựng xong, mới trước. { ref, kind, id, title, caption, mp4, poster, durationS, aspect, createdAt }. */
export async function listVideos({ limit = 60 } = {}) {
  const { listJobs, JOBS } = await import('../generator/jobs.mjs');
  const out = [];
  for (const j of listJobs()) {
    if (j.status !== 'done' || !fs.existsSync(path.join(JOBS, j.id, 'out.mp4'))) continue;
    const caption = captionFromScript(j.content);
    out.push({
      ref: `job/${j.id}`, kind: 'job', id: j.id, title: firstLine(caption).slice(0, 100) || j.templateTitle || j.id, template: j.templateTitle || j.templateId,
      caption, mp4: `/jobs/${j.id}/out.mp4`, poster: fs.existsSync(path.join(JOBS, j.id, 'preview.jpg')) ? `/jobs/${j.id}/preview.jpg` : null,
      durationS: j.output?.duration ?? j.durationS ?? null, aspect: j.aspect || '9:16', createdAt: j.updatedAt || j.createdAt,
    });
  }
  try {
    const E = await import('../edit/jobs.mjs');
    for (const e of E.listEdits(60)) {
      const f = E.currentOut(e.id);
      if (e.status !== 'done' || !f) continue;
      const name = String(e.sourceName || e.id).replace(/\.[a-z0-9]{2,4}$/i, '');
      out.push({
        ref: `edit/${e.id}`, kind: 'edit', id: e.id, title: name.slice(0, 100), template: e.styleName || e.style || null,
        caption: '', mp4: `/edits/${e.id}/${f}`, poster: null, durationS: e.sourceSeconds ?? null, aspect: e.ratio || '9:16', createdAt: e.updatedAt || e.createdAt,
      });
    }
  } catch { /* chưa cài phần edit: chỉ liệt kê job */ }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
}

/** ref → { file, title, caption, ref } hoặc ném no_video. */
export async function resolveVideo(ref) {
  const r = parseRef(ref);
  if (!r) throw new ZernioError('no_video');
  if (r.kind === 'job') {
    const { readJob, JOBS } = await import('../generator/jobs.mjs');
    const j = readJob(r.id);
    const file = path.join(JOBS, r.id, 'out.mp4');
    if (!j || j.status !== 'done' || !fs.existsSync(file)) throw new ZernioError('no_video');
    const caption = captionFromScript(j.content);
    return { ref: `job/${r.id}`, file, title: firstLine(caption).slice(0, 100) || j.templateTitle || r.id, caption };
  }
  const E = await import('../edit/jobs.mjs');
  const e = E.readEditJob(r.id);
  const f = e && E.currentOut(r.id);
  if (!e || e.status !== 'done' || !f) throw new ZernioError('no_video');
  return { ref: `edit/${r.id}`, file: path.join(E.editDir(r.id), f), title: String(e.sourceName || r.id).replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 100), caption: '' };
}

// ---- lịch sử đăng (chỉ trên máy này) ----
export function readHistory() {
  try { const j = JSON.parse(fs.readFileSync(historyFile(), 'utf8')); return Array.isArray(j) ? j : []; } catch { return []; }
}
function writeHistory(list) {
  fs.mkdirSync(userHome(), { recursive: true });
  const tmp = historyFile() + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list.slice(0, HISTORY_MAX), null, 1));
  fs.renameSync(tmp, historyFile());
}
function upsertHistory(rec) {
  const list = readHistory().filter((r) => r.postId !== rec.postId);
  list.unshift(rec);
  writeHistory(list);
  return rec;
}

/** Kiểm giới hạn từ lịch sử trên máy: 25 bài/giờ mỗi tài khoản, TikTok 15 video/ngày UTC. Ném ZernioError nếu vượt. */
export function checkLocalLimits(accounts, whenMs, history = readHistory()) {
  const day = new Date(whenMs).toISOString().slice(0, 10);
  for (const a of accounts) {
    let hour = 0; let today = 0;
    for (const r of history) {
      const leg = (r.legs || []).find((l) => l.accountId === a.id);
      if (!leg || leg.state === 'failed' || leg.state === 'cancelled') continue;
      const t = Date.parse(r.scheduledFor || r.createdAt);
      if (!Number.isFinite(t)) continue;
      if (Math.abs(whenMs - t) < 3600_000) hour++;
      if (new Date(t).toISOString().slice(0, 10) === day) today++;
    }
    const name = `${a.platformName || a.platform} @${a.username}`;
    if (hour >= LIMITS.perAccountHour) throw new ZernioError('local_hour_cap', { detail: name });
    if (a.platform === 'tiktok' && today >= LIMITS.tiktokPerDay) throw new ZernioError('local_tiktok_day', { detail: '@' + a.username });
  }
}

/** Giờ hẹn: rỗng → đăng ngay; chuỗi ISO (có múi giờ) trong tương lai ≤ 1 năm. Trả { now } | { at, ms }. */
export function parseWhen(scheduledFor, nowMs = Date.now()) {
  if (scheduledFor === undefined || scheduledFor === null || scheduledFor === '' || scheduledFor === 'now') return { now: true, ms: nowMs };
  const s = String(scheduledFor).trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(s)) throw new ZernioError('bad_time');
  const ms = Date.parse(s);
  if (!Number.isFinite(ms) || ms < nowMs + 60_000 || ms > nowMs + 366 * 86400_000) throw new ZernioError('bad_time');
  return { at: new Date(ms).toISOString(), ms };
}

let busy = false;
/**
 * Đăng 1 video. input: { video: ref | file (chỉ dùng nội bộ/kiểm thử: { file, title }), accountIds[], caption?, hashtags?, title?,
 *   scheduledFor?: ISO, tiktokConsent?: bool, aiLabel?: bool, source?: 'web'|'cli'|'mcp' }
 * Trả bản ghi lịch sử: { postId, ref, title, caption, createdAt, scheduledFor, status, legs[], warnings }.
 */
export async function publishVideo(input = {}, { log = () => {} } = {}) {
  if (busy) throw new ZernioError('publish_busy');
  busy = true;
  try {
    const v = input.video && typeof input.video === 'object' ? input.video : await resolveVideo(input.video);
    if (!v?.file || !fs.existsSync(v.file)) throw new ZernioError('no_video');
    const ids = [...new Set((Array.isArray(input.accountIds) ? input.accountIds : []).map(String).filter((x) => ID_RE.test(x)))].slice(0, 20);
    if (!ids.length) throw new ZernioError('no_account');
    const when = parseWhen(input.scheduledFor);
    const all = await listAccounts();
    const byId = Object.fromEntries(all.map((a) => [a.id, a]));
    const picked = ids.map((id) => byId[id]);
    if (picked.some((a) => !a)) throw new ZernioError('unknown_account');
    const bad = picked.find((a) => a.needsReconnect);
    if (bad) throw new ZernioError('need_reconnect', { detail: `${bad.platformName} @${bad.username}` });
    if (picked.some((a) => a.platform === 'tiktok') && input.tiktokConsent !== true) throw new ZernioError('tiktok_consent');
    checkLocalLimits(picked, when.ms);
    const caption = composeCaption(input.caption ?? v.caption ?? '', input.hashtags);
    const title = String(input.title || v.title || '').slice(0, 100);
    log(`[publish] tải ${path.basename(v.file)} (${(fs.statSync(v.file).size / 1048576).toFixed(1)} MB) lên Zernio`);
    const media = await uploadFile(v.file, { filename: `${(v.ref || 'video').replace(/[^\w-]/g, '-')}.mp4` });
    const body = buildPostBody({ mediaUrl: media.url, accounts: picked, caption, title, when, tiktokConsent: input.tiktokConsent === true, aiLabel: input.aiLabel === true });
    log(`[publish] tạo bài: ${picked.map((a) => a.platform).join(', ')} · ${when.at ? 'hẹn ' + when.at : 'đăng ngay'}`);
    const post = await createPost(body);
    const s = summarizePost(post, byId);
    if (!s.postId) throw new ZernioError('zernio', { detail: 'không nhận được mã bài' });
    return upsertHistory({
      postId: s.postId, ref: v.ref || null, title, caption: caption.slice(0, 300), source: input.source || 'web',
      createdAt: new Date().toISOString(), scheduledFor: when.at || null, status: s.status, legs: s.legs, warnings: s.warnings,
      accounts: picked.map((a) => ({ id: a.id, platform: a.platform, username: a.username })),
    });
  } finally { busy = false; }
}

/** Hỏi lại trạng thái 1 bài, cập nhật lịch sử. */
export async function refreshPost(postId) {
  if (!ID_RE.test(String(postId))) throw new ZernioError('not_found');
  const old = readHistory().find((r) => r.postId === postId);
  const names = Object.fromEntries((old?.accounts || []).map((a) => [a.id, a]));
  const s = summarizePost(await getPost(postId), names);
  const rec = { ...(old || { postId, createdAt: new Date().toISOString(), ref: null, title: '', caption: '' }), status: s.status, legs: s.legs, checkedAt: new Date().toISOString() };
  return old ? upsertHistoryKeepOrder(rec) : rec;
}
function upsertHistoryKeepOrder(rec) {
  const list = readHistory().map((r) => (r.postId === rec.postId ? rec : r));
  writeHistory(list);
  return rec;
}
/** Đăng lại các nền tảng lỗi của 1 bài. */
export async function retry(postId) {
  if (!ID_RE.test(String(postId))) throw new ZernioError('not_found');
  await retryPost(postId);
  return refreshPost(postId);
}
