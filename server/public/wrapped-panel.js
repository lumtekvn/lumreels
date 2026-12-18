// "Claude Code Wrapped": nút trên thanh trên → hộp xem trước số liệu đọc từ log Claude Code trên máy,
// tắt từng mục / ẩn tên dự án, chọn chữ trên video + độ dài + nhạc → Dựng video (job thường, hiện trong danh sách video).
// API (wrapped/http.mjs): GET /api/wrapped/stats?year=, POST /api/wrapped. Chữ từ log (tên dự án, tool) chỉ vào textContent.
(() => {
  const I = window.I18N;
  I.extend({
    'wr.btn': 'Wrapped {y}',
    'wr.title': 'Claude Code Wrapped {y}',
    'wr.sub': 'Reel dọc tổng kết năm từ log Claude Code trên máy này. Không dùng AI, không gửi gì ra mạng, không đưa nội dung tin nhắn lên video.',
    'wr.close': 'Đóng',
    'wr.loading': 'Đang đọc log Claude Code trên máy…',
    'wr.loadingN': 'Đang đọc log Claude Code trên máy: {d}/{n} file…',
    'wr.loadErr': 'Không đọc được số liệu: {e}',
    'wr.retry': 'Thử lại',
    'wr.none': 'Không thấy log Claude Code trên máy này',
    'wr.noneHint': 'LumReels đọc thư mục ~/.claude/projects. Dùng Claude Code một lúc rồi mở lại hộp này.',
    'wr.empty': 'Năm {y} chưa có hoạt động Claude Code nào trên máy này.',
    'wr.range': 'Log trên máy có từ {a} đến {b}.',
    'wr.keep': 'Claude Code mặc định chỉ giữ log 30 ngày. Muốn Wrapped năm sau đủ cả năm, tăng cleanupPeriodDays trong ~/.claude/settings.json.',
    'wr.pick': 'Mục đưa lên video',
    'wr.pickHint': 'Bỏ chọn mục nào thì mục đó không xuất hiện trong video.',
    'wr.i.volume': 'Lời nhắn và phiên', 'wr.i.days': 'Ngày code và chuỗi dài nhất', 'wr.i.hours': 'Giờ vàng',
    'wr.i.projects': 'Dự án nhiều nhất', 'wr.i.tools': 'Tool dùng nhiều nhất', 'wr.i.models': 'Model ruột', 'wr.i.tokens': 'Token',
    'wr.v.volume': '{p} lời nhắn · {s} phiên', 'wr.v.days': '{d} ngày · chuỗi {s} ngày', 'wr.v.hours': '{h}:00',
    'wr.anon': 'Ẩn tên dự án (hiện Dự án A, B, C)',
    'wr.opts': 'Tuỳ chọn video',
    'wr.lang': 'Chữ trên video', 'wr.dur': 'Độ dài', 'wr.music': 'Nhạc nền',
    'wr.m.upbeat': 'Sôi động', 'wr.m.epic': 'Hoành tráng', 'wr.m.retro-8bit': 'Game 8-bit', 'wr.m.chill': 'Nhẹ nhàng', 'wr.m.none': 'Không nhạc',
    'wr.go': 'Dựng video',
    'wr.going': 'Đang gửi…',
    'wr.building': 'Đang dựng video, khoảng 1–3 phút. Đóng hộp này cũng được, video hiện trong danh sách video.',
    'wr.done': 'Xong. Video của bạn đây.',
    'wr.dl': 'Tải MP4',
    'wr.again': 'Dựng bản khác',
    'wr.fail': 'Dựng lỗi: {e}',
    'wr.minOne': 'Chọn ít nhất 1 mục.',
    'wr.scan': 'Đã đọc {f} file log trong {s} giây.',
  }, {
    'wr.btn': 'Wrapped {y}',
    'wr.title': 'Claude Code Wrapped {y}',
    'wr.sub': 'A vertical year-in-review reel from the Claude Code logs on this machine. No AI, nothing sent over the network, no message content on the video.',
    'wr.close': 'Close',
    'wr.loading': 'Reading Claude Code logs on this machine…',
    'wr.loadingN': 'Reading Claude Code logs on this machine: {d}/{n} files…',
    'wr.loadErr': 'Could not read the stats: {e}',
    'wr.retry': 'Try again',
    'wr.none': 'No Claude Code logs on this machine',
    'wr.noneHint': 'LumReels reads ~/.claude/projects. Use Claude Code for a while, then open this again.',
    'wr.empty': 'No Claude Code activity in {y} on this machine yet.',
    'wr.range': 'Logs on this machine go from {a} to {b}.',
    'wr.keep': 'Claude Code keeps logs for 30 days by default. For a full year next time, raise cleanupPeriodDays in ~/.claude/settings.json.',
    'wr.pick': 'What goes in the video',
    'wr.pickHint': 'Untick anything you do not want to show.',
    'wr.i.volume': 'Prompts and sessions', 'wr.i.days': 'Active days and longest streak', 'wr.i.hours': 'Power hour',
    'wr.i.projects': 'Top projects', 'wr.i.tools': 'Top tools', 'wr.i.models': 'Go-to model', 'wr.i.tokens': 'Tokens',
    'wr.v.volume': '{p} prompts · {s} sessions', 'wr.v.days': '{d} days · {s}-day streak', 'wr.v.hours': '{h}:00',
    'wr.anon': 'Hide project names (show Project A, B, C)',
    'wr.opts': 'Video options',
    'wr.lang': 'Video text', 'wr.dur': 'Length', 'wr.music': 'Music',
    'wr.m.upbeat': 'Upbeat', 'wr.m.epic': 'Epic', 'wr.m.retro-8bit': '8-bit', 'wr.m.chill': 'Chill', 'wr.m.none': 'No music',
    'wr.go': 'Make the video',
    'wr.going': 'Sending…',
    'wr.building': 'Rendering, about 1–3 minutes. You can close this; the video shows up in your video list.',
    'wr.done': 'Done. Here is your video.',
    'wr.dl': 'Download MP4',
    'wr.again': 'Make another',
    'wr.fail': 'Render failed: {e}',
    'wr.minOne': 'Pick at least one item.',
    'wr.scan': 'Read {f} log files in {s} s.',
  });
  const t = (k, v) => I.t(k, v);
  const ITEMS = ['volume', 'days', 'hours', 'projects', 'tools', 'models', 'tokens'];
  const MUSIC = ['upbeat', 'epic', 'retro-8bit', 'chill', 'none'];
  const DURS = [15, 30, 45];
  // đầu tháng 1 thì mặc định năm vừa qua (Wrapped hay được làm vào tuần đầu năm mới)
  const now = new Date();
  const YEAR = now.getMonth() === 0 && now.getDate() <= 15 ? now.getFullYear() - 1 : now.getFullYear();
  // Wrapped là thứ theo mùa: nút chỉ hiện từ 1/12 tới hết 15/1 (trong menu "⋯" của thanh trên, xem top-menu.js)
  const inSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 15);
  window.LumWrappedSeason = inSeason;

  function h(tag, cls, text, attrs = {}) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? '' : String(v));
    return e;
  }
  const fmt = (n) => Number(n || 0).toLocaleString(I.locale);
  // cùng cách ghi với video (wrapped/scene.mjs fmtCompact): vi "13,2 tỷ", en "13.2B"
  const compact = (n) => {
    n = Number(n || 0);
    const units = I.lang === 'vi' ? [[1e9, ' tỷ'], [1e6, ' triệu'], [1e3, ' nghìn']] : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [v, u] of units) if (n >= v) { const x = n / v; const s = x >= 100 ? String(Math.round(x)) : x.toFixed(1).replace(/\.0$/, ''); return (I.lang === 'vi' ? s.replace('.', ',') : s) + u; }
    return fmt(n);
  };
  const dateTxt = (k) => (k ? new Date(k + 'T12:00:00').toLocaleDateString(I.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  // ---------- trạng thái ----------
  let stats = null; let loadErr = ''; let loading = false; let prog = null;
  const st = { off: new Set(), anon: true, /* mặc định ẩn tên dự án: video là để đăng công khai */ lang: I.lang, dur: 30, music: 'upbeat', phase: 'pick', job: null, err: '' };
  let poll = null;

  // ---------- nút ----------
  const btn = h('button', 'ghost wr-open', null, { type: 'button', id: 'wrappedOpen', 'aria-haspopup': 'dialog' });
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5-.5S12 7 12 7zm0 0c2-4 6-3 5-.5S12 7 12 7z"/></svg><span class="wr-btn-t"></span>';
  const top = document.querySelector('.top');
  top.insertBefore(btn, [document.getElementById('doctorOpen'), document.getElementById('topMenu')].find((el) => el?.parentElement === top) || top.querySelector('.lang-sw'));
  btn.hidden = !inSeason(now);
  btn.addEventListener('click', open);
  const paintBtn = () => { btn.querySelector('.wr-btn-t').textContent = t('wr.btn', { y: YEAR }); };

  // ---------- hộp ----------
  const dlg = h('dialog', 'pk-dlg wr-dlg', null, { 'aria-labelledby': 'wrTitle' });
  document.body.append(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { if (poll) { clearInterval(poll); poll = null; } });

  async function load(fresh = false) {
    loading = true; loadErr = ''; prog = null; paint();
    // hỏi tiến độ quét (số file đã đọc / tổng) trong lúc chờ
    const pt = setInterval(async () => {
      try { const r = await fetch(`/api/wrapped/progress?year=${YEAR}`); if (r.ok) { prog = await r.json(); if (loading) paint(); } } catch { /* bỏ qua */ }
    }, 700);
    try {
      const r = await fetch(`/api/wrapped/stats?year=${YEAR}${fresh ? '&fresh=1' : ''}`);
      const j = await r.json();
      if (!r.ok) throw new Error(I.srv(j.error) || r.status);
      stats = j;
    } catch (e) { loadErr = e.message || String(e); }
    clearInterval(pt);
    loading = false; paint();
  }
  function open() {
    st.lang = I.lang;
    if (st.phase === 'error') st.phase = 'pick';
    dlg.showModal();
    // đóng hộp lúc đang dựng rồi mở lại: hỏi lại trạng thái job (vòng hỏi đã dừng khi đóng hộp)
    if (st.phase === 'building' && st.job && !poll) { poll = setInterval(check, 3000); check(); }
    if (!stats) load(); else paint();
  }

  function valueOf(k) {
    const s = stats;
    switch (k) {
      case 'volume': return t('wr.v.volume', { p: fmt(s.prompts), s: fmt(s.sessions) });
      case 'days': return t('wr.v.days', { d: fmt(s.activeDays), s: fmt(s.longestStreak?.days || 0) });
      case 'hours': return s.peakHour == null ? '' : t('wr.v.hours', { h: String(s.peakHour).padStart(2, '0') });
      case 'projects': return (s.projects || []).slice(0, 3).map((p, i) => (st.anon ? (I.lang === 'vi' ? 'Dự án ' : 'Project ') + 'ABC'[i] : p.name)).join(' · ');
      case 'tools': return (s.tools || []).slice(0, 3).map((x) => x.name).join(' · ');
      case 'models': return s.models?.[0]?.name || '';
      case 'tokens': return s.tokens?.hasData ? compact(s.tokens.total) : '';
      default: return '';
    }
  }
  const available = (k) => !!valueOf(k);

  function head() {
    const hd = h('div', 'pk-head');
    const ttl = h('div', 'wr-ttl');
    ttl.append(h('h2', 'pk-h', t('wr.title', { y: YEAR }), { id: 'wrTitle' }));
    const x = h('button', 'x wr-x', '×', { type: 'button', 'aria-label': t('wr.close') });
    x.addEventListener('click', () => dlg.close());
    hd.append(ttl, x);
    return hd;
  }

  function seg(name, opts, cur, onPick, label) {
    const box = h('div', 'wr-seg', null, { role: 'radiogroup', 'aria-label': label, 'data-name': name });
    for (const [v, txt] of opts) {
      const b = h('button', 'wr-chip' + (v === cur ? ' on' : ''), txt, { type: 'button', role: 'radio', 'aria-checked': String(v === cur), 'data-v': v });
      b.disabled = st.phase === 'building' || st.phase === 'sending';
      b.addEventListener('click', () => { onPick(v); paint(); });
      box.append(b);
    }
    return box;
  }

  function paint() {
    paintBtn();
    if (!dlg.open) return;
    const body = h('div', 'pk-body wr-body');
    body.append(h('p', 'wr-sub', t('wr.sub')));
    if (loading && !stats) body.append(h('div', 'pk-load', prog && prog.total ? t('wr.loadingN', { d: fmt(prog.done), n: fmt(prog.total) }) : t('wr.loading'), { role: 'status' }));
    else if (loadErr) {
      const e = h('div', 'pk-err', t('wr.loadErr', { e: loadErr }), { role: 'alert' });
      const r = h('button', 'btn', t('wr.retry'), { type: 'button' }); r.addEventListener('click', () => load(true));
      body.append(e, r);
    } else if (stats && !stats.found) {
      body.append(h('div', 'wr-empty', null)); body.lastChild.append(h('strong', null, t('wr.none')), h('p', null, t('wr.noneHint')));
    } else if (stats && !stats.prompts && !stats.replies) {
      body.append(h('div', 'wr-empty', t('wr.empty', { y: YEAR })));
    } else if (stats) pickView(body);
    // vẽ lại cả hộp: giữ chỗ focus của bàn phím (ô đang bấm) và vị trí cuộn
    const a = document.activeElement;
    const sel = !a || !dlg.contains(a) ? null : a.dataset.item ? `[data-item="${a.dataset.item}"]` : a.hasAttribute('data-anon') ? '[data-anon]'
      : a.dataset.v != null ? `.wr-seg[data-name="${a.closest('.wr-seg')?.dataset.name}"] [data-v="${a.dataset.v}"]` : a.classList.contains('wr-go') ? '.wr-go' : null;
    const scroll = dlg.querySelector('.wr-body')?.scrollTop || 0;
    dlg.replaceChildren(head(), body);
    body.scrollTop = scroll;
    if (sel) dlg.querySelector(sel)?.focus();
  }

  function pickView(body) {
    const s = stats;
    if (s.range?.first) body.append(h('p', 'wr-range', t('wr.range', { a: dateTxt(s.range.first), b: dateTxt(s.range.last) }) + ' ' + t('wr.keep')));
    // mục
    body.append(h('h3', 'wr-h', t('wr.pick')), h('p', 'wr-hint', t('wr.pickHint')));
    const list = h('ul', 'wr-list');
    for (const k of ITEMS) {
      if (!available(k)) continue;
      const li = h('li', 'wr-row');
      const lab = h('label', 'wr-item');
      const cb = h('input', null, null, { type: 'checkbox', 'data-item': k });
      cb.checked = !st.off.has(k);
      cb.disabled = st.phase === 'building' || st.phase === 'sending';
      cb.addEventListener('change', () => { if (cb.checked) st.off.delete(k); else st.off.add(k); paint(); });
      const txt = h('span', 'wr-txt');
      txt.append(h('span', 'wr-name', t('wr.i.' + k)), h('span', 'wr-val' + (st.off.has(k) ? ' off' : ''), valueOf(k)));
      lab.append(cb, txt);
      li.append(lab);
      if (k === 'projects' && !st.off.has(k)) {
        const an = h('label', 'pk-check wr-anon');
        const c2 = h('input', null, null, { type: 'checkbox', 'data-anon': '' });
        c2.checked = st.anon;
        c2.addEventListener('change', () => { st.anon = c2.checked; paint(); });
        an.append(c2, h('span', null, t('wr.anon')));
        li.append(an);
      }
      list.append(li);
    }
    body.append(list);
    // tuỳ chọn
    body.append(h('h3', 'wr-h', t('wr.opts')));
    const grid = h('div', 'wr-opts');
    const row = (label, ctl) => { const r = h('div', 'wr-opt'); r.append(h('span', 'wr-ol', label), ctl); return r; };
    grid.append(
      row(t('wr.lang'), seg('lang', [['vi', 'Tiếng Việt'], ['en', 'English']], st.lang, (v) => { st.lang = v; }, t('wr.lang'))),
      row(t('wr.dur'), seg('dur', DURS.map((d) => [d, d + 's']), st.dur, (v) => { st.dur = v; }, t('wr.dur'))),
      row(t('wr.music'), seg('music', MUSIC.map((m) => [m, t('wr.m.' + m)]), st.music, (v) => { st.music = v; }, t('wr.music'))),
    );
    body.append(grid);
    // nút + trạng thái
    const foot = h('div', 'wr-foot');
    const shown = ITEMS.filter((k) => available(k) && !st.off.has(k));
    if (st.phase === 'pick' || st.phase === 'sending' || st.phase === 'error') {
      const go = h('button', 'btn pri wr-go', st.phase === 'sending' ? t('wr.going') : t('wr.go'), { type: 'button' });
      go.disabled = st.phase === 'sending' || !shown.length;
      go.addEventListener('click', make);
      foot.append(go);
      if (!shown.length) foot.append(h('p', 'wr-hint', t('wr.minOne')));
      if (st.phase === 'error') foot.append(h('p', 'pk-err', t('wr.fail', { e: st.err }), { role: 'alert' }));
    } else if (st.phase === 'building') {
      foot.append(h('div', 'pk-load', t('wr.building'), { role: 'status' }));
    } else if (st.phase === 'done' && st.job) {
      foot.append(h('p', 'pk-ok', t('wr.done'), { role: 'status' }));
      const v = h('video', 'wr-video', null, { controls: true, playsinline: true, preload: 'metadata', src: st.job.links.mp4 });
      const act = h('div', 'wr-act');
      const a = h('a', 'btn pri', t('wr.dl'), { href: st.job.links.mp4, download: `claude-code-wrapped-${YEAR}.mp4` });
      const again = h('button', 'btn', t('wr.again'), { type: 'button' });
      again.addEventListener('click', () => { st.phase = 'pick'; st.job = null; paint(); });
      act.append(a, again);
      foot.append(v, act);
    }
    if (s.scan) body.append(h('p', 'wr-scan', t('wr.scan', { f: fmt(s.scan.files), s: (s.scan.ms / 1000).toFixed(1) })));
    body.append(foot);
  }

  async function make() {
    st.phase = 'sending'; st.err = ''; paint();
    try {
      const hide = ITEMS.filter((k) => st.off.has(k) || !available(k));
      const r = await fetch('/api/wrapped', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: YEAR, lang: st.lang, hide, anonProjects: st.anon, durationS: st.dur, music: st.music }) });
      const j = await r.json();
      if (!r.ok) throw new Error(I.srv(j.error) || r.status);
      st.job = j; st.phase = 'building'; paint();
      window.dispatchEvent(new Event('lumreels:jobs-reload'));
      if (poll) clearInterval(poll);
      poll = setInterval(check, 3000);
    } catch (e) { st.phase = 'error'; st.err = e.message || String(e); paint(); }
  }
  async function check() {
    if (!st.job) return;
    try {
      const r = await fetch('/api/jobs/' + encodeURIComponent(st.job.id));
      const j = await r.json();
      if (!r.ok) return;
      st.job = j;
      if (j.status === 'done' || j.status === 'error') {
        clearInterval(poll); poll = null;
        st.phase = j.status === 'done' ? 'done' : 'error';
        if (j.status === 'error') st.err = I.srv(j.error) || 'error';
        window.dispatchEvent(new Event('lumreels:jobs-reload'));
        paint();
      }
    } catch { /* thử lại lượt sau */ }
  }

  window.addEventListener('lumreels:lang', () => { paintBtn(); paint(); });
  paintBtn();
  window.LumWrapped = { open };
})();
