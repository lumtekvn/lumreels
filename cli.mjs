#!/usr/bin/env node
// CLI cho người và AI agent.
//   node cli.mjs make --template 009[,045,062] --content <file|chuỗi> [--duration 8] [--ratio 9:16|16:9|4:3|3:4] [--mode manual|agent|claude|api|auto] [--at 2026-11-28T07:00] [--json]
//   node cli.mjs make --starter chat|terminal|poster --title "…" --lines "dòng 1|dòng 2" --cta "…" [--lang vi|en] [--json]   (cảnh dựng sẵn: không AI, 0 đồng)
//   node cli.mjs starters [--json]
//   node cli.mjs rewrite --template 009 --content <file|chuỗi> [--duration 30] [--engine auto|api|claude] [--json]
//   node cli.mjs run-due            (chạy các job hẹn giờ đã tới giờ — cho Windows Task Scheduler)
//   node cli.mjs render <jobId> [--quality draft|looks|delivery] [--audio file]
//   node cli.mjs audio <jobId> [--export]   (trộn + ghép tiếng theo scene/audio.json, không render lại hình)
//   node cli.mjs list [--json]
//   node cli.mjs show <jobId>
//   node cli.mjs templates [--json]
//   node cli.mjs edit <video> --style <id> [--music file] [--content "dặn thêm"] [--names "Lumfin, …"] [--target 45] [--draft] [--llm off] [--json]
//   node cli.mjs edit-revise <editId> "<lời sửa>" [--file f]   ·   edit-show <editId>   ·   edit-run <editId>   ·   edit-rm <editId>
//   node cli.mjs long <video|link YouTube> [--lang auto|vi|en] [--count 12] [--min 20] [--max 60] [--style <id>] [--ratio 9:16] [--has-captions] [--auto N]
//   node cli.mjs long-show <id> [--json]  ·  long-build <id> [--top 8 | --pick c07,c02] [--style <id>]  ·  long-find <id> [--instruction "…"]  ·  long-resume <id>  ·  long-rm <id>  ·  longs
//   node cli.mjs pack inspect|install|list|rm|export …   (gói mẫu .lumpack, xem: node cli.mjs pack)
//   node cli.mjs learn <video> --kind template --consent [--name "…"] [--from 0] [--note "…"] [--no-test] [--json]
//   node cli.mjs drafts [--json]  ·  draft-show <id>  ·  draft-save <id> --slug <slug> --name "…"  ·  draft-rm <id>
//   node cli.mjs launch-video <link GitHub|owner/repo|URL|README.md|thư mục> [--release [tag]] [--notes <file|chữ>] [--template 056] [--duration 20] [--ratio 16:9] [--brief-only] [--out file.mp4] [--json]
//   node cli.mjs wrapped [--year 2026] [--lang vi|en] [--hide projects,tokens] [--show-projects] [--duration 30] [--music upbeat|epic|retro-8bit|chill|none] [--stats] [--no-render] [--json]
//   node cli.mjs voices [--json]   ·   voice-add <file> --name "Tên" --consent [--text "lời đoạn mẫu"]   ·   voice-rename <id> "Tên"   ·   voice-rm <id>
//   node cli.mjs publish <jobId|edit/<id>|file/<id>> | --file <video.mp4|.mov> --platforms tiktok,youtube | --accounts <id,…> [--caption …] [--hashtags …] [--at <giờ>] [--consent --privacy <mức>] [--wait] [--json]
//   node cli.mjs publish-accounts [--json]  ·  publish-status <postId> [--json]  ·  publish-retry <postId>   (đăng qua Zernio, publish/)
import fs from 'node:fs';
import path from 'node:path';
import { createJob, createJobs, parseTemplateIds, MAX_BATCH, runJob, renderJob, runDue, listJobs, readJob, readLog, jobPaths, loadCatalog, hasGuidance, exportOutput } from './generator/jobs.mjs';
import { parseArgs, probe } from './engine/lib.mjs';
import { rewriteScript } from './generator/rewrite.mjs';
import { publicStarters } from './generator/starters.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opt } = parseArgs(rest);
const out = (o) => console.log(opt.json ? JSON.stringify(o, null, 2) : o);
/** --music <style|auto|none> --voice <tên|auto|none> --no-sfx → {music, voice, sfx}; trường không truyền = undefined (giữ như cũ). */
const audioOpts = () => ({ music: opt.music === true ? undefined : opt.music, voice: opt.voice === true ? undefined : opt.voice, sfx: opt['no-sfx'] ? false : opt.sfx ? true : undefined });

function usage() {
  console.log(`LumReels CLI
  make --template <id>[,<id>…] --content <file|chuỗi> [--duration 8] [--ratio 9:16] [--mode manual|claude|api|auto] [--model auto|opus|sonnet|haiku] [--guidance-lang auto|vi|en] [--at <giờ>] [--json]
       --template 009,045,062 : nhiều mẫu (tối đa ${MAX_BATCH}) → 1 job mỗi mẫu, cùng nội dung + tuỳ chọn, chạy lần lượt.
                                Kiểm hết trước: 1 id sai / chưa có guidance thì không tạo job nào.
       --music <style|auto|none> --voice <tên giọng|vc-…|auto|none> --no-sfx : âm thanh (mặc định auto, auto, có sfx)
                                vc-xxxxxxxx = giọng nhân bản của bạn (xem: node cli.mjs voices), chỉ đọc tiếng Việt
       --duration: 3 giây → 10 phút, số giây (90) hoặc phút:giây (1:30, 10:00). Mặc định 8.
       --ratio: tỉ lệ khung 9:16 (1080×1920, mặc định) · 16:9 (1920×1080) · 4:3 (1440×1080) · 3:4 (1080×1440)
       --guidance-lang: bản hướng dẫn mẫu AI đọc. auto (mặc định) = theo ngôn ngữ nội dung; en mà mẫu chưa dịch → bản Việt.
                        Chữ trên video luôn theo ngôn ngữ nội dung.
       manual (mặc định): ghi jobs/<id>/PROMPT.md, job ở trạng thái waiting_agent. Agent viết
                          jobs/<id>/brief.json + scene/index.html rồi gọi: node cli.mjs render <id>
       claude: chạy Claude Code headless sinh cảnh, rồi tự render.
       api: gọi Anthropic API (ANTHROPIC_API_KEY trong .env). auto: api → claude → manual.
       --at 2026-11-28T07:00 : hẹn giờ (giờ máy). Job ở trạng thái scheduled; server đang bật tự chạy,
                              hoặc Task Scheduler gọi: node cli.mjs run-due
  rewrite --template <id> --content <file|chuỗi> [--duration 8] [--engine auto|api|claude] [--guidance-lang auto|vi|en] [--json]
                       viết lại nội dung thành kịch bản hợp mẫu + thời lượng (in ra, không tạo job)
  launch-video <nguồn> [--release [latest|<tag>]] [--notes <file|chữ>] [--template 056[,009]] [--duration 20] [--ratio 16:9]
               [--lang auto|en|vi] [--writer auto|ai|plain] [--mode auto|api|claude|manual] [--no-images] [--brief-only] [--out <file.mp4>] [--json]
                       video ra mắt từ repo GitHub (link hoặc owner/repo), URL trang web, file README*/CHANGELOG* hoặc thư mục dự án có README:
                       lấy tên, mô tả, README, số sao, tính năng, lệnh cài, đoạn code, tối đa 2 ảnh → brief → job như make.
                       --release: video "có gì mới" cho bản phát hành (mặc định bản mới nhất); --notes: release notes (chữ, hoặc file release-notes*/notes*/CHANGELOG*.md).
                       --writer auto: có AI đã cấu hình thì AI viết brief, không thì brief mẫu chữ (0 đồng). --brief-only: chỉ in brief, không tạo job.
                       Mặc định mẫu 056 (ra mắt) / 009 (bản mới), 20 s / 15 s, khung 16:9. GITHUB_TOKEN (nếu có) để khỏi bị giới hạn 60 lượt/giờ.
                       Nội dung lấy về được coi là DỮ LIỆU: đề cho AI bọc riêng, job chạy chế độ khoá.
  run-due              chạy mọi job hẹn giờ đã tới giờ
  run <jobId>          chạy trọn 1 job (sinh cảnh + render), bỏ qua giờ hẹn
  resume <jobId> [--json]  làm tiếp job bị lỗi: đã có cảnh thì chỉ render cảnh hỏng + các cảnh sau (không gọi lại AI);
                       chưa có cảnh thì AI viết lại
  estimate --template <id>[,<id>…] [--content <file|chuỗi>] [--duration 8] [--ratio 9:16] [--mode auto|api|claude|manual] [--model …] [--json]
                       báo trước tiền AI (token, $ theo nhà cung cấp đang chọn) và thời gian (theo lịch sử máy này), không tạo job
  render <jobId> [--quality draft|looks|delivery] [--audio file]   preview.jpg + out.mp4
                       (có scene/audio.json thì tự trộn nhạc + sfx + lời và ghép vào out.mp4)
  audio <jobId> [--music <style|auto|none>] [--voice <tên|auto|none>] [--no-sfx] [--export] [--json]
                       trộn tiếng mới theo scene/audio.json (+ tuỳ chọn) và ghép vào hình đã dựng, KHÔNG render lại hình.
                       out.mp4 = bản mới nhất, bản cũ → versions/out-<n>.mp4, hình không tiếng: out.silent.mp4.
                       Chọn giọng mà chưa có lời đọc → AI viết lời ngắn. --export: chép ra OUTPUT_DIR
  audio-options [--json]   style nhạc + giọng đọc có trên máy
  list [--json]        danh sách job
  show <jobId>         trạng thái + log + đường dẫn
  templates [--json]   mẫu nào đã có guidance (gốc + gói đã cài; cột nguồn)
  make --starter <chat|terminal|poster> [--title "…"] [--lines "dòng 1|dòng 2"] [--cta "…"] [--lang vi|en]
                       cảnh dựng sẵn: chỉ sửa chữ rồi render trên máy, KHÔNG cần AI/khoá, 0 đồng, khoảng 1 phút (10 giây, 9:16)
  starters [--json]    danh sách cảnh dựng sẵn
  pack inspect <file.lumpack> [--json]             kiểm gói, in báo cáo, không cài
  pack install <file.lumpack> [--yes] [--replace]  cài (không --yes thì in báo cáo rồi hỏi)
  pack list [--json]  ·  pack rm <packId>
  pack export --id <tac-gia.ten-goi> --name "…" --author "…" [--license CC-BY-4.0] [--version 1.0.0]
              [--provenance original|own-video|style-study] [--description "…"]
              --items <ref,ref…> | --all-templates | --all-styles | --mine   -o <file.lumpack>
                       ref: 009 · sach-gon · tac-gia.ten-goi/slug (ghi rõ template:… / style:… nếu trùng)
                       Gói lạ chạy ở chế độ khoá: AI chỉ đọc/ghi trong thư mục job. Mẫu gói dùng: make --template tac-gia.ten-goi/slug
  edit <video> --style <id> [--ratio 9:16|16:9|4:3|3:4] [--lang vi|en] [--music file] [--content "dặn thêm"] [--names "tên riêng, …"] [--target 45] [--draft] [--llm off] [--broll off|mine|free] [--motion auto|on|off] [--json]
                       --lang: ngôn ngữ lời nói (vi mặc định, en = clip tiếng Anh). --motion: motion graphics tự chèn (số, danh sách, tên, từ khoá) — auto (mặc định) theo kiểu edit, kiểu không có đồ hoạ như sach-gon thì không chèn; on = bật cả kiểu đó; off = tắt
                       --broll mine: chèn cảnh trong kho của tôi (broll-lib/) ở chỗ lời nói khớp nhãn; free: thêm cảnh Pexels/Pixabay
                       cho chỗ trống (cần khoá lưu trong app). Mặc định off.
                       dựng lại video tự quay theo thẻ kiểu edit (edit-styles/<id>.md) → edits/<id>/out.mp4
                       cắt ngập ngừng/nói lại (LLM), phụ đề tiếng Việt, zoom, reframe theo mặt về khung --ratio (mặc định 9:16;
                       clip ngang + 16:9 thì giữ nguyên khung), nhạc tự hạ, sfx, −14 LUFS.
                       --draft: phụ đề PIL vẽ thẳng (nhanh), mặc định phụ đề HyperFrames. Cài trước: node edit/setup.mjs
                       --target 45: clip dài (5–20 phút) → LLM chọn đoạn hay nhất (hook … kết) thành short ≈ 45 s
  broll-lib [--json] · broll-lib add <file…> · broll-lib tags <tên> "nhãn, nhãn"
  broll-lib add-yt <link YouTube> [--from 0:10 --to 0:20]   tải ĐÚNG đoạn đó (≤ 60 s) vào kho, ghi nguồn (link, kênh, mốc)
                       kho cảnh của tôi cho b-roll (chép file vào, nhãn lưu ở tags.txt); đổi chỗ kho: LUMREELS_BROLL_LIB
  edit-revise <editId> "<lời>" | --file <f>   sửa bằng lời ("bỏ 3 giây đầu", "zoom ít lại") rồi render lại, không phân tích lại
  edit-show <editId> [--json]     trạng thái, tiến độ, chữ LLM đã sửa, log
  edit-run <editId>               chạy 1 edit đã tạo (MCP/REST dùng)
  edit-rm <editId>                xoá hẳn 1 edit (thư mục edits/<id>)
  edit-styles [--json]            các kiểu edit (edit-styles/<id>.md): id, tên, độ dài mặc định, có ảnh minh hoạ chưa
  long <video|link YouTube> [--lang auto|vi|en] [--count 12] [--min 20] [--max 60] [--style podcast-trich-doan] [--ratio 9:16]
       [--has-captions] [--content "dặn thêm"] [--names "tên, …"] [--auto N] [--json]
                       cắt clip dài (≤ 4 giờ) thành nhiều reels: bản xem trước 540p → chép lời theo khối → quét mặt/cảnh
                       → AI chọn đoạn hay (điểm + lý do) → dừng ở bước duyệt (long-show), hoặc --auto N: tự dựng N đoạn điểm cao nhất.
                       Link YouTube: cần yt-dlp (node edit/setup.mjs --ytdlp). Chỉ tải video bạn có quyền dùng.
  long-show <id> [--json]         bảng ứng viên: hạng, điểm, giờ, độ dài, tiêu đề, cách xử lý, reel đã dựng
  long-build <id> [--top 8 | --pick c07,c02] [--style <id>]   dựng reel (mỗi reel là 1 edit thường, mở được trong Studio)
  long-find <id> [--instruction "…"] [--count N]   chọn lại/tìm thêm đoạn, không quét lại
  long-resume <id>  ·  long-rm <id>  ·  longs [--json]
  wrapped [--year 2026] [--lang vi|en] [--hide <mục,…>] [--show-projects] [--duration 30] [--music upbeat|epic|retro-8bit|chill|none]
          [--quality draft|looks] [--stats] [--no-render] [--dir <thư mục log>] [--json]
                       "Claude Code Wrapped": reel dọc tổng kết năm từ log Claude Code trên máy (~/.claude/projects), không dùng AI,
                       không gửi gì ra mạng, không đưa nội dung tin nhắn hay đường dẫn lên video (dự án chỉ hiện tên thư mục cuối).
                       --stats: chỉ in số liệu, không dựng · --hide: ẩn mục (volume, days, hours, projects, tools, models, tokens)
                       tên dự án mặc định ẩn thành "Dự án A/B/C"; --show-projects: hiện tên thư mục thật · --duration: 10–90 giây (mặc định 30)
  voices [--json]                 liệt kê giọng có sẵn + "Giọng của tôi" (giọng nhân bản, id vc-…)
  voice-add <file> --name "Tên" --consent [--text "lời đoạn mẫu"] [--json]
                                  nhân bản giọng từ 1 file (wav/mp3/m4a/ogg/webm, 10 giây – 3 phút, ≤ 30 MB).
                                  --consent: xác nhận đây là giọng của bạn, hoặc bạn được người đó cho phép dùng.
                                  Lưu ở ~/.lumreels/voices/<id>/ (đổi bằng LUMREELS_VOICES_DIR). Dùng: make … --voice <id>
  voice-rename <id> "Tên"  ·  voice-rm <id>
  learn <video> --kind template --consent [--name "Tên mẫu"] [--from 0] [--note "đây là video gì"] [--category faceless|ads|multi-style|viet-nam|explainer] [--no-test] [--json]
                       tạo mẫu dựng từ 1 video trên máy (mp4/mov/webm, 4 giây – 3 phút, ≤ 200 MB): đo → AI viết guidance
                       → dựng thử 1 lần (chạy khoá) → so với gốc → sửa 1 vòng → nháp. Học PHONG CÁCH, không chép chữ/logo/nhân vật.
                       --consent: xác nhận video này của bạn, hoặc bạn chỉ dùng để học phong cách dựng.
                       --from: giây bắt đầu đoạn 8 giây được học (mặc định 0). --no-test: bỏ dựng thử (tự chịu rủi ro).
                       Nháp ở ~/.lumreels/drafts/<id>/ (đổi bằng LUMREELS_HOME); video tham khảo không bao giờ vào gói.
  drafts [--json]      danh sách nháp  ·  draft-show <id> [--json] [--text]  (in guidance nháp với --text)
  draft-save <id> --slug <ten-ma> --name "Tên"   lưu thành mẫu "Của tôi": make --template local.mine/<ten-ma>
  draft-rm <id>        bỏ nháp (xoá video tham khảo + bản nháp)
  publish <jobId | edit/<editId> | file/<id>> | --file <đường dẫn .mp4/.mov>   --platforms tiktok,instagram,youtube | --accounts <id,id…>
          [--caption "…" | --caption-file f] [--hashtags "tien, meo"] [--title "…"] [--at 2026-12-20T19:00]
          [--consent --privacy PUBLIC_TO_EVERYONE|MUTUAL_FOLLOW_FRIENDS|FOLLOWER_OF_CREATOR|SELF_ONLY [--comments] [--duet] [--stitch]] [--ai-label] [--wait] [--json]
                       đăng video đã dựng lên mạng xã hội qua Zernio (khoá: nhập trong app, tab Đăng, hoặc biến ZERNIO_API_KEY).
                       --file: đăng 1 file video có sẵn trên máy (.mp4/.mov ≤ 1 GB, không cần dựng, không cần AI).
                       --platforms: mọi tài khoản đã kết nối của nền tảng đó · --accounts: đúng id (xem publish-accounts).
                       Không có --caption: lấy từ kịch bản của video. --at: hẹn giờ (giờ máy, hoặc ISO có múi giờ); không có = đăng ngay.
                       TikTok BẮT BUỘC: --consent (bạn đã xem lại video và đồng ý đăng) + --privacy (ai được xem; không có mặc định,
                       chỉ nhận mức tài khoản cho phép: xem publish-accounts). --comments/--duet/--stitch: cho bình luận/duet/stitch
                       (mặc định tắt; ô creator đã tắt trong app TikTok thì luôn tắt). --wait: chờ tới khi có kết quả (≤ 5 phút).
                       Giới hạn Zernio: 25 bài/giờ mỗi tài khoản; TikTok 15 video/24 giờ (quá thì Zernio giữ bài, tự đăng sau).
  publish-accounts [--json]       tài khoản mạng xã hội đã kết nối trên Zernio (id, nền tảng, tên; TikTok: mức --privacy được chọn)
  publish-status <postId> [--json]   trạng thái từng nền tảng (đang đăng / đã đăng + link / lỗi + cách sửa)
  publish-retry <postId>          đăng lại các nền tảng bị lỗi`);
}

// ---- cắt clip dài (edit/long.mjs) ----
async function longCmd() {
  const Lg = await import('./edit/long.mjs');
  const str = (k) => (typeof opt[k] === 'string' ? opt[k] : undefined);
  const log = opt.json ? () => {} : console.log;
  const show = (id) => {
    const v = Lg.longView(id, { withLog: false });
    if (!v) { console.error('không thấy hồ sơ ' + id); process.exit(1); }
    if (opt.json) { out(v); return v; }
    const hms = (s) => { const x = Math.floor(s); return `${Math.floor(x / 3600)}:${String(Math.floor((x % 3600) / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
    console.log(`${v.id} · ${v.status}${v.stage ? ` · ${v.stage} ${v.pct}%` : ''}${v.note ? ' · ' + v.note : ''}${v.error ? ' · LỖI: ' + v.error : ''}`);
    console.log(`nguồn: ${v.source?.name} · ${v.source?.duration ? (v.source.duration / 60).toFixed(1) + ' phút' : '?'} · ngôn ngữ ${v.lang?.detected || v.lang?.want}`);
    for (const [k, st] of Object.entries(v.stages || {})) console.log(`  ${k.padEnd(10)} ${st.done ? 'xong' : '…'}${st.seconds != null ? ` ${st.seconds} s` : ''}${st.inputTokens != null ? ` · token vào ${st.inputTokens} / ra ${st.outputTokens}` : ''}`);
    for (const c of v.candidates) {
      const tr = c.effective || {};
      console.log(`${c.picked ? '●' : '○'} ${String(c.rank).padStart(2)} ${c.id} ${String(c.score ?? c.pre ?? '-').padStart(3)}  ${hms(c.start)}–${hms(c.end)} ${String(Math.round(c.seconds)).padStart(3)} s  ${c.title}`);
      console.log(`        ${tr.reframe}/${tr.captions === 'on' ? 'phụ đề' : 'không phụ đề'}/${tr.cut}${c.treat?.multi ? ' · 2 người (bám mặt to nhất)' : ''}${c.warnings?.length ? ' · ⚠ ' + c.warnings.join(',') : ''}${c.reel?.editId ? ` · reel ${c.reel.status}${c.reel.editId ? ' ' + c.reel.editId : ''}` : ''}`);
      if (c.why) console.log(`        ${c.why}`);
    }
    return v;
  };
  if (cmd === 'longs') { const list = Lg.listLongs(); if (opt.json) out(list); else for (const l of list) console.log(`${l.id} ${l.status.padEnd(11)} ${String(l.candidates).padStart(3)} đoạn ${String(l.reels).padStart(3)} reel  ${l.source.name}`); return; }
  if (!pos[0]) { usage(); process.exit(2); }
  if (cmd === 'long') {
    const isUrl = /^https?:\/\//i.test(pos[0]);
    const L = await Lg.createLong({ ...(isUrl ? { url: pos[0] } : { path: pos[0] }), lang: str('lang'), count: str('count'), minSec: str('min'), maxSec: str('max'), style: str('style'), ratio: str('ratio'),
      sourceCaptions: opt['has-captions'] ? 'yes' : 'no', content: str('content') ? readContent(str('content')) : '', names: str('names'), auto: str('auto') });
    log(`hồ sơ ${L.id}: ${L.source.name}`);
    let last = '';
    const timer = setInterval(() => { const v = Lg.readLong(L.id); const s = `${v.status} ${v.stage || ''} ${v.pct}% ${v.note || ''}`; if (s !== last) { last = s; log('  ' + s); } }, 2000);
    await Lg.runLongScan(L.id, { log });
    clearInterval(timer);
    const v = show(L.id);
    process.exit(['error', 'interrupted'].includes(v.status) ? 1 : 0);
  }
  if (cmd === 'long-show') { show(pos[0]); return; }
  if (cmd === 'long-rm') { Lg.deleteLong(pos[0]); console.log('đã xoá hồ sơ ' + pos[0] + ' (reel đã dựng vẫn giữ trong edits/)'); return; }
  if (cmd === 'long-find') { await Lg.findCandidates(pos[0], { instruction: str('instruction'), count: str('count') }, { log }); show(pos[0]); return; }
  if (cmd === 'long-resume') {
    const r = Lg.resumeLong(pos[0], { log });
    log('chạy tiếp: ' + (r.resumed || 'không còn gì dở'));
    while (['queued', 'downloading', 'scanning', 'selecting', 'building'].includes(Lg.readLong(pos[0]).status)) await new Promise((x) => setTimeout(x, 2000));
    show(pos[0]); return;
  }
  if (cmd === 'long-build') {
    const body = { style: str('style') };
    if (str('pick')) body.ids = str('pick').split(',').map((x) => x.trim()).filter(Boolean);
    else if (str('top')) body.top = Number(str('top'));
    const b = Lg.buildReels(pos[0], body, { log });
    log(`dựng ${b.queue.length} reel: ${b.queue.join(', ')}`);
    const r = await b.done;
    show(pos[0]);
    process.exit(r.failed.length ? 1 : 0);
  }
}

// ---- Claude Code Wrapped (wrapped/) ----
async function wrappedCmd() {
  const { collectStats, defaultLogDir, defaultYear } = await import('./wrapped/stats.mjs');
  const { createWrappedJob } = await import('./wrapped/job.mjs');
  const { normalizeOptions, fmtInt, fmtCompact } = await import('./wrapped/scene.mjs');
  const str = (k) => (typeof opt[k] === 'string' ? opt[k] : undefined);
  const lang = str('lang') || (/^vi/i.test(process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || '') ? 'vi' : 'en');
  const options = normalizeOptions({ lang, hide: str('hide'), anonProjects: !opt['show-projects'], durationS: str('duration'), music: str('music') }); // sai thì báo trước khi đọc log
  const dir = str('dir') ? path.resolve(str('dir')) : defaultLogDir();
  const log = opt.json ? () => {} : console.log;
  log(`đọc log Claude Code trên máy: ${dir} (không gửi gì ra mạng)…`);
  const stats = await collectStats({ dir, year: str('year') ? Number(str('year')) : defaultYear() });
  if (opt.stats) {
    if (opt.json) return out(stats);
    if (!stats.found || (!stats.prompts && !stats.replies)) { console.log(!stats.found ? `Không thấy log Claude Code ở ${dir}` : `Năm ${stats.year} chưa có hoạt động Claude Code nào trong ${dir}`); return; }
    const L = options.lang;
    console.log(`Claude Code ${stats.year}${stats.range.first ? ` · log có từ ${stats.range.first} đến ${stats.range.last}` : ''}`);
    console.log(`  phiên ${fmtInt(stats.sessions, L)} · lời nhắn ${fmtInt(stats.prompts, L)} · câu trả lời ${fmtInt(stats.replies, L)} · agent con ${fmtInt(stats.subagents, L)}`);
    console.log(`  ngày hoạt động ${stats.activeDays} · chuỗi dài nhất ${stats.longestStreak.days} ngày · giờ vàng ${stats.peakHour ?? '-'}h (${stats.persona || '-'})`);
    console.log(`  dự án (${stats.projectCount}): ${stats.projects.map((p) => `${opt['show-projects'] ? p.name : '•'} ${p.prompts}`).join(', ') || '-'}`);
    console.log(`  tool (${fmtInt(stats.toolUses, L)} lần): ${stats.tools.map((t) => `${t.name} ${t.count}`).join(', ') || '-'}`);
    console.log(`  model: ${stats.models.map((m) => `${m.name} ${m.count}`).join(', ') || '-'}`);
    console.log(`  token: ${stats.tokens.hasData ? fmtCompact(stats.tokens.total, L) + ` (Claude viết ra ${fmtCompact(stats.tokens.output, L)})` : 'không có'} · dòng code thêm/xoá: ${fmtInt(stats.linesAdded, L)}/${fmtInt(stats.linesRemoved, L)}`);
    console.log(`  đã quét ${stats.scan.files}/${stats.scan.totalFiles} file, ${fmtInt(stats.scan.lines, L)} dòng (${stats.scan.badLines} dòng hỏng bỏ qua) trong ${(stats.scan.ms / 1000).toFixed(1)} s`);
    return;
  }
  const job = createWrappedJob(stats, { ...options, source: 'cli' });
  log(`job ${job.id}: ${job.wrapped.scenes} cảnh, ${job.durationS}s`);
  if (opt['no-render']) { if (opt.json) out(job); else log(`chưa dựng. Dựng: node cli.mjs render ${job.id}`); return; }
  const q = str('quality');
  const done = await renderJob(job.id, q ? { quality: q } : {});
  if (opt.json) out(done); else console.log(`job: ${done.id}  trạng thái: ${done.status}${done.error ? '  lỗi: ' + done.error : ''}${done.status === 'done' ? '\nvideo: ' + jobPaths(done.id).mp4 : ''}`);
  process.exit(done.status === 'error' ? 1 : 0);
}

async function learnCmd() {
  const D = await import('./packs/drafts.mjs');
  const fmtS = (ms) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`;
  const summary = (v) => {
    console.log(`Nháp ${v.id}  ${v.status}${v.error ? '  — ' + v.error : ''}`);
    for (const k of v.stepOrder) { const s = v.steps[k]; if (s) console.log(`  ${k.padEnd(10)} ${fmtS(s.ms).padStart(6)}  $${(s.costUSD || 0).toFixed(3)}${s.engine ? `  ${s.engine}/${s.model}` : ''}${s.note ? '  ' + s.note : ''}`); }
    console.log(`  tổng       ${fmtS(v.totals.ms).padStart(6)}  $${v.totals.costUSD.toFixed(3)}${v.tested === false ? '  (chưa dựng thử)' : ''}`);
    if (v.compare) for (const r of v.compare.rows) console.log(`  ${r.off ? '≠' : '='} ${r.label}: gốc ${r.ref ?? '-'} · thử ${r.test ?? '-'}${r.dev != null ? ` (lệch ${Math.round(r.dev * 100)}%)` : ''}`);
    if (v.review?.diffs?.length) console.log('  điểm lệch AI thấy:\n' + v.review.diffs.map((x) => '   - ' + x).join('\n'));
    if (v.lint) { for (const e of v.lint.errors) console.log('  LỖI: ' + e); for (const w of v.lint.warnings) console.log('  Cảnh báo: ' + w); }
    if (v.testJobId) console.log(`  dựng thử: jobs/${v.testJobId}/out.mp4`);
    if (v.savedAs) console.log(`  đã lưu: ${v.savedAs} "${v.savedName}"  (make --template ${v.savedAs})`);
  };
  if (cmd === 'learn') {
    if (!pos[0]) { usage(); process.exit(2); }
    if (opt.kind && opt.kind !== 'template') { console.error('Bản này chỉ có --kind template (cách dựng Edit làm sau)'); process.exit(2); }
    if (!opt.consent) { console.error(`Cần --consent: "${D.CONSENT_TEXT}"`); process.exit(2); }
    const src = path.resolve(pos[0]);
    const d = await D.prepareDraft({ src, filename: path.basename(src), consent: true, name: typeof opt.name === 'string' ? opt.name : undefined, from: opt.from, note: typeof opt.note === 'string' ? opt.note : undefined, category: opt.category, skipTest: !!opt['no-test'] });
    if (!opt.json) console.log(`Nháp ${d.id} — ${D.draftDir(d.id)}`);
    const r = await D.runDraft(d.id, { log: (l) => { if (!opt.json) console.log('  ' + l); } });
    const v = D.draftView(r);
    if (opt.json) out(v); else { summary(v); if (r.status === 'ready') console.log(`Xem guidance: node cli.mjs draft-show ${r.id} --text · Lưu: node cli.mjs draft-save ${r.id} --slug <ten-ma> --name "Tên"`); }
    process.exit(r.status === 'ready' ? 0 : 1);
  }
  if (cmd === 'drafts') {
    const list = D.listDrafts().map((d) => D.draftView(d));
    if (opt.json) return out(list);
    if (!list.length) console.log('(chưa có nháp nào)');
    for (const v of list) console.log(`${v.id}  ${v.status.padEnd(10)} ${fmtS(v.totals.ms).padStart(6)}  $${v.totals.costUSD.toFixed(3)}  ${v.savedAs || v.name || v.video?.filename || ''}`);
    return;
  }
  const v = D.draftView(D.readDraft(pos[0] || ''), { withText: !!opt.text || opt.json, withLog: !!opt.json });
  if (!v) { console.error('Không thấy nháp'); process.exit(1); }
  if (cmd === 'draft-show') { if (opt.json) out(v); else { summary(v); if (opt.text) console.log('\n' + (v.guidance || '(không có guidance)')); } return; }
  if (cmd === 'draft-save') {
    const r = D.saveDraft(v.id, { slug: opt.slug, name: typeof opt.name === 'string' ? opt.name : undefined });
    if (opt.json) out(r); else console.log(`Đã lưu vào Của tôi: ${r.ref} "${r.name}"${r.thumb ? ` (ảnh từ job ${r.thumbFrom})` : ''}. Dựng: node cli.mjs make --template ${r.ref} --content "…"`);
    return;
  }
  if (cmd === 'draft-rm') { D.discardDraft(v.id); console.log(`Đã bỏ nháp ${v.id} (xoá video tham khảo + bản nháp)`); }
}

async function packCmd() {
  const P = await import('./packs/pack.mjs');
  const R = await import('./packs/registry.mjs');
  const sub = pos[0];
  const printReport = (pk) => {
    const m = pk.manifest;
    if (m) {
      console.log(`Gói: ${m.id} ${m.version} — ${m.name}`);
      console.log(`Tác giả: ${m.author?.name || '?'}${m.author?.contact ? ' (' + m.author.contact + ')' : ''} · giấy phép ${m.license} · nguồn ${m.provenance} · cần LumReels ≥ ${m.engine?.min}`);
      const k = (kind) => pk.items.filter((x) => x.kind === kind).length;
      console.log(`Mục: ${k('template')} mẫu dựng, ${k('edit-style')} cách dựng · sha256 file ${pk.fileSha256}`);
    }
    for (const e of pk.report.errors.slice(0, 30)) console.log('LỖI: ' + e);
    if (pk.report.errors.length > 30) console.log(`… và ${pk.report.errors.length - 30} lỗi nữa`);
    for (const w of pk.report.warnings.slice(0, 30)) console.log('Cảnh báo: ' + w);
    console.log(pk.report.errors.length ? `TỪ CHỐI (${pk.report.errors.length} lỗi)` : 'QUA KIỂM — mẫu cộng đồng chạy ở chế độ khoá: AI chỉ đọc/ghi trong thư mục của video này');
  };
  if (sub === 'inspect' || sub === 'install') {
    if (!pos[1]) { usage(); process.exit(2); }
    const pk = P.readPack(pos[1], { source: 'file' });
    if (opt.json && sub === 'inspect') out({ manifest: pk.manifest, fileSha256: pk.fileSha256, report: pk.report, items: pk.items.map((x) => ({ kind: x.kind, slug: x.slug, warnings: x.warnings })) });
    else if (!opt.json) printReport(pk);
    if (sub === 'inspect') process.exit(pk.report.errors.length ? 1 : 0);
    if (pk.report.errors.length) { if (opt.json) out({ ok: false, errors: pk.report.errors }); process.exit(1); }
    if (!opt.yes) {
      if (!process.stdin.isTTY) { console.error('Thêm --yes để cài (không có bàn phím để hỏi)'); process.exit(2); }
      const rl = (await import('node:readline/promises')).createInterface({ input: process.stdin, output: process.stdout });
      const a = (await rl.question('Cài gói này? (c/k) ')).trim().toLowerCase(); rl.close();
      if (!['c', 'co', 'có', 'y', 'yes'].includes(a)) { console.log('Huỷ.'); process.exit(0); }
    }
    const m = P.installPack(pk, { source: 'file', replace: !!opt.replace });
    if (opt.json) out(m); else console.log(`Đã cài ${m.id} ${m.version} vào ${R.packDir(m.id)}`);
    process.exit(0);
  }
  if (sub === 'list') {
    const list = R.listPacks();
    if (opt.json) return out(list.map(({ id, version, name, author, license, items, source, verified, installedAt }) => ({ id, version, name, author, license, items: items.length, source, verified, installedAt })));
    if (!list.length) console.log(`(chưa cài gói nào) — ${R.packsDir()}`);
    for (const m of list) console.log(`${m.id.padEnd(30)} ${m.version.padEnd(8)} ${String(m.items.length).padStart(3)} mục  ${m.license.padEnd(12)} ${m.name}`);
    return;
  }
  if (sub === 'rm') {
    if (!pos[1]) { usage(); process.exit(2); }
    P.uninstallPack(pos[1]);
    console.log('đã gỡ gói ' + pos[1]);
    return;
  }
  if (sub === 'export') {
    const str = (k) => (typeof opt[k] === 'string' ? opt[k] : undefined);
    let items = [];
    if (str('items')) items.push(...str('items').split(',').map((x) => x.trim()).filter(Boolean));
    if (opt['all-templates']) items.push(...loadCatalog().filter((t) => hasGuidance(t.id)).map((t) => 'template:' + t.id));
    if (opt['all-styles']) items.push(...R.BUILTIN_STYLES.map((x) => 'style:' + x));
    if (opt.mine) items.push(...P.mineRefs());
    items = [...new Set(items)];
    const file = str('o') || str('out');
    if (!str('id') || !str('name') || !str('author') || !file || !items.length) { usage(); process.exit(2); }
    const r = P.exportPack({ id: str('id'), version: str('version') || '1.0.0', name: str('name'), nameEn: str('name-en'), description: str('description'),
      author: { name: str('author'), ...(str('contact') ? { contact: str('contact') } : {}) }, license: str('license') || 'CC-BY-4.0', provenance: str('provenance') || 'original', items });
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, r.buffer);
    if (opt.json) out({ file: path.resolve(file), bytes: r.buffer.length, fileSha256: r.fileSha256, items: r.manifest.items.length, warnings: r.report.warnings.length });
    else console.log(`Đã xuất ${r.manifest.items.length} mục → ${path.resolve(file)} (${(r.buffer.length / 1024 / 1024).toFixed(2)} MB, sha256 ${r.fileSha256}, ${r.report.warnings.length} cảnh báo chữ)`);
    return;
  }
  usage(); process.exit(2);
}

// ---- video ra mắt từ repo/URL/README (generator/repo-video.mjs) ----
async function launchCmd() {
  const RV = await import('./generator/repo-video.mjs');
  const str = (k) => (typeof opt[k] === 'string' ? opt[k] : undefined);
  const kind = opt.release !== undefined || str('notes') ? 'release' : 'launch';
  const tag = str('release') && str('release') !== 'latest' ? str('release') : str('tag');
  if (!pos[0]) { usage(); process.exit(2); }
  let notes;
  try { notes = str('notes') ? RV.notesArg(str('notes')).trim() : undefined; } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
  const log = opt.json ? () => {} : console.log;
  let r;
  try {
    r = await RV.makeLaunchVideo({
      source: pos[0], kind, tag, notes: notes || undefined, templateIds: str('template'), durationS: str('duration'), ratio: str('ratio'), lang: str('lang'), writer: str('writer'),
      mode: str('mode') || process.env.VIDEOAI_CLI_MODE || 'auto', model: str('model'), guidanceLang: str('guidance-lang'), from: 'cli',
      audio: (({ music, voice, sfx }) => ({ music: music ?? 'auto', voice: voice ?? 'auto', sfx: sfx ?? true }))(audioOpts()),
      images: !opt['no-images'], briefOnly: !!opt['brief-only'],
    });
  } catch (e) { if (opt.json) out({ ok: false, code: e.code || null, error: e.message }); else console.error('Lỗi: ' + e.message); process.exit(1); }
  const f = r.facts;
  log(`${f.name}${f.fullName ? ' (' + f.fullName + ')' : ''}${f.starsLabel ? ' · ★ ' + f.starsLabel : ''}${f.language ? ' · ' + f.language : ''}${f.release?.tag ? ' · bản ' + f.release.tag : ''}`);
  log(`brief (${r.brief.engine === 'ai' ? 'AI viết' : 'mẫu chữ'}, ${r.brief.lang})${r.brief.warning ? ' · ' + r.brief.warning : ''}:\n${r.brief.content}\n`);
  if (opt['brief-only']) { if (opt.json) out({ ok: true, facts: f, brief: r.brief }); process.exit(0); }
  const outFile = str('out');
  const results = [];
  for (const job of r.jobs) {
    const p = jobPaths(job.id);
    log(`job ${job.id} · mẫu ${job.templateId} · ${job.durationS}s · ${job.aspect} · chạy khoá`);
    const done = await runJob(job.id);
    let copied = null;
    if (done.status === 'done' && outFile && fs.existsSync(p.mp4)) {
      copied = r.jobs.length > 1 ? outFile.replace(/(\.mp4)?$/i, `-${String(job.templateId).replace(/[^\w-]+/g, '-')}.mp4`) : outFile;
      fs.mkdirSync(path.dirname(path.resolve(copied)), { recursive: true });
      fs.copyFileSync(p.mp4, copied);
    }
    results.push({ jobId: job.id, templateId: job.templateId, status: done.status, error: done.error || null, mp4: fs.existsSync(p.mp4) && done.status === 'done' ? p.mp4 : null, out: copied ? path.resolve(copied) : null, prompt: p.prompt });
    if (done.status === 'done') log(`  xong: ${copied ? path.resolve(copied) : p.mp4}`);
    else if (done.status === 'waiting_agent') log(`  chờ agent: viết ${p.scene}\\index.html theo ${p.prompt} rồi: node cli.mjs render ${job.id}`);
    else log(`  ${done.status}${done.error ? ': ' + done.error : ''}`);
  }
  if (opt.json) out({ ok: results.every((x) => x.status !== 'error'), facts: f, brief: r.brief, jobs: results });
  process.exit(results.some((x) => x.status === 'error') ? 1 : 0);
}

// ---- đăng qua Zernio (publish/) ----
async function publishCmd() {
  const Z = await import('./publish/zernio.mjs');
  const P = await import('./publish/publish.mjs');
  const str = (k) => (typeof opt[k] === 'string' ? opt[k] : undefined);
  // Đầu ra của nhóm lệnh publish: tiếng Anh, trừ khi LUMREELS_LANG / LANG bắt đầu bằng "vi" (đối tác Zernio dùng tiếng Anh)
  const lang = Z.outLang();
  const L = (vi, en) => (lang === 'en' ? en : vi);
  const printPost = (r0) => {
    const r = Z.localizePost(r0, lang);
    if (opt.json) { out(r); return; }
    console.log(`${L('bài', 'post')} ${r.postId} · ${r.status}${r.scheduledFor ? ` · ${L('hẹn', 'scheduled')} ` + new Date(r.scheduledFor).toLocaleString(L('vi-VN', 'en-GB')) : ''}${r.retried === false ? L('  (không còn nền tảng lỗi, không đăng lại)', '  (no failed platform left, nothing retried)') : ''}`);
    for (const l of r.legs || []) {
      console.log(`  ${(l.platformName || l.platform).padEnd(10)} ${l.account ? '@' + l.account : ''}  ${l.state}${l.url ? '  ' + l.url : ''}`);
      if (l.state === 'failed') console.log(`      ${L('lỗi', 'error')}: ${l.error}\n      ${L('cách sửa', 'how to fix')}: ${l.fix}`);
    }
    for (const w of r.warnings || []) console.log(`  ${L('lưu ý', 'note')}: ` + w);
  };
  try {
    if (cmd === 'publish-accounts') {
      const list = await Z.listAccounts();
      for (const a of list) {
        if (a.platform !== 'tiktok' || !a.ok) continue;
        try { a.tiktok = await Z.getPublishingLimits(a.id); } catch (e) { a.tiktok = { error: Z.errText(e, lang) }; }
      }
      if (opt.json) out(list);
      else if (!list.length) console.log(L('Chưa kết nối tài khoản nào. Vào https://zernio.com kết nối TikTok / Instagram / YouTube.', 'No account connected yet. Connect TikTok / Instagram / YouTube on https://zernio.com.'));
      else {
        for (const a of list) {
          console.log(`${a.id}  ${a.platformName.padEnd(10)} @${a.username}${a.ok ? '' : L('  (cần kết nối lại trên zernio.com)', '  (reconnect it on zernio.com)')}`);
          if (a.tiktok?.privacyLevels) {
            const off = Object.entries(a.tiktok.interactions).filter(([, v]) => !v).map(([k]) => k);
            console.log(`      --privacy: ${a.tiktok.privacyLevels.map((l) => l.value).join(' | ')}${off.length ? `   (${L('đã tắt trong app TikTok', 'turned off in the TikTok app')}: ${off.join(', ')})` : ''}`);
          } else if (a.tiktok?.error) console.log(`      (${L('không đọc được cài đặt TikTok', 'could not read TikTok settings')}: ${a.tiktok.error})`);
        }
      }
      return;
    }
    if (cmd === 'publish-status') { if (!pos[0]) { usage(); process.exit(2); } printPost(await P.refreshPost(pos[0])); return; }
    if (cmd === 'publish-retry') { if (!pos[0]) { usage(); process.exit(2); } printPost(await P.retry(pos[0])); return; }
    const file = str('file');
    if ((!pos[0] && !file) || (pos[0] && file) || (!str('accounts') && !str('platforms'))) { usage(); process.exit(2); }
    let accountIds = (str('accounts') || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (str('platforms')) {
      const want = str('platforms').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
      const list = await Z.listAccounts();
      const got = list.filter((a) => want.includes(a.platform) && a.ok);
      const missing = want.filter((w) => !got.some((a) => a.platform === w));
      if (missing.length) {
        console.error(L(`Chưa có tài khoản ${missing.join(', ')} dùng được trên Zernio (xem: node cli.mjs publish-accounts).`, `No usable ${missing.join(', ')} account on Zernio (see: node cli.mjs publish-accounts).`));
        process.exitCode = 1; return;
      }
      accountIds = [...new Set([...accountIds, ...got.map((a) => a.id)])];
    }
    // --at: ISO có múi giờ, hoặc giờ máy "2026-12-20T19:00"
    let at = str('at');
    if (at && !/(Z|[+-]\d{2}:\d{2})$/.test(at)) { const ms = Date.parse(at); at = Number.isFinite(ms) ? new Date(ms).toISOString() : at; }
    let caption = str('caption');
    if (str('caption-file')) {
      // chú thích tối đa 2200 ký tự: file lớn hơn 64 KB chắc chắn nhầm file
      const cf = str('caption-file');
      let st = null; try { st = fs.statSync(cf); } catch { /* bên dưới */ }
      if (!st?.isFile()) { console.error(L(`Không thấy file chú thích: ${cf}`, `Caption file not found: ${cf}`)); process.exitCode = 1; return; }
      if (st.size > 64 * 1024) { console.error(L('File chú thích quá lớn (tối đa 64 KB).', 'Caption file is too large (max 64 KB).')); process.exitCode = 1; return; }
      caption = fs.readFileSync(cf, 'utf8');
    }
    let r = await P.publishVideo({
      ...(file ? { file } : { video: pos[0] }), accountIds, caption, hashtags: str('hashtags'), title: str('title'), scheduledFor: at,
      tiktokConsent: !!opt.consent, tiktokPrivacy: str('privacy'), tiktokAllowComment: !!opt.comments, tiktokAllowDuet: !!opt.duet, tiktokAllowStitch: !!opt.stitch,
      aiLabel: !!opt['ai-label'], source: 'cli',
    }, { log: opt.json ? () => {} : console.log, lang });
    if (opt.wait && !at) {
      const t0 = Date.now();
      while (!Z.postSettled(r) && Date.now() - t0 < 5 * 60_000) { await new Promise((x) => setTimeout(x, 5000)); r = await P.refreshPost(r.postId); }
    }
    printPost(r);
    if ((r.legs || []).some((l) => l.state === 'failed')) process.exitCode = 1;
  } catch (e) {
    // exitCode thay vì process.exit: fetch còn giữ socket, thoát gấp trên Windows làm Node báo lỗi libuv
    process.exitCode = 1;
    const text = Z.errText(e, lang);
    if (opt.json) { out(e.toJSON ? { ...e.toJSON(), error: text } : { error: text, code: e.code || 'error' }); return; }
    const msg = e.code === 'tiktok_consent' ? L('TikTok yêu cầu xác nhận bạn đã xem lại video và đồng ý đăng: thêm --consent.', 'TikTok requires you to confirm you reviewed the video and agree to post it: add --consent.')
      : e.code === 'tiktok_privacy' ? `${text} ${L('Thêm --privacy <mức> (mức được chọn: node cli.mjs publish-accounts).', 'Add --privacy <level> (allowed levels: node cli.mjs publish-accounts).')}` : text;
    console.error(L('Lỗi: ', 'Error: ') + msg);
  }
}

const readContent = (c) => (fs.existsSync(c) && fs.statSync(c).isFile() ? fs.readFileSync(c, 'utf8') : c);

try {
  if (cmd === 'rewrite') {
    if (!opt.template || !opt.content) { usage(); process.exit(2); }
    const r = await rewriteScript({ templateId: String(opt.template), content: readContent(String(opt.content)), durationS: opt.duration === true ? undefined : opt.duration, engine: typeof opt.engine === 'string' ? opt.engine : undefined, guidanceLang: typeof opt['guidance-lang'] === 'string' ? opt['guidance-lang'] : undefined });
    if (opt.json) out(r);
    else {
      console.log(r.script + (r.notes ? `\n\n--- ghi chú ---\n${r.notes}` : ''));
      console.error(`\n(engine ${r.engine}${r.fallbackFrom ? ', sau khi ' + r.fallbackFrom : ''}${r.usage ? `, ${r.usage.inputTokens} token vào / ${r.usage.outputTokens} ra${r.usage.costUSD != null ? ` ≈ $${r.usage.costUSD}` : ''}` : ''})`);
    }
    process.exit(0);
  } else if (cmd === 'starters') {
    // cảnh dựng sẵn (không AI, 0 đồng): generator/starters.mjs
    const list = publicStarters();
    if (opt.json) out(list);
    else {
      for (const s of list) console.log(`${s.id.padEnd(10)} ${s.name.vi}  (${s.durationS}s, 9:16, theo mẫu ${s.templateId})\n           ${s.blurb.vi}`);
      console.log('\nDựng: node cli.mjs make --starter <id> --title "…" --lines "dòng 1|dòng 2|dòng 3" --cta "…"   (bỏ trống = chữ mẫu)');
    }
    process.exit(0);
  } else if (cmd === 'make' && opt.starter) {
    // cảnh dựng sẵn: điền chữ rồi render luôn, không gọi AI
    const str = (v) => (typeof v === 'string' ? v : undefined);
    const fields = {};
    if (str(opt.title) !== undefined) fields.title = opt.title;
    if (str(opt.lines) !== undefined) fields.lines = readContent(opt.lines).split(/\r?\n|\|/);
    if (str(opt.cta) !== undefined) fields.cta = opt.cta;
    let job;
    try {
      job = createJob({ mode: 'starter', starter: { id: String(opt.starter), lang: opt.lang === 'en' ? 'en' : 'vi', fields }, runAt: opt.at, source: 'cli',
        audio: (({ music, voice, sfx }) => ({ ...(music ? { music } : {}), ...(voice ? { voice } : {}), ...(sfx !== undefined ? { sfx } : {}) }))(audioOpts()) });
    } catch (e) { console.error('Lỗi: ' + e.message); process.exit(2); }
    const p = jobPaths(job.id);
    const done = await runJob(job.id);
    if (opt.json) out({ ...done, paths: p });
    else {
      console.log(`job: ${job.id}  trạng thái: ${done.status}  (cảnh dựng sẵn ${opt.starter}, không AI, 0 đồng)`);
      if (done.status === 'done') console.log(`MP4: ${p.mp4}\nPreview: ${p.preview}`);
      else if (done.status === 'scheduled') console.log(`Hẹn chạy lúc: ${new Date(done.runAt).toLocaleString('vi-VN')}`);
      else if (done.error) console.log('Lỗi: ' + done.error);
    }
    process.exit(done.status === 'error' ? 1 : 0);
  } else if (cmd === 'make') {
    if (!opt.template || opt.template === true || !opt.content) { usage(); process.exit(2); }
    const content = readContent(String(opt.content));
    const mode = opt.mode || process.env.VIDEOAI_CLI_MODE || 'manual';
    const ids = parseTemplateIds(String(opt.template));
    const input = { content, durationS: opt.duration === true ? undefined : opt.duration, aspect: typeof opt.ratio === 'string' ? opt.ratio : undefined, mode, model: typeof opt.model === 'string' ? opt.model : undefined, runAt: opt.at, source: 'cli', guidanceLang: typeof opt['guidance-lang'] === 'string' ? opt['guidance-lang'] : undefined,
      audio: (({ music, voice, sfx }) => ({ music: music ?? 'auto', voice: voice ?? 'auto', sfx: sfx ?? true }))(audioOpts()) };
    // 1 mẫu: như cũ. Nhiều mẫu: kiểm cả lô rồi tạo hết, sau đó chạy lần lượt từng job.
    const jobs = ids.length > 1 ? createJobs({ ...input, templateIds: ids }) : [createJob({ ...input, templateId: ids[0] || String(opt.template) })];
    const results = [];
    for (const [i, job] of jobs.entries()) {
      const p = jobPaths(job.id);
      const done = await runJob(job.id);
      results.push({ ...done, paths: p });
      if (opt.json) continue;
      if (jobs.length > 1) console.log(`\n[${i + 1}/${jobs.length}] mẫu ${job.templateId}`);
      console.log(`job: ${job.id}  trạng thái: ${done.status}`);
      if (done.status === 'scheduled') console.log(`Hẹn chạy lúc: ${new Date(done.runAt).toLocaleString('vi-VN')} — server đang bật sẽ tự chạy, hoặc: node cli.mjs run-due`);
      else if (done.status === 'waiting_agent') {
        console.log(`Prompt: ${p.prompt}\nViết: ${p.scene}\\index.html (+ brief.json)\nRồi chạy: node cli.mjs render ${job.id}`);
      } else if (done.status === 'done') console.log(`MP4: ${p.mp4}\nPreview: ${p.preview}`);
      else if (done.error) console.log('Lỗi: ' + done.error);
    }
    if (opt.json) out(jobs.length > 1 ? { jobs: results } : results[0]);
    process.exit(results.some((d) => d.status === 'error') ? 1 : 0);
  } else if (cmd === 'launch-video') {
    await launchCmd();
  } else if (cmd === 'broll-lib') {
    // kho cảnh của tôi: liệt kê · thêm file (CHÉP, không di chuyển file gốc) · đặt nhãn
    const B = await import('./edit/broll.mjs');
    if (pos[0] === 'add') {
      const files = pos.slice(1); if (!files.length) { usage(); process.exit(2); }
      let bad = 0;
      for (const f of files) {
        const inc = path.join(B.libDir(), '.incoming'); fs.mkdirSync(inc, { recursive: true });
        const tmp = path.join(inc, `cli-${process.pid}-${Date.now()}.part`);
        try { fs.copyFileSync(f, tmp); const it = await B.addToLib(tmp, path.basename(f)); console.log(`+ ${it.name}  ${it.kind}${it.duration ? ' ' + it.duration + ' s' : ''}  nhãn: ${it.tags.join(', ') || '(chưa có)'}`); }
        catch (e) { bad++; console.error(`! ${f}: ${e.message}`); }
        finally { fs.rmSync(tmp, { force: true }); }
      }
      process.exit(bad ? 1 : 0);
    }
    if (pos[0] === 'add-yt') {
      if (!pos[1]) { usage(); process.exit(2); }
      const Y = await import('./edit/broll-yt.mjs');
      const s = (k, d) => (typeof opt[k] === 'string' ? opt[k] : d);
      try {
        const j0 = Y.startYtJob({ url: pos[1], from: s('from', '0:00'), to: s('to', '0:10') });
        let j = j0; let last = '';
        while (!['done', 'error', 'cancelled'].includes(j.state)) {
          await new Promise((r) => setTimeout(r, 700)); j = Y.ytJob(j0.id);
          const line = `${j.state} ${j.pct}%`; if (!opt.json && line !== last) { last = line; console.log('  ' + line); }
        }
        if (j.state !== 'done') throw new Error(j.error || j.state);
        if (opt.json) out(j.item);
        else console.log(`+ ${j.item.name}  ${j.item.duration} s  nguồn: ${j.item.source.url} (${j.item.source.channel || '?'})  nhãn: ${j.item.tags.join(', ') || '(chưa có)'}`);
        process.exit(0);
      } catch (e) { console.error('! ' + e.message); process.exit(1); }
    }
    if (pos[0] === 'tags') {
      if (!pos[1] || pos[2] === undefined) { usage(); process.exit(2); }
      console.log(`${pos[1]}: ${B.setTags(pos[1], pos[2].split(/[,;]/)).join(', ')}`);
      process.exit(0);
    }
    const items = B.listLib();
    if (opt.json) out({ folder: B.libDir(), items });
    else { console.log(`Kho: ${B.libDir()} (${items.length} cảnh)`); for (const it of items) console.log(`${it.name.padEnd(34)} ${it.kind.padEnd(5)} ${it.duration ? String(it.duration).padStart(6) + ' s' : '        '}  ${it.tags.join(', ')}`); }
    process.exit(0);
  } else if (['edit', 'edit-run', 'edit-revise', 'edit-show', 'edit-rm'].includes(cmd)) {
    const E = await import('./edit/jobs.mjs');
    const log = opt.json ? () => {} : console.log;
    let r;
    if (cmd === 'edit-rm') {
      if (!pos[0]) { usage(); process.exit(2); }
      E.deleteEdit(pos[0]);
      console.log('đã xoá edit ' + pos[0]);
      process.exit(0);
    }
    if (cmd === 'edit-show') {
      const v = pos[0] && E.editView(pos[0]);
      if (!v) { console.error('không thấy edit ' + (pos[0] || '')); process.exit(1); }
      if (opt.json) out(v);
      else {
        console.log(`${v.id} · ${v.status}${v.step ? ` · ${v.step} ${v.pct}%` : ''}`);
        console.log(`MP4: ${v.files.out || '-'}`);
        if (v.fixes.length) console.log('Chữ LLM sửa: ' + v.fixes.map((f) => `${f.heard} → ${f.text || '(ẩn)'}`).join(', '));
        if (v.checks?.figures?.length) console.log('Số không chắc (không in lên đồ hoạ): ' + v.checks.figures.map((f) => `${f.text}: ${f.why}`).join('; '));
        console.log((v.log || []).slice(-8).join('\n'));
      }
      process.exit(0);
    }
    if (cmd === 'edit') {
      if (!pos[0]) { usage(); process.exit(2); }
      const job = await E.createEdit({ video: pos[0], style: typeof opt.style === 'string' ? opt.style : 'sach-gon', ratio: typeof opt.ratio === 'string' ? opt.ratio : undefined, music: typeof opt.music === 'string' ? opt.music : undefined,
        content: typeof opt.content === 'string' ? readContent(opt.content) : undefined, names: typeof opt.names === 'string' ? opt.names : undefined,
        draft: !!opt.draft, llm: opt.llm === 'off' ? 'off' : 'on', target: opt.target === undefined || opt.target === true ? undefined : opt.target,
        broll: typeof opt.broll === 'string' ? opt.broll : undefined, motion: typeof opt.motion === 'string' ? opt.motion : undefined,
        lang: typeof opt.lang === 'string' ? opt.lang : undefined });
      r = await E.runEditJob(job.id, { log });
    } else if (cmd === 'edit-run') {
      if (!pos[0]) { usage(); process.exit(2); }
      r = await E.runEditJob(pos[0], { log });
    } else {
      // lời sửa: đối số, hoặc --file <đường dẫn> (MCP dùng: lời bắt đầu bằng "--" không bị hiểu nhầm thành cờ)
      const text = typeof opt.file === 'string' ? fs.readFileSync(opt.file, 'utf8') : pos.slice(1).join(' ');
      if (!pos[0] || !text.trim()) { usage(); process.exit(2); }
      r = await E.reviseEditJob(pos[0], text, { log });
    }
    if (opt.json) out(E.editView(r.id));
    else {
      console.log(r.ok ? [`edit: ${r.id}`, `MP4: ${r.out}`, `EDL: ${r.edl}`, `Xem trước: ${path.join(r.dir, 'preview.jpg')}`].join('\n') : 'Lỗi: ' + r.error);
      for (const f of r.checks?.figures || []) console.log(`Số không chắc, không in lên đồ hoạ: ${f.text} — ${f.why}`);
      for (const w of (r.warnings || []).filter((x) => x.startsWith('còn lẹm chữ'))) console.log(w);
    }
    process.exit(r.ok ? 0 : 1);
  } else if (['long', 'long-show', 'long-build', 'long-find', 'long-resume', 'long-rm', 'longs'].includes(cmd)) {
    await longCmd();
  } else if (cmd === 'render') {
    if (!pos[0]) { usage(); process.exit(2); }
    const done = await renderJob(pos[0], { quality: opt.quality || 'looks', audio: opt.audio });
    const p = jobPaths(pos[0]);
    if (opt.json) out({ ...done, paths: p });
    else {
      console.log(`job: ${done.id}  trạng thái: ${done.status}${done.error ? '  lỗi: ' + done.error : ''}`);
      if (done.status === 'done') console.log(`MP4: ${p.mp4}\nPreview: ${p.preview}`);
    }
    process.exit(done.status === 'done' ? 0 : 1);
  } else if (cmd === 'audio') {
    // Trộn tiếng mới + ghép vào hình đã dựng, KHÔNG render lại hình. Bản cũ (nếu có tiếng) → versions/out-<n>.mp4.
    if (!pos[0]) { usage(); process.exit(2); }
    const { reAudio } = await import('./generator/audio-job.mjs');
    const res = await reAudio(pos[0], audioOpts(), { log: (l) => console.log(l), exportOut: !!opt.export });
    if (opt.json) out(res);
    else console.log(`MP4: ${jobPaths(pos[0]).mp4} (bản ${res.version})${res.warnings.length ? `
${res.warnings.length} cảnh báo âm thanh (xem trên)` : ''}`);
    process.exit(0);
  } else if (cmd === 'audio-options') {
    const { audioOptions } = await import('./engine/audio/prefs.mjs');
    const o = audioOptions();
    if (opt.json) out(o);
    else {
      console.log('Nhạc: ' + o.music.map((m) => m.id).join(', '));
      console.log('Giọng: ' + o.voices.map((v) => v.id).join(', '));
      if (o.hint) console.log(o.hint);
    }
  } else if (['voices', 'voice-add', 'voice-rm', 'voice-rename'].includes(cmd)) {
    const S = await import('./engine/audio/voice-store.mjs');
    if (cmd === 'voices') {
      const { audioOptions } = await import('./engine/audio/prefs.mjs');
      const mine = S.listClones().map(S.cloneView);
      const preset = audioOptions().voices.filter((v) => v.engine && !v.mine);
      if (opt.json) out({ mine, preset: preset.map((v) => ({ id: v.id, name: v.name, engine: v.engine, lang: v.lang })) });
      else {
        console.log(`Giọng của tôi (${mine.length}) — lưu ở ${S.VOICES_DIR}`);
        for (const c of mine) console.log(`  ${c.id}  ${c.status.padEnd(10)} ${c.name}${c.refText ? `  · mẫu: "${c.refText.slice(0, 60)}"` : ''}${c.error ? '  · lỗi: ' + c.error : ''}`);
        if (!mine.length) console.log('  (chưa có) — node cli.mjs voice-add <file> --name "Tên" --consent');
        console.log('Giọng có sẵn: ' + preset.map((v) => v.id).join(', '));
      }
    } else if (cmd === 'voice-add') {
      if (!pos[0] || typeof opt.name !== 'string') { usage(); process.exit(2); }
      if (!opt.consent) { console.error('Lỗi: thêm --consent để xác nhận đây là giọng của bạn, hoặc bạn được người đó cho phép dùng'); process.exit(2); }
      const C = await import('./engine/audio/voice-clone.mjs');
      if (!C.cloneSupport().vieneu) { console.error('Lỗi: máy chưa có VieNeu-TTS (pip install vieneu)'); process.exit(1); }
      const log = opt.json ? () => {} : console.log;
      const meta = await C.prepareClone({ src: pos[0], filename: pos[0], name: opt.name, consent: true, refText: typeof opt.text === 'string' ? opt.text : undefined });
      log(`giọng ${meta.id}: đoạn mẫu ${meta.ref.durS}s từ giây ${meta.ref.startS} (file ${meta.source.durS}s). Đang chép lời + mã hoá + đọc câu nghe thử…`);
      const done = await C.finishClone(meta.id, { log });
      const v = S.cloneView(done);
      if (opt.json) out({ ...v, dir: S.cloneDir(meta.id) });
      else console.log(done?.status === 'ready' ? `Xong: ${v.id} "${v.name}"\nNghe thử: ${path.join(S.cloneDir(v.id), 'sample.wav')}\nDùng: node cli.mjs make --template <id> --content … --voice ${v.id}` : 'Lỗi: ' + (done?.error || 'không rõ'));
      process.exit(done?.status === 'ready' ? 0 : 1);
    } else if (cmd === 'voice-rename') {
      if (!pos[0] || !pos[1]) { usage(); process.exit(2); }
      const m = S.renameClone(pos[0], pos.slice(1).join(' '));
      console.log(`đã đổi tên ${m.id} → ${m.name}`);
    } else {
      if (!pos[0]) { usage(); process.exit(2); }
      S.deleteClone(pos[0]);
      console.log('đã xoá giọng ' + pos[0]);
    }
    process.exit(0);
  } else if (cmd === 'wrapped') {
    await wrappedCmd();
  } else if (cmd === 'run') {
    // Chạy trọn 1 job (sinh cảnh theo chế độ + render). MCP dùng lệnh này ở tiến trình tách riêng.
    if (!pos[0]) { usage(); process.exit(2); }
    const done = await runJob(pos[0], { force: true });
    if (opt.json) out(done); else console.log(`job: ${done.id}  trạng thái: ${done.status}${done.error ? '  lỗi: ' + done.error : ''}`);
    process.exit(done.status === 'error' ? 1 : 0);
  } else if (cmd === 'resume') {
    if (!pos[0]) { usage(); process.exit(2); }
    const { resumeJob } = await import('./generator/jobs.mjs');
    const done = await resumeJob(pos[0]);
    if (opt.json) out(done); else console.log(`job: ${done.id}  trạng thái: ${done.status}${done.error ? '  lỗi: ' + done.error : ''}`);
    process.exit(done.status === 'error' ? 1 : 0);
  } else if (cmd === 'estimate') {
    if (!opt.template || opt.template === true) { usage(); process.exit(2); }
    const { estimateJobs } = await import('./generator/estimate.mjs');
    const est = estimateJobs({ templateIds: String(opt.template), content: typeof opt.content === 'string' ? readContent(opt.content) : '', durationS: opt.duration === true ? undefined : opt.duration,
      aspect: typeof opt.ratio === 'string' ? opt.ratio : undefined, mode: typeof opt.mode === 'string' ? opt.mode : 'auto', model: typeof opt.model === 'string' ? opt.model : undefined,
      guidanceLang: typeof opt['guidance-lang'] === 'string' ? opt['guidance-lang'] : undefined });
    if (opt.json) out(est);
    else {
      for (const e of est.jobs || [est]) console.log(`${e.templateId}: ${e.summary}`);
      if (est.total) console.log('Tổng: ' + est.summary);
      if (est.queueAhead) console.log(`Đang có ${est.queueAhead} video chạy trước.`);
    }
  } else if (cmd === 'run-due') {
    const res = await runDue({ log: (l) => console.log(l) });
    if (opt.json) out(res); else if (!res.length) console.log('Không có job hẹn giờ nào tới giờ.'); else for (const r of res) console.log(`${r.id}  ${r.status}${r.error ? '  ' + r.error : ''}`);
    process.exit(res.some((r) => r.status === 'error') ? 1 : 0);
  } else if (cmd === 'list') {
    const jobs = listJobs();
    if (opt.json) out(jobs);
    else for (const j of jobs) console.log(`${j.id}  ${j.status.padEnd(13)} ${j.templateId}  ${j.content.slice(0, 50).replace(/\s+/g, ' ')}`);
  } else if (cmd === 'show') {
    const j = readJob(pos[0] || '');
    if (!j) { console.error('Không thấy job'); process.exit(1); }
    out({ ...j, paths: jobPaths(j.id), log: readLog(j.id, 40) });
  } else if (cmd === 'pack') {
    await packCmd();
  } else if (['learn', 'drafts', 'draft-show', 'draft-save', 'draft-rm'].includes(cmd)) {
    await learnCmd();
  } else if (cmd === 'edit-styles') {
    const { editStyles } = await import('./edit/jobs.mjs');
    const list = editStyles();
    if (opt.json) out(list);
    else for (const s of list) console.log(`${String(s.order).padStart(2)} ${s.id.padEnd(20)} ${(s.source === 'builtin' ? 'gốc' : s.source === 'local' ? 'tự tạo' : 'cộng đồng').padEnd(9)} ${s.thumb ? '▣' : '·'} ${s.target ? `${s.target} s` : '   -'}  ${s.name} · ${s.summary}`);
  } else if (['publish', 'publish-accounts', 'publish-status', 'publish-retry'].includes(cmd)) {
    await publishCmd();
  } else if (cmd === 'templates') {
    const { listTemplates } = await import('./packs/registry.mjs');
    const list = listTemplates().map((t) => ({ id: t.ref, name: t.name, category: t.category, genre: t.genre, technique: t.technique, difficulty: t.difficulty, guidance: t.hasGuidance, source: t.source, ...(t.also?.length ? { also: t.also } : {}), ...(t.packId ? { packId: t.packId } : {}), restricted: t.restricted }));
    const label = { builtin: 'Gốc', local: 'Tự tạo', pack: 'Cộng đồng' };
    if (opt.json) out(list);
    else for (const t of list) console.log(`${t.id} ${t.guidance ? '✓' : ' '} ${(label[t.source] || t.source).padEnd(9)} [${[t.category, ...(t.also || [])].join('+')}] ${t.name}`);
  } else usage();
} catch (e) {
  console.error('Lỗi: ' + e.message);
  process.exit(1);
}
