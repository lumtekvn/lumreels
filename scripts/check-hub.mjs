#!/usr/bin/env node
// Kiểm tĩnh Style Hub (packs/community/) trước khi merge PR. Chạy trên máy người nộp và trong CI.
//   node scripts/check-hub.mjs                 kiểm packs/community/ (index.json + mọi .lumpack)
//   node scripts/check-hub.mjs <thư mục>       kiểm thư mục khác cùng cấu trúc
//   node scripts/check-hub.mjs --entry <file>  kiểm 1 gói và in dòng index.json cho nó (sha256 tự tính)
// Thoát mã 1 nếu có lỗi. Không gọi mạng, không chạy gì trong gói: chỉ đọc chữ.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkHubDir, indexEntryFor } from '../packs/hub.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);

if (args[0] === '--entry') {
  const f = args[1];
  if (!f) { console.error('cần đường dẫn file .lumpack'); process.exit(2); }
  const r = indexEntryFor(fs.readFileSync(f));
  for (const w of r.warnings || []) console.log('WARN  ' + w);
  for (const e of r.errors) console.log('FAIL  ' + e);
  if (r.entry) console.log((r.errors.length ? '\n(chưa nộp được, sửa lỗi trên trước)\n' : '\nDòng thêm vào packs/community/index.json:\n') + JSON.stringify(r.entry, null, 2));
  process.exit(r.errors.length ? 1 : 0);
}

const dir = path.resolve(args[0] || path.join(ROOT, 'packs', 'community'));
const r = checkHubDir(dir);
for (const p of r.packs) console.log(`${p.ok ? 'PASS' : 'FAIL'}  ${p.id}${p.ok ? '' : '  — ' + p.errors[0]}`);
for (const w of r.warnings) console.log('WARN  ' + w);
const packErr = new Set(r.packs.flatMap((p) => p.errors.map((e) => `${p.id}: ${e}`)));
for (const e of r.errors) if (!packErr.has(e)) console.log('FAIL  ' + e);
console.log(r.errors.length ? `\nStyle Hub: ${r.errors.length} lỗi` : `\nStyle Hub: ${r.packs.length} gói, tất cả PASS`);
process.exit(r.errors.length ? 1 : 0);
