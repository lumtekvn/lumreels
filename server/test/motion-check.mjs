#!/usr/bin/env node
// Kiểm motion graphics chèn vào clip tự quay (edit/motion.mjs + lower_third/callout trong edit/graphics.mjs):
//   chọn 3–6 điểm từ lời (số có đơn vị, danh sách đếm, tên riêng, từ khoá), không bịa chữ/số, không chồng nhau,
//   tôn trọng chữ bị cắt + đồ hoạ LLM có sẵn, tất định; dựng ra EDL hợp lệ (kiểu không có khối graphics vẫn chạy),
//   vẽ HTML có escape, số kiểu Anh cho clip tiếng Anh; Studio: tắt 1 đồ hoạ = bỏ khi lưu; tham số lang/motion.
//   node server/test/motion-check.mjs                 → phần không cần render
//   node server/test/motion-check.mjs <editId>        → thêm kiểm bản đã dựng trong edits/<editId> (EDL + out.mp4)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickMotion, motionTarget, listMarker, MOTION_MIN, MOTION_MAX } from '../../edit/motion.mjs';
import { compileGraphics, graphicsScene, checkGraphics, layoutGraphics, GRAPHIC_TYPES, SOLID, GFX_RUNTIME, fmtNum } from '../../edit/graphics.mjs';
import { GraphicSchema, withFrame, SAFE, OUT, validateEdl } from '../../edit/edl.mjs';
import { parseMotion } from '../../edit/jobs.mjs';
import { GRAPHIC_TYPES as LINT_TYPES } from '../../packs/lint.mjs';
import { langNote } from '../../edit/planner.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0; let fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };

/** Lời giả có nhịp thật: 0,38 s/chữ, nghỉ 0,6 s sau dấu câu. */
function speak(text, start = 0.3) {
  let t = start;
  return text.split(/\s+/).filter(Boolean).map((w, i) => { const o = { i, w, s: +t.toFixed(2), e: +(t + 0.32).toFixed(2), unsure: false, p: 0.95 }; t += /[.,!?]$/.test(w) ? 0.95 : 0.38; return o; });
}
const kinds = (r) => r.items.map((g) => g.type);
const spanOf = (words, g) => [words[g.at].s, Math.max(words[g.until].e + 0.7, words[g.at].s + 1.5)];
const noOverlap = (words, items) => items.every((a, i) => items.every((b, j) => i >= j || spanOf(words, a)[1] <= spanOf(words, b)[0] || spanOf(words, b)[1] <= spanOf(words, a)[0]));
const textIn = (words, s) => { const all = words.map((w) => w.w.replace(/[^\p{L}\p{N}$%]/gu, '').toLowerCase()); return String(s).split(/\s+/).every((x) => all.includes(x.replace(/[^\p{L}\p{N}$%]/gu, '').toLowerCase())); };

// ---- 1. tiếng Anh: đủ 4 loại -----------------------------------------------------------------------------------------
const EN = 'Hi, my name is Sarah Chen. Today three money tips. First, track every expense. Second, save 20 percent of your income. '
  + 'Third, invest in index funds. I talked to Warren Buffett once and he said the key is patience. Last year I saved $5,000 in six months. '
  + 'Budgeting sounds boring but budgeting works. Start budgeting tonight and keep budgeting.';
const enW = speak(EN);
const en = pickMotion({ words: enW, lang: 'en' });
ok(en.items.length >= MOTION_MIN && en.items.length <= MOTION_MAX, `EN: ${en.items.length} đồ hoạ (3–6)`, JSON.stringify(en.picked));
for (const ty of ['lower_third', 'checklist', 'counter']) ok(kinds(en).includes(ty), `EN: có ${ty}`, kinds(en).join(','));
const lt = en.items.find((g) => g.type === 'lower_third');
ok(lt?.data.title === 'Sarah Chen', 'EN: thanh tên đúng "Sarah Chen" (từ "my name is")', lt?.data.title);
const cl = en.items.find((g) => g.type === 'checklist');
ok(cl?.data.items.length === 3 && cl.data.items.map((x) => x.text).join('|') === 'Track every expense|Save 20 percent of your income|Invest in index funds', 'EN: checklist 3 ý đúng lời', cl?.data.items.map((x) => x.text).join('|'));
ok(cl?.data.items.every((x) => textIn(enW, x.text)), 'EN: mọi chữ trong checklist có trong lời');
const ct = en.items.find((g) => g.type === 'counter');
ok(ct && ((ct.data.value === 5000 && ct.data.prefix === '$') || (ct.data.value === 20 && ct.data.suffix === '%')), 'EN: số chạy lấy đúng số + đơn vị người nói ($5,000 hoặc 20%)', JSON.stringify(ct?.data));
ok(noOverlap(enW, en.items), 'EN: các đồ hoạ không chồng thời gian');
ok(en.items.every((g) => g.data.src === 'motion' && g.at <= g.until), 'EN: đánh dấu src=motion, at ≤ until');
ok(JSON.stringify(pickMotion({ words: enW, lang: 'en' })) === JSON.stringify(en), 'tất định: cùng lời → cùng kết quả');

// ---- 2. tiếng Việt: danh sách, số có đơn vị, bỏ số trơn / mạo từ / khoảng số -------------------------------------------
const VI = 'Ai là những người nên mua con này. Một, những anh em nhiều tiền. Hai, những anh em rất nhiều tiền. Ba, những anh em thừa tiền. '
  + 'Mỗi ngày cà phê hết 50.000 đồng. Một tháng tiêu 1 triệu rưỡi. Con 5080 thì giá tầm 57, 58 triệu. Bí quyết là mua đúng lúc.';
const viW = speak(VI);
const vi = pickMotion({ words: viW, lang: 'vi' });
ok(vi.items.length >= MOTION_MIN && vi.items.length <= MOTION_MAX, `VI: ${vi.items.length} đồ hoạ (3–6)`, JSON.stringify(vi.picked));
const vcl = vi.items.find((g) => g.type === 'checklist');
ok(vcl?.data.items.map((x) => x.text).join('|') === 'Anh em nhiều tiền|Anh em rất nhiều tiền|Anh em thừa tiền', 'VI: "Một, … Hai, … Ba, …" thành checklist 3 ý', vcl?.data.items.map((x) => x.text).join('|'));
const vct = vi.items.filter((g) => g.type === 'counter');
ok(vct.some((g) => (g.data.value === 50000 && g.data.suffix === 'đ') || (g.data.value === 1.5 && g.data.suffix === 'triệu')), 'VI: số chạy 50.000 đ / 1,5 triệu', JSON.stringify(vct.map((g) => g.data)));
ok(!vct.some((g) => [1, 5080, 57, 58].includes(g.data.value)), 'VI: không vẽ "một tháng", số trơn 5080, khoảng "57, 58 triệu"', JSON.stringify(vct.map((g) => g.data.value)));
const vco = vi.items.find((g) => g.type === 'callout');
ok(!vco || textIn(viW, vco.data.label), 'VI: callout lấy chữ trong lời', vco?.data.label);
ok(listMarker(speak('một cái'), 0, 'vi') === null && listMarker(speak('Một, a'), 0, 'vi')?.rank === 1, 'VI: "một" mạo từ không phải dấu đếm, "Một," thì là');
ok(noOverlap(viW, vi.items), 'VI: không chồng thời gian');

// ---- 3. tên người dùng khai, chữ bị cắt, đồ hoạ LLM có sẵn ---------------------------------------------------------------
const nmW = speak('Xin chào cả nhà. Hôm nay lumfin giới thiệu cách tiết kiệm. Mỗi tháng để dành 2 triệu đồng là đủ.');
const nm = pickMotion({ words: nmW, lang: 'vi', names: ['Lumfin'] });
ok(nm.items.some((g) => g.type === 'lower_third' && g.data.title === 'Lumfin'), 'tên khai "Lumfin" (máy nghe "lumfin") → thanh tên viết đúng chính tả người dùng');
const twoIdx = nmW.findIndex((w) => w.w === '2');
const cut = pickMotion({ words: nmW, lang: 'vi', names: ['Lumfin'], dropped: new Set([twoIdx, twoIdx + 1, twoIdx + 2]) });
ok(!cut.items.some((g) => g.type === 'counter'), 'chữ bị cắt ("2 triệu đồng") → không vẽ số đó');
const llm = [{ type: 'bar_chart', at: 0, until: enW.length - 1, estimate: false, data: {} }];
ok(pickMotion({ words: enW, lang: 'en', taken: llm }).items.length === 0, 'đồ hoạ LLM phủ cả clip → motion không chèn chồng');
ok(motionTarget(10) === 3 && motionTarget(40) === 5 && motionTarget(300) === 6, 'số lượng theo độ dài: 10 s → 3, 40 s → 5, dài → 6');

// ---- 4. dựng EDL: kiểu không có khối graphics, tiếng Anh → số kiểu Anh -------------------------------------------------
const keep = [{ start: 0, end: enW[enW.length - 1].e + 1 }];
const style = { id: 'sach-gon', zoom: { minGap: 5 } }; // không có style.graphics
const cg = compileGraphics({ plan: en.items, words: enW, keep, style, lang: 'en' });
ok(cg.graphics.length === en.items.length && !cg.warnings.length, `compileGraphics: ${cg.graphics.length} đồ hoạ, không cảnh báo (kiểu không có khối graphics)`, cg.warnings.join('; '));
ok(cg.graphics.every((g) => g.data.nf === 'en'), 'clip tiếng Anh: đồ hoạ mang nf=en');
ok(cg.graphics.every((g) => cg.sfx.some((s) => s.at === g.data.at && ['pop', 'whoosh'].includes(s.name))) && cg.sfx.every((s) => ['pop', 'whoosh', 'tick'].includes(s.name) && s.gainDb <= -14), 'tiếng động nhẹ mặc định khi vào (pop/whoosh, tick cho từng ý checklist, ≤ −14 dB)', JSON.stringify(cg.sfx));
ok(cg.graphics.every((g) => GraphicSchema.safeParse({ ...g, box: { x: 100, y: 300, w: 600, h: 140, scale: 1 } }).success), 'EDL schema nhận lower_third / callout / counter / checklist');
ok(GRAPHIC_TYPES.includes('lower_third') && GRAPHIC_TYPES.includes('callout') && LINT_TYPES.includes('callout') && LINT_TYPES.includes('lower_third'), 'loại mới có trong graphics.mjs và packs/lint.mjs');
ok(SOLID.has('callout') && !SOLID.has('lower_third'), 'callout đặc (không kính mờ), lower_third có kính');

// dàn trang: mặt giữa khung 9:16 → thanh tên lề trái, dưới mặt, trong vùng an toàn
withFrame('9:16', () => {
  const g = cg.graphics.find((x) => x.type === 'lower_third');
  const faces = { step: 0.25, boxes: Array.from({ length: 80 }, (_, k) => [k * 0.25, [340, 420, 740, 900]]) };
  const w = layoutGraphics([g], keep, faces, 1500);
  const X0 = Math.round(SAFE.x0 * OUT.width);
  ok(!w.length && g.box && g.box.x === X0 + 8 && g.box.y >= 900 && g.box.y + g.box.h <= 1500, `lower_third: lề trái (x=${g.box?.x}), dưới mặt (y=${g.box?.y}), trên phụ đề`, w.join('; '));
});

// ---- 5. vẽ: escape, số kiểu Anh, runtime -------------------------------------------------------------------------------
const evil = { id: 'g9', type: 'lower_third', start: 1, end: 4, estimate: false, data: { at: 1, title: '<img src=x onerror=alert(1)>', kicker: '"><script>' }, box: { x: 60, y: 1200, w: 620, h: 168, scale: 1 }, face: null, squeeze: null };
const co = { id: 'g8', type: 'callout', start: 5, end: 7, estimate: true, data: { at: 5, label: 'The key is patience', nf: 'en' }, box: { x: 200, y: 400, w: 700, h: 132, scale: 1 }, face: null, squeeze: null };
const num = { id: 'g7', type: 'counter', start: 8, end: 10, estimate: false, data: { at: 8, value: 5000, prefix: '$', suffix: '', label: '', nf: 'en' }, box: { x: 200, y: 400, w: 620, h: 190, scale: 1 }, face: null, squeeze: null };
const sc = graphicsScene({ keep: [{ start: 0, end: 12 }], hook: null, graphics: [evil, co, num] }, { accent: '#FCE802' });
ok(!sc.html.includes('<img') && !sc.html.includes('<script') && sc.html.includes('&lt;img'), 'HTML thanh tên escape chữ (không chèn được thẻ)');
ok(sc.html.includes('class="lt-name"') && sc.html.includes('class="co-t"'), 'HTML có thanh tên + callout');
ok(sc.html.includes('>5,000<') && sc.html.includes('>estimate<'), 'clip tiếng Anh: "5,000" và nhãn "estimate"');
ok(fmtNum(1234.5, true) === '1,234.5' && fmtNum(1234.5, false) === '1.234,5', 'fmtNum: Anh 1,234.5 · Việt 1.234,5');
ok(sc.data[2].en === true && GFX_RUNTIME.includes('fmtEN') && GFX_RUNTIME.includes("g.type === 'lower_third'") && GFX_RUNTIME.includes('co-u'), 'runtime: số chạy kiểu Anh, chuyển động thanh tên + gạch chân callout');
ok(sc.css.includes('.lower_third .lt-bar') && sc.css.includes('.co .co-u'), 'CSS cho 2 loại mới');

// ---- 6. LLM cũng dùng được 2 loại mới (kiểm như mọi loại) ---------------------------------------------------------------
const cw = speak('Hôm nay mình gặp anh Minh Tuấn bàn chuyện tiết kiệm.');
const chk = checkGraphics({ graphics: [{ type: 'lower_third', at: 3, until: 5, title: 'Minh Tuấn' }, { type: 'callout', at: 7, until: 8, label: 'x'.repeat(27) }] }, cw, () => true, [], GRAPHIC_TYPES);
ok(chk.clean.length === 1 && chk.clean[0].type === 'lower_third' && chk.errors.some((e) => /dài quá 26/.test(e)), 'checkGraphics: nhận lower_third, bắt callout dài quá 26 ký tự');

// ---- 7. tham số lang/motion, lời nhắc LLM tiếng Anh, giao diện ------------------------------------------------------------
ok(parseMotion(undefined) === 'auto' && parseMotion('off') === 'off' && parseMotion('ON') === 'on', 'parseMotion: mặc định auto, on bật hẳn, off tắt');
{ // auto = theo kiểu: kiểu không có đồ hoạ (sach-gon) thì tắt; kiểu cấm loại nào thì motion không chèn loại đó
  const pl = fs.readFileSync(new URL('../../edit/pipeline.mjs', import.meta.url), 'utf8');
  ok(/motionMode === 'on' \|\| !!style\.graphics/.test(pl) && pl.includes('types: allowedTypes(style)'), 'pipeline: auto chỉ bật khi kiểu có đồ hoạ, truyền loại được phép');
  const { loadStyle } = await import('../../edit/planner.mjs'); const { allowedTypes } = await import('../../edit/graphics.mjs');
  ok(!loadStyle('sach-gon').graphics, 'sach-gon không có khối graphics → motion auto tắt');
  for (const id of ['quan-diem-gat', 'meo-15s', 'podcast-trich-doan', 'huong-dan-buoc']) {
    const ty = allowedTypes(loadStyle(id));
    const its = [...pickMotion({ words: enW, lang: 'en', types: ty }).items, ...pickMotion({ words: viW, lang: 'vi', types: ty }).items];
    ok(its.every((g) => ty.includes(g.type)), `${id}: motion chỉ chèn loại kiểu cho phép (${ty.join('/')}) → ${its.map((g) => g.type).join(', ') || 'không có'}`);
  }
  ok(pickMotion({ words: enW, lang: 'en', types: ['counter'] }).items.every((g) => g.type === 'counter'), 'types=[counter] → không ra checklist/thanh tên');
}
let bad = null; try { parseMotion('maybe'); } catch (e) { bad = e.code; }
ok(bad === 400, 'parseMotion: giá trị lạ → 400');
ok(langNote({ lang: 'en' }).includes('TIẾNG ANH') && langNote({ lang: 'vi' }) === '', 'lời nhắc LLM: clip tiếng Anh có mục NGÔN NGỮ, tiếng Việt như cũ');
const i18n = fs.readFileSync(path.join(ROOT, 'server/public/i18n.js'), 'utf8');
for (const k of ['cr.lang', 'cr.motion', 'cr.mo.auto', 'cr.mo.on', 'cr.moHint.auto', 'cr.moHint.on', 'cr.moHint.off', 'gfx.lower_third', 'gfx.callout', 'st.gfxShow', 'st.gfxAuto']) ok((i18n.match(new RegExp(`'${k.replace(/\./g, '\\.')}':`, 'g')) || []).length === 2, `i18n: "${k}" có đủ VI + EN`);
ok(!/'ed\.dropSmall': '[^']*in Vietnamese'/.test(i18n) && !/'cr\.sub1': 'Video nói trước máy, tiếng Việt\. /.test(i18n), 'giao diện không còn ghi "chỉ tiếng Việt"');
const html = fs.readFileSync(path.join(ROOT, 'server/public/index.html'), 'utf8');
ok(html.includes('id="crLang"') && html.includes('id="crMotion"') && html.includes('aria-describedby="crMotionHint"'), 'form Edit có chọn ngôn ngữ + motion graphics');

// Studio: tắt 1 đồ hoạ = bỏ khi lưu (bản vá graphics.remove), bật lại thì không bỏ
try {
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const { Store } = await import('../../server/public/studio/store.js');
  const st = new Store();
  const src = fs.readFileSync(path.join(ROOT, 'server/public/studio/store.js'), 'utf8');
  ok(src.includes('!x.off') && src.includes('if (g.off) continue;'), 'Studio store: đồ hoạ tắt → remove khi lưu');
  void st;
} catch (e) {
  const src = fs.readFileSync(path.join(ROOT, 'server/public/studio/store.js'), 'utf8');
  ok(src.includes('!x.off') && src.includes('if (g.off) continue;'), 'Studio store: đồ hoạ tắt → remove khi lưu (đọc mã)', e.message);
}
const insp = fs.readFileSync(path.join(ROOT, 'server/public/studio/inspector.js'), 'utf8');
ok(insp.includes("type: 'checkbox', 'aria-label': t('st.gfxShow'") && insp.includes('y.off = !sw.checked'), 'Studio: mỗi đồ hoạ có công tắc hiện/ẩn có nhãn');
const man = fs.readFileSync(path.join(ROOT, 'edit/manual.mjs'), 'utf8');
ok(man.includes("g.data?.src === 'motion' ? { auto: true }") && insp.includes('if (x.auto)'), 'Studio: đồ hoạ tự chèn có nhãn "tự chèn"');

// ---- 7b. MCP edit_video nhận đủ 3 chế độ như CLI/REST (auto | on | off) ----
{
  const mcpSrc = fs.readFileSync(path.join(ROOT, 'mcp/server.mjs'), 'utf8');
  ok(/motion: z\.enum\(\['auto', 'on', 'off'\]\)/.test(mcpSrc), 'MCP edit_video: motion nhận auto | on | off (khớp CLI --motion và REST)');
}

// ---- 8. bản đã dựng thật (tuỳ chọn) ---------------------------------------------------------------------------------------
const editId = process.argv[2];
if (editId) {
  const dir = path.join(ROOT, 'edits', editId);
  const edl = JSON.parse(fs.readFileSync(path.join(dir, 'edl.json'), 'utf8'));
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  const mo = (edl.graphics || []).filter((g) => g.data?.src === 'motion');
  ok(mo.length >= 1, `${editId}: EDL có ${mo.length} đồ hoạ motion (${mo.map((g) => g.type).join(', ')})`);
  ok(mo.every((g) => g.box), `${editId}: mọi đồ hoạ đã có vị trí né mặt`);
  const { SFX_NAMES } = await import('../../engine/audio/sfx.mjs');
  const v = withFrame(edl, () => validateEdl(edl, { sfxNames: SFX_NAMES }));
  const errs = (v.errors || []).filter((e) => e.code !== 'file'); // proxy.mov đã được dọn sau khi dựng xong
  ok(errs.length === 0, `${editId}: EDL hợp lệ (bỏ qua proxy đã dọn)`, JSON.stringify(errs).slice(0, 300));
  ok(Array.isArray(state.motion) && state.motion.length === mo.length, `${editId}: state.motion ghi ${state.motion?.length} điểm chèn`);
  const out = path.join(dir, state.out || 'out.mp4');
  ok(fs.existsSync(out) && fs.statSync(out).size > 100000, `${editId}: có ${path.basename(out)} (${fs.existsSync(out) ? Math.round(fs.statSync(out).size / 1024) : 0} KB)`);
}

console.log(`\n${pass} PASS · ${fail} FAIL`);
process.exit(fail ? 1 : 0);
