<p align="center">
  <a href="https://reels.lumtek.net"><img src="docs/img/readme/banner.jpg" alt="LumReels: gõ nội dung, chọn 1 mẫu phong cách, AI viết cảnh bằng code và xuất video dọc 9:16" width="100%"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>Tiếng Việt</b></p>

<p align="center">
  <a href="https://reels.lumtek.net"><img alt="Xem các mẫu" src="https://img.shields.io/badge/xem_m%E1%BA%ABu-reels.lumtek.net-ff4f6d?style=for-the-badge"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-a46bff?style=for-the-badge"></a>
  <img alt="Node 22+" src="https://img.shields.io/badge/node-22%2B-3c873a?style=for-the-badge&logo=node.js&logoColor=white">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-s%E1%BA%B5n_s%C3%A0ng-111?style=for-the-badge">
  <a href="https://x.com/lumtekvn"><img alt="Theo dõi @lumtekvn trên X" src="https://img.shields.io/badge/%40lumtekvn-000?style=for-the-badge&logo=x&logoColor=white"></a>
  <a href="https://zernio.link/nam-nguyen"><img alt="Đăng qua Zernio" src="https://img.shields.io/badge/publish-Powered_by_Zernio-111?style=for-the-badge"></a>
  <a href="https://pahadiji.github.io/star-catcher/r/lumtekvn/lumreels/"><img alt="Star Catcher" src="https://pahadiji.github.io/star-catcher/badge/lumtekvn/lumreels/trending.svg"></a>
</p>

<p align="center">
  <b>LumReels biến một đoạn chữ thành video theo một trong hơn 160 mẫu phong cách: AI viết bằng code một cảnh chuyển động mới cho nội dung của bạn rồi xuất MP4 (dọc 9:16, hoặc 16:9, 4:3, 3:4) có nhạc và giọng đọc.</b>
</p>

<p align="center">
  <img src="docs/img/readme/demo.webp" alt="6 video dựng bằng LumReels: hố đen, mười chất liệu, poster risograph, sa mạc xà cừ, game PS1, vệt sáng phơi sáng" width="100%">
  <br><sub>Hố đen giả định · Mười chất liệu · Poster risograph · Sa mạc xà cừ · Game 3D PS1 · Vệt sáng phơi sáng</sub>
</p>

**Vì sao chọn LumReels**

- **Nhạc không dính bản quyền.** 8 kiểu nhạc nền và ~30 tiếng động được tổng hợp ngay trên máy cho từng video: không mua bản quyền, không tải gì về.
- **Giọng đọc chạy trên máy.** Giọng tiếng Việt (VieNeu) và tiếng Anh (Kokoro) được đọc ngay trên máy, không qua dịch vụ đám mây; edge-tts (cần mạng) chỉ là dự phòng.
- **Cài một lệnh.** macOS / Linux một dòng lệnh, Windows bấm đúp một file.
- **Dùng được model chạy trên máy.** Ollama hoặc LM Studio viết cảnh thay cho API trả phí, bên cạnh Claude, OpenRouter, DeepSeek, Gemini.
- **Cắt video dài thành reels.** Thả podcast, livestream tới 4 giờ, nhận các đoạn đứng riêng được kèm điểm.
- **Chạy ngay trong agent lập trình.** Plugin cho Claude Code, Codex CLI, Gemini CLI: gõ `/lumreels:make-video` kèm một câu ([cách cài](#dùng-trong-agent-lập-trình)).

**Cài đặt**

- **macOS / Linux:** `curl -fsSL https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/unix/install.sh | bash` rồi gõ `lumreels`
- **Windows:** tải [`LumReels-Setup.zip`](https://github.com/lumtekvn/lumreels/releases/latest/download/LumReels-Setup.zip), giải nén, bấm đúp `LumReels-Setup.cmd`

Sau đó dán key Anthropic, hoặc dùng Claude Code hay model chạy trên máy, rồi làm video đầu tiên. Xem mọi mẫu có tiếng ở **[reels.lumtek.net](https://reels.lumtek.net)** · [Chi tiết cài đặt](#cài-đặt)

<p align="center">
  <br>
  <a href="https://zernio.link/nam-nguyen">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/partners/zernio-logo-white.svg">
      <img src="docs/img/partners/zernio-logo-primary.svg" alt="Zernio" height="32">
    </picture>
  </a>
  <br><br>
</p>

<p align="center">
  <b>Nhà tài trợ và đối tác đăng bài: Zernio.</b> Đăng video đã dựng từ tab <b>Đăng</b> lên TikTok, YouTube, Facebook, X và nền tảng khác. Bọn mình đã đăng thử cả bốn qua LumReels.<br>
  2 tài khoản kết nối đầu tiên miễn phí. Đăng lên X tính phí riêng theo từng lần gọi API, trừ vào số dư Zernio của bạn.<br>
  <sub>Zernio tài trợ LumReels. Link Zernio trong README này cũng là link giới thiệu (affiliate): Lumtek nhận hoa hồng nếu bạn trả phí qua link. Cách cài: <a href="#đăng-qua-zernio">Đăng qua Zernio</a>.</sub>
</p>

---

## Làm được gì

Không cắt ghép footage, không kho template kéo thả: AI đọc bản mô tả phong cách rồi **viết một cảnh HTML/SVG/WebGL mới** cho nội dung của bạn, tự xem ảnh xem thử, rồi render ra MP4 có nhạc, tiếng động và giọng đọc tiếng Việt hoặc tiếng Anh: mặc định dọc 9:16 (1080×1920), hoặc 16:9 (1920×1080), 4:3 (1440×1080), 3:4 (1080×1440).

|  |  |
|---|---|
| 🎬 **Hơn 160 mẫu phong cách** | Faceless, quảng cáo, đa phong cách, văn hoá Việt: shader vũ trụ, 3D low-poly, giấy cắt, pixel 8-bit, risograph, terminal… Mỗi mẫu là một file mô tả bằng chữ (màu, font, bố cục, nhịp theo giây), không kèm video gốc. |
| ✍️ **AI viết cảnh, không ghép template** | Claude viết cảnh mới cho từng nội dung, tự xem ảnh xem thử và sửa. Nút **Viết lại kịch bản** xếp chữ của bạn vào đúng ô của mẫu. |
| 🔊 **Âm thanh trọn gói** | 8 kiểu nhạc nền, ~30 tiếng động gắn theo chuyển động, giọng đọc tiếng Việt (VieNeu) và tiếng Anh (Kokoro), đều chạy trên máy, dự phòng edge-tts; chuẩn −14 LUFS. Đổi nhạc/giọng không phải dựng lại hình. |
| 🧩 **Nhiều mẫu một lần** | Bật **Chọn nhiều mẫu**, chọn tối đa 12 mẫu, gõ nội dung một lần: mỗi mẫu ra 1 video (cả `POST /api/jobs/batch`, `--template 009,045`, MCP `templateIds`). |
| 🤖 **Cho AI agent gọi thẳng** | MCP server, CLI và REST. Claude, Codex hay agent bất kỳ: tạo video, gửi cảnh, xem thử, render, hẹn giờ, chép MP4 ra Google Drive. |
| ⏱️ **3 giây tới 10 phút** | Gõ `90` hoặc `1:30`. Video dài tự chia cảnh, mỗi khung là hàm thuần theo thời gian nên render ổn định. |
| 🇻🇳 **Tiếng Việt chuẩn** | 25 họ font có dấu tiếng Việt, tự kiểm font thiếu dấu, chữ tràn khung, chữ quá nhỏ trước khi render. |
| ✂️ **Edit video bạn tự quay** (thử nghiệm) | Thả clip nói trước máy, chọn kiểu edit: LumReels chép lời (Whisper large-v3, tiếng Việt hoặc tiếng Anh), Claude cắt chỗ ngập ngừng, nói dở, nói lại, rồi thêm phụ đề theo từng chữ, **motion graphics chèn đúng lúc bạn nói** (chọn từ lời chép, không cần gọi AI: con số thành số chạy, "thứ nhất… thứ hai…" thành checklist, tên riêng thành thanh tên, từ khoá thành nhãn; mặc định bật với kiểu edit có đồ hoạ và chỉ dùng loại kiểu đó cho phép, `--motion on` để bật cả kiểu không có đồ hoạ; xem trước và tắt từng cái trong Studio), zoom nhấn, reframe 9:16 theo mặt, nhạc của bạn tự hạ khi nói, tiếng động, chuẩn −14 LUFS. Sửa bằng lời ("bỏ 3 giây đầu", "zoom ít lại") mà không phân tích lại. Cài một lần: `node edit/setup.mjs` (Python 3.10–3.12, ~6 GB gồm model giọng). Tab trên giao diện, `node cli.mjs edit [--lang en] [--motion auto|on|off]`, REST `/api/edits`, MCP `edit_video`. |
| 🎞️ **Cắt clip dài thành reels** (beta) | Dán đường dẫn file hoặc link YouTube (yt-dlp, chỉ video bạn có quyền dùng) của podcast, livestream tới 4 giờ: LumReels chép lời theo khối 5 phút (ngắt giữa chừng chạy tiếp được), Claude chọn các đoạn đứng riêng được, chấm điểm 0–100 và nói lý do. Duyệt, chỉnh mép, chọn kiểu từng đoạn rồi dựng thành reel 9:16 sửa tiếp được trong Studio, hoặc để nó tự dựng N đoạn điểm cao nhất. Tab giao diện, `node cli.mjs long`, REST `/api/longs`, MCP `cut_long_video`. |
| 🎥 **B-roll** (beta) | Trong Edit, LumReels đọc lời bạn nói rồi gợi ý cảnh chèn hợp ý: cảnh miễn phí từ Pexels, Pixabay (khoá miễn phí của bạn), clip tự quay trong **Kho cảnh của tôi** (đặt nhãn, nói đúng nhãn là app chèn), hoặc một đoạn YouTube chọn ngay trong app (tìm theo từ khoá, mặc định chỉ video CC, xem rồi đặt điểm đầu/cuối, tối đa 60 giây). Hoặc tích tối đa 5 clip ở **Cho AI xem** rồi bấm **AI chọn đoạn**: AI xem clip và đề xuất đoạn 2–6 giây nào hợp chỗ nào trong lời bạn nói, kèm lý do; nhận từng đoạn hoặc tất cả. Studio có hàng B-roll riêng trên timeline. CLI `broll-lib`, MCP `add_broll`. |
| 🪄 **Cú AI, tự mang key** (beta) | Dưới video đã dựng, mở **Cú AI**: dán khoá OpenRouter, chọn clip AI hoặc ảnh AI, model và 1–3 cú. LumReels chụp đúng khung cảnh code làm khung đầu nên cú AI nối tiếp cảnh chứ không lạc tông như cảnh stock. Giá hiện trước (lấy từ OpenRouter theo model, vd. 2 × 4 giây × $0.03/giây = $0.24), bấm xác nhận mới chạy; có trần chi mỗi video (mặc định $1). Kết quả là `ai.mp4` nằm cạnh bản gốc (bản gốc giữ nguyên). Khoá chỉ lưu trên máy và chỉ gửi tới openrouter.ai. REST `/api/jobs/<id>/ai-shots`. |
| 🎁 **Claude Code Wrapped** | Năm của bạn với Claude Code thành 1 reel dọc: số lời nhắn, phiên, ngày code, chuỗi ngày dài nhất, giờ vàng, dự án và tool dùng nhiều nhất, model ruột, token, đọc từ log Claude Code ngay trên máy (`~/.claude/projects`). Không dùng AI, không gửi gì lên mạng, không đưa nội dung tin nhắn hay đường dẫn đầy đủ lên video; xem trước số liệu, bỏ chọn mục nào không muốn khoe, hoặc ẩn tên dự án. Nút **Wrapped** trên thanh trên, `node cli.mjs wrapped`, MCP `make_wrapped`. |

## Video bán hàng cho người Việt

Tab **Video bán hàng** (hoặc tool MCP `make_seller_video`, `seller_check`): thả ảnh hoặc clip sản phẩm thật, chọn mẫu (giới thiệu, giá/khuyến mãi, so sánh, review khách), ra video dọc 9:16 có giọng Việt luôn nói tên sản phẩm. Ô phiên âm đổi cách đọc tên, chữ trên màn giữ tên thật; giá được đọc thành chữ. Cảnh dựng bằng code nên không tốn tiền AI, ảnh sản phẩm giữ nguyên.

Trước khi xuất, bộ soát cảnh báo (không chặn) các chữ TikTok Shop / Shopee hay gỡ ("rẻ nhất", "cam kết 100%", nói công dụng chữa bệnh cho thực phẩm, thực phẩm chức năng…), video toàn ảnh tĩnh, thời lượng, tỉ lệ. Luật nằm trong `generator/vn-seller-rules.json`, mỗi luật ghi nguồn. Video có thành phần AI (giọng AI, giọng nhân bản, ảnh AI) thì tự bật dòng chữ "Nội dung có sử dụng AI" (Nghị định 142/2026/NĐ-CP, Điều 18). Gợi ý tham khảo, chưa phải tư vấn pháp lý.

## Thư viện mẫu

<p align="center">
  <a href="https://reels.lumtek.net"><img src="docs/img/readme/mau.jpg" alt="Lưới mẫu phong cách của LumReels" width="100%"></a>
  <br><sub>Mẫu nào cũng đã dựng thử bằng chính LumReels. Bấm để xem video có tiếng trên <a href="https://reels.lumtek.net">reels.lumtek.net</a>.</sub>
</p>

### Chia sẻ và remix style

- **Mã style.** Video dựng xong có nút **Mã style**, cho một mã ngắn như `LR1~045~30~16x9~chill`. Dán mã vào **Dán mã style** là mở đúng mẫu, thời lượng, khung, nhạc, giọng. Mã không bao giờ chứa nội dung, giọng nhân bản hay khoá của bạn.
- **Remix video này** đưa cấu hình của một video đã dựng về lại form, bạn chỉ cần gõ nội dung mới.
- **Style Hub.** Gói cộng đồng nằm ở [`packs/community/`](packs/community/), hiện trong app ở nút **Style Hub**. Bạn đọc hết phần xem trước rồi mới cài, và mẫu cộng đồng luôn chạy chế độ khoá. Nộp gói bằng pull request: [CONTRIBUTING.md](CONTRIBUTING.md#nộp-style-lên-style-hub-tiếng-việt).
- **Dòng "Made with LumReels"** trong chú thích mặc định tắt. Muốn thì bật trong cửa sổ Mã style; không bao giờ đóng dấu lên hình.

## Cài đặt

### macOS / Linux: một lệnh

```bash
curl -fsSL https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/unix/install.sh | bash
lumreels        # bật app và mở http://127.0.0.1:4400
```

1. Bộ cài kiểm **Node 22+**, **ffmpeg**, **Chrome hoặc Chromium** và **git**. Trên macOS, thứ còn thiếu được cài qua Homebrew nếu máy đã có (bộ cài không tự cài Homebrew; không có thì nó in lệnh cài từng thứ). Trên Linux dùng `apt`, `dnf` hoặc `pacman`: in đúng lệnh `sudo` sẽ chạy và chỉ chạy khi bạn trả lời `y`.
2. Clone LumReels vào `~/.lumreels/app` ở **tag phát hành mới nhất** (`v*`), chạy `npm install`, tạo lệnh `lumreels` trong `~/.local/bin`. Bộ cài không sửa file cấu hình shell: nếu `~/.local/bin` chưa có trong `PATH`, nó in dòng cần thêm.
3. Lần đầu mở, màn **Kiểm tra máy** hiện ra: dán khoá Anthropic hoặc đăng nhập Claude Code, rồi bấm **Làm video đầu tiên**.

- Chỉ kiểm, không đổi gì: `curl -fsSL …/install.sh | bash -s -- --dry-run`. Muốn đọc trước: `curl -fsSLO https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/unix/install.sh`, đọc `install.sh`, rồi `bash install.sh`.
- Tuỳ chọn: `--ref v0.6.0` (tag, commit hoặc nhánh), `--dir <thư mục>` (hoặc `LUMREELS_INSTALL_DIR`), `--bin <thư mục>`, `--yes` (không hỏi trước khi `sudo`), `--no-deps` (chỉ báo thứ còn thiếu).
- Chạy lại an toàn, và đó cũng là cách cập nhật. `lumreels update` làm y vậy từ bản đã cài, khi bản đó đã có `install/unix/install.sh` (các bản phát hành sau v0.6.0; đang ở v0.6.0 thì chạy lại lệnh một dòng). Bản clone bạn đã chuyển sang nhánh riêng thì giữ nguyên nhánh đó. Log: `~/.lumreels/install.log`.
- Linux: nhiều bản phân phối có Node cũ hơn 22. Bộ cài chỉ lấy gói `nodejs` của distro khi gói đó từ 22 trở lên; không thì chỉ bạn sang [nodejs.org](https://nodejs.org/en/download) hoặc `nvm install 22`. Chrome nằm chỗ lạ: `export CHROME_PATH=/đường/dẫn/chrome`.
- `lumreels <lệnh>` chạy CLI, ví dụ `lumreels templates` hay `lumreels make --template 009 --content "…"`.
- Gỡ: chuyển video muốn giữ ra khỏi `~/.lumreels/app/jobs`, rồi `rm -rf ~/.lumreels/app ~/.local/bin/lumreels`. Khoá và giọng đọc nằm trong `~/.lumreels`, còn đó tới khi bạn xoá thư mục này.

### Windows: một file, bấm đúp

1. Tải [`LumReels-Setup.zip`](https://github.com/lumtekvn/lumreels/releases/latest/download/LumReels-Setup.zip) ở [bản phát hành mới nhất](https://github.com/lumtekvn/lumreels/releases/latest), giải nén, rồi bấm đúp `LumReels-Setup.cmd` bên trong.
2. Bộ cài tự kiểm và cài thứ còn thiếu qua `winget`: **Node 22+**, **ffmpeg**, **Google Chrome**, **Git** (thứ đã có thì bỏ qua), tải LumReels vào `%LOCALAPPDATA%\LumReels\app`, chạy `npm install`, tạo shortcut **LumReels** ở Desktop và Start Menu rồi mở app.
3. Lần đầu mở, màn **Kiểm tra máy** hiện ra: dán khoá Anthropic hoặc đăng nhập Claude Code, rồi bấm **Làm video đầu tiên**.

Hoặc dán 1 lệnh vào PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -c "irm https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/windows/install.ps1 | iex"
```

- Không cần quyền admin khi gói có bản cho riêng người dùng (`winget --scope user`); Node và Chrome có thể hỏi quyền admin một lần.
- Bộ cài lấy **tag phát hành mới nhất** (`v*`); repo chưa có tag thì dùng `main` và in cảnh báo. Ghim bản khác: `-Ref v0.2.0` (tag, commit hoặc nhánh).
- Chạy lại an toàn: bản đã cài thì chỉ cập nhật về đúng `-Ref` + `npm install`. Chỉ kiểm, không cài gì: `LumReels-Setup.cmd -DryRun`.
- Log: `%LOCALAPPDATA%\LumReels\install.log`. Máy chưa có `winget`: cài **App Installer** từ Microsoft Store rồi chạy lại.
- Gỡ: `powershell -ExecutionPolicy Bypass -File "%LOCALAPPDATA%\LumReels\app\install\windows\uninstall.ps1"`. Video đã dựng được chuyển sang `~/.lumreels/backup-…`; khoá và giọng trong `~/.lumreels` giữ nguyên, thêm `-Purge` để xoá cả.

**Phần mềm diệt virus cảnh báo.** Vài phần mềm diệt virus (Kaspersky báo `HEUR:Trojan.BAT.Alien.gen`) chặn script cài đặt theo mẫu câu lệnh chứ không theo việc script làm. Các file làm gì: `LumReels-Setup.cmd` chỉ chạy `install.ps1` cùng thư mục (không tải gì); `install.ps1` cài Node, ffmpeg, Chrome, Git qua `winget`, clone repo này rồi `npm install`; `start.cmd` mở cửa sổ PowerShell thu nhỏ để bật server trên máy ở cổng 4400 rồi mở trình duyệt. `-ExecutionPolicy Bypass` chỉ áp cho đúng tiến trình đó, không đổi cấu hình máy. Mọi script đều là chữ thường: đọc trước khi chạy, và so file zip với mã SHA-256 trong ghi chú phát hành.

**Cho người phát hành (dev):** bộ cài chỉ thấy bản mới khi có tag `v*` trên GitHub. Phát hành: cập nhật `version` trong `package.json`, commit lên `main`, rồi
`git tag -a v0.2.0 -m "LumReels 0.2.0" && git push origin v0.2.0`. Sau đó gắn `LumReels-Setup.zip` (tạo bằng `node install/windows/make-setup-zip.mjs`) vào bản phát hành và dán mã SHA-256 vào ghi chú. Tag theo dạng `vX.Y.Z` (bộ cài sắp theo số phiên bản, `v0.10.0` mới hơn `v0.9.0`).

### Cài thủ công (mọi hệ điều hành)

Cần **Node 22+**, **ffmpeg** và **Google Chrome**.

```bash
git clone https://github.com/lumtekvn/lumreels.git
cd lumreels
npm install      # tự chép three/gsap và 25 họ font tiếng Việt
npm start        # mở http://127.0.0.1:4400
```

`npm start` kiểm bản mới trên GitHub trước và hỏi có cập nhật không (`git pull`, tự `npm install` nếu thư viện đổi). Giao diện cũng hiện thông báo khi có bản mới. Bỏ qua: `LUMREELS_SKIP_UPDATE=1`; tự đồng ý: `LUMREELS_AUTO_UPDATE=1`.

Chọn mẫu → gõ nội dung → chọn thời lượng, nhạc, giọng → **Tạo video**. Giao diện có tiếng Việt và tiếng Anh: tự theo ngôn ngữ trình duyệt, đổi bằng nút **VI / EN** ở góc trên bên phải.

<p align="center"><img src="docs/img/ui-luoi-mau.png" alt="Giao diện LumReels: lưới mẫu bên trái, nội dung, thời lượng và âm thanh bên phải" width="88%"></p>

**AI nào dựng cảnh?** LumReels tự chọn theo thứ tự:

1. `api`: có khoá Anthropic (xem dưới).
2. `claude`: máy có [Claude Code](https://claude.com/claude-code) đã đăng nhập (`claude auth login`).
3. `agent`: không có cả hai thì job dừng chờ, agent bên ngoài viết cảnh qua MCP/REST rồi render.

Khoá Anthropic sai hoặc bị thu hồi (lỗi 401/403) mà máy có Claude Code thì job ở chế độ *Tự động* tự chuyển sang Claude Code; không có thì job báo lỗi kèm cách sửa.

**Khoá Anthropic.** Dán khoá trong app: nút **Kiểm tra máy** → ô *Dán khoá Anthropic* → **Lưu và kiểm tra** (app gọi `GET /v1/models`, không tốn token, báo khoá hợp lệ hay không). Khoá lưu ở `~/.lumreels/credentials.json` (đổi thư mục bằng `LUMREELS_HOME`), chỉ tài khoản của bạn đọc được (Windows: `icacls`, macOS/Linux: `chmod 600`), không ghi vào `.env` của repo, không hiện ra log hay giao diện (chỉ 4 ký tự cuối). Khi có nhiều nguồn, LumReels dùng theo thứ tự:

1. khoá nhập trong app (`~/.lumreels/credentials.json`);
2. biến môi trường `ANTHROPIC_API_KEY` của tiến trình;
3. `ANTHROPIC_API_KEY` trong file `.env` ở thư mục LumReels.

Bấm **Xoá khoá trong app** thì quay về khoá ở mục 2 hoặc 3 (nếu có). Đổi khoá trong app có hiệu lực ngay, không cần khởi động lại.

**Nhà cung cấp AI khác (tuỳ chọn).** Engine `api` cũng có thể đi qua nhà cung cấp bên thứ 3: **Kiểm tra máy** → mục *Nhà cung cấp AI (API)* → chọn **OpenRouter**, **DeepSeek**, **Gemini**, **Ollama** hoặc **LM Studio** (hai cái sau chạy trên máy này), hoặc **Tuỳ chỉnh** (API bất kỳ tương thích OpenAI `/chat/completions` hoặc tương thích Anthropic `/v1/messages`). Điền Base URL (đã điền sẵn theo tài liệu từng nhà), khoá API, tên model cho dựng cảnh / soát / viết lại kịch bản (gõ tự do; soát và viết lại để trống thì dùng model dựng cảnh), bấm **Thử kết nối** (gửi 1 yêu cầu rất ngắn, báo rõ lỗi 401, sai đường dẫn 404, sai tên model, quá giờ) rồi **Lưu và dùng**.

- Mỗi nhà cung cấp một khoá, lưu cùng file `~/.lumreels/credentials.json`, cùng cách khoá quyền, chỉ hiện 4 ký tự cuối. Khoá gắn với máy chủ lúc lưu: đổi Base URL sang máy chủ khác thì khoá cũ bị bỏ, không gửi sang máy chủ mới.
- Base URL phải là `https://`; `http://` chỉ cho `localhost` / `127.0.0.1`.
- Chi phí: nhập giá $ / 1 triệu token vào/ra nếu muốn theo dõi; không nhập thì chi phí hiện "không rõ" (không lấy giá Anthropic đoán). Ô chọn model Opus/Sonnet/Haiku chỉ áp cho Anthropic.
- Model chỉ đọc chữ (DeepSeek, phần lớn model local): bỏ tick *Model nhận ảnh*, app sẽ không gửi ảnh mẫu.
- Cài trong app thắng `.env`: `LLM_PROVIDER`, `LLM_KIND`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_GEN_MODEL`, `LLM_REVIEW_MODEL`, `LLM_REWRITE_MODEL`, `LLM_PRICE_IN`, `LLM_PRICE_OUT`, `LLM_VISION`, `LLM_MAX_TOKENS` (xem `.env.example`).
- Engine **Claude Code** giữ nguyên, luôn dùng tài khoản Claude của bạn. LumReels cố ý không truyền `ANTHROPIC_BASE_URL` của bên thứ 3 cho Claude Code, vì như vậy sẽ gửi token đăng nhập Claude của bạn sang nhà cung cấp đó.

**Kiểm tra máy** (`GET /api/doctor`) liệt kê Node, ffmpeg, Chrome, ổ đĩa trống, AI dựng cảnh (bắt buộc) và khoá API, Claude Code, giọng đọc, Git, Ollama (tuỳ chọn), mỗi mục có cách sửa. Màn này tự hiện khi máy còn thiếu cả công cụ dựng (Node, ffmpeg, Chrome, ổ đĩa).

**Video đầu tiên 0 đồng.** Chỉ cần đủ công cụ dựng, không cần AI hay khoá, app hiện thẻ **Làm video đầu tiên** (và nút **Video 0 đồng** trên thanh trên) với các cảnh dựng sẵn: truyện tin nhắn, màn hình terminal, áp phích Bauhaus. Chọn cảnh, sửa tiêu đề, tối đa 4 dòng và câu chốt, khoảng 1 phút là có video dọc 9:16 dài 10 giây, có nhạc và tiếng động. Từ dòng lệnh: `node cli.mjs starters`, rồi `node cli.mjs make --starter chat --title "Minh" --lines "Tối nay quay video không?|Quay chứ, mà chưa có ý tưởng" --cta "Gõ chữ là có video, 0 đồng"`; từ agent: tool MCP `make_video_free`.

**AI miễn phí.** Muốn AI viết cảnh mới mà không trả tiền, Kiểm tra máy bày 3 đường cạnh nhau: Claude Code (gói Claude Pro/Max), khoá Anthropic (trả theo lượt), hoặc miễn phí: **Ollama** trên máy (tự dò `localhost:11434`, chọn model đã cài) hay model `:free` của **OpenRouter** (khoá miễn phí, khoảng 50 lượt/ngày). Model miễn phí viết cảnh yếu hơn Claude; cảnh lỗi thì bấm dựng lại hoặc dùng cảnh dựng sẵn.

**Giọng đọc** là tuỳ chọn: `pip install vieneu` (tiếng Việt), `pip install kokoro soundfile` (tiếng Anh), đều chạy trên máy; `pip install edge-tts` để dự phòng qua mạng. Không muốn cài Python hoặc máy yếu: [tạo khoá VieNeu API](https://www.vieneu.io/#/developer?create=live) rồi dán ở Kiểm tra máy → Giọng đọc (hoặc đặt `VIENEU_API_KEY`) để có thêm giọng Việt đọc qua mạng (`vnapi:<id>`); VieNeu tính tiền theo ký tự, và chỉ khi bạn chọn các giọng này (xem [tài liệu](https://docs.vieneu.io/vi/docs/cloud-api/quickstart), [vieneu.io](https://www.vieneu.io/)). Nhạc và tiếng động không cần cài gì thêm.

## Thử với agent của bạn

### Dùng trong agent lập trình

Cài LumReels trước ([Cài đặt](#cài-đặt)), rồi thêm plugin. Plugin gồm skill `make-video` (dạy agent chọn mẫu, viết cảnh, xem ảnh xem thử rồi render) và MCP server của LumReels, tự tìm bản cài (`%LOCALAPPDATA%\LumReels\app`, `~/.lumreels/app`, hoặc thư mục trong `LUMREELS_DIR`).

**Claude Code**

```
/plugin marketplace add lumtekvn/lumreels
/plugin install lumreels@lumreels
```

Rồi nói bình thường, hoặc gọi skill: `/lumreels:make-video reel 15 giây: 3 thói quen giúp tiết kiệm 5 triệu mỗi tháng`.

**Codex CLI**

```bash
codex plugin marketplace add lumtekvn/lumreels
codex plugin add lumreels@lumreels
```

**Gemini CLI**

```bash
gemini extensions install https://github.com/lumtekvn/lumreels
```

**Agent khác đọc được Agent Skills** (Cursor, OpenCode, GitHub Copilot…): `npx skills add lumtekvn/lumreels` chỉ cài skill; MCP server thêm theo cách bên dưới.

Đã thêm `lumreels` bằng `claude mcp add` từ trước? Gỡ đi (`claude mcp remove lumreels`) sau khi cài plugin để tool không bị liệt kê hai lần.

### Tự thêm MCP server

LumReels có sẵn MCP server (stdio) ở `mcp/server.mjs`. Cài bằng bộ cài macOS/Linux thì file nằm ở `~/.lumreels/app/mcp/server.mjs`, bộ cài Windows thì ở `%LOCALAPPDATA%\LumReels\app\mcp\server.mjs`; cài tay thì nằm trong thư mục bạn đã clone.

**Claude Code**

```bash
claude mcp add --scope user lumreels -- node /đường/dẫn/lumreels/mcp/server.mjs
claude mcp list    # thấy lumreels Connected là xong
```

**Codex CLI**

```bash
codex mcp add lumreels -- node /đường/dẫn/lumreels/mcp/server.mjs
```

hoặc tự thêm vào `~/.codex/config.toml`:

```toml
[mcp_servers.lumreels]
command = "node"
args = ["/đường/dẫn/lumreels/mcp/server.mjs"]
startup_timeout_sec = 30
tool_timeout_sec = 180
```

**Claude Desktop hoặc MCP client khác**

```jsonc
// claude_desktop_config.json, .mcp.json, hay cấu hình MCP của agent bất kỳ
{
  "mcpServers": {
    "lumreels": { "command": "node", "args": ["/đường/dẫn/lumreels/mcp/server.mjs"] }
  }
}
```

Agent có các tool `list_templates`, `rewrite_script`, `create_video`, `submit_scene`, `preview_job`, `render_job`, `set_audio`… Ví dụ nhờ agent: *"Mỗi sáng 7h lấy tin mới, dựng video mẫu 009 dài 30 giây rồi để vào Drive."*

```bash
node cli.mjs make --template 009 --content nd.txt --duration 30 --at 2026-12-01T07:00
node cli.mjs make --template 009 --content nd.txt --ratio 16:9   # 9:16 (mặc định) · 16:9 · 4:3 · 3:4
```

Hướng dẫn có hình từng bước: **[docs/HUONG-DAN-KET-NOI-AGENT.md](docs/HUONG-DAN-KET-NOI-AGENT.md)**.

## Video ra mắt từ repo, và video cho mỗi bản phát hành

Dán link repo GitHub, trang web hoặc file README, LumReels viết sẵn nội dung video: tên, mô tả, số sao, tính năng, lệnh cài, một đoạn code và tối đa 2 ảnh trong README. Trong app, mở mục **Làm video từ link repo, trang web hoặc README** ngay trên ô nội dung. Chữ lấy từ web được coi là dữ liệu: đề cho AI bọc riêng phần này và job chạy ở chế độ khoá.

```bash
node cli.mjs launch-video https://github.com/owner/repo            # video ra mắt, 20 giây, 16:9
node cli.mjs launch-video owner/repo --release v1.2.0               # "có gì mới" từ release notes
node cli.mjs launch-video . --brief-only                            # thư mục dự án này, chỉ in nội dung
```

Agent: tool MCP `make_launch_video` (*"làm video ra mắt cho repo này"*).

**GitHub Action:** mỗi bản phát hành có một video, tự đính vào release. Chép [`docs/examples/lumreels-release-video.yml`](docs/examples/lumreels-release-video.yml) vào `.github/workflows/` rồi tự thêm `ANTHROPIC_API_KEY` của bạn vào secret của repo (các tuỳ chọn: [`action/action.yml`](action/action.yml)).

## Đăng qua Zernio

Đăng video đã dựng lên TikTok, Instagram Reels, YouTube Shorts và nền tảng khác qua [Zernio](https://zernio.link/nam-nguyen) (nhà tài trợ và đối tác đăng bài; 2 tài khoản kết nối đầu tiên miễn phí; đây là link giới thiệu, Lumtek nhận hoa hồng nếu bạn trả phí).

1. [Tạo tài khoản Zernio](https://zernio.link/nam-nguyen), kết nối tài khoản mạng xã hội trên zernio.com, rồi tạo khoá API (Dashboard > API keys).
2. Trong app mở tab **Đăng**, dán khoá (`sk_…` hoặc khoá giới hạn quyền `zrk_…`), bấm *Lưu và kiểm khoá*. Khoá được kiểm trước, dùng được mới lưu: dán nhầm khoá hỏng không đè khoá đang chạy. Khoá nằm ở `~/.lumreels/credentials.json` (hoặc đặt biến `ZERNIO_API_KEY`).
3. Chọn video, tick tài khoản, với TikTok tự chọn ai được xem (không có sẵn, theo luật TikTok) và có cho bình luận, Duet, Stitch không, sửa chú thích (điền sẵn từ kịch bản), đăng ngay hoặc hẹn giờ, bấm **Đăng**. Gửi xong form tự xoá; bấm Đăng 2 lần cùng nội dung thì trả lại bài cũ, không đăng lần 2. Mỗi nền tảng hiện: đang đăng / đã đăng + link / lỗi + cách sửa. Thẻ video đã dựng cũng có nút **Đăng**.
4. **Viết bằng AI**: cạnh ô chú thích, 1 lần bấm là AI viết chú thích ngắn cùng ngôn ngữ với video + 3 đến 6 hashtag, dùng đúng AI LumReels đang dùng (nhà cung cấp chọn ở *Kiểm tra máy*, hoặc Claude Code). Chọn video mà ô hashtag trống thì tự điền hashtag, không ghi đè chú thích bạn đã sửa. Chưa cấu hình AI: tab báo rõ và có nút mở *Kiểm tra máy*.
5. **Dùng file video**: máy chưa dựng video nào, hoặc video làm ở chỗ khác? Bấm *Dùng file video* (dải video trống thì là nút *Chọn 1 file video trên máy*), chọn file `.mp4` hoặc `.mov` tối đa 1 GB. File được kiểm (đuôi, chữ ký file, ffprobe), lưu ở `~/.lumreels/publish-uploads/`, hiện trong dải video và đăng như video thường. Không cần khoá AI. CLI: `publish --file <đường dẫn>`; MCP: `publish_video` với `video: "file/<id>"` (xem `list_publish_videos`) hoặc `file` (đường dẫn tuyệt đối trong thư mục dữ liệu LumReels hoặc `OUTPUT_DIR`). Tiêu đề YouTube là dòng đầu chú thích nếu không đặt riêng.
6. **Tự động đăng** (mặc định tắt): bật công tắc trong tab Đăng, tick tài khoản, chọn *ngay* hoặc giờ cố định mỗi ngày, nhãn AI. Từ đó mỗi video dựng từ mẫu render xong (khi app đang chạy) được AI viết chú thích + hashtag rồi đăng. TikTok không bao giờ bị chọn hộ quyền riêng tư: video vào hộp nháp TikTok (Creator Inbox), bạn bấm đăng trong app TikTok. Mạng khác đăng thẳng. Mỗi video chỉ tự đăng 1 lần (render lại không đăng lần 2, thử lại dùng đúng chú thích cũ và cùng Idempotency-Key); lỗi hiện ở mục *Đã gửi* kèm nút Đăng lại. Cài đặt lưu ở `~/.lumreels/publish-auto.json`. Video dựng bằng CLI không tự đăng.

```bash
node cli.mjs publish-accounts
node cli.mjs publish <jobId> --platforms tiktok,youtube --hashtags "tien, meo" --consent --privacy SELF_ONLY --wait
node cli.mjs publish <jobId> --accounts <id> --at 2026-12-20T19:00     # hẹn giờ (giờ máy)
node cli.mjs publish --file ./clip.mp4 --platforms youtube --caption "Chào" --wait   # file .mp4/.mov bất kỳ trên máy
node cli.mjs publish-status <postId>
```

Tool MCP: `list_publish_accounts`, `list_publish_videos`, `publish_video`, `get_publish_status` (CLI và MCP trả lời tiếng Anh, trừ khi `LUMREELS_LANG`/`LANG` bắt đầu bằng `vi`). REST: `GET /api/publish/accounts`, `POST /api/publish/upload` (thân là byte file + `X-File-Name`), `POST /api/publish`, `GET /api/publish/posts/:id`, `POST /api/publish/caption` (AI viết chú thích + hashtag), `GET|POST /api/publish/auto` (cài đặt tự động đăng), `POST /api/publish/auto/run` (đăng lại 1 video tự đăng bị lỗi; chỉ cho video đang có dòng lỗi), `POST /api/publish/resend` (đăng lại bài kẹt "Không rõ" với đúng khoá chống trùng cũ). Chú thích AI vừa giới hạn ký tự nhỏ nhất của các tài khoản chọn (X 280, Bluesky 300, tính cả hashtag) và viết cùng ngôn ngữ với nội dung video. Đăng TikTok cần `--consent` (bạn đã xem lại video và đồng ý đăng) và `--privacy` (ai được xem, chọn 1 mức `publish-accounts` liệt kê cho tài khoản đó; `--comments`, `--duet`, `--stitch` tắt nếu không thêm). MCP: `tiktokPrivacy`. Giới hạn Zernio: 25 bài/giờ mỗi tài khoản; TikTok 15 video trong 24 giờ trượt (quá thì Zernio giữ bài, tự đăng khi có chỗ). Thử tab khi chưa có khoá: `LUMREELS_ZERNIO_MOCK=1 npm start` (Zernio giả, không đăng thật; thêm `LUMREELS_CAPTION_MOCK=1` để AI viết chú thích giả).

## Cách hoạt động

```
nội dung + mẫu ──► PROMPT (guidance của mẫu + luật viết cảnh)
                    │
                    ▼
           AI viết scene/index.html ──► xem thử 16 khung + kiểm font ──► AI tự sửa
                    │
                    ▼
     HyperFrames (Chrome headless) render 1080×1920 (hoặc 16:9 · 4:3 · 3:4) 30fps ──► trộn nhạc · tiếng động · giọng ──► out.mp4
```

Mỗi cảnh là một trang HTML khai báo `VideoScene.define({ duration, render(t) })`: khung hình là hàm thuần theo `t`, nên dùng được DOM, SVG, Canvas, shader WebGL và Three.js mà vẫn render đúng từng khung.

### Biết trước tốn bao nhiêu, render hỏng thì làm tiếp

Trước khi bấm Dựng, form hiện video sẽ tốn bao nhiêu và mất bao lâu: token và tiền AI theo nhà cung cấp đang chọn (Claude API theo bảng giá, nhà khác theo giá bạn nhập, Ollama / LM Studio 0 đồng, Claude Code "trong gói"), cùng thời gian AI viết cảnh và render tính theo các video máy này đã dựng. CLI (`node cli.mjs estimate --template 009 --duration 60`) và MCP (`estimate_video`, kèm trong `create_video`) trả cùng số này.

Video dài được render theo đoạn, chia theo các cảnh AI đã viết. Đoạn nào hỏng thì nút **Làm tiếp** chỉ render lại đoạn đó và các đoạn sau, giữ đoạn đã xong, không gọi lại AI (CLI `node cli.mjs resume <jobId>`, MCP `resume_job`).

## Tài liệu

| | |
|---|---|
| [docs/CHI-TIET.md](docs/CHI-TIET.md) | Biến `.env`, luồng job, CLI/REST/MCP đầy đủ, cây thư mục, âm thanh, **thêm mẫu mới** |
| [docs/HUONG-DAN-KET-NOI-AGENT.md](docs/HUONG-DAN-KET-NOI-AGENT.md) | Nối Claude, ChatGPT/Codex, hẹn giờ, xuất Google Drive |
| [engine/AUTHORING.md](engine/AUTHORING.md) | Luật viết cảnh cho AI (hoặc cho người) |
| [templates/GUIDANCE-SPEC.md](templates/GUIDANCE-SPEC.md) | Khuôn 12 mục để mô tả một phong cách |

## Giấy phép

[MIT](LICENSE). Render bằng [HyperFrames](https://www.npmjs.com/package/hyperframes) (Apache-2.0); font OFL. Repo không kèm video tham chiếu: mẫu nào cũng chỉ là bản mô tả phong cách bằng chữ, mọi chữ trên video lấy từ nội dung của bạn. Giấy phép bên thứ ba (GSAP không phải MIT): [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<p align="center"><sub>Làm bởi Lumtek · Việt Nam · <a href="https://x.com/lumtekvn">X @lumtekvn</a></sub></p>
