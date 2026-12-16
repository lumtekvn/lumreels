// Tab "Đăng": đăng video đã dựng lên TikTok / Instagram Reels / YouTube Shorts… qua Zernio.
// - Chưa có khoá: 3 bước ngắn + link tạo tài khoản Zernio + ô khoá + nút kiểm.
// - Có khoá: chọn video (ảnh thật) → tick tài khoản → TikTok: tự chọn ai được xem + bình luận/duet/stitch (không đặt sẵn)
//   → chú thích (điền sẵn từ kịch bản) → đăng ngay / hẹn giờ → 1 nút "Đăng" to. Gửi xong thì xoá form (chống bấm trùng).
// - Kết quả: mỗi nền tảng một dòng (đang đăng / đã đăng + link / lỗi + cách sửa + Đăng lại).
// Mở từ thẻ video: nút [data-publish="job/<id>"] → #publish/job/<id> (chọn sẵn video đó).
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
    'pub.mock': 'Chế độ demo: Zernio giả, không đăng thật.',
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
    'pub.a.h': 'Đăng lên',
    'pub.a.m': 'Tick tài khoản muốn đăng',
    'pub.a.none': 'Chưa kết nối tài khoản nào. Vào zernio.com kết nối TikTok, Instagram hoặc YouTube rồi bấm Tải lại.',
    'pub.a.reload': 'Tải lại',
    'pub.a.manage': 'Quản lý tài khoản',
    'pub.a.reconnect': 'Cần kết nối lại',
    'pub.c.h': 'Chú thích',
    'pub.c.m': (v) => `${v.n}/${v.max} ký tự`,
    'pub.c.ph': 'Viết vài dòng cho video…',
    'pub.tag.label': 'Hashtag',
    'pub.tag.ph': 'tiền, mẹo, tiết kiệm',
    'pub.tag.m': 'Cách nhau bằng dấu phẩy',
    'pub.w.h': 'Khi nào',
    'pub.w.now': 'Đăng ngay',
    'pub.w.at': 'Hẹn giờ',
    'pub.w.m': 'Giờ trên máy này',
    'pub.tt.h': 'TikTok',
    'pub.tt.hm': 'TikTok bắt buộc tự chọn',
    'pub.tt.who': 'Ai được xem trên @{u}',
    'pub.tt.pick': 'Chọn ai được xem…',
    'pub.tt.whoM': 'Không có lựa chọn sẵn',
    'pub.tt.loading': 'Đang đọc cài đặt TikTok…',
    'pub.tt.loadErr': 'Không đọc được cài đặt của @{u}.',
    'pub.tt.retry': 'Thử lại',
    'pub.tt.PUBLIC_TO_EVERYONE': 'Mọi người',
    'pub.tt.MUTUAL_FOLLOW_FRIENDS': 'Bạn bè (theo dõi nhau)',
    'pub.tt.FOLLOWER_OF_CREATOR': 'Người theo dõi',
    'pub.tt.SELF_ONLY': 'Chỉ mình tôi',
    'pub.tt.comment': 'Cho bình luận',
    'pub.tt.duet': 'Cho Duet',
    'pub.tt.stitch': 'Cho Stitch',
    'pub.tt.optM': 'Bật nếu bạn muốn',
    'pub.tt.offM': 'Đã tắt trong app TikTok',
    'pub.tt.consent': 'Tôi đã xem lại video và đồng ý đăng lên TikTok',
    'pub.tt.m': 'TikTok bắt buộc',
    'pub.ai': 'Gắn nhãn nội dung làm bằng AI',
    'pub.ai.m': 'Nên bật nếu video giống thật',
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
    'pub.go.done': 'Đã gửi. Xem kết quả bên dưới',
    'pub.go.again': 'Bài này đã gửi rồi, không đăng lần 2',
    'pub.need.video': 'Chọn 1 video.',
    'pub.need.acc': 'Tick ít nhất 1 tài khoản.',
    'pub.need.privacy': 'Chọn ai được xem video trên TikTok.',
    'pub.need.tt': 'Tick ô xác nhận của TikTok.',
    'pub.need.time': 'Chọn giờ hẹn trong tương lai.',
    // kết quả
    'pub.r.h': 'Đã gửi',
    'pub.r.m': 'Tự cập nhật trạng thái',
    'pub.r.none': 'Chưa đăng video nào từ máy này.',
    'pub.st.pending': 'Chờ tới giờ',
    'pub.st.publishing': 'Đang đăng',
    'pub.st.published': 'Đã đăng',
    'pub.st.failed': 'Lỗi',
    'pub.st.cancelled': 'Đã huỷ',
    'pub.r.view': 'Xem bài',
    'pub.r.retry': 'Đăng lại',
    'pub.r.refresh': 'Cập nhật',
    'pub.r.at': 'Hẹn {t}',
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
    'pub.mock': 'Demo mode: fake Zernio, nothing is posted.',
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
    'pub.a.h': 'Post to',
    'pub.a.m': 'Tick the accounts to post to',
    'pub.a.none': 'No connected accounts yet. Connect TikTok, Instagram or YouTube on zernio.com, then press Reload.',
    'pub.a.reload': 'Reload',
    'pub.a.manage': 'Manage accounts',
    'pub.a.reconnect': 'Needs reconnecting',
    'pub.c.h': 'Caption',
    'pub.c.m': (v) => `${v.n}/${v.max} characters`,
    'pub.c.ph': 'A few lines for the video…',
    'pub.tag.label': 'Hashtags',
    'pub.tag.ph': 'money, tips, saving',
    'pub.tag.m': 'Separate with commas',
    'pub.w.h': 'When',
    'pub.w.now': 'Post now',
    'pub.w.at': 'Schedule',
    'pub.w.m': 'Time on this computer',
    'pub.tt.h': 'TikTok',
    'pub.tt.hm': 'TikTok requires your own choice',
    'pub.tt.who': 'Who can watch on @{u}',
    'pub.tt.pick': 'Choose who can watch…',
    'pub.tt.whoM': 'No preset choice',
    'pub.tt.loading': 'Reading TikTok settings…',
    'pub.tt.loadErr': 'Could not read the settings of @{u}.',
    'pub.tt.retry': 'Try again',
    'pub.tt.PUBLIC_TO_EVERYONE': 'Everyone',
    'pub.tt.MUTUAL_FOLLOW_FRIENDS': 'Friends (mutual follows)',
    'pub.tt.FOLLOWER_OF_CREATOR': 'Followers',
    'pub.tt.SELF_ONLY': 'Only me',
    'pub.tt.comment': 'Allow comments',
    'pub.tt.duet': 'Allow Duet',
    'pub.tt.stitch': 'Allow Stitch',
    'pub.tt.optM': 'Turn on if you want',
    'pub.tt.offM': 'Turned off in the TikTok app',
    'pub.tt.consent': 'I have reviewed the video and agree to post it on TikTok',
    'pub.tt.m': 'Required by TikTok',
    'pub.ai': 'Label as AI-generated content',
    'pub.ai.m': 'Turn on if it looks real',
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
    'pub.go.done': 'Sent. See the results below',
    'pub.go.again': 'Already sent, not posted twice',
    'pub.need.video': 'Pick a video.',
    'pub.need.acc': 'Tick at least one account.',
    'pub.need.privacy': 'Choose who can watch the video on TikTok.',
    'pub.need.tt': 'Tick the TikTok confirmation box.',
    'pub.need.time': 'Pick a time in the future.',
    'pub.r.h': 'Sent',
    'pub.r.m': 'Status updates on its own',
    'pub.r.none': 'Nothing published from this computer yet.',
    'pub.st.pending': 'Scheduled',
    'pub.st.publishing': 'Publishing',
    'pub.st.published': 'Published',
    'pub.st.failed': 'Failed',
    'pub.st.cancelled': 'Cancelled',
    'pub.r.view': 'View post',
    'pub.r.retry': 'Retry',
    'pub.r.refresh': 'Refresh',
    'pub.r.at': 'Scheduled {t}',
    'pub.r.held': 'On hold: account needs reconnecting',
    'pub.r.heldCap': '15 videos in 24 hours: Zernio posts it when a slot frees',
    'pub.err.no_key': 'No Zernio key yet. Paste one above.',
    'pub.err.bad_key': 'The Zernio key is wrong or revoked. Press Change key and paste a new one.',
    'pub.err.rate_limited': 'Posting too fast: at most 25 posts an hour per account. Schedule it later.',
    'pub.err.duplicate': 'The same post was already posted or scheduled on this account in the last 24 hours. Change the text or wait 24 hours.',
    'pub.err.busy': 'This post is still being sent. Wait a few seconds, then press Refresh.',
    'pub.err.read_only': 'This key is read-only and cannot post.',
    'pub.err.network': 'Could not reach Zernio. Check your connection and try again.',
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
  /** Phần người dùng điền: gửi xong thì về trống (chống bấm Đăng lần 2 với cùng nội dung). */
  const blankForm = () => ({ pick: null, picked: new Set(), caption: '', captionFor: null, tags: '', when: 'now', at: '', tt: false, ttOpt: {}, ai: false });
  const S = {
    state: null, videos: null, accounts: null, accErr: null, posts: [], ...blankForm(), limits: {}, busy: false, err: '', note: '', postErr: {},
    keyEdit: false, keyBusy: false, keyMsg: null, showAll: false, loaded: false, timer: null, vidGrid: null,
  };

  // ---- dựng DOM nhỏ gọn ----
  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) { if (v === false || v === null || v === undefined) continue; n.setAttribute(k, v === true ? '' : v); }
    return n;
  }
  const micro = (text) => el('p', 'pb-micro', text);
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = {};
    try { j = await r.json(); } catch { /* bỏ qua */ }
    if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.code = j.code; e.body = j; throw e; }
    return j;
  }
  const errText = (e) => (e?.code && I.t('pub.err.' + e.code) !== 'pub.err.' + e.code ? t('pub.err.' + e.code) : I.srv(e?.message || String(e)));
  const fmtTime = (iso) => { try { return new Date(iso).toLocaleString(I.locale, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); } catch { return iso; } };
  const pad = (n) => String(n).padStart(2, '0');
  const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const pickedTikTok = () => (S.accounts || []).filter((a) => a.platform === 'tiktok' && S.picked.has(a.id));
  const ttOpt = (id) => (S.ttOpt[id] ||= { privacyLevel: '', allowComment: false, allowDuet: false, allowStitch: false });

  // ---- nạp dữ liệu ----
  async function load() {
    S.loaded = true;
    try { S.state = await api('GET', '/api/publish/state'); } catch { S.state = null; render(); return; }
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
    const m = /^#publish\/((?:job|edit)\/[\w-]{1,80})$/.exec(location.hash);
    if (m && S.videos?.some((v) => v.ref === m[1])) { pickVideo(m[1]); history.replaceState(null, '', '#publish'); }
  }
  function pickVideo(ref) {
    S.pick = ref; S.note = '';
    const v = S.videos?.find((x) => x.ref === ref);
    if (v && S.captionFor !== ref) { S.caption = v.caption || v.title || ''; S.captionFor = ref; }
    if (S.videos && S.videos.findIndex((x) => x.ref === ref) >= 8) S.showAll = true;
  }
  /**
   * Tự hỏi lại trạng thái bài (chỉ khi tab đang mở): đang đăng → 5 giây/lần (trong 2 giờ đầu);
   * chỉ còn bài hẹn giờ / Zernio đang giữ → 60 giây/lần.
   */
  function poll() {
    clearTimeout(S.timer);
    if (root.hidden) return;
    const has = (p, st) => (p.legs || []).some((l) => l.state === st);
    const fast = S.posts.filter((p) => has(p, 'publishing') && Date.now() - Date.parse(p.createdAt) < 2 * 3600_000);
    const live = fast.length ? fast : S.posts.filter((p) => has(p, 'pending'));
    if (!live.length) return;
    S.timer = setTimeout(async () => {
      for (const p of live.slice(0, 5)) {
        try { replacePost(await api('GET', `/api/publish/posts/${encodeURIComponent(p.postId)}`)); delete S.postErr[p.postId]; } catch (e) { S.postErr[p.postId] = errText(e); }
      }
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
    if (!S.state) { root.append(el('p', 'pb-note', S.loaded ? t('pub.loadErr') : t('pub.loading'))); return; }
    if (S.state.mock) root.append(el('p', 'pb-demo', t('pub.mock')));
    if (needKey()) root.append(keyView());
    else root.append(mainView());
    if (keep) root.querySelector(`[data-f="${CSS.escape(keep)}"]`)?.focus();
  }
  /** Hiện ô khoá: chưa có khoá dùng được, đang đổi khoá, hoặc khoá đang dùng bị Zernio từ chối. */
  const needKey = () => !S.state.key.usable || S.keyEdit || S.state.check?.valid === false || !!S.state.check?.readOnly;
  function head() {
    const h = el('div', 'pb-head');
    const tl = el('div');
    tl.append(el('h2', 'pb-title', t('pub.h')), el('p', 'pb-by', t('pub.by')));
    h.append(tl);
    if (S.state && !needKey()) {
      const k = el('div', 'pb-key');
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
      S.state = st; S.keyMsg = null; S.keyEdit = false; S.accounts = null;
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

  function section(title, sub, body, cls = '') {
    const s = el('section', 'pb-sec ' + cls);
    const h = el('div', 'pb-sec-h');
    h.append(el('h3', null, title));
    if (sub) h.append(micro(sub));
    s.append(h, body);
    return s;
  }

  function mainView() {
    const wrap = el('div', 'pb-main');
    const left = el('div', 'pb-col');
    left.append(videoSec(), accSec());
    if (pickedTikTok().length) left.append(ttSec());
    const right = el('div', 'pb-col');
    right.append(captionSec(), whenSec(), goSec(), resultsSec());
    wrap.append(left, right);
    return wrap;
  }

  // Lưới video dựng 1 lần rồi giữ lại: bấm chọn chỉ đổi class (không tải lại ảnh/video của mọi thẻ).
  function videoSec() {
    const box = el('div');
    if (!S.videos) { box.append(el('p', 'pb-note', t('pub.loading'))); return section(t('pub.v.h'), t('pub.v.m'), box); }
    if (!S.videos.length) { box.append(el('p', 'pb-note', t('pub.v.none'))); return section(t('pub.v.h'), t('pub.v.m'), box); }
    const key = [I.lang, S.showAll, ...S.videos.map((v) => v.ref)].join('|');
    if (S.vidGrid?.key !== key) S.vidGrid = { key, node: buildVideoGrid() };
    syncVideoSel(S.vidGrid.node);
    box.append(S.vidGrid.node);
    return section(t('pub.v.h'), t('pub.v.m'), box);
  }
  function buildVideoGrid() {
    const wrap = el('div');
    const grid = el('div', 'pb-vids', null, { role: 'radiogroup', 'aria-label': t('pub.v.m') });
    const list = S.showAll ? S.videos : S.videos.slice(0, 8);
    for (const v of list) {
      const b = el('button', 'pb-vid', null, { type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t('pub.v.pick', { name: v.title }), 'data-f': 'v-' + v.ref, 'data-ref': v.ref });
      const media = el('span', 'pb-thumb');
      media.style.aspectRatio = String(v.aspect || '9:16').replace(':', ' / ');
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
      b.append(media, el('b', 'pb-vt', v.title), micro(`${v.durationS ? Math.round(v.durationS) + 's · ' : ''}${fmtTime(v.createdAt)}`));
      b.addEventListener('click', () => onPickVideo(v.ref));
      grid.append(b);
    }
    wrap.append(grid);
    if (!S.showAll && S.videos.length > 8) {
      const more = el('button', 'pb-link', t('pub.v.more') + ` (${S.videos.length - 8})`, { type: 'button' });
      more.addEventListener('click', () => { S.showAll = true; render(); });
      wrap.append(more);
    }
    return wrap;
  }
  function syncVideoSel(node = root) {
    for (const b of node.querySelectorAll('.pb-vid')) {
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
    const ta = root.querySelector('#pbCap');
    if (ta && ta.value !== S.caption) { ta.value = S.caption; ta.dispatchEvent(new Event('input')); }
    root.querySelector('.pb-err')?.remove();
    syncGo();
  }

  function accSec() {
    const box = el('div');
    if (!S.accounts) box.append(el('p', 'pb-note', t('pub.loading')));
    else if (S.accErr) box.append(el('p', 'pb-note pb-bad', errText(S.accErr), { role: 'alert' }));
    else if (!S.accounts.length) box.append(el('p', 'pb-note', t('pub.a.none')));
    else {
      const grid = el('div', 'pb-accs');
      for (const a of S.accounts) {
        const on = S.picked.has(a.id);
        const lab = el('label', 'pb-acc' + (on ? ' on' : '') + (a.ok ? '' : ' off'));
        const cb = el('input', null, null, { type: 'checkbox', disabled: !a.ok, 'data-f': 'a-' + a.id });
        cb.checked = on;
        cb.addEventListener('change', () => {
          if (cb.checked) { S.picked.add(a.id); if (a.platform === 'tiktok') loadLimits(a.id); } else S.picked.delete(a.id);
          S.note = ''; S.err = ''; render();
        });
        const av = el('span', 'pb-av', SHORT[a.platform] || a.platform.slice(0, 2).toUpperCase(), { 'aria-hidden': 'true' });
        const txt = el('span', 'pb-acc-t');
        txt.append(el('b', null, a.platformName), el('span', 'pb-micro', a.ok ? '@' + a.username : t('pub.a.reconnect')));
        lab.append(cb, av, txt);
        grid.append(lab);
      }
      box.append(grid);
    }
    const row = el('div', 'pb-row');
    const rl = el('button', 'pb-link', t('pub.a.reload'), { type: 'button' });
    rl.addEventListener('click', async () => { S.accounts = null; render(); await loadAccounts(); render(); });
    row.append(rl, el('a', 'pb-link', t('pub.a.manage'), { href: S.state.dashUrl, target: '_blank', rel: 'noopener' }));
    box.append(row);
    return section(t('pub.a.h'), t('pub.a.m'), box);
  }

  /** TikTok: mỗi tài khoản tự chọn ai được xem (KHÔNG có mặc định) + bình luận/duet/stitch (mặc định tắt, ô creator đã tắt thì khoá). */
  function ttSec() {
    const box = el('div', 'pb-tt');
    for (const a of pickedTikTok()) {
      const blk = el('div', 'pb-ttacc');
      const L = S.limits[a.id];
      if (!L || L.loading) { blk.append(el('p', 'pb-note', t('pub.tt.loading'))); box.append(blk); continue; }
      if (L.err) {
        blk.append(el('p', 'pb-note pb-bad', `${t('pub.tt.loadErr', { u: a.username })} ${errText(L.err)}`, { role: 'alert' }));
        const r = el('button', 'pb-link', t('pub.tt.retry'), { type: 'button' });
        r.addEventListener('click', () => { delete S.limits[a.id]; loadLimits(a.id); render(); });
        blk.append(r);
        box.append(blk);
        continue;
      }
      const lim = L.data; const o = ttOpt(a.id);
      const id = 'pbTT-' + a.id;
      const sel = el('select', 'pb-in pb-sel', null, { id, 'data-f': 'tt-p-' + a.id, 'aria-describedby': id + '-m', required: true });
      const ph = el('option', null, t('pub.tt.pick'), { value: '', disabled: true });
      sel.append(ph);
      for (const l of lim.privacyLevels) {
        const k = 'pub.tt.' + l.value;
        sel.append(el('option', null, I.t(k) !== k ? t(k) : l.label, { value: l.value }));
      }
      sel.value = o.privacyLevel || '';
      if (!o.privacyLevel) ph.selected = true;
      sel.addEventListener('change', () => { o.privacyLevel = sel.value; S.err = ''; root.querySelector('.pb-err')?.remove(); syncGo(); });
      blk.append(el('label', 'pb-label', t('pub.tt.who', { u: a.username }), { for: id }), sel, el('p', 'pb-micro', t('pub.tt.whoM'), { id: id + '-m' }));
      for (const [k, n] of [['allowComment', 'comment'], ['allowDuet', 'duet'], ['allowStitch', 'stitch']]) {
        const can = !!lim.interactions[n];
        blk.append(check(`tt-${n}-${a.id}`, t('pub.tt.' + n), t(can ? 'pub.tt.optM' : 'pub.tt.offM'), can && o[k], (v) => { o[k] = v; }, !can));
      }
      box.append(blk);
    }
    box.append(check('tt', t('pub.tt.consent'), t('pub.tt.m'), S.tt, (v) => { S.tt = v; S.err = ''; root.querySelector('.pb-err')?.remove(); syncGo(); }));
    return section(t('pub.tt.h'), t('pub.tt.hm'), box, 'pb-ttsec');
  }

  function captionSec() {
    const box = el('div');
    const max = S.state.captionMax || 2200;
    const ta = el('textarea', 'pb-in pb-ta', null, { id: 'pbCap', rows: '6', maxlength: String(max), placeholder: t('pub.c.ph'), 'data-f': 'cap', 'aria-describedby': 'pbCapM', 'aria-label': t('pub.c.h') });
    ta.value = S.caption;
    const cnt = el('p', 'pb-micro', t('pub.c.m', { n: S.caption.length, max }), { id: 'pbCapM' });
    ta.addEventListener('input', () => { S.caption = ta.value; cnt.textContent = t('pub.c.m', { n: ta.value.length, max }); });
    const tl = el('label', 'pb-label', t('pub.tag.label'), { for: 'pbTags' });
    const tg = el('input', 'pb-in', null, { id: 'pbTags', type: 'text', placeholder: t('pub.tag.ph'), 'data-f': 'tags', 'aria-describedby': 'pbTagsM' });
    tg.value = S.tags;
    tg.addEventListener('input', () => { S.tags = tg.value; });
    box.append(ta, cnt, tl, tg, el('p', 'pb-micro', t('pub.tag.m'), { id: 'pbTagsM' }));
    return section(t('pub.c.h'), '', box, 'pb-cap');
  }

  function whenSec() {
    const box = el('div');
    const seg = el('div', 'pb-seg', null, { role: 'radiogroup', 'aria-label': t('pub.w.h') });
    for (const k of ['now', 'at']) {
      const b = el('button', 'pb-segb' + (S.when === k ? ' on' : ''), t(k === 'now' ? 'pub.w.now' : 'pub.w.at'), { type: 'button', role: 'radio', 'aria-checked': String(S.when === k), 'data-f': 'w-' + k });
      b.addEventListener('click', () => {
        S.when = k;
        if (k === 'at' && !S.at) { const d = new Date(Date.now() + 3600_000); d.setMinutes(0, 0, 0); S.at = localInput(d); }
        render();
      });
      seg.append(b);
    }
    box.append(seg);
    if (S.when === 'at') {
      const inp = el('input', 'pb-in', null, { type: 'datetime-local', min: localInput(new Date(Date.now() + 5 * 60_000)), 'data-f': 'at', 'aria-label': t('pub.w.at') });
      inp.value = S.at;
      inp.addEventListener('input', () => { S.at = inp.value; syncGo(); });
      box.append(inp);
    }
    box.append(micro(t('pub.w.m')));
    box.append(check('ai', t('pub.ai'), t('pub.ai.m'), S.ai, (v) => { S.ai = v; }));
    return section(t('pub.w.h'), '', box);
  }
  function check(id, label, sub, val, onChange, disabled = false) {
    const lab = el('label', 'pb-check' + (disabled ? ' off' : ''));
    const cb = el('input', null, null, { type: 'checkbox', 'data-f': id, disabled });
    cb.checked = !!val;
    cb.addEventListener('change', () => onChange(cb.checked));
    const tx = el('span');
    tx.append(el('span', null, label), micro(sub));
    lab.append(cb, tx);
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
      // gửi xong: xoá form để bấm lại không đăng trùng; lưới video giữ nguyên (chỉ bỏ chọn)
      Object.assign(S, blankForm());
      S.note = rec.again ? 'pub.go.again' : 'pub.go.done';
    } catch (e) { S.err = errText(e); }
    S.busy = false; render(); poll();
    if (S.note) root.querySelector('.pb-res')?.scrollIntoView({ block: 'nearest' });
  }

  function resultsSec() {
    const box = el('div', 'pb-res');
    if (!S.posts.length) { box.append(el('p', 'pb-note', t('pub.r.none'))); return section(t('pub.r.h'), t('pub.r.m'), box); }
    const list = el('ul', 'pb-posts');
    for (const p of S.posts.slice(0, 10)) list.append(postItem(p));
    box.append(list);
    return section(t('pub.r.h'), t('pub.r.m'), box);
  }
  function renderResults() {
    const old = root.querySelector('.pb-res')?.closest('.pb-sec');
    if (old) old.replaceWith(resultsSec());
  }
  /** Gọi API cho 1 bài; lỗi hiện ngay dưới bài đó (không phải dưới nút Đăng). */
  async function postAction(p, method, url, btn) {
    btn.disabled = true;
    try { replacePost(await api(method, url)); delete S.postErr[p.postId]; } catch (e) { S.postErr[p.postId] = errText(e); }
    renderResults(); poll();
  }
  function postItem(p) {
    const li = el('li', 'pb-post', null, { 'data-post': p.postId });
    const top = el('div', 'pb-post-h');
    top.append(el('b', null, p.title || p.ref || p.postId), micro(p.scheduledFor ? t('pub.r.at', { t: fmtTime(p.scheduledFor) }) : fmtTime(p.createdAt)));
    li.append(top);
    for (const l of p.legs || []) {
      const row = el('div', 'pb-leg st-' + l.state);
      const name = el('span', 'pb-leg-n');
      name.append(el('b', null, l.platformName || l.platform), micro(l.account ? '@' + l.account : ''));
      const st = el('b', 'pb-leg-s', t('pub.st.' + l.state));
      row.append(name, st);
      if (l.url) row.append(el('a', 'pb-link', t('pub.r.view'), { href: l.url, target: '_blank', rel: 'noopener' }));
      li.append(row);
      if (l.held && l.state === 'pending') li.append(micro(t(l.held === 'tiktok_daily_cap' ? 'pub.r.heldCap' : 'pub.r.held')));
      if (l.state === 'failed') {
        const f = el('div', 'pb-fix');
        const fix = I.t('pub.fix.' + (l.category || 'unknown'));
        f.append(el('p', 'pb-fix-t', fix.startsWith('pub.fix.') ? I.srv(l.fix) : fix), micro(l.error || ''));
        li.append(f);
      }
    }
    for (const w of p.warnings || []) li.append(micro(I.srv(w)));
    if (S.postErr[p.postId]) li.append(el('p', 'pb-bad pb-micro pb-post-err', S.postErr[p.postId], { role: 'alert' }));
    const acts = el('div', 'pb-row');
    const enc = encodeURIComponent(p.postId);
    if ((p.legs || []).some((l) => l.state === 'failed')) {
      const r = el('button', 'pb-sec-btn', t('pub.r.retry'), { type: 'button' });
      r.addEventListener('click', () => postAction(p, 'POST', `/api/publish/posts/${enc}/retry`, r));
      acts.append(r);
    }
    const u = el('button', 'pb-link', t('pub.r.refresh'), { type: 'button' });
    u.addEventListener('click', () => postAction(p, 'GET', `/api/publish/posts/${enc}`, u));
    acts.append(u);
    li.append(acts);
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
    if (!S.loaded) load(); else poll();
  });
  window.addEventListener('lumreels:lang', () => { if (S.loaded) { S.vidGrid = null; render(); } });
  if (!root.hidden) load();
  // create.js mở tab đã lưu trước khi file này chạy: nếu tab Đăng đang mở thì nạp ngay
  if (document.querySelector('.tab[data-tab="publish"]')?.getAttribute('aria-selected') === 'true' && !S.loaded) load();
})();
