// "Kiểm tra máy" + thẻ "Làm video đầu tiên".
// - Nút "Kiểm tra máy" trên thanh trên (chấm xanh/đỏ), mở hộp liệt kê từng mục: Đạt / Thiếu (bắt buộc) / Tuỳ chọn,
//   1 câu giải thích, cách sửa (lệnh copy được, link, hoặc ô nhập khoá Anthropic).
// - Tự mở khi lần đầu vào app mà thiếu mục bắt buộc (nhớ theo bộ mục thiếu, đóng rồi thì không tự mở lại cho cùng bộ đó).
// - Đủ mục bắt buộc mà chưa có video nào → thẻ "Làm video đầu tiên" trên danh sách video: 1 nút là dựng.
// API: /api/doctor, /api/doctor/key, /api/doctor/key/test (server/doctor.mjs). Chuỗi từ server chỉ vào textContent.
(() => {
  const I = window.I18N;
  I.extend({
    'dr.btn': 'Kiểm tra máy',
    'dr.title': 'Kiểm tra máy',
    'dr.refresh': 'Kiểm lại',
    'dr.close': 'Đóng',
    'dr.loading': 'Đang kiểm máy…',
    'dr.loadErr': 'Không gọi được LumReels. Tải lại trang, hoặc mở lại app.',
    'dr.sumOk': 'Máy đủ để dựng video.',
    'dr.sumMissing': (v) => `Còn ${v.n} mục bắt buộc chưa đạt. Sửa theo hướng dẫn bên dưới rồi bấm Kiểm lại.`,
    'dr.req': 'Bắt buộc',
    'dr.opt': 'Tuỳ chọn',
    'dr.st.ok': 'Đạt', 'dr.st.missing': 'Thiếu', 'dr.st.warn': 'Lưu ý', 'dr.st.off': 'Tuỳ chọn', 'dr.st.bad': 'Sai khoá',
    'dr.copy': 'Chép', 'dr.copied': 'Đã chép', 'dr.copyAria': 'Chép lệnh: {cmd}',
    'dr.open': 'Mở trang tải',
    'dr.runWin': 'Chạy trong PowerShell rồi mở lại app:',
    'dr.runNix': 'Chạy trong Terminal rồi mở lại app:',
    'dr.src.app': 'nhập trong app', 'dr.src.env': 'biến môi trường', 'dr.src.dotenv': 'file .env',
    'dr.node.n': 'Node.js', 'dr.node.ok': 'Chạy LumReels. Cần bản {min} trở lên.', 'dr.node.missing': 'Bản đang dùng cũ quá, cần {min} trở lên. Cài bản LTS rồi mở lại app.',
    'dr.ffmpeg.n': 'ffmpeg', 'dr.ffmpeg.ok': 'Ghép hình, nhạc và giọng thành MP4.', 'dr.ffmpeg.missing': 'Thiếu ffmpeg thì không xuất được MP4. Cài xong, tắt app rồi mở lại.',
    'dr.chrome.n': 'Google Chrome', 'dr.chrome.ok': 'Mở cảnh trong Chrome ẩn để chụp từng khung hình.', 'dr.chrome.missing': 'Thiếu Chrome thì không dựng được khung hình. Cài Chrome, hoặc đặt biến CHROME_PATH.', 'dr.chrome.warn': 'Đang dùng Microsoft Edge thay Chrome. Thường vẫn chạy; khung hình lỗi thì cài Chrome.',
    'dr.disk.n': 'Ổ đĩa trống', 'dr.disk.ok': 'Mỗi video cần khoảng 50–300 MB.', 'dr.disk.warn': 'Còn ít chỗ. Video dài có thể hết chỗ giữa chừng.', 'dr.disk.missing': 'Dưới {min} GB: dọn bớt file hoặc xoá video cũ trước khi dựng.',
    'dr.ai.n': 'AI dựng cảnh', 'dr.ai.ok.api': 'Dùng khoá Anthropic để viết cảnh.', 'dr.ai.ok.claude': 'Dùng Claude Code trên máy để viết cảnh.',
    'dr.ai.none': 'Để AI viết cảnh mới, chọn 1 trong 3 đường ở phần "AI viết cảnh" phía trên: Claude Code, khoá Anthropic, hoặc miễn phí (OpenRouter / Ollama). Chưa có AI vẫn làm được video từ cảnh dựng sẵn.',
    'dr.ai.key_invalid': 'Khoá Anthropic bị từ chối và chưa có Claude Code đăng nhập. Dán khoá mới ở mục dưới.',
    'dr.ai.claude_logged_out': 'Claude Code chưa đăng nhập. Chạy lệnh dưới, hoặc dán khoá Anthropic.',
    'dr.ai.claude_unknown': 'Chưa rõ Claude Code đã đăng nhập chưa (bản cũ hoặc lệnh kiểm lỗi). Chạy lệnh dưới để đăng nhập, hoặc dán khoá Anthropic.',
    'dr.apikey.n': 'Khoá Anthropic API', 'dr.apikey.off': 'Trả theo lượt dùng, dựng nhanh nhất. Không có khoá thì dùng Claude Code.',
    'dr.apikey.ok': 'Khoá {hint} hợp lệ ({src}).', 'dr.apikey.bad': 'Khoá {hint} ({src}) bị từ chối: sai, hết hạn hoặc đã thu hồi.', 'dr.apikey.warn': 'Chưa kiểm được khoá {hint} ({src}): mất mạng hoặc máy chủ bận.',
    'dr.claude.n': 'Claude Code', 'dr.claude.off': 'Dùng gói Claude Pro/Max thay khoá API. Cài xong chạy claude auth login.', 'dr.claude.ok': 'Đã cài, đã đăng nhập.', 'dr.claude.okNoAuth': 'Đã cài.', 'dr.claude.warn': 'Đã cài nhưng chưa đăng nhập.', 'dr.claude.unknown': 'Đã cài, chưa rõ đã đăng nhập chưa. Chạy lệnh dưới để chắc chắn.',
    'dr.apikey.unsafe': 'Khoá {hint} hợp lệ nhưng file khoá CHƯA được khoá quyền: tài khoản khác trên máy có thể đọc được. Xoá khoá trong app và dùng biến môi trường, hoặc tự chỉnh quyền file ~/.lumreels/credentials.json.',
    'dr.key.unsafe': ' Lưu ý: không khoá được quyền file khoá, tài khoản khác trên máy có thể đọc được.',
    'dr.key.shape': 'Khoá không đúng dạng: dán nguyên khoá bắt đầu bằng sk-ant-, không có dấu cách.',
    'dr.voice.n': 'Giọng đọc', 'dr.voice.ok': 'Có giọng đọc chạy trên máy ({list}).', 'dr.voice.warn': 'Chỉ có edge-tts (cần mạng). Cài VieNeu để đọc tiếng Việt ngay trên máy.', 'dr.voice.off': 'Chưa có giọng đọc. Video vẫn có nhạc và tiếng động.',
    'dr.vn.label': 'Khoá VieNeu API (tuỳ chọn)', 'dr.vn.save': 'Lưu và kiểm tra', 'dr.vn.remove': 'Xoá khoá', 'dr.vn.on': 'Đang dùng khoá {hint}. Các giọng "VieNeu API" có trong ô Giọng đọc.', 'dr.vn.removed': 'Đã xoá khoá VieNeu.', 'dr.vn.get': 'Tạo khoá API', 'dr.vn.docs': 'Đọc tài liệu', 'dr.vn.docsUrl': 'https://docs.vieneu.io/vi/docs/cloud-api/quickstart', 'dr.vn.home': 'Trang chủ VieNeu',
    'dr.vn.note': 'Đọc trên máy chủ VieNeu nên không cần cài mô hình, máy yếu vẫn nhanh. Tính theo số ký tự vào tài khoản VieNeu của bạn, và chỉ khi bạn chọn giọng "VieNeu API": lúc đó lời đọc được gửi tới api.vieneu.io. Khoá chỉ lưu trên máy này.',
    'dr.git.n': 'Git', 'dr.git.ok': 'Để app tự cập nhật bản mới.', 'dr.git.off': 'Không có Git thì app không tự cập nhật được.',
    'dr.ollama.n': 'Ollama', 'dr.ollama.ok': 'Đang chạy. Dùng được làm AI viết cảnh miễn phí trên máy (chọn ở phần "AI viết cảnh").', 'dr.ollama.warn': 'Đã cài nhưng chưa chạy. Chạy lệnh dưới rồi bấm Kiểm lại.', 'dr.ollama.off': 'Không bắt buộc. Cài Ollama để AI viết cảnh miễn phí ngay trên máy (cần máy khá mạnh).',
    'dr.key.label': 'Dán khoá Anthropic', 'dr.key.ph': 'sk-ant-…', 'dr.key.save': 'Lưu và kiểm tra', 'dr.key.test': 'Kiểm tra khoá đang dùng', 'dr.key.remove': 'Xoá khoá trong app',
    'dr.key.where': 'Lấy khoá ở console.anthropic.com',
    'dr.key.note': 'Khoá chỉ lưu trên máy này (~/.lumreels/credentials.json, chỉ tài khoản của bạn đọc được) và chỉ gửi tới Anthropic. Khoá nhập ở đây được ưu tiên hơn khoá trong biến môi trường hoặc .env.',
    'dr.key.checking': 'Đang kiểm…', 'dr.key.empty': 'Dán khoá vào ô trước đã.',
    'dr.key.valid': 'Khoá {hint} hợp lệ, đã lưu.', 'dr.key.validTest': 'Khoá {hint} hợp lệ.',
    'dr.key.invalid': 'Khoá {hint} bị từ chối (401): sai hoặc đã thu hồi. Kiểm tra lại rồi dán lại.',
    'dr.key.forbidden': 'Khoá {hint} không có quyền (403). Kiểm tra quyền của khoá trên console.anthropic.com.',
    'dr.key.rate_limited': 'Khoá {hint} đúng nhưng đang bị giới hạn lượt gọi (429). Vẫn dùng được, thử lại sau ít phút.',
    'dr.key.network': 'Không kết nối được Anthropic. Khoá {hint} đã lưu, kiểm lại khi có mạng.',
    'dr.key.server': 'Máy chủ Anthropic đang lỗi. Khoá {hint} đã lưu, kiểm lại sau.',
    'dr.key.unknown': 'Chưa rõ kết quả (mã {status}).', 'dr.key.missing': 'Chưa có khoá nào.',
    'dr.key.removed': 'Đã xoá khoá trong app.', 'dr.key.nowUsing': ' Đang dùng khoá {hint} từ {src}.',
    'dr.first': 'Làm video đầu tiên', 'dr.done': 'Xong',
    'fv.badge': 'Bắt đầu ở đây', 'fv.h': 'Làm video đầu tiên',
    'fv.sub': 'Một nút bấm: mẫu nhẹ, nội dung có sẵn, video dọc {n} giây. Khoảng 3–6 phút là xong.',
    'fv.tplName': 'Bảng terminal xanh lãi kép', 'fv.tpl': 'Mẫu {id} · {name}', 'fv.ratio': 'Dọc 9:16', 'fv.dur': '{n} giây',
    'fv.contentH': 'Nội dung mẫu', 'fv.go': 'Dựng video đầu tiên', 'fv.edit': 'Sửa nội dung trước', 'fv.sending': 'Đang gửi…',
    'fv.started': 'Đã bắt đầu dựng. Video hiện ở danh sách bên dưới, khoảng 3–6 phút nữa xong.',
    'fv.err': 'Chưa dựng được: {msg}', 'fv.hide': 'Ẩn thẻ này',
    'dr.sumPart': 'Máy đã làm được video từ cảnh dựng sẵn (không AI, 0 đồng). Muốn AI viết cảnh mới: chọn 1 đường AI bên dưới.',
    'fv.stBadge': 'Bắt đầu ở đây · 0 đồng',
    'fv.stSub': 'Không cần AI, không cần khoá. Chọn cảnh, sửa chữ, khoảng 1 phút là có video {n} giây.',
    'fv.aiAlt': 'Hoặc để AI dựng mẫu {id} với nội dung mẫu (3–6 phút):', 'fv.aiGo': 'Để AI dựng',
    'fv.aiNone': 'Muốn AI viết cảnh mới cho nội dung của bạn?', 'fv.aiSetup': 'Chọn đường AI (có miễn phí)',
    'ap.h': 'AI viết cảnh: chọn 1 đường',
    'ap.on': 'Đang dùng được', 'ap.inUse': 'Đang chọn',
    'ap.claude.tag': 'Claude Pro/Max', 'ap.claude.n': 'Claude Code', 'ap.claude.d': 'Dùng gói Claude Pro/Max bạn đang có. Cảnh đẹp nhất.', 'ap.claude.cost': 'Gói Claude Pro từ 20 USD/tháng',
    'ap.key.tag': 'Trả theo lượt', 'ap.key.n': 'Khoá Anthropic', 'ap.key.d': 'Dán khoá API. Nhanh nhất, trả theo lượt dùng.', 'ap.key.cost': 'Khoảng 0,5 USD một cảnh 8 giây (đo nội bộ)', 'ap.key.go': 'Dán khoá',
    'ap.free.tag': 'Miễn phí', 'ap.free.n': 'OpenRouter hoặc Ollama', 'ap.free.d': 'Model miễn phí trên mạng, hoặc model chạy ngay trên máy bạn.', 'ap.free.cost': '0 đồng', 'ap.free.go': 'Thiết lập',
    'ap.free.h': 'AI miễn phí',
    'ap.free.warn': 'Model miễn phí viết cảnh yếu hơn Claude: cảnh có thể đơn giản hoặc lỗi, cứ bấm dựng lại. Cần video chắc chắn đẹp thì dùng cảnh dựng sẵn (nút Video 0 đồng).',
    'ap.ol.h': 'Ollama (chạy trên máy này)', 'ap.ol.loading': 'Đang dò Ollama ở localhost:11434…',
    'ap.ol.ready': 'Thấy Ollama {v} đang chạy, có {n} model.', 'ap.ol.model': 'Model', 'ap.ol.use': 'Dùng Ollama',
    'ap.ol.empty': 'Ollama đang chạy nhưng chưa có model nào. Tải một model rồi bấm Kiểm lại:',
    'ap.ol.off': 'Chưa thấy Ollama ở localhost:11434. Cài rồi mở Ollama, sau đó bấm Kiểm lại:',
    'ap.ol.note': 'Model nhỏ (dưới khoảng 14B) hay viết cảnh lỗi. Máy có GPU mạnh thì chọn model lớn, ưu tiên model chuyên viết code.',
    'ap.or.h': 'OpenRouter (model :free)', 'ap.or.key': 'Khoá OpenRouter', 'ap.or.keyPh': 'sk-or-…', 'ap.or.keyHas': 'đã lưu {hint}, để trống nếu không đổi',
    'ap.or.model': 'Model miễn phí', 'ap.or.modelPh': 'tên-model:free', 'ap.or.use': 'Dùng OpenRouter miễn phí',
    'ap.or.get': 'Tạo khoá miễn phí ở openrouter.ai/keys',
    'ap.or.note': 'Model :free giới hạn khoảng 50 lượt/ngày (1.000 lượt nếu tài khoản đã nạp từ 10 USD). Mỗi video dùng vài lượt.',
    'ap.or.noList': 'Không tải được danh sách model miễn phí ({e}). Gõ tên model có đuôi :free.',
    'ap.or.needKey': 'Dán khoá OpenRouter trước đã.', 'ap.needModel': 'Chọn hoặc gõ tên model.',
    'ap.saving': 'Đang lưu và thử kết nối…', 'ap.okUse': 'Đã chọn {label} · {model}.', 'ap.testOk': 'Thử kết nối được ({ms} ms).',
  }, {
    'dr.btn': 'System check',
    'dr.title': 'System check',
    'dr.refresh': 'Check again',
    'dr.close': 'Close',
    'dr.loading': 'Checking your computer…',
    'dr.loadErr': 'Could not reach LumReels. Reload the page or reopen the app.',
    'dr.sumOk': 'Your computer can build videos.',
    'dr.sumMissing': (v) => `${v.n} required item${v.n === 1 ? ' is' : 's are'} not ready. Follow the steps below, then click Check again.`,
    'dr.req': 'Required',
    'dr.opt': 'Optional',
    'dr.st.ok': 'OK', 'dr.st.missing': 'Missing', 'dr.st.warn': 'Check', 'dr.st.off': 'Optional', 'dr.st.bad': 'Invalid',
    'dr.copy': 'Copy', 'dr.copied': 'Copied', 'dr.copyAria': 'Copy command: {cmd}',
    'dr.open': 'Open download page',
    'dr.runWin': 'Run in PowerShell, then reopen the app:',
    'dr.runNix': 'Run in Terminal, then reopen the app:',
    'dr.src.app': 'set in the app', 'dr.src.env': 'environment variable', 'dr.src.dotenv': '.env file',
    'dr.node.n': 'Node.js', 'dr.node.ok': 'Runs LumReels. Needs version {min} or newer.', 'dr.node.missing': 'This version is too old, LumReels needs {min} or newer. Install the LTS build and reopen the app.',
    'dr.ffmpeg.n': 'ffmpeg', 'dr.ffmpeg.ok': 'Joins picture, music and voice into an MP4.', 'dr.ffmpeg.missing': 'Without ffmpeg there is no MP4 export. Install it, then close and reopen the app.',
    'dr.chrome.n': 'Google Chrome', 'dr.chrome.ok': 'Opens each scene in a hidden Chrome to capture every frame.', 'dr.chrome.missing': 'Without Chrome no frames can be rendered. Install Chrome or set CHROME_PATH.', 'dr.chrome.warn': 'Using Microsoft Edge instead of Chrome. Usually fine; install Chrome if frames break.',
    'dr.disk.n': 'Free disk space', 'dr.disk.ok': 'Each video needs about 50–300 MB.', 'dr.disk.warn': 'Running low. Long videos may run out of space halfway.', 'dr.disk.missing': 'Under {min} GB: free up space or delete old videos before building.',
    'dr.ai.n': 'AI scene writer', 'dr.ai.ok.api': 'Uses your Anthropic key to write scenes.', 'dr.ai.ok.claude': 'Uses Claude Code on this computer to write scenes.',
    'dr.ai.none': 'For AI to write new scenes, pick one of the 3 options under "AI scene writer" above: Claude Code, an Anthropic key, or free (OpenRouter / Ollama). Without AI you can still make videos from ready-made scenes.',
    'dr.ai.key_invalid': 'The Anthropic key was rejected and Claude Code is not signed in. Paste a new key below.',
    'dr.ai.claude_logged_out': 'Claude Code is not signed in. Run the command below, or paste an Anthropic key.',
    'dr.ai.claude_unknown': 'Not sure whether Claude Code is signed in (old version or the check failed). Run the command below to sign in, or paste an Anthropic key.',
    'dr.apikey.n': 'Anthropic API key', 'dr.apikey.off': 'Pay per use, fastest builds. Without a key, Claude Code is used.',
    'dr.apikey.ok': 'Key {hint} is valid ({src}).', 'dr.apikey.bad': 'Key {hint} ({src}) was rejected: wrong, expired or revoked.', 'dr.apikey.warn': 'Could not check key {hint} ({src}): offline or the server is busy.',
    'dr.claude.n': 'Claude Code', 'dr.claude.off': 'Use a Claude Pro/Max plan instead of an API key. After installing, run claude auth login.', 'dr.claude.ok': 'Installed and signed in.', 'dr.claude.okNoAuth': 'Installed.', 'dr.claude.warn': 'Installed but not signed in.', 'dr.claude.unknown': 'Installed; sign-in status unknown. Run the command below to make sure.',
    'dr.apikey.unsafe': 'Key {hint} is valid but the key file could NOT be locked down: other accounts on this computer may read it. Remove the key from the app and use an environment variable, or fix the permissions of ~/.lumreels/credentials.json yourself.',
    'dr.key.unsafe': ' Warning: the key file could not be locked down; other accounts on this computer may read it.',
    'dr.key.shape': 'That does not look like a key: paste the whole key starting with sk-ant-, no spaces.',
    'dr.voice.n': 'Voice-over', 'dr.voice.ok': 'Local voices available ({list}).', 'dr.voice.warn': 'Only edge-tts (needs internet). Install VieNeu for offline Vietnamese voices.', 'dr.voice.off': 'No voices yet. Videos still get music and sound effects.',
    'dr.vn.label': 'VieNeu API key (optional)', 'dr.vn.save': 'Save and check', 'dr.vn.remove': 'Remove key', 'dr.vn.on': 'Using key {hint}. "VieNeu API" voices are in the Voice list.', 'dr.vn.removed': 'VieNeu key removed.', 'dr.vn.get': 'Create an API key', 'dr.vn.docs': 'Read the docs', 'dr.vn.docsUrl': 'https://docs.vieneu.io/docs/cloud-api/quickstart', 'dr.vn.home': 'VieNeu website',
    'dr.vn.note': 'Vietnamese voices read on VieNeu servers: no model to install, quick on slow machines. Billed per character to your VieNeu account, and only when you pick a "VieNeu API" voice: the narration text is then sent to api.vieneu.io. The key stays on this computer.',
    'dr.git.n': 'Git', 'dr.git.ok': 'Lets the app update itself.', 'dr.git.off': 'Without Git the app cannot update itself.',
    'dr.ollama.n': 'Ollama', 'dr.ollama.ok': 'Running. Usable as a free, on-device AI scene writer (pick it under "AI scene writer").', 'dr.ollama.warn': 'Installed but not running. Run the command below, then click Check again.', 'dr.ollama.off': 'Optional. Install Ollama to have AI write scenes for free on this computer (needs a fairly strong machine).',
    'dr.key.label': 'Paste your Anthropic key', 'dr.key.ph': 'sk-ant-…', 'dr.key.save': 'Save and check', 'dr.key.test': 'Check current key', 'dr.key.remove': 'Remove key from app',
    'dr.key.where': 'Get a key at console.anthropic.com',
    'dr.key.note': 'The key stays on this computer (~/.lumreels/credentials.json, readable only by your account) and is only sent to Anthropic. A key set here wins over one in an environment variable or .env.',
    'dr.key.checking': 'Checking…', 'dr.key.empty': 'Paste a key into the box first.',
    'dr.key.valid': 'Key {hint} is valid and saved.', 'dr.key.validTest': 'Key {hint} is valid.',
    'dr.key.invalid': 'Key {hint} was rejected (401): wrong or revoked. Check it and paste again.',
    'dr.key.forbidden': 'Key {hint} lacks permission (403). Check the key on console.anthropic.com.',
    'dr.key.rate_limited': 'Key {hint} is fine but rate-limited right now (429). It still works; try again in a few minutes.',
    'dr.key.network': 'Could not reach Anthropic. Key {hint} is saved; check again when online.',
    'dr.key.server': 'Anthropic servers are having trouble. Key {hint} is saved; check again later.',
    'dr.key.unknown': 'Unclear result (code {status}).', 'dr.key.missing': 'No key yet.',
    'dr.key.removed': 'Key removed from the app.', 'dr.key.nowUsing': ' Now using key {hint} from the {src}.',
    'dr.first': 'Make your first video', 'dr.done': 'Done',
    'fv.badge': 'Start here', 'fv.h': 'Make your first video',
    'fv.sub': 'One click: a light template, ready-made text, a {n}-second vertical video. Done in about 3–6 minutes.',
    'fv.tplName': 'Green terminal compound-interest board', 'fv.tpl': 'Template {id} · {name}', 'fv.ratio': 'Vertical 9:16', 'fv.dur': '{n} seconds',
    'fv.contentH': 'Sample text', 'fv.go': 'Build my first video', 'fv.edit': 'Edit the text first', 'fv.sending': 'Sending…',
    'fv.started': 'Building now. The video appears in the list below in about 3–6 minutes.',
    'fv.err': 'Could not start: {msg}', 'fv.hide': 'Hide this card',
    'dr.sumPart': 'This computer can already make videos from ready-made scenes (no AI, $0). For AI-written scenes, pick an AI option below.',
    'fv.stBadge': 'Start here · $0',
    'fv.stSub': 'No AI, no key. Pick a scene, edit the text, and in about a minute you have a {n}-second video.',
    'fv.aiAlt': 'Or let AI build template {id} with sample text (3–6 minutes):', 'fv.aiGo': 'Let AI build it',
    'fv.aiNone': 'Want AI to write new scenes for your own content?', 'fv.aiSetup': 'Pick an AI option (free ones too)',
    'ap.h': 'AI scene writer: pick one',
    'ap.on': 'Ready', 'ap.inUse': 'Selected',
    'ap.claude.tag': 'Claude Pro/Max', 'ap.claude.n': 'Claude Code', 'ap.claude.d': 'Uses the Claude Pro/Max plan you already have. Best-looking scenes.', 'ap.claude.cost': 'Claude Pro from $20/month',
    'ap.key.tag': 'Pay per use', 'ap.key.n': 'Anthropic key', 'ap.key.d': 'Paste an API key. Fastest, pay per use.', 'ap.key.cost': 'About $0.50 per 8-second scene (internal test)', 'ap.key.go': 'Paste key',
    'ap.free.tag': 'Free', 'ap.free.n': 'OpenRouter or Ollama', 'ap.free.d': 'Free models online, or a model running on your own computer.', 'ap.free.cost': '$0', 'ap.free.go': 'Set up',
    'ap.free.h': 'Free AI',
    'ap.free.warn': 'Free models write weaker scenes than Claude: expect simpler scenes or the odd failure, just build again. For a video that surely looks good, use a ready-made scene ($0 video button).',
    'ap.ol.h': 'Ollama (on this computer)', 'ap.ol.loading': 'Looking for Ollama at localhost:11434…',
    'ap.ol.ready': 'Ollama {v} is running with {n} model(s).', 'ap.ol.model': 'Model', 'ap.ol.use': 'Use Ollama',
    'ap.ol.empty': 'Ollama is running but has no models. Pull one, then click Check again:',
    'ap.ol.off': 'No Ollama found at localhost:11434. Install and open Ollama, then click Check again:',
    'ap.ol.note': 'Small models (under ~14B) often write broken scenes. With a strong GPU pick a large model, ideally a coding model.',
    'ap.or.h': 'OpenRouter (:free models)', 'ap.or.key': 'OpenRouter key', 'ap.or.keyPh': 'sk-or-…', 'ap.or.keyHas': 'saved {hint}, leave empty to keep it',
    'ap.or.model': 'Free model', 'ap.or.modelPh': 'model-name:free', 'ap.or.use': 'Use OpenRouter for free',
    'ap.or.get': 'Get a free key at openrouter.ai/keys',
    'ap.or.note': ':free models are limited to about 50 requests a day (1,000 once the account has bought $10 of credit). Each video uses a few.',
    'ap.or.noList': 'Could not load the free model list ({e}). Type a model name ending in :free.',
    'ap.or.needKey': 'Paste your OpenRouter key first.', 'ap.needModel': 'Pick or type a model name.',
    'ap.saving': 'Saving and testing the connection…', 'ap.okUse': 'Now using {label} · {model}.', 'ap.testOk': 'Connection works ({ms} ms).',
  });
  const t = (k, v) => I.t(k, v);

  const IC = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v5M12 16.5v.5"/></svg>',
    dot: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/></svg>',
    pulse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l2-5 4 10 2-5h6"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  };
  const ST_ICON = { ok: IC.check, missing: IC.x, bad: IC.x, warn: IC.warn, off: IC.dot };

  /** h('div.a.b', {attr}, ...con) — chuỗi con thành textNode. */
  function h(tag, attrs = {}, ...kids) {
    const [name, ...cls] = tag.split('.');
    const el = document.createElement(name);
    if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'icon') el.insertAdjacentHTML('afterbegin', v); // chỉ icon tĩnh trong file này
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }

  let data = null; // kết quả /api/doctor
  let loading = false;
  let keyMsg = null; // { cls, text }
  let vnMsg = null; // { cls, text } của ô khoá VieNeu API
  let fvState = { hidden: false, sending: false, started: false, err: '', forced: false };
  const SEEN = 'lumreels.doctor.seen';
  const FV_HIDE = 'lumreels.firstVideo.hidden';
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } } };
  fvState.hidden = store.get(FV_HIDE) === '1';

  // ---------- nút trên thanh trên ----------
  const btn = h('button.ghost.dr-open', { type: 'button', id: 'doctorOpen', 'aria-haspopup': 'dialog' },
    h('span.dr-dot', { 'aria-hidden': 'true' }), h('span.dr-btn-t'));
  const top = document.querySelector('.top');
  top.insertBefore(btn, document.getElementById('topMenu') || top.querySelector('.lang-sw')); // top-menu.js đưa vào menu "⋯"
  btn.addEventListener('click', () => open(true));
  function paintBtn() {
    btn.querySelector('.dr-btn-t').textContent = t('dr.btn');
    const dot = btn.querySelector('.dr-dot');
    dot.className = 'dr-dot ' + (!data ? 'wait' : data.requiredOk ? 'ok' : data.renderOk ? 'part' : 'bad');
    btn.setAttribute('aria-label', t('dr.btn') + (data ? ' · ' + (data.requiredOk ? t('dr.sumOk') : data.renderOk ? t('dr.sumPart') : t('dr.sumMissing', { n: missingRequired().length })) : ''));
    // top-menu.js: máy thiếu thứ bắt buộc → nút ra ngoài menu "⋯"
    if (data && window.LumDoctorState?.requiredOk !== !!data.requiredOk) {
      window.LumDoctorState = { requiredOk: !!data.requiredOk };
      window.dispatchEvent(new CustomEvent('lumreels:doctor', { detail: window.LumDoctorState }));
    }
  }

  // ---------- hộp ----------
  const dlg = h('dialog.pk-dlg.dr-dlg', { 'aria-labelledby': 'drTitle' });
  document.body.append(dlg);
  dlg.addEventListener('close', () => { if (data && !data.renderOk) store.set(SEEN, missingSig()); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  const missingRequired = () => (data?.items || []).filter((i) => i.level === 'required' && i.status === 'missing');
  const missingSig = () => missingRequired().map((i) => i.id).sort().join(',');
  const srcName = (s) => (s ? t('dr.src.' + s) : '');

  const plabel = (l) => (l === 'Custom' ? t('llm.p.custom') : l); // nhãn nhà cung cấp từ server, 'Custom' thì dịch
  function describe(it) {
    const v = { min: it.min, hint: it.hint || '', src: srcName(it.source), list: it.value || '' };
    switch (it.id) {
      case 'ai': return it.status === 'ok' ? (it.value === 'api' && it.provider ? t('dr.ai.ok.llm', { label: plabel(it.provider) }) : t('dr.ai.ok.' + it.value)) : t('dr.ai.' + (it.reason || 'none'));
      case 'llm': {
        if (it.active === 'anthropic') return t('dr.llm.off');
        const lv = { label: plabel(it.label), list: (it.missing || []).map((m) => t('llm.miss.' + m)).join(', ') };
        return !it.ready ? t('dr.llm.missing', lv) : t('dr.llm.' + (it.status === 'bad' ? 'bad' : it.status === 'ok' ? 'ok' : 'warn'), lv);
      }
      case 'claude': return it.status === 'off' ? t('dr.claude.off') : it.loggedIn === true ? t('dr.claude.ok') : it.loggedIn === false ? t('dr.claude.warn') : t('dr.claude.unknown');
      case 'apikey': return it.fileRestricted === false && it.check?.valid === true ? t('dr.apikey.unsafe', v) : t(`dr.apikey.${it.status}`, v);
      default: return t(`dr.${it.id}.${it.status}`, v);
    }
  }
  function valueText(it) {
    if (it.id === 'apikey') return it.present ? it.hint : '';
    if (it.id === 'llm') return plabel(it.value) || '';
    if (it.id === 'ai') return it.value === 'api' ? (plabel(it.provider) || 'Claude API') : it.value === 'claude' ? 'Claude Code' : '';
    return it.value || '';
  }

  function cmdBox(cmd) {
    const b = h('button.dr-copy', { type: 'button', 'aria-label': t('dr.copyAria', { cmd }) }, t('dr.copy'));
    b.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(cmd); ok = true; } catch { /* trình duyệt chặn */ }
      if (!ok) { const r = document.createRange(); r.selectNodeContents(code); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      b.textContent = ok ? t('dr.copied') : t('dr.copy');
      b.classList.toggle('done', ok);
      setTimeout(() => { b.textContent = t('dr.copy'); b.classList.remove('done'); }, 1600);
    });
    const code = h('code', {}, cmd);
    return h('div.dr-cmd', {}, h('p.dr-cmd-h', {}, data?.platform === 'win32' ? t('dr.runWin') : t('dr.runNix')), h('div.dr-cmd-row', {}, code, b));
  }

  function keyForm() {
    const k = data.key || {};
    const input = h('input.dr-key-in', { id: 'drKey', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: t('dr.key.ph'), 'aria-describedby': 'drKeyNote drKeyMsg' });
    const save = h('button.dr-pri', { type: 'button' }, t('dr.key.save'));
    const msg = h('p.dr-key-msg', { id: 'drKeyMsg', role: 'status', 'aria-live': 'polite' });
    if (keyMsg) { msg.textContent = keyMsg.text; msg.className = 'dr-key-msg ' + keyMsg.cls; }
    const busy = (on, b) => { [save, ...acts.querySelectorAll('button')].forEach((x) => { x.disabled = on; }); if (on) { msg.className = 'dr-key-msg'; msg.textContent = t('dr.key.checking'); } b?.classList.toggle('busy', on); };
    const report = (r, savedNow) => {
      const c = r.check || {};
      const hint = r.key?.hint || '';
      const okCode = c.valid === true && c.code === 'ok';
      const text = okCode ? t(savedNow ? 'dr.key.valid' : 'dr.key.validTest', { hint }) : t('dr.key.' + (c.code || 'unknown'), { hint, status: c.status ?? '?' });
      keyMsg = { cls: c.valid === true ? 'ok' : c.valid === false ? 'bad' : 'warn', text };
    };
    save.addEventListener('click', async () => {
      const key = input.value.trim();
      if (!key) { keyMsg = { cls: 'bad', text: t('dr.key.empty') }; msg.textContent = keyMsg.text; msg.className = 'dr-key-msg bad'; input.focus(); return; }
      busy(true, save);
      try {
        const r = await fetch('/api/doctor/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) });
        const j = await r.json();
        if (!r.ok) keyMsg = { cls: 'bad', text: j.code === 'shape' ? t('dr.key.shape') : I.srv(j.error) || t('dr.key.unknown', { status: r.status }) };
        else {
          input.value = ''; report(j, true);
          if (j.restricted === false) keyMsg = { cls: 'warn', text: keyMsg.text + t('dr.key.unsafe') };
          window.dispatchEvent(new Event('lumreels:config'));
        }
      } catch { keyMsg = { cls: 'bad', text: t('dr.loadErr') }; }
      await load({ quiet: true });
      document.getElementById('drKey')?.focus();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save.click(); });
    const acts = h('div.dr-key-act');
    if (k.present) {
      const test = h('button.mini', { type: 'button' }, t('dr.key.test'));
      test.addEventListener('click', async () => {
        busy(true, test);
        try { const r = await fetch('/api/doctor/key/test', { method: 'POST' }); const j = await r.json(); if (r.ok) report(j, false); else keyMsg = { cls: 'bad', text: I.srv(j.error) }; } catch { keyMsg = { cls: 'bad', text: t('dr.loadErr') }; }
        await load({ quiet: true });
      });
      acts.append(test);
    }
    if (k.source === 'app') {
      const rm = h('button.mini', { type: 'button' }, t('dr.key.remove'));
      rm.addEventListener('click', async () => {
        busy(true, rm);
        try {
          const r = await fetch('/api/doctor/key', { method: 'DELETE' }); const j = await r.json();
          keyMsg = r.ok ? { cls: 'ok', text: t('dr.key.removed') + (j.key?.present ? t('dr.key.nowUsing', { hint: j.key.hint, src: srcName(j.key.source) }) : '') } : { cls: 'bad', text: I.srv(j.error) };
          window.dispatchEvent(new Event('lumreels:config'));
        } catch { keyMsg = { cls: 'bad', text: t('dr.loadErr') }; }
        await load({ quiet: true });
      });
      acts.append(rm);
    }
    return h('div.dr-key', {},
      h('label.dr-key-l', { for: 'drKey' }, t('dr.key.label')),
      h('div.dr-key-row', {}, input, save),
      msg, acts,
      h('p.dr-key-note', { id: 'drKeyNote' }, t('dr.key.note'), ' ', h('a', { href: 'https://console.anthropic.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, t('dr.key.where'))));
  }

  // ---------- khoá VieNeu API (tuỳ chọn, trong mục Giọng đọc) ----------
  function vieneuForm(api = {}) {
    const input = h('input.dr-key-in', { id: 'drVnKey', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'vn_sk_…', 'aria-describedby': 'drVnNote drVnMsg' });
    const save = h('button.dr-pri', { type: 'button' }, t('dr.vn.save'));
    const msg = h('p.dr-key-msg', { id: 'drVnMsg', role: 'status', 'aria-live': 'polite' });
    const m = vnMsg || (api.present ? { cls: 'ok', text: t('dr.vn.on', { hint: api.hint }) } : null);
    if (m) { msg.textContent = m.text; msg.className = 'dr-key-msg ' + m.cls; }
    const acts = h('div.dr-key-act');
    const send = async (method, body) => {
      [save, ...acts.querySelectorAll('button')].forEach((x) => { x.disabled = true; });
      msg.className = 'dr-key-msg'; msg.textContent = t('dr.key.checking');
      try {
        const r = await fetch('/api/doctor/vieneu', { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
        const j = await r.json();
        vnMsg = !r.ok ? { cls: 'bad', text: I.srv(j.error) } : body ? null : { cls: 'ok', text: t('dr.vn.removed') };
        if (r.ok && j.restricted === false) vnMsg = { cls: 'warn', text: t('dr.key.unsafe').trim() };
        if (r.ok) window.LumAudio?.reload?.();
      } catch { vnMsg = { cls: 'bad', text: t('dr.loadErr') }; }
      await load({ quiet: true });
      document.getElementById('drVnKey')?.focus();
    };
    save.addEventListener('click', () => {
      const key = input.value.trim();
      if (!key) { msg.textContent = t('dr.key.empty'); msg.className = 'dr-key-msg bad'; input.focus(); return; }
      send('POST', { key });
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save.click(); });
    if (api.source === 'app') {
      const rm = h('button.mini', { type: 'button' }, t('dr.vn.remove'));
      rm.addEventListener('click', () => send('DELETE'));
      acts.append(rm);
    }
    const link = (href, key) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, t(key));
    return h('div.dr-key', {},
      h('label.dr-key-l', { for: 'drVnKey' }, t('dr.vn.label')),
      h('div.dr-key-row', {}, input, save), msg, acts,
      h('p.dr-key-note', { id: 'drVnNote' }, t('dr.vn.note')),
      h('div.dr-key-links', {}, link('https://www.vieneu.io/#/developer?create=live', 'dr.vn.get'), link(t('dr.vn.docsUrl'), 'dr.vn.docs'), link('https://www.vieneu.io/', 'dr.vn.home')));
  }

  // ---------- nhà cung cấp AI qua API (generator/llm.mjs; chữ ở i18n.js 'llm.*') ----------
  // llmDrafts giữ giá trị đang gõ của TỪNG nhà cung cấp qua các lần vẽ lại / đổi nhà (trong phiên trang).
  // Khoá chưa lưu nằm trong bản nháp của đúng nhà đó, chỉ gửi kèm yêu cầu của nhà đó; Lưu xong thì bản nháp (kèm khoá) bị xoá.
  const llmDrafts = {};
  let llmCur = null;
  let llmMsg = null; // { cls, text }
  const llmProv = (id) => (data?.llm?.providers || []).find((p) => p.id === id);
  function llmDraftFor(id) {
    const p = llmProv(id) || {};
    return {
      provider: id, kind: p.kind || 'openai-compatible', baseURL: p.baseURL || p.presetBaseURL || '',
      gen: p.models?.gen || '', review: p.models?.review || '', rewrite: p.models?.rewrite || '',
      vision: p.vision !== false, pin: p.price ? String(p.price.in) : '', pout: p.price ? String(p.price.out) : '',
      maxTok: p.maxTokens ? String(p.maxTokens) : '', key: '',
    };
  }
  /** Câu lỗi: tiếng Việt lấy câu server (đủ chi tiết), tiếng Anh lấy bảng chữ theo mã + câu máy chủ báo. */
  function llmErrText(r) {
    const k = 'llm.err.' + (r.code || 'unknown');
    if (I.lang === 'vi' && (r.message || r.error)) return r.message || r.error;
    const s = t(k, { model: r.model || '?', status: r.status ?? '?' });
    if (s === k) return I.srv(r.message || r.error || '') || t('llm.err.unknown', { status: r.status ?? '?' });
    return s + (r.detail ? t('llm.detail', { d: r.detail }) : '');
  }
  function llmForm() {
    const L = data.llm;
    if (!L) return null;
    if (!llmCur || !llmProv(llmCur)) llmCur = L.active;
    const d = (llmDrafts[llmCur] ||= llmDraftFor(llmCur));
    const p = llmProv(d.provider) || {};
    const wrap = h('div.llm');
    const redraw = (focusId) => { const n = llmForm(); wrap.replaceWith(n); if (focusId) document.getElementById(focusId)?.focus(); };
    const msg = h('p.dr-key-msg', { id: 'llmMsg', role: 'status', 'aria-live': 'polite' });
    if (llmMsg) { msg.textContent = llmMsg.text; msg.className = 'dr-key-msg ' + llmMsg.cls; }
    const help = (id, text) => (text ? h('p.llm-help', { id }, text) : null);
    const field = (id, label, input, helpText, cls = '') => h('div.llm-f' + cls, {}, h('label', { for: id }, label), input, help(id + 'H', helpText));
    const inp = (id, key, attrs = {}) => {
      const el = h('input.dr-key-in', { id, autocomplete: 'off', spellcheck: 'false', ...attrs });
      el.value = d[key] ?? '';
      el.addEventListener('input', () => { d[key] = el.value; });
      return el;
    };
    const setBusy = (on, b, text) => {
      wrap.querySelectorAll('button, select, input').forEach((x) => { x.disabled = on; });
      b?.classList.toggle('busy', on);
      if (on) { msg.className = 'dr-key-msg'; msg.textContent = text; }
    };
    const call = async (method, url, body) => {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { r, j: await r.json().catch(() => ({})) };
    };

    // chọn nhà cung cấp
    const sel = h('select.llm-sel', { id: 'llmProv' }, (L.providers || []).map((x) => h('option', { value: x.id, selected: x.id === d.provider }, t('llm.p.' + x.id) + (x.id === L.active ? ' · ' + t('llm.inUse') : ''))));
    sel.addEventListener('change', () => { llmCur = sel.value; llmMsg = null; redraw('llmProv'); });
    wrap.append(field('llmProv', t('llm.provider'), sel));
    if (L.credCorrupt) wrap.append(h('p.dr-key-msg.warn', { role: 'alert' }, t('llm.credCorrupt', { file: L.credCorrupt.file })));

    const acts = h('div.dr-key-act');
    if (d.provider === 'anthropic') {
      wrap.append(h('p.llm-help', {}, t('llm.anthNote')));
      if (L.active !== 'anthropic') {
        const use = h('button.dr-pri', { type: 'button' }, t('llm.useAnth'));
        use.addEventListener('click', async () => {
          setBusy(true, use, t('llm.saving'));
          try {
            const { r, j } = await call('POST', '/api/doctor/llm', { provider: 'anthropic' });
            llmMsg = r.ok ? { cls: 'ok', text: t('llm.saved', { label: 'Anthropic' }) } : { cls: 'bad', text: llmErrText(j) };
            if (r.ok) { llmCur = null; window.dispatchEvent(new Event('lumreels:config')); }
          } catch { llmMsg = { cls: 'bad', text: t('dr.loadErr') }; }
          await load({ quiet: true });
        });
        acts.append(use);
      }
      wrap.append(acts, msg);
      return wrap;
    }

    const grid = h('div.llm-grid');
    if (d.provider === 'custom') {
      const kind = h('select.llm-sel', { id: 'llmKind' }, ['openai-compatible', 'anthropic-compatible'].map((k) => h('option', { value: k, selected: k === d.kind }, t('llm.kind.' + k))));
      kind.addEventListener('change', () => { d.kind = kind.value; });
      grid.append(field('llmKind', t('llm.kind'), kind, t('llm.kindHelp'), '.wide'));
    }
    grid.append(field('llmBase', t('llm.base'), inp('llmBase', 'baseURL', { type: 'url', inputmode: 'url', placeholder: p.presetBaseURL || 'https://…/v1', 'aria-describedby': 'llmBaseH' }), t('llm.baseHelp'), '.wide'));
    const keyHelp = p.appKey ? t('llm.keySaved', { hint: p.hint }) : p.keySource === 'env' ? t('llm.keyEnv', { hint: p.hint }) : p.keyOtherHost ? t('llm.keyOther') : p.local ? t('llm.keyLocal') : null;
    const keyIn = inp('llmKey', 'key', { type: 'password', placeholder: p.hasKey ? (p.hint || '') : t('llm.keyPh'), ...(keyHelp ? { 'aria-describedby': 'llmKeyH' } : {}) });
    grid.append(field('llmKey', t('llm.key'), keyIn, keyHelp, '.wide'));
    const mph = p.modelHint ? t('llm.mPh', { hint: p.modelHint }) : t('llm.mPhNone');
    grid.append(
      field('llmGen', t('llm.mGen'), inp('llmGen', 'gen', { placeholder: mph, required: true })),
      field('llmReview', t('llm.mReview'), inp('llmReview', 'review', { placeholder: d.gen || '', 'aria-describedby': 'llmSameH' })),
      field('llmRewrite', t('llm.mRewrite'), inp('llmRewrite', 'rewrite', { placeholder: d.gen || '', 'aria-describedby': 'llmSameH' })),
      h('p.llm-help.wide', { id: 'llmSameH' }, t('llm.mSame')));
    const vis = h('input', { id: 'llmVision', type: 'checkbox' });
    vis.checked = !!d.vision;
    vis.addEventListener('change', () => { d.vision = vis.checked; });
    grid.append(h('label.llm-check.wide', { for: 'llmVision' }, vis, h('span', {}, t('llm.vision'))));
    wrap.append(grid);

    const adv = h('details.llm-adv', { open: !!(d.pin || d.pout || d.maxTok) },
      h('summary', {}, t('llm.adv')),
      h('div.llm-grid', {},
        field('llmPin', t('llm.priceIn'), inp('llmPin', 'pin', { inputmode: 'decimal', placeholder: '0.00' })),
        field('llmPout', t('llm.priceOut'), inp('llmPout', 'pout', { inputmode: 'decimal', placeholder: '0.00' })),
        field('llmMax', t('llm.maxTok'), inp('llmMax', 'maxTok', { inputmode: 'numeric', placeholder: p.defaultMaxTokens ? t('llm.maxTokPh', { n: p.defaultMaxTokens }) : t('llm.maxTokPh0') })),
        h('p.llm-help.wide', {}, t('llm.priceNote'))));
    wrap.append(adv);

    const save = h('button.dr-pri', { type: 'button' }, t('llm.save'));
    save.addEventListener('click', async () => {
      setBusy(true, save, t('llm.saving'));
      const key = d.key.trim();
      try {
        const { r, j } = await call('POST', '/api/doctor/llm', {
          provider: d.provider, kind: d.kind, baseURL: d.baseURL.trim(),
          models: { gen: d.gen.trim(), review: d.review.trim(), rewrite: d.rewrite.trim() },
          price: { in: d.pin.trim(), out: d.pout.trim() }, vision: !!d.vision, maxTokens: d.maxTok.trim(),
          ...(key ? { key } : {}),
        });
        if (!r.ok) llmMsg = { cls: 'bad', text: llmErrText(j) };
        else {
          const np = (j.llm?.providers || []).find((x) => x.id === d.provider) || {};
          llmMsg = { cls: j.restricted === false || j.keyCleared ? 'warn' : 'ok',
            text: t('llm.saved', { label: plabel(np.label) || t('llm.p.' + d.provider) }) + (j.keySaved ? t('llm.savedKey', { hint: np.hint || '' }) : '') + (j.keyCleared ? t('llm.keyCleared') : '') + (j.restricted === false && j.keySaved ? t('llm.unsafe') : '') };
          delete llmDrafts[d.provider]; // xoá bản nháp (kèm khoá) khỏi bộ nhớ trang
          window.dispatchEvent(new Event('lumreels:config'));
          // thử luôn cấu hình vừa lưu (1 yêu cầu rất ngắn) để mục này báo Đạt / lỗi ngay; server giãn các lượt bấm 0,8 s
          if (np.missing?.length === 0) {
            msg.textContent = llmMsg.text + ' ' + t('llm.testing');
            await new Promise((ok) => setTimeout(ok, 900));
            const tr = await call('POST', '/api/doctor/llm/test', { provider: d.provider }).catch(() => null);
            const res = tr?.j?.result;
            if (res) llmMsg = { cls: res.ok ? llmMsg.cls : 'bad', text: llmMsg.text + ' ' + (res.ok ? t('llm.testOk', { model: res.model, ms: res.ms }) : llmErrText(res)) };
          }
        }
      } catch { llmMsg = { cls: 'bad', text: t('dr.loadErr') }; }
      await load({ quiet: true });
      document.getElementById('llmProv')?.focus();
    });
    const test = h('button.mini', { type: 'button' }, t('llm.test'));
    test.addEventListener('click', async () => {
      setBusy(true, test, t('llm.testing'));
      const key = d.key.trim();
      try {
        const { r, j } = await call('POST', '/api/doctor/llm/test', { provider: d.provider, kind: d.kind, baseURL: d.baseURL.trim(), model: d.gen.trim(), models: { review: d.review.trim(), rewrite: d.rewrite.trim() }, ...(key ? { key } : {}) });
        const res = j.result || {};
        llmMsg = !r.ok ? { cls: 'bad', text: llmErrText(j) } : res.ok ? { cls: 'ok', text: t('llm.testOk', { model: res.model, ms: res.ms }) } : { cls: 'bad', text: llmErrText(res) };
      } catch { llmMsg = { cls: 'bad', text: t('dr.loadErr') }; }
      await load({ quiet: true });
      document.getElementById('llmMsg')?.scrollIntoView({ block: 'nearest' });
    });
    acts.append(save, test);
    if (p.appKey) {
      const rm = h('button.mini', { type: 'button' }, t('llm.rmKey'));
      rm.addEventListener('click', async () => {
        setBusy(true, rm, t('llm.saving'));
        try {
          const { r, j } = await call('DELETE', '/api/doctor/llm/key', { provider: d.provider });
          llmMsg = !r.ok ? { cls: 'bad', text: llmErrText(j) } : { cls: 'ok', text: j.removed ? t('llm.removed', { label: plabel(p.label) || t('llm.p.' + d.provider) }) : t('llm.removedNone') };
          window.dispatchEvent(new Event('lumreels:config'));
        } catch { llmMsg = { cls: 'bad', text: t('dr.loadErr') }; }
        await load({ quiet: true });
      });
      acts.append(rm);
    }
    wrap.append(acts, msg,
      h('p.dr-key-note', {}, t('llm.note'), ' ', p.docs ? h('a', { href: p.docs, target: '_blank', rel: 'noopener noreferrer' }, t('llm.docs')) : null));
    return wrap;
  }

  // ---------- AI viết cảnh: 3 đường (Claude Code / khoá Anthropic / miễn phí) ----------
  // Miễn phí: GET /api/doctor/free (Ollama trên máy + danh sách model :free của OpenRouter), lưu bằng POST /api/doctor/llm
  // (đúng API của form nhà cung cấp bên dưới), rồi thử kết nối 1 lượt rất ngắn.
  let free = null; let freeBusy = false; let apMsg = null; // { cls, text }
  const apDraft = { olModel: '', orModel: '', orKey: '' };
  async function loadFree() {
    if (freeBusy) return;
    freeBusy = true;
    try { const r = await fetch('/api/doctor/free'); free = r.ok ? await r.json() : null; } catch { free = null; }
    freeBusy = false;
    if (dlg.open) render();
  }
  async function useFree(provider, model, key) {
    const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { r, j: await r.json().catch(() => ({})) }; };
    apMsg = { cls: '', text: t('ap.saving') };
    render();
    try {
      const { r, j } = await post('/api/doctor/llm', { provider, models: { gen: model }, price: { in: '0', out: '0' }, ...(key ? { key } : {}) });
      if (!r.ok) apMsg = { cls: 'bad', text: llmErrText(j) };
      else {
        if (key) apDraft.orKey = '';
        const label = t('llm.p.' + provider);
        apMsg = { cls: 'ok', text: t('ap.okUse', { label, model }) };
        window.dispatchEvent(new Event('lumreels:config'));
        await new Promise((ok) => setTimeout(ok, 900)); // server giãn các lượt 0,8 s
        const tr = await post('/api/doctor/llm/test', { provider }).catch(() => null);
        const res = tr?.j?.result;
        if (res) apMsg = { cls: res.ok ? 'ok' : 'bad', text: apMsg.text + ' ' + (res.ok ? t('ap.testOk', { ms: res.ms }) : llmErrText(res)) };
      }
    } catch { apMsg = { cls: 'bad', text: t('dr.loadErr') }; }
    llmCur = null;
    await load({ quiet: true });
    document.getElementById('apMsg')?.scrollIntoView({ block: 'nearest' });
  }
  function aiPaths() {
    const it = (id) => (data.items || []).find((i) => i.id === id) || {};
    const claude = it('claude'); const key = it('apikey'); const ai = it('ai');
    const active = data.llm?.active;
    const on = { claude: claude.loggedIn === true, key: active === 'anthropic' && key.status === 'ok', free: ['ollama', 'openrouter'].includes(active) && ai.status === 'ok' && ai.value === 'api' };
    const card = (id, extra) => h('div.ap-card' + (on[id] ? '.on' : id === 'free' ? '.free' : ''), {},
      h('span.ap-tag', {}, on[id] ? t('ap.on') : t(`ap.${id}.tag`)),
      h('b.ap-n', {}, t(`ap.${id}.n`)),
      h('p.ap-d', {}, t(`ap.${id}.d`)),
      h('p.ap-cost', {}, t(`ap.${id}.cost`)),
      extra);
    let cExtra = null;
    if (!on.claude && claude.fix?.cmd) cExtra = cmdBox(claude.fix.cmd);
    const kGo = on.key ? null : h('button.mini', { type: 'button' }, t('ap.key.go'));
    kGo?.addEventListener('click', () => { const k = document.getElementById('drKey'); k?.scrollIntoView({ block: 'center', behavior: 'smooth' }); k?.focus({ preventScroll: true }); });
    const fGo = h('button.dr-pri', { type: 'button' }, t('ap.free.go'));
    fGo.addEventListener('click', () => { const f = document.getElementById('apFree'); f?.scrollIntoView({ block: 'start', behavior: 'smooth' }); f?.querySelector('select, input, button')?.focus({ preventScroll: true }); });
    const box = h('section.ap', { 'aria-labelledby': 'apH' },
      h('h3.dr-h', { id: 'apH' }, t('ap.h')),
      h('div.ap-grid', {}, card('claude', cExtra), card('key', kGo), card('free', fGo)),
      freeBox());
    return box;
  }
  function freeBox() {
    const msg = h('p.dr-key-msg', { id: 'apMsg', role: 'status', 'aria-live': 'polite' });
    if (apMsg) { msg.textContent = apMsg.text; msg.className = 'dr-key-msg ' + apMsg.cls; }
    const busy = apMsg && apMsg.cls === '';
    // Ollama
    const ol = h('div.ap-sec', {}, h('h4', {}, t('ap.ol.h')));
    const O = free?.ollama;
    if (!free) ol.append(h('p.ap-d', {}, t('ap.ol.loading')));
    else if (O.running && O.models.length) {
      if (!O.models.includes(apDraft.olModel)) apDraft.olModel = O.models[0];
      const sel = h('select', { id: 'apOlModel', 'aria-label': t('ap.ol.model') }, O.models.map((m) => h('option', { value: m, selected: m === apDraft.olModel }, m)));
      sel.addEventListener('change', () => { apDraft.olModel = sel.value; });
      const use = h('button.dr-pri', { type: 'button', disabled: busy }, t('ap.ol.use'));
      use.addEventListener('click', () => useFree('ollama', apDraft.olModel));
      ol.append(h('p.ap-d', {}, t('ap.ol.ready', { v: O.version || '', n: O.models.length })), h('div.ap-row', {}, sel, use), h('p.ap-note', {}, t('ap.ol.note')));
    } else if (O.running) ol.append(h('p.ap-d', {}, t('ap.ol.empty')), cmdBox('ollama pull qwen2.5-coder:14b'), h('p.ap-note', {}, t('ap.ol.note')));
    else {
      const fix = (data.items || []).find((i) => i.id === 'ollama')?.fix;
      ol.append(h('p.ap-d', {}, t('ap.ol.off')));
      if (fix?.cmd) ol.append(cmdBox(fix.cmd));
      if (fix?.url) ol.append(h('a.dr-link', { href: fix.url, target: '_blank', rel: 'noopener noreferrer' }, t('dr.open')));
    }
    // OpenRouter
    const orP = (data.llm?.providers || []).find((p) => p.id === 'openrouter') || {};
    const or = h('div.ap-sec', {}, h('h4', {}, t('ap.or.h')));
    const keyIn = h('input', { id: 'apOrKey', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: orP.hasKey ? t('ap.or.keyHas', { hint: orP.hint || '' }) : t('ap.or.keyPh'), 'aria-label': t('ap.or.key') });
    keyIn.value = apDraft.orKey;
    keyIn.addEventListener('input', () => { apDraft.orKey = keyIn.value; });
    const list = free?.openrouter?.models || [];
    let modelEl;
    if (list.length) {
      if (!list.some((m) => m.id === apDraft.orModel)) apDraft.orModel = (orP.models?.gen && list.some((m) => m.id === orP.models.gen)) ? orP.models.gen : list[0].id;
      modelEl = h('select', { id: 'apOrModel', 'aria-label': t('ap.or.model') }, list.map((m) => h('option', { value: m.id, selected: m.id === apDraft.orModel }, m.name + (m.ctx ? ` · ${Math.round(m.ctx / 1000)}k` : ''))));
      modelEl.addEventListener('change', () => { apDraft.orModel = modelEl.value; });
    } else {
      modelEl = h('input', { id: 'apOrModel', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: t('ap.or.modelPh'), 'aria-label': t('ap.or.model') });
      modelEl.value = apDraft.orModel;
      modelEl.addEventListener('input', () => { apDraft.orModel = modelEl.value.trim(); });
    }
    const use = h('button.dr-pri', { type: 'button', disabled: busy }, t('ap.or.use'));
    use.addEventListener('click', () => {
      const k = apDraft.orKey.trim();
      if (!k && !orP.hasKey) { apMsg = { cls: 'bad', text: t('ap.or.needKey') }; render(); document.getElementById('apOrKey')?.focus(); return; }
      if (!apDraft.orModel) { apMsg = { cls: 'bad', text: t('ap.needModel') }; render(); document.getElementById('apOrModel')?.focus(); return; }
      useFree('openrouter', apDraft.orModel, k);
    });
    or.append(h('div.ap-row', {}, keyIn), h('div.ap-row', {}, modelEl, use));
    if (free?.openrouter?.error && !list.length) or.append(h('p.ap-note', {}, t('ap.or.noList', { e: free.openrouter.error })));
    or.append(h('p.ap-note', {}, t('ap.or.note'), ' ', h('a', { href: 'https://openrouter.ai/keys', target: '_blank', rel: 'noopener noreferrer' }, t('ap.or.get'))));
    return h('div.ap-free', { id: 'apFree', tabindex: '-1' }, h('h4', {}, t('ap.free.h')), h('p.ap-note', {}, t('ap.free.warn')), ol, or, msg);
  }

  function row(it) {
    const label = it.level === 'required' && it.status === 'missing' ? t('dr.st.missing') : t('dr.st.' + it.status);
    const li = h('li.dr-row.st-' + it.status, { 'data-id': it.id },
      h('span.dr-ic', { icon: ST_ICON[it.status] || IC.dot, 'aria-hidden': 'true' }),
      h('div.dr-main', {},
        h('div.dr-top', {}, h('b.dr-n', {}, t(`dr.${it.id}.n`)), valueText(it) ? h('span.dr-v', { title: valueText(it) }, valueText(it)) : null, h('span.dr-badge', {}, label)),
        h('p.dr-d', {}, describe(it))));
    const main = li.querySelector('.dr-main');
    const fix = it.fix;
    if (it.id === 'apikey') main.append(keyForm());
    else if (it.id === 'llm') main.append(llmForm());
    else if (fix && it.status !== 'ok') {
      if (fix.cmd && fix.action !== 'key') main.append(cmdBox(fix.cmd));
      else if (fix.cmd && it.id === 'ai') main.append(cmdBox(fix.cmd));
      if (fix.url && !fix.cmd) main.append(h('a.dr-link', { href: fix.url, target: '_blank', rel: 'noopener noreferrer' }, t('dr.open')));
    }
    if (it.id === 'voice') main.append(vieneuForm(it.api));
    return li;
  }

  function render() {
    const firstFocus = document.activeElement?.id;
    dlg.replaceChildren();
    const refresh = h('button.mini.dr-refresh', { type: 'button', icon: IC.refresh, disabled: loading }, t('dr.refresh'));
    refresh.addEventListener('click', () => { load({ refresh: true }); loadFree(); });
    const close = h('button.x', { type: 'button', 'aria-label': t('dr.close') }, '×');
    close.addEventListener('click', () => dlg.close());
    dlg.append(h('div.pk-head', {}, h('h2.pk-h', { id: 'drTitle' }, t('dr.title')), h('div.dr-head-act', {}, refresh, close)));
    const body = h('div.pk-body.dr-body');
    if (!data) body.append(h('p.pk-load', {}, loading ? t('dr.loading') : t('dr.loadErr')));
    else {
      const miss = missingRequired().length;
      const part = !data.requiredOk && data.renderOk;
      body.append(h('p.dr-sum.' + (data.requiredOk ? 'ok' : part ? 'part' : 'bad'), { role: 'status', icon: data.requiredOk ? IC.check : part ? IC.warn : IC.x }, data.requiredOk ? t('dr.sumOk') : part ? t('dr.sumPart') : t('dr.sumMissing', { n: miss })));
      body.append(aiPaths());
      const req = data.items.filter((i) => i.level === 'required');
      const opt = data.items.filter((i) => i.level !== 'required');
      body.append(h('h3.dr-h', {}, t('dr.req')), h('ul.dr-list', {}, req.map(row)));
      body.append(h('h3.dr-h', {}, t('dr.opt')), h('ul.dr-list', {}, opt.map(row)));
    }
    dlg.append(body);
    const foot = h('div.dr-foot');
    if (data?.renderOk) {
      const first = h('button.dr-pri', { type: 'button', icon: IC.play }, t('dr.first'));
      first.addEventListener('click', () => { dlg.close(); fvState = { ...fvState, hidden: false, forced: true, started: false, err: '' }; store.set(FV_HIDE, '0'); renderCard(); document.getElementById('firstVideo')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => document.querySelector('#firstVideo .sp-go')?.focus({ preventScroll: true }), 300); });
      foot.append(first);
    }
    const done = h('button.mini', { type: 'button' }, t('dr.done'));
    done.addEventListener('click', () => dlg.close());
    foot.append(done);
    dlg.append(foot);
    if (firstFocus && document.getElementById(firstFocus)) document.getElementById(firstFocus).focus();
  }

  async function load({ refresh = false, quiet = false } = {}) {
    loading = true;
    if (!quiet) { render(); paintBtn(); }
    try {
      const r = await fetch('/api/doctor' + (refresh ? '?refresh=1' : ''));
      if (!r.ok) throw new Error(String(r.status));
      data = await r.json();
    } catch { if (!quiet) data = null; }
    loading = false;
    if (dlg.open) render();
    paintBtn();
    renderCard();
    return data;
  }

  function open(user) {
    if (!dlg.open) dlg.showModal();
    render();
    if (user) load();
    loadFree();
  }

  // ---------- thẻ "Làm video đầu tiên" ----------
  const slot = document.getElementById('firstVideo');
  function fvContent() { return data?.firstVideo?.content?.[I.lang] || data?.firstVideo?.content?.vi || ''; }
  function renderCard() {
    if (!slot) return;
    const fv = data?.firstVideo;
    // Máy render được (Node/ffmpeg/Chrome/ổ đĩa) là đủ: video đầu tiên đi bằng cảnh dựng sẵn, không cần AI.
    const show = !!fv && !!data.renderOk && !fvState.hidden && (fvState.forced || fvState.started || (data.videosCount ?? data.jobsCount) === 0);
    slot.hidden = !show;
    if (!show) { slot.replaceChildren(); return; }
    if (slot.querySelector('.fv-st') && slot.dataset.lang === I.lang && slot.dataset.ai === String(!!data.requiredOk)) { // giữ form đang gõ
      const alt = slot.querySelector('.fv-alt'); if (alt) alt.replaceWith(fvAlt(fv));
      return;
    }
    slot.dataset.lang = I.lang; slot.dataset.ai = String(!!data.requiredOk);
    const hide = h('button.x.fv-x', { type: 'button', 'aria-label': t('fv.hide') }, '×');
    hide.addEventListener('click', () => { fvState.hidden = true; store.set(FV_HIDE, '1'); renderCard(); });
    const stForm = window.LumStarters ? window.LumStarters.form({ idPrefix: 'fvS', source: 'first-video' }) : null;
    const card = h('article.fv.fv-st', { 'aria-labelledby': 'fvH' },
      h('span.fv-badge', {}, t('fv.stBadge')),
      h('h3.fv-h', { id: 'fvH' }, t('fv.h')),
      h('p.fv-sub', {}, t('fv.stSub', { n: 10 })),
      stForm,
      fvAlt(fv),
      hide);
    slot.replaceChildren(card);
  }
  /** Dòng phụ dưới form: có AI → nút để AI dựng mẫu 009 như cũ; chưa có → mở Kiểm tra máy để chọn đường AI. */
  function fvAlt(fv) {
    if (data.requiredOk) {
      const go = h('button.mini.fv-go', { type: 'button', disabled: fvState.sending || fvState.started }, fvState.sending ? t('fv.sending') : t('fv.aiGo'));
      go.addEventListener('click', startFirst);
      return h('div.fv-alt', {}, h('span', {}, t('fv.aiAlt', { id: fv.templateId })), go,
        fvState.started ? h('span.fv-ok', { role: 'status' }, t('fv.started')) : null,
        fvState.err ? h('span.fv-err', { role: 'alert' }, t('fv.err', { msg: fvState.err })) : null);
    }
    const setup = h('button.mini', { type: 'button' }, t('fv.aiSetup'));
    setup.addEventListener('click', () => { open(true); setTimeout(() => document.getElementById('apH')?.scrollIntoView({ block: 'start' }), 50); });
    return h('div.fv-alt', {}, h('span', {}, t('fv.aiNone')), setup);
  }
  async function startFirst() {
    const fv = data?.firstVideo;
    if (!fv || fvState.sending) return;
    fvState = { ...fvState, sending: true, err: '' };
    renderCard();
    try {
      const r = await fetch('/api/jobs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: fv.templateId, content: fvContent(), durationS: fv.durationS, aspect: fv.aspect, mode: 'auto', model: 'auto', source: 'first-video', audio: { music: 'auto', voice: 'auto', sfx: true } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(I.srv(j.error) || String(r.status));
      fvState = { ...fvState, sending: false, started: true };
      window.dispatchEvent(new Event('lumreels:jobs-reload'));
    } catch (e) {
      fvState = { ...fvState, sending: false, err: e.message };
    }
    renderCard();
    slot.querySelector('.fv-ok, .fv-err')?.focus?.();
  }

  window.addEventListener('lumreels:lang', () => { paintBtn(); if (dlg.open) render(); renderCard(); });

  // ---------- lần đầu ----------
  paintBtn();
  load({ quiet: true }).then((d) => {
    // chỉ tự mở khi máy chưa render được (thiếu Node/ffmpeg/Chrome/ổ đĩa); thiếu AI thôi thì đã có thẻ Video đầu tiên 0 đồng
    if (d && !d.renderOk && store.get(SEEN) !== missingSig()) open(false);
  });
})();
