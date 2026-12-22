// Vòng lan truyền: nút "Remix video này" + "Mã style" trên thẻ video, hộp "Dán mã style", hộp "Style Hub".
// API: packs/viral-http.mjs. Cài gói Hub đi qua hộp xem trước của packs-panel.js (LumPacks.openView) → người bấm Cài.
// L9: mọi chữ từ Hub/gói (tên, tác giả, id) chỉ vào textContent; không href/src lấy từ dữ liệu Hub.
// Link cài một lần: <app>/#hub=<id gói> (mở xem trước gói), <app>/#style=<mã> (mở hộp mã đã điền). Hash không gửi lên server.
(() => {
  const I = window.I18N;
  const t = (k, v) => I.t(k, v);
  const $ = (s, r = document) => r.querySelector(s);
  const CONTRIB_URL = 'https://github.com/lumtekvn/lumreels/blob/main/CONTRIBUTING.md#submit-a-style-pack-to-the-style-hub';
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    if (props.class) el.className = props.class;
    if (props.text != null) el.textContent = props.text;
    for (const [k, v] of Object.entries(props.attrs || {})) if (v != null && v !== false) el.setAttribute(k, v === true ? '' : String(v));
    for (const [k, v] of Object.entries(props.on || {})) el.addEventListener(k, v);
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }
  // mã style và dấu ~ hiện bằng font mono: font giao diện (Be Vietnam Pro) vẽ ~ gần như gạch ngang, dễ đọc nhầm LR1-045-30
  const withMono = (text) => String(text).split(/(LR1~[A-Za-z0-9.:/_~-]+|~)/).map((p, i) => (i % 2 ? h('code', { class: 'vr-mono', text: p }) : p)).filter((p) => p !== '');
  const btn = (cls, text, on, attrs = {}) => h('button', { class: cls, text, on: { click: on }, attrs: { type: 'button', ...attrs } });
  async function api(url, opts = {}) {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || t('err.status', { s: r.status })), { code: j.code, status: r.status });
    return j;
  }
  const postJson = (url, body) => api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  /** Chép chữ; nút đổi chữ "Đã chép" 1,5 giây. Không chép được thì chọn sẵn ô chữ để người dùng Ctrl+C. */
  async function copy(text, b, sel) {
    try { await navigator.clipboard.writeText(text); const old = b.textContent; b.textContent = t('vr.copied'); setTimeout(() => { b.textContent = old; }, 1500); return true; }
    catch { if (sel) { sel.focus(); sel.select?.(); } b.textContent = t('vr.copyFail'); return false; }
  }

  /** Hộp thoại dùng chung (cùng khung với hộp Nhập gói). */
  function dialog(id, titleKey) {
    let d = document.getElementById(id);
    if (d) return d;
    const title = h('h2', { class: 'pk-h', text: t(titleKey), attrs: { id: id + 'T', 'data-i18n': titleKey } });
    d = h('dialog', { class: 'pk-dlg vr-dlg', attrs: { id, 'aria-labelledby': id + 'T' } },
      h('div', { class: 'pk-head' }, title, btn('x', '×', () => d.close(), { 'aria-label': t('pk.close'), 'data-i18n-aria': 'pk.close' })),
      h('div', { class: 'pk-body' }));
    document.body.append(d);
    return d;
  }
  const bodyOf = (d) => $('.pk-body', d);

  // ================================================================================================================
  // Mã style + chú thích (từ thẻ video)
  // ================================================================================================================
  let shareJob = null;
  async function openShare(jobId) {
    const d = dialog('vrShare', 'vr.shareH');
    bodyOf(d).replaceChildren(h('div', { class: 'pk-load', text: t('vr.checking'), attrs: { role: 'status' } }));
    if (!d.open) d.showModal();
    try { shareJob = await api('/api/jobs/' + encodeURIComponent(jobId)); renderShare(); }
    catch (e) { bodyOf(d).replaceChildren(h('div', { class: 'pk-err', text: e.message, attrs: { role: 'alert' } })); }
  }
  function renderShare() {
    const d = document.getElementById('vrShare');
    if (!d || !shareJob) return;
    const sh = shareJob.share || {};
    const kids = [];
    if (sh.code) {
      const out = h('input', { class: 'vr-code', attrs: { type: 'text', readonly: true, value: sh.code, id: 'vrCodeOut', 'aria-describedby': 'vrCodeWhy', spellcheck: 'false' } });
      const cb = btn('pk-go', t('vr.copy'), () => copy(sh.code, cb, out));
      kids.push(h('label', { class: 'vr-l', text: t('vr.codeL'), attrs: { for: 'vrCodeOut' } }), h('div', { class: 'vr-row' }, out, cb),
        h('p', { class: 'pk-note', text: t('vr.codeWhy'), attrs: { id: 'vrCodeWhy' } }));
    } else {
      const why = sh.codeReason === 'starter' || shareJob.starter ? 'vr.codeStarter' : sh.codeReason === 'template' ? 'vr.codeNone' : 'vr.codeLocal';
      kids.push(h('div', { class: 'pk-warn', text: t(why), attrs: { role: 'status' } }));
    }
    // cài đặt: dòng "Made with LumReels" (mặc định tắt)
    const sw = h('input', { attrs: { type: 'checkbox', role: 'switch', id: 'vrMadeWith', 'aria-describedby': 'vrMadeWithHint' } });
    sw.checked = !!sh.madeWith;
    const err = h('p', { class: 'err', attrs: { role: 'alert' } });
    sw.addEventListener('change', async () => {
      sw.disabled = true; err.textContent = '';
      try {
        await postJson('/api/viral/settings', { madeWith: sw.checked });
        shareJob = await api('/api/jobs/' + encodeURIComponent(shareJob.id));
        window.dispatchEvent(new Event('lumreels:jobs-reload'));
        renderShare();
        $('#vrMadeWith')?.focus();
      } catch (e) { sw.checked = !sw.checked; sw.disabled = false; err.textContent = t('vr.saveErr', { e: e.message }); }
    });
    kids.push(h('div', { class: 'vr-set' },
      h('label', { class: 'pk-check', attrs: { for: 'vrMadeWith' } }, sw, ' ', t('vr.madeWithL')),
      h('p', { class: 'pk-note', text: t('vr.madeWithHint'), attrs: { id: 'vrMadeWithHint' } }), err));
    if (sh.caption) {
      const ta = h('textarea', { class: 'vr-cap', attrs: { readonly: true, rows: 3, id: 'vrCap', spellcheck: 'false' } });
      ta.value = sh.caption;
      const cb = btn('pk-btn', t('vr.copy'), () => copy(sh.caption, cb, ta));
      kids.push(h('label', { class: 'vr-l', text: t('vr.captionL'), attrs: { for: 'vrCap' } }), ta, h('div', { class: 'pk-actions' }, cb));
    } else {
      kids.push(h('p', { class: 'pk-note', text: t('vr.captionOff') }));
    }
    bodyOf(d).replaceChildren(...kids);
  }

  // ================================================================================================================
  // Remix: mở đúng cấu hình của video vào form dựng (không cần mã, cả mẫu tự tạo cũng được)
  // ================================================================================================================
  async function remix(jobId, b) {
    try {
      const j = await api('/api/jobs/' + encodeURIComponent(jobId));
      applyConfig({ templateId: j.templateId, durationS: j.durationS, aspect: j.aspect, audio: j.audio, guidanceLang: j.guidanceLang });
      flash(t('vr.remixDone'));
    } catch (e) { if (b) b.title = e.message; }
  }
  function applyConfig(c) {
    document.querySelector('.tab[data-tab="tpl"]')?.click();
    window.dispatchEvent(new CustomEvent('lumreels:prefill', { detail: { templateId: c.templateId, durationS: c.durationS, ratio: c.aspect, audio: c.audio, glang: c.guidanceLang } }));
  }
  function flash(msg) {
    const el = $('#pickNote');
    if (!el) return;
    el.textContent = msg;
    setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 6000);
  }

  // ================================================================================================================
  // Hộp "Dán mã style"
  // ================================================================================================================
  function openCode(prefill = '') {
    const d = dialog('vrCode', 'vr.pasteH');
    const input = h('input', { class: 'vr-code', attrs: { type: 'text', id: 'vrCodeIn', autocomplete: 'off', spellcheck: 'false', placeholder: 'LR1~045~30', 'aria-describedby': 'vrCodeHint', maxlength: 2000 } });
    input.value = prefill;
    const res = h('div', { class: 'vr-res', attrs: { 'aria-live': 'polite' } });
    const go = btn('pk-go', t('vr.pasteGo'), () => decode(input.value, res, go));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    bodyOf(d).replaceChildren(
      h('label', { class: 'vr-l', text: t('vr.pasteL'), attrs: { for: 'vrCodeIn' } }),
      h('div', { class: 'vr-row' }, input, go),
      h('p', { class: 'pk-note', attrs: { id: 'vrCodeHint' } }, withMono(t('vr.pasteHint'))), res);
    if (!d.open) d.showModal();
    input.focus();
    if (prefill) go.click();
  }
  async function decode(code, res, go) {
    if (!code.trim()) { input0(res); return; }
    go.disabled = true;
    res.replaceChildren(h('div', { class: 'pk-load', text: t('vr.checking'), attrs: { role: 'status' } }));
    try {
      const r = await api('/api/viral/decode?code=' + encodeURIComponent(code.trim()));
      res.replaceChildren(decodedView(r, code));
    } catch (e) {
      res.replaceChildren(h('div', { class: 'pk-err', attrs: { role: 'alert' } }, withMono(t('vr.badCode', { e: e.message }))));
    } finally { go.disabled = false; }
  }
  function input0(res) { res.replaceChildren(h('div', { class: 'pk-err', attrs: { role: 'alert' } }, withMono(t('vr.badCode', { e: 'LR1~045~30' })))); }
  function decodedView(r, code) {
    const c = r.config;
    const dflt = t('vr.default');
    const row = (k, v) => h('div', { class: 'pk-meta-row' }, h('dt', { text: t(k) }), h('dd', { text: v }));
    const sum = h('dl', { class: 'pk-meta' },
      row('vr.sumTpl', r.template.name ? `${c.templateId} · ${r.template.name}` : c.templateId),
      row('vr.sumDur', c.durationS ? `${c.durationS}s` : dflt),
      row('vr.sumRatio', c.aspect || '9:16'),
      row('vr.sumMusic', c.audio.music === 'auto' ? dflt : c.audio.music),
      row('vr.sumVoice', c.audio.voice === 'auto' ? dflt : c.audio.voice));
    const kids = [sum];
    if (r.template.installed) {
      kids.push(h('div', { class: 'pk-actions' }, btn('pk-go', t('vr.pasteGo'), () => { document.getElementById('vrCode')?.close(); applyConfig(c); flash(t('vr.remixDone')); })));
    } else if (r.template.packId) {
      const id = r.template.packId;
      if (r.hub?.id) {
        kids.push(h('div', { class: 'pk-warn', text: t('vr.needHub', { id }), attrs: { role: 'status' } }),
          h('p', { class: 'pk-note', text: t('vr.afterInstall') }),
          h('div', { class: 'pk-actions' }, btn('pk-go', t('vr.hubInstall'), () => { document.getElementById('vrCode')?.close(); hubPreview(id, () => openCode(code)); })));
      } else {
        kids.push(h('div', { class: 'pk-err', text: t(r.hub?.error ? 'vr.hubErr' : 'vr.hubMissing', { id }), attrs: { role: 'alert' } }));
      }
    } else {
      kids.push(h('div', { class: 'pk-err', text: t('vr.missing', { tpl: c.templateId }), attrs: { role: 'alert' } }));
    }
    return h('div', {}, kids);
  }

  // ================================================================================================================
  // Hộp "Style Hub"
  // ================================================================================================================
  let hubData = null; let hubErr = null; let hubMsg = null;
  async function openHub(refresh = false) {
    const d = dialog('vrHub', 'hub.h');
    if (!d.open) d.showModal();
    if (!hubData || refresh) {
      hubErr = null; hubMsg = null;
      bodyOf(d).replaceChildren(h('div', { class: 'pk-load', text: t('hub.loading'), attrs: { role: 'status' } }));
      try { hubData = await api('/api/hub' + (refresh ? '?refresh=1' : '')); } catch (e) {
        // 404 = Hub chưa mở / chưa có gói: không phải lỗi mạng → hiện như Hub trống
        if (e.code === 'hub-empty') { hubData = { packs: [], notOpen: true }; hubErr = null; } else { hubErr = e; hubData = null; }
      }
    }
    renderHub();
  }
  function renderHub() {
    const d = document.getElementById('vrHub');
    if (!d) return;
    const kids = [h('p', { class: 'pk-note lock', text: t('hub.note') })];
    if (hubMsg) kids.push(h('div', { class: 'pk-ok', text: hubMsg, attrs: { role: 'status' } }));
    if (hubErr) {
      kids.push(h('div', { class: 'pk-err', text: t('hub.err'), attrs: { role: 'alert' } }), h('div', { class: 'pk-actions' }, btn('pk-go', t('hub.retry'), () => openHub(true))));
      return bodyOf(d).replaceChildren(...kids);
    }
    const packs = hubData?.packs || [];
    const links = h('div', { class: 'vr-links' },
      h('a', { text: t('hub.contrib'), attrs: { href: CONTRIB_URL, target: '_blank', rel: 'noopener noreferrer' } }),
      hubData?.hubWeb && /^https:\/\/github\.com\//.test(hubData.hubWeb) ? h('a', { text: t('hub.src'), attrs: { href: hubData.hubWeb, target: '_blank', rel: 'noopener noreferrer' } }) : null,
      h('span', { class: 'vr-count', text: t('hub.count', { n: packs.length }) }));
    kids.push(links);
    if (!packs.length) {
      kids.push(h('div', { class: 'vr-empty' }, h('p', { text: t(hubData?.notOpen ? 'hub.notOpen' : 'hub.empty') }),
        h('a', { class: 'pk-go vr-a', text: t('hub.contrib'), attrs: { href: CONTRIB_URL, target: '_blank', rel: 'noopener noreferrer' } })));
      return bodyOf(d).replaceChildren(...kids);
    }
    kids.push(h('ul', { class: 'vr-hub', attrs: { 'aria-label': t('hub.h') } }, packs.map(hubCard)));
    bodyOf(d).replaceChildren(...kids);
  }
  function hubCard(p) {
    const name = (I.lang === 'en' && p.nameEn) || p.name;
    const tier = 'community'; // nhãn "Đã duyệt" đã bỏ (QA N4)
    const st = p.state === 'installed' ? h('span', { class: 'src src-ok', text: t('hub.installed') }) : p.state === 'upgrade' ? h('span', { class: 'src src-pack', text: t('hub.upgrade') }) : null;
    const view = btn('pk-go', t('hub.view'), () => hubPreview(p.id), p.state === 'installed' ? { disabled: true } : {});
    const link = btn('pk-btn', t('hub.link'), async () => {
      const ok = await copy(`${location.origin}/#hub=${encodeURIComponent(p.id)}`, link);
      if (ok) { hubMsg = t('hub.linkDone'); renderHub(); }
    });
    return h('li', { class: 'vr-card' },
      h('div', { class: 'pk-item-h' }, h('span', { class: 'src src-pack', text: t('hub.tier.' + tier) }), h('span', { class: 't', text: name }), h('span', { class: 'v', text: 'v' + p.version }), st),
      h('div', { class: 'vr-meta', text: [t('hub.by', { a: p.author }), p.license, t('hub.items', { n: p.items })].join(' · ') }),
      h('div', { class: 'pk-item-ref', text: p.id }),
      h('div', { class: 'pk-actions' }, link, view));
  }
  /** Tải + kiểm gói trên server rồi mở hộp xem trước của packs-panel. after: gọi lại khi đã cài xong (vd. mở lại mã). */
  let afterInstall = null;
  async function hubPreview(id, after = null) {
    const d = dialog('vrHub', 'hub.h');
    if (!d.open) d.showModal();
    bodyOf(d).replaceChildren(h('div', { class: 'pk-load', text: t('hub.fetching'), attrs: { role: 'status' } }));
    try {
      const view = await postJson('/api/hub/inspect', { id });
      d.close();
      afterInstall = after;
      window.LumPacks?.openView(view);
      // đóng hộp xem trước mà không cài → bỏ việc "mở lại mã" đang chờ
      document.getElementById('packDlg')?.addEventListener('close', () => { setTimeout(() => { afterInstall = null; }, 700); }, { once: true });
    } catch (e) {
      hubErr = null;
      renderHub();
      bodyOf(d).prepend(h('div', { class: 'pk-err', text: e.code === 'net' ? t('hub.err') : e.code === 'hub-empty' ? t('hub.notOpen') : e.message, attrs: { role: 'alert' } }));
    }
  }
  window.addEventListener('lumreels:packs', () => {
    hubData = null; // trạng thái cài đổi → tải lại danh sách lần mở sau
    if (afterInstall) { const f = afterInstall; afterInstall = null; setTimeout(() => { document.getElementById('packDlg')?.close(); f(); }, 600); }
  });

  // ---- nút + link cài một lần ----
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('[data-remix],[data-share],[data-hub-open],[data-code-open]');
    if (!el) return;
    if (el.dataset.remix) { e.preventDefault(); remix(el.dataset.remix, el); }
    else if (el.dataset.share) { e.preventDefault(); openShare(el.dataset.share); }
    else if (el.matches('[data-hub-open]')) { e.preventDefault(); openHub(); }
    else if (el.matches('[data-code-open]')) { e.preventDefault(); openCode(); }
  });
  function fromHash() {
    const m = /^#(hub|style)=(.{1,300})$/.exec(location.hash);
    if (!m) return;
    let v = '';
    try { v = decodeURIComponent(m[2]); } catch { return; }
    history.replaceState(null, '', location.pathname + location.search);
    if (m[1] === 'hub' && /^[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)) hubPreview(v);
    else if (m[1] === 'style') openCode(v);
  }
  window.addEventListener('hashchange', fromHash);
  fromHash();
  window.addEventListener('lumreels:lang', () => {
    for (const id of ['vrShare', 'vrCode', 'vrHub']) { const d = document.getElementById(id); if (d) I.apply(d); }
    if (document.getElementById('vrShare')?.open) renderShare();
    if (document.getElementById('vrHub')?.open && (hubData || hubErr)) renderHub();
  });
  window.LumViral = { openHub, openCode, openShare, remix };
})();
