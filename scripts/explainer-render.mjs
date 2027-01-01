#!/usr/bin/env node
// Render clip đầy đủ cho cảnh demo mẫu giải thích (scripts/explainer-demo/<id>/index.html), biến thể a mặc định:
//   node scripts/explainer-render.mjs [201 202 …] [--variant a] [-o thư-mục-ra]
// Ra <thư mục>/<id>.mp4, 1080×1920, 30fps, dài đúng data-duration của cảnh. Không lồng tiếng.
// Nhạc nền: nhạc tự tổng hợp của engine (engine/audio/music.mjs, không dùng file ngoài), trộn chuẩn −14 LUFS qua audio.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, probe } from '../engine/lib.mjs';
import { render } from '../engine/render.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEMO = path.join(ROOT, 'scripts', 'explainer-demo');
// kiểu nhạc theo tinh thần từng mẫu (§9 Âm thanh trong guidance)
export const MUSIC = { 201: 'news', 202: 'epic', 203: 'piano', 204: 'playful', 205: 'tense', 206: 'chill', 207: 'epic', 208: 'chill' };

const { pos, opt } = parseArgs(process.argv.slice(2));
const ids = pos.length ? pos.map(String) : Object.keys(MUSIC);
const variant = typeof opt.variant === 'string' ? opt.variant : 'a';
const outDir = path.resolve(typeof opt.o === 'string' ? opt.o : path.join(ROOT, '_out_test', 'explainer-clips'));
fs.mkdirSync(outDir, { recursive: true });
for (const id of ids) {
  const src = path.join(DEMO, id, 'index.html');
  if (!fs.existsSync(src)) { console.error(`Không có cảnh demo ${id}`); process.exitCode = 1; continue; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `explainer-clip-${id}-`));
  fs.writeFileSync(path.join(dir, 'index.html'), fs.readFileSync(src, 'utf8').replace(/const VARIANT = '[abc]';/, `const VARIANT = '${variant}';`));
  if (MUSIC[id]) fs.writeFileSync(path.join(dir, 'audio.json'), JSON.stringify({ music: { style: MUSIC[id], seed: Number(id) } }));
  const out = path.join(outDir, `${id}.mp4`);
  const t0 = Date.now();
  const r = await render(dir, out, { quality: 'looks', log: (l) => { if (!/^render \d/.test(l)) console.log(`  ${id}: ${l}`); } });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (!r.ok) { console.error(`${id}: LỖI ${(r.errors || []).join('; ')}`); process.exitCode = 1; continue; }
  const p = await probe(out);
  const v = p?.streams?.find((s) => s.width), a = p?.streams?.find((s) => !s.width && s.codec_name);
  console.log(`${id}: ${out} · ${v?.width}x${v?.height} ${v?.r_frame_rate} · ${Number(p?.format?.duration).toFixed(2)}s · tiếng ${a ? a.codec_name : "không"} · render ${secs}s`);
  fs.rmSync(dir, { recursive: true, force: true });
}
