#!/usr/bin/env node
// Kiểm gói "Video bán hàng" (generator/vn-seller.mjs, server/seller-http.mjs).
//   node server/test/vn-seller-check.mjs            → phần không cần server, không render (vài giây)
//   node server/test/vn-seller-check.mjs 4419       → thêm HTTP trên server đang chạy (chỉ lỗi + soát, không tạo video)
//   node server/test/vn-seller-check.mjs --render   → thêm 1 lần render thật (~1 phút, clip ≤ 10 giây từ ảnh mẫu tự sinh)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  parsePrice, viNumber, fmtVnd, loadRules, checkSeller, checkSpec, normalizeSellerSpec, buildScript, aiLabelOn, aiParts, sceneHtml, createSellerJob, RULES_FILE,
} from '../../generator/vn-seller.mjs';
import { jobDir, renderJob, readJob } from '../../generator/jobs.mjs';
import { lintScene, syncLib, probe } from '../../engine/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let fail = 0; let pass = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re ? re.test(e.message) : true; } };
const PORT = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a))) || 0;
const RENDER = process.argv.includes('--render');

// ---- 1. tiền ----
ok(parsePrice('199k') === 199000 && parsePrice('199.000đ') === 199000 && parsePrice('1,2tr') === 1200000 && parsePrice(250000) === 250000 && parsePrice('') === null, 'parsePrice nhận 199k / 199.000đ / 1,2tr / số / trống');
ok(throws(() => parsePrice('abc'), /không hiểu/), 'parsePrice từ chối chữ lạ');
const NUM = { 199000: 'một trăm chín mươi chín nghìn', 105000: 'một trăm linh năm nghìn', 21000: 'hai mươi mốt nghìn', 15000: 'mười lăm nghìn', 1250000: 'một triệu hai trăm năm mươi nghìn', 1001000: 'một triệu không trăm linh một nghìn', 2500000000: 'hai tỷ năm trăm triệu' };
for (const [n, w] of Object.entries(NUM)) ok(viNumber(Number(n)) === w, `viNumber ${n}`, viNumber(Number(n)));
ok(fmtVnd(1234567) === '1.234.567đ', 'fmtVnd dấu chấm + đ (không dùng ₫)');

// ---- 2. file luật ----
const rules = loadRules();
ok(rules.phrases.length >= 5 && rules.phrases.every((p) => p.sources.length && p.sources.every((s) => rules.sources[s]?.title)), 'mọi luật cụm từ có nguồn trỏ đúng');
ok(Object.values(rules.sources).every((s) => s.title && s.accessed), 'mọi nguồn có tiêu đề + ngày truy cập');
const rulesRaw = fs.readFileSync(RULES_FILE, 'utf8');
ok(rulesRaw.includes('142/2026/NĐ-CP') && rulesRaw.includes('Điều 18') && rulesRaw.includes('01/05/2026'), 'nguồn NĐ 142: số hiệu, Điều 18, hiệu lực 01/05/2026 (khớp research 06)');
const research = path.join(ROOT, '..', 'Video AI', '_final', '54-feature-research', '06-thi-truong-vn.md');
if (fs.existsSync(research)) { const r = fs.readFileSync(research, 'utf8'); ok(/Nghị định 142\/2026\/NĐ-CP, Điều 18/.test(r) && r.includes('01/05/2026'), 'research 06 có đúng số hiệu NĐ 142/2026 Điều 18'); }
const panel = fs.readFileSync(path.join(ROOT, 'server', 'public', 'seller-panel.js'), 'utf8');
const i18n = fs.readFileSync(path.join(ROOT, 'server', 'public', 'i18n.js'), 'utf8');
const vsStrings = i18n.split('\n').filter((l) => /'vs\.|'tabs\.seller'/.test(l)).join('\n');
ok(!/đúng luật|hợp pháp 100%|tuân thủ luật/i.test(vsStrings + panel + rulesRaw.replace(/"about"[^\n]*/, '')), 'không có chữ "đúng luật" trong app');
ok(/gợi ý tham khảo/i.test(rules.disclaimer.vi) || /tham khảo/i.test(rules.disclaimer.vi), 'disclaimer ghi "tham khảo"');
const viKeys = new Set([...i18n.slice(0, i18n.indexOf('const en = {')).matchAll(/'(vs\.[\w.-]+|tabs\.seller)'/g)].map((m) => m[1]));
const enKeys = new Set([...i18n.slice(i18n.indexOf('const en = {')).matchAll(/'(vs\.[\w.-]+|tabs\.seller)'/g)].map((m) => m[1]));
const used = new Set([...panel.matchAll(/t\('(vs\.[\w.-]+)'[,)]/g)].map((m) => m[1]).filter((k) => !k.endsWith('.')));
ok([...used].every((k) => viKeys.has(k)), 'mọi khoá vs.* panel dùng có bản VI', [...used].filter((k) => !viKeys.has(k)).join(','));
ok([...viKeys].every((k) => enKeys.has(k)) && viKeys.size === enKeys.size, 'khoá vs.* đủ EN = VI', [...viKeys].filter((k) => !enKeys.has(k)).join(','));

// ---- 3. bộ soát ----
const T = (text, where = 'screen') => ({ where, text });
const base = { name: 'Bình Lock&Lock', voice: 'Hải Đăng', imageCount: 1, clipCount: 1, durationS: 15, aspect: '9:16', hasAI: true, aiLabel: true };
const ids = (r) => r.items.filter((i) => i.level === 'warn').map((i) => i.id);
const matches = (r) => r.items.filter((i) => i.match).map((i) => i.match.toLowerCase());
let r = checkSeller({ ...base, texts: [T('Rẻ nhất thị trường, cam kết 100% hiệu quả'), T('Chữa khỏi mụn sau 7 ngày'), T('Bác sĩ khuyên dùng'), T('Bình Lock&Lock đây', 'voice')] });
for (const w of ['rẻ nhất', 'cam kết 100%', 'chữa khỏi', 'sau 7 ngày', 'bác sĩ khuyên dùng']) ok(matches(r).some((m) => m.includes(w)), `soát bắt "${w}"`, matches(r).join(','));
ok(!matches(r).includes('bác sĩ khuyên'), 'không báo trùng cụm ngắn nằm trong cụm dài');
ok(r.items.every((i) => i.sources.length && i.sources.every((s) => s.title)), 'mỗi cảnh báo có nguồn');
r = checkSeller({ ...base, texts: [T('Người trẻ nhất nhà cũng dùng được'), T('Bình Lock&Lock giữ lạnh 24 giờ', 'voice')] });
ok(!matches(r).includes('rẻ nhất'), 'không bắt nhầm "trẻ nhất" thành "rẻ nhất"');
ok(ids(r).length === 0, 'chữ sạch → 0 cảnh báo', ids(r).join(','));
r = checkSeller({ ...base, texts: [T('Bình Lock&Lock'), T('Mua ngay hôm nay', 'voice')] });
ok(ids(r).includes('voice.name'), 'giọng không nói tên sản phẩm → cảnh báo (chữ overlay không được tính)');
r = checkSeller({ ...base, voice: 'none', texts: [T('x')] });
ok(ids(r).includes('voice.none'), 'không lời đọc → cảnh báo');
r = checkSeller({ ...base, clipCount: 0, imageCount: 3, texts: [T('Bình Lock&Lock', 'voice')] });
ok(r.items.some((i) => i.id === 'media.static' && i.level === 'info'), 'toàn ảnh tĩnh → lưu ý thêm clip');
r = checkSeller({ ...base, aspect: '16:9', durationS: 90, texts: [T('Bình Lock&Lock', 'voice')] });
ok(ids(r).includes('format.ratio') && r.items.some((i) => i.id === 'format.duration'), 'khung 16:9 + 90 giây → nhắc tỉ lệ và thời lượng');
r = checkSeller({ ...base, aiLabel: false, texts: [T('Bình Lock&Lock', 'voice')] });
ok(ids(r).includes('ai.label.off'), 'có AI mà tắt nhãn → cảnh báo');
r = checkSeller({ ...base, category: 'supplement', texts: [T('Bình Lock&Lock', 'voice')] });
ok(ids(r).includes('category.notice'), 'thực phẩm chức năng thiếu câu "không phải là thuốc" → cảnh báo');
r = checkSeller({ ...base, template: 'review', reviewReal: false, texts: [T('Bình Lock&Lock', 'voice')] });
ok(ids(r).includes('review.real'), 'review chưa xác nhận thật → cảnh báo');
ok(r.items.some((i) => i.id === 'ai.platform.tiktok') && r.items.some((i) => i.id === 'ai.platform.shopee'), 'nhắc bật nhãn AI khi đăng TikTok + Shopee');

// ---- 4. spec + kịch bản ----
ok(throws(() => normalizeSellerSpec({ template: 'intro' }), /tên sản phẩm/), 'thiếu tên → lỗi');
ok(throws(() => normalizeSellerSpec({ template: 'price', name: 'A' }), /giá/i), 'mẫu giá thiếu giá → lỗi');
ok(throws(() => normalizeSellerSpec({ name: 'A', price: '100k', oldPrice: '90k' }), /Giá gốc/), 'giá gốc thấp hơn giá bán → lỗi');
ok(throws(() => normalizeSellerSpec({ template: 'compare', name: 'A', compareRows: ['chỉ hai | phần'] }), /3 phần/), 'dòng so sánh thiếu phần → lỗi');

// ---- 4b. sửa sau QA (VS-1..4, #10, #13) ----
{
  // VS-1: lỗi giá không nuốt cảnh báo khác
  const qa = { name: 'Bình A', price: '199k', oldPrice: '150k', tagline: 'Rẻ nhất thị trường, chỉ còn 5 cái cuối cùng!' };
  const ls = normalizeSellerSpec(qa, { lenient: true });
  ok(ls.oldPrice === null && ls.inputErrors?.some((m) => /Giá gốc/.test(m)), 'soát (lenient): giá gốc sai → bỏ giá gốc, ghi lỗi ô nhập, không ném');
  const lc = checkSpec(ls, { imageCount: 1, clipCount: 1 }).check;
  const lw = lc.items.filter((i) => i.level === 'warn');
  ok(lw[0]?.id === 'input' && lw.some((i) => i.id === 'phrase.superlative') && lw.some((i) => i.id === 'phrase.pressure'), 'lỗi giá + "rẻ nhất" + "chỉ còn 5 cái" hiện cùng lúc', lw.map((i) => i.id).join(','));
  ok(throws(() => normalizeSellerSpec(qa), /Giá gốc/), 'tạo video (không lenient) vẫn chặn giá gốc sai');
  ok(/old price must be higher/.test(lw[0]?.en || '') && !/Giá/.test(lw[0]?.en || ''), 'lỗi ô nhập có câu EN riêng (không lẫn tiếng Việt)', lw[0]?.en);
  const lr = normalizeSellerSpec({ template: 'compare', name: 'A', compareRows: ['chỉ hai | phần'], tagline: 'Cam kết 100%' }, { lenient: true });
  ok(lr.inputErrors?.length === 2 && checkSpec(lr, { imageCount: 1 }).check.items.some((i) => i.id === 'phrase.absolute-promise'), 'soát: dòng so sánh sai + mẫu thiếu dòng vẫn ra cảnh báo khác');
  ok(throws(() => normalizeSellerSpec({ price: '1k' }, { lenient: true }), /tên/), 'soát: thiếu tên vẫn báo lỗi rõ');
  // VS-2: khan hiếm giả
  const sc = checkSeller({ texts: [T('Chỉ còn 5 cái cuối cùng!'), T('Sắp hết hàng rồi'), T('Chỉ hôm nay thôi'), T('Số lượng có hạn'), T('3 hộp cuối cùng')], name: 'A', voice: 'none' });
  for (const w of ['chỉ còn 5 cái cuối cùng', 'sắp hết hàng', 'chỉ hôm nay', 'số lượng có hạn', '3 hộp cuối cùng']) ok(sc.items.some((i) => i.id === 'phrase.pressure' && i.match.toLowerCase() === w), `khan hiếm giả: bắt "${w}"`);
  ok(rules.phrases.find((p) => p.id === 'pressure').sources.includes('luat-qc-2012-d8k9'), 'luật khan hiếm có nguồn Luật QC Điều 8 khoản 9');
  ok(!checkSeller({ texts: [T('Hàng về cuối tuần, cuối cùng cũng có màu xanh')], name: 'A', voice: 'none' }).items.some((i) => i.id === 'phrase.pressure'), 'không bắt nhầm "cuối cùng" đứng một mình');
  // VS-3: cụm chồng nhau trong 1 câu thành 1 thẻ
  const ov = checkSeller({ texts: [T('Rẻ nhất thị trường luôn')], name: 'A', voice: 'none' }).items.filter((i) => i.id === 'phrase.superlative');
  ok(ov.length === 1 && /rẻ nhất thị trường/i.test(ov[0].match), '"Rẻ nhất" + "nhất thị trường" gộp thành 1 cảnh báo', ov.map((i) => i.match).join('|'));
  // VS-4: chữ nhãn AI khớp trạng thái ô, tính ngay ở máy khách
  ok(/function localAiParts/.test(panel) && /'vs\.aiOffWarn'/.test(panel) && /'vs\.aiOnExtra'/.test(panel) && !/S\.check\?\.aiParts/.test(panel), 'panel: chữ nhãn AI tính từ giọng/ảnh AI ngay, đủ 4 trạng thái');
  // #10: F5 về đúng tab bán hàng
  const cj = fs.readFileSync(path.join(ROOT, 'server', 'public', 'studio', 'create.js'), 'utf8');
  ok(/which === 'seller'\) && \(location\.hash === '#edit'/.test(cj), 'create.js: sang tab bán hàng thì xoá hash #edit');
  // #13 + MCP: mô tả tool tiếng Anh
  const mcp = fs.readFileSync(path.join(ROOT, 'mcp', 'server.mjs'), 'utf8');
  const blk = mcp.slice(mcp.indexOf('// ---- Shop video for Vietnamese sellers'), mcp.indexOf('await server.connect'));
  const viChars = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
  const descs = [...blk.matchAll(/(?:title|description): '([^']*)'|describe\('([^']*)'\)/g)].map((m) => m[1] ?? m[2]).filter((d) => !/Nội dung có sử dụng AI|Lóc en Lóc/.test(d));
  ok(descs.length >= 10 && descs.every((d) => !viChars.test(d)), 'MCP seller_check / make_seller_video: mô tả tiếng Anh', descs.filter((d) => viChars.test(d)).join(' | '));
  const syncF = path.join(ROOT, 'packages', 'lumreels-mcp', 'scripts', 'sync.mjs');
  if (fs.existsSync(syncF)) { const sy = fs.readFileSync(syncF, 'utf8'); ok(/seller_check: '/.test(sy) && /make_seller_video: '/.test(sy), 'sync.mjs TOOLS_EN có seller_check + make_seller_video'); }
}
const spec = normalizeSellerSpec({ template: 'price', name: 'Bình Lock&Lock', say: 'Bình Lóc en Lóc', price: '189k', oldPrice: '259k', benefits: ['Giữ đá 24 giờ'] });
const sc = buildScript(spec);
ok(sc.lines[0].text.includes('Bình Lock&Lock') && sc.lines[0].say.includes('Bình Lóc en Lóc') && !sc.lines[0].say.includes('Lock&Lock'), 'câu mở: chữ giữ tên thật, giọng đọc phiên âm');
ok(sc.lines.at(-1).text.includes('Bình Lock&Lock'), 'câu cuối nhắc lại tên sản phẩm');
ok(sc.lines.some((l) => (l.say || '').includes('một trăm tám mươi chín nghìn đồng')), 'giá đọc thành chữ');
ok(sc.lines.every((l, i) => i === 0 || l.t > sc.lines[i - 1].t) && sc.lines.at(-1).t < sc.duration, 'mốc lời tăng dần, trong thời lượng');
ok(aiLabelOn(spec) && aiParts(spec).includes('tts-voice'), 'giọng AI → nhãn AI tự bật');
ok(!aiLabelOn(normalizeSellerSpec({ name: 'A', voice: 'none' })), 'không lời, không ảnh AI → nhãn tắt mặc định');
ok(!aiLabelOn(normalizeSellerSpec({ name: 'A', aiLabel: false })), 'người dùng tắt nhãn → tắt (kèm cảnh báo)');
ok(aiLabelOn(normalizeSellerSpec({ name: 'A', voice: 'none', aiImages: true })), 'ảnh AI → nhãn bật');
const cs = checkSpec(normalizeSellerSpec({ name: 'Viên uống X', category: 'supplement', benefits: ['Đẹp da'] }), { imageCount: 1, clipCount: 1 });
ok(cs.check.items.some((i) => i.id === 'category.notice' && i.level === 'ok') && !cs.check.items.some((i) => i.id === 'phrase.medical-claim'), 'TPCN: câu khuyến cáo tự thêm, không tự báo "chữa bệnh" từ chính câu đó');
const sp = buildScript(normalizeSellerSpec({ name: 'A', aiLabelSpoken: true }));
ok(sp.lines[0].text === rules.aiLabel.spoken.vi && sp.lines[1].t > sp.lines[0].t + 1, 'nhãn AI bằng lời ở đầu audio (tuỳ chọn)');
const longer = buildScript(normalizeSellerSpec({ name: 'A', durationS: 30 }));
ok(Math.abs(longer.duration - 30) < 0.2, 'durationS giãn đúng thời lượng', String(longer.duration));

// ---- 5. cảnh: chữ người dùng không thành HTML; lint của engine qua ----
const evil = normalizeSellerSpec({ name: '</script><img src=x onerror=alert(1)>', benefits: ['<b>x</b>'] });
const es = buildScript(evil);
es.beats.forEach((b) => { b.media = 'm0'; });
const html = sceneHtml({ beats: es.beats, duration: es.duration, media: [{ id: 'm0', kind: 'img', frames: ['media/i0.jpg'], fps: 0 }], spec: evil, label: 'Nội dung có sử dụng AI', notice: null });
ok(!html.includes('</script><img') && !html.includes('<b>x</b>'), 'chữ người dùng được escape trong JSON (không chèn được thẻ)');
ok(!/\.innerHTML\s*=/.test(html), 'cảnh không dùng innerHTML');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-check-'));
const img = (name, color) => {
  const f = path.join(TMP, name);
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=800x800`, '-vf', 'drawbox=x=300:y=180:w=200:h=480:color=0x2C6E63:t=fill', '-frames:v', '1', f]);
  return f;
};
const clip = path.join(TMP, 'clip.mp4');
spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=540x960:d=2:r=30', '-pix_fmt', 'yuv420p', clip]);
const files = [{ path: clip, filename: 'clip.mp4' }, { path: img('a.jpg', '0xF3EEE6'), filename: 'a.jpg' }, { path: img('b.png', '0xFCE9D9'), filename: 'b.png' }];
const made = [];
try {
  const job = await createSellerJob({ template: 'intro', name: 'Bình Lock&Lock', say: 'Bình Lóc en Lóc', benefits: ['Giữ đá 24 giờ'], voice: 'Hải Đăng' }, files, { source: 'test' });
  made.push(job.id);
  const scene = path.join(jobDir(job.id), 'scene');
  syncLib(scene);
  const lint = lintScene(scene, { expect: { width: 1080, height: 1920 } });
  ok(!lint.errors.length, 'cảnh sinh ra qua lint của engine', lint.errors.join('; '));
  ok(!lint.warnings.some((w) => /₫|< 28px/.test(w)), 'không cảnh báo ₫ / chữ nhỏ', lint.warnings.join('; '));
  const sh = fs.readFileSync(path.join(scene, 'index.html'), 'utf8');
  ok(sh.includes('Nội dung có sử dụng AI'), 'nhãn AI nằm trong cảnh khi có giọng AI');
  ok(fs.readdirSync(path.join(scene, 'media')).filter((f) => f.startsWith('c0_')).length >= 12, 'clip → chuỗi khung (≥ 12)');
  const au = JSON.parse(fs.readFileSync(path.join(scene, 'audio.json'), 'utf8'));
  ok(au.voice.lines.every((l) => !l.say || !l.say.includes('Lock&Lock')) && au.voice.lines.some((l) => l.say?.includes('Lóc en Lóc')), 'audio.json: lời đọc dùng phiên âm');
  ok(readJob(job.id).seller?.check?.counts && readJob(job.id).status === 'queued', 'job.json có kết quả soát, chờ render');
  const off = await createSellerJob({ name: 'Áo thun', voice: 'none', aiLabel: 'auto' }, [files[1]], { source: 'test' });
  made.push(off.id);
  ok(!fs.readFileSync(path.join(jobDir(off.id), 'scene', 'index.html'), 'utf8').includes('"label":"Nội dung'), 'không có thành phần AI → không gắn nhãn');
  ok(await createSellerJob({ name: 'X' }, [{ path: path.join(TMP, 'x.txt'), filename: 'x.txt' }]).then(() => false, (e) => /chưa hỗ trợ|ENOENT/.test(e.message)), 'file lạ bị từ chối, không để lại job');

  if (RENDER) {
    const t0 = Date.now();
    const done = await renderJob(job.id);
    const info = done.status === 'done' ? await probe(path.join(jobDir(job.id), 'out.mp4')) : null;
    const dur = Number(info?.format?.duration);
    ok(done.status === 'done', `render thật xong (${((Date.now() - t0) / 1000).toFixed(0)}s)`, done.error || '');
    ok(dur > 4 && dur <= 10.5, `clip ≤ 10 giây (${dur.toFixed?.(1)}s)`);
    ok(info?.streams?.some((s) => s.codec_type === 'audio') && info?.streams?.some((s) => s.width === 1080 && s.height === 1920), 'MP4 1080×1920 có tiếng');
    made.length = 0; made.push(off.id); // giữ job render để xem lại
    console.log('MP4:', path.join(jobDir(job.id), 'out.mp4'));
  }
} finally {
  for (const id of made) fs.rmSync(jobDir(id), { recursive: true, force: true });
  fs.rmSync(TMP, { recursive: true, force: true });
}

// ---- 6. HTTP (server đang chạy) ----
if (PORT) {
  const req = (method, p, body, headers = {}) => new Promise((resolve) => {
    const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    const rq = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: { ...(data && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...(data ? { 'Content-Length': data.length } : {}), ...headers } }, (res) => {
      let s = ''; res.on('data', (c) => { s += c; }); res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { /* */ } resolve({ code: res.statusCode, json: j }); });
    });
    rq.on('error', (e) => resolve({ code: 0, err: e.message }));
    if (data) rq.write(data);
    rq.end();
  });
  let x = await req('GET', '/api/seller/options');
  ok(x.code === 200 && x.json.templates.length === 4 && x.json.aiLabel?.text?.vi, 'GET /api/seller/options');
  x = await req('POST', '/api/seller/check', { spec: { name: 'Kem X', tagline: 'Trắng da sau 7 ngày, tốt nhất' }, imageCount: 2 });
  ok(x.code === 200 && x.json.check.counts.warn >= 2, 'POST /api/seller/check bắt từ cấm', JSON.stringify(x.json?.check?.counts));
  x = await req('POST', '/api/seller/check', { spec: { name: 'Bình A', price: '199k', oldPrice: '150k', tagline: 'Rẻ nhất thị trường, chỉ còn 5 cái cuối cùng!' }, imageCount: 1 });
  ok(x.code === 200 && ['input', 'phrase.superlative', 'phrase.pressure'].every((id) => x.json.check.items.some((i) => i.id === id)), 'POST /api/seller/check: lỗi giá không che cảnh báo khác (VS-1)', JSON.stringify(x.json?.check?.items?.map((i) => i.id)));
  x = await req('POST', '/api/seller/check', { spec: { template: 'intro' } });
  ok(x.code === 400 && /tên sản phẩm/.test(x.json?.error || ''), 'check thiếu tên → 400');
  x = await req('POST', '/api/seller/check', { spec: { name: 'A' } }, { Origin: 'https://evil.example' });
  ok(x.code === 403, 'Origin lạ → 403');
  const B = '----vs' + Date.now();
  const mp = (parts) => Buffer.concat([...parts.map(([n, v, fn]) => Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="${n}"${fn ? `; filename="${fn}"` : ''}\r\n\r\n${v}\r\n`)), Buffer.from(`--${B}--\r\n`)]);
  x = await req('POST', '/api/seller/jobs', mp([['spec', JSON.stringify({ name: 'A' })], ['f0', 'xx', 'a.exe']]), { 'Content-Type': `multipart/form-data; boundary=${B}` });
  ok(x.code === 415, 'tải file .exe → 415', String(x.code));
  x = await req('POST', '/api/seller/jobs', mp([['spec', JSON.stringify({ template: 'price', name: 'A' })], ['f0', 'xx', 'a.jpg']]), { 'Content-Type': `multipart/form-data; boundary=${B}` });
  ok(x.code >= 400 && /giá/i.test(x.json?.error || ''), 'spec sai (mẫu giá thiếu giá) → lỗi trước khi nhận file', String(x.code));
  x = await req('POST', '/api/seller/jobs', { name: 'A' });
  ok(x.code === 415, 'không phải multipart → 415');
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
