// Tab "Đăng": đăng video đã dựng lên TikTok / Instagram Reels / YouTube Shorts… qua Zernio.
// - Chưa có khoá: 3 bước ngắn + link tạo tài khoản Zernio + ô khoá + nút kiểm.
// - Có khoá, 1 màn không cuộn (1440x900):
//     trái: dải video ngang → tài khoản (chip) → TikTok gộp 1 hàng (ai xem + bình luận/duet/stitch + ô đồng ý, không đặt sẵn) → Đã gửi
//     phải: Chú thích (+ "Viết bằng AI") → Hashtag → Khi nào (+ nhãn AI) → nút Đăng
//   Chọn video mà ô hashtag trống → AI tự viết hashtag (và chú thích nếu người dùng chưa sửa).
// - Công tắc "Tự động đăng" (mặc định tắt): video dựng xong → AI viết chú thích → đăng lên tài khoản đã chọn; TikTok vào hộp nháp.
// - Kết quả: mỗi nền tảng một dòng (đang đăng / đã đăng + link / lỗi + cách sửa + Đăng lại).
// Mở từ thẻ video: nút [data-publish="job/<id>"] → #publish/job/<id> (chọn sẵn video đó).
// "Dùng file video": chọn 1 file .mp4/.mov trên máy → POST /api/publish/upload → hiện trong dải video như video đã dựng (ref file/<id>).
// API: /api/publish/* (publish/http.mjs). Chữ từ server chỉ vào DOM qua textContent.
(() => {
  const I = window.I18N;
  const t = (k, v) => I.t(k, v);
  I.extend({
    'pub.aria': 'Đăng lên mạng xã hội',
    'pub.h': 'Đăng lên mạng xã hội',
    'pub.by': 'Đăng qua Zernio',
    'pub.loading': 'Đang tải…',
    'pub.loadErr': 'Không gọi được LumReels. Tải lại trang.',
    'pub.mock': 'Demo: Zernio giả, không đăng thật',
    // chưa có khoá
    'pub.s1': 'Tạo tài khoản Zernio',
    'pub.s1m': 'Miễn phí 2 tài khoản đầu',
    'pub.s2': 'Kết nối TikTok, Instagram, YouTube',
    'pub.s2m': 'Làm trên zernio.com',
    'pub.s3': 'Dán khoá API vào đây',
    'pub.s3m': 'Dashboard > API keys',
    'pub.signup': 'Tạo tài khoản Zernio (miễn phí 2 tài khoản đầu)',
    'pub.keysLink': 'Mở trang lấy khoá',
    'pub.keyLabel': 'Khoá Zernio',
    'pub.keyPh': 'sk_… hoặc zrk_…',
    'pub.keyMicro': 'Chỉ lưu trên máy này',
    'pub.keySave': 'Lưu và kiểm khoá',
    'pub.keyChecking': 'Đang kiểm…',
    'pub.key.ok': 'Khoá {hint} dùng được.',
    'pub.key.bad': 'Khoá {hint} bị từ chối. Tạo khoá mới rồi dán lại.',
    'pub.key.warn': 'Chưa kiểm được khoá {hint}. Kiểm tra mạng.',
    'pub.key.ro': 'Khoá {hint} chỉ đọc, không đăng được. Tạo khoá có quyền ghi.',
    'pub.key.origin': 'Khoá {hint} đã lưu cho {saved}, app đang gọi {now}. Dán lại khoá để dùng ở đây.',
    'pub.key.badNew': 'Khoá mới {new} bị từ chối. Vẫn dùng khoá cũ {hint}.',
    'pub.key.roNew': 'Khoá mới {new} chỉ đọc, không đăng được. Vẫn dùng khoá cũ {hint}.',
    'pub.key.badOnly': 'Khoá {new} bị từ chối, chưa lưu. Tạo khoá mới rồi dán lại.',
    'pub.key.roOnly': 'Khoá {new} chỉ đọc, chưa lưu. Tạo khoá có quyền ghi.',
    'pub.keyNow': 'Khoá {hint}',
    'pub.keyEnv': 'Khoá {hint} (biến môi trường)',
    'pub.keyChange': 'Đổi khoá',
    'pub.keyRemove': 'Xoá khoá',
    'pub.keyCancel': 'Huỷ',
    // có khoá
    'pub.v.h': 'Video',
    'pub.v.m': 'Chọn 1 video đã dựng',
    'pub.v.none': 'Chưa có video dựng xong. Dựng 1 video ở tab Dựng từ mẫu rồi quay lại.',
    'pub.v.more': 'Xem thêm',
    'pub.v.pick': 'Chọn video: {name}',
    'pub.f.btn': 'Dùng file video',
    'pub.f.big': 'Chọn 1 file video trên máy',
    'pub.f.hint': 'MP4 hoặc MOV, tối đa {gb} GB. Không cần AI.',
    'pub.f.none': 'Chưa có video dựng xong. Dùng 1 file video có sẵn trên máy, hoặc dựng video ở tab Dựng từ mẫu.',
    'pub.f.up': 'Đang tải lên {pct}%',
    'pub.f.check': 'Đang kiểm file…',
    'pub.f.done': 'Đã thêm {name}. Chọn tài khoản rồi bấm Đăng.',
    'pub.f.again': 'File này đã có, đã chọn lại {name}.',
    'pub.f.tag': 'File',
    'pub.err.file_type': 'Chỉ nhận file video .mp4 hoặc .mov.',
    'pub.err.file_big': 'File quá lớn (tối đa {gb} GB).',
    'pub.err.file_empty': 'File rỗng.',
    'pub.err.file_bad': 'File này không phải video đọc được (hỏng hoặc đổi đuôi).',
    'pub.err.file_short': 'Tải lên bị ngắt giữa chừng. Chọn lại file.',
    'pub.err.upload_busy': 'Đang nhận 1 file khác. Chờ xong rồi chọn tiếp.',
    'pub.err.disk_full': 'Ổ đĩa không đủ chỗ trống để lưu video này.',
    'pub.err.upload_error': 'Không lưu được file. Thử lại.',
    'pub.a.h': 'Đăng lên',
    'pub.a.none': 'Chưa kết nối tài khoản nào. Vào zernio.com kết nối TikTok, Instagram hoặc YouTube rồi bấm Tải lại.',
    'pub.a.reload': 'Tải lại',
    'pub.a.manage': 'Quản lý',
    'pub.a.reconnect': 'Cần kết nối lại',
    'pub.c.h': 'Chú thích',
    'pub.c.m': (v) => `${v.n}/${v.max}`,
    'pub.c.ph': 'Viết vài dòng cho video…',
    'pub.c.ai': 'Viết bằng AI',
    'pub.c.aiBusy': 'AI đang viết…',
    'pub.c.aiNeed': 'Chọn 1 video trước đã.',
    'pub.c.aiOpen': 'Mở Kiểm tra máy',
    'pub.c.aiErr.no_ai': 'Chưa cấu hình AI. Mở Kiểm tra máy để chọn nhà cung cấp AI.',
    'pub.c.aiErr.ai_auth': 'Khoá AI bị từ chối. Mở Kiểm tra máy để dán khoá mới.',
    'pub.c.aiErr.ai_format': 'AI trả chữ chưa đúng dạng. Bấm lại.',
    'pub.c.aiErr.caption_busy': 'AI đang viết cho video khác. Chờ chút rồi bấm lại.',
    'pub.tag.label': 'Hashtag',
    'pub.tag.ph': 'tiền, mẹo, tiết kiệm',
    'pub.w.h': 'Khi nào',
    'pub.w.now': 'Đăng ngay',
    'pub.w.at': 'Hẹn giờ',
    'pub.tt.who': 'TikTok @{u}',
    'pub.tt.whoA': 'Ai được xem trên TikTok @{u}',
    'pub.tt.pick': 'Ai được xem…',
    'pub.tt.loading': 'Đang đọc cài đặt TikTok…',
    'pub.tt.loadErr': 'Không đọc được cài đặt của @{u}.',
    'pub.tt.retry': 'Thử lại',
    'pub.tt.PUBLIC_TO_EVERYONE': 'Mọi người',
    'pub.tt.MUTUAL_FOLLOW_FRIENDS': 'Bạn bè (theo dõi nhau)',
    'pub.tt.FOLLOWER_OF_CREATOR': 'Người theo dõi',
    'pub.tt.SELF_ONLY': 'Chỉ mình tôi',
    'pub.tt.comment': 'Bình luận',
    'pub.tt.duet': 'Duet',
    'pub.tt.stitch': 'Stitch',
    'pub.tt.offM': 'Đã tắt trong app TikTok',
    'pub.tt.consent': 'Tôi đã xem lại video và đồng ý đăng lên TikTok',
    'pub.ai': 'Gắn nhãn làm bằng AI',
    'pub.go': 'Đăng',
    'pub.goAt': 'Hẹn đăng',
    'pub.going': 'Đang tải video lên…',
    'pub.go.m': (v) => `${v.n} tài khoản · ${v.when}`,
    'pub.go.now': 'đăng ngay',
    'pub.go.busy': 'Đừng đóng app khi đang tải',
    'pub.go.video': 'Bước tiếp: chọn 1 video',
    'pub.go.acc': 'Bước tiếp: tick tài khoản',
    'pub.go.privacy': 'Bước tiếp: chọn ai xem TikTok',
    'pub.go.tt': 'Bước tiếp: xác nhận TikTok',
    'pub.go.time': 'Bước tiếp: chọn giờ hẹn',
    'pub.go.done': 'Đã gửi. Xem kết quả ở mục Đã gửi',
    'pub.go.again': 'Bài này đã gửi rồi, không đăng lần 2',
    'pub.need.video': 'Chọn 1 video.',
    'pub.need.acc': 'Tick ít nhất 1 tài khoản.',
    'pub.need.privacy': 'Chọn ai được xem video trên TikTok.',
    'pub.need.tt': 'Tick ô xác nhận của TikTok.',
    'pub.need.time': 'Chọn giờ hẹn trong tương lai.',
    // tự động đăng
    'pub.au.sw': 'Tự động đăng',
    'pub.au.h': 'Video dựng xong tự đăng',
    'pub.au.now': 'Ngay',
    'pub.au.at': 'Giờ cố định',
    'pub.au.time': 'Giờ đăng mỗi ngày',
    'pub.au.tt': 'TikTok: video vào hộp nháp, bạn bấm đăng trong app TikTok',
    'pub.au.need': 'Chọn ít nhất 1 tài khoản để tự đăng',
    'pub.au.ready': (v) => `AI viết chú thích rồi đăng lên ${v.n} tài khoản`,
    'pub.au.saveErr': 'Chưa lưu được cài đặt. Thử lại.',
    // kết quả
    'pub.r.h': 'Đã gửi',
    'pub.r.none': 'Chưa đăng video nào từ máy này.',
    'pub.r.more': (v) => `Xem thêm (${v.n})`,
    'pub.st.pending': 'Chờ tới giờ',
    'pub.st.publishing': 'Đang đăng',
    'pub.st.published': 'Đã đăng',
    'pub.st.failed': 'Lỗi',
    'pub.st.cancelled': 'Đã huỷ',
    'pub.st.draft': 'Trong hộp nháp',
    'pub.r.view': 'Xem bài',
    'pub.r.retry': 'Đăng lại',
    'pub.r.refresh': 'Cập nhật',
    'pub.r.at': 'Hẹn {t}',
    'pub.r.auto': 'Tự động',
    'pub.r.autoFail': 'Không tự đăng được',
    'pub.r.unknown': 'Không rõ, kiểm trên Zernio',
    'pub.r.unknownM': 'Lumreels mất kết nối khi đang gửi bài này. Xem trên Zernio, hoặc bấm Đăng lại (không tạo bài trùng).',
    'pub.r.zernio': 'Mở Zernio',
    'pub.c.over': (v) => `Dài hơn giới hạn ${v.max} ký tự của ${v.p}`,
    'pub.au.ask': 'Bật Tự động đăng?',
    'pub.au.askM': 'Video dựng xong sẽ tự đăng. Các mạng khác sẽ đăng công khai ngay; TikTok vào hộp nháp.',
    'pub.au.yes': 'Bật',
    'pub.au.no': 'Thôi',
    'pub.r.held': 'Đang giữ: tài khoản cần kết nối lại',
    'pub.r.heldCap': 'Đủ 15 video/24 giờ: Zernio tự đăng khi có chỗ',
    // lỗi theo mã server (publish/zernio.mjs ERR_MSG / FIX_MSG)
    'pub.err.no_key': 'Chưa có khoá Zernio. Dán khoá ở trên.',
    'pub.err.bad_key': 'Khoá Zernio sai hoặc đã bị thu hồi. Bấm Đổi khoá, dán khoá mới.',
    'pub.err.rate_limited': 'Đăng quá nhanh: tối đa 25 bài/giờ mỗi tài khoản. Hẹn giờ muộn hơn.',
    'pub.err.duplicate': 'Bài giống hệt đã đăng hoặc đã hẹn trên tài khoản này trong 24 giờ qua. Đổi chữ hoặc đợi 24 giờ.',
    'pub.err.busy': 'Bài này đang được gửi. Chờ vài giây rồi bấm Cập nhật.',
    'pub.err.read_only': 'Khoá này chỉ đọc, không đăng được.',
    'pub.err.network': 'Không kết nối được Zernio. Kiểm tra mạng rồi thử lại.',
    'pub.err.no_ai': 'Chưa cấu hình AI để viết chú thích. Mở Kiểm tra máy.',
    'pub.err.no_account': 'Chưa chọn tài khoản cho Tự động đăng.',
    'pub.err.shape': 'Khoá Zernio không đúng dạng: dán nguyên khoá bắt đầu bằng sk_ hoặc zrk_, không có dấu cách.',
    'pub.fix.auth_expired': 'Kết nối hết hạn: vào zernio.com kết nối lại, rồi bấm Đăng lại.',
    'pub.fix.user_content': 'Video hoặc chữ chưa hợp yêu cầu của nền tảng. Sửa rồi đăng lại.',
    'pub.fix.user_abuse': 'Nền tảng cho là đăng quá dày. Đợi vài giờ rồi đăng lại.',
    'pub.fix.platform_rate_limit': 'Nền tảng đang giới hạn lượt đăng. Thử lại sau.',
    'pub.fix.quota_exhausted': 'Hết lượt đăng trong ngày của nền tảng. Mai đăng lại.',
    'pub.fix.account_issue': 'Tài khoản chưa đúng loại (Instagram cần tài khoản chuyên nghiệp). Sửa trên nền tảng.',
    'pub.fix.platform_rejected': 'Nền tảng từ chối nội dung theo chính sách. Đổi nội dung.',
    'pub.fix.platform_error': 'Nền tảng lỗi tạm thời. Bấm Đăng lại sau ít phút.',
    'pub.fix.system_error': 'Zernio lỗi tạm thời. Bấm Đăng lại.',
    'pub.fix.unknown': 'Lỗi chưa rõ. Xem chi tiết rồi thử lại.',
  }, {
    'pub.aria': 'Publish to social media',
    'pub.h': 'Publish to social media',
    'pub.by': 'Powered by Zernio',
    'pub.loading': 'Loading…',
    'pub.loadErr': 'Could not reach LumReels. Reload the page.',
    'pub.mock': 'Demo: fake Zernio, nothing is posted',
    'pub.s1': 'Create a Zernio account',
    'pub.s1m': 'First 2 accounts free',
    'pub.s2': 'Connect TikTok, Instagram, YouTube',
    'pub.s2m': 'Done on zernio.com',
    'pub.s3': 'Paste your API key here',
    'pub.s3m': 'Dashboard > API keys',
    'pub.signup': 'Create a Zernio account (first 2 accounts free)',
    'pub.keysLink': 'Open the API keys page',
    'pub.keyLabel': 'Zernio key',
    'pub.keyPh': 'sk_… or zrk_…',
    'pub.keyMicro': 'Stored on this computer only',
    'pub.keySave': 'Save and check key',
    'pub.keyChecking': 'Checking…',
    'pub.key.ok': 'Key {hint} works.',
    'pub.key.bad': 'Key {hint} was rejected. Create a new key and paste it.',
    'pub.key.warn': 'Could not check key {hint}. Check your connection.',
    'pub.key.ro': 'Key {hint} is read-only and cannot post. Create a read & write key.',
    'pub.key.origin': 'Key {hint} was saved for {saved}, the app now calls {now}. Paste the key again to use it here.',
    'pub.key.badNew': 'New key {new} was rejected. Still using key {hint}.',
    'pub.key.roNew': 'New key {new} is read-only and cannot post. Still using key {hint}.',
    'pub.key.badOnly': 'Key {new} was rejected and not saved. Create a new key and paste it.',
    'pub.key.roOnly': 'Key {new} is read-only and was not saved. Create a read & write key.',
    'pub.keyNow': 'Key {hint}',
    'pub.keyEnv': 'Key {hint} (environment variable)',
    'pub.keyChange': 'Change key',
    'pub.keyRemove': 'Remove key',
    'pub.keyCancel': 'Cancel',
    'pub.v.h': 'Video',
    'pub.v.m': 'Pick one finished video',
    'pub.v.none': 'No finished video yet. Make one in From a template, then come back.',
    'pub.v.more': 'Show more',
    'pub.v.pick': 'Pick video: {name}',
    'pub.f.btn': 'Use a video file',
    'pub.f.big': 'Choose a video file on this computer',
    'pub.f.hint': 'MP4 or MOV, up to {gb} GB. No AI needed.',
    'pub.f.none': 'No finished video yet. Use a video file you already have, or make one in From a template.',
    'pub.f.up': 'Uploading {pct}%',
    'pub.f.check': 'Checking the file…',
    'pub.f.done': 'Added {name}. Pick an account, then press Publish.',
    'pub.f.again': 'This file was already added. Selected {name} again.',
    'pub.f.tag': 'File',
    'pub.err.file_type': 'Only .mp4 or .mov video files.',
    'pub.err.file_big': 'File too large (max {gb} GB).',
    'pub.err.file_empty': 'The file is empty.',
    'pub.err.file_bad': 'This file is not a readable video (damaged or renamed).',
    'pub.err.file_short': 'The upload stopped halfway. Choose the file again.',
    'pub.err.upload_busy': 'Another file is uploading. Wait for it, then try again.',
    'pub.err.disk_full': 'Not enough free disk space to save this video.',
    'pub.err.upload_error': 'Could not save the file. Try again.',
    'pub.a.h': 'Post to',
    'pub.a.none': 'No connected accounts yet. Connect TikTok, Instagram or YouTube on zernio.com, then press Reload.',
    'pub.a.reload': 'Reload',
    'pub.a.manage': 'Manage',
    'pub.a.reconnect': 'Needs reconnecting',
    'pub.c.h': 'Caption',
    'pub.c.m': (v) => `${v.n}/${v.max}`,
    'pub.c.ph': 'A few lines for the video…',
    'pub.c.ai': 'Write with AI',
    'pub.c.aiBusy': 'AI is writing…',
    'pub.c.aiNeed': 'Pick a video first.',
    'pub.c.aiOpen': 'Open System check',
    'pub.c.aiErr.no_ai': 'No AI set up yet. Open System check to pick an AI provider.',
    'pub.c.aiErr.ai_auth': 'The AI key was rejected. Open System check and paste a new key.',
    'pub.c.aiErr.ai_format': 'The AI answer was not in the right shape. Try again.',
    'pub.c.aiErr.caption_busy': 'The AI is writing for another video. Wait a moment, then try again.',
    'pub.tag.label': 'Hashtags',
    'pub.tag.ph': 'money, tips, saving',
    'pub.w.h': 'When',
    'pub.w.now': 'Post now',
    'pub.w.at': 'Schedule',
    'pub.tt.who': 'TikTok @{u}',
    'pub.tt.whoA': 'Who can watch on TikTok @{u}',
    'pub.tt.pick': 'Who can watch…',
    'pub.tt.loading': 'Reading TikTok settings…',
    'pub.tt.loadErr': 'Could not read the settings of @{u}.',
    'pub.tt.retry': 'Try again',
    'pub.tt.PUBLIC_TO_EVERYONE': 'Everyone',
    'pub.tt.MUTUAL_FOLLOW_FRIENDS': 'Friends (mutual follows)',
    'pub.tt.FOLLOWER_OF_CREATOR': 'Followers',
    'pub.tt.SELF_ONLY': 'Only me',
    'pub.tt.comment': 'Comments',
    'pub.tt.duet': 'Duet',
    'pub.tt.stitch': 'Stitch',
    'pub.tt.offM': 'Turned off in the TikTok app',
    'pub.tt.consent': 'I have reviewed the video and agree to post it on TikTok',
    'pub.ai': 'Label as made with AI',
    'pub.go': 'Publish',
    'pub.goAt': 'Schedule',
    'pub.going': 'Uploading the video…',
    'pub.go.m': (v) => `${v.n} account${v.n === 1 ? '' : 's'} · ${v.when}`,
    'pub.go.now': 'post now',
    'pub.go.busy': 'Keep the app open while uploading',
    'pub.go.video': 'Next: pick a video',
    'pub.go.acc': 'Next: tick accounts',
    'pub.go.privacy': 'Next: choose TikTok audience',
    'pub.go.tt': 'Next: confirm for TikTok',
    'pub.go.time': 'Next: pick a time',
    'pub.go.done': 'Sent. See the results under Sent',
    'pub.go.again': 'Already sent, not posted twice',
    'pub.need.video': 'Pick a video.',
    'pub.need.acc': 'Tick at least one account.',
    'pub.need.privacy': 'Choose who can watch the video on TikTok.',
    'pub.need.tt': 'Tick the TikTok confirmation box.',
    'pub.need.time': 'Pick a time in the future.',
    'pub.au.sw': 'Auto-publish',
    'pub.au.h': 'Post each video when it finishes',
    'pub.au.now': 'Right away',
    'pub.au.at': 'Fixed time',
    'pub.au.time': 'Daily posting time',
    'pub.au.tt': 'TikTok: the video goes to your drafts, you post it in the TikTok app',
    'pub.au.need': 'Pick at least one account to auto-publish',
    'pub.au.ready': (v) => `The AI writes the caption, then posts to ${v.n} account${v.n === 1 ? '' : 's'}`,
    'pub.au.saveErr': 'Settings not saved. Try again.',
    'pub.r.h': 'Sent',
    'pub.r.none': 'Nothing published from this computer yet.',
    'pub.r.more': (v) => `Show more (${v.n})`,
    'pub.st.pending': 'Scheduled',
    'pub.st.publishing': 'Publishing',
    'pub.st.published': 'Published',
    'pub.st.failed': 'Failed',
    'pub.st.cancelled': 'Cancelled',
    'pub.st.draft': 'In drafts',
    'pub.r.view': 'View post',
    'pub.r.retry': 'Retry',
    'pub.r.refresh': 'Refresh',
    'pub.r.at': 'Scheduled {t}',
    'pub.r.auto': 'Auto',
    'pub.r.autoFail': 'Could not auto-publish',
    'pub.r.unknown': 'Unknown, check on Zernio',
    'pub.r.unknownM': 'Lumreels lost the connection while sending this post. Check Zernio, or press Retry (no duplicate post).',
    'pub.r.zernio': 'Open Zernio',
    'pub.c.over': (v) => `Longer than the ${v.max} character limit of ${v.p}`,
    'pub.au.ask': 'Turn on auto-publish?',
    'pub.au.askM': 'Each finished video posts by itself. Other networks post publicly right away; TikTok goes to your drafts.',
    'pub.au.yes': 'Turn on',
    'pub.au.no': 'Cancel',
    'pub.r.held': 'On hold: account needs reconnecting',
    'pub.r.heldCap': '15 videos in 24 hours: Zernio posts it when a slot frees',
    'pub.err.no_key': 'No Zernio key yet. Paste one above.',
    'pub.err.bad_key': 'The Zernio key is wrong or revoked. Press Change key and paste a new one.',
    'pub.err.rate_limited': 'Posting too fast: at most 25 posts an hour per account. Schedule it later.',
    'pub.err.duplicate': 'The same post was already posted or scheduled on this account in the last 24 hours. Change the text or wait 24 hours.',
    'pub.err.busy': 'This post is still being sent. Wait a few seconds, then press Refresh.',
    'pub.err.read_only': 'This key is read-only and cannot post.',
    'pub.err.network': 'Could not reach Zernio. Check your connection and try again.',
    'pub.err.no_ai': 'No AI set up to write the caption. Open System check.',
    'pub.err.no_account': 'No account picked for Auto-publish.',
    'pub.err.shape': 'That is not a Zernio key: paste the whole key, starting with sk_ or zrk_, with no spaces.',
    'pub.fix.auth_expired': 'Connection expired: reconnect on zernio.com, then press Retry.',
    'pub.fix.user_content': 'The video or text does not meet the platform rules. Fix it and post again.',
    'pub.fix.user_abuse': 'The platform thinks you post too often. Wait a few hours and retry.',
    'pub.fix.platform_rate_limit': 'The platform is limiting posts. Try again later.',
    'pub.fix.quota_exhausted': 'The platform daily quota is used up. Retry tomorrow.',
    'pub.fix.account_issue': 'Wrong account type (Instagram needs a professional account). Fix it on the platform.',
    'pub.fix.platform_rejected': 'The platform rejected the content under its policy. Change the content.',
    'pub.fix.platform_error': 'Temporary platform error. Press Retry in a few minutes.',
    'pub.fix.system_error': 'Temporary Zernio error. Press Retry.',
    'pub.fix.unknown': 'Unknown error. Check the details and retry.',
  });

  const root = document.getElementById('publishTab');
  if (!root) return;
  const SHORT = { tiktok: 'TT', instagram: 'IG', youtube: 'YT', facebook: 'FB', threads: 'TH', twitter: 'X', linkedin: 'IN', pinterest: 'PI', bluesky: 'BS', snapchat: 'SC' };
  const VID_SHOW = 16; // số video hiện trước trong dải (còn lại: "Xem thêm")
  const POSTS_SHOW = 2; // số bài hiện trước ở mục Đã gửi
  /** Phần người dùng điền: gửi xong thì về trống (chống bấm Đăng lần 2 với cùng nội dung). */
  const blankForm = () => ({ pick: null, picked: new Set(), caption: '', captionFor: null, capEdited: false, tags: '', when: 'now', at: '', tt: false, ttOpt: {}, ai: false });
  const S = {
    state: null, videos: null, accounts: null, accErr: null, posts: [], ...blankForm(), limits: {}, busy: false, err: '', note: '', postErr: {},
    keyEdit: false, keyBusy: false, keyMsg: null, showAll: false, showAllPosts: false, loaded: false, timer: null, vidGrid: null,
    capBusy: null, capErr: null, drafts: {}, auto: null, autoErr: false, autoAsk: false, up: null, upMsg: null, loading: false, autoSetup: false,
  };

  // ---- dựng DOM nhỏ gọn ----
  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) { if (v === false || v === null || v === undefined) continue; n.setAttribute(k, v === true ? '' : v); }
    return n;
  }
  const micro = (text, cls = '') => el('p', 'pb-micro ' + cls, text);
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = {};
    try { j = await r.json(); } catch { /* bỏ qua */ }
    if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.code = j.code; e.body = j; throw e; }
    return j;
  }
  const hasKey = (k) => I.t(k) !== k;
  const errText = (e) => (e?.code && hasKey('pub.err.' + e.code) ? t('pub.err.' + e.code) : I.srv(e?.message || String(e)));
  const fmtTime = (iso) => { try { return new Date(iso).toLocaleString(I.locale, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); } catch { return iso; } };
  const pad = (n) => String(n).padStart(2, '0');
  const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const pickedTikTok = () => (S.accounts || []).filter((a) => a.platform === 'tiktok' && S.picked.has(a.id));
  const ttOpt = (id) => (S.ttOpt[id] ||= { privacyLevel: '', allowComment: false, allowDuet: false, allowStitch: false });

  // ---- nạp dữ liệu ----
  async function load() {
    S.loaded = true; S.loading = true;
    render(); // khung chờ trong lúc hỏi server
    try { S.state = await api('GET', '/api/publish/state'); S.auto = S.state.auto || null; } catch { S.state = null; S.loading = false; render(); return; }
    S.loading = false;
    render();
    const jobs = [api('GET', '/api/publish/videos').then((j) => { S.videos = j.videos; }).catch(() => { S.videos = []; })];
    if (!needKey()) jobs.push(loadAccounts(), loadPosts());
    await Promise.all(jobs);
    applyHashPick();
    render();
    poll();
  }
  async function loadAccounts() {
    S.accErr = null;
    try { S.accounts = (await api('GET', '/api/publish/accounts')).accounts; } catch (e) { S.accounts = []; S.accErr = e; }
    for (const id of [...S.picked]) if (!S.accounts.some((a) => a.id === id && a.ok)) S.picked.delete(id);
    S.limits = {};
    for (const a of pickedTikTok()) loadLimits(a.id);
  }
  /** Cài đặt đăng của 1 tài khoản TikTok (chế độ hiển thị được chọn, ô creator đã tắt). Đọc 1 lần mỗi lần tải danh sách tài khoản. */
  async function loadLimits(id) {
    if (S.limits[id]?.data || S.limits[id]?.loading) return;
    S.limits[id] = { loading: true };
    try {
      const data = await api('GET', `/api/publish/accounts/${encodeURIComponent(id)}/limits`);
      S.limits[id] = { data };
      // bỏ lựa chọn không còn hợp lệ (vd. creator vừa tắt bình luận)
      const o = ttOpt(id);
      if (o.privacyLevel && !data.privacyLevels.some((l) => l.value === o.privacyLevel)) o.privacyLevel = '';
      if (!data.interactions.comment) o.allowComment = false;
      if (!data.interactions.duet) o.allowDuet = false;
      if (!data.interactions.stitch) o.allowStitch = false;
    } catch (e) { S.limits[id] = { err: e }; }
    if (S.picked.has(id)) render();
  }
  async function loadPosts() {
    try { S.posts = (await api('GET', '/api/publish/posts')).posts; } catch { S.posts = []; }
  }
  /** #publish/job/<id> → chọn sẵn video đó. */
  function applyHashPick() {
    const m = /^#publish\/((?:job|edit|file)\/[\w-]{1,80})$/.exec(location.hash);
    if (m && S.videos?.some((v) => v.ref === m[1])) { pickVideo(m[1]); history.replaceState(null, '', '#publish'); }
  }
  /**
   * Chú thích + hashtag giữ RIÊNG cho từng video (S.drafts[ref]): đổi video rồi quay lại vẫn thấy đúng chữ đã sửa.
   * Video chưa có bản nào → chữ gốc của video, hashtag trống → AI tự viết (writeAi auto).
   */
  const saveDraft = () => { if (S.captionFor) S.drafts[S.captionFor] = { ...S.drafts[S.captionFor], caption: S.caption, tags: S.tags, capEdited: S.capEdited }; };
  function pickVideo(ref) {
    if (S.captionFor && S.captionFor !== ref) saveDraft();
    S.pick = ref; S.note = ''; S.capErr = null;
    const v = S.videos?.find((x) => x.ref === ref);
    if (S.captionFor !== ref) {
      // chú thích điền sẵn: bản nháp của video đó, không có thì chỉ từ kịch bản (video dựng từ mẫu); file tự tải lên / edit: không lấy tên file làm chú thích
      const d = S.drafts[ref];
      S.caption = d ? d.caption : (v?.caption || (v?.kind === 'job' ? v.title || '' : '')); S.tags = d ? d.tags : ''; S.capEdited = d ? d.capEdited : false; S.captionFor = ref;
    }
    if (S.videos && S.videos.findIndex((x) => x.ref === ref) >= VID_SHOW) S.showAll = true;
    autoAiIfEmpty();
  }
  /**
   * Video đang chọn chưa có hashtag → AI tự viết (không ghi đè chú thích người dùng đã sửa).
   * File tự tải lên: không tự gọi AI (chỉ có tên file; người dùng tự viết hoặc bấm "Viết bằng AI").
   */
  function autoAiIfEmpty() {
    const v = S.videos?.find((x) => x.ref === S.pick);
    if (S.pick && v?.kind !== 'file' && !S.tags.trim() && !S.capBusy && S.state && !needKey() && !S.drafts[S.pick]?.aiTried) writeAi(S.pick, { auto: true });
  }
  /**
   * Tự hỏi lại trạng thái bài (chỉ khi tab đang mở): đang đăng → 5 giây/lần (trong 2 giờ đầu);
   * chỉ còn bài hẹn giờ / Zernio đang giữ → 60 giây/lần.
   */
  function poll() {
    clearTimeout(S.timer);
    if (root.hidden) return;
    const has = (p, st) => (p.legs || []).some((l) => l.state === st);
    const fast = S.posts.filter((p) => p.postId && has(p, 'publishing') && Date.now() - Date.parse(p.createdAt) < 2 * 3600_000);
    const live = fast.length ? fast : S.posts.filter((p) => p.postId && has(p, 'pending'));
    // Tự động đăng đang bật: hỏi lại danh sách mỗi 30 giây để thấy bài vừa tự đăng
    if (!live.length) { if (S.auto?.enabled) S.timer = setTimeout(async () => { await loadPosts(); renderResults(); poll(); }, 30000); return; }
    S.timer = setTimeout(async () => {
      for (const p of live.slice(0, 5)) {
        try { replacePost(await api('GET', `/api/publish/posts/${encodeURIComponent(p.postId)}`)); delete S.postErr[p.postId]; } catch (e) { S.postErr[p.postId] = errText(e); }
      }
      if (S.auto?.enabled) await loadPosts();
      renderResults(); poll();
    }, fast.length ? 5000 : 60000);
  }
  function replacePost(rec) {
    const i = S.posts.findIndex((p) => p.postId === rec.postId);
    if (i >= 0) S.posts[i] = { ...S.posts[i], ...rec }; else S.posts.unshift(rec);
  }

  // ---- vẽ ----
  function render() {
    const keep = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    root.replaceChildren(head());
    if (!S.state && (S.loading || !S.loaded)) { root.append(skeleton()); return; }
    if (!S.state) { root.append(el('p', 'pb-note pb-bad', t('pub.loadErr'), { role: 'alert' })); return; }
    if (needKey()) root.append(keyView());
    else root.append(mainView());
    if (keep) root.querySelector(`[data-f="${CSS.escape(keep)}"]`)?.focus();
  }
  /** Hiện ô khoá: chưa có khoá dùng được, đang đổi khoá, hoặc khoá đang dùng bị Zernio từ chối. */
  const needKey = () => !S.state.key.usable || S.keyEdit || S.state.check?.valid === false || !!S.state.check?.readOnly;
  function head() {
    const h = el('div', 'pb-head');
    const tl = el('div', 'pb-head-t');
    tl.append(el('h2', 'pb-title', t('pub.h')));
    if (S.state?.mock) tl.append(el('span', 'pb-demo', t('pub.mock')));
    else if (S.state) tl.append(el('a', 'pb-micro', t('pub.by'), { href: S.state.refUrl, target: '_blank', rel: 'noopener' }));
    h.append(tl);
    if (S.state && !needKey()) {
      const k = el('div', 'pb-key');
      k.append(autoSwitch());
      k.append(el('span', 'pb-micro', t(S.state.key.source === 'env' ? 'pub.keyEnv' : 'pub.keyNow', { hint: S.state.key.hint })));
      const ch = el('button', 'pb-link', t('pub.keyChange'), { type: 'button', 'data-f': 'keyChange' });
      ch.addEventListener('click', () => { S.keyEdit = true; S.keyMsg = null; render(); root.querySelector('[data-f="key"]')?.focus(); });
      k.append(ch);
      h.append(k);
    }
    return h;
  }

  function keyView() {
    const box = el('div', 'pb-onboard');
    const steps = el('ol', 'pb-steps');
    [['1', 'pub.s1', 'pub.s1m'], ['2', 'pub.s2', 'pub.s2m'], ['3', 'pub.s3', 'pub.s3m']].forEach(([n, a, b]) => {
      const li = el('li', 'pb-step');
      li.append(el('span', 'pb-num', n, { 'aria-hidden': 'true' }), el('b', null, t(a)), micro(t(b)));
      steps.append(li);
    });
    box.append(steps);
    const links = el('div', 'pb-links');
    const su = el('a', 'pb-signup', t('pub.signup'), { href: S.state.refUrl, target: '_blank', rel: 'noopener' });
    const kl = el('a', 'pb-link', t('pub.keysLink'), { href: S.state.keysUrl, target: '_blank', rel: 'noopener' });
    links.append(su, kl);
    box.append(links);

    const form = el('form', 'pb-keyform');
    const lab = el('label', 'pb-label', t('pub.keyLabel'), { for: 'pbKey' });
    const inp = el('input', 'pb-in', null, { id: 'pbKey', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: t('pub.keyPh'), 'data-f': 'key', 'aria-describedby': 'pbKeyMsg' });
    const m = S.keyMsg || keyMsgFrom(S.state);
    const msg = el('p', 'pb-micro' + (m?.bad ? ' pb-bad' : ''), m ? m.text : t('pub.keyMicro'), { id: 'pbKeyMsg', role: m ? 'status' : null });
    const go = el('button', 'pb-pri', S.keyBusy ? t('pub.keyChecking') : t('pub.keySave'), { type: 'submit', disabled: S.keyBusy });
    form.append(lab, inp, msg, go);
    if (S.state.key.present) {
      const row = el('div', 'pb-row');
      if (S.keyEdit) { const c = el('button', 'pb-link', t('pub.keyCancel'), { type: 'button' }); c.addEventListener('click', () => { S.keyEdit = false; S.keyMsg = null; render(); }); row.append(c); }
      if (S.state.key.source === 'app') { const rm = el('button', 'pb-link', t('pub.keyRemove'), { type: 'button' }); rm.addEventListener('click', removeKey); row.append(rm); }
      form.append(row);
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); saveKey(inp.value.trim()); });
    box.append(form);
    return box;
  }
  /** Câu về khoá đang lưu (khoá lưu cho địa chỉ API khác: nói rõ cả 2 địa chỉ). */
  function keyMsgFrom(st) {
    const c = st.check; const hint = st.key.hint;
    if (!st.key.present) return null;
    if (st.key.reason === 'origin') return { text: t('pub.key.origin', { hint, saved: st.key.savedFor || '?', now: st.apiHost || '?' }), bad: true };
    if (!c) return null;
    if (c.valid === true) return c.readOnly ? { text: t('pub.key.ro', { hint }), bad: true } : { text: t('pub.key.ok', { hint }), bad: false };
    if (c.valid === false) return { text: t('pub.key.bad', { hint }), bad: true };
    return { text: t('pub.key.warn', { hint }), bad: true };
  }
  async function saveKey(key) {
    if (!key) { S.keyMsg = { text: t('pub.err.no_key'), bad: true }; render(); return; }
    S.keyBusy = true; render();
    try {
      const st = await api('POST', '/api/publish/key', { key });
      S.state = st; S.auto = st.auto || S.auto; S.keyMsg = null; S.keyEdit = false; S.accounts = null;
      await Promise.all([loadAccounts(), loadPosts()]);
      poll();
    } catch (e) {
      // Server kiểm trước rồi mới lưu: khoá hỏng không đè khoá cũ. Nói rõ khoá nào bị từ chối, khoá nào vẫn dùng.
      const b = e.body;
      if (b && b.saved === false && b.key) {
        S.state = { ...S.state, key: b.key, check: b.check, apiHost: b.apiHost };
        const nw = '…' + key.slice(-4); const ro = b.code === 'read_only';
        const kept = b.key.usable && b.check?.valid !== false;
        S.keyMsg = b.tried?.valid === null ? { text: errText(e), bad: true }
          : { text: kept ? t(ro ? 'pub.key.roNew' : 'pub.key.badNew', { new: nw, hint: b.key.hint }) : t(ro ? 'pub.key.roOnly' : 'pub.key.badOnly', { new: nw }), bad: true };
        S.keyEdit = true;
      } else S.keyMsg = { text: errText(e), bad: true };
    }
    S.keyBusy = false; render();
  }
  async function removeKey() {
    try { S.state = await api('DELETE', '/api/publish/key'); } catch (e) { S.keyMsg = { text: errText(e), bad: true }; }
    S.keyEdit = false; S.accounts = null; render();
  }

  /** Tiêu đề nhỏ của 1 khối (+ nút/link bên phải). */
  function section(title, body, cls = '', extra = null) {
    const s = el('section', 'pb-sec ' + cls);
    const h = el('div', 'pb-sec-h');
    h.append(el('h3', null, title));
    if (extra) h.append(extra);
    s.append(h, body);
    return s;
  }

  function mainView() {
    const wrap = el('div', 'pb-main');
    const left = el('div', 'pb-col');
    left.append(videoSec(), accSec());
    if (pickedTikTok().length) left.append(ttSec());
    left.append(resultsSec());
    const right = el('div', 'pb-col pb-right' + (S.auto?.enabled || S.autoSetup || S.autoAsk ? ' auto-on' : ''));
    if (S.autoAsk) right.append(autoAskBox());
    else if (S.auto?.enabled || S.autoSetup) right.append(autoPanel());
    const form = el('div', 'pb-form');
    form.append(captionSec(), whenSec(), goSec());
    right.append(form);
    wrap.append(left, right);
    return wrap;
  }

  // ---- Tự động đăng ----
  function autoSwitch() {
    const on = !!S.auto?.enabled;
    const b = el('button', 'pb-switch' + (on ? ' on' : ''), null, { type: 'button', role: 'switch', 'aria-checked': String(on), 'data-f': 'autoSw' });
    b.append(el('span', 'pb-knob', null, { 'aria-hidden': 'true' }), el('span', null, t('pub.au.sw')));
    b.addEventListener('click', () => {
      if (on || S.autoSetup || S.autoAsk) { S.autoSetup = false; S.autoAsk = false; if (on) saveAuto({ enabled: false }); else render(); return; }
      // bật lần đầu: hỏi lại 1 lần (các mạng khác đăng công khai ngay)
      let ack = false; try { ack = localStorage.getItem('lumreels.autoAck') === '1'; } catch { /* chế độ riêng tư */ }
      if (ack) autoTurnOn(); else { S.autoAsk = true; render(); root.querySelector('[data-f="au-yes"]')?.focus(); }
    });
    return b;
  }
  /** Bật: đã có tài khoản → bật luôn; chưa có → chỉ mở khung chọn (server không cho bật khi chưa có tài khoản), tick tài khoản đầu tiên thì bật. */
  function autoTurnOn() {
    if (S.auto?.accountIds?.length) saveAuto({ enabled: true });
    else { S.autoSetup = true; render(); }
  }
  function autoAskBox() {
    const box = el('section', 'pb-auto pb-ask', null, { role: 'alertdialog', 'aria-labelledby': 'pbAskH', 'aria-describedby': 'pbAskM' });
    box.append(el('b', 'pb-auto-h', t('pub.au.ask'), { id: 'pbAskH' }), el('p', 'pb-micro', t('pub.au.askM'), { id: 'pbAskM' }));
    const row = el('div', 'pb-auto-row');
    const yes = el('button', 'pb-sec-btn pb-aib', t('pub.au.yes'), { type: 'button', 'data-f': 'au-yes' });
    yes.addEventListener('click', () => { try { localStorage.setItem('lumreels.autoAck', '1'); } catch { /* bỏ qua */ } S.autoAsk = false; autoTurnOn(); });
    const no = el('button', 'pb-link', t('pub.au.no'), { type: 'button', 'data-f': 'au-no' });
    no.addEventListener('click', () => { S.autoAsk = false; render(); });
    row.append(yes, no);
    box.append(row);
    return box;
  }
  async function saveAuto(patch) {
    const prev = S.auto;
    const next = { ...(S.auto || { enabled: false, accountIds: [], when: 'now', time: '19:00', aiLabel: false }), ...patch };
    if (S.autoSetup && next.accountIds.length) next.enabled = true; // đang mở khung chọn: tick tài khoản đầu tiên là bật
    if (next.enabled && !next.accountIds.length) { next.enabled = false; S.autoSetup = true; } // bỏ tick hết: tắt, giữ khung mở
    S.auto = next;
    S.autoErr = false;
    render();
    try { S.auto = await api('POST', '/api/publish/auto', S.auto); if (S.auto.enabled) S.autoSetup = false; } catch { S.auto = prev; S.autoErr = true; }
    render(); poll();
  }
  function autoPanel() {
    const a = S.auto;
    const box = el('section', 'pb-auto', null, { 'aria-label': t('pub.au.sw') });
    const row = el('div', 'pb-auto-row');
    row.append(el('b', 'pb-auto-h', t('pub.au.h')));
    // tài khoản (chỉ tài khoản dùng được)
    const accs = el('div', 'pb-chips', null, { role: 'group', 'aria-label': t('pub.a.h') });
    for (const acc of (S.accounts || []).filter((x) => x.ok)) {
      const on = a.accountIds.includes(acc.id);
      const lab = el('label', 'pb-chip' + (on ? ' on' : ''));
      const cb = el('input', null, null, { type: 'checkbox', 'data-f': 'au-' + acc.id });
      cb.checked = on;
      cb.addEventListener('change', () => saveAuto({ accountIds: cb.checked ? [...a.accountIds, acc.id] : a.accountIds.filter((x) => x !== acc.id) }));
      lab.append(cb, el('span', 'pb-av', SHORT[acc.platform] || acc.platform.slice(0, 2).toUpperCase(), { 'aria-hidden': 'true' }), el('span', null, '@' + acc.username));
      accs.append(lab);
    }
    row.append(accs);
    const seg = el('div', 'pb-seg', null, { role: 'radiogroup', 'aria-label': t('pub.w.h') });
    for (const k of ['now', 'at']) {
      const b = el('button', 'pb-segb' + (a.when === k ? ' on' : ''), t(k === 'now' ? 'pub.au.now' : 'pub.au.at'), { type: 'button', role: 'radio', 'aria-checked': String(a.when === k), 'data-f': 'au-w-' + k });
      b.addEventListener('click', () => { if (a.when !== k) saveAuto({ when: k }); });
      seg.append(b);
    }
    row.append(seg);
    if (a.when === 'at') {
      const tm = el('input', 'pb-in pb-time', null, { type: 'time', 'aria-label': t('pub.au.time'), 'data-f': 'au-time' });
      tm.value = a.time;
      tm.addEventListener('change', () => { if (/^\d{2}:\d{2}$/.test(tm.value)) saveAuto({ time: tm.value }); });
      row.append(tm);
    }
    row.append(check('au-ai', t('pub.ai'), a.aiLabel, (v) => saveAuto({ aiLabel: v })));
    box.append(row);
    const hasTT = (S.accounts || []).some((x) => x.platform === 'tiktok' && a.accountIds.includes(x.id));
    const line = S.autoErr ? t('pub.au.saveErr') : !a.accountIds.length ? t('pub.au.need') : t('pub.au.ready', { n: a.accountIds.length });
    const foot = el('div', 'pb-auto-foot');
    foot.append(el('p', 'pb-micro' + (S.autoErr || !a.accountIds.length ? ' pb-bad' : ''), line, { role: 'status' }));
    if (hasTT || !a.accountIds.length) foot.append(micro(t('pub.au.tt'), 'pb-auto-tt'));
    box.append(foot);
    return box;
  }

  // Dải video dựng 1 lần rồi giữ lại: bấm chọn chỉ đổi class (không tải lại ảnh/video của mọi thẻ).
  function videoSec() {
    const box = el('div');
    if (!S.videos) { box.append(el('p', 'pb-note', t('pub.loading'))); return section(t('pub.v.h'), box); }
    if (!S.videos.length) {
      // máy chưa dựng video nào: lối chính là dùng 1 file có sẵn
      const empty = el('div', 'pb-fempty');
      const hint = micro(t('pub.f.hint', { gb: maxGb() }));
      hint.id = 'pbFileHintV';
      empty.append(el('p', 'pb-fe-t', t('pub.f.none')), fileButton(true), upStatus() || hint);
      box.append(empty);
      return section(t('pub.v.h'), box, 'pb-vsec');
    }
    const key = [I.lang, S.showAll, ...S.videos.map((v) => v.ref)].join('|');
    if (S.vidGrid?.key !== key) S.vidGrid = { key, node: buildVideoGrid() };
    syncVideoSel(S.vidGrid.node);
    box.append(S.vidGrid.node);
    const st = upStatus();
    if (st) box.append(st);
    return section(t('pub.v.h'), box, 'pb-vsec', fileButton(false));
  }

  // ---- Dùng file video có sẵn (publish/uploads.mjs): tải lên server trên máy này, rồi đăng như video đã dựng ----
  const maxGb = () => Math.round(((S.state?.maxFileBytes || 1024 ** 3) / 1024 ** 3) * 10) / 10;
  function upLabel() { return S.up ? (S.up.pct >= 100 ? t('pub.f.check') : t('pub.f.up', { pct: S.up.pct })) : null; }
  function fileButton(big) {
    const wrap = el('span', 'pb-file');
    const input = el('input', null, null, { type: 'file', accept: '.mp4,.mov,video/mp4,video/quicktime', hidden: true, 'data-f': 'fileIn', tabindex: '-1', 'aria-hidden': 'true' });
    const b = el('button', big ? 'pb-pri pb-fbig' : 'pb-sec-btn', upLabel() || t(big ? 'pub.f.big' : 'pub.f.btn'),
      // tên đọc ra = đúng chữ trên nút; gợi ý MP4/MOV đi qua aria-describedby (khối trống: dòng gợi ý đang hiện; còn lại: chữ ẩn)
      { type: 'button', 'data-f': big ? 'fileBig' : 'fileBtn', disabled: !!S.up, 'aria-busy': S.up ? 'true' : null, 'aria-describedby': big ? 'pbFileHintV' : 'pbFileHintS' });
    b.addEventListener('click', () => input.click());
    input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) sendFile(f); });
    wrap.append(b, input);
    if (!big) wrap.append(el('span', 'pb-sr', t('pub.f.hint', { gb: maxGb() }), { id: 'pbFileHintS' }));
    return wrap;
  }
  /** Khung chờ lúc tab đang tải: giữ bố cục 2 cột, có chữ "Đang tải…" cho trình đọc màn hình. */
  function skeleton() {
    const w = el('div', 'pb-main pb-skel-wrap', null, { 'aria-busy': 'true' });
    const left = el('div', 'pb-col');
    left.append(el('p', 'pb-micro', t('pub.loading'), { role: 'status' }), el('div', 'pb-skel pb-skel-strip'), el('div', 'pb-skel pb-skel-row'), el('div', 'pb-skel pb-skel-row'));
    const right = el('div', 'pb-col pb-right');
    right.append(el('div', 'pb-skel pb-skel-form'));
    w.append(left, right);
    return w;
  }
  function upStatus() {
    if (!S.upMsg) return null;
    // dịch lúc vẽ (đổi VI/EN vẫn đúng ngôn ngữ)
    const m = S.upMsg;
    const text = m.k ? t(m.k, { gb: maxGb(), ...(m.v || {}) }) : I.srv(m.raw || t('pub.err.upload_error'));
    return el('p', 'pb-micro pb-upmsg' + (m.bad ? ' pb-bad' : ''), text, { role: m.bad ? 'alert' : 'status' });
  }
  /** Cập nhật chữ trên nút trong lúc tải (không vẽ lại cả màn). */
  function syncUpBtn() {
    for (const b of root.querySelectorAll('[data-f="fileBtn"], [data-f="fileBig"]')) b.textContent = upLabel() || t(b.dataset.f === 'fileBig' ? 'pub.f.big' : 'pub.f.btn');
  }
  /** Lỗi tải lên → { k | raw, bad } (S.upMsg). */
  function upErr(code, message) {
    return code && hasKey('pub.err.' + code) ? { k: 'pub.err.' + code, bad: true } : { raw: message, bad: true };
  }
  function sendFile(f) {
    if (S.up) return;
    S.upMsg = null;
    if (!/\.(mp4|mov)$/i.test(f.name)) { S.upMsg = upErr('file_type'); render(); return; }
    if (f.size > (S.state?.maxFileBytes || 1024 ** 3)) { S.upMsg = upErr('file_big'); render(); return; }
    if (!f.size) { S.upMsg = upErr('file_empty'); render(); return; }
    S.up = { pct: 0 };
    render();
    // XHR (không phải fetch) để có % tải lên
    const x = new XMLHttpRequest();
    x.open('POST', '/api/publish/upload');
    x.setRequestHeader('X-File-Name', encodeURIComponent(f.name));
    x.setRequestHeader('Content-Type', f.type || 'application/octet-stream');
    x.upload.onprogress = (e) => { if (e.lengthComputable && S.up) { S.up.pct = Math.min(100, Math.floor((e.loaded / e.total) * 100)); syncUpBtn(); } };
    const done = async (ok, j) => {
      S.up = null;
      if (!ok) { S.upMsg = upErr(j?.code, j?.error); render(); return; }
      const v = j.video;
      try { S.videos = (await api('GET', '/api/publish/videos')).videos; } catch { if (!S.videos?.some((x) => x.ref === v.ref)) S.videos = [v, ...(S.videos || [])]; }
      S.vidGrid = null;
      S.upMsg = { k: j.again ? 'pub.f.again' : 'pub.f.done', v: { name: v.title }, bad: false };
      pickVideo(v.ref);
      render();
    };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch { /* bỏ qua */ } done(x.status >= 200 && x.status < 300 && !!j.video, j); };
    x.onerror = () => done(false, { code: 'file_short' });
    x.onabort = () => done(false, { code: 'file_short' });
    x.send(f);
  }
  function buildVideoGrid() {
    const grid = el('div', 'pb-vids', null, { role: 'radiogroup', 'aria-label': t('pub.v.m') });
    const list = S.showAll ? S.videos : S.videos.slice(0, VID_SHOW);
    for (const v of list) {
      const b = el('button', 'pb-vid', null, { type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t('pub.v.pick', { name: v.title }), 'data-f': 'v-' + v.ref, 'data-ref': v.ref });
      const media = el('span', 'pb-thumb');
      if (v.poster) {
        // preview.jpg = lưới 4x4 khung của video: chỉ hiện 1 ô (ô thứ 3, đã qua đoạn mở đầu)
        media.classList.add('pb-cover');
        media.append(el('img', null, null, { src: v.poster, alt: '', loading: 'lazy', decoding: 'async' }));
      } else {
        const vid = el('video', null, null, { src: v.mp4 + '#t=0.8', preload: 'metadata', muted: true, playsinline: true, tabindex: '-1', 'aria-hidden': 'true' });
        vid.muted = true;
        media.append(vid);
      }
      media.append(el('span', 'pb-tick', '✓', { 'aria-hidden': 'true', hidden: true }));
      if (v.kind === 'file') media.append(el('span', 'pb-ftag', t('pub.f.tag'), { 'aria-hidden': 'true' }));
      b.title = `${v.title}\n${v.durationS ? Math.round(v.durationS) + 's · ' : ''}${fmtTime(v.createdAt)}`;
      b.append(media, el('b', 'pb-vt', v.title));
      b.addEventListener('click', () => onPickVideo(v.ref));
      grid.append(b);
    }
    if (!S.showAll && S.videos.length > VID_SHOW) {
      const more = el('button', 'pb-vid pb-more', t('pub.v.more') + ` (${S.videos.length - VID_SHOW})`, { type: 'button' });
      more.addEventListener('click', () => { S.showAll = true; render(); });
      grid.append(more);
    }
    return grid;
  }
  function syncVideoSel(node = root) {
    for (const b of node.querySelectorAll('.pb-vid[data-ref]')) {
      const on = b.dataset.ref === S.pick;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      b.querySelector('.pb-tick').hidden = !on;
    }
  }
  function onPickVideo(ref) {
    pickVideo(ref);
    S.err = '';
    syncVideoSel();
    syncCaption();
    root.querySelector('.pb-err')?.remove();
    syncGo();
  }
  /** Vẽ lại riêng khối chú thích + hashtag (không vẽ lại cả màn; giữ ô đang gõ). */
  function syncCaption() {
    const cap = root.querySelector('.pb-cap');
    if (!cap) return;
    const f = document.activeElement && cap.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    cap.replaceWith(captionSec());
    if (f) root.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus();
  }

  // ---- AI viết chú thích + hashtag ----
  /**
   * auto: true (tự gọi khi chọn video chưa có hashtag): điền hashtag + chú thích nếu người dùng chưa sửa; lỗi chưa cấu hình AI thì báo nhẹ.
   * auto: false (bấm "Viết bằng AI"): luôn hỏi AI lại (không dùng bản cũ), thay cả chú thích + hashtag.
   * Kết quả về khi người dùng đã chọn video khác: ghi vào bản nháp của đúng video đó.
   */
  async function writeAi(ref, { auto = false } = {}) {
    if (!ref) { S.capErr = { text: t('pub.c.aiNeed') }; syncCaption(); return; }
    if (S.capBusy) return;
    const cur = () => (S.captionFor === ref ? { caption: S.caption, tags: S.tags, capEdited: S.capEdited } : S.drafts[ref] || { caption: '', tags: '', capEdited: false });
    const put = (d) => { if (S.captionFor === ref) { S.caption = d.caption; S.tags = d.tags; S.capEdited = d.capEdited; } S.drafts[ref] = { ...S.drafts[ref], ...d, aiTried: true }; };
    S.drafts[ref] = { ...(S.drafts[ref] || cur()), aiTried: true };
    S.capBusy = ref; S.capErr = null; syncCaption();
    try {
      const r = await api('POST', '/api/publish/caption', { video: ref, accountIds: [...S.picked] });
      const d = cur();
      put({
        caption: !auto || !d.capEdited ? r.caption : d.caption,
        tags: !auto || !d.tags.trim() ? r.tags.join(', ') : d.tags,
        capEdited: auto ? d.capEdited : false,
      });
    } catch (e) {
      // tự gọi khi chọn video: chỉ báo lỗi nếu người dùng cần làm gì (chưa cấu hình / khoá sai); lỗi khác để nút "Viết bằng AI"
      if (S.pick === ref && (!auto || ['no_ai', 'ai_auth'].includes(e.code))) {
        S.capErr = { text: hasKey('pub.c.aiErr.' + e.code) ? t('pub.c.aiErr.' + e.code) : errText(e), doctor: ['no_ai', 'ai_auth'].includes(e.code) };
      }
    }
    S.capBusy = null;
    syncCaption();
    if (S.pick !== ref) autoAiIfEmpty(); // trong lúc chờ đã đổi sang video khác chưa có hashtag
  }

  function accSec() {
    const box = el('div');
    if (!S.accounts) box.append(el('p', 'pb-note', t('pub.loading')));
    else if (S.accErr) box.append(el('p', 'pb-note pb-bad', errText(S.accErr), { role: 'alert' }));
    else if (!S.accounts.length) box.append(el('p', 'pb-note', t('pub.a.none')));
    else {
      const grid = el('div', 'pb-chips', null, { role: 'group', 'aria-label': t('pub.a.h') });
      for (const a of S.accounts) {
        const on = S.picked.has(a.id);
        const lab = el('label', 'pb-chip' + (on ? ' on' : '') + (a.ok ? '' : ' off'), null, { title: a.ok ? `${a.platformName} @${a.username}` : t('pub.a.reconnect') });
        const cb = el('input', null, null, { type: 'checkbox', disabled: !a.ok, 'data-f': 'a-' + a.id });
        cb.checked = on;
        cb.addEventListener('change', () => {
          if (cb.checked) { S.picked.add(a.id); if (a.platform === 'tiktok') loadLimits(a.id); } else S.picked.delete(a.id);
          S.note = ''; S.err = ''; render();
        });
        const av = el('span', 'pb-av', SHORT[a.platform] || a.platform.slice(0, 2).toUpperCase(), { 'aria-hidden': 'true' });
        lab.append(cb, av, el('span', null, '@' + a.username));
        grid.append(lab);
      }
      box.append(grid);
      const off = S.accounts.filter((a) => !a.ok);
      if (off.length) box.append(micro(`${off.map((a) => `${a.platformName} @${a.username}`).join(', ')}: ${t('pub.a.reconnect').toLowerCase()}`));
    }
    const links = el('span', 'pb-sec-links');
    const rl = el('button', 'pb-link', t('pub.a.reload'), { type: 'button' });
    rl.addEventListener('click', async () => { S.accounts = null; render(); await loadAccounts(); render(); });
    links.append(rl, el('a', 'pb-link', t('pub.a.manage'), { href: S.state.dashUrl, target: '_blank', rel: 'noopener' }));
    return section(t('pub.a.h'), box, '', links);
  }

  /** TikTok: mỗi tài khoản 1 hàng: ai được xem (KHÔNG có mặc định) + bình luận/duet/stitch (mặc định tắt, ô creator đã tắt thì khoá) + ô đồng ý. */
  function ttSec() {
    const box = el('div', 'pb-tt');
    for (const a of pickedTikTok()) {
      const row = el('div', 'pb-ttrow');
      row.append(el('b', 'pb-ttname', t('pub.tt.who', { u: a.username })));
      const L = S.limits[a.id];
      if (!L || L.loading) { row.append(el('span', 'pb-micro', t('pub.tt.loading'))); box.append(row); continue; }
      if (L.err) {
        row.append(el('span', 'pb-micro pb-bad', `${t('pub.tt.loadErr', { u: a.username })} ${errText(L.err)}`, { role: 'alert' }));
        const r = el('button', 'pb-link', t('pub.tt.retry'), { type: 'button' });
        r.addEventListener('click', () => { delete S.limits[a.id]; loadLimits(a.id); render(); });
        row.append(r);
        box.append(row);
        continue;
      }
      const lim = L.data; const o = ttOpt(a.id);
      const sel = el('select', 'pb-in pb-sel' + (o.privacyLevel ? '' : ' empty'), null, { 'data-f': 'tt-p-' + a.id, 'aria-label': t('pub.tt.whoA', { u: a.username }), required: true });
      const ph = el('option', null, t('pub.tt.pick'), { value: '', disabled: true });
      sel.append(ph);
      for (const l of lim.privacyLevels) {
        const k = 'pub.tt.' + l.value;
        sel.append(el('option', null, hasKey(k) ? t(k) : l.label, { value: l.value }));
      }
      sel.value = o.privacyLevel || '';
      if (!o.privacyLevel) ph.selected = true;
      sel.addEventListener('change', () => { o.privacyLevel = sel.value; sel.classList.remove('empty'); S.err = ''; root.querySelector('.pb-err')?.remove(); syncGo(); });
      row.append(sel);
      for (const [k, n] of [['allowComment', 'comment'], ['allowDuet', 'duet'], ['allowStitch', 'stitch']]) {
        const can = !!lim.interactions[n];
        row.append(check(`tt-${n}-${a.id}`, t('pub.tt.' + n), can && o[k], (v) => { o[k] = v; }, !can, can ? null : t('pub.tt.offM')));
      }
      box.append(row);
    }
    box.append(check('tt', t('pub.tt.consent'), S.tt, (v) => { S.tt = v; S.err = ''; root.querySelector('.pb-err')?.remove(); syncGo(); }, false, null, 'pb-consent'));
    return box;
  }

  function captionSec() {
    const box = el('div', 'pb-cap');
    const max = S.state.captionMax || 2200;
    const lim = capLimit();
    const h = el('div', 'pb-sec-h');
    h.append(el('label', 'pb-h3', t('pub.c.h'), { for: 'pbCap' }));
    const busy = !!S.capBusy && S.capBusy === S.pick;
    const aiB = el('button', 'pb-sec-btn pb-aib', busy ? t('pub.c.aiBusy') : t('pub.c.ai'), { type: 'button', 'data-f': 'aiw', disabled: busy, 'aria-busy': busy ? 'true' : null });
    aiB.addEventListener('click', () => writeAi(S.pick));
    h.append(aiB);
    box.append(h);
    const ta = el('textarea', 'pb-in pb-ta', null, { id: 'pbCap', rows: '5', maxlength: String(max), placeholder: t('pub.c.ph'), 'data-f': 'cap', 'aria-describedby': 'pbCapM' });
    ta.value = S.caption;
    const cnt = el('span', 'pb-micro pb-count', '', { id: 'pbCapM' });
    const count = () => {
      const n = textLen(); const over = n > lim.max;
      cnt.textContent = over ? t('pub.c.over', { max: lim.max, p: lim.p }) + ` (${n})` : t('pub.c.m', { n, max: lim.max });
      cnt.classList.toggle('pb-bad', over);
    };
    count();
    ta.addEventListener('input', () => { S.caption = ta.value; S.capEdited = true; count(); });
    box.append(ta);
    const foot = el('div', 'pb-capfoot');
    if (S.capErr) {
      const m = el('p', 'pb-micro pb-bad', S.capErr.text, { role: 'alert' });
      if (S.capErr.doctor && document.getElementById('doctorOpen')) {
        const d = el('button', 'pb-link pb-inline', t('pub.c.aiOpen'), { type: 'button' });
        d.addEventListener('click', () => document.getElementById('doctorOpen')?.click());
        m.append(' ', d);
      }
      foot.append(m);
    } else foot.append(el('span'));
    foot.append(cnt);
    box.append(foot);
    const tg = el('input', 'pb-in', null, { id: 'pbTags', type: 'text', placeholder: t('pub.tag.ph'), 'data-f': 'tags' });
    tg.value = S.tags;
    tg.addEventListener('input', () => { S.tags = tg.value; count(); });
    const tl = el('div', 'pb-field');
    tl.append(el('label', 'pb-h3', t('pub.tag.label'), { for: 'pbTags' }), tg);
    box.append(tl);
    return box;
  }

  /** Giới hạn ký tự (chú thích + hashtag) nhỏ nhất trong các tài khoản đang chọn: { max, p } (p = tên mạng). */
  function capLimit() {
    const tm = S.state?.textMax || {}; let out = { max: S.state?.captionMax || 2200, p: '' };
    for (const a of S.accounts || []) if (S.picked.has(a.id) && tm[a.platform] && tm[a.platform] < out.max) out = { max: tm[a.platform], p: a.platformName || a.platform };
    return out;
  }
  /** Độ dài bài như server ghép: chú thích + dòng trống + "#a #b" (zernio.mjs composeCaption). */
  function textLen() {
    const tags = [...new Set(S.tags.split(/[,\s]+/).map((x) => x.trim().replace(/^#+/, '')).filter(Boolean))].map((x) => '#' + x).join(' ');
    const c = S.caption.trim();
    return c.length + (c && tags ? 2 : 0) + tags.length;
  }
  function whenSec() {
    const box = el('div', 'pb-field');
    box.append(el('span', 'pb-h3', t('pub.w.h'), { id: 'pbWhenH' }));
    const row = el('div', 'pb-whenrow');
    const seg = el('div', 'pb-seg', null, { role: 'radiogroup', 'aria-labelledby': 'pbWhenH' });
    for (const k of ['now', 'at']) {
      const b = el('button', 'pb-segb' + (S.when === k ? ' on' : ''), t(k === 'now' ? 'pub.w.now' : 'pub.w.at'), { type: 'button', role: 'radio', 'aria-checked': String(S.when === k), 'data-f': 'w-' + k });
      b.addEventListener('click', () => {
        S.when = k;
        if (k === 'at' && !S.at) { const d = new Date(Date.now() + 3600_000); d.setMinutes(0, 0, 0); S.at = localInput(d); }
        render();
      });
      seg.append(b);
    }
    row.append(seg);
    if (S.when === 'at') {
      const inp = el('input', 'pb-in pb-dt', null, { type: 'datetime-local', min: localInput(new Date(Date.now() + 5 * 60_000)), 'data-f': 'at', 'aria-label': t('pub.w.at') });
      inp.value = S.at;
      inp.addEventListener('input', () => { S.at = inp.value; syncGo(); });
      row.append(inp);
    }
    row.append(check('ai', t('pub.ai'), S.ai, (v) => { S.ai = v; }));
    box.append(row);
    return box;
  }
  /** Ô tick nhỏ inline (không nền, không viền). tip: lý do bị khoá (title). */
  function check(id, label, val, onChange, disabled = false, tip = null, cls = '') {
    const lab = el('label', 'pb-check ' + cls + (disabled ? ' off' : ''), null, { title: tip });
    const cb = el('input', null, null, { type: 'checkbox', 'data-f': id, disabled });
    cb.checked = !!val;
    cb.addEventListener('change', () => onChange(cb.checked));
    lab.append(cb, el('span', null, label));
    return lab;
  }
  /** Việc còn thiếu trước khi đăng (mã câu), hoặc null khi đủ. Dùng chung cho dòng gợi ý dưới nút và lúc bấm. */
  function missing() {
    if (!S.pick) return 'video';
    if (!S.picked.size) return 'acc';
    const tik = pickedTikTok();
    if (tik.some((a) => !ttOpt(a.id).privacyLevel)) return 'privacy';
    if (tik.length && !S.tt) return 'tt';
    if (S.when === 'at') { const ms = Date.parse(S.at); if (!Number.isFinite(ms) || ms < Date.now() + 60_000) return 'time'; }
    return null;
  }
  function goMicro() {
    if (S.busy) return t('pub.go.busy');
    if (S.note) return t(S.note);
    const m = missing();
    if (m) return t('pub.go.' + m);
    const when = S.when === 'at' && S.at ? fmtTime(new Date(S.at).toISOString()) : t('pub.go.now');
    return t('pub.go.m', { n: S.picked.size, when });
  }
  function syncGo() {
    const m = root.querySelector('.pb-go-m');
    if (m) m.textContent = goMicro();
  }
  function goSec() {
    const box = el('div', 'pb-go');
    const b = el('button', 'pb-pri pb-big', S.busy ? t('pub.going') : t(S.when === 'at' ? 'pub.goAt' : 'pub.go'), { type: 'button', disabled: S.busy, 'data-f': 'go', 'aria-describedby': 'pbGoM' });
    b.addEventListener('click', publish);
    box.append(b, el('p', 'pb-micro pb-go-m', goMicro(), { id: 'pbGoM', role: 'status' }));
    if (S.err) box.append(el('p', 'pb-bad pb-err', S.err, { role: 'alert', tabindex: '-1' }));
    return box;
  }
  async function publish() {
    if (S.busy) return;
    const m = missing();
    S.note = '';
    if (m) {
      S.err = t('pub.need.' + m);
      render(); root.querySelector('.pb-err')?.focus();
      return;
    }
    S.err = '';
    const scheduledFor = S.when === 'at' ? new Date(Date.parse(S.at)).toISOString() : undefined;
    const tiktok = Object.fromEntries(pickedTikTok().map((a) => [a.id, { ...ttOpt(a.id) }]));
    S.busy = true; render();
    try {
      const rec = await api('POST', '/api/publish', { video: S.pick, accountIds: [...S.picked], caption: S.caption, hashtags: S.tags, scheduledFor, tiktokConsent: S.tt, tiktok, aiLabel: S.ai });
      S.posts = S.posts.filter((p) => p.postId !== rec.postId);
      S.posts.unshift(rec);
      // gửi xong: xoá form + bản nháp của video đó để bấm lại không đăng trùng; dải video giữ nguyên (chỉ bỏ chọn)
      delete S.drafts[S.pick];
      Object.assign(S, blankForm());
      S.upMsg = null; // dòng "Đã thêm file…" hết tác dụng sau khi đăng
      S.note = rec.again ? 'pub.go.again' : 'pub.go.done';
    } catch (e) { S.err = errText(e); }
    S.busy = false; render(); poll();
  }

  function resultsSec() {
    const box = el('div', 'pb-res');
    if (!S.posts.length) { box.append(el('p', 'pb-micro', t('pub.r.none'))); return section(t('pub.r.h'), box, 'pb-ressec'); }
    const list = el('ul', 'pb-posts');
    const shown = S.showAllPosts ? S.posts.slice(0, 30) : S.posts.slice(0, POSTS_SHOW);
    for (const p of shown) list.append(postItem(p));
    box.append(list);
    // "Xem thêm" nằm trên dòng tiêu đề (không thêm 1 dòng dưới danh sách: giữ 1 màn không cuộn)
    let more = null;
    if (!S.showAllPosts && S.posts.length > POSTS_SHOW) {
      more = el('button', 'pb-link', t('pub.r.more', { n: S.posts.length - POSTS_SHOW }), { type: 'button' });
      more.addEventListener('click', () => { S.showAllPosts = true; renderResults(); });
    }
    return section(t('pub.r.h'), box, 'pb-ressec', more);
  }
  function renderResults() {
    const old = root.querySelector('.pb-ressec');
    if (old) old.replaceWith(resultsSec());
  }
  /** Gọi API cho 1 bài; lỗi hiện ngay dưới bài đó (không phải dưới nút Đăng). */
  async function postAction(p, method, url, btn, body) {
    btn.disabled = true;
    const id = p.postId || p.autoId || p.base;
    try {
      const r = await api(method, url, body);
      if (p.autoError || p.stale) await loadPosts(); else replacePost(r);
      delete S.postErr[id];
    } catch (e) { S.postErr[id] = errText(e); }
    renderResults(); poll();
  }
  function postItem(p) {
    const id = p.postId || p.autoId || p.base;
    const li = el('li', 'pb-post', null, { 'data-post': id });
    const top = el('div', 'pb-post-h');
    top.append(el('b', null, p.title || p.ref || id));
    const when = p.scheduledFor ? t('pub.r.at', { t: fmtTime(p.scheduledFor) }) : fmtTime(p.createdAt);
    top.append(el('span', 'pb-micro', (p.source === 'auto' ? t('pub.r.auto') + ' · ' : '') + when));
    li.append(top);
    const enc = encodeURIComponent(id);
    if (p.autoError) {
      const row = el('div', 'pb-leg st-failed');
      row.append(el('span', 'pb-leg-n', t('pub.r.autoFail')));
      const r = el('button', 'pb-link', t('pub.r.retry'), { type: 'button' });
      r.addEventListener('click', () => postAction(p, 'POST', '/api/publish/auto/run', r, { video: p.ref }));
      row.append(r);
      li.append(row, micro(hasKey('pub.err.' + p.code) ? t('pub.err.' + p.code) : I.srv(p.error || '')));
      if (S.postErr[id]) li.append(el('p', 'pb-bad pb-micro', S.postErr[id], { role: 'alert' }));
      return li;
    }
    if (p.stale) {
      // gửi dở (server tắt / mất mạng giữa chừng): không rõ Zernio đã nhận chưa → Đăng lại với ĐÚNG khoá cũ
      const row = el('div', 'pb-leg st-' + (p.status === 'failed' ? 'failed' : 'pending'));
      row.append(el('span', 'pb-leg-n', p.status === 'failed' ? t('pub.st.failed') : t('pub.r.unknown')));
      const r = el('button', 'pb-link', t('pub.r.retry'), { type: 'button' });
      r.addEventListener('click', () => postAction(p, 'POST', '/api/publish/resend', r, { base: p.base }));
      row.append(r);
      if (S.state?.dashUrl) row.append(el('a', 'pb-link', t('pub.r.zernio'), { href: S.state.dashUrl, target: '_blank', rel: 'noopener' }));
      li.append(row, micro(p.status === 'failed' && p.lastError && hasKey('pub.err.' + p.lastError) ? t('pub.err.' + p.lastError) : t('pub.r.unknownM')));
      if (S.postErr[id]) li.append(el('p', 'pb-bad pb-micro', S.postErr[id], { role: 'alert' }));
      return li;
    }
    // mỗi nền tảng 1 ô nhỏ nằm ngang; lỗi / bị giữ thì thêm dòng giải thích bên dưới
    const legs = el('div', 'pb-legs');
    const notes = [];
    for (const l of p.legs || []) {
      const draft = p.tiktokDraft && l.platform === 'tiktok' && l.state === 'published';
      const row = el('span', 'pb-leg st-' + l.state, null, { title: l.account ? `${l.platformName || l.platform} @${l.account}` : null });
      row.append(el('span', 'pb-leg-n', SHORT[l.platform] || l.platformName || l.platform), el('b', 'pb-leg-s', t(draft ? 'pub.st.draft' : 'pub.st.' + l.state)));
      if (l.url) row.append(el('a', 'pb-link', t('pub.r.view'), { href: l.url, target: '_blank', rel: 'noopener', 'aria-label': `${t('pub.r.view')} ${l.platformName || l.platform}` }));
      legs.append(row);
      if (l.held && l.state === 'pending') notes.push(micro(t(l.held === 'tiktok_daily_cap' ? 'pub.r.heldCap' : 'pub.r.held')));
      if (l.state === 'failed') {
        const fix = I.t('pub.fix.' + (l.category || 'unknown'));
        notes.push(el('p', 'pb-fix-t', `${l.platformName || l.platform}: ${fix.startsWith('pub.fix.') ? I.srv(l.fix) : fix}`), micro(l.error || ''));
      }
    }
    li.append(legs, ...notes);
    for (const w of p.warnings || []) li.append(micro(I.srv(w)));
    if (S.postErr[id]) li.append(el('p', 'pb-bad pb-micro pb-post-err', S.postErr[id], { role: 'alert' }));
    const acts = el('span', 'pb-acts');
    if ((p.legs || []).some((l) => l.state === 'failed')) {
      const r = el('button', 'pb-link', t('pub.r.retry'), { type: 'button' });
      r.addEventListener('click', () => postAction(p, 'POST', `/api/publish/posts/${enc}/retry`, r));
      acts.append(r);
    }
    const u = el('button', 'pb-link', t('pub.r.refresh'), { type: 'button' });
    u.addEventListener('click', () => postAction(p, 'GET', `/api/publish/posts/${enc}`, u));
    acts.append(u);
    top.append(acts);
    return li;
  }

  // ---- mở tab ----
  function openTab() { document.querySelector('.tab[data-tab="publish"]')?.click(); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-publish]');
    if (!b) return;
    e.preventDefault();
    history.replaceState(null, '', '#publish/' + b.dataset.publish);
    openTab();
    window.scrollTo(0, 0); // nút nằm giữa danh sách video: mở tab Đăng từ đầu trang
    if (S.loaded && S.videos) { S.videos = null; render(); api('GET', '/api/publish/videos').then((j) => { S.videos = j.videos; applyHashPick(); render(); }).catch(() => {}); }
  });
  window.addEventListener('hashchange', () => { if (/^#publish\//.test(location.hash)) { openTab(); window.scrollTo(0, 0); } });
  window.addEventListener('lumreels:tab', (e) => {
    if (e.detail?.tab !== 'publish') { clearTimeout(S.timer); return; }
    if (!S.loaded) load(); else { loadPosts().then(() => { renderResults(); poll(); }); }
  });
  window.addEventListener('lumreels:lang', () => { if (S.loaded) { S.vidGrid = null; render(); } });
  if (!root.hidden) load();
  // create.js mở tab đã lưu trước khi file này chạy: nếu tab Đăng đang mở thì nạp ngay
  if (document.querySelector('.tab[data-tab="publish"]')?.getAttribute('aria-selected') === 'true' && !S.loaded) load();
})();
