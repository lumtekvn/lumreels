// Nhãn người đọc cho tên ô nội dung (§3 guidance, dạng snake_case không dấu) hiện trên thẻ job: "tieu_de_nho:" → "Tiêu đề nhỏ:" / "Small title:".
// Đăng ký vào I18N dưới khoá "slot.<tên_ô>" (vi, en). Ô chưa có trong bảng: app.js tự đổi "_" thành dấu cách (formatSlots).
// Số ở cuối tên ô (tieu_de_2, cau_3…) tách ra trước khi tra bảng, nên chỉ cần ghi tên gốc.
(() => {
  const L = {
    cta: ['CTA', 'CTA'],
    tieu_de: ['Tiêu đề', 'Title'],
    tieu_de_nho: ['Tiêu đề nhỏ', 'Small title'],
    tieu_de_lon: ['Tiêu đề lớn', 'Big title'],
    tieu_de_phu: ['Tiêu đề phụ', 'Subtitle'],
    ten_thuong_hieu: ['Tên thương hiệu', 'Brand name'],
    thuong_hieu: ['Thương hiệu', 'Brand'],
    nhan_vat: ['Nhân vật', 'Character'],
    nhan_vat_chinh: ['Nhân vật chính', 'Main character'],
    nhan_vat_phu: ['Nhân vật phụ', 'Side character'],
    nhan_vat_lon: ['Nhân vật lớn', 'Big character'],
    cau_chot: ['Câu chốt', 'Punchline'],
    ket: ['Kết', 'Ending'],
    ket_qua: ['Kết quả', 'Result'],
    ket_luan: ['Kết luận', 'Conclusion'],
    dong_phu: ['Dòng phụ', 'Subline'],
    dong: ['Dòng', 'Line'],
    dong_nho: ['Dòng nhỏ', 'Small line'],
    ten_tiem: ['Tên tiệm', 'Shop name'],
    ten_quan: ['Tên quán', 'Venue name'],
    ten_cua_hang: ['Tên cửa hàng', 'Store name'],
    kenh_cta: ['Kênh (CTA)', 'Channel (CTA)'],
    cau: ['Câu', 'Line'],
    cau_phu: ['Câu phụ', 'Secondary line'],
    cau_ket: ['Câu kết', 'Closing line'],
    cau_mo: ['Câu mở', 'Opening line'],
    cau_hoi: ['Câu hỏi', 'Question'],
    cau_chinh: ['Câu chính', 'Main line'],
    ten_kenh: ['Tên kênh', 'Channel name'],
    nhan_kenh: ['Nhãn kênh', 'Channel tag'],
    kenh: ['Kênh', 'Channel'],
    khau_hieu: ['Khẩu hiệu', 'Slogan'],
    boi_canh: ['Bối cảnh', 'Setting'],
    nhan: ['Nhãn', 'Label'],
    nhan_truoc: ['Nhãn trước', 'Before label'],
    nhan_sau: ['Nhãn sau', 'After label'],
    nhan_series: ['Nhãn series', 'Series tag'],
    nhan_goc: ['Nhãn góc', 'Corner label'],
    nhan_dung: ['Nhãn đúng', '"Right" label'],
    nhan_sai: ['Nhãn sai', '"Wrong" label'],
    nhan_tren: ['Nhãn trên', 'Top label'],
    nhan_moc: ['Nhãn mốc', 'Milestone label'],
    nhan_live: ['Nhãn live', 'Live tag'],
    phu_de: ['Phụ đề', 'Caption'],
    mon_chinh: ['Món chính', 'Main dish'],
    mon_do: ['Món đồ', 'Item'],
    con_so: ['Con số', 'Number'],
    con_dau: ['Con dấu', 'Stamp'],
    con_vat: ['Con vật', 'Animal'],
    vat_the: ['Vật thể', 'Object'],
    vat_chinh: ['Vật chính', 'Main object'],
    vat_phu: ['Vật phụ', 'Secondary object'],
    vat_mo_dau: ['Vật mở đầu', 'Opening object'],
    vat_bieu_tuong: ['Vật biểu tượng', 'Symbol object'],
    vat_bien_hinh: ['Vật biến hình', 'Morphing object'],
    uu_dai: ['Ưu đãi', 'Offer'],
    gia: ['Giá', 'Price'],
    canh_nen: ['Cảnh nền', 'Background'],
    canh_moi: ['Cảnh mới', 'New scene'],
    canh_cu: ['Cảnh cũ', 'Old scene'],
    tuong_thanh: ['Từ tượng thanh', 'Sound effect'],
    tu_nhan: ['Từ nhấn', 'Emphasis word'],
    tu_khoa: ['Từ khoá', 'Keyword'],
    thong_so: ['Thông số', 'Specs'],
    thoai: ['Thoại', 'Dialogue'],
    so_chot: ['Số chốt', 'Key number'],
    san_pham: ['Sản phẩm', 'Product'],
    ten_san_pham: ['Tên sản phẩm', 'Product name'],
    hinh_san_pham: ['Hình sản phẩm', 'Product image'],
    phuong_tien: ['Phương tiện', 'Vehicle'],
    logo: ['Logo', 'Logo'],
    logo_tron: ['Logo tròn', 'Round logo'],
    hud_trai: ['HUD trái', 'Left HUD'],
    hud_phai: ['HUD phải', 'Right HUD'],
    diem: ['Điểm', 'Score'],
    dia_diem: ['Địa điểm', 'Location'],
    dia_chi: ['Địa chỉ', 'Address'],
    cot: ['Cột', 'Column'],
    combo: ['Combo', 'Combo'],
    bieu_tuong: ['Biểu tượng', 'Icon'],
    bieu_tuong_tren: ['Biểu tượng trên', 'Top icon'],
    bang_chay: ['Băng chạy', 'Ticker'],
    trang_thai: ['Trạng thái', 'Status'],
    thiet_bi: ['Thiết bị', 'Device'],
    the: ['Thẻ', 'Card'],
    thanh_pham: ['Thành phẩm', 'Final result'],
    ten_truyen: ['Tên truyện', 'Story title'],
    split: ['Mốc giờ', 'Split time'],
    so_trang: ['Số trang', 'Page number'],
    so_tap: ['Số tập', 'Episode number'],
    nhip: ['Nhịp', 'Beat'],
    ngay_gio: ['Ngày giờ', 'Date and time'],
    nan_nhan: ['Nạn nhân', 'Victim'],
    moc_thoi_gian: ['Mốc thời gian', 'Timestamp'],
    loi_ke: ['Lời kể', 'Narration'],
    loi_doc: ['Lời đọc', 'Voiceover'],
    lich_to: ['Tờ lịch', 'Calendar page'],
    hoa_tiet: ['Hoạ tiết', 'Pattern'],
    hanh_dong: ['Hành động', 'Action'],
    hang: ['Hạng', 'Rank'],
    dong_ho: ['Đồng hồ', 'Clock'],
    don_vi: ['Đơn vị', 'Unit'],
    dich_den: ['Đích đến', 'Destination'],
    dau_trang: ['Đầu trang', 'Header'],
    dao_cu: ['Đạo cụ', 'Prop'],
    danh_sach_phong_cach: ['Danh sách phong cách', 'Style list'],
    dac_diem: ['Đặc điểm', 'Feature'],
    chuoi_dong_tac: ['Chuỗi động tác', 'Move sequence'],
    chu_thich: ['Chú thích', 'Note'],
    chu_the: ['Chủ thể', 'Subject'],
    chu_ket: ['Chữ kết', 'Closing text'],
    chip: ['Chip', 'Chip'],
    chi_so_dau: ['Chỉ số đầu', 'Starting value'],
    cap: ['Cấp', 'Level'],
    bong_thoai_mo: ['Bóng thoại mở', 'Opening speech bubble'],
    ban_dong_hanh: ['Bạn đồng hành', 'Companion'],
    bai_hoc: ['Bài học', 'Lesson'],
    am_thanh_chu: ['Âm thanh chữ', 'Sound word'],
  };
  const vi = {}; const en = {};
  for (const [k, [a, b]] of Object.entries(L)) { vi['slot.' + k] = a; en['slot.' + k] = b; }
  window.I18N?.extend(vi, en);

  const I = () => window.I18N;
  /** Tên ô thô "tieu_de_nho:" → nhãn theo ngôn ngữ giao diện. Số cuối giữ lại: cau_2 → "Câu 2". Ô lạ: "_" → dấu cách. */
  function slotLabel(key) {
    const m = /^(.*?)(?:_(\d{1,2}))?$/.exec(key); const base = m[1]; const n = m[2] ? ' ' + m[2] : '';
    const k = 'slot.' + base; const v = I().t(k);
    if (v !== k) return v + n;
    const h = base.replace(/_+/g, ' ');
    return h.charAt(0).toUpperCase() + h.slice(1) + n;
  }
  /** Chỉ đổi dòng bắt đầu bằng tên ô (có "_" hoặc có trong bảng), không đụng câu thường của người dùng. Trả chuỗi thô: chỗ gọi tự esc. */
  const formatSlots = (s) => String(s ?? '').replace(/^([ \t]*(?:[-•*][ \t]*)?)([a-z][a-z0-9_]{1,40})([ \t]*):/gm,
    (all, pre, key, sp) => (key.includes('_') || I().t('slot.' + key) !== 'slot.' + key ? `${pre}${slotLabel(key)}${sp}:` : all));

  // Dòng log cuối trên thẻ job: log.txt viết tiếng Việt (công cụ khác đọc nó), nên giao diện EN dịch các dòng hay gặp,
  // dòng lạ thì thay bằng trạng thái đã dịch. VI giữ nguyên dòng log. Log đầy đủ vẫn ở mục "Log kỹ thuật".
  const VI_CHARS = /[ăâđêôơưạảãấầẩẫậắằẳẵặẹẻẽếềểễệỉĩịọỏõốồổỗộớờởỡợụủũứừửữựỳỵỷỹ]/i;
  const STATUS = ['scheduled', 'queued', 'generating', 'waiting_agent', 'previewing', 'rendering', 'done', 'error'];
  const st = (s) => (STATUS.includes(s) ? I().t('st.' + s) : s);
  const LOG_EN = [
    [/^trạng thái → (\w+)(?:: (.*))?$/, (m) => `status → ${st(m[1])}${m[2] ? ': ' + I().srv(m[2]) : ''}`],
    [/^tạo job dựng sẵn: cảnh ([\w-]+) \(mẫu (\w+)\), (\d+)s/, (m) => `created ready-made job: scene ${m[1]} (template ${m[2]}), ${m[3]}s, no AI, $0`],
    [/^tạo job: mẫu (\S+)/, (m) => `created job: template ${m[1]}`],
    [/^render theo (\d+) đoạn/, (m) => `rendering in ${m[1]} parts`],
    [/^render (\d+)%/, (m) => `rendering ${m[1]}%`],
    [/^preview: /, () => 'preview ready'],
    [/^khung ([\d.]+)s: /, (m) => `frame at ${m[1]}s ready`],
    [/^đã nối (\d+) đoạn/, (m) => `joined ${m[1]} parts`],
    [/^out: \S+\s+(.*)$/, (m) => `output: ${m[1]}`],
    [/^nhận scene\/index\.html \((\d+) ký tự\)/, (m) => `scene received (${m[1]} characters)`],
    [/^giữ .*: đã render xong lần trước$/, () => 'kept a part rendered earlier'],
    [/^làm tiếp/, () => 'resuming'],
    [/^CẢNH BÁO:? (.*)$/, (m) => `warning: ${I().srv(m[1])}`],
    [/^LỖI: (.*)$/, (m) => `error: ${I().srv(m[1])}`],
  ];
  /** statusLabel: nhãn trạng thái hiện tại của job (đã dịch), dùng khi dòng log không dịch được. */
  function liveLine(line, statusLabel) {
    if (I().lang !== 'en') return line;
    const m0 = /^(\[\d\d:\d\d:\d\d\] )?([\s\S]*)$/.exec(String(line ?? '')); const ts = m0[1] || '';
    for (const [re, f] of LOG_EN) {
      const m = re.exec(m0[2]);
      if (m) { const s = f(m); if (!VI_CHARS.test(s)) return ts + s; break; }
    }
    return ts + I().t('job.logLive', { st: statusLabel });
  }
  window.LumJobText = { slotLabel, formatSlots, liveLine };
})();
