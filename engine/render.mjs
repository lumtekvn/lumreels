#!/usr/bin/env node
// node engine/render.mjs <sceneDir> -o out.mp4 [--audio nhac.mp3] [--quality draft|looks|delivery]
// MP4 H.264 30fps qua HyperFrames, cỡ theo #root của cảnh (1080x1920 hoặc khung khác: engine/ratio.mjs). --audio: ghép 1 file âm thanh (giọng đọc/nhạc) sau khi render hình.
// Có <sceneDir>/audio.json thì tự trộn nhạc + sfx + lời (engine/audio/) và ghép; bản không tiếng giữ ở out.silent.mp4.
// Khoá như preview.mjs: LUMREELS_JAIL (thoát mã 2 nếu cảnh / file ra / --audio ngoài jail), CSP, Chromium không mạng.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncLib, lintScene, runHF, run, parseArgs, probe } from './lib.mjs';
import { fontCheck } from './fontcheck.mjs';
import { loadAudioSpec, addAudio } from './audio/mix.mjs';
import { applyAudioPrefs } from './audio/prefs.mjs';
import { assertJail, withCsp, offlineEnv, lockEngine, JailError } from './sandbox.mjs';
import { segFile, segLabel } from './segments.mjs';

/** Số luồng âm thanh của 1 file (ffprobe). */
async function audioStreams(file) {
  const r = await run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]);
  return r.code === 0 ? r.out.split(/\r?\n/).filter((l) => l.trim()).length : 0;
}

/**
 * Nối các đoạn thành 1 file. Hình: concat demuxer, chép thẳng (không mã hoá lại).
 * Tiếng: không đoạn nào có tiếng → file ra không có track tiếng (giống render 1 lượt). Có ít nhất 1 đoạn có tiếng →
 * đúng 1 track AAC: đoạn có tiếng lấy track đầu của nó, đoạn không tiếng chèn im lặng đúng độ dài đoạn (durations, giây).
 */
export async function concatSegments(files, out, { durations } = {}) {
  out = path.resolve(out);
  const listFile = path.join(path.dirname(path.resolve(files[0])), 'concat.txt');
  const q = (f) => `file '${path.resolve(f).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`;
  fs.writeFileSync(listFile, files.map(q).join('\n') + '\n');
  const has = await Promise.all(files.map(audioStreams));
  const video = has.some(Boolean) ? out.replace(/\.mp4$/i, '.v.mp4') : out;
  const c = await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-map', '0:v:0', '-c', 'copy', '-movflags', '+faststart', video]);
  if (c.code !== 0 || !fs.existsSync(video)) return { ok: false, error: c.out.slice(-500) };
  if (video === out) return { ok: true, audio: 0 };
  // tiếng: mỗi đoạn 1 nhánh [a<k>] dài đúng độ dài đoạn, rồi concat=a:1
  const inputs = [], graph = [];
  files.forEach((f, k) => {
    const d = (Number(durations?.[k]) || 0).toFixed(4);
    if (has[k]) { graph.push(`[${inputs.length / 2}:a:0]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${d}[a${k}]`); inputs.push('-i', f); }
    else graph.push(`anullsrc=r=48000:cl=stereo,atrim=0:${d}[a${k}]`);
  });
  graph.push(`${files.map((_, k) => `[a${k}]`).join('')}concat=n=${files.length}:v=0:a=1[aout]`);
  const vIdx = inputs.length / 2;
  const m = await run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-i', video, '-filter_complex', graph.join(';'), '-map', `${vIdx}:v:0`, '-map', '[aout]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(video, { force: true });
  if (m.code !== 0 || !fs.existsSync(out)) return { ok: false, error: m.out.slice(-500) };
  return { ok: true, audio: 1 };
}

/**
 * segments = { list: [{i, from, to, scenes}], dir, reuse(i) → bool (đoạn i đã xong lần trước, cùng khoá), onSegment(i, patch) }.
 * Đoạn đã xong thì bỏ qua; đoạn hỏng → dừng, trả { ok:false, failedSegment }. Đủ đoạn → nối (concat, không mã hoá lại) ra silent.
 * LUMREELS_TEST_FAIL_SEGMENT=<i>: giả lập đoạn i hỏng MỘT lần (đánh dấu .fault-<i> trong thư mục đoạn) — chỉ để test.
 */
async function renderSegments(seg, silent, hf, log) {
  const { list, dir } = seg;
  fs.mkdirSync(dir, { recursive: true });
  const n = list.length;
  for (const s of list) {
    const file = segFile(dir, s.i);
    const what = `${segLabel(s)} (${s.from.toFixed(1)}–${s.to.toFixed(1)}s, đoạn ${s.i + 1}/${n})`;
    if (seg.reuse?.(s.i) && fs.existsSync(file)) { log(`giữ ${what}: đã render xong lần trước`); continue; }
    log(`render ${what}`);
    seg.onSegment?.(s.i, { status: 'rendering' });
    const t0 = Date.now();
    let r;
    const fault = path.join(dir, `.fault-${s.i}`);
    if (process.env.LUMREELS_TEST_FAIL_SEGMENT === String(s.i) && !fs.existsSync(fault)) {
      fs.writeFileSync(fault, 'test');
      r = { code: 1, out: '[test] LUMREELS_TEST_FAIL_SEGMENT: giả lập HyperFrames hỏng ở đoạn này' };
    } else {
      fs.rmSync(file, { force: true });
      r = await hf(file, ['--start', String(s.from), '--end', String(s.to)]);
    }
    if (r.code !== 0 || !fs.existsSync(file)) {
      fs.rmSync(file, { force: true });
      log(r.out.slice(-3000));
      const error = `HyperFrames render lỗi ở ${what} (mã ${r.code})`;
      seg.onSegment?.(s.i, { status: 'error', error, ms: Date.now() - t0 });
      return { ok: false, errors: [error], failedSegment: s.i, detail: r.out.slice(-1500) };
    }
    seg.onSegment?.(s.i, { status: 'done', ms: Date.now() - t0 });
  }
  const c = await concatSegments(list.map((s) => segFile(dir, s.i)), silent, { durations: list.map((s) => s.to - s.from) });
  if (!c.ok) return { ok: false, errors: ['nối các đoạn lỗi: ' + c.error] };
  log(`đã nối ${n} đoạn`);
  return { ok: true };
}

export async function render(sceneDir, outFile, { audio, audioPrefs, quality = 'looks', log = console.log, restricted = !!process.env.LUMREELS_JAIL, expect = null, segments = null } = {}) {
  sceneDir = path.resolve(sceneDir);
  outFile = path.resolve(outFile || path.join(sceneDir, 'out.mp4'));
  assertJail([sceneDir, outFile, audio && path.resolve(audio)]);
  if (!fs.existsSync(path.join(sceneDir, 'index.html'))) return { ok: false, errors: [`Không thấy ${path.join(sceneDir, 'index.html')}`] };
  syncLib(sceneDir);
  const lint = lintScene(sceneDir, { restricted, expect });
  const lock = lockEngine(restricted);
  for (const w of lint.warnings) log('CẢNH BÁO: ' + w);
  if (lint.errors.length) {
    for (const e of lint.errors) log('LỖI: ' + e);
    return { ok: false, errors: lint.errors };
  }
  const { width, height } = lint.meta;
  if (!expect && (width !== 1080 || height !== 1920)) log(`kích thước ${width}x${height} (không phải 9:16 mặc định)`);
  // scene/audio.json (nhạc + sfx + lời tự tổng hợp) → render hình ra out.silent.mp4 rồi trộn + ghép vào out.mp4.
  // --audio file (ghép thẳng 1 file) được ưu tiên hơn audio.json.
  let audioSpec = null;
  if (!audio) {
    // audioPrefs (tuỳ chọn của job: {music, voice, sfx, fallbackStyle}) ghi đè audio.json; không có audio.json mà có nhạc fallback thì vẫn có tiếng
    try { audioSpec = applyAudioPrefs(loadAudioSpec(sceneDir), audioPrefs); } catch (e) { log('LỖI: ' + e.message); return { ok: false, errors: [e.message] }; }
  }
  const silent = audio ? outFile.replace(/\.mp4$/i, '.video.mp4') : audioSpec ? outFile.replace(/\.mp4$/i, '.silent.mp4') : outFile;
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const fcP = process.env.VIDEOAI_FONTCHECK !== '0' ? fontCheck(sceneDir, { log }) : Promise.resolve(null);
  const hf = (out, extra = []) => {
    let lastPct = -1;
    return withCsp(sceneDir, () => runHF(['render', sceneDir, '-o', out, '-f', '30', '-q', quality, ...extra], {
      cwd: sceneDir,
      env: offlineEnv(lock),
      onLine: (l) => {
        const m = l.match(/^@hf-progress (.*)$/);
        if (m) {
          try {
            const p = JSON.parse(m[1]);
            const bucket = Math.floor(p.pct / 10);
            if (bucket !== lastPct) { lastPct = bucket; log(`render ${p.pct}% ${p.code}${p.total ? ` ${p.done}/${p.total}` : ''}`); }
          } catch {}
        } else if (/error|lỗi|fail/i.test(l) && !l.includes('[INFO]')) log(l);
      },
    }), lock);
  };
  // segments (engine/segments.mjs): nhiều đoạn → render từng đoạn, giữ đoạn đã xong, hỏng thì dừng ở đoạn đó
  if (segments?.list?.length > 1) {
    const sr = await renderSegments(segments, silent, hf, log);
    if (!sr.ok) { await fcP; return sr; }
  } else {
    const r = await hf(silent);
    if (r.code !== 0 || !fs.existsSync(silent)) {
      await fcP;
      log(r.out.slice(-3000));
      return { ok: false, errors: ['HyperFrames render lỗi (mã ' + r.code + ')'], detail: r.out.slice(-1500) };
    }
  }
  const fc = await fcP;
  if (audio) {
    // Chỗ gắn audio: giữ nguyên hình, AAC 192k, cắt theo độ dài hình.
    const a = await run('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', path.resolve(audio), '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outFile]);
    if (a.code !== 0) return { ok: false, errors: ['ghép audio lỗi: ' + a.out.slice(-500)] };
    fs.rmSync(silent, { force: true });
  }
  let audioRes = null;
  if (audioSpec) {
    try { audioRes = await addAudio(sceneDir, silent, outFile, { log, spec: audioSpec }); }
    catch (e) { log('CẢNH BÁO: trộn âm thanh lỗi, giữ video không tiếng: ' + e.message); fs.copyFileSync(silent, outFile); audioRes = { ok: false, error: e.message }; }
  }
  const info = await probe(outFile);
  const v = info?.streams?.find((s) => s.codec_name === 'h264') || info?.streams?.[0];
  log(`out: ${outFile}  ${v?.codec_name} ${v?.width}x${v?.height} ${v?.r_frame_rate} ${(+info?.format?.duration).toFixed(2)}s`);
  return { ok: true, file: outFile, probe: info, fonts: fc ? fc.issues : null, audio: audioRes };
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const { pos, opt } = parseArgs(process.argv.slice(2));
  if (!pos[0]) { console.error('Dùng: node engine/render.mjs <sceneDir> -o out.mp4 [--audio file] [--quality draft|looks|delivery]'); process.exit(2); }
  const t0 = Date.now();
  let res;
  try { res = await render(pos[0], opt.o || opt.out, { audio: opt.audio, quality: opt.quality || 'looks' }); } catch (e) {
    if (e instanceof JailError) { console.error('LỖI: ' + e.message); process.exit(2); }
    throw e;
  }
  console.log(`${res.ok ? 'OK' : 'FAIL'} sau ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  process.exit(res.ok ? 0 : 1);
}
