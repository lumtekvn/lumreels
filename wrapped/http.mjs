// REST cho "Claude Code Wrapped" (server/server.mjs gọi). Chỉ đọc log trong thư mục mặc định của máy
// (CLAUDE_CONFIG_DIR/projects hoặc ~/.claude/projects): trình duyệt KHÔNG chọn được đường dẫn.
//   GET  /api/wrapped/stats?year=2026[&fresh=1]   số liệu (chỉ số đếm, tên tool/model, tên thư mục cuối của dự án)
//   GET  /api/wrapped/progress?year=2026          tiến độ quét: { running, done, total } (file đã đọc / tổng)
// Mọi route chỉ nhận từ chính app (Origin / Sec-Fetch-Site như /api/doctor): trang lạ không ép máy quét log được.
//   POST /api/wrapped {year, lang, hide[], anonProjects, durationS, music}   tạo job + xếp hàng render → job
import { cachedStats, statsProgress, defaultLogDir, defaultYear } from './stats.mjs';
import { createWrappedJob } from './job.mjs';
import { normalizeOptions } from './scene.mjs';

const yearOf = (v) => {
  const now = new Date().getFullYear();
  if (v === undefined || v === null || v === '') return defaultYear();
  const y = Number(v);
  if (!Number.isInteger(y) || y < 2024 || y > now) throw new Error('năm không hợp lệ');
  return y;
};

/** GET cũng phải từ chính app: Sec-Fetch-Site (nếu có) same-origin/none, Origin (nếu có) hợp lệ. Không có cả hai = curl/agent cục bộ. */
export function sameApp(req, originOk) {
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site && !['same-origin', 'none'].includes(site)) return false;
  if (req.headers.origin !== undefined && originOk && !originOk(req)) return false;
  return true;
}

/** Trả true nếu đã xử lý. ctx: { send, readBody, originOk(req), enqueue(id, fn), renderJob, jobView, readJob }. */
export async function handleWrappedRoute(req, res, p, url, ctx) {
  if (!p.startsWith('/api/wrapped')) return false;
  const { send } = ctx;
  if (!sameApp(req, ctx.originOk)) { send(res, 403, { error: 'origin không hợp lệ' }); return true; }
  try {
    if (p === '/api/wrapped/progress' && req.method === 'GET') {
      send(res, 200, statsProgress({ dir: defaultLogDir(), year: yearOf(url.searchParams.get('year')) }));
      return true;
    }
    if (p === '/api/wrapped/stats' && req.method === 'GET') {
      const year = yearOf(url.searchParams.get('year'));
      const stats = await cachedStats({ dir: defaultLogDir(), year, fresh: url.searchParams.get('fresh') === '1' });
      send(res, 200, stats);
      return true;
    }
    if (p === '/api/wrapped' && req.method === 'POST') {
      const body = await ctx.readBody(req);
      const year = yearOf(body.year);
      const opts = normalizeOptions({ lang: body.lang, hide: body.hide, anonProjects: body.anonProjects, durationS: body.durationS, music: body.music });
      const stats = await cachedStats({ dir: defaultLogDir(), year });
      const job = createWrappedJob(stats, { ...opts, source: 'web' });
      ctx.enqueue(job.id, () => ctx.renderJob(job.id));
      send(res, 201, ctx.jobView(ctx.readJob(job.id), true));
      return true;
    }
    send(res, 404, { error: 'không có API này' });
    return true;
  } catch (e) {
    send(res, 400, { error: e.message });
    return true;
  }
}

/** Khi server khởi động: job Wrapped còn 'queued' (server tắt trước khi kịp dựng) → xếp hàng dựng lại. */
export function initWrapped({ listJobs, enqueue, renderJob }) {
  for (const j of listJobs()) if (j.templateId === 'wrapped' && j.status === 'queued') enqueue(j.id, () => renderJob(j.id));
}
