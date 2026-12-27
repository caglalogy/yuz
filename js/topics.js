// The topic library: a page to study each topic, questions inside the text, and a test that comes back after days.
import { $, esc, rich, md, lit, gapify, fill, mmss, ICON, speak, canSpeak } from './ui.js';
import * as E from './engine.js';
import * as run from './run.js';
import { prefs } from './store.js';
const L = 'ABCDE';
export const LEVEL = { 1: 'Şart', 2: 'Önemli', 3: 'Okurken gerekir' };
export const STATE = { yeni: 'Başlamadın', okundu: 'Okudun, test bekliyor', calisiliyor: 'Test tutmadı, yeniden çalış', iyi: 'Test tuttu, bir kez daha sorulacak', oturdu: 'Oturdu' };
export const DOT = { yeni: '', okundu: 'm', calisiliyor: 'm', iyi: 'm', oturdu: 'y' };
// a question may be asked in Turkish about an English sentence given in «»
const stem = s => rich(s).replace(/«(.+?)»/g, '<i lang="en">$1</i>'), tongue = s => /[çğıöşüİ]/i.test(s.replace(/«.+?»/g, '')) ? 'tr' : 'en';
// typed answers: capitals, spaces, a final stop and Turkish ı never make a right answer wrong
export const same = s => s.replace(/[İIı]/g, 'i').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/[\s.,;!?]+$/, '').trim();

// ---------- one question, anywhere on a page ----------
export function ask(el, q, { seed = 0, done, focus } = {}) {
  let out = false; const end = (ok, html = '') => { if (out) return; out = true; const f = el.querySelector('.fb'); f.innerHTML = `<p><strong>${ok ? 'Doğru.' : 'Yanlış.'}</strong> ${html}${md(q.why)}</p>`; done?.(ok); };
  if (q.t === 'mc') {
    const order = E.shuffle(q.opts.map((_, i) => i), E.hash(q.q) + seed);
    el.innerHTML = `<p class="stem" lang="${tongue(q.q)}">${gapify(stem(q.q))}</p><div class="opts" role="group" aria-label="Şıklar">${order.map((o, k) => `<button class="opt" data-o="${o}"><i>${L[k]}</i><span lang="${tongue(q.opts[o])}">${stem(q.opts[o])}</span></button>`).join('')}</div><div class="fb" aria-live="polite"></div>`;
    const B = [...el.querySelectorAll('.opt')]; B.forEach(b => b.onclick = () => { if (out) return; const o = +b.dataset.o; B.forEach(x => { x.disabled = true; if (+x.dataset.o === q.ans) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); }); if (/-{4}/.test(q.q)) $('.stem', el).innerHTML = fill(q.q, q.opts[q.ans]); end(o === q.ans); });
  } else if (q.t === 'write') {
    el.innerHTML = `<p class="stem" lang="${tongue(q.q)}">${gapify(stem(q.q))}</p><form class="wr"><input aria-label="Boşluğa gelecek sözcükler" lang="en" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Boşluğu yaz"><button class="go">Kontrol et</button></form><div class="fb" aria-live="polite"></div>`;
    const f = $('form', el), i = $('input', el); if (focus) i.focus({ preventScroll: true });
    f.onsubmit = e => { e.preventDefault(); if (out || !i.value.trim()) return i.focus(); const ok = q.ans.some(a => same(a) === same(i.value)); i.readOnly = true; i.blur(); i.defaultValue = i.value; i.classList.add(ok ? 'right' : 'wrong'); $('button', f).remove(); $('.stem', el).innerHTML = fill(q.q, q.ans[0]); end(ok, ok ? '' : `<ins lang="en">${q.ans.map(esc).join('</ins> ya da <ins lang="en">')}</ins>. `); };
  } else {
    let k = -1; el.innerHTML = `<p class="soft small">Hatalı parçaya dokun.</p><p class="stem pcs" lang="en">${esc(q.q).replace(/\[\[(.+?)\]\]/g, (_, x) => `<button class="pc" data-k="${++k}">${x}</button>`)}</p><div class="fb" aria-live="polite"></div>`;
    const B = [...el.querySelectorAll('.pc')]; B.forEach(b => b.onclick = () => { if (out) return; const ok = +b.dataset.k === q.ans; B.forEach(x => x.disabled = true); B[q.ans].classList.add('was'); B[q.ans].insertAdjacentHTML('afterend', ` <ins>${esc(q.fix)}</ins>`); if (!ok) b.classList.add('wrong'); end(ok); });
  }
}
// the sentence with its answer in place
const solved = q => { if (q.t === 'err') { let k = -1; return esc(q.q).replace(/\[\[(.+?)\]\]/g, (_, x) => ++k === q.ans ? `<del>${x}</del> <ins>${esc(q.fix)}</ins>` : x); } const a = q.t === 'mc' ? q.opts[q.ans] : q.ans[0]; return /-{4}/.test(q.q) ? fill(q.q, a) : `${stem(q.q)} <ins>${stem(a)}</ins>`; };
export const press = (el, key) => { const k = L.indexOf(key.toUpperCase()), n = k >= 0 ? k : '12345'.indexOf(key); if (n >= 0) el.querySelectorAll('.opt:not(:disabled), .pc:not(:disabled)')[n]?.click(); };

// ---------- lesson page ----------
const say = t => canSpeak ? `<button class="say" data-say="${esc(t)}" aria-label="Dinle">${ICON.say}</button>` : '';
const line = b => `<figure class="tl"><div class="ax">${b.marks.map(m => { const p = m.at !== undefined, c = p ? m.at : (m.from + m.to) / 2, a = c < 28 ? `left:${p ? m.at : m.from}%` : c > 72 ? `right:${100 - (p ? m.at : m.to)}%` : `left:${c}%;transform:translateX(-50%)`; return `<div><span lang="en" style="${a}">${esc(m.label)}</span><i class="${p ? 'pt' : ''}" style="left:${p ? m.at : m.from}%;${p ? '' : `width:${m.to - m.from}%`}"></i></div>`; }).join('')}${b.now === undefined ? '' : `<em style="left:${b.now}%"><b>şimdi</b></em>`}</div><figcaption>${md(b.x)}</figcaption></figure>`;
const BLOCK = {
  p: b => `<p>${md(b.x)}</p>`,
  form: b => `<div class="tw"><table class="form">${b.rows.map(r => `<tr><th scope="row">${md(r[0])}</th><td><b lang="en">${md(r[1])}</b><span lang="en">${md(r[2])}</span></td></tr>`).join('')}</table></div>`,
  table: b => `<div class="tw"><table><thead><tr>${b.head.map(h => `<th scope="col">${md(h)}</th>`).join('')}</tr></thead>${b.rows.map(r => `<tr>${r.map(c => `<td>${md(c)}</td>`).join('')}</tr>`).join('')}</table></div>`,
  ex: b => `<div class="ex"><p lang="en">${lit(b.en, b.hl)}</p>${say(b.en)}<p class="soft">${esc(b.tr)}</p>${b.note ? `<p class="small">${md(b.note)}</p>` : ''}</div>`,
  sig: b => `<div class="sig"><p class="small soft">${md(b.label)}</p><div class="chips">${b.words.map(w => `<span class="chip" lang="en">${esc(w)}</span>`).join('')}</div></div>`,
  line,
  vs: b => `<div class="vs">${[b.a, b.b].map(s => `<div><h3>${md(s.h)}</h3><p lang="en">${rich(s.en)}</p><p class="soft">${esc(s.tr)}</p></div>`).join('')}<p>${md(b.x)}</p></div>`,
  trap: b => `<div class="trap"><p lang="en"><b aria-label="Yanlış">✕</b><del>${rich(b.wrong)}</del></p><p lang="en"><b aria-label="Doğru">✓</b>${rich(b.right)}</p><p class="soft">${md(b.why)}</p></div>`,
  steps: b => `<ol>${b.list.map(x => `<li>${md(x)}</li>`).join('')}</ol>`,
  list: b => `<ul>${b.list.map(x => `<li>${md(x)}</li>`).join('')}</ul>`,
};
export const stateOf = (st, id) => E.topicState(st.topics[id], st.lessons['k:' + id]);
export function page(view, id, { C, st, rec, start, quick, lesson, drill }) {
  const T = C.topics, i = T.findIndex(t => t.id === id), t = T[i]; if (!t) return location.hash = '#konular';
  const les = C.lessons.find(l => l.id === t.les), K = 'yuz.konu.' + id, was = prefs.get(K) || 0, s = stateOf(st, id), go = n => $('#pt' + n, view).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  view.innerHTML = `<article class="konu"><p><a href="#konular" class="soft">Konular</a></p><h1>${esc(t.title)}</h1><p class="soft">${esc(t.sub)}</p>
  <p class="small meta"><span>${LEVEL[t.level]}</span><span>${t.min} dk</span><span>${STATE[s]}</span></p>
  <div class="sheet"><p class="core">${md(t.core)}</p><p class="small">${md(t.why)}</p>${les ? `<p><button class="text" id="ls">${ICON.play} Önce dinlemek istersen: ${les.min} dakikalık sesli ders</button></p>` : ''}</div>
  ${st.topics[id] ? '' : prefs.get('yuz.bil.' + id) ? '<p class="soft bil">Kısa testte eksik çıktı. Konuyu oku; sonunda 12 soruluk test var.</p>' : '<div class="bil"><button class="alt" id="bl">Bunu biliyorum</button><p class="soft small">6 soruluk kısa testi çöz. 5 doğru yaparsan konuyu geçersin.</p></div>'}
  <nav class="toc" aria-label="Bu konuda"><button class="chip" data-g="w">Önce dene</button>${t.parts.map((p, k) => `<button class="chip${k + 1 === was && was < t.parts.length ? ' here' : ''}" data-g="${k}">${md(p.h)}</button>`).join('')}<button class="chip" data-g="p">Cebinde kalsın</button></nav>
  ${was > 1 && was < t.parts.length && s === 'yeni' ? `<p><button class="alt" data-g="${was}">Kaldığın yerden devam et</button></p>` : ''}
  <section id="ptw"><h2>Okumadan önce dene</h2><p class="soft">Bilmesen de cevapla. Yanlış tahmin, birazdan okuyacağını daha iyi hatırlatır.</p>${t.warm.map((_, k) => `<div class="q" data-q="warm.${k}"></div>`).join('')}</section>
  ${t.parts.map((p, k) => `<section id="pt${k}" data-n="${k}"><h2>${md(p.h)}</h2>${p.blocks.map(b => BLOCK[b.t](b)).join('')}<div class="q"><h3>Hemen dene</h3><div data-q="parts.${k}"></div></div></section>`).join('')}
  <section id="ptp" class="pocket"><h2>Cebinde kalsın</h2><ul>${t.pocket.map(x => `<li>${md(x)}</li>`).join('')}</ul></section>
  <section class="end"><h2>${st.topics[id] ? 'Yeniden test et' : 'Oturdu mu?'}</h2><p class="soft">12 soru: seç, yaz, hatayı bul. 10 doğru yaparsan konu iki gün sonra kısa bir testle geri gelir; ikinci kez tutunca "Oturdu" derim.</p>${st.topics[id] ? `<p class="soft small">Son sonucun: %${Math.round(100 * st.topics[id].score)}</p>` : ''}<p class="acts"><button class="go" id="te">Teste başla</button>${C.skills[t.skills[0]] ? `<button class="alt" id="dr">Sınav tipi sorular çöz</button>` : ''}</p></section>
  <nav class="pn" aria-label="Diğer konular">${T[i - 1] ? `<a href="#konu-${T[i - 1].id}">← ${esc(T[i - 1].title)}</a>` : '<span></span>'}${T[i + 1] ? `<a href="#konu-${T[i + 1].id}">${esc(T[i + 1].title)} →</a>` : ''}</nav></article>`;
  view.querySelectorAll('[data-q]').forEach(e => { const [a, k] = e.dataset.q.split('.'); ask(e, a === 'warm' ? t.warm[k] : t.parts[k].check, { seed: st.topics[id]?.tries || 0 }); });
  view.querySelectorAll('[data-g]').forEach(b => b.onclick = () => go(b.dataset.g)); view.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak('«' + b.dataset.say + '»'));
  const io = new IntersectionObserver(x => { for (const e of x) if (e.isIntersecting && e.target.isConnected) { if (e.target.id === 'ptp') { prefs.set(K, null); if (!st.lessons['k:' + id]) rec('lesson', { id: 'k:' + id }); } else prefs.set(K, +e.target.dataset.n); } else if (!e.target.isConnected) io.disconnect(); }, { rootMargin: '-45% 0px -45% 0px' });
  view.querySelectorAll('section[data-n], #ptp').forEach(e => io.observe(e));
  if ($('#bl')) $('#bl').onclick = () => quick(id);
  $('#te').onclick = () => start([id]); if ($('#dr')) $('#dr').onclick = () => drill(t.skills[0]); if ($('#ls')) $('#ls').onclick = () => lesson(les.id);
}

// ---------- library ----------
export function library(view, { C, st, now, suggest }) {
  const due = new Set(E.dueTopics(st, now)), T = C.topics, ok = T.filter(t => stateOf(st, t.id) === 'oturdu').length, ids = [...new Set(T.map(t => t.group))], only = prefs.get('yuz.konu.sart') === true;
  const row = t => { const s = stateOf(st, t.id); return `<a class="row" href="#konu-${t.id}"><span class="o ${DOT[s]}">${s === 'oturdu' ? '✓' : ''}</span><span class="t">${esc(t.title)}</span><span class="n">${due.has(t.id) ? 'tekrar' : t.min + ' dk'}</span><span class="s">${s === 'yeni' ? esc(t.sub) : STATE[s]}${t.level === 1 ? '' : ` · ${LEVEL[t.level].toLocaleLowerCase('tr')}`}</span></a>`; };
  view.innerHTML = `<p><a href="#calis" class="soft">Çalış</a></p><h1>Konular</h1><p class="soft" style="max-width:40rem">Sınavın istediği her dil bilgisi konusu, baştan sona. Oku, arada dene, sonunda test ol. ${ok ? `${T.length} konunun ${ok} tanesi oturdu.` : ''}</p>
  ${suggest.length ? `<div class="sheet"><h2>Sıradaki konun</h2><div class="list" style="margin-top:.7rem">${suggest.map(row).join('')}</div></div>` : ''}
  <p class="chips" style="margin-top:1.4rem"><button class="chip" id="k0" aria-pressed="${!only}">Hepsi, ${T.length}</button><button class="chip" id="k1" aria-pressed="${only}">Şart olanlar, ${T.filter(t => t.level === 1).length}</button></p>
  ${ids.map(g => { const l = T.filter(t => t.group === g && (!only || t.level === 1)); return l.length ? `<section><h2>${esc(C.groups[g])}</h2><div class="list grid">${l.map(row).join('')}</div></section>` : ''; }).join('')}`;
  for (const [i, v] of [['k0', false], ['k1', true]]) $('#' + i).onclick = () => { prefs.set('yuz.konu.sart', v); library(view, { C, st, now, suggest }); $('#' + i).focus(); };
}

// ---------- test: one topic in full, or a short mixed return of several ----------
const pool = t => [...t.test.map((q, k) => ['t' + k, q]), ...t.parts.map((p, k) => ['c' + k, p.check]), ...t.warm.map((q, k) => ['w' + k, q])];
export function pickTest(t, s) { // full test until it is passed; later only a few, missed ones first
  const P = pool(t); if (!s || s.score < E.PASS) return P.slice(0, t.test.length);
  const m = new Set(s.miss), miss = P.filter(([k]) => m.has(k)), rest = E.shuffle(P.filter(([k]) => !m.has(k)), E.hash(t.id) + s.tries * 97); return [...miss, ...rest].slice(0, 6);
}
export function test({ topics, st, record, done, quick }) {
  const Q = topics.flatMap(t => (quick ? E.pickQuick(t) : pickTest(t, st.topics[t.id])).map(([k, q]) => ({ t, k, q }))), list = topics.length > 1 ? E.shuffle(Q, E.hash(topics[0].id) + Q.length) : Q, res = [], t0 = Date.now(); let i = 0, shown = false, over = false;
  let won = true; run.open({ onClose: () => done(over, won) });
  const draw = () => {
    if (i >= list.length) return finish(); shown = false; run.setP(i / list.length); $('#clock').textContent = `${i + 1}/${list.length}`; const { t, q } = list[i];
    $('#w').innerHTML = `${topics.length > 1 ? `<p class="small soft">${esc(t.title)}</p>` : ''}<div id="qq"></div>`; $('#f').innerHTML = `<button class="alt" id="nx">Bilmiyorum</button>`; $('#nx').onclick = () => { if (shown) { i++; draw(); } else skip(); };
    ask($('#qq'), q, { seed: st.topics[t.id]?.tries || 0, focus: matchMedia('(pointer:fine)').matches, done: ok => { shown = true; res.push({ ...list[i], ok }); $('#f').innerHTML = `<button class="go" id="nx">Devam</button>`; $('#nx').onclick = () => { i++; draw(); }; $('#qq .fb').scrollIntoView({ block: 'nearest' }); } }); run.top();
    if (q.t === 'write' && matchMedia('(pointer:fine)').matches) $('#qq input').focus({ preventScroll: true });
  };
  const skip = () => { const { q } = list[i]; shown = true; res.push({ ...list[i], ok: false }); $('#qq').innerHTML = `<p class="stem" lang="en">${solved(q)}</p><div class="fb"><p>${md(q.why)}</p></div>`; $('#f').innerHTML = `<button class="go" id="nx">Devam</button>`; $('#nx').onclick = () => { i++; draw(); }; };
  const finish = () => {
    over = true; run.setP(1); $('#clock').textContent = ''; const right = res.filter(r => r.ok).length, by = topics.map(t => { const r = res.filter(x => x.t === t), g = r.filter(x => x.ok).length; won = g / r.length >= E.PASS; if (!quick || won) record({ id: t.id, right: g, n: r.length, miss: r.filter(x => !x.ok).map(x => x.k), ms: Date.now() - t0, ...(quick && { skip: 1 }) }); return { t, g, n: r.length, ok: g / r.length >= E.PASS }; }), miss = res.filter(r => !r.ok);
    $('#w').innerHTML = `<div class="score" style="margin-top:1rem"><b>${right}/${res.length}</b><p><strong>${quick ? won ? 'Konuyu geçtin.' : 'Bu konuda eksiğin var.' : by.every(x => x.ok) ? 'Test tuttu.' : by.some(x => x.ok) ? 'Bir kısmı tuttu.' : 'Henüz tutmadı.'}</strong><br>${quick ? won ? 'İki gün sonra kısa bir testle bir kez daha soracağım.' : 'Konuyu oku; sonunda 12 soruluk test var.' : topics.length > 1 ? by.map(x => `${esc(x.t.title)}: ${x.g}/${x.n}`).join('<br>') : by[0].ok ? 'Birkaç gün sonra kısa bir testle geri gelecek.' : 'Aşağıdaki yerleri oku, yarın yeniden sorulacak.'}</p></div>${miss.length ? `<section><h2>Kaçanlar</h2><div class="miss">${miss.map(({ q }) => `<div><p lang="en">${solved(q)}</p><p class="soft">${md(q.why)}</p></div>`).join('')}</div></section>` : ''}`;
    $('#f').innerHTML = `<button class="go" id="nx">${quick && !won ? 'Konuyu oku' : 'Bitir'}</button>`; $('#nx').onclick = run.close; shown = true; run.top();
  };
  run.wire({ keys: e => { if (shown && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#nx')?.click(); } else if (!shown) press($('#w'), e.key); } }); draw();
}
