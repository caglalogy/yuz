// The text of the day in three steps: read it and answer against the clock, open it sentence by sentence, then meet its words and patterns in other questions.
import { $, esc, md, sentences, ICON, speak, quiet } from './ui.js';
import { prefs } from './store.js';
import { ask, solved, KIND } from './tasks.js';
import { BLOCK, text, GOOD } from './ders.js';
import { item, toggle } from './words.js';
import { textStep, textDone } from './plan.js';

const minutes = m => m.mins.coz + m.mins.sok + m.mins.kul, right = (st, l) => l.filter(id => st.items[id]?.ok).length;
const open = (st, l) => l.filter(id => st.items[id] && (!st.items[id].ok || st.items[id].conf < 2)); // missed, or right without being sure
export const doneTexts = (st, C) => C.metin.filter(m => textDone(st, m, 'a') && textDone(st, m, 'b')).length;

export function list(view, { C, st }) {
  const n = doneTexts(st, C), row = (m, i) => { const s = textStep(st, m), begun = s !== 'coz' || m.coz.some(id => st.items[id]); return `<a class="row" href="#metin-${m.id}"><span class="o ${!s ? 'y' : begun ? 'm' : ''}">${!s ? '✓' : begun ? '' : i + 1}</span><span class="t">${esc(m.title)}</span><span class="n">${s && begun ? 'sürüyor' : minutes(m) + ' dk'}</span><span class="s">${esc(m.sub)}</span></a>`; };
  view.innerHTML = `<p><a href="#calis" class="soft">Çalış</a></p><h1>Günün metni</h1><p class="soft" style="max-width:40rem">Önce metni süreyle oku ve çöz. Sonra aynı metni cümle cümle aç. En sonda kelimelerini ve kalıplarını başka sorularda tanı. Planın bunları sırayla getiriyor; istersen buradan da başlayabilirsin.${n ? ` ${C.metin.length} metnin ${n} tanesini bitirdin.` : ''}</p>
  <section><div class="list">${C.metin.map(row).join('')}</div></section>`;
}

export function home(view, id, X) {
  const { C, st, solve, review } = X, m = C.metin.find(m => m.id === id); if (!m) return location.hash = '#metinler';
  const at = textStep(st, m), steps = [['coz', 'Önce sen çöz', 'Metni ilk kez burada görüyorsun. Dört okuma sorusu, süre işler.'], ['sok', 'Metni aç', `Ana fiili bul, yeni hâlinde ne değişmiş söyle, «this» neyi gösteriyor gör. Sonunda ${m.words.length} kelime kartlarına geçer.`], ['kul', 'Başka cümlede tanı', 'Sekiz soru: cümle, çeviri, yakın anlam, paragraf, diyalog, bozan. Aynı konu, yeni cümleler.']], S = steps.map(x => x[0]);
  const line = ([k, h, sub], i) => {
    const gone = at === null || S.indexOf(k) < S.indexOf(at), l = m[k], part = l?.filter(q => st.items[q]).length || 0, bad = l ? open(st, l).length : 0, R = st.ders[id]?.[k];
    const s = !gone ? k === at ? md(sub) : `Önce ${S.indexOf(at) + 1}. adım.` : l ? `${l.length} sorudan ${right(st, l)} doğru.${bad ? ` ${bad === 1 ? 'Birine' : bad === l.length ? 'Hepsine' : bad + ' tanesine'} yeniden bak.` : ' Hepsinden emindin.'}` : `${R.n} etkinliğin ${R.right} tanesi doğru. Metni yeniden okuyabilirsin.`, in1 = `<span class="o ${gone ? 'y' : part ? 'm' : ''}">${gone ? '✓' : part ? '' : i + 1}</span><span class="t">${h}</span><span class="n">${gone ? '' : m.mins[k] + ' dk'}</span><span class="s">${s}</span>`;
    return !gone && k !== at || gone && l && !bad ? `<div class="row">${in1}</div>` : k === 'sok' ? `<a class="row${k === at ? ' next' : ''}" href="#metin-${id}-sok">${in1}</a>` : `<button class="row${k === at ? ' next' : ''}" data-k="${k}">${in1}</button>`;
  }, i = C.metin.indexOf(m), nx = C.metin.slice(i + 1).concat(C.metin.slice(0, i)).find(x => textStep(st, x));
  const W = at === 'kul' || !at ? m.words.map(w => C.W[w]).filter(Boolean) : [];
  view.innerHTML = `<article class="konu"><p><a href="#metinler" class="soft">Günün metni</a></p><h1>${esc(m.title)}</h1><p class="soft">${esc(m.sub)}</p><p class="small meta"><span>${minutes(m)} dk, istediğin yerde böl</span></p>
  ${at ? '' : `<div class="sheet"><p class="core">Bu metni bitirdin.</p><p>12 sorunun ${right(st, [...m.coz, ...m.kul])} tanesi doğru. Kaçanların benzerleri önümüzdeki günlerde soğuk sette gelecek.</p></div>`}
  <p class="acts" style="margin-top:1.4rem">${at === 'sok' ? `<a class="go btn" href="#metin-${id}-sok">Devam et</a>` : at ? `<button class="go" data-k="${at}">${at === 'coz' && !m.coz.some(q => st.items[q]) ? 'Başla' : 'Devam et'}</button>` : nx ? `<a class="go btn" href="#metin-${nx.id}">Sıradaki metin: ${esc(nx.title)}</a>` : ''}</p>
  <section><div class="list">${steps.map(line).join('')}</div></section>
  ${W.length ? `<section><h2>Bu metnin kelimeleri</h2><p class="soft small" style="margin-bottom:.6rem">Hepsi kartlarında. Yeni bir cümlede tanıyınca "öğrendin" sayılacaklar.</p><div class="words" id="mw">${W.map(w => item(w, st.cards[w.w], Date.now())).join('')}</div></section>` : ''}</article>`;
  view.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; k === at ? solve(m, k) : review(open(st, m[k])); });
  if ($('#mw')) $('#mw').onclick = e => { const s = e.target.closest('[data-say]'); s ? speak('«' + s.dataset.say + '»') : toggle(e, C, st, Date.now()); };
}

// the second step: the text stays on the page, the activities follow it
export function work(view, id, X) {
  const { C, st, rec, tap, finished } = X, m = C.metin.find(m => m.id === id); if (!m || textStep(st, m) === 'coz') return location.hash = '#metin-' + id; // the questions come first, or the text would no longer be new
  const K = `yuz.ders.${id}.sok`, res = prefs.get(K) || {}, T = [], P = C.passages[id + '-P'].text.replace(/\[\[|\]\]/g, '');
  const put = b => { if (!KIND[b.t]) return BLOCK[b.t](b); T.push(b); return `<div class="task" data-task="${T.length - 1}"></div>`; };
  view.innerHTML = `<article class="konu ders"><p><a href="#metin-${id}" class="soft">${esc(m.title)}</a></p><h1>Metni aç</h1><p class="soft">Bu kez süre yok. Metni bir kez daha, yavaş oku; takıldığın kelimeye dokun. Sonra aşağıdaki cümleleri tek tek aç.</p>${text({ text: P })}<section>${m.flow.map(put).join('')}</section><section class="end" id="en"></section></article>`;
  const foot = async fresh => {
    const n = Object.keys(res).length, ok = Object.values(res).filter(Boolean).length, full = n >= T.length, miss = Object.keys(res).filter(j => !res[j]); let news = 0;
    if (full && fresh) {
      if (!st.ders[id]?.sok) for (const w of m.words) if (C.W[w] && !st.cards[w] && !st.added[w]) { news++; await rec('add', { w, on: 1 }); } // they come first among the new words of the evening
      await rec('ders', { id, k: 'sok', right: ok, n: T.length }); finished(id);
    }
    $('#en', view).innerHTML = `${full ? `<h2>${ok === T.length ? 'Metni açtın, hiç kaçırmadan.' : ok / T.length >= GOOD ? 'Metni açtın.' : 'Kaçanlara bir kez daha bak.'}</h2><p>${T.length} etkinliğin ${ok} tanesi doğru.${news ? ` Bu metinden ${news} yeni kelime kartlarına geçti, ilk kelime çalışmanda onlar gelecek.` : ''}</p>` : `<p class="soft">${n ? `${T.length - n} etkinlik kaldı.` : 'Etkinlikleri yaptıkça bu adım tamamlanır.'}</p>`}<p class="acts">${full && miss.length ? '<button class="alt" id="rt">Kaçanları yeniden dene</button>' : ''}${full || st.ders[id]?.sok ? `<a class="go btn" href="#metin-${id}">${textStep(st, m) ? 'Devam: Başka cümlede tanı' : 'Metnin sayfasına dön'}</a>` : ''}</p>`;
    if ($('#rt')) $('#rt').onclick = () => { for (const j of miss) { delete res[j]; draw(+j, 1); } prefs.set(K, res); foot(); view.querySelector(`[data-task="${miss[0]}"]`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  };
  const draw = (j, again) => {
    const el = view.querySelector(`[data-task="${j}"]`), q = T[j], name = KIND[q.t]; el.className = 'task';
    if (res[j] !== undefined && !again) { // answered on an earlier visit
      el.classList.add(res[j] ? 'ok' : 'no'); el.innerHTML = `<p class="kd">${name}</p>${q.t === 'mc' ? '' : `<p>${md(q.q)}</p>`}<div class="stem" lang="en">${solved(q)}</div><p class="soft">${md(q.why)}</p><p><button class="text">Yeniden dene</button></p>`;
      $('button', el).onclick = () => { delete res[j]; prefs.set(K, res); draw(j, 1); foot(); }; return;
    }
    el.innerHTML = `<p class="kd">${name}</p><div></div>`; ask(el.lastElementChild, q, { seed: again ? Date.now() % 997 : 0, done: ok => { el.classList.add(ok ? 'ok' : 'no'); res[j] = ok ? 1 : 0; prefs.set(K, res); foot(true); } });
  };
  T.forEach((_, j) => draw(j)); foot(); tap(view.querySelector('.txt'), $('#gl'), id + '-P');
  if ($('#rd')) { let on = false; const b = $('#rd'), lab = b.innerHTML, end = () => { on = false; if (b.isConnected) b.innerHTML = lab; }; b.onclick = () => { if (on) { quiet(); return end(); } on = true; b.innerHTML = `${ICON.pause} Durdur`; speak(sentences(P.replace(/\n+/g, ' ')).map(x => '«' + x + '»').join(' '), { done: end }); }; }
}
