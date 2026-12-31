#!/usr/bin/env node
// Render keyframe cho các mẫu giải thích (nhóm `explainer`) từ cảnh demo scripts/explainer-demo/<id>/index.html:
//   node scripts/explainer-keyframes.mjs [201 202 …] [-o thư-mục-ra] [--thumbs]
// Mỗi mẫu: biến thể a → 4 khung 1080×1920 (hook, giữa, cao trào, kết); biến thể b, c → khung hook + cao trào.
// Ghép thành 1 ảnh <id>-keyframes.jpg (2 hàng × 4 ô, mỗi ô 540×960): hàng 1 = biến thể a, hàng 2 = b hook, b cao trào, c hook, c cao trào.
// --thumbs: ghi luôn templates/thumbs/<id>.webp (360×640) từ khung cao trào của biến thể a.
// Cảnh demo chọn biến thể bằng dòng `const VARIANT = 'a';` → script chép cảnh ra thư mục tạm và thay dòng đó.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncLib, lintScene, runHF, run, parseArgs } from '../engine/lib.mjs';
import { withCsp, offlineEnv, lockEngine } from '../engine/sandbox.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEMO = path.join(ROOT, 'scripts', 'explainer-demo');
// mốc giây của 4 nhịp, theo §6 Dòng thời gian trong guidance từng mẫu
export const BEATS = {
  201: { hook: 0.6, mid: 3.3, peak: 6.1, end: 7.6 },
  202: { hook: 0.6, mid: 3.4, peak: 6.35, end: 7.8 },
  203: { hook: 0.6, mid: 3.4, peak: 6.0, end: 7.7 },
  204: { hook: 0.85, mid: 3.3, peak: 5.6, end: 7.7 },
  205: { hook: 0.6, mid: 3.3, peak: 6.0, end: 7.7 },
  206: { hook: 0.75, mid: 3.4, peak: 5.9, end: 7.7 },
  207: { hook: 0.6, mid: 3.45, peak: 6.3, end: 7.7 },
  208: { hook: 0.6, mid: 3.3, peak: 6.0, end: 7.7 },
};

async function snap(sceneDir, times) {
  syncLib(sceneDir);
  const lint = lintScene(sceneDir);
  for (const w of lint.warnings) console.log('  cảnh báo: ' + w);
  if (lint.errors.length) throw new Error(lint.errors.join('; '));
  const shotDir = path.join(sceneDir, '.hyperframes', 'kf');
  fs.rmSync(shotDir, { recursive: true, force: true });
  const lock = lockEngine(false);
  const r = await withCsp(sceneDir, () => runHF(['snapshot', sceneDir, '--at', times.join(','), '--no-end', '-o', shotDir, '--json'], { cwd: sceneDir, env: offlineEnv(lock) }), lock);
  const pngs = fs.existsSync(shotDir) ? fs.readdirSync(shotDir).filter((f) => /^frame-\d+.*\.png$/.test(f)).sort() : [];
  if (pngs.length < times.length) { console.log(r.out.slice(-2000)); throw new Error(`snapshot ra ${pngs.length}/${times.length} khung`); }
  return pngs.map((p) => path.join(shotDir, p));
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2));
  const ids = pos.length ? pos.map(String) : Object.keys(BEATS);
  const outDir = path.resolve(typeof opt.o === 'string' ? opt.o : path.join(ROOT, '_out_test', 'explainer-keyframes'));
  fs.mkdirSync(outDir, { recursive: true });
  for (const id of ids) {
    const src = path.join(DEMO, id, 'index.html');
    if (!fs.existsSync(src) || !BEATS[id]) { console.error(`Không có cảnh demo cho mẫu ${id}`); process.exitCode = 1; continue; }
    const b = BEATS[id];
    const html = fs.readFileSync(src, 'utf8');
    if (!/const VARIANT = '[abc]';/.test(html)) throw new Error(`${src}: thiếu dòng const VARIANT = 'a';`);
    const cells = [];
    for (const [v, times] of [['a', [b.hook, b.mid, b.peak, b.end]], ['b', [b.hook, b.peak]], ['c', [b.hook, b.peak]]]) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `explainer-${id}-${v}-`));
      fs.writeFileSync(path.join(dir, 'index.html'), html.replace(/const VARIANT = '[abc]';/, `const VARIANT = '${v}';`));
      const t0 = Date.now();
      const frames = await snap(dir, times);
      console.log(`${id}${v}: ${times.join(', ')}s → ${frames.length} khung (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      frames.forEach((f, i) => {
        const full = path.join(outDir, `${id}-${v}-${String(times[i]).replace('.', '_')}s.png`);
        fs.copyFileSync(f, full);
        cells.push(full);
      });
      fs.rmSync(dir, { recursive: true, force: true });
    }
    const inputs = cells.flatMap((f) => ['-i', f]);
    let fc = '';
    cells.forEach((_, i) => { fc += `[${i}:v]scale=540:960:flags=lanczos[s${i}];`; });
    fc += '[s0][s1][s2][s3]hstack=inputs=4[r0];[s4][s5][s6][s7]hstack=inputs=4[r1];[r0][r1]vstack=inputs=2[out]';
    const sheet = path.join(outDir, `${id}-keyframes.jpg`);
    const r = await run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', fc, '-map', '[out]', '-frames:v', '1', '-q:v', '3', sheet]);
    if (r.code !== 0) throw new Error('ffmpeg ghép lỗi: ' + r.out.slice(-400));
    console.log(`  → ${sheet}`);
    if (opt.thumbs) {
      const thumb = path.join(ROOT, 'templates', 'thumbs', `${id}.webp`);
      const t = await run('ffmpeg', ['-y', '-v', 'error', '-i', cells[2], '-frames:v', '1', '-vf', 'scale=360:640:flags=lanczos', '-c:v', 'libwebp', '-quality', '80', thumb]);
      if (t.code !== 0) throw new Error('ffmpeg thumb lỗi: ' + t.out.slice(-400));
      console.log(`  → ${thumb}`);
    }
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('LỖI: ' + e.message); process.exit(1); });
}
