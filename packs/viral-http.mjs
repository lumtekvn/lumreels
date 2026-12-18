// REST cho vòng lan truyền + Style Hub (server/server.mjs gọi handleViralRoute). Lệnh ghi đã chặn Origin lạ ở server.mjs.
//   GET  /api/viral/settings            → {madeWith, hubWeb}            (cài đặt chia sẻ, mặc định madeWith=false)
//   POST /api/viral/settings            → {madeWith:boolean}            (JSON)
//   GET  /api/viral/decode?code=LR1~…   → {config, template, hub}       (chỉ đọc: không tạo job, không cài gì)
//   GET  /api/hub[?refresh=1]           → danh sách gói Hub đã kiểm + trạng thái cài trên máy
//   POST /api/hub/inspect               → {id}: tải gói từ Hub, kiểm sha256 + luật Hub, đưa vào hàng chờ cài
//                                          (trả đúng dạng /api/packs/inspect; cài bằng POST /api/packs/install như nhập file)
import { decodeStyleCode, templateStatus, shareSettings, setShareSettings } from './viral.mjs';
import { fetchHubIndex, fetchHubPack, HUB_WEB } from './hub.mjs';
import { stageInspect } from './http.mjs';
import { readPackManifest, validPackId } from './registry.mjs';
import { cmpVersion } from './pack.mjs';
import { originOk } from '../edit/http.mjs';

const httpErr = (code, msg, extra = {}) => Object.assign(new Error(msg), { code, ...extra });
let hubBusy = false;

function installedState(e) {
  const cur = readPackManifest(e.id);
  if (!cur) return { state: 'new', installedVersion: null };
  let c = 0;
  try { c = cmpVersion(e.version, cur.version); } catch { return { state: 'conflict', installedVersion: cur.version }; }
  return { state: c === 0 ? 'installed' : c > 0 ? 'upgrade' : 'older', installedVersion: cur.version };
}

/** Trả true nếu đã xử lý route. */
export async function handleViralRoute(req, res, p, url, { send, readBody, allowedHosts }) {
  if (!p.startsWith('/api/viral/') && p !== '/api/hub' && !p.startsWith('/api/hub/')) return false;
  const isGet = req.method === 'GET' || req.method === 'HEAD';
  // GET làm app gọi ra GitHub (/api/hub, /api/viral/decode): trang lạ không được gửi mù (như broll-http.mjs)
  const crossSite = String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site' || (allowedHosts && !originOk(req, allowedHosts));
  if (isGet && crossSite && (p === '/api/hub' || p === '/api/viral/decode')) { send(res, 403, { error: 'không gọi từ trang khác được' }); return true; }
  try {
    if (p === '/api/viral/settings' && isGet) { send(res, 200, { ...shareSettings(), hubWeb: HUB_WEB }); return true; }
    if (p === '/api/viral/settings' && req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) throw httpErr(415, 'cần Content-Type: application/json');
      const body = await readBody(req, 4096);
      send(res, 200, setShareSettings({ madeWith: body.madeWith }));
      return true;
    }
    if (p === '/api/viral/decode' && isGet) {
      let cfg;
      try { cfg = decodeStyleCode(url.searchParams.get('code')); } catch (e) { throw httpErr(400, e.message, { errCode: 'bad-code' }); }
      const template = templateStatus(cfg.templateId);
      let hub = null;
      if (!template.installed && template.packId) {
        try {
          const idx = await fetchHubIndex();
          const e = idx.entries.find((x) => x.id === template.packId);
          hub = e ? { id: e.id, name: e.name, nameEn: e.nameEn || null, author: e.author, version: e.version, ...installedState(e) } : { missing: true };
        } catch (e) { hub = e.hubCode === 'hub-empty' ? { missing: true } : { error: true }; }
      }
      send(res, 200, { config: cfg, template, hub });
      return true;
    }
    if (p === '/api/hub' && isGet) {
      const idx = await fetchHubIndex({ refresh: url.searchParams.get('refresh') === '1' });
      send(res, 200, { updated: idx.updated, skipped: idx.skipped, hubWeb: HUB_WEB, packs: idx.entries.map((e) => ({ ...e, ...installedState(e) })) });
      return true;
    }
    if (p === '/api/hub/inspect' && req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) throw httpErr(415, 'cần Content-Type: application/json');
      const body = await readBody(req, 4096);
      if (!validPackId(body.id)) throw httpErr(400, 'id gói không hợp lệ');
      if (hubBusy) throw httpErr(429, 'đang tải 1 gói khác từ Hub, chờ chút');
      hubBusy = true;
      try {
        const { entry, check } = await fetchHubPack(body.id);
        if (!check.pack?.manifest) throw httpErr(422, 'gói Hub bị từ chối: ' + (check.errors[0] || 'không đọc được'), { errCode: 'rejected' });
        const base = new Set(check.pack.report.errors);
        const baseW = new Set(check.pack.report.warnings);
        const view = stageInspect(check.pack, {
          source: 'hub', extraErrors: check.errors.filter((e) => !base.has(e)), extraWarnings: check.warnings.filter((w) => !baseW.has(w)),
          hub: { id: entry.id, tier: entry.tier, sha256: entry.sha256 },
        });
        console.log(`[hub] xem trước ${entry.id} ${entry.version} (${view.ok ? 'qua kiểm' : 'bị từ chối'})`);
        send(res, 200, view);
      } finally { hubBusy = false; }
      return true;
    }
    send(res, 404, { error: 'không có API này' });
    return true;
  } catch (e) {
    if (e.hubCode === 'hub-empty') { if (!res.headersSent) send(res, 404, { error: e.message, code: 'hub-empty' }); return true; }
    const code = Number.isInteger(e.code) ? e.code : /HTTP|fetch|timeout|ENOTFOUND|ECONN|aborted/i.test(e.message) ? 502 : 400;
    if (!res.headersSent) send(res, code, { error: e.message, ...(e.errCode ? { code: e.errCode } : code === 502 ? { code: 'net' } : {}) });
    return true;
  }
}
