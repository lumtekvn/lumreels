// REST cho "Cú AI trong cảnh" (generator/ai-shots.mjs). Chỉ nhận từ chính app (Origin / Sec-Fetch-Site) như /api/doctor.
//   GET    /api/ai-shots/key                 → { saved, hint, source }         (không bao giờ trả khoá)
//   POST   /api/ai-shots/key       { key }   → lưu khoá OpenRouter vào credentials.json (aiKeys.openrouter)
//   DELETE /api/ai-shots/key                 → xoá khoá đã nhập riêng
//   GET    /api/ai-shots/settings            → { capUsd }      POST { capUsd } → lưu trần chi mỗi video
//   GET    /api/ai-shots/models?kind=video|image → danh sách model (+ giá $/giây với clip)
//   GET    /api/jobs/:id/ai-shots            → trạng thái (báo giá, lượt chạy, đã chi, link ai.mp4)
//   POST   /api/jobs/:id/ai-shots/quote      { kind, model, count, durS, resolution, prompt, at? } → báo giá (không tốn tiền)
//   POST   /api/jobs/:id/ai-shots/confirm    { quoteId, totalUsd } → chạy (tốn tiền OpenRouter của người dùng)
//   GET    /jobs/:id/ai.mp4                  → video đã chèn cú AI
import path from 'node:path';
import { JOBS } from '../generator/jobs.mjs';
import { aiKeyHint, saveAiKey, removeAiKey, aiKeyShapeOk, AI_KEY_ORIGIN } from '../generator/user-key.mjs';
import { readSettings, saveSettings, checkAiKey, listModels, videoPrice, quoteShots, confirmShots, shotsState, AiShotError, MAX_SHOTS, MAX_CAP_USD, RESOLUTIONS } from '../generator/ai-shots.mjs';

const CRED_ERR = new Set(['restrict', 'cred_unreadable', 'cred_corrupt']);
let lastKeyOp = 0;

function sameApp(req, originOk) {
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site && !['same-origin', 'none'].includes(site)) return false;
  if (req.headers.origin !== undefined && !originOk(req)) return false;
  return true;
}

/** Router. Trả true nếu đã xử lý. */
export async function handleAiShotsRoute(req, res, p, url, { send, readBody, serveFile, originOk }) {
  const mf = /^\/jobs\/([\w-]+)\/ai\.mp4$/.exec(p);
  if (mf && (req.method === 'GET' || req.method === 'HEAD')) { serveFile(req, res, path.join(JOBS, mf[1]), 'ai.mp4'); return true; }
  const mj = /^\/api\/jobs\/([\w-]+)\/ai-shots(?:\/(quote|confirm))?$/.exec(p);
  if (!p.startsWith('/api/ai-shots') && !mj) return false;
  if (!sameApp(req, originOk)) { send(res, 403, { error: 'origin không hợp lệ' }); return true; }
  try {
    if (p === '/api/ai-shots/key') {
      if (req.method === 'GET') { send(res, 200, { ...aiKeyHint(), origin: AI_KEY_ORIGIN }); return true; }
      if (!['POST', 'DELETE'].includes(req.method)) { send(res, 405, { error: 'method' }); return true; }
      if (Date.now() - lastKeyOp < 1000) { send(res, 429, { error: 'Bấm chậm lại chút' }); return true; }
      lastKeyOp = Date.now();
      if (req.method === 'DELETE') { const removed = removeAiKey(); console.log(`[ai-shots] xoá khoá OpenRouter (${removed ? 'đã xoá' : 'không có'})`); send(res, 200, { removed, ...aiKeyHint() }); return true; }
      const body = await readBody(req, 4096);
      const k = typeof body.key === 'string' ? body.key.trim() : '';
      if (!aiKeyShapeOk(k)) { send(res, 400, { error: 'Khoá không đúng dạng: dán nguyên khoá OpenRouter (bắt đầu bằng sk-or-), không có dấu cách.', code: 'shape' }); return true; }
      // kiểm với OpenRouter trước khi lưu (GET /api/v1/key, miễn phí): sai thì báo ngay, không lưu
      const check = await checkAiKey(k);
      if (check.valid === false) {
        console.log(`[ai-shots] khoá OpenRouter bị từ chối (${check.status}), không lưu`);
        send(res, 400, { error: `OpenRouter không nhận khoá này (${check.status}). Kiểm lại trên openrouter.ai/keys rồi dán khoá khác.`, code: 'invalid_key', check }); return true;
      }
      const saved = saveAiKey(k);
      console.log(`[ai-shots] lưu khoá OpenRouter ${saved.hint} (siết quyền file: ${saved.restricted ? 'có' : 'không'}), kiểm: ${check.code}`);
      send(res, 200, { saved: true, restricted: saved.restricted, verified: check.valid === true, check, ...aiKeyHint() });
      return true;
    }
    if (p === '/api/ai-shots/settings') {
      if (req.method === 'GET') { send(res, 200, { ...readSettings(), maxCapUsd: MAX_CAP_USD, maxShots: MAX_SHOTS, resolutions: RESOLUTIONS }); return true; }
      if (req.method !== 'POST') { send(res, 405, { error: 'method' }); return true; }
      const body = await readBody(req, 4096);
      send(res, 200, saveSettings({ capUsd: body.capUsd }));
      return true;
    }
    if (p === '/api/ai-shots/models' && req.method === 'GET') {
      const kind = url.searchParams.get('kind') === 'image' ? 'image' : 'video';
      const list = await listModels(kind, { fresh: url.searchParams.get('fresh') === '1' });
      const res720 = (m) => videoPrice(m.skus, { resolution: '720p' });
      send(res, 200, { kind, models: list.map((m) => (kind === 'video' ? { ...m, perSecond720: res720(m)?.perSecond ?? null } : m)) });
      return true;
    }
    if (mj) {
      const id = mj[1];
      if (!mj[2] && req.method === 'GET') { const s = shotsState(id); send(res, s ? 200 : 404, s || { error: 'không thấy job' }); return true; }
      if (req.method !== 'POST' || !mj[2]) { send(res, 405, { error: 'method' }); return true; }
      const body = await readBody(req, 16 * 1024);
      if (mj[2] === 'quote') {
        const at = Array.isArray(body.at) && body.at.length ? body.at : undefined;
        send(res, 200, await quoteShots(id, { kind: body.kind, model: body.model, count: Number(body.count), durS: Number(body.durS), resolution: body.resolution, prompt: body.prompt, at }));
        return true;
      }
      const r = confirmShots(id, { quoteId: body.quoteId, totalUsd: Number(body.totalUsd) });
      r.done.catch((e) => console.error('[ai-shots]', id, e.message));
      console.log(`[ai-shots] ${id}: xác nhận báo giá ${r.quote.id} $${r.quote.totalUsd}`);
      send(res, 202, { started: true, quote: r.quote });
      return true;
    }
    send(res, 404, { error: 'không có API này' });
    return true;
  } catch (e) {
    if (e instanceof AiShotError) { send(res, e.status || 400, { error: e.message, code: e.code }); return true; }
    if (CRED_ERR.has(e.code)) { send(res, e.code === 'restrict' ? 500 : 409, { error: e.message, code: e.code }); return true; }
    send(res, 400, { error: String(e.message || e).slice(0, 300) });
    return true;
  }
}
