// Tab "Video bán hàng" (generator/vn-seller.mjs): ảnh/clip sản phẩm thật → chọn mẫu → điền thông tin → soát trước khi xuất → dựng.
// Bộ soát chạy ngay khi gõ (POST /api/seller/check), chỉ CẢNH BÁO, không chặn nút Dựng. Chữ ghi "gợi ý tham khảo", không hứa hẹn pháp lý (chưa có luật sư duyệt).
// Mọi chữ từ người dùng/server đi vào textContent (L9). Chữ giao diện qua window.I18N (khoá vs.*).
// API: GET /api/seller/options · POST /api/seller/check · POST /api/seller/jobs (multipart) · GET /api/jobs/:id · GET /api/audio/options
(() => {
  const root = document.getElementById('sellerTab');
  if (!root) return;
  const t = (k, v) => window.I18N.t(k, v);
  const srv = (s) => window.I18N.srv(s);
  const L = () => (window.I18N.lang === 'en' ? 'en' : 'vi');

  /** h('div.cls', {attr}, ...con): chuỗi con → textNode. */
  function h(tag, attrs = {}, ...kids) {
    const [name, ...cls] = tag.split('.');
    const el = document.createElement(name);
    if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'html') el.innerHTML = v; // chỉ icon tĩnh trong file này
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }
  const IC = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    film: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4"/></svg>',
  };

  const S = {
    opts: null, audio: null, err: '', files: [], template: 'intro', check: null, checkErr: '', busy: false, job: null, timer: null, ctimer: null,
    f: { name: '', say: '', category: 'general', tagline: '', b0: '', b1: '', b2: '', price: '', oldPrice: '', promo: '', compareWith: '', r0: '', r1: '', r2: '', review: '', reviewer: '', reviewReal: false, cta: '', voice: '', music: 'upbeat', aiLabel: true, aiLabelTouched: false, aiLabelSpoken: false, aiImages: false, tiktok: true, shopee: true },
  };
  const TPL = ['intro', 'price', 'compare', 'review'];

  function spec() {
    const f = S.f;
    const rows = [f.r0, f.r1, f.r2].map((r) => r.trim()).filter((r) => r.split('|').filter((x) => x.trim()).length === 3);
    return {
      template: S.template, name: f.name, say: f.say, category: f.category, tagline: f.tagline,
      benefits: [f.b0, f.b1, f.b2].filter((x) => x.trim()), price: f.price, oldPrice: f.oldPrice, promo: f.promo,
      compareWith: f.compareWith, compareRows: rows, review: f.review, reviewer: f.reviewer, reviewReal: f.reviewReal, cta: f.cta,
      voice: f.voice || undefined, music: f.music, aiLabel: f.aiLabelTouched ? f.aiLabel : 'auto', aiLabelSpoken: f.aiLabelSpoken, aiImages: f.aiImages,
      platforms: [f.tiktok && 'tiktok', f.shopee && 'shopee'].filter(Boolean),
    };
  }
  const counts = () => ({ imageCount: S.files.filter((x) => x.kind === 'img').length, clipCount: S.files.filter((x) => x.kind === 'clip').length });

  // ---------- nạp ----------
  async function init() {
    if (S.opts) return;
    try {
      [S.opts, S.audio] = await Promise.all([fetch('/api/seller/options').then((r) => r.json()), fetch('/api/audio/options').then((r) => r.json()).catch(() => null)]);
    } catch { root.replaceChildren(h('p.vs-empty', {}, t('vs.noServer'))); return; }
    if (!S.f.voice) S.f.voice = (S.audio?.voices || []).find((v) => v.lang === 'vi' && !v.mine && v.id !== 'auto' && v.id !== 'none')?.id || 'Hải Đăng';
    render();
  }
  window.addEventListener('lumreels:tab', (e) => { if (e.detail?.tab === 'seller') init(); });
  window.addEventListener('lumreels:lang', () => { if (S.opts) render(); });
  if (!root.hidden) init();

  // ---------- soát (debounce) ----------
  function scheduleCheck() {
    clearTimeout(S.ctimer);
    S.ctimer = setTimeout(runCheck, 350);
  }
  async function runCheck() {
    if (!S.f.name.trim()) { S.check = null; S.checkErr = ''; renderSide(); return; }
    try {
      const r = await fetch('/api/seller/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spec: spec(), ...counts() }) });
      const j = await r.json();
      if (!r.ok) { S.check = null; S.checkErr = srv(j.error || ''); } else { S.check = j; S.checkErr = ''; }
    } catch { S.checkErr = t('vs.noServer'); }
    renderSide();
    syncAiBox();
  }

  // ---------- media ----------
  function addFiles(list) {
    const lim = S.opts.limits;
    for (const file of list) {
      if (S.files.length >= lim.maxFiles) { flash(t('vs.tooMany', { n: lim.maxFiles })); break; }
      const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
      const kind = lim.imageExt.includes(ext) ? 'img' : lim.clipExt.includes(ext) ? 'clip' : null;
      if (!kind) { flash(t('vs.badType', { ext: ext || '?' })); continue; }
      S.files.push({ file, kind, url: URL.createObjectURL(file) });
    }
    renderMedia(); scheduleCheck();
  }
  function flash(msg) { const m = root.querySelector('.vs-mmsg'); if (m) { m.textContent = msg; m.hidden = false; } }

  // ---------- dựng ----------
  async function submit() {
    if (S.busy) return;
    S.err = '';
    if (!S.files.length) { S.err = t('vs.needMedia'); renderGo(); return; }
    if (!S.f.name.trim()) { S.err = t('vs.needName'); renderGo(); root.querySelector('#vsName')?.focus(); return; }
    S.busy = true; renderGo();
    const fd = new FormData();
    fd.append('spec', JSON.stringify(spec())); // trước file: server kiểm sớm
    S.files.forEach((x, i) => fd.append('f' + i, x.file, x.file.name));
    try {
      const r = await fetch('/api/seller/jobs', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(srv(j.error || 'HTTP ' + r.status));
      S.job = j; poll();
    } catch (e) { S.err = e.message; S.busy = false; }
    renderGo(); renderResult();
  }
  function poll() {
    clearTimeout(S.timer);
    if (!S.job) return;
    S.timer = setTimeout(async () => {
      try { S.job = await fetch('/api/jobs/' + encodeURIComponent(S.job.id)).then((r) => r.json()); } catch { /* thử lại */ }
      if (['done', 'error'].includes(S.job.status)) { S.busy = false; renderGo(); }
      renderResult();
      if (!['done', 'error'].includes(S.job.status)) poll();
    }, 2000);
  }

  // ---------- vẽ ----------
  const field = (id, key, label, opts = {}) => {
    const input = h(opts.area ? 'textarea' : 'input', {
      id, class: 'vs-in', value: S.f[key], placeholder: opts.ph || '', maxlength: opts.max || 80, rows: opts.area ? 3 : undefined,
      inputmode: opts.inputmode, autocomplete: 'off',
      on: { input: (e) => { S.f[key] = e.target.value; scheduleCheck(); } },
    });
    if (opts.area) input.value = S.f[key];
    return h('div.vs-f', {}, h('label', { for: id }, label, opts.opt ? h('span.vs-opt', {}, ' ' + t('vs.optional')) : null), input, opts.hint ? h('p.vs-hint', {}, opts.hint) : null);
  };
  const check = (key, label, onChange) => h('label.vs-chk', {}, h('input', { type: 'checkbox', checked: !!S.f[key], on: { change: (e) => { S.f[key] = e.target.checked; if (onChange) onChange(); scheduleCheck(); } } }), h('span', {}, label));

  function render() {
    const form = h('div.vs-form');
    // 1. ảnh/clip
    const input = h('input', { type: 'file', multiple: true, accept: [...S.opts.limits.imageExt, ...S.opts.limits.clipExt].join(','), hidden: true, on: { change: (e) => { addFiles([...e.target.files]); e.target.value = ''; } } });
    const drop = h('div.vs-drop', { role: 'button', tabindex: '0', 'aria-label': t('vs.dropAria'),
      on: {
        click: () => input.click(), keydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
        dragover: (e) => { e.preventDefault(); drop.classList.add('on'); }, dragleave: () => drop.classList.remove('on'),
        drop: (e) => { e.preventDefault(); drop.classList.remove('on'); addFiles([...e.dataTransfer.files]); },
      } },
    h('span.vs-ic', { html: IC.up }), h('strong', {}, t('vs.dropT')), h('span', {}, t('vs.dropS', { n: S.opts.limits.maxFiles, s: S.opts.limits.clipSeconds })));
    form.append(h('section.vs-card', { 'aria-labelledby': 'vsH1' }, h('h3', { id: 'vsH1' }, h('span.vs-n', {}, '1'), t('vs.h1')), drop, input, h('p.vs-mmsg', { hidden: true, role: 'status' }), h('ul.vs-media', { 'aria-label': t('vs.mediaAria') })));

    // 2. mẫu
    const seg = h('div.vs-tpl', { role: 'radiogroup', 'aria-labelledby': 'vsH2' });
    for (const id of TPL) {
      seg.append(h('button.vs-tb', { type: 'button', role: 'radio', 'aria-checked': String(S.template === id), 'data-k': id,
        on: { click: () => { S.template = id; render(); scheduleCheck(); } } }, h('strong', {}, t('vs.tpl.' + id)), h('span', {}, t('vs.tplD.' + id))));
    }
    form.append(h('section.vs-card', {}, h('h3', { id: 'vsH2' }, h('span.vs-n', {}, '2'), t('vs.h2')), seg));

    // 3. sản phẩm
    const cats = h('select', { id: 'vsCat', class: 'vs-in', on: { change: (e) => { S.f.category = e.target.value; scheduleCheck(); } } },
      S.opts.categories.map((c) => h('option', { value: c.id, selected: S.f.category === c.id }, c[L()] || c.vi)));
    const sayRow = h('div.vs-say', {}, field('vsSay', 'say', t('vs.say'), { opt: true, ph: t('vs.sayPh'), hint: t('vs.sayHint') }),
      h('button.vs-ghost', { type: 'button', on: { click: listenName } }, h('span', { html: IC.play }), t('vs.listen')));
    const p = h('section.vs-card', {}, h('h3', {}, h('span.vs-n', {}, '3'), t('vs.h3')),
      field('vsName', 'name', t('vs.name'), { ph: t('vs.namePh'), max: 60 }), sayRow,
      h('div.vs-f', {}, h('label', { for: 'vsCat' }, t('vs.cat')), cats),
      field('vsTag', 'tagline', t('vs.tagline'), { opt: true, ph: t('vs.taglinePh') }));
    const nb = S.template === 'intro' ? 3 : S.template === 'compare' ? 0 : 1;
    if (nb) p.append(h('fieldset.vs-fs', {}, h('legend', {}, t(nb > 1 ? 'vs.benefits' : 'vs.benefit1')), ...[0, 1, 2].slice(0, nb).map((i) => field('vsB' + i, 'b' + i, t('vs.benefitN', { n: i + 1 }), { opt: S.template !== 'intro' || i > 0, ph: t('vs.benefitPh' + i), max: 70 }))));
    p.append(h('div.vs-row', {}, field('vsPrice', 'price', t('vs.price'), { opt: S.template !== 'price', ph: '199k', inputmode: 'decimal', max: 20, hint: t('vs.priceHint') }),
      field('vsOld', 'oldPrice', t('vs.oldPrice'), { opt: true, ph: '259k', inputmode: 'decimal', max: 20 })));
    if (S.template === 'price') p.append(field('vsPromo', 'promo', t('vs.promo'), { opt: true, ph: t('vs.promoPh'), max: 40 }));
    if (S.template === 'compare') {
      p.append(field('vsOther', 'compareWith', t('vs.other'), { ph: t('vs.otherPh'), max: 28 }),
        h('fieldset.vs-fs', {}, h('legend', {}, t('vs.rows')), h('p.vs-hint', {}, t('vs.rowsHint')), ...[0, 1, 2].map((i) => field('vsR' + i, 'r' + i, t('vs.rowN', { n: i + 1 }), { opt: i > 0, ph: t('vs.rowPh' + i), max: 90 }))));
    }
    if (S.template === 'review') {
      p.append(field('vsRev', 'review', t('vs.review'), { area: true, ph: t('vs.reviewPh'), max: 160 }), field('vsWho', 'reviewer', t('vs.reviewer'), { opt: true, ph: t('vs.reviewerPh'), max: 40 }),
        check('reviewReal', t('vs.reviewReal')));
    }
    p.append(field('vsCta', 'cta', t('vs.cta'), { opt: true, ph: t('vs.ctaPh'), max: 40 }));
    form.append(p);

    // 4. giọng, nhạc, nhãn AI
    const vs = (S.audio?.voices || []).filter((v) => v.lang === 'vi' || v.id === 'none');
    const voiceSel = h('select', { id: 'vsVoice', class: 'vs-in', on: { change: (e) => { S.f.voice = e.target.value; syncAiBox(); scheduleCheck(); } } },
      vs.filter((v) => v.id !== 'auto').map((v) => h('option', { value: v.id, selected: S.f.voice === v.id }, srv(v.name) + (v.region ? ` · ${srv(v.gender || '')} ${srv(v.region)}` : '') + (v.mine ? ` · ${t('vs.mine')}` : ''))));
    const musicSel = h('select', { id: 'vsMusic', class: 'vs-in', on: { change: (e) => { S.f.music = e.target.value; } } },
      (S.audio?.music || [{ id: 'upbeat', name: 'upbeat' }]).filter((m) => m.id !== 'auto').map((m) => h('option', { value: m.id, selected: S.f.music === m.id }, srv(m.name))));
    const ai = h('div.vs-ai', { id: 'vsAi' });
    form.append(h('section.vs-card', {}, h('h3', {}, h('span.vs-n', {}, '4'), t('vs.h4')),
      h('div.vs-row', {}, h('div.vs-f', {}, h('label', { for: 'vsVoice' }, t('vs.voice')), voiceSel), h('div.vs-f', {}, h('label', { for: 'vsMusic' }, t('vs.music')), musicSel)),
      ai,
      h('fieldset.vs-fs', {}, h('legend', {}, t('vs.platforms')), h('div.vs-chks', {}, check('tiktok', 'TikTok Shop'), check('shopee', 'Shopee Video')))));

    const side = h('aside.vs-side', { 'aria-labelledby': 'vsCk' });
    const go = h('div.vs-go');
    root.replaceChildren(
      h('header.vs-head', {}, h('h2', {}, t('vs.title')), h('p', {}, t('vs.sub'))),
      h('div.vs-grid', {}, form, h('div.vs-col', {}, side, go, h('div.vs-result', { 'aria-live': 'polite' }))),
    );
    renderMedia(); renderAi(); renderSide(); renderGo(); renderResult();
  }

  function renderMedia() {
    const ul = root.querySelector('.vs-media');
    if (!ul) return;
    ul.replaceChildren(...S.files.map((x, i) => h('li', {},
      x.kind === 'img' ? h('img', { src: x.url, alt: '' }) : h('video', { src: x.url, muted: true, playsinline: true, preload: 'metadata' }),
      h('span.vs-kind', {}, x.kind === 'img' ? t('vs.kImg') : t('vs.kClip', { s: S.opts.limits.clipSeconds })),
      h('button.vs-rm', { type: 'button', 'aria-label': t('vs.remove', { name: x.file.name }), html: IC.x, on: { click: () => { URL.revokeObjectURL(x.url); S.files.splice(i, 1); renderMedia(); scheduleCheck(); } } }))));
    const c = counts();
    const m = root.querySelector('.vs-mmsg');
    if (m && S.files.length && !c.clipCount) { m.textContent = t('vs.addClip'); m.hidden = false; } else if (m && c.clipCount) m.hidden = true;
  }

  function renderAi() {
    const box = root.querySelector('#vsAi');
    if (!box) return;
    box.replaceChildren(
      h('label.vs-chk.vs-chk-main', {}, h('input', { type: 'checkbox', id: 'vsAiOn', checked: !!S.f.aiLabel, on: { change: (e) => { S.f.aiLabel = e.target.checked; S.f.aiLabelTouched = true; scheduleCheck(); syncAiBox(); } } }),
        h('span', {}, h('strong', {}, t('vs.aiLabel')), h('small', { id: 'vsAiWhy' }, ''))),
      h('div.vs-ai-sub', {}, check('aiLabelSpoken', t('vs.aiSpoken')), check('aiImages', t('vs.aiImages'), syncAiBox)),
      h('p.vs-hint', {}, t('vs.aiHint')));
    syncAiBox();
  }
  /** Thành phần AI tính ngay trên máy khách (cùng luật aiParts của server), không chờ bộ soát: giọng đọc nào cũng là giọng AI. */
  function localAiParts() {
    const parts = [];
    if (S.f.voice && S.f.voice !== 'none') parts.push((S.audio?.voices || []).find((v) => v.id === S.f.voice)?.mine ? 'clone-voice' : 'tts-voice');
    if (S.f.aiImages) parts.push('ai-images');
    return parts;
  }
  function syncAiBox() {
    const parts = localAiParts();
    if (!S.f.aiLabelTouched) S.f.aiLabel = parts.length > 0;
    const on = root.querySelector('#vsAiOn'); if (on) on.checked = !!S.f.aiLabel;
    const why = root.querySelector('#vsAiWhy');
    if (!why) return;
    const list = parts.map((p) => t('vs.ai.' + p)).join(', ');
    // chữ luôn khớp trạng thái ô: bật + có AI · tắt + có AI (cảnh báo) · bật + không AI · tắt + không AI
    why.textContent = parts.length ? t(S.f.aiLabel ? 'vs.aiWhy' : 'vs.aiOffWarn', { parts: list }) : t(S.f.aiLabel ? 'vs.aiOnExtra' : 'vs.aiNone');
    why.classList.toggle('warn', parts.length > 0 && !S.f.aiLabel);
  }

  function renderSide() {
    const side = root.querySelector('.vs-side');
    if (!side) return;
    const c = S.check;
    const head = h('div.vs-sh', {}, h('h3', { id: 'vsCk' }, t('vs.checkH')), c ? h('span.vs-cnt', {}, t('vs.counts', { w: c.check.counts.warn, i: c.check.counts.info })) : null);
    const kids = [head, h('p.vs-disc', {}, S.opts.disclaimer[L()] || S.opts.disclaimer.vi)];
    if (S.checkErr) kids.push(h('p.vs-err', { role: 'alert' }, S.checkErr));
    else if (!c) kids.push(h('p.vs-empty', {}, t('vs.checkEmpty')));
    else {
      const items = [...c.check.items].sort((a, b) => ['warn', 'info', 'ok'].indexOf(a.level) - ['warn', 'info', 'ok'].indexOf(b.level));
      if (!c.check.counts.warn) kids.push(h('p.vs-clean', {}, h('span', { html: IC.ok }), t('vs.clean')));
      kids.push(h('ul.vs-items', {}, items.map((it) => h('li.vs-it.' + it.level, {},
        h('span.vs-ii', { html: IC[it.level] || IC.info, 'aria-hidden': 'true' }),
        h('div', {},
          h('span.vs-lv', {}, t('vs.lv.' + it.level)),
          it.match ? h('mark.vs-m', {}, `"${it.match}"`) : null,
          it.where ? h('span.vs-where', {}, t('vs.where.' + it.where)) : null,
          h('p', {}, it[L()] || it.vi),
          (L() === 'en' ? it.suggestEn : it.suggestVi) ? h('p.vs-sug', {}, (L() === 'en' ? it.suggestEn : it.suggestVi)) : null,
          it.sources?.length ? h('details.vs-src', {}, h('summary', {}, t('vs.sources', { n: it.sources.length })),
            h('ul', {}, it.sources.map((s) => h('li', {}, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : s.title)))) : null)))));
      kids.push(h('details.vs-script', {}, h('summary', {}, t('vs.scriptH', { s: c.script.duration })),
        h('ol', {}, c.script.lines.map((l) => h('li', {}, h('span.vs-t', {}, `${l.t.toFixed(1)}s`), h('span', {}, l.text), l.say ? h('small', {}, t('vs.said', { say: l.say })) : null)))));
    }
    side.replaceChildren(...kids);
    renderGo();
  }

  function renderGo() {
    const go = root.querySelector('.vs-go');
    if (!go) return;
    const w = S.check?.check.counts.warn || 0;
    go.replaceChildren(
      h('button.vs-pri', { type: 'button', disabled: S.busy, on: { click: submit } }, h('span', { html: IC.film }), S.busy ? t('vs.making') : w ? t('vs.goWarn', { n: w }) : t('vs.go')),
      h('p.vs-err', { role: 'alert' }, S.err || ''),
      h('p.vs-hint', {}, t('vs.goHint')));
  }

  function renderResult() {
    const box = root.querySelector('.vs-result');
    if (!box) return;
    const j = S.job;
    if (!j) { box.replaceChildren(); return; }
    const st = j.status;
    const kids = [h('h3', {}, t('vs.resH')), h('p.vs-st.' + st, {}, t('vs.st.' + st) !== 'vs.st.' + st ? t('vs.st.' + st) : st)];
    if (st === 'error' && j.error) kids.push(h('p.vs-err', {}, srv(j.error)));
    if (st === 'done' && j.links?.mp4) {
      kids.push(h('video.vs-vid', { src: j.links.mp4, controls: true, playsinline: true, preload: 'metadata' }),
        h('a.vs-pri.vs-dl', { href: j.links.mp4, download: `${j.id}.mp4` }, t('vs.download')));
      if (j.seller?.aiLabel) kids.push(h('p.vs-hint', {}, t('vs.postHint')));
    }
    box.replaceChildren(...kids);
  }

  function listenName() {
    const txt = (S.f.say || S.f.name).trim();
    if (!txt || !S.f.voice || S.f.voice === 'none') return;
    const a = new Audio(`/api/audio/preview?voice=${encodeURIComponent(S.f.voice)}&text=${encodeURIComponent(txt)}`);
    a.play().catch(() => {});
  }
})();
