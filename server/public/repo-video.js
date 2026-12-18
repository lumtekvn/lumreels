// "Làm video từ link repo / trang web / README" (generator/repo-video.mjs qua POST /api/source/brief).
// Lấy dữ liệu → điền brief vào ô #content. app.js đọc window.LumSource khi tạo job để gửi kèm origin (đề bọc nội dung như DỮ LIỆU,
// job chạy khoá) và mã ảnh README. Dữ liệu lấy về chỉ đi vào textContent, không bao giờ innerHTML.
(() => {
  const $ = (s) => document.querySelector(s);
  const I = window.I18N;
  const t = (k, v) => I.t(k, v);
  const box = $('#srcBox');
  if (!box) return;
  const out = $('#srcOut');
  const urlIn = $('#srcUrl');
  const goBtn = $('#srcGo');
  const fileIn = $('#srcFile');
  let kind = 'launch';
  let busy = false;
  let state = null; // { origin, assetsToken, content, facts, suggest, engine, usage, assets, prev }
  let view = null;  // hàm vẽ lại khung kết quả (đổi ngôn ngữ thì gọi lại)

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function show(fn) { view = fn; out.replaceChildren(); out.className = 'rw rv-out'; if (!fn) { out.hidden = true; return; } fn(); out.hidden = false; }

  function setKind(k) {
    kind = k;
    box.querySelectorAll('[data-rvkind]').forEach((b) => { const on = b.dataset.rvkind === k; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    $('#srcTagRow').hidden = k !== 'release';
  }
  box.querySelectorAll('[data-rvkind]').forEach((b) => b.addEventListener('click', () => setKind(b.dataset.rvkind)));
  box.querySelector('.rv-kinds').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next = kind === 'launch' ? 'release' : 'launch';
    setKind(next);
    box.querySelector(`[data-rvkind="${next}"]`).focus();
  });

  function setBusy(on) {
    busy = on;
    goBtn.disabled = on; goBtn.classList.toggle('busy', on);
    goBtn.querySelector('span').textContent = t(on ? 'rv.goBusy' : 'rv.go');
    $('#srcFileBtn').disabled = on;
    box.setAttribute('aria-busy', String(on));
  }

  function errText(j, status) {
    if (status === 0) return t('rv.err.net');
    const k = j?.code ? 'rv.err.' + j.code : '';
    const local = k && t(k) !== k ? t(k) : null;
    return local || I.srv(j?.error) || t('err.status', { s: status });
  }

  function fillContent(text) {
    const c = $('#content');
    const prev = c.value;
    c.value = String(text).slice(0, 4000);
    c.dispatchEvent(new Event('input', { bubbles: true })); // app.js: đếm ký tự, bật nút Dựng
    return prev;
  }

  function renderResult() {
    const s = state; const f = s.facts;
    const head = el('div', 'rw-h');
    const title = el('span', 'rv-name', f.name || f.fullName || f.source);
    head.append(title);
    const meta = [f.starsLabel ? '★ ' + f.starsLabel : '', f.language || '', f.release?.tag || ''].filter(Boolean).join(' · ');
    const eng = el('span', 'eng', `${s.engine === 'ai' ? t('rv.engine.ai') : t('rv.engine.plain')}${s.usage?.costUSD ? ` · ≈ $${Number(s.usage.costUSD).toFixed(3)}` : ''}`);
    head.append(eng);
    const parts = [head];
    if (meta) parts.push(el('div', 'rv-meta', meta));
    if (f.description) parts.push(el('p', 'rv-desc', f.description));
    const facts = [];
    if (f.release?.items?.length) facts.push(t('rv.changes', { n: f.release.items.length }));
    if (s.assets?.length) facts.push(t('rv.imgs', { n: s.assets.length }));
    if (facts.length) parts.push(el('div', 'rv-meta', facts.join(' · ')));
    parts.push(el('div', 'rw-n', t('rv.filled')));
    if (s.warning) parts.push(el('div', 'rw-n', I.srv(s.warning)));
    parts.push(el('div', 'rw-n rv-safe', t('rv.safe')));
    const sug = s.suggest;
    const act = el('div', 'rw-a');
    if (sug?.templateId) {
      parts.push(el('div', 'rv-sug', t('rv.suggest', { id: sug.templateId, d: sug.durationS })));
      if (s.applied) parts.push(el('div', 'rw-n', t('rv.applied', { id: sug.templateId, d: sug.durationS })));
      else {
        const use = el('button', 'use', t('rv.useSuggest')); use.type = 'button'; use.dataset.rv = 'suggest';
        act.append(use);
      }
    }
    // hộp nằm trên lưới mẫu, ô Nội dung ở cột bên (màn hẹp: tận dưới lưới) → nút nhảy tới ô đó
    const toText = el('button', '', t('rv.viewContent')); toText.type = 'button'; toText.dataset.rv = 'view';
    const undo = el('button', '', t('rv.undo')); undo.type = 'button'; undo.dataset.rv = 'undo';
    act.append(toText, undo);
    parts.push(act);
    out.append(...parts);
  }

  async function run(payload, label) {
    if (busy) return;
    setBusy(true);
    show(() => { out.classList.add('load'); out.append(el('span', '', t('rv.loading', { src: label }))); });
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 90_000);
    let status = 0; let j = null;
    try {
      const r = await fetch('/api/source/brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ ...payload, kind, tag: kind === 'release' ? $('#srcTag').value.trim() || undefined : undefined }) });
      status = r.status;
      j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('x');
      const prev = fillContent(j.content);
      state = { origin: j.origin, assetsToken: j.assetsToken || null, content: j.content, facts: j.facts, suggest: j.suggest, engine: j.engine, usage: j.usage, warning: j.warning, assets: j.assets || [], prev };
      show(renderResult);
    } catch (e) {
      // câu lỗi tính lại mỗi lần vẽ → đổi VI/EN thì câu lỗi đổi theo
      const aborted = e.name === 'AbortError';
      show(() => { out.classList.add('err-box'); out.append(el('span', '', aborted ? t('rv.err.timeout') : errText(j, status))); });
    } finally { clearTimeout(timer); setBusy(false); }
  }

  goBtn.addEventListener('click', () => {
    const v = urlIn.value.trim();
    if (!v) { urlIn.focus(); show(() => { out.classList.add('err-box'); out.append(el('span', '', t('rv.err.bad_source'))); }); return; }
    run({ source: v }, v);
  });
  urlIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goBtn.click(); } });
  $('#srcFileBtn').addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (!f) return;
    if (f.size > 512 * 1024) { show(() => { out.classList.add('err-box'); out.append(el('span', '', t('rv.err.too_big'))); }); return; }
    run({ text: await f.text(), name: f.name }, f.name);
  });

  out.addEventListener('click', (e) => {
    const a = e.target.closest('[data-rv]')?.dataset.rv;
    if (!a || !state) return;
    if (a === 'view') {
      const c = $('#content');
      c.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      c.focus({ preventScroll: true });
    } else if (a === 'undo') {
      fillContent(state.prev || '');
      state = null;
      show(() => out.append(el('span', '', t('rv.undone'))));
    } else if (a === 'suggest') {
      window.dispatchEvent(new CustomEvent('lumreels:source', { detail: { templateId: state.suggest.templateId, durationS: state.suggest.durationS, ratio: '16:9' } }));
      state.applied = true; // báo ngay tại chỗ, không kéo trang xuống lưới mẫu
      show(renderResult);
    }
  });
  // người dùng xoá trắng ô nội dung → không còn là nội dung lấy từ link
  $('#content').addEventListener('input', () => { if (state && !$('#content').value.trim()) { state = null; show(null); } });
  window.addEventListener('lumreels:lang', () => { if (view) show(view); goBtn.querySelector('span').textContent = t(busy ? 'rv.goBusy' : 'rv.go'); });

  /** app.js gọi khi tạo job: mã brief nếu ô nội dung đang là brief lấy từ link (server giữ origin + ảnh theo mã này). */
  window.LumSource = {
    jobExtras() {
      if (!state || !state.assetsToken || !$('#content').value.trim()) return {};
      return { assetsToken: state.assetsToken };
    },
  };
  setKind('launch');
})();
