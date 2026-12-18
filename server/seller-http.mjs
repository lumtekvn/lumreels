// REST cho "Video bán hàng" (generator/vn-seller.mjs). server/server.mjs gọi handleSellerRoute trước các route /api/jobs.
//   GET  /api/seller/options → {templates, categories, limits, aiLabel, disclaimer, rulesUpdated}
//   GET  /api/seller/rules   → nguyên file luật (generator/vn-seller-rules.json) để xem nguồn
//   POST /api/seller/check   → JSON spec (+ imageCount, clipCount) → {check, script, aiParts, aiLabel}. Chỉ cảnh báo.
//   POST /api/seller/jobs    → multipart: spec=<JSON>, f0..f7=<ảnh/clip>. Tạo job (status queued) rồi xếp hàng render. 201 + job.
// Lệnh ghi chặn Origin lạ. Tên file tải lên không thành đường dẫn (ghi vào thư mục tạm theo số thứ tự).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseMultipart, originOk, sendAndClose } from '../edit/http.mjs';
import { JOBS, renderJob, readJob } from '../generator/jobs.mjs';
import {
  loadRules, normalizeSellerSpec, checkSpec, createSellerJob, SELLER_TEMPLATES, SELLER_LIMITS, IMAGE_EXT, CLIP_EXT,
} from '../generator/vn-seller.mjs';

const httpErr = (code, msg) => Object.assign(new Error(msg), { code });
let uploading = false;

/** Trả true nếu đã xử lý route. ctx.enqueue(id, fn): hàng đợi render chung của server; ctx.jobView(job): dạng trả cho UI. */
export async function handleSellerRoute(req, res, p, { send, readBody, allowedHosts, enqueue, jobView }) {
  if (!p.startsWith('/api/seller/')) return false;
  if (req.method !== 'GET' && !originOk(req, allowedHosts)) { sendAndClose(res, req, send, 403, { error: 'origin không hợp lệ' }); return true; }
  try {
    if (p === '/api/seller/options' && req.method === 'GET') {
      const r = loadRules();
      send(res, 200, {
        templates: SELLER_TEMPLATES, categories: Object.entries(r.categories).map(([id, c]) => ({ id, vi: c.vi, en: c.en, notice: c.notice || null })),
        limits: { ...SELLER_LIMITS, imageExt: [...IMAGE_EXT], clipExt: [...CLIP_EXT] },
        aiLabel: r.aiLabel, disclaimer: r.disclaimer, rulesUpdated: r.updated,
      });
      return true;
    }
    if (p === '/api/seller/rules' && req.method === 'GET') { send(res, 200, loadRules()); return true; }
    if (p === '/api/seller/check' && req.method === 'POST') {
      const body = await readBody(req, 32 * 1024);
      const spec = normalizeSellerSpec(body.spec || body, { lenient: true }); // lỗi ô nhập thành cảnh báo, các cảnh báo khác vẫn hiện
      send(res, 200, checkSpec(spec, { imageCount: Number(body.imageCount) || 0, clipCount: Number(body.clipCount) || 0 }));
      return true;
    }
    if (p === '/api/seller/jobs' && req.method === 'POST') { await createFromUpload(req, res, send, { enqueue, jobView }); return true; }
    send(res, 404, { error: 'không có API này' });
  } catch (e) {
    const code = Number.isInteger(e.code) ? e.code : 400;
    if (!res.headersSent) send(res, code, { error: e.message });
  }
  return true;
}

async function createFromUpload(req, res, send, { enqueue, jobView }) {
  if (!/^multipart\/form-data/i.test(String(req.headers['content-type'] || ''))) { sendAndClose(res, req, send, 415, { error: 'gửi bằng multipart/form-data (spec + f0..f7)' }); return; }
  const maxBody = SELLER_LIMITS.maxFiles * SELLER_LIMITS.maxClipBytes;
  const len = Number(req.headers['content-length']);
  if (Number.isFinite(len) && len > maxBody) { sendAndClose(res, req, send, 413, { error: 'Tổng file quá lớn' }); return; }
  if (uploading) { sendAndClose(res, req, send, 429, { error: 'Đang nhận 1 video bán hàng khác, chờ xong rồi gửi tiếp' }); return; }
  uploading = true;
  fs.mkdirSync(JOBS, { recursive: true });
  const tmp = path.join(JOBS, '.seller-up-' + crypto.randomBytes(4).toString('hex')); // tên có "." → listJobs bỏ qua
  try {
    fs.mkdirSync(tmp, { recursive: true });
    let spec = null;
    const { fields, files } = await parseMultipart(req, {
      maxBytes: maxBody,
      tooBig: 'Tổng file quá lớn',
      fileTarget: (field, filename, early) => {
        const m = /^f([0-9])$/.exec(field);
        if (!m || Number(m[1]) >= SELLER_LIMITS.maxFiles) return null;
        // spec gửi trước file → kiểm luôn, sai thì khỏi nhận file
        if (!spec && early.spec !== undefined) spec = normalizeSellerSpec(JSON.parse(early.spec));
        const ext = path.extname(filename).toLowerCase();
        if (!IMAGE_EXT.has(ext) && !CLIP_EXT.has(ext)) throw httpErr(415, `Định dạng ${ext || '?'} chưa hỗ trợ (ảnh jpg/png/webp, clip mp4/mov/webm)`);
        return path.join(tmp, `${field}${ext}`);
      },
    });
    let input;
    try { input = JSON.parse(fields.spec || '{}'); } catch { throw httpErr(400, 'spec không phải JSON'); }
    const list = Object.entries(files).filter(([, f]) => f.size > 0).sort(([a], [b]) => a.localeCompare(b))
      .map(([, f]) => ({ path: f.path, filename: path.basename(String(f.filename || f.path)).slice(0, 120) }));
    const job = await createSellerJob(input, list, { source: 'web' });
    enqueue(job.id, () => renderJob(job.id));
    console.log(`[seller] ${job.id}: ${job.seller.spec.template}, ${list.length} ảnh/clip`);
    send(res, 201, jobView(readJob(job.id)));
  } catch (e) {
    const code = Number.isInteger(e.code) ? e.code : 422;
    if (!res.headersSent) { if (req.complete) send(res, code, { error: e.message }); else sendAndClose(res, req, send, code, { error: e.message }); }
  } finally {
    uploading = false;
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
