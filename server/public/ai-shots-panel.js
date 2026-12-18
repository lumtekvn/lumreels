// Khối "Cú AI" trong mỗi video đã dựng: dán khoá OpenRouter (của người dùng) → chọn clip/ảnh AI, model, số cú → Báo giá
// → bấm Xác nhận đúng số tiền → chạy nền → xem/tải ai.mp4 (bản gốc giữ nguyên). API: server/ai-shots-http.mjs.
// Tự chứa: tự nạp CSS, tự thêm chữ VI/EN qua I18N.extend, tự gắn vào các thẻ article.job có video trong #jobs.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = window.I18N;
  I.extend({
    'ais.summary': 'Cú AI (khoá OpenRouter của bạn)',
    'ais.loading': 'Đang tải…',
    'ais.intro': 'Chèn 1–3 cú AI vào video này. Khung đầu của mỗi cú lấy từ đúng cảnh đang có nên màu và bố cục ăn khớp. Tiền trừ vào tài khoản OpenRouter của bạn, LumReels không thu gì.',
    'ais.keyLabel': 'Khoá OpenRouter',
    'ais.keyPh': 'sk-or-…',
    'ais.keySave': 'Lưu khoá',
    'ais.keyGet': 'Lấy khoá ở openrouter.ai/keys',
    'ais.keyNote': 'Khoá lưu trên máy này (file chỉ tài khoản của bạn đọc được) và chỉ gửi tới openrouter.ai.',
    'ais.keySaved': (v) => `Khoá ${v.hint}${v.source === 'llm' ? ' (dùng chung khoá AI dựng cảnh)' : ''}`,
    'ais.keyDel': 'Xoá khoá',
    'ais.kind': 'Loại cú AI',
    'ais.kVideo': 'Clip AI',
    'ais.kImage': 'Ảnh AI',
    'ais.model': 'Model',
    'ais.noPrice': 'chưa quy ra giá',
    'ais.perSec': (v) => `$${v.p}/giây`,
    'ais.count': 'Số cú',
    'ais.dur': 'Mỗi cú dài',
    'ais.sec': (v) => `${v.n} giây`,
    'ais.res': 'Độ phân giải',
    'ais.prompt': 'Mô tả chuyển động (không bắt buộc)',
    'ais.promptPh': 'Ví dụ: máy quay đẩy chậm vào giữa, ánh sáng nhấp nháy nhẹ',
    'ais.cap': 'Trần chi mỗi video ($)',
    'ais.capSaved': 'Đã lưu trần chi.',
    'ais.quote': 'Báo giá',
    'ais.quoting': 'Đang lấy giá…',
    'ais.total': 'Tổng dự kiến',
    'ais.spent': (v) => `Đã chi cho video này: $${v.s} · Trần: $${v.c}`,
    'ais.at': (v) => `Chèn tại: ${v.list}`,
    'ais.terms': 'Giá lấy từ OpenRouter lúc này, có hạn 15 phút. Lỗi giữa chừng thì dừng, không tự thử lại.',
    'ais.overCap': 'Vượt trần chi của video này. Giảm số cú, chọn model rẻ hơn hoặc nâng trần.',
    'ais.confirm': (v) => `Xác nhận, chạy $${v.t}`,
    'ais.running': 'Đang tạo cú AI…',
    'ais.st.waiting': 'chờ', 'ais.st.frame': 'chụp khung', 'ais.st.submitting': 'đang gửi', 'ais.st.pending': 'chờ OpenRouter', 'ais.st.in_progress': 'đang tạo', 'ais.st.completed': 'đang tải về', 'ais.st.done': 'xong',
    'ais.shot': (v) => `Cú ${v.n}`,
    'ais.done': (v) => `Đã chèn ${v.n} cú AI${v.c != null ? ` · OpenRouter tính $${v.c}` : ''}.`,
    'ais.partial': 'Chỉ chèn được một phần.',
    'ais.err': 'Lỗi: ',
    'ais.view': 'Xem bản có cú AI',
    'ais.viewOrig': 'Xem bản gốc',
    'ais.dl': 'Tải bản có cú AI',
    'ais.label': 'Video có hình do AI tạo. Khi đăng, nhớ bật nhãn nội dung AI của nền tảng.',
    'ais.needModel': 'Chọn model trước.',
    'ais.refund': (v) => `Phần chưa chạy ($${v.a}) đã được trả lại vào trần chi của video này.`,
    'ais.overQuote': (v) => `OpenRouter tính $${v.a}, cao hơn báo giá hơn 20%. Kiểm lịch sử chi trên openrouter.ai.`,
  }, {
    'ais.summary': 'AI shots (your OpenRouter key)',
    'ais.loading': 'Loading…',
    'ais.intro': 'Insert 1–3 AI shots into this video. Each shot starts from the exact frame of your scene, so colours and layout match. Costs go to your own OpenRouter account; LumReels charges nothing.',
    'ais.keyLabel': 'OpenRouter key',
    'ais.keyPh': 'sk-or-…',
    'ais.keySave': 'Save key',
    'ais.keyGet': 'Get a key at openrouter.ai/keys',
    'ais.keyNote': 'The key is stored on this computer (file readable only by your account) and is only sent to openrouter.ai.',
    'ais.keySaved': (v) => `Key ${v.hint}${v.source === 'llm' ? ' (shared with the scene AI)' : ''}`,
    'ais.keyDel': 'Remove key',
    'ais.kind': 'Shot type',
    'ais.kVideo': 'AI clip',
    'ais.kImage': 'AI image',
    'ais.model': 'Model',
    'ais.noPrice': 'no per-second price',
    'ais.perSec': (v) => `$${v.p}/sec`,
    'ais.count': 'Shots',
    'ais.dur': 'Each shot',
    'ais.sec': (v) => `${v.n} sec`,
    'ais.res': 'Resolution',
    'ais.prompt': 'Motion description (optional)',
    'ais.promptPh': 'e.g. slow push-in to the centre, soft flickering light',
    'ais.cap': 'Spend cap per video ($)',
    'ais.capSaved': 'Cap saved.',
    'ais.quote': 'Get quote',
    'ais.quoting': 'Getting price…',
    'ais.total': 'Estimated total',
    'ais.spent': (v) => `Spent on this video: $${v.s} · Cap: $${v.c}`,
    'ais.at': (v) => `Inserted at: ${v.list}`,
    'ais.terms': 'Price fetched from OpenRouter now, valid for 15 minutes. On error it stops, no automatic retry.',
    'ais.overCap': 'Over this video\'s spend cap. Use fewer shots, a cheaper model, or raise the cap.',
    'ais.confirm': (v) => `Confirm, run $${v.t}`,
    'ais.running': 'Making AI shots…',
    'ais.st.waiting': 'waiting', 'ais.st.frame': 'grabbing frame', 'ais.st.submitting': 'sending', 'ais.st.pending': 'queued at OpenRouter', 'ais.st.in_progress': 'generating', 'ais.st.completed': 'downloading', 'ais.st.done': 'done',
    'ais.shot': (v) => `Shot ${v.n}`,
    'ais.done': (v) => `Inserted ${v.n} AI shot${v.n === 1 ? '' : 's'}${v.c != null ? ` · OpenRouter charged $${v.c}` : ''}.`,
    'ais.partial': 'Only part of it was inserted.',
    'ais.err': 'Error: ',
    'ais.view': 'Watch the AI version',
    'ais.viewOrig': 'Watch the original',
    'ais.dl': 'Download the AI version',
    'ais.label': 'This video contains AI-generated imagery. Turn on the platform\'s AI-content label when you post.',
    'ais.needModel': 'Pick a model first.',
    'ais.refund': (v) => `The part that never ran ($${v.a}) was returned to this video's spend cap.`,
    'ais.overQuote': (v) => `OpenRouter charged $${v.a}, more than 20% above the quote. Check your activity on openrouter.ai.`,
  });
  const t = (k, v) => I.t(k, v);
  const srv = (s) => (I.srv ? I.srv(s) : s);
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = '/ai-shots-panel.css';
  document.head.appendChild(css);

  const api = async (url, opts = {}) => {
    const r = await fetch(url, { ...opts, headers: opts.body ? { 'Content-Type': 'application/json' } : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  };
  const models = {}; // kind → list
  // tiền: ít nhất 2 số lẻ, tối đa 4 (giá $/giây như 0.084 không bị làm tròn mất)
  const money = (x) => (x == null ? '?' : Number(x).toFixed(4).replace(/(\.\d\d\d*?)0+$/, '$1'));
  const fmtS = (s) => `${Number(s).toFixed(1)}s`;

  function formHtml(id, key, settings, st) {
    if (!key.saved) {
      return `<p class="hint">${esc(t('ais.intro'))}</p>
        <label class="ais-lbl" for="ais-key-${id}">${esc(t('ais.keyLabel'))}</label>
        <div class="ais-row"><input id="ais-key-${id}" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(t('ais.keyPh'))}" data-ais="key">
          <button type="button" class="ais-btn" data-act="save-key">${esc(t('ais.keySave'))}</button></div>
        <div class="hint">${esc(t('ais.keyNote'))} <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer">${esc(t('ais.keyGet'))}</a></div>
        <div class="ais-note" role="status" aria-live="polite"></div>`;
    }
    return `<p class="hint">${esc(t('ais.intro'))}</p>
      <div class="ais-keyline"><span>${esc(t('ais.keySaved', key))}</span><button type="button" class="ais-link" data-act="del-key">${esc(t('ais.keyDel'))}</button></div>
      <fieldset class="ais-seg"><legend class="ais-lbl">${esc(t('ais.kind'))}</legend>
        <label><input type="radio" name="ais-kind-${id}" value="video" data-ais="kind" checked><span>${esc(t('ais.kVideo'))}</span></label>
        <label><input type="radio" name="ais-kind-${id}" value="image" data-ais="kind"><span>${esc(t('ais.kImage'))}</span></label></fieldset>
      <label class="ais-lbl" for="ais-model-${id}">${esc(t('ais.model'))}</label>
      <select id="ais-model-${id}" data-ais="model"><option value="">${esc(t('ais.loading'))}</option></select>
      <div class="ais-grid">
        <fieldset class="ais-seg"><legend class="ais-lbl">${esc(t('ais.count'))}</legend>
          ${[1, 2, 3].map((n) => `<label><input type="radio" name="ais-count-${id}" value="${n}" data-ais="count"${n === 1 ? ' checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>
        <div><label class="ais-lbl" for="ais-dur-${id}">${esc(t('ais.dur'))}</label><select id="ais-dur-${id}" data-ais="dur"></select></div>
        <div data-only="video"><label class="ais-lbl" for="ais-res-${id}">${esc(t('ais.res'))}</label>
          <select id="ais-res-${id}" data-ais="res">${['480p', '720p', '1080p'].map((r) => `<option${r === '720p' ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
      </div>
      <label class="ais-lbl" for="ais-prompt-${id}">${esc(t('ais.prompt'))}</label>
      <textarea id="ais-prompt-${id}" rows="2" maxlength="800" data-ais="prompt" placeholder="${esc(t('ais.promptPh'))}"></textarea>
      <label class="ais-lbl" for="ais-cap-${id}">${esc(t('ais.cap'))}</label>
      <input id="ais-cap-${id}" type="number" inputmode="decimal" min="0.01" max="${settings.maxCapUsd || 20}" step="0.5" value="${esc(settings.capUsd)}" data-ais="cap">
      <button type="button" class="ais-btn ais-wide" data-act="quote">${esc(t('ais.quote'))}</button>
      <div class="ais-quote" aria-live="polite"></div>
      <div class="ais-note" role="status" aria-live="polite"></div>
      <div class="ais-result">${resultHtml(id, st)}</div>`;
  }

  function resultHtml(id, st) {
    if (!st?.run) return '';
    const r = st.run;
    if (r.status === 'running') {
      return `<div class="ais-run"><div class="ais-sub"><span class="ap-spin" aria-hidden="true"></span> ${esc(t('ais.running'))}</div>
        ${r.shots.map((s) => `<div class="ais-shot"><span>${esc(t('ais.shot', { n: s.i + 1 }))} · ${fmtS(s.startS)}</span><span>${esc(t('ais.st.' + s.state) || s.state)}</span></div>`).join('')}</div>`;
    }
    const n = r.output?.shots || 0;
    return `<div class="ais-run ${r.status}">
      ${n ? `<div class="ais-ok">${esc(t('ais.done', { n, c: r.actualUsd != null ? money(r.actualUsd) : null }))}${r.status === 'partial' ? ' ' + esc(t('ais.partial')) : ''}</div>` : ''}
      ${r.refundedUsd ? `<div class="hint">${esc(t('ais.refund', { a: money(r.refundedUsd) }))}</div>` : ''}
      ${r.overQuote ? `<div class="errmsg">${esc(t('ais.overQuote', { a: money(r.actualUsd) }))}</div>` : ''}
      ${r.error ? `<div class="errmsg">${esc(t('ais.err'))}${esc(srv(r.error))}</div>` : ''}
      ${st.output ? `<div class="ais-row"><button type="button" class="ais-btn" data-act="view">${esc(t('ais.view'))}</button>
        <a class="ais-btn ghost" href="${esc(st.output)}" download>${esc(t('ais.dl'))}</a></div>
        <div class="hint">${esc(t('ais.label'))}</div>` : ''}</div>`;
  }

  function quoteHtml(q) {
    const list = q.shots.map((s) => `${fmtS(s.startS)}–${fmtS(s.startS + s.durS)}`).join(', ');
    return `<div class="ais-q ${q.overCap ? 'over' : ''}">
      <div class="ais-sub">${esc(t('ais.total'))}</div>
      <div class="ais-total">$${esc(money(q.totalUsd))}</div>
      <div class="ais-formula">${esc(q.formula)} · ${esc(q.model)}</div>
      <div class="hint">${esc(t('ais.at', { list }))}</div>
      <div class="hint">${esc(t('ais.spent', { s: money(q.spentUsd), c: money(q.capUsd) }))}</div>
      ${q.overCap ? `<div class="errmsg">${esc(t('ais.overCap'))}</div>` : `<div class="hint">${esc(t('ais.terms'))}</div>
      <button type="button" class="ais-btn ais-go ais-wide" data-act="confirm" data-q="${esc(q.id)}" data-total="${esc(q.totalUsd)}">${esc(t('ais.confirm', { t: money(q.totalUsd) }))}</button>`}</div>`;
  }

  const val = (d, k) => { const el = $(`[data-ais="${k}"]${k === 'kind' || k === 'count' ? ':checked' : ''}`, d); return el ? el.value : ''; };

  async function fillModels(d) {
    const kind = val(d, 'kind') || 'video';
    const sel = $('[data-ais="model"]', d); if (!sel) return;
    d.querySelectorAll('[data-only="video"]').forEach((el) => { el.hidden = kind !== 'video'; });
    sel.innerHTML = `<option value="">${esc(t('ais.loading'))}</option>`;
    try {
      models[kind] = models[kind] || (await api('/api/ai-shots/models?kind=' + kind)).models;
      const list = models[kind];
      sel.innerHTML = list.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${kind === 'video' ? ' · ' + esc(m.perSecond720 != null ? t('ais.perSec', { p: money(m.perSecond720) }) : t('ais.noPrice')) : ''}</option>`).join('');
      const cheapest = kind === 'video' ? [...list].filter((m) => m.perSecond720 != null).sort((a, b) => a.perSecond720 - b.perSecond720)[0] : null;
      if (cheapest) sel.value = cheapest.id;
    } catch (e) { sel.innerHTML = ''; $('.ais-note', d).textContent = t('ais.err') + srv(e.message); }
    fillDur(d);
  }
  function fillDur(d) {
    const kind = val(d, 'kind') || 'video';
    const m = (models[kind] || []).find((x) => x.id === val(d, 'model'));
    const ds = kind === 'video' ? (m?.durations?.length ? m.durations : [4, 5, 6, 8]) : [2, 3, 4, 5];
    const rs = $('[data-ais="res"]', d);
    if (rs && kind === 'video') {
      const avail = (m?.resolutions?.length ? m.resolutions.map((r) => r.toLowerCase()) : ['480p', '720p', '1080p']).filter((r) => ['480p', '720p', '1080p'].includes(r));
      const cur = rs.value;
      rs.innerHTML = avail.map((r) => `<option>${r}</option>`).join('');
      rs.value = avail.includes(cur) ? cur : avail.includes('720p') ? '720p' : avail[0];
    }
    const sel = $('[data-ais="dur"]', d);
    sel.innerHTML = ds.map((n) => `<option value="${n}">${esc(t('ais.sec', { n }))}</option>`).join('');
    sel.value = String(ds.includes(kind === 'video' ? 4 : 3) ? (kind === 'video' ? 4 : 3) : ds[0]);
  }

  async function load(d, id) {
    const body = $('.ais-body', d);
    try {
      const [key, settings, st] = await Promise.all([api('/api/ai-shots/key'), api('/api/ai-shots/settings'), api(`/api/jobs/${id}/ai-shots`)]);
      body.innerHTML = formHtml(id, key, settings, st);
      body.dataset.ready = '1';
      if (key.saved) { await fillModels(d); if (st.busy || st.run?.status === 'running') watch(d, id); }
    } catch (e) { body.innerHTML = `<div class="errmsg">${esc(t('ais.err'))}${esc(srv(e.message))}</div>`; }
  }

  function watch(d, id) {
    const box = $('.ais-result', d);
    const tick = async () => {
      const st = await api(`/api/jobs/${id}/ai-shots`).catch(() => null);
      if (!st || !d.isConnected) return;
      box.innerHTML = resultHtml(id, st);
      if (st.busy || st.run?.status === 'running') setTimeout(tick, 2000);
      else { const go = $('[data-act="quote"]', d); if (go) go.disabled = false; }
    };
    tick();
  }

  function enhance(card) {
    if (card.querySelector('.ais-job') || !card.querySelector('.media video')) return;
    const id = card.id.replace(/^job-/, '');
    const d = document.createElement('details');
    d.className = 'ais-job';
    d.innerHTML = `<summary>${esc(t('ais.summary'))}</summary><div class="ais-body"><div class="hint">${esc(t('ais.loading'))}</div></div>`;
    d.addEventListener('toggle', () => { if (d.open && !$('.ais-body', d).dataset.ready) load(d, id); });
    d.addEventListener('change', async (e) => {
      const k = e.target.dataset?.ais;
      if (k === 'kind') fillModels(d);
      if (k === 'model') fillDur(d);
      if (k === 'kind' || k === 'model' || k === 'count' || k === 'dur' || k === 'res') $('.ais-quote', d).innerHTML = ''; // đổi lựa chọn → báo giá cũ không còn đúng
      if (k === 'cap') {
        try { await api('/api/ai-shots/settings', { method: 'POST', body: JSON.stringify({ capUsd: Number(e.target.value) }) }); $('.ais-note', d).textContent = t('ais.capSaved'); $('.ais-quote', d).innerHTML = ''; } catch (err) { $('.ais-note', d).textContent = t('ais.err') + srv(err.message); }
      }
    });
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const note = $('.ais-note', d);
      const act = b.dataset.act;
      if (act === 'view') {
        const vid = card.querySelector('.media video'); if (!vid) return;
        const showingAi = vid.src.includes('/ai.mp4');
        vid.src = showingAi ? `/jobs/${id}/out.mp4` : `/jobs/${id}/ai.mp4?v=${Date.now()}`;
        b.textContent = t(showingAi ? 'ais.view' : 'ais.viewOrig');
        vid.play().catch(() => {});
        return;
      }
      b.disabled = true;
      try {
        if (act === 'save-key') {
          const input = $('[data-ais="key"]', d);
          await api('/api/ai-shots/key', { method: 'POST', body: JSON.stringify({ key: input.value.trim() }) });
          input.value = '';
          return load(d, id);
        }
        if (act === 'del-key') { await api('/api/ai-shots/key', { method: 'DELETE' }); Object.keys(models).forEach((k) => delete models[k]); return load(d, id); }
        if (act === 'quote') {
          if (!val(d, 'model')) { note.textContent = t('ais.needModel'); return; }
          note.textContent = t('ais.quoting');
          const q = await api(`/api/jobs/${id}/ai-shots/quote`, { method: 'POST', body: JSON.stringify({ kind: val(d, 'kind'), model: val(d, 'model'), count: Number(val(d, 'count')), durS: Number(val(d, 'dur')), resolution: val(d, 'res'), prompt: val(d, 'prompt') }) });
          note.textContent = '';
          $('.ais-quote', d).innerHTML = quoteHtml(q);
          $('[data-act="confirm"]', d)?.focus();
        }
        if (act === 'confirm') {
          await api(`/api/jobs/${id}/ai-shots/confirm`, { method: 'POST', body: JSON.stringify({ quoteId: b.dataset.q, totalUsd: Number(b.dataset.total) }) });
          $('.ais-quote', d).innerHTML = '';
          const go = $('[data-act="quote"]', d); if (go) go.disabled = true;
          watch(d, id);
        }
      } catch (err) { note.textContent = t('ais.err') + srv(err.message); } finally { b.disabled = false; if (act === 'confirm') { const go = $('[data-act="quote"]', d); if (go && $('.ais-run .ap-spin', d)) go.disabled = true; } }
    });
    const host = card.querySelector('.ap-job') || card.querySelector('.links') || card.lastElementChild;
    host.insertAdjacentElement('afterend', d);
  }
  const jobs = document.getElementById('jobs');
  if (jobs) {
    const scan = () => jobs.querySelectorAll('article.job').forEach(enhance);
    new MutationObserver(scan).observe(jobs, { childList: true });
    scan();
  }
  window.addEventListener('lumreels:lang', () => {
    document.querySelectorAll('details.ais-job').forEach((d) => {
      $('summary', d).textContent = t('ais.summary');
      const card = d.closest('article.job');
      if ($('.ais-body', d).dataset.ready && card) load(d, card.id.replace(/^job-/, ''));
    });
  });
})();
