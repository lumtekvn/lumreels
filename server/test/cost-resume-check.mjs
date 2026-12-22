// Kiểm "báo trước chi phí/thời gian" (generator/estimate.mjs) + "render hỏng thì làm tiếp" (engine/segments.mjs, jobs.mjs resumeJob).
// node server/test/cost-resume-check.mjs [--no-render]
//  - phần 1–3: hàm thuần, không render.
//  - phần 4: render THẬT 1 clip 6 giây chia 3 cảnh, giả lập cảnh 2 hỏng (LUMREELS_TEST_FAIL_SEGMENT=1), bấm làm tiếp,
//    kiểm: cảnh 1 không render lại, không gọi AI, MP4 cuối đủ 180 khung và đúng màu từng cảnh.
// Không gọi AI, không cần khoá. Chạy với LUMREELS_HOME trỏ thư mục tạm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.ANTHROPIC_API_KEY = '';
process.env.ANTHROPIC_BASE_URL = '';
process.env.LUMREELS_SKIP_UPDATE = '1';
if (!process.env.LUMREELS_HOME) process.env.LUMREELS_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-cost-resume-'));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const noRender = process.argv.includes('--no-render');
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };

const S = await import('../../engine/segments.mjs');
const E = await import('../../generator/estimate.mjs');
const J = await import('../../generator/jobs.mjs');
const { run } = await import('../../engine/lib.mjs');

// ---------- 1. chia đoạn ----------
{
  delete process.env.LUMREELS_SEGMENT_MIN_S;
  const mk = (D, n) => ({ scenes: Array.from({ length: n }, (_, k) => ({ from: (k * D) / n, to: ((k + 1) * D) / n })) });
  const cover = (segs, D) => segs.length > 0 && segs[0].from === 0 && Math.abs(segs[segs.length - 1].to - D) < 1e-9 && segs.every((s, i) => i === 0 || s.from === segs[i - 1].to) && segs.every((s) => s.to > s.from);
  ok(S.planSegments({ duration: 8, brief: null }).length === 1, 'video 8s, không brief → 1 đoạn (render 1 lượt như cũ)');
  const p60 = S.planSegments({ duration: 60, brief: mk(60, 8) });
  ok(p60.length === 3 && cover(p60, 60), 'video 60s 8 cảnh → 3 đoạn phủ kín 0–60', JSON.stringify(p60));
  ok(p60.every((s) => s.scenes && s.scenes[0] <= s.scenes[1]) && p60[0].scenes[0] === 1 && p60[2].scenes[1] === 8, 'đoạn ghi đúng số cảnh đầu/cuối');
  const p600 = S.planSegments({ duration: 600, brief: mk(600, 75) });
  ok(p600.length <= S.MAX_SEGMENTS && cover(p600, 600), 'video 10 phút → tối đa 6 đoạn (đỡ tốn khởi động)', String(p600.length));
  const bad = S.planSegments({ duration: 30, brief: { scenes: [{ from: 'x' }, { from: 0, to: 99 }] } });
  ok(bad.length === 1 && cover(bad, 30), 'brief.scenes hỏng → bỏ qua, vẫn phủ kín');
  const p0 = S.planSegments({ duration: 6, brief: mk(6, 3), minS: 0 });
  ok(p0.length === 3 && p0[1].from === 2 && p0[1].to === 4, 'minS=0 → mỗi cảnh 1 đoạn');
  ok(S.segLabel(p0[1]) === 'cảnh 2' && S.segLabel({ i: 0, scenes: [3, 4] }) === 'cảnh 3–4' && S.segLabel({ i: 1, scenes: null }) === 'đoạn 2', 'nhãn đoạn dễ đọc');
  const nb = S.planSegments({ duration: 60, brief: null });
  ok(nb.length >= 2 && cover(nb, 60) && nb.every((s) => s.scenes === null), 'video dài không brief → cắt đều theo thời gian');
  // khoá: đổi cảnh → khoá khác; đổi audio.json → giữ khoá
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-key-'));
  fs.writeFileSync(path.join(tmp, 'index.html'), '<html>a</html>');
  fs.writeFileSync(path.join(tmp, 'audio.json'), '{}');
  const k1 = S.renderKey(tmp, { segments: p0 });
  fs.writeFileSync(path.join(tmp, 'audio.json'), '{"music":{"style":"upbeat"}}');
  const k2 = S.renderKey(tmp, { segments: p0 });
  fs.writeFileSync(path.join(tmp, 'index.html'), '<html>b</html>');
  const k3 = S.renderKey(tmp, { segments: p0 });
  ok(k1 === k2 && k1 !== k3, 'khoá đoạn: đổi audio.json giữ khoá, đổi index.html đổi khoá');
  ok(S.renderKey(tmp, { quality: 'draft', segments: p0 }) !== k3, 'khoá đoạn: đổi chất lượng đổi khoá');
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------- 2. ước token / tiền ----------
{
  const base = { templateId: '009', content: 'Mỗi tháng bỏ 3 triệu vào quỹ chỉ số, lãi 10%/năm', durationS: 8 };
  const api8 = E.estimateJob({ ...base, mode: 'api', model: 'sonnet' });
  ok(api8.engine === 'api' && api8.cost.kind === 'usd' && api8.cost.usd[0] > 0 && api8.cost.usd[0] < api8.cost.usd[1], 'Claude API → có $ (thấp < cao)', JSON.stringify(api8.cost));
  ok(api8.tokens.input[0] > 10000 && api8.tokens.input[0] < api8.tokens.input[1] && api8.tokens.output[0] < api8.tokens.output[1], 'Claude API → token vào/ra có khoảng hợp lý', JSON.stringify(api8.tokens));
  ok(api8.models.gen === 'claude-sonnet-5-5', 'model viết cảnh theo lựa chọn người dùng');
  const apiOpus = E.estimateJob({ ...base, mode: 'api', model: 'opus' });
  const apiHaiku = E.estimateJob({ ...base, mode: 'api', model: 'haiku' });
  ok(apiOpus.cost.usd[0] > api8.cost.usd[0] && api8.cost.usd[0] > apiHaiku.cost.usd[0], 'giá theo model: Opus > Sonnet > Haiku');
  const api60 = E.estimateJob({ ...base, mode: 'api', model: 'sonnet', durationS: 60 });
  ok(api60.tokens.output[1] > api8.tokens.output[1] && api60.cost.usd[1] > api8.cost.usd[1] && api60.scenes === 8, 'video dài hơn → nhiều cảnh, token và tiền cao hơn');
  ok(api60.time.renderS[0] > api8.time.renderS[0], 'video dài hơn → render lâu hơn');
  // tự tính lại $ cận dưới từ bảng giá: viết 1 lần (Sonnet) + duyệt 1 vòng nói OK (Opus)
  const P = (await import('../../generator/config.mjs')).PRICES;
  const plan = E.apiTokens({ promptTokens: 20000, D: 8, scenes: 1, hasRef: true, rounds: 2 });
  const g = plan.low.gen[0], r = plan.low.review[0];
  const want = (g.in * P['claude-sonnet-5-5'].in + g.out * P['claude-sonnet-5-5'].out + r.in * P['claude-opus-5-5'].in + r.out * P['claude-opus-5-5'].out) / 1e6;
  ok(want > 0 && plan.high.review.length === 2 && plan.high.gen.length === 2 && plan.low.review.length === 1, 'kịch bản gọi API: thấp = 1 viết + 1 duyệt, cao = viết + sửa + 2 vòng duyệt');
  const noReview = E.apiTokens({ promptTokens: 20000, D: 8, scenes: 1, hasRef: true, rounds: 0 });
  ok(noReview.low.review.length === 0 && noReview.high.review.length === 0, 'REVIEW_ROUNDS=0 → không tính lượt duyệt');
  const capped = E.apiTokens({ promptTokens: 20000, D: 600, scenes: 75, hasRef: false, maxOut: 8192 });
  ok(capped.high.gen.every((c) => c.out <= 8192), 'token ra không vượt giới hạn mỗi lượt của nhà cung cấp');
  const cc = E.estimateJob({ ...base, mode: 'claude' });
  ok(cc.cost.kind === 'subscription' && cc.cost.usd === null && cc.tokens?.rough === true, 'Claude Code → "trong gói", không ra $, token ghi là ước thô');
  const ag = E.estimateJob({ ...base, mode: 'agent' });
  ok(ag.cost.kind === 'agent' && ag.tokens === null && ag.time.generateS === null && ag.time.renderS[0] > 0, 'Agent ngoài → app không gọi AI, chỉ ước render');
  ok(typeof api8.summary === 'string' && /\$/.test(api8.summary) && /trong gói/.test(cc.summary), 'có câu tóm tắt cho MCP/CLI');
  let threw = false; try { E.estimateJob({ ...base, templateId: '999x' }); } catch { threw = true; }
  ok(threw, 'mẫu không có → báo lỗi như createJob');
  threw = false; try { E.estimateJob({ ...base, durationS: 9999 }); } catch { threw = true; }
  ok(threw, 'thời lượng ngoài giới hạn → báo lỗi');
  const lot = E.estimateJobs({ ...base, templateIds: ['009', '045'], mode: 'api', model: 'sonnet' });
  ok(lot.count === 2 && lot.total.cost.kind === 'usd' && Math.abs(lot.total.cost.usd[0] - lot.jobs.reduce((a, j) => a + j.cost.usd[0], 0)) < 1e-3, 'lô 2 mẫu → cộng tiền từng job');
  ok(lot.total.time.totalS[0] === lot.jobs[0].time.totalS[0] + lot.jobs[1].time.totalS[0], 'lô: hàng đợi chạy lần lượt → cộng thời gian');
  // khoá không lọt ra ngoài
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test-SECRETSECRET';
  const withKey = JSON.stringify(E.estimateJobs({ ...base, mode: 'api' }));
  process.env.ANTHROPIC_API_KEY = '';
  ok(!withKey.includes('SECRETSECRET'), 'kết quả ước không chứa khoá API');
}

// ---------- 3. thời gian theo lịch sử máy ----------
{
  const empty = { render: [], preview: [], gen: { claude: [], api: [] } };
  const d = E.renderEta(8, { history: empty });
  ok(d.basis === 'default' && d.s[0] > 0 && d.s[0] < d.s[1], 'chưa có lịch sử → số mặc định');
  const slow = { render: [{ D: 10, s: 212 }, { D: 20, s: 412 }, { D: 8, s: 172 }], preview: [10, 12], gen: { claude: [300, 360, 420], api: [] } };
  const h = E.renderEta(8, { history: slow });
  ok(h.basis === 'history' && h.samples === 3 && h.s[0] > d.s[1], 'máy chậm (lịch sử 20 s/giây video) → ước dài hơn mặc định', JSON.stringify(h));
  ok(E.renderEta(8, { history: slow, nSeg: 3 }).s[0] > h.s[0], 'thêm đoạn → cộng thời gian khởi động');
  const g = E.generateEta('claude', 8, { history: slow });
  ok(g.basis === 'history' && g.s[0] <= 360 && g.s[1] >= 360, 'thời gian AI viết cảnh lấy trung vị lịch sử Claude Code', JSON.stringify(g));
  ok(E.generateEta('manual', 8, { history: slow }) === null, 'agent ngoài → không ước thời gian AI');
  ok(E.fmtRange([30, 75]) === '30 giây–75 giây' && E.fmtRange([120, 300]) === '2 phút–5 phút', 'định dạng khoảng thời gian');
}

// ---------- 3b. nối đoạn giữ tiếng: đoạn có / không có tiếng → đúng 1 track, đúng chỗ ----------
const nAudio = async (f) => {
  const r = await run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', f]);
  return r.out.split(/\r?\n/).filter((l) => l.trim()).length;
};
{
  const { concatSegments } = await import('../../engine/render.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-cat-'));
  const mk = async (name, withAudio) => {
    const f = path.join(tmp, name);
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=320x240:r=30:d=2', ...(withAudio ? ['-f', 'lavfi', '-i', 'sine=f=440:d=2', '-c:a', 'aac', '-shortest'] : []), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f]);
    return f;
  };
  const vol = async (f, from) => {
    const r = await run('ffmpeg', ['-v', 'info', '-ss', String(from), '-t', '1.5', '-i', f, '-af', 'volumedetect', '-f', 'null', '-']);
    const m = /max_volume: (-?[\d.]+|-inf) dB/.exec(r.out);
    return m ? (m[1] === '-inf' ? -999 : Number(m[1])) : -999;
  };
  try {
    const a0 = await mk('a0.mp4', true), n1 = await mk('n1.mp4', false), a2 = await mk('a2.mp4', true), n3 = await mk('n3.mp4', false);
    const mixed = path.join(tmp, 'mixed.mp4');
    const r1 = await concatSegments([a0, n1, a2], mixed, { durations: [2, 2, 2] });
    ok(r1.ok && await nAudio(mixed) === 1, 'nối đoạn có tiếng + không tiếng → đúng 1 track âm thanh', JSON.stringify(r1));
    const pd = Number(JSON.parse((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', mixed])).out).format.duration);
    const v0 = await vol(mixed, 0.2), v1 = await vol(mixed, 2.2), v2 = await vol(mixed, 4.2);
    ok(Math.abs(pd - 6) < 0.1 && v0 > -30 && v1 < -60 && v2 > -30, 'tiếng đúng chỗ: đoạn 1 và 3 có tiếng, đoạn 2 im', JSON.stringify({ pd, v0, v1, v2 }));
    const none = path.join(tmp, 'none.mp4');
    const r2 = await concatSegments([n1, n3], none, { durations: [2, 2] });
    ok(r2.ok && await nAudio(none) === 0, 'không đoạn nào có tiếng → không thêm track (giống render 1 lượt)');
    const all = path.join(tmp, 'all.mp4');
    const r3 = await concatSegments([a0, a2], all, { durations: [2, 2] });
    ok(r3.ok && await nAudio(all) === 1, 'mọi đoạn có tiếng → giữ tiếng, 1 track');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---------- 3c. video dựng sẵn (engine starter, 0 đồng): làm tiếp không bao giờ sang bước AI ----------
{
  const job = J.createJob({ mode: 'starter', starter: { id: 'chat', fields: { title: 'Kiểm làm tiếp', lines: ['dòng 1', 'dòng 2'], cta: 'Theo dõi' } }, source: 'test' });
  const d = J.jobDir(job.id);
  const jf = path.join(d, 'job.json');
  const html = path.join(d, 'scene', 'index.html');
  const orig = fs.readFileSync(html, 'utf8');
  const setJob = (patch) => { const cur = JSON.parse(fs.readFileSync(jf, 'utf8')); fs.writeFileSync(jf, JSON.stringify({ ...cur, status: 'error', error: 'giả lập', ...patch })); };
  const notAi = (i) => i.stage !== 'fix' && i.stage !== 'generate' && i.stage !== 'agent' && !('estimate' in i);
  try {
    ok(job.engine === 'starter' && job.cost === 0, 'job dựng sẵn: engine starter, 0 đồng');
    setJob({});
    const i0 = J.resumeInfo(J.readJob(job.id));
    ok(i0.canResume && i0.stage === 'render' && i0.starter && !i0.rebuild && notAi(i0), 'dựng sẵn lỗi lần đầu → chỉ render lại, không bước AI', JSON.stringify(i0));
    let key = null; try { key = S.renderKey ? S.renderKey(path.join(d, 'scene')) : null; } catch { /* bỏ qua */ }
    setJob({ failures: { key, at: 'render', seg: 0, n: 2, transient: false } });
    const i1 = J.resumeInfo(J.readJob(job.id));
    ok(i1.stage === 'render' && i1.rebuild && i1.reason === 'repeat' && notAi(i1), 'dựng sẵn hỏng 2 lần đúng chỗ → dựng lại cảnh từ chữ đã lưu, KHÔNG "Sửa cảnh bằng AI"', JSON.stringify(i1));
    setJob({ failures: undefined });
    fs.writeFileSync(html, orig.replace(/ data-duration="[^"]*"/, ''));
    const i2 = J.resumeInfo(J.readJob(job.id));
    ok(i2.stage === 'render' && i2.rebuild && i2.reason === 'lint' && notAi(i2), 'cảnh dựng sẵn trượt kiểm tĩnh → dựng lại, không AI', JSON.stringify(i2));
    fs.rmSync(html);
    const i3 = J.resumeInfo(J.readJob(job.id));
    ok(i3.stage === 'render' && i3.rebuild && i3.reason === 'missing' && notAi(i3), 'cảnh dựng sẵn mất → dựng lại, không "AI viết cảnh"', JSON.stringify(i3));
    fs.mkdirSync(path.join(d, 'segments'), { recursive: true });
    fs.writeFileSync(path.join(d, 'segments', 'seg-00.mp4'), 'cu');
    const after = J.rebuildStarterScene(job.id);
    ok(fs.readFileSync(html, 'utf8') === orig, 'rebuildStarterScene: cảnh dựng lại y hệt bản tạo lúc đầu (từ job.starter.fields)');
    ok(!fs.existsSync(path.join(d, 'segments')) && after.render == null && after.failures == null, 'rebuildStarterScene: bỏ đoạn render cũ + lần hỏng cũ');
    const i4 = J.resumeInfo(J.readJob(job.id));
    ok(i4.stage === 'render' && !i4.rebuild && notAi(i4), 'sau khi dựng lại → làm tiếp là render thường', JSON.stringify(i4));
    ok(!J.readLog(job.id).some((l) => /AI viết cảnh/.test(l)), 'không có dòng log gọi AI');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

// ---------- 4. render thật: cảnh 2 hỏng → làm tiếp ----------
if (noRender) console.log('(bỏ qua phần render thật: --no-render)');
else {
  process.env.LUMREELS_SEGMENT_MIN_S = '0';
  process.env.LUMREELS_TEST_FAIL_SEGMENT = '1';
  const html = fs.readFileSync(path.join(HERE, 'fixtures', 'cost-resume-scene.html'), 'utf8');
  const brief = { templateId: '009', durationS: 6, scenes: [{ from: 0, to: 2, y: 'một' }, { from: 2, to: 4, y: 'hai' }, { from: 4, to: 6, y: 'ba' }] };
  // có nhạc nền (tạo trên máy, không gọi AI): kiểm luôn đường nối đoạn + trộn tiếng ra đúng 1 track âm thanh
  const job = J.createJob({ templateId: '009', content: 'Kiểm làm tiếp sau lỗi render (cost-resume-check)', durationS: 6, mode: 'manual', source: 'test', audio: { music: 'upbeat', voice: 'none', sfx: false } });
  const dir = J.jobDir(job.id);
  try {
    const sub = J.submitScene(job.id, html, brief);
    ok(sub.ok, 'nộp cảnh thử (6s, 3 cảnh)', JSON.stringify(sub.errors));
    const t0 = Date.now();
    const r1 = await J.renderJob(job.id);
    const s1 = Math.round((Date.now() - t0) / 1000);
    const segs1 = r1.render?.segments || [];
    ok(r1.status === 'error' && /cảnh 2/.test(r1.error || ''), 'lượt 1: hỏng ở cảnh 2, lỗi nói rõ cảnh nào', r1.error);
    ok(segs1.map((s) => s.status).join(',') === 'done,error,pending', 'lượt 1: trạng thái từng cảnh = xong, hỏng, chưa làm', segs1.map((s) => s.status).join(','));
    const seg0 = path.join(dir, 'segments', 'seg-00.mp4');
    ok(fs.existsSync(seg0), 'cảnh 1 đã render được giữ lại');
    const m0 = fs.statSync(seg0).mtimeMs;
    const info = J.resumeInfo(J.readJob(job.id));
    ok(info.canResume && info.stage === 'render' && info.done === 1 && info.total === 3 && info.from?.i === 1, 'resumeInfo: làm tiếp từ bước render, 1/3 xong, bắt đầu ở cảnh 2', JSON.stringify(info));
    // làm tiếp: không được đụng tới bước AI (job manual: nếu gọi runJob thì sẽ về waiting_agent)
    let seenM0 = null;
    const watch = setInterval(() => { if (fs.existsSync(seg0)) seenM0 = fs.statSync(seg0).mtimeMs; }, 200);
    const t1 = Date.now();
    const r2 = await J.resumeJob(job.id);
    clearInterval(watch);
    const s2 = Math.round((Date.now() - t1) / 1000);
    ok(r2.status === 'done', 'làm tiếp: job xong', r2.error);
    const log = J.readLog(job.id, 400).join('\n');
    ok(/không gọi lại AI/.test(log) && !/trạng thái → (generating|waiting_agent)/.test(log), 'làm tiếp: không chạy lại bước AI viết cảnh');
    ok(/giữ cảnh 1 .*đã render xong lần trước/.test(log), 'làm tiếp: log ghi giữ cảnh 1');
    ok(seenM0 === null || seenM0 === m0, 'làm tiếp: file cảnh 1 không bị render lại');
    ok((log.match(/render cảnh 2 /g) || []).length === 2 && (log.match(/render cảnh 1 /g) || []).length === 1, 'cảnh 1 render 1 lần, cảnh 2 render 2 lần (hỏng + làm tiếp)');
    ok(!fs.existsSync(path.join(dir, 'segments')), 'xong thì dọn thư mục đoạn tạm');
    ok(r2.timing?.resumed === true && r2.render?.finished === true, 'lượt làm tiếp không dùng để ước thời gian lần sau');
    const mp4 = path.join(dir, 'out.mp4');
    const pr = await run('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames,width,height', '-of', 'json', mp4]);
    const st = JSON.parse(pr.out || '{}').streams?.[0] || {};
    ok(Number(st.nb_read_frames) === 180 && st.width === 1080 && st.height === 1920, 'MP4 cuối: 180 khung (6s × 30fps), 1080×1920', JSON.stringify(st));
    const px = async (t) => {
      const f = await new Promise((res) => {
        import('node:child_process').then(({ spawn }) => {
          const p = spawn('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', mp4, '-vframes', '1', '-vf', 'crop=8:8:20:20,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true });
          const b = []; p.stdout.on('data', (d) => b.push(d)); p.on('close', () => res(Buffer.concat(b)));
        });
      });
      return [...f.subarray(0, 3)];
    };
    const near = (a, b) => a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) < 24);
    const c1 = await px(1), c2 = await px(3), c3 = await px(5);
    ok(near(c1, [7, 107, 135]) && near(c2, [122, 59, 0]) && near(c3, [45, 106, 45]), 'MP4 cuối: đúng màu cảnh 1/2/3 theo thứ tự (nối đúng chỗ)', JSON.stringify([c1, c2, c3]));
    ok(await nAudio(mp4) === 1, 'MP4 cuối (nối 3 đoạn + nhạc nền): đúng 1 track âm thanh');
    console.log(`(thời gian: lượt 1 ${s1}s, làm tiếp ${s2}s)`);
    // job chưa có cảnh: làm tiếp phải đi đúng nhánh (agent nộp cảnh / AI viết lại)
    const j3 = J.createJob({ templateId: '009', content: 'Kiểm đổi cảnh thì bỏ đoạn cũ (cost-resume-check)', durationS: 6, mode: 'manual', source: 'test', audio: { music: 'none', voice: 'none', sfx: false } });
    try {
      const jf = path.join(J.jobDir(j3.id), 'job.json');
      const cur = JSON.parse(fs.readFileSync(jf, 'utf8'));
      fs.writeFileSync(jf, JSON.stringify({ ...cur, status: 'error', error: 'giả lập', render: { key: 'khoa-cu', total: 3, segments: [{ i: 0, from: 0, to: 2, scenes: [1, 1], status: 'done' }] } }));
      fs.mkdirSync(path.join(J.jobDir(j3.id), 'segments'), { recursive: true });
      fs.writeFileSync(path.join(J.jobDir(j3.id), 'segments', 'seg-00.mp4'), 'cu');
      const i3 = J.resumeInfo(J.readJob(j3.id));
      ok(i3.stage === 'agent' && i3.canResume, 'agent ngoài chưa nộp cảnh → làm tiếp cần agent nộp cảnh', JSON.stringify(i3));
      let err = ''; try { await J.resumeJob(j3.id); } catch (e) { err = e.message; }
      ok(/submit_scene/.test(err), 'resumeJob báo cần nộp cảnh, không tự gọi AI');
      const cur2 = JSON.parse(fs.readFileSync(jf, 'utf8'));
      fs.writeFileSync(jf, JSON.stringify({ ...cur2, mode: 'claude' }));
      const i4 = J.resumeInfo(J.readJob(j3.id));
      ok(i4.stage === 'generate', 'chưa có cảnh + chế độ AI → làm tiếp phải chạy lại bước AI');
      fs.writeFileSync(jf, JSON.stringify({ ...cur2, status: 'done' }));
      ok(J.resumeInfo(J.readJob(j3.id)).canResume === false, 'job không lỗi → không có nút làm tiếp');
    } finally { fs.rmSync(J.jobDir(j3.id), { recursive: true, force: true }); }

    // cảnh hỏng do chính nó: hỏng 2 lần đúng 1 chỗ → không render lại vô hạn mà chuyển sang "Sửa cảnh bằng AI" kèm báo giá
    const j4 = J.createJob({ templateId: '009', content: 'Kiểm cảnh hỏng lặp lại (cost-resume-check)', durationS: 6, mode: 'claude', source: 'test', audio: { music: 'none', voice: 'none', sfx: false } });
    const d4 = J.jobDir(j4.id);
    try {
      ok(J.submitScene(j4.id, html, brief).ok, 'job 4: nộp cảnh');
      const a = await J.renderJob(j4.id);
      const ia = J.resumeInfo(a);
      ok(a.status === 'error' && a.failures?.n === 1 && a.failures.seg === 1 && ia.stage === 'render' && ia.retry === 1, 'hỏng lần 1 ở cảnh 2 → vẫn "làm tiếp" (render lại, không gọi AI)', JSON.stringify({ f: a.failures, ia }));
      fs.rmSync(path.join(d4, 'segments', '.fault-1'), { force: true }); // cho lỗi giả lập lặp lại đúng chỗ cũ
      const b = await J.resumeJob(j4.id);
      const ib = J.resumeInfo(b);
      ok(b.status === 'error' && b.failures?.n === 2 && ib.stage === 'fix' && ib.reason === 'repeat', 'hỏng lần 2 đúng cảnh 2, cùng nội dung → chuyển sang sửa cảnh bằng AI', JSON.stringify({ f: b.failures, ib }));
      const est = E.estimateForJob(b);
      ok(est && est.cost.kind === 'subscription' && est.totalS[0] > 0, 'sửa cảnh bằng AI có kèm báo giá + thời gian', JSON.stringify(est));
      // lỗi của máy (hết RAM…) lặp lại thì không đổ cho cảnh
      const jf = path.join(d4, 'job.json');
      const cur = JSON.parse(fs.readFileSync(jf, 'utf8'));
      fs.writeFileSync(jf, JSON.stringify({ ...cur, failures: { ...cur.failures, transient: true } }));
      ok(J.resumeInfo(J.readJob(j4.id)).stage === 'render', 'lỗi máy lặp lại (transient) → vẫn chỉ render lại');
      // nội dung cảnh đổi (người dùng sửa ở Studio) → đếm lại từ đầu
      fs.writeFileSync(jf, JSON.stringify({ ...cur, failures: { ...cur.failures, key: 'khac' } }));
      ok(J.resumeInfo(J.readJob(j4.id)).stage === 'render', 'cảnh đã đổi từ lần hỏng trước → làm tiếp bằng render');
      // cảnh trượt kiểm tĩnh (api ghi cảnh rồi trượt kiểm / Claude thoát giữa chừng) → không render lại cảnh hỏng
      fs.writeFileSync(jf, JSON.stringify({ ...cur, failures: undefined }));
      fs.writeFileSync(path.join(d4, 'scene', 'index.html'), html.replace(' data-duration="6"', ''));
      const ic = J.resumeInfo(J.readJob(j4.id));
      ok(ic.stage === 'fix' && ic.reason === 'lint' && ic.errors?.length > 0, 'cảnh trượt kiểm tĩnh → sửa cảnh bằng AI, không render lại', JSON.stringify(ic));
      fs.writeFileSync(jf, JSON.stringify({ ...cur, failures: undefined, mode: 'manual' }));
      const id2 = J.resumeInfo(J.readJob(j4.id));
      let err4 = ''; try { await J.resumeJob(j4.id); } catch (e) { err4 = e.message; }
      ok(id2.stage === 'agent' && id2.reason === 'lint' && /sửa và nộp lại/.test(err4), 'job agent có cảnh hỏng → báo agent sửa cảnh, không render lại');
    } finally { fs.rmSync(d4, { recursive: true, force: true }); }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    delete process.env.LUMREELS_TEST_FAIL_SEGMENT;
  }
}

// ---------- 5. MCP: estimate_video, resume_job, create_video kèm ước ----------
{
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const ROOT = path.resolve(HERE, '..', '..');
  const env = { ...process.env, LUMREELS_TEST_FAIL_SEGMENT: '' };
  const T = { timeout: 240_000 }; // máy bận (nhiều tiến trình render) thì MCP server nạp chậm (đo được 70 s)
  const client = new Client({ name: 'cost-resume-check', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'mcp', 'server.mjs')], cwd: ROOT, env, stderr: 'ignore' }), T);
  try {
    const names = (await client.listTools(undefined, T)).tools.map((x) => x.name);
    ok(names.includes('estimate_video') && names.includes('resume_job'), 'MCP có tool estimate_video và resume_job');
    const r = await client.callTool({ name: 'estimate_video', arguments: { templateId: '009', durationS: 30, content: 'abc' } }, undefined, T);
    const e = JSON.parse(r.content[0].text);
    ok(!r.isError && e.scenes === 4 && e.cost?.kind && Array.isArray(e.time?.totalS) && typeof e.summary === 'string', 'MCP estimate_video trả cảnh, tiền, thời gian, tóm tắt', r.content[0].text.slice(0, 200));
    const lot = JSON.parse((await client.callTool({ name: 'estimate_video', arguments: { templateIds: ['009', '045'], mode: 'agent' } }, undefined, T)).content[0].text);
    ok(lot.count === 2 && lot.total?.cost?.kind === 'agent', 'MCP estimate_video nhiều mẫu → tổng');
    const c = await client.callTool({ name: 'create_video', arguments: { templateId: '009', content: 'Kiểm create_video kèm ước (cost-resume-check)', mode: 'agent', durationS: 8 } }, undefined, T);
    const info = JSON.parse(c.content[0].text);
    ok(!c.isError && info.estimate?.cost?.kind === 'agent' && info.estimate?.time?.renderS?.length === 2, 'MCP create_video trả kèm bản ước', c.content[0].text.slice(0, 200));
    const rj = await client.callTool({ name: 'resume_job', arguments: { jobId: info.jobId } }, undefined, T);
    ok(rj.isError && /only failed \(error\) jobs can be resumed/.test(rj.content[0].text), 'MCP resume_job từ chối job không lỗi');
    if (info.jobId) fs.rmSync(J.jobDir(info.jobId), { recursive: true, force: true });
  } catch (e) { ok(false, 'MCP gọi được', e.message); } finally { await client.close(); }
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
