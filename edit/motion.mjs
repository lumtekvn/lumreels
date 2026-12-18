// Motion graphics từ lời nói, KHÔNG cần LLM: đọc lời chép (chữ + mốc whisper) rồi tự chọn 3–6 điểm chèn đồ hoạ
// đè lên clip người nói, đúng nhịp lời:
//   - số liệu có đơn vị ("50.000 đồng", "20 percent")        → counter (số chạy)
//   - danh sách đếm ("Một, … Hai, … Ba, …", "first … second") → checklist (từng ý tick theo lời)
//   - tên riêng (tên người dùng khai, "tên tôi là X", "my name is X", cụm Viết Hoa tiếng Anh) → lower_third
//   - từ khoá ("bí quyết là X", "the key is X", mã sản phẩm "5070T", từ lặp nhiều) → callout
// Kết quả cùng dạng kế hoạch đồ hoạ đã kiểm của graphics.mjs (checkGraphics: {type, at, until, estimate, data} theo chỉ
// số chữ) nên đi tiếp đúng đường cũ: compileGraphics → né mặt → vẽ HyperFrames → Studio xem trước/tắt từng cái.
// Mọi chữ/số trên đồ hoạ lấy nguyên từ lời (không bịa); chọn tất định (cùng lời → cùng kết quả).
import { extractNumbers, unitOf } from './numbers.mjs';
import { spokenUnit, BIG, HOLD, MIN_GRAPHIC } from './graphics.mjs';

export const MOTION_MIN = 3;
export const MOTION_MAX = 6;
export const MOTION_KINDS = { counter: 'number', checklist: 'list', lower_third: 'name', callout: 'keyword' };
/** Đồ hoạ mặc định khi kiểu edit không có khối "graphics" (để compileGraphics có màu nhấn + tiếng động nhẹ). */
export const MOTION_GFX = Object.freeze({ accent: '#FCE802', perMinute: [3, 6], zoom: 0, sfxBig: 'whoosh', sfxSmall: 'pop', sfxStamp: 'pop', sfxTick: 'tick', sfxGainDb: -14 });

const GAP = 0.3;         // giây nguồn tối thiểu giữa 2 đồ hoạ motion
const LIST_SPAN = 25;    // giây: các mốc của một danh sách cách nhau tối đa
const LT_HOLD = 2.4;     // giây lower-third đứng (tính từ chữ đầu của tên)

const clean = (w) => String(w).replace(/^[^\p{L}\p{N}$%]+|[^\p{L}\p{N}%]+$/gu, '');
const low = (w) => clean(w).toLowerCase().normalize('NFC');
const fold = (w) => low(w).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
const endsClause = (w) => /[.!?,;:…]$/.test(String(w));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const isCap = (w) => /^\p{Lu}/u.test(clean(w));

// ---- từ dừng (không làm từ khoá) ----------------------------------------------------------------------------------
const STOP_EN = new Set(('a an the and or but so if then than that this these those there here is are was were be been being am i you he she it we they me my your our their his her its '
  + 'to of in on at for with from by about as into over after before up down out just really very also too not no yes do does did done have has had will would can could should '
  + 'gonna wanna like um uh okay ok right well what when where why how who which all some any more most much many one two three get got make made going go know think thing things '
  + 'say said see look way lot kind sort mean actually basically guys today now let us dont im youre thats its').split(/\s+/));
const STOP_VI = new Set(('và là thì mà của cho với những các một cái này kia đó đấy nó mình anh em chị bạn tôi ta chúng họ có không được bị ra vào lên xuống đi đến tới '
  + 'cũng rất quá lắm nhé nha ạ à ừ ờ ừm thế vậy nên vì nếu khi lúc thôi rồi đã đang sẽ còn nữa chỉ vẫn hay hoặc như nhưng mới gì nào sao bao người con việc chuyện '
  + 'cả hết nhiều ít hơn nhất trong ngoài trên dưới sau trước giờ nay bây đây kiểu gọi nói ok okay luôn thật sự hiện tại đúng thấy biết nghĩ muốn cần làm '
  + 'bắt đầu chính lại vừa xong mấy chút tí hồi đợt lần cách theo về tự').split(/\s+/));
const stop = (w, lang) => (lang === 'en' ? STOP_EN : STOP_VI).has(low(w)) || STOP_EN.has(low(w));

// ---- dấu đếm của danh sách ------------------------------------------------------------------------------------------
const ORD_EN = { first: 1, firstly: 1, second: 2, secondly: 2, third: 3, thirdly: 3, fourth: 4, fifth: 5 };
const NUM_EN = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const NUM_VI = { 'một': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'tư': 4, 'năm': 5 };
/** Dấu đếm ở chữ k: {rank, len (số chữ của dấu), last} hoặc null. last = "cuối cùng"/"finally" (đóng danh sách). */
export function listMarker(words, k, lang) {
  const w = low(words[k].w); const nx = words[k + 1] ? low(words[k + 1].w) : ''; const raw = String(words[k].w);
  if (lang === 'en') {
    if (ORD_EN[w]) return { rank: ORD_EN[w], len: 1 };
    if ((w === 'number' || w === 'step' || w === 'tip' || w === 'reason') && (NUM_EN[nx] || /^[1-5]$/.test(nx))) return { rank: NUM_EN[nx] || Number(nx), len: 2 };
    if ((NUM_EN[w] || /^[1-5]$/.test(w)) && /[,.:]$/.test(raw)) return { rank: NUM_EN[w] || Number(w), len: 1 };
    if (w === 'finally' || (w === 'last' && /,$/.test(raw))) return { rank: 0, len: 1, last: true };
    return null;
  }
  if (w === 'thứ' && (NUM_VI[nx] || nx === 'nhất')) return { rank: nx === 'nhất' ? 1 : NUM_VI[nx], len: 2 };
  if (w === 'bước' && (NUM_VI[nx] || /^[1-5]$/.test(nx))) return { rank: NUM_VI[nx] || Number(nx), len: 2 };
  if ((NUM_VI[w] || /^[1-5]$/.test(w)) && (/[,.:]$/.test(raw) || nx === 'là')) return { rank: NUM_VI[w] || Number(w), len: nx === 'là' ? 2 : 1 };
  if (w === 'cuối' && nx === 'cùng') return { rank: 0, len: 2, last: true };
  return null;
}

/** Chữ k..: lấy ≤ maxWords chữ làm nội dung một ý, dừng ở dấu câu / dấu đếm kế / chữ stopAt. */
function phraseAfter(words, k, { lang, maxWords = 5, maxChars = 30, stopAt = Infinity, usable }) {
  const out = []; let last = k - 1;
  for (let j = k; j < Math.min(words.length, stopAt); j++) {
    if (words[j].unsure) continue; // chữ nghe lại xen giữa (cùng mốc): bỏ qua, không cắt ý
    if (!usable(j)) break;
    if (j > k && listMarker(words, j, lang)) break;
    if (lang === 'vi' && out.length && isCap(words[j].w)) break; // whisper tiếng Việt viết hoa đầu câu mới
    const t = clean(words[j].w);
    if (!t) continue;
    if (!out.length && stop(t, lang) && ['là', 'is', 'the', 'to', 'that', 'thì', 'những'].includes(low(t))) { last = j; continue; } // bỏ chữ nối đầu ý
    const next = [...out, t].join(' ');
    if ([...next].length > maxChars) break;
    out.push(t); last = j;
    if (out.length >= maxWords || endsClause(words[j].w)) break;
  }
  while (out.length > 1 && stop(out[out.length - 1], lang)) { out.pop(); last--; } // không kết ý bằng "of your", "của"
  return out.length ? { text: cap(out.join(' ')), from: k, to: last } : null;
}

// ---- 1. số liệu --------------------------------------------------------------------------------------------------
const MAG = { 'triệu': 1e6, 'tỷ': 1e9, 'nghìn': 1e3, million: 1e6, billion: 1e9, thousand: 1e3 };
const TIME = new Set(['năm', 'tháng', 'tuần', 'ngày', 'giờ', 'phút', 'giây', 'years', 'year', 'months', 'month', 'weeks', 'week', 'days', 'day', 'hours', 'hour', 'minutes', 'minute', 'seconds']);
const STRONG = new Set(['%', 'đ', 'USD', 'triệu', 'tỷ', 'nghìn', 'million', 'billion', 'thousand', 'GB', 'TB', 'FPS', 'W', 'GHz']);
function numberCandidates(words, { lang, usable }) {
  const byFrom = new Map();
  for (const n of extractNumbers(words.map((w) => w.w))) {
    const o = byFrom.get(n.from);
    if (!o || n.to > o.to || (n.to === o.to && n.value > o.value)) byFrom.set(n.from, n);
  }
  const out = []; let lastTo = -1;
  for (const n of [...byFrom.values()].sort((a, b) => a.from - b.from)) {
    if (n.from <= lastTo) continue;
    let ok = true;
    for (let j = n.from; j <= n.to; j++) if (!usable(j) || words[j].unsure) ok = false;
    if (!ok) continue;
    const tok = String(words[n.from].w);
    const digits = /\d/.test(tok);
    // mã sản phẩm ("5070T", "RTX4090"): chữ dính số mà không phải đơn vị → tên, không phải lượng
    const rest = clean(tok).replace(/^\$?[\d.,]+/, '');
    if (digits && rest && !unitOf(rest) && !MAG[rest.toLowerCase()]) continue;
    if (listMarker(words, n.from, lang)) continue; // "Một," "Hai," là dấu đếm
    // khoảng số ("57, 58 triệu", "22 đến 25"): đồ hoạ 1 số sẽ nói thiếu → bỏ
    const pv = words[n.from - 1]; const pv2 = words[n.from - 2];
    if (pv && (/\d[,–-]$/.test(pv.w) || (['đến', 'tới', 'to', '-', '–'].includes(low(pv.w) || pv.w) && pv2 && /\d/.test(pv2.w)))) continue;
    let u = spokenUnit(words, n.from, n.to, n.value);
    if (u?.inferred) u = null; // đơn vị đoán từ câu khác: để LLM/người dùng quyết, motion chỉ vẽ số có đơn vị nói liền
    // đơn vị phải cùng câu: "mỗi ngày 50.000. Một tháng…" — "tháng" không phải đơn vị của 50.000
    if (u && !u.inferred && u.to > n.to && words.slice(n.to, u.to).some((w) => /[.!?]$/.test(w.w))) u = null;
    if (u && TIME.has(u.unit) && n.value >= 1000) u = null; // "5080 năm": mã máy, không phải 5080 năm
    const own = u;
    let value = n.value; let suffix = own ? own.unit : ''; let prefix = '';
    // hệ số (triệu/million…) hiện thành chữ: 1.500.000 → 1,5 triệu
    let magWord = null;
    for (let j = n.from; j <= Math.min(words.length - 1, (own ? own.to : n.to)); j++) if (MAG[low(words[j].w)] || MAG[unitOf(words[j].w)]) { magWord = unitOf(words[j].w) || low(words[j].w); break; }
    if (magWord && MAG[magWord] && value >= MAG[magWord]) {
      value = +(value / MAG[magWord]).toPrecision(6);
      suffix = own && own.unit !== magWord && ['đ', 'USD'].includes(own.unit) ? `${magWord} ${own.unit === 'USD' && lang === 'en' ? 'dollars' : own.unit}` : magWord;
    }
    if (/^\$/.test(tok) || (lang === 'en' && suffix === 'USD')) { prefix = '$'; if (suffix === 'USD') suffix = ''; }
    if (value >= 1000 && magWord && ['triệu', 'tỷ', 'million', 'billion'].includes(magWord)) continue; // "4245 triệu": máy nghe ghép 2 số
    const unitStrong = STRONG.has(own?.unit) || !!magWord || !!prefix;
    if (!own && !prefix) continue; // số trơn ("30", "5080"): không rõ là gì, không vẽ
    if (!digits && value < 10 && !unitStrong) continue; // "một tháng": mạo từ, không phải số liệu
    const until = own ? Math.max(n.to, own.to) : n.to;
    lastTo = until;
    out.push({ kind: 'number', key: `num:${value}:${suffix}:${prefix}`, score: unitStrong ? 5 : 3, at: n.from, until,
      g: { type: 'counter', at: n.from, until, estimate: false, data: { value, prefix, suffix: String(suffix).slice(0, 10), label: '' } },
      why: words.slice(n.from, until + 1).map((w) => w.w).join(' ') });
  }
  return out;
}

// ---- 2. danh sách ------------------------------------------------------------------------------------------------
function listCandidates(words, { lang, usable }) {
  const marks = [];
  for (let k = 0; k < words.length; k++) { const m = usable(k) && listMarker(words, k, lang); if (m) marks.push({ k, ...m }); }
  const out = []; const used = new Set();
  for (let a = 0; a < marks.length; a++) {
    if (marks[a].rank !== 1 || used.has(a)) continue;
    const seq = [marks[a]]; let want = 2;
    for (let b = a + 1; b < marks.length && seq.length < 5; b++) {
      const m = marks[b];
      if (words[m.k].s - words[seq[seq.length - 1].k].s > LIST_SPAN) break;
      if (m.rank === want) { seq.push(m); used.add(b); want++; } else if (m.last && seq.length >= 2) { seq.push(m); used.add(b); break; }
    }
    if (seq.length < 2) continue;
    const items = []; let until = seq[0].k;
    seq.forEach((m, j) => {
      const stopAt = j + 1 < seq.length ? seq[j + 1].k : Infinity;
      const ph = phraseAfter(words, m.k + m.len, { lang, maxWords: 6, maxChars: 30, stopAt, usable });
      if (ph) { items.push({ text: ph.text, word: m.k, ok: true }); until = Math.max(until, ph.to); }
    });
    if (items.length < 2) continue;
    out.push({ kind: 'list', key: 'list:' + seq[0].k, score: 6 + items.length, at: seq[0].k, until,
      g: { type: 'checklist', at: seq[0].k, until, estimate: false, data: { title: '', items } }, why: items.map((x) => x.text).join(' / ') });
  }
  return out;
}

// ---- 3. tên riêng --------------------------------------------------------------------------------------------------
const INTRO_EN = [['my', 'name', 'is'], ['i', 'am'], ['im'], ['this', 'is'], ['meet']];
const INTRO_VI = [['tên', 'tôi', 'là'], ['tên', 'mình', 'là'], ['tên', 'em', 'là'], ['tôi', 'là'], ['mình', 'là'], ['em', 'là']];
const holdUntil = (words, at, usable) => { let j = at; while (j + 1 < words.length && usable(j + 1) && words[j + 1].e <= words[at].s + LT_HOLD) j++; return j; };
function nameCandidates(words, { lang, usable, names }) {
  const out = []; const seen = new Set();
  const push = (from, to, title, score, kicker = '') => {
    const key = fold(title);
    if (!title || seen.has(key) || [...title].length > 30) return;
    seen.add(key);
    const until = Math.max(to, holdUntil(words, from, usable));
    out.push({ kind: 'name', key: 'name:' + key, score, at: from, until, g: { type: 'lower_third', at: from, until, estimate: false, data: { title, kicker } }, why: title });
  };
  // a) tên người dùng khai (đúng chính tả của họ), khớp không dấu, không hoa/thường
  for (const nm of names || []) {
    const toks = String(nm).split(/\s+/).map(fold).filter(Boolean);
    if (!toks.length) continue;
    for (let k = 0; k + toks.length <= words.length; k++) {
      if (toks.every((t, j) => fold(words[k + j].w) === t) && usable(k)) { push(k, k + toks.length - 1, String(nm).trim(), 8); break; }
    }
  }
  // b) câu tự giới thiệu: "my name is X", "tên tôi là X" + 1–3 chữ Viết Hoa
  const intros = lang === 'en' ? INTRO_EN : INTRO_VI;
  for (let k = 0; k < words.length; k++) {
    for (const pat of intros) {
      if (!pat.every((p, j) => words[k + j] && low(words[k + j].w).replace(/'/g, '') === p)) continue;
      const s = k + pat.length; const toks = [];
      for (let j = s; j < Math.min(words.length, s + 3); j++) {
        if (!usable(j) || !isCap(words[j].w) || stop(words[j].w, lang) || /\d/.test(words[j].w)) break;
        toks.push(clean(words[j].w));
        if (endsClause(words[j].w)) break;
      }
      if (toks.length) push(s, s + toks.length - 1, toks.join(' '), 7);
    }
  }
  // c) tiếng Anh: cụm ≥ 2 chữ Viết Hoa giữa câu ("Warren Buffett", "New York") — tiếng Việt whisper viết hoa đầu đoạn lung tung nên bỏ
  if (lang === 'en') {
    for (let k = 1; k < words.length; k++) {
      if (endsClause(words[k - 1].w) || !usable(k) || !isCap(words[k].w) || stop(words[k].w, lang)) continue;
      const toks = []; let j = k;
      while (j < words.length && j < k + 3 && usable(j) && isCap(words[j].w) && !stop(words[j].w, lang) && !/\d/.test(words[j].w)) { toks.push(clean(words[j].w)); if (endsClause(words[j].w)) { j++; break; } j++; }
      if (toks.length >= 2) { push(k, j - 1, toks.join(' '), 5); k = j; }
    }
  }
  return out;
}

// ---- 4. từ khoá ----------------------------------------------------------------------------------------------------
const CUE_EN = [['the', 'key', 'is'], ['the', 'secret', 'is'], ['the', 'trick', 'is'], ['the', 'problem', 'is'], ['the', 'most', 'important', 'thing', 'is'], ['the', 'biggest', 'mistake', 'is'], ['remember'], ['never'], ['always']];
const CUE_VI = [['bí', 'quyết', 'là'], ['quan', 'trọng', 'nhất', 'là'], ['điều', 'quan', 'trọng', 'là'], ['chìa', 'khoá', 'là'], ['chìa', 'khóa', 'là'], ['vấn', 'đề', 'là'], ['nhớ', 'là'], ['đừng', 'bao', 'giờ'], ['sai', 'lầm', 'lớn', 'nhất', 'là']];
function keywordCandidates(words, { lang, usable }) {
  const out = [];
  // mỗi lần nói là 1 ứng viên cùng key: lần đầu bị chồng thì còn lần sau; chọn 1 thì bỏ các lần khác
  const push = (from, to, text, score) => {
    if (!text || [...text].length > 26) return;
    out.push({ kind: 'keyword', key: 'kw:' + fold(text), score: score - 0.01 * out.filter((c) => c.key === 'kw:' + fold(text)).length, at: from, until: to,
      g: { type: 'callout', at: from, until: to, estimate: false, data: { label: text } }, why: text });
  };
  // a) câu nhấn: "bí quyết là X", "the key is X"
  for (let k = 0; k < words.length; k++) {
    for (const pat of lang === 'en' ? CUE_EN : CUE_VI) {
      if (!pat.every((p, j) => words[k + j] && low(words[k + j].w) === p)) continue;
      if (![...pat.keys()].every((j) => usable(k + j))) continue;
      const keepCue = ['remember', 'never', 'always', 'đừng'].includes(pat[0]);
      const ph = phraseAfter(words, keepCue ? k : k + pat.length, { lang, maxWords: keepCue ? 4 : 3, maxChars: 26, usable });
      if (ph) push(k, ph.to, ph.text, 4);
    }
  }
  // b) mã sản phẩm / chữ viết tắt ("5070T", "RTX", "NVDA") — tên sản phẩm người xem cần nhìn thấy
  for (let k = 0; k < words.length; k++) {
    const t = clean(words[k].w);
    if (!usable(k) || words[k].unsure) continue;
    if ((/\d/.test(t) && /\p{L}/u.test(t) && !unitOf(t.replace(/^[\d.,]+/, ''))) || (/^[A-Z]{3,6}\d*$/.test(t) && !['OK', 'OKAY'].includes(t))) push(k, k, t, 2.5);
  }
  // c) cụm lặp lại: tiếng Anh 1 chữ ≥ 5 ký tự nói ≥ 3 lần; tiếng Việt (chữ 1 âm tiết) cụm 2 chữ nói ≥ 2 lần. Hiện ở lần đầu
  const good = (k) => usable(k) && !words[k].unsure && !stop(words[k].w, lang) && !/\d/.test(words[k].w) && !unitOf(words[k].w) && clean(words[k].w).length > 1;
  const freq = new Map();
  for (let k = 0; k < words.length; k++) {
    const n = lang === 'en' ? 1 : 2;
    if (![...Array(n).keys()].every((j) => good(k + j)) || (n === 2 && endsClause(words[k].w))) continue;
    if (lang === 'en' && clean(words[k].w).length < 5) continue;
    const t = words.slice(k, k + n).map((w) => low(w.w)).join(' ');
    const f = freq.get(t) || { n: 0, ks: [], len: n }; f.n++; f.ks.push(k); freq.set(t, f);
  }
  for (const [, f] of freq) {
    if (f.n < (lang === 'en' ? 3 : 2)) continue;
    const text = cap(words.slice(f.ks[0], f.ks[0] + f.len).map((w) => clean(w.w)).join(' '));
    for (const k of f.ks) push(k, k + f.len - 1, text, 1 + Math.min(1, f.n / 6));
  }
  return out;
}

// ---- chọn ----------------------------------------------------------------------------------------------------------
/** Số đồ hoạ motion nên có theo độ dài (giây nói được giữ): ~1 cái mỗi 8 s, trong 3–6. */
export const motionTarget = (seconds) => Math.max(MOTION_MIN, Math.min(MOTION_MAX, Math.round((Number(seconds) || 0) / 8)));

/**
 * Tự chọn điểm chèn motion graphics từ lời chép.
 * words: [{i, w, s, e, unsure?}] (chỉ số = vị trí). dropped: Set chỉ số chữ bị bỏ (cắt). lang 'vi' | 'en'.
 * names: tên riêng người dùng khai. types: loại được phép (null = mọi loại). taken: đồ hoạ đã có (kế hoạch LLM, cùng dạng) — motion không chồng lên.
 * Trả {items: [kế hoạch đồ hoạ như checkGraphics, sắp theo at], picked: [{kind, type, why, at(giây)}], candidates: số ứng viên}.
 */
export function pickMotion({ words, dropped = new Set(), lang = 'vi', names = [], seconds = null, max = null, taken = [], types = null }) {
  const L = lang === 'en' ? 'en' : 'vi';
  // types: loại đồ hoạ kiểu edit cho phép (allowedTypes); kiểu cấm loại nào thì motion không chèn loại đó
  const okType = (c) => !Array.isArray(types) || types.includes(c.g.type);
  // chữ "không chắc" (whisper nghe lại/lặp vòng) không bao giờ lên đồ hoạ
  const usable = (k) => k >= 0 && k < words.length && !dropped.has(words[k].i ?? k) && !words[k].unsure;
  const cands = [
    ...numberCandidates(words, { lang: L, usable }),
    ...listCandidates(words, { lang: L, usable }),
    ...nameCandidates(words, { lang: L, usable, names }),
    ...keywordCandidates(words, { lang: L, usable }),
  ].filter(okType);
  const kept = words.filter((w, k) => usable(k));
  const talk = seconds ?? (kept.length ? kept[kept.length - 1].e - kept[0].s : 0);
  const want = Math.min(max ?? motionTarget(talk), MOTION_MAX);
  // khoảng chiếm chỗ (giây nguồn): từ chữ đầu tới chữ cuối + giữ thêm, tối thiểu MIN_GRAPHIC
  const span = (at, until) => { const a = words[at].s; return [a, Math.max(words[until].e + HOLD, a + MIN_GRAPHIC)]; };
  const busy = taken.filter((g) => words[g.at] && words[g.until]).map((g) => ({ big: BIG.has(g.type), r: span(g.at, g.until) }));
  const clash = (c) => { const r = span(c.at, c.until); return busy.some((b) => r[0] < b.r[1] + GAP && b.r[0] < r[1] + GAP); };
  const picked = []; const seenKinds = new Map();
  const pool = [...cands];
  while (picked.length < want && pool.length) {
    // điểm = điểm loại + thưởng đa dạng (loại chưa có) − phạt loại đã có nhiều; hoà thì chọn cái sớm hơn
    let best = -1; let bestScore = -Infinity;
    pool.forEach((c, j) => {
      if (clash(c)) return;
      const sc = c.score + (seenKinds.has(c.kind) ? -1.5 * seenKinds.get(c.kind) : 2);
      if (sc > bestScore + 1e-9 || (Math.abs(sc - bestScore) < 1e-9 && c.at < pool[best].at)) { best = j; bestScore = sc; }
    });
    if (best < 0) break;
    const c = pool.splice(best, 1)[0];
    for (let j = pool.length - 1; j >= 0; j--) if (pool[j].key === c.key) pool.splice(j, 1);
    picked.push(c); busy.push({ big: BIG.has(c.g.type), r: span(c.at, c.until) });
    seenKinds.set(c.kind, (seenKinds.get(c.kind) || 0) + 1);
  }
  picked.sort((a, b) => a.at - b.at);
  return {
    items: picked.map((c) => ({ ...c.g, data: { ...c.g.data, src: 'motion' } })),
    picked: picked.map((c) => ({ kind: c.kind, type: c.g.type, why: c.why, at: +words[c.at].s.toFixed(2) })),
    candidates: cands.length,
  };
}
