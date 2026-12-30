// Full-screen work surfaces: questions, cards, lessons, vocabulary check, answer sheet.
import { $, esc, rich, lit, fill, gapify, hush, sentences, mmss, toast, ICON, speak, tell, keep, quiet, canSpeak, around } from './ui.js';
import * as E from './engine.js';
import { prefs } from './store.js';
import * as T from './tags.js';
import * as kart from './kart.js';
const L = 'ABCDE', root = () => $('#run');
let onKey = null, cleanup = null, closing = null;
addEventListener('keydown', e => { if (onKey && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) onKey(e); });
addEventListener('popstate', () => { if (closing) shut(); });
export function open({ progress = true, onClose, wide, cls = '' } = {}) {
  const r = root(); r.hidden = false; r.className = cls; $('#app').inert = true; hush(); quiet();
  r.innerHTML = `<header><button class="x" id="x" aria-label="Kapat">${ICON.close}</button>${progress ? '<div class="p"><i style="width:0"></i></div>' : '<div style="flex:1"></div>'}<span class="clock" id="clock"></span></header><div id="body" tabindex="-1"><div class="wrap${wide ? ' wide' : ''}" id="w"></div></div><div id="foot"><div id="f"></div></div>`;
  history.pushState({ run: 1 }, ''); closing = onClose || (() => { });
  $('#x').onclick = () => history.back();
}
function shut() { quiet(); const f = closing; closing = null; onKey = null; cleanup?.(); cleanup = null; root().hidden = true; root().innerHTML = ''; $('#app').inert = false; f(); }
export const close = () => history.back();
export const wire = ({ keys, clean, end }) => { if (keys) onKey = keys; if (clean) cleanup = clean; if (end) closing = end; }; // for work surfaces that live in other modules
export const setP = x => { const i = $('#run header .p i'); if (i) i.style.width = 100 * x + '%'; };
export const top = () => { quiet(); $('#body').scrollTo({ top: 0, behavior: 'instant' }); // a new page, so the old one stops talking
  $('#body').focus({ preventScroll: true }); };

// ---------- questions ----------
const passage = P => `<div class="pass box" lang="en">${P.title ? `<h3>${esc(P.title)}</h3>` : ''}<div id="pt">${gapify(rich(P.text)).replace(/\n/g, '<br>')}</div><button class="text big" type="button" aria-expanded="false">Metnin tamamını aç</button></div>`;
document.addEventListener('click', e => { const b = e.target.closest?.('.pass .big'); if (!b) return; const o = b.parentNode.classList.toggle('open'); b.textContent = o ? 'Metni küçült' : 'Metnin tamamını aç'; b.setAttribute('aria-expanded', o); });
const options = (q, order, on) => `<div class="opts" role="group" aria-label="Şıklar">${order.map((o, k) => `<button class="opt${on === o ? ' on' : ''}" data-o="${o}" id="o${k}" aria-pressed="${on === o}"><i>${L[k]}</i><span lang="en">${rich(q.opts[o])}</span></button>`).join('')}</div>`;
const orderOf = (q, seed) => q.sec === 'bozan' ? [0, 1, 2, 3, 4] : E.shuffle([0, 1, 2, 3, 4], E.hash(q.id) + seed);
const wordsIn = q => (q.stem || '').split(/\s+/).length + q.opts.join(' ').split(/\s+/).length;
function insert(q, o, P) { // show the chosen option inside the gap
  const t = o == null ? null : q.opts[o]; if (q.sec === 'bozan' || q.sec === 'okuma') return;
  if (q.gap && P) { $('#pt').innerHTML = fill(P.text, t, q.gap).replace(/\n/g, '<br>'); $('#pt ins')?.scrollIntoView({ block: 'nearest' }); }
  else if (/-{3,}/.test(q.stem) && $('#stem')) $('#stem').innerHTML = fill(q.stem, t);
}
const WHY = [['kelime', 'Kelimeyi bilmiyordum'], ['kural', 'Kuralı bilmiyordum'], ['mantik', 'Bağlantıyı kaçırdım'], ['iki', 'İki şıkta kaldım'], ['dikkat', 'Dikkatsizlik']];
export const WHYS = Object.fromEntries(WHY);
// items: question objects; feedback: show the explanation after each; record(answer) stores the event
// timed: a countdown from the exam pace of each type, or 'all' for one clock over the whole set; twin: which earlier mistake a question answers for; result: the page at the end, as a function of the answers
export function questions({ items, passages, feedback, ctx, seed, record, why, hint, often, tap, done, review, timed, twin = {}, result, total = items.length, offset = 0 }) {
  let i = 0, t0, iv, sel = null, shown = false, proof, order; const res = [], purse = timed === 'all' && items.reduce((a, q) => a + E.SEC[q.sec].sec, 0);
  open({ onClose: () => done(res, false) }); cleanup = () => clearInterval(iv);
  const clock = () => { if (shown || !t0) return; const s = (Date.now() - t0) / 1000, c = $('#clock'); if (!timed) return void (c.textContent = mmss(s)); const left = purse ? purse - res.reduce((a, r) => a + r.ms, 0) / 1000 - s : E.SEC[items[i].sec].sec - s; c.textContent = left >= 0 ? mmss(left) : '+' + mmss(-left); c.classList.toggle('late', left < 0); };
  iv = setInterval(clock, 500);
  const draw = () => {
    const q = items[i]; if (!q) return finish(); sel = null; shown = false; proof = undefined; t0 = Date.now(); setP((offset + i) / total);
    const P = q.pass && passages[q.pass]; order = orderOf(q, seed);
    $('#w').className = 'wrap' + (P ? ' two' : '');
    $('#w').innerHTML = `${P ? passage(P) : ''}<div><p class="small soft">${esc(E.SEC[q.sec].name)} · ${offset + i + 1} / ${total}</p>${q.stem ? `<p class="stem" lang="en" id="stem">${gapify(rich(q.stem))}</p>` : `<p class="stem">(${q.gap}) numaralı boşluk</p>`}${options(q, order)}<div id="fb"></div></div>`;
    $('#f').innerHTML = `<p class="ask">Önce şıkkı seç, sonra ne kadar emin olduğunu söyle.</p>`;
    $('#w').querySelectorAll('.opt').forEach(b => b.onclick = () => choose(b)); top();
    if (timed) clock(); if (q.gap) insert(q, null, P);
    if (review) { // look back at an exam: everything is already answered
      shown = true; const o = review[q.id]; explain(q, o); $('#fb').innerHTML = `<div class="fb"><h2>${o === q.ans ? 'Doğru yaptın, ama emin değildin.' : o < 0 || o === undefined ? 'Boş bırakmıştın.' : 'Yanlış yapmıştın.'}</h2>${behind(q, o, `<p>${rich(q.why)}</p>`)}</div>`;
      guess(q, o); ready(q);
    }
  };
  // answered: the text is no longer a test, so every word in it may be looked up
  const ready = q => { $('#f').innerHTML = `${tap ? '<div id="gl" aria-live="polite"><p class="ask">Bilmediğin kelimeye dokun, Türkçesini gör.</p></div>' : ''}<button class="go" id="nx">Devam</button>`; $('#nx').onclick = () => { $('#w').onclick = null; i++; draw(); }; tap?.($('#w'), $('#gl'), q.pass); };
  const choose = b => {
    if (shown) return; const q = items[i], first = !sel; sel = b; $('#w').querySelectorAll('.opt').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    insert(q, +b.dataset.o, passages[q.pass]);
    if (first) feedback && q.sec === 'okuma' && /detail|infer/.test(q.skill) && q.clue?.length ? askProof(q) : askSure();
  };
  const askSure = () => { $('#f').innerHTML = `<p class="ask">Bu cevaptan emin misin? Dürüst ol, tahminler bilgi sayılmaz.</p><button class="alt" id="c0">Salladım</button><button class="alt" id="c1">Kararsızım</button><button class="go" id="c2">Eminim</button>`; [0, 1, 2].forEach(c => $('#c' + c).onclick = () => commit(c)); };
  const askProof = q => { // successful readers go back to one sentence; make that a habit
    $('#f').innerHTML = `<p class="ask">Metinde hangi cümle bunu kanıtlıyor? O cümleye dokun.</p><button class="alt" id="np">Kanıt bulamadım</button>`; $('#np').onclick = () => { proof = false; askSure(); };
    $('#pt').innerHTML = passages[q.pass].text.split(/(\n+)/).map((t, k) => k % 2 ? t.replace(/\n/g, '<br>') : sentences(t).map(x => `<span class="sn" role="button" tabindex="0">${rich(x)}</span>`).join(' ')).join(''); $('#pt').closest('.pass').scrollIntoView({ block: 'nearest' });
    $('#pt').querySelectorAll('.sn').forEach(x => { const pick = () => { if (shown) return; $('#pt').querySelectorAll('.sn').forEach(y => y.classList.toggle('on', y === x)); proof = q.clue.some(c => x.textContent.includes(plain(c)) || plain(c).includes(x.textContent)); if (!$('#c2')) askSure(); }; x.onclick = pick; x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); pick(); } }; });
  };
  const plain = c => c.replace(/\[\[|\]\]/g, '');
  const commit = conf => {
    const q = items[i], o = +sel.dataset.o, ok = o === q.ans;
    const a = { item: q.id, skill: q.skill, sec: q.sec, ok, conf, ...(twin[q.id] && twin[q.id] !== q.id && { twin: twin[q.id] }), ms: Math.min(Date.now() - t0, 6e5), choice: o, ctx, words: wordsIn(q), ...(q.f ? { f: q.f } : {}), ...(proof === undefined ? {} : { ev: proof }) }; res.push(a); record(a);
    if (!feedback) { i++; return draw(); }
    shown = true; explain(q, o);
    const back = timed ? 'Aynı beceriden başka bir soru gelecek.' : 'Tekrar gelecek.', head = ok ? (conf === 2 ? twin[q.id] ? 'Doğru. Önceki yanlışını düzelttin.' : 'Doğru.' : conf === 1 ? 'Doğru, ama emin değildin. ' + back : 'Şansla doğru, bilgi saymıyorum. ' + back) : conf === 2 ? 'Yanlış. Emindin, yani burada yanlış bir bilgi var.' : 'Yanlış.';
    $('#fb').innerHTML = `<div class="fb"><h2>${head}</h2>${proof === undefined ? '' : `<p class="soft">${proof ? 'Kanıt cümlesini de buldun.' : 'Kanıt cümlesini metinde işaretledim.'}</p>`}${behind(q, o, `<p>${rich(q.why)}</p>${timed && !purse ? `<p class="soft small">Süren ${mmss(a.ms / 1000)}, hedef ${mmss(E.SEC[q.sec].sec)}.</p>` : ''}${ok || !hint ? '' : hint(q)}${ok || !why ? '' : `<p class="soft small">Neden kaçtı?</p><div class="chips">${WHY.map(([k, t]) => `<button class="chip" data-w="${k}" aria-pressed="false">${t}</button>`).join('')}</div>`}`)}</div>`; guess(q, o);
    $('#fb').querySelectorAll('[data-w]').forEach(b => b.onclick = () => { why(q.id, b.dataset.w); $('#fb').querySelectorAll('[data-w]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    ready(q); const pin = $('.pass.box'); $('#fb').style.scrollMarginTop = pin && getComputedStyle(pin).position === 'sticky' && !matchMedia('(min-width:60rem)').matches ? pin.offsetHeight + 'px' : ''; $('#fb').scrollIntoView({ block: q.pass ? 'start' : 'nearest', behavior: 'smooth' });
  };
  // a wrong option of a labelled type: the learner names the fault first, then the explanation opens
  const behind = (q, o, rest) => !T.askable(q, o) ? rest : `<div id="gs" aria-live="polite">${pair(q, o)}<p><strong>${T.groupOf(q).ask}</strong> <span class="soft">Tahmin et, açıklama açılsın.</span></p><div class="chips" role="group" aria-label="${T.groupOf(q).ask}">${T.offer(q, o).map(([c, t]) => `<button class="chip" data-c="${c}">${t}</button>`).join('')}<button class="chip" data-c="">Bilmiyorum</button></div></div><div id="rest" class="fb" hidden>${rest}</div>`;
  // the two sentences to compare stand together, because on a phone the chosen option is already out of sight
  const pair = (q, o) => { const l = q.skill === 't-entr' ? 'tr' : 'en', two = /ceviri|yakin/.test(q.sec); return `<div class="pair"><p lang="${l}"><b aria-label="Senin şıkkın">✕</b><span>${rich(q.opts[o])}</span></p>${two ? `<p lang="${l}"><b aria-label="Doğru şık">✓</b><span>${rich(q.opts[q.ans])}</span></p>` : ''}</div>`; };
  const guess = (q, o) => $('#fb').querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
    const c = b.dataset.c, all = T.codes(q, o), name = T.nameOf(q, o), hit = c && all.includes(c), again = often?.(q, o), much = again && again.n > 3 && again.n >= again.of / 4;
    $('#gs').innerHTML = `<p tabindex="-1"><strong>${!c ? `${name}.` : c === all[0] ? `Evet, ${low(name)}.` : hit ? `Bu da olur. Asıl kusur: ${low(name)}.` : `Hayır, ${low(name)}.`}</strong> ${esc(q.trap[o])}</p>${much ? `<p class="soft small">Son ${again.of} yanlışında bu ${again.n}. kez oluyor. Bunu öğreten yer: ${again.at}.</p>` : ''}`;
    $('#rest').hidden = false; note($('#w .opt.wrong'), q, o); $('#gs p').focus({ preventScroll: true });
  });
  const low = t => t[0].toLocaleLowerCase('tr') + t.slice(1);
  const note = (el, q, k) => el?.querySelector('span[lang=en]').insertAdjacentHTML('beforeend', `<small lang="tr">${T.nameOf(q, k) ? `<b>${T.nameOf(q, k)}.</b> ` : ''}${esc(q.trap[k])}</small>`);
  const explain = (q, o) => {
    $('#w').querySelectorAll('.opt').forEach(b => { const k = +b.dataset.o; b.classList.remove('on'); if (k === q.ans) b.classList.add('right'); else if (k === o) b.classList.add('wrong'); else b.style.opacity = .75; if (q.trap?.[k] && k !== q.ans && !(k === o && T.askable(q, o))) note(b, q, k); const d = document.createElement('div'); d.className = b.className; d.style.opacity = b.style.opacity; d.append(...b.childNodes); if (k === q.ans || k === o) d.setAttribute('aria-label', k === q.ans ? 'Doğru şık' : 'Senin seçtiğin, yanlış'), d.setAttribute('role', 'group'); b.replaceWith(d); /* a disabled button swallows taps on its words */ });
    const st = $('#stem'), P = q.pass && passages[q.pass];
    if (q.sec === 'bozan') st.innerHTML = lit(q.stem, q.clue).replace(new RegExp(`(\\(${q.opts[q.ans]}\\)[\\s\\S]*?)(?=\\((?:I|II|III|IV|V)\\)|$)`), '<del>$1</del>');
    else if (q.gap) { insert(q, q.ans, P); mark($('#pt'), q.clue); }
    else { if (st) { st.innerHTML = /-{3,}/.test(q.stem) && q.sec !== 'okuma' ? fill(q.stem, q.opts[q.ans]) : rich(q.stem); mark(st, q.clue); } if (P) { $('#pt').innerHTML = rich(P.text).replace(/\n/g, '<br>'); mark($('#pt'), q.clue); $('#pt mark')?.scrollIntoView({ block: 'nearest' }); } }
  };
  const mark = (el, clue = []) => { const x = document.createElement('i'); let h = el.innerHTML; for (const c of clue) { x.innerHTML = rich(c); const k = x.innerHTML; /* same quote marks as the page */ if (h.includes(k)) h = h.replace(k, () => '<mark>' + k + '</mark>'); } el.innerHTML = h; };
  const finish = () => {
    clearInterval(iv); closing = () => done(res, true); if (!result || !res.length) return close();
    shown = true; setP(1); $('#clock').textContent = ''; $('#w').className = 'wrap'; $('#w').innerHTML = result(res, !!purse);
    $('#f').innerHTML = '<button class="go" id="nx">Bitir</button>'; $('#nx').onclick = close; top();
  };
  onKey = e => {
    if (shown) { if (e.key === 'Enter' || e.key === ' ') { if (e.target.closest('#gl button')) return; e.preventDefault(); $('#nx')?.click(); } else if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); $('#gl')?.step?.(e.key === 'ArrowRight' ? 1 : -1); } return; }
    const k = L.indexOf(e.key.toUpperCase()); if (k >= 0) { $('#o' + k)?.click(); return; }
    if ($('#c2') && '123'.includes(e.key)) commit(+e.key - 1); else if ($('#c2') && e.key === 'Enter') { e.preventDefault(); commit(2); }
  };
  draw();
}

// ---------- full exam: free navigation, flags and a review window, like the real e-YDS screen ----------
export function exam({ id, items, passages, done, minutes = 180 }) {
  const K = 'yuz.exam.' + id, LIM = minutes * 60e3, d = prefs.get(K) || { i: 0, a: {}, m: [], t: {}, f: {}, used: 0 }; let last = Date.now(), iv, list = false, out = false;
  const tick = () => { const n = Date.now(), x = Math.min(n - last, 5000); last = n; d.used += x; const q = items[d.i]; if (q && !list) d.t[q.id] = (d.t[q.id] || 0) + x; };
  const save = () => { tick(); prefs.set(K, d); };
  open({ onClose: () => { save(); done(out ? d : null); } }); cleanup = () => clearInterval(iv);
  const draw = () => {
    save(); d.i = Math.max(0, Math.min(items.length - 1, d.i)); const q = items[d.i], P = q.pass && passages[q.pass], order = orderOf(q, 29); list = false; setP(Object.keys(d.a).length / items.length);
    $('#w').className = 'wrap' + (P ? ' two' : ''); $('#w').innerHTML = `${P ? passage(P) : ''}<div><p class="small soft">Soru ${d.i + 1}</p>${q.stem ? `<p class="stem" lang="en" id="stem">${gapify(rich(q.stem))}</p>` : `<p class="stem">(${q.gap}) numaralı boşluk</p>`}${options(q, order, d.a[q.id])}</div>`;
    if (q.gap || d.a[q.id] !== undefined) insert(q, d.a[q.id], P);
    $('#w').querySelectorAll('.opt').forEach(b => b.onclick = () => { const o = +b.dataset.o; if (d.a[q.id] === o) delete d.a[q.id]; else { d.a[q.id] = o; d.f[q.id] ??= o; } $('#w').querySelectorAll('.opt').forEach(x => { const y = +x.dataset.o === d.a[q.id]; x.classList.toggle('on', y); x.setAttribute('aria-pressed', y); }); insert(q, d.a[q.id], P); setP(Object.keys(d.a).length / items.length); save(); });
    foot(q); top();
  };
  const foot = q => { const m = d.m.includes(q.id); $('#f').innerHTML = `<button class="alt" id="pv" ${d.i ? '' : 'disabled'}>Geri</button><button class="alt" id="mk" aria-pressed="${m}">${m ? 'İşaretli' : 'İşaretle'}</button><button class="alt" id="ls">Liste</button><button class="go" id="nx">${d.i === items.length - 1 ? 'Listeye git' : 'İleri'}</button>`; $('#pv').onclick = () => { save(); d.i--; draw(); }; $('#nx').onclick = () => { save(); if (d.i === items.length - 1) return show(); d.i++; draw(); }; $('#ls').onclick = show; $('#mk').onclick = () => { d.m = m ? d.m.filter(x => x !== q.id) : [...d.m, q.id]; save(); foot(q); }; };
  const show = () => {
    save(); list = true; const n = Object.keys(d.a).length, bl = items.length - n;
    $('#w').className = 'wrap'; $('#w').innerHTML = `<h1>Soru listesi</h1><p class="soft" style="margin:.5rem 0 1rem">${n} cevaplı, ${bl} boş, ${d.m.length} işaretli. Cevaplı soru başına ortalama ${n ? Math.round(d.used / 1000 / n) : 0} saniye.</p><div class="nav">${items.map((q, k) => `<button data-k="${k}" class="${d.a[q.id] !== undefined ? 'y' : ''}${d.m.includes(q.id) ? ' f' : ''}" aria-label="Soru ${k + 1}${d.a[q.id] !== undefined ? ', cevaplı' : ', boş'}${d.m.includes(q.id) ? ', işaretli' : ''}">${k + 1}</button>`).join('')}</div><p class="note" style="margin-top:1.2rem">İşaretli bıraktığın sorular "emin değildim" diye kaydedilir. Yanlış cevap puan götürmez, boş bırakma.</p>`;
    $('#w').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { d.i = +b.dataset.k; draw(); });
    $('#f').innerHTML = `<button class="alt" id="bk">Soruya dön</button><button class="go" id="fi">Sınavı tamamla</button>`; $('#bk').onclick = draw;
    $('#fi').onclick = () => { const b = $('#fi'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = bl ? `${bl} boş var, yine de bitir` : 'Eminim, bitir'; return; } out = true; close(); }; top();
  };
  iv = setInterval(() => { tick(); const c = minutes === 180 && CHECK.find(x => x[1] * 6e4 > d.used), e = $('#clock'); e.textContent = mmss((LIM - d.used) / 1000); e.title = c ? `${c[1]}. dakikada ${c[0]}. soru` : ''; if (d.used >= LIM && !out) { out = true; toast('Süre doldu.'); close(); } }, 1000);
  onKey = e => { if (list) return; const k = L.indexOf(e.key.toUpperCase()); if (k >= 0) $('#o' + k)?.click(); else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); $('#nx').click(); } else if (e.key === 'ArrowLeft') $('#pv').click(); };
  draw();
}

// ---------- word cards: every review is a checked test, never "I think I knew it" ----------
// which word comes next is decided in kart.js. early: words asked before their day, where a right answer proves little
// end: called once, when the round is over or left, before the last page; it stores the round and says what that page may tell. done: the surface is gone
export function cards({ queue, fresh, maxMiss, words, boxes, record, early = () => false, owe = () => 0, end, done }) {
  const all = Object.values(words), R = kart.round({ queue, fresh, maxMiss }), noun = kart.NOUN[[...queue, ...fresh].every(w => words[w].g) ? 'kalip' : 'kelime']; let cur, step = 'ask', right, now, t0 = 0, sum, paged = false;
  const settle = whole => sum ||= { n: R.n, k: R.list.length, whole, ...end({ n: R.n, k: R.list.length, whole }) };
  open({ onClose: () => done({ ...settle(false), paged, noun: noun[0] }) });
  $('#run header .p').outerHTML = '<div class="strip sira" id="sp" role="img"></div>';
  const strip = hot => { const r = R.row; $('#sp').innerHTML = Array.from({ length: kart.ROW }, (_, i) => `<i class="${r[i] ? r[i].fixed ? 'r' : 'y' : ''}${hot && i === r.length - 1 ? ' now' : ''}"></i>`).join(''); $('#sp').setAttribute('aria-label', `Bu sırada ${r.length} / ${kart.ROW} ${noun[0]} tamam`); };
  // the last step to "öğrendin" is taken in a sentence the learner has never seen
  const fresh2 = w => !!w.ex2 && (boxes(w.w) || 0) >= 2;
  const isGap = w => w.d && (/^(edatlı yapı|bağlaç|kelime eşi)$/.test(w.pos) || (boxes(w.w) || 0) >= 2 || R.pend(w.w) === 1); // a word added from a text has no wrong options of its own
  const others = (w, seed) => { const ok = all.filter(x => x.w !== w.w && !x.syn.some(y => w.syn.includes(y) || y === w.w) && !w.syn.includes(x.w) && !x.tr.split(/[,;] ?/).some(t => w.tr.includes(t))), same = ok.filter(x => x.pos === w.pos); return E.shuffle(same.length > 8 ? same : ok, seed).slice(0, 3); };
  const draw = () => {
    if (R.stop()) return pause();
    cur = R.next(); if (!cur) return finish(true);
    step = 'ask'; strip(); $('#clock').textContent = 1 + R.left();
    const w = words[cur], g = isGap(w), sd = E.hash(cur) + R.n, F = now = around(w, fresh2(w)), [a, , c] = F;
    const opts = E.shuffle(g ? [[w.form, 1], ...w.d.map(x => [x, 0])] : [[w.tr, 1], ...others(w, sd).map(x => [x.tr, 0])], sd); right = opts.findIndex(o => o[1]);
    $('#w').innerHTML = `<div class="word">${g ? `<p class="stem ex" lang="en" id="ex">${F[0]}<b>____</b>${F[2]}</p>${w.pos === 'kelime eşi' ? `<p class="soft small">${esc(w.tr)}</p>` : ''}` : `<p class="soft small">${esc(w.pos)}</p><p class="w" lang="en">${esc(w.w)}</p>${w.ex ? `<p class="ex" lang="en">${a}<b>${esc(w.form)}</b>${c}</p>` : ''}`}<div class="opts">${opts.map((o, k) => `<button class="opt" id="o${k}" data-k="${k}"><i>${L[k]}</i><span lang="${g ? 'en' : 'tr'}">${esc(o[0])}</span></button>`).join('')}</div><div id="bk" aria-live="polite"></div></div>`;
    t0 = Date.now(); $('#f').innerHTML = `<button class="alt" id="dk">Bilmiyorum</button>`; $('#dk').onclick = () => answer(-1);
    $('#w').querySelectorAll('.opt').forEach(b => b.onclick = () => answer(+b.dataset.k)); top();
  };
  const answer = k => {
    if (step !== 'ask') return; step = 'back'; const w = words[cur], ok = k === right, other = fresh2(w), r = R.answer(ok, { quick: Date.now() - t0 < ($('#ex') ? 11e3 : 7e3), box: early(cur) ? 0 : boxes(cur) });
    $('#w').querySelectorAll('.opt').forEach((b, j) => { b.disabled = true; if (j === right) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); else b.hidden = true; });
    const [a, m, c] = now, say = { yanlis: 'Birazdan yeniden gelecek. İki kez doğru yapınca tamam olur.', yari: 'Bir kez daha doğru yaparsan tamam.', duzeldi: 'Önce yanılmıştın, sonra iki kez doğru yaptın. Tamam.', ogrendi: `${other ? 'Örneğinden başka bir cümlede tanıdın. ' : ''}Bu ${noun[1]} öğrendin.` }[r.s]; if ($('#ex')) $('#ex').innerHTML = `${a}<b>${m}</b>${c}`;
    $('#bk').innerHTML = `<p class="tr"><span lang="en">${esc(w.w)}</span> = ${esc(w.tr)}</p><p lang="en" class="soft" style="margin-top:.4rem">${esc(w.syn.join(', '))}</p>${w.col ? `<p class="soft" lang="en" style="margin-top:.2rem">${esc(w.col)}</p>` : ''}${w.alt?.length ? `<p class="soft" style="margin-top:.2rem">Bunlarla da olur: <span lang="en">${esc(w.alt.join(', '))}</span></p>` : ''}${say ? `<p class="step">${say}</p>` : ''}${canSpeak ? `<button class="text" id="sy" aria-label="Dinle">${ICON.say}</button>` : ''}`;
    if ($('#sy')) $('#sy').onclick = e => { e.stopPropagation(); speak('«' + w.w + '»'); };
    if (r.g !== undefined) record(cur, r.g); strip(!/yanlis|yari/.test(r.s));
    $('#f').innerHTML = `<button class="go" id="nx">Devam</button>`; $('#nx').onclick = draw; $('#nx').scrollIntoView({ block: 'nearest' });
  };
  const calm = f => { const at = performance.now(); return () => { if (performance.now() - at > 400) f(); }; }; // the second tap of a hurried "Devam" must not leave the round or skip the page
  const pause = () => {
    step = 'dur'; const row = R.row, left = R.left(); R.pass(); strip(); $('#clock').textContent = '';
    $('#w').innerHTML = kart.stopView({ row, total: R.list.length, left, owe: Math.min(left, owe(R.n)), W: words, noun });
    $('#f').innerHTML = `<button class="alt" id="br">Burada bırak</button><button class="go" id="nx">Devam</button>`; $('#br').onclick = calm(() => finish(false)); $('#nx').onclick = calm(draw); top();
  };
  const finish = whole => {
    if (step === 'son') return; step = 'son'; const s = settle(whole); if (R.list.length < 5) return close(); // too short for a page of its own
    paged = true; $('#sp').innerHTML = ''; $('#sp').removeAttribute('role'); $('#sp').removeAttribute('aria-label'); $('#clock').textContent = '';
    $('#w').innerHTML = kart.endView({ list: R.list, n: R.n, day: s.day, early: !whole, owe: whole ? 0 : owe(R.n), back: s.back, W: words, noun });
    $('#f').innerHTML = `<button class="go" id="nx">Bitir</button>`; $('#nx').onclick = calm(close); top();
  };
  onKey = e => { const k = L.indexOf(e.key.toUpperCase()); if (step === 'ask') { if (k >= 0) $('#o' + k)?.click(); else if (e.key === ' ' || e.key === '0') { e.preventDefault(); answer(-1); } } else if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('#br')) { e.preventDefault(); $('#nx')?.click(); } };
  draw();
}

// ---------- vocabulary check: real and invented words ----------
export function vocabCheck({ list, done }) {
  let i = 0; const yes = []; let complete = false;
  open({ onClose: () => done(complete ? yes : null) });
  const draw = () => {
    if (i >= list.length) { complete = true; return close(); }
    setP(i / list.length); $('#clock').textContent = i + 1 + '/' + list.length;
    $('#w').innerHTML = `<div class="word"><p class="soft">Bu kelimenin anlamını biliyor musun?</p><p class="w" lang="en" style="margin-top:1rem">${esc(list[i].w)}</p><p class="soft small" style="margin-top:2rem">Listede uydurma kelimeler de var. Sadece anlamını söyleyebiliyorsan "Biliyorum" de.</p></div>`;
  };
  $('#f').innerHTML = `<button class="alt" id="no">Bilmiyorum</button><button class="go" id="ye">Biliyorum</button>`;
  const say = y => { if (y) yes.push(list[i].w); i++; draw(); };
  $('#no').onclick = () => say(false); $('#ye').onclick = () => say(true);
  onKey = e => { if (e.key === 'ArrowLeft' || e.key === '1') say(false); if (e.key === 'ArrowRight' || e.key === '2') say(true); };
  draw();
}

// ---------- narrated lessons ----------
export function lesson({ les, done }) {
  let i = 0, stop = () => { }, can = canSpeak || les.scenes.some(s => s.a), on = prefs.get('yuz.voice') !== false && can, ended = false, tm;
  open({ onClose: () => { stop(); clearTimeout(tm); done(ended); } }); cleanup = () => { stop(); clearTimeout(tm); };
  const S = les.scenes, parts = s => {
    let h = s.big ? `<h1>${rich(s.big)}</h1>` : '';
    if (s.en) h += `<p class="en" lang="en">${lit(s.en, s.hl)}</p>`;
    if (s.opts) h += `<div class="opts" style="margin:0">${s.opts.map((o, k) => s.quiz !== undefined ? `<button class="opt" data-k="${k}"><i>${L[k]}</i><span lang="en">${rich(o)}</span></button>` : `<div class="opt${s.pick === k ? ' right' : s.cut?.includes(k) ? ' cut' : ''}"><i>${L[k]}</i><span lang="en">${rich(o)}</span></div>`).join('')}</div>`;
    if (s.list) h += `<${s.ordered ? 'ol' : 'ul'}>${s.list.map(x => `<li>${rich(x).replace(/«(.+?)»/g, '<i lang="en">$1</i>')}</li>`).join('')}</${s.ordered ? 'ol' : 'ul'}>`;
    return h + `<p class="cap" id="cap">${esc(s.say).replace(/«(.+?)»/g, '<i lang="en">$1</i>')}</p>`;
  };
  const foot = () => { $('#f').innerHTML = `<button class="alt" id="bk" ${i ? '' : 'disabled'}>Geri</button><button class="alt" id="vo" aria-pressed="${on}">${on ? 'Sesi kapat' : 'Sesli anlat'}</button><button class="go" id="nx">${i === S.length - 1 ? 'Bitir' : 'İleri'}</button>`; if (!can) $('#vo').remove(); $('#bk').onclick = () => go(i - 1); $('#nx').onclick = () => go(i + 1); if ($('#vo')) $('#vo').onclick = () => { on = !on; prefs.set('yuz.voice', on); stop(); foot(); if (on) voice(); }; };
  let kept = false; // the whole lesson is stored the first time it is heard, from the scene on screen onwards
  const voice = () => { if (!kept) { kept = true; keep(...[...S.slice(i), ...S.slice(0, i)].flatMap(s => [s.a, s.b])); } stop = tell(S[i].say, S[i].a, { done: ok => { if (ok && on && S[i].quiz === undefined && i < S.length - 1) tm = setTimeout(() => go(i + 1), 900); } }); };
  const go = k => {
    clearTimeout(tm); stop(); if (k >= S.length) { ended = true; return close(); } i = Math.max(0, k); setP((i + 1) / S.length); $('#clock').textContent = i + 1 + '/' + S.length;
    $('#w').innerHTML = `<div class="scene">${parts(S[i])}</div>`; foot(); top();
    $('#w').querySelectorAll('button.opt').forEach(b => b.onclick = () => { stop(); $('#w').querySelectorAll('button.opt').forEach(x => { x.disabled = true; if (+x.dataset.k === S[i].quiz) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); }); $('#cap').textContent = S[i].after || ''; if (on && S[i].after) stop = tell(S[i].after, S[i].b); });
    if (on) voice();
  };
  onKey = e => { if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(i + 1); } if (e.key === 'ArrowLeft') go(i - 1); };
  go(0);
}

// ---------- answer sheet for a full exam ----------
export const CHECK = [[16, 15], [26, 30], [36, 45], [42, 55], [62, 110], [80, 155]];
export function sheet({ mock, done }) {
  const K = 'yuz.sheet.' + mock.id, d = prefs.get(K) || { a: '-'.repeat(80), m: [], used: 0 }; let last = Date.now(), run = true, iv, finished = false;
  const save = () => { const n = Date.now(); if (run) d.used += n - last; last = n; prefs.set(K, d); };
  open({ onClose: () => { save(); done(finished ? d : null); } }); cleanup = () => clearInterval(iv);
  $('#w').className = 'wrap two'; $('#w').style.display = 'block';
  $('#w').innerHTML = `<p class="note">${mock.how}</p><div class="optik">${E.SECTIONS.map(s => `<h3>${esc(s.name)} · ${s.from}–${s.from + s.n - 1}</h3>` + Array.from({ length: s.n }, (_, k) => { const q = s.from + k; return `<div role="group" aria-label="Soru ${q}"><span>${q}</span>${[...L].map(c => `<button data-q="${q}" data-c="${c}" aria-label="${q} ${c}" aria-pressed="${d.a[q - 1] === c}"><i>${c}</i></button>`).join('')}<button class="q" data-q="${q}" data-c="?" aria-label="${q} emin değilim" aria-pressed="${d.m.includes(q)}"><i>?</i></button></div>`; }).join('')).join('')}</div>`;
  $('#w').onclick = e => { const b = e.target.closest('button[data-q]'); if (!b) return; const q = +b.dataset.q, c = b.dataset.c;
    if (c === '?') { d.m = d.m.includes(q) ? d.m.filter(x => x !== q) : [...d.m, q]; b.setAttribute('aria-pressed', d.m.includes(q)); }
    else { const v = d.a[q - 1] === c ? '-' : c; d.a = d.a.slice(0, q - 1) + v + d.a.slice(q); b.parentNode.querySelectorAll('[data-c]:not(.q)').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === v)); }
    save(); foot(); };
  const foot = () => { const n = 80 - [...d.a].filter(c => c === '-').length, min = d.used / 6e4, c = CHECK.find(x => x[1] > min); $('#f').innerHTML = `<p class="ask">${n} / 80 işaretli${c ? ` · ${mmss(c[1] * 60).replace(/:00$/, '')}. dakikada ${c[0]}. soruyu bitirmiş ol` : ''}</p><button class="alt" id="ps">${run ? 'Duraklat' : 'Devam et'}</button><button class="go" id="fi">Bitir ve ölç</button>`; $('#ps').onclick = () => { save(); run = !run; foot(); }; $('#fi').onclick = () => { if (n < 80 && !$('#fi').dataset.sure) { $('#fi').dataset.sure = 1; $('#fi').textContent = `${80 - n} boş var, yine de bitir`; return; } finished = true; close(); }; };
  iv = setInterval(() => { const n = Date.now(); if (run) d.used += n - last; last = n; $('#clock').textContent = mmss(180 * 60 - d.used / 1000); }, 1000); foot();
}
