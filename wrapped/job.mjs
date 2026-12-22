// Tạo job "Claude Code Wrapped": ghi sẵn scene/index.html + audio.json (không qua AI) vào kho job chung (generator/jobs.mjs),
// rồi render như mọi job khác (CLI chờ; server xếp hàng; MCP chạy tiến trình nền). Job hiện trong danh sách video của app.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { JOBS, jobDir, readJob, logTo } from '../generator/jobs.mjs';
import { syncLib, lintScene } from '../engine/lib.mjs';
import { buildScene, W, H } from './scene.mjs';

export const WRAPPED_TEMPLATE = 'wrapped';

/** Bản số liệu rút gọn lưu vào brief.json (chỉ số đếm + tên đã hiện trên video, không thêm gì). */
function briefOf(stats, built) {
  return {
    kind: 'claude-code-wrapped', year: stats.year, options: built.opts, scenes: built.plan,
    note: 'Số liệu đọc từ log Claude Code trên máy, không gửi ra mạng, không chứa nội dung tin nhắn.',
  };
}

/**
 * Tạo job từ số liệu. options: {lang, hide[], anonProjects, durationS, music, source}.
 * Trả job (status 'queued'). Gọi renderJob(job.id) để dựng.
 */
export function createWrappedJob(stats, options = {}) {
  if (!stats || !stats.found) throw new Error('Không thấy log Claude Code trên máy (~/.claude/projects).');
  if (!stats.prompts && !stats.replies) throw new Error(`Chưa có hoạt động Claude Code nào trong năm ${stats.year} trên máy này.`);
  const built = buildScene(stats, options);
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(2, 14);
  const id = `${stamp}-wrapped-${crypto.randomBytes(2).toString('hex')}`;
  const dir = jobDir(id);
  const sceneDir = path.join(dir, 'scene');
  fs.mkdirSync(sceneDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'index.html'), built.html);
  fs.writeFileSync(path.join(sceneDir, 'audio.json'), JSON.stringify(built.audio, null, 2));
  syncLib(sceneDir);
  const lint = lintScene(sceneDir, { restricted: false, expect: { width: W, height: H } });
  if (lint.errors.length) { fs.rmSync(dir, { recursive: true, force: true }); throw new Error('Cảnh Wrapped lỗi: ' + lint.errors.join('; ')); }
  fs.writeFileSync(path.join(dir, 'brief.json'), JSON.stringify(briefOf(stats, built), null, 2));
  fs.writeFileSync(path.join(dir, 'PROMPT.md'), `# Claude Code Wrapped ${stats.year}\n\nCảnh dựng sẵn bằng wrapped/scene.mjs từ số liệu log trên máy, không dùng AI.\n`);
  const o = built.opts;
  const job = {
    id, templateId: WRAPPED_TEMPLATE, templateTitle: `Claude Code Wrapped ${stats.year}`, templateSource: 'builtin', restricted: false,
    content: `Claude Code Wrapped ${stats.year}`, durationS: o.durationS, aspect: '9:16', width: W, height: H,
    mode: 'manual', engine: 'wrapped', hasRef: false, audio: { music: o.music === 'none' ? 'none' : 'auto', voice: 'none', sfx: true },
    model: null, guidanceLang: o.lang, wrapped: { year: stats.year, lang: o.lang, hide: o.hide, anonProjects: o.anonProjects, scenes: built.plan.length },
    status: 'queued', runAt: null, source: options.source || 'api', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job, null, 2));
  logTo(job)(`tạo job Wrapped ${stats.year}: ${built.plan.length} cảnh (${built.plan.map((p) => p.kind).join(', ')}), ${o.durationS}s, ${o.lang}, nhạc ${o.music}${o.hide.length ? ', ẩn ' + o.hide.join('/') : ''}${o.anonProjects ? ', ẩn tên dự án' : ''} (từ ${job.source})`);
  return readJob(id);
}

export { JOBS };
