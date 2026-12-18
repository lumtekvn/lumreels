// Menu "⋯" ở góc phải thanh trên: gom các nút phụ (Wrapped theo mùa, Gói của tôi, Kiểm tra máy) cho thanh trên còn 1 hàng.
// Ngoài menu chỉ còn logo, nút video 0 đồng, VI/EN. "Kiểm tra máy" ra ngoài menu khi doctor báo máy thiếu thứ bắt buộc
// (sự kiện 'lumreels:doctor' / window.LumDoctorState từ doctor-panel.js).
// Bàn phím: Enter/Space/↓ mở và vào mục đầu, ↑/↓/Home/End chuyển mục, Esc đóng và trả focus về nút, Tab đóng. Bấm ra ngoài thì đóng.
// Nạp SAU starter/doctor/wrapped-panel.js (các file đó chèn nút vào .top lúc nạp).
(() => {
  const top = document.querySelector('.top');
  const wrap = document.getElementById('topMenu');
  const btn = document.getElementById('topMenuBtn');
  const list = document.getElementById('topMenuList');
  if (!top || !wrap || !btn || !list) return;
  const ORDER = ['wrappedOpen', 'packsOpen', 'doctorOpen'];

  const items = () => [...list.children].filter((el) => el.matches('button, a') && !el.hidden);
  function intoMenu(el) {
    if (!el) return;
    el.setAttribute('role', 'menuitem');
    el.tabIndex = -1;
    el.classList.add('tm-item');
    const at = ORDER.indexOf(el.id);
    const next = [...list.children].find((c) => ORDER.indexOf(c.id) > at);
    list.insertBefore(el, next || null);
  }
  function outOfMenu(el) {
    if (!el) return;
    el.removeAttribute('role');
    el.removeAttribute('tabindex');
    el.classList.remove('tm-item');
    top.insertBefore(el, wrap);
  }

  ORDER.forEach((id) => intoMenu(document.getElementById(id)));

  // Kiểm tra máy: máy thiếu thứ bắt buộc → để ngoài cho người dùng thấy ngay (có chấm màu)
  function placeDoctor(st) {
    const d = document.getElementById('doctorOpen');
    if (!d) return;
    if (st && st.requiredOk === false) { if (d.parentElement === list) outOfMenu(d); }
    else if (d.parentElement !== list) intoMenu(d);
    sync();
  }
  window.addEventListener('lumreels:doctor', (e) => placeDoctor(e.detail));
  placeDoctor(window.LumDoctorState);

  // không còn mục nào hiện (vd. ngoài mùa Wrapped + chưa có gì khác) thì ẩn luôn nút menu
  function sync() { wrap.hidden = items().length === 0; }
  sync();

  const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
  function open(focus) {
    if (isOpen()) return;
    list.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutside, true);
    const its = items();
    if (focus === 'last') its[its.length - 1]?.focus();
    else if (focus !== false) its[0]?.focus();
  }
  function close(refocus) {
    if (!isOpen()) return;
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    if (refocus) btn.focus();
  }
  function onOutside(e) { if (!wrap.contains(e.target)) close(false); }

  btn.addEventListener('click', () => (isOpen() ? close(false) : open(true)));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); open(true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); open('last'); }
    else if (e.key === 'Escape' && isOpen()) { e.preventDefault(); close(true); }
  });
  list.addEventListener('keydown', (e) => {
    const its = items();
    const i = its.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); its[(i + 1) % its.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); its[(i - 1 + its.length) % its.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); its[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); its[its.length - 1]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close(false);
  });
  // chọn 1 mục: đóng menu và đưa focus về nút menu TRƯỚC khi mục mở hộp thoại → đóng hộp thì focus quay về nút menu
  list.addEventListener('click', (e) => { if (e.target.closest('[role="menuitem"]')) { btn.focus(); close(false); } }, true);
})();
