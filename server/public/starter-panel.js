// Cảnh dựng sẵn — "Video 0 đồng, không cần AI" (generator/starters.mjs, GET /api/starters, POST /api/jobs { starter }).
// - window.LumStarters.form({ onStarted }) → khối chọn cảnh + sửa chữ + nút dựng; dùng trong thẻ "Làm video đầu tiên"
//   (doctor-panel.js) và trong hộp mở từ nút "Video 0 đồng" trên thanh trên.
// - Chữ người dùng chỉ vào .value / textContent. Chữ mẫu, tên cảnh lấy từ starters/starters.json (có sẵn vi + en).
(() => {
  const I = window.I18N;
  I.extend({
    'st.btn': 'Video 0 đồng',
    'st.btnShort': 'Video 0đ',
    'st.btnAria': 'Làm video từ cảnh dựng sẵn, không cần AI, 0 đồng',
    'st.dlgH': 'Video 0 đồng, không cần AI',
    'st.dlgSub': 'Chọn một cảnh dựng sẵn, sửa chữ, bấm dựng. Render ngay trên máy, khoảng 1 phút, không cần khoá API.',
    'st.close': 'Đóng',
    'st.pick': 'Chọn cảnh',
    'st.title': 'Tiêu đề', 'st.lines': 'Các dòng', 'st.cta': 'Câu chốt',
    'st.linesHelp': 'Mỗi dòng một ý, tối đa {n} dòng.',
    'st.count': '{n}/{max}',
    'st.reset': 'Dùng lại chữ mẫu',
    'st.go': 'Dựng video · 0 đồng',
    'st.sending': 'Đang gửi…',
    'st.meta': '{d} giây · dọc 9:16 · có nhạc và tiếng động',
    'st.started': 'Đang dựng. Khoảng 1 phút nữa video hiện ở danh sách bên dưới.',
    'st.sent': 'Đã gửi · sửa chữ để dựng bản khác',
    'st.ctaPh': 'Để trống thì dùng: {s}',
    'st.again': 'Dựng thêm bản khác',
    'st.err': 'Chưa dựng được: {msg}',
    'st.loadErr': 'Không tải được danh sách cảnh dựng sẵn. Tải lại trang.',
    'st.loading': 'Đang tải cảnh…',
    'st.errTitle': 'Điền tiêu đề.',
    'st.errLines': 'Cần ít nhất 1 dòng.',
    'st.errMany': 'Tối đa {n} dòng.',
    'st.errLong': 'Dòng {i} dài quá {n} ký tự.',
    'st.errTitleLong': 'Tiêu đề dài quá {n} ký tự.',
    'st.errCtaLong': 'Câu chốt dài quá {n} ký tự.',
    'st.aiNext': 'Muốn AI viết cảnh mới, đúng nội dung của bạn? Bấm Kiểm tra máy và chọn một đường AI (có đường miễn phí).',
  }, {
    'st.btn': '$0 video',
    'st.btnShort': '$0 video',
    'st.btnAria': 'Make a video from a ready-made scene, no AI, $0',
    'st.dlgH': '$0 video, no AI needed',
    'st.dlgSub': 'Pick a ready-made scene, edit the text, hit build. It renders on your computer in about a minute, no API key.',
    'st.close': 'Close',
    'st.pick': 'Pick a scene',
    'st.title': 'Title', 'st.lines': 'Lines', 'st.cta': 'Closing line',
    'st.linesHelp': 'One point per line, up to {n} lines.',
    'st.count': '{n}/{max}',
    'st.reset': 'Use sample text',
    'st.go': 'Build video · $0',
    'st.sending': 'Sending…',
    'st.meta': '{d} seconds · vertical 9:16 · music and sound effects',
    'st.started': 'Building. The video shows up in the list below in about a minute.',
    'st.sent': 'Sent · edit the text to build another',
    'st.ctaPh': 'Leave empty to use: {s}',
    'st.again': 'Build another version',
    'st.err': 'Could not start: {msg}',
    'st.loadErr': 'Could not load the ready-made scenes. Reload the page.',
    'st.loading': 'Loading scenes…',
    'st.errTitle': 'Fill in the title.',
    'st.errLines': 'Add at least one line.',
    'st.errMany': 'Up to {n} lines.',
    'st.errLong': 'Line {i} is longer than {n} characters.',
    'st.errTitleLong': 'The title is longer than {n} characters.',
    'st.errCtaLong': 'The closing line is longer than {n} characters.',
    'st.aiNext': 'Want AI to write a new scene for your own content? Open System check and pick an AI option (there is a free one).',
  });
  const t = (k, v) => I.t(k, v);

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
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  const len = (s) => Array.from(s).length;

  let list = null; let loading = null;
  async function load() {
    if (list) return list;
    loading ||= fetch('/api/starters').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((j) => { list = j; return j; }).finally(() => { loading = null; });
    return loading;
  }

  // Bản nháp dùng chung giữa thẻ và hộp (cùng phiên trang): { id, title, lines, cta, edited }
  const draft = { id: null, title: '', lines: '', cta: '', edited: false, lang: null };
  function fillDefaults(s) {
    const d = s.defaults[I.lang] || s.defaults.vi;
    Object.assign(draft, { id: s.id, title: d.title, lines: d.lines.join('\n'), cta: d.cta, edited: false, lang: I.lang });
  }

  /** Khối form. opts.onStarted(job) sau khi gửi thành công; opts.idPrefix để id phần tử không trùng giữa thẻ và hộp. */
  // Thẻ cảnh dựng sẵn đang trên màn → ẩn thanh "Dựng video" dính đáy (màn hẹp) để chỉ còn 1 nút Dựng
  const watched = new Set();
  let raf = 0;
  function syncInView() {
    raf = 0;
    let any = false;
    for (const el of watched) {
      if (!el.isConnected) { watched.delete(el); continue; }
      if (el.closest('dialog:not([open])')) continue;
      const r = el.getBoundingClientRect();
      if (r.height && r.bottom > 0 && r.top < innerHeight) { any = true; break; }
    }
    document.body.classList.toggle('sp-inview', any);
  }
  const queueSync = () => { if (!raf) raf = setTimeout(syncInView, 60); };
  addEventListener('scroll', queueSync, { passive: true });
  addEventListener('resize', queueSync);
  new MutationObserver(queueSync).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  function watchInView(el) { watched.add(el); queueSync(); }

  function form(opts = {}) {
    const P = opts.idPrefix || 'st';
    const wrap = h('div.sp', { 'aria-busy': 'true' }, h('p.sp-load', {}, t('st.loading')));
    let state = { sending: false, started: null, err: '' };
    load().then(draw, () => { wrap.replaceChildren(h('p.sp-err', { role: 'alert' }, t('st.loadErr'))); wrap.removeAttribute('aria-busy'); });

    function draw() {
      wrap.removeAttribute('aria-busy');
      const prevFocus = document.activeElement?.id;
      if (!draft.id || !list.find((s) => s.id === draft.id)) fillDefaults(list[0]);
      else if (!draft.edited && draft.lang !== I.lang) fillDefaults(list.find((s) => s.id === draft.id));
      const cur = list.find((s) => s.id === draft.id);
      const L = cur.limits;
      const lab = cur.labels[I.lang] || cur.labels.vi;

      // chọn cảnh: nhóm radio có ảnh
      const pick = h('div.sp-pick', { role: 'radiogroup', 'aria-labelledby': P + 'PickH' });
      list.forEach((s, i) => {
        const on = s.id === draft.id;
        const b = h('button.sp-card' + (on ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(on), tabindex: on ? '0' : '-1', id: `${P}Card-${s.id}`, 'data-id': s.id },
          h('span.sp-th', {}, s.thumb ? h('img', { src: (I.lang === 'en' && s.thumbEn) || s.thumb, alt: '', width: '72', height: '128', loading: 'lazy' }) : null, on ? h('span.sp-ck', { icon: CHECK, 'aria-hidden': 'true' }) : null),
          h('span.sp-nm', {}, s.name[I.lang] || s.name.vi));
        b.addEventListener('click', () => choose(s));
        b.addEventListener('keydown', (e) => {
          const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!d) return;
          e.preventDefault();
          const n = list[(i + d + list.length) % list.length];
          choose(n); document.getElementById(`${P}Card-${n.id}`)?.focus();
        });
        pick.append(b);
      });
      function choose(s) {
        if (s.id === draft.id) return;
        if (draft.edited) draft.id = s.id; else fillDefaults(s);
        state.err = ''; state.started = null; draw();
      }

      const counter = (id, n, max) => h('span.sp-count' + (n > max ? '.over' : ''), { id, 'aria-live': 'polite' }, t('st.count', { n, max }));
      const field = (key, el, max, help) => {
        const cid = `${P}${key}C`;
        el.addEventListener('input', () => {
          draft[key] = el.value; draft.edited = true; state.err = '';
          if (state.started) { state.started = null; wrap.querySelector('.sp-ok')?.remove(); const g = wrap.querySelector('.sp-go'); if (g) { g.disabled = false; g.querySelector('span').textContent = t('st.go'); } }
          const n = key === 'lines' ? Math.max(0, ...el.value.split('\n').map(len)) : len(el.value);
          const c = document.getElementById(cid);
          if (c) { c.textContent = t('st.count', { n, max }); c.classList.toggle('over', n > max); }
          const e = wrap.querySelector('.sp-err'); if (e) e.remove();
        });
        const n = key === 'lines' ? Math.max(0, ...el.value.split('\n').map(len)) : len(el.value);
        return h('div.sp-f', {},
          h('div.sp-fh', {}, h('label', { for: el.id }, lab[key] || t('st.' + key)), counter(cid, n, max)),
          el, help ? h('p.sp-help', { id: el.id + 'H' }, help) : null);
      };
      const title = h('input.sp-in', { id: P + 'Title', type: 'text', autocomplete: 'off', maxlength: String(L.title + 20) });
      title.value = draft.title;
      const lines = h('textarea.sp-in.sp-ta', { id: P + 'Lines', rows: String(L.lines), 'aria-describedby': P + 'LinesH' });
      lines.value = draft.lines;
      const cta = h('input.sp-in', { id: P + 'Cta', type: 'text', autocomplete: 'off', maxlength: String(L.cta + 20) });
      cta.value = draft.cta;
      cta.placeholder = t('st.ctaPh', { s: (cur.defaults[I.lang] || cur.defaults.vi).cta });

      // khoá khi đang gửi và sau khi gửi xong (tới khi sửa chữ / đổi cảnh) → bấm 2 lần không ra 2 job
      const go = h('button.go.sp-go', { type: 'button', icon: PLAY, disabled: state.sending || !!state.started }, h('span', {}, state.sending ? t('st.sending') : state.started ? t('st.sent') : t('st.go')));
      go.addEventListener('click', () => submit(cur));
      const reset = h('button.mini.sp-reset', { type: 'button' }, t('st.reset'));
      reset.addEventListener('click', () => { fillDefaults(cur); state.err = ''; draw(); document.getElementById(P + 'Title')?.focus(); });

      const kids = [
        h('h4.sp-h', { id: P + 'PickH' }, t('st.pick')), pick,
        h('p.sp-blurb', {}, (cur.blurb[I.lang] || cur.blurb.vi), ' ', h('span.sp-meta', {}, t('st.meta', { d: cur.durationS }))),
        h('div.sp-fields', {},
          field('title', title, L.title),
          field('lines', lines, L.line, t('st.linesHelp', { n: L.lines })),
          field('cta', cta, L.cta)),
      ];
      if (state.err) kids.push(h('p.sp-err', { role: 'alert' }, state.err));
      if (state.started) kids.push(h('p.sp-ok', { role: 'status', icon: CHECK }, t('st.started')));
      kids.push(h('div.sp-act', {}, go, reset));
      wrap.replaceChildren(...kids);
      if (prevFocus && document.getElementById(prevFocus)) document.getElementById(prevFocus).focus();
    }

    function check(cur) {
      const L = cur.limits;
      const ls = draft.lines.split('\n').map((x) => x.trim()).filter(Boolean);
      if (!draft.title.trim()) return t('st.errTitle');
      if (len(draft.title.trim()) > L.title) return t('st.errTitleLong', { n: L.title });
      if (!ls.length) return t('st.errLines');
      if (ls.length > L.lines) return t('st.errMany', { n: L.lines });
      const bad = ls.findIndex((x) => len(x) > L.line);
      if (bad >= 0) return t('st.errLong', { i: bad + 1, n: L.line });
      if (len(draft.cta.trim()) > L.cta) return t('st.errCtaLong', { n: L.cta });
      return '';
    }
    async function submit(cur) {
      if (state.sending || state.started) return;
      const bad = check(cur);
      if (bad) { state.err = bad; draw(); return; }
      state = { ...state, sending: true, err: '', started: null };
      draw();
      try {
        const r = await fetch('/api/jobs', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'starter', source: opts.source || 'starter', starter: { id: cur.id, lang: I.lang, fields: { title: draft.title, lines: draft.lines.split('\n'), cta: draft.cta } } }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(I.srv(j.error) || String(r.status));
        state = { sending: false, err: '', started: j.id };
        window.dispatchEvent(new Event('lumreels:jobs-reload'));
        opts.onStarted?.(j);
      } catch (e) {
        state = { ...state, sending: false, err: t('st.err', { msg: e.message }) };
      }
      draw();
      wrap.querySelector('.sp-ok, .sp-err')?.scrollIntoView({ block: 'nearest' });
    }
    window.addEventListener('lumreels:lang', () => { if (list && wrap.isConnected) draw(); });
    watchInView(wrap);
    return wrap;
  }

  // ---------- nút "Video 0 đồng" trên thanh trên + hộp ----------
  const dlg = h('dialog.pk-dlg.sp-dlg', { 'aria-labelledby': 'stDlgH' });
  document.body.append(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  function openDlg() {
    const close = h('button.x', { type: 'button', 'aria-label': t('st.close') }, '×');
    close.addEventListener('click', () => dlg.close());
    dlg.replaceChildren(
      h('div.pk-head', {}, h('h2.pk-h', { id: 'stDlgH' }, t('st.dlgH')), close),
      h('div.pk-body.sp-body', {}, h('p.sp-sub', {}, t('st.dlgSub')), form({ idPrefix: 'stD', source: 'starter', onStarted: () => setTimeout(() => { if (dlg.open) dlg.close(); }, 1400) }), h('p.sp-next', {}, t('st.aiNext'))));
    if (!dlg.open) dlg.showModal();
  }
  const btn = h('button.ghost.sp-open', { type: 'button', id: 'starterOpen', 'aria-haspopup': 'dialog' }, h('span.sp-open-t'), h('span.sp-open-s', { 'aria-hidden': 'true' }));
  const top = document.querySelector('.top');
  top?.insertBefore(btn, [document.getElementById('doctorOpen'), document.getElementById('topMenu')].find((el) => el?.parentElement === top) || top.querySelector('.lang-sw'));
  btn.addEventListener('click', openDlg);
  const paint = () => { btn.querySelector('.sp-open-t').textContent = t('st.btn'); btn.querySelector('.sp-open-s').textContent = t('st.btnShort'); /* nhãn ngắn cho màn ≤480px */ btn.setAttribute('aria-label', t('st.btnAria')); };
  paint();
  window.addEventListener('lumreels:lang', () => { paint(); if (dlg.open) openDlg(); });

  window.LumStarters = { form, load, open: openDlg };
})();
