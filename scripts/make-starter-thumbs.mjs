#!/usr/bin/env node
// Ảnh thẻ cho cảnh dựng sẵn: starters/<id>/thumb.webp (chữ mẫu tiếng Việt) + thumb-en.webp (chữ mẫu tiếng Anh),
// 360×640, khung lúc mọi dòng đã hiện.
//   node scripts/make-starter-thumbs.mjs [id,id…]
// Chạy lại sau khi sửa starters/<id>/index.html.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadStarters, buildStarterScene, starterThumb } from '../generator/starters.mjs';
import { preview } from '../engine/preview.mjs';
import { run } from '../engine/lib.mjs';

const only = process.argv[2] ? process.argv[2].split(',') : null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-starter-thumbs-'));
let bad = 0;
for (const s of loadStarters()) for (const lang of ['vi', 'en']) {
  if (only && !only.includes(s.id)) continue;
  const b = buildStarterScene(s.id, {}, lang);
  const dir = path.join(tmp, s.id, lang, 'scene');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), b.html);
  const at = Math.min(s.durationS - 0.5, (b.times.lines.at(-1) ?? b.times.title) + 1.2);
  const jpg = path.join(tmp, `${s.id}-${lang}.jpg`);
  const r = await preview(dir, jpg, () => {}, { frame: at });
  if (!r.ok) { console.error(`${s.id}: ${r.errors.join('; ')}`); bad++; continue; }
  const f = await run('ffmpeg', ['-y', '-v', 'error', '-i', jpg, '-vf', 'scale=360:640', '-quality', '82', starterThumb(s.id, lang)]);
  if (f.code !== 0) { console.error(`${s.id}: ffmpeg lỗi ${f.out.slice(-300)}`); bad++; continue; }
  console.log(`${s.id} ${lang}: ${starterThumb(s.id, lang)} (khung ${at.toFixed(2)}s)`);
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
