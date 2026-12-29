// The topic library and the test that comes back after days. The lessons themselves are in ders.js.
import { $, esc, md } from './ui.js';
import * as E from './engine.js';
import * as run from './run.js';
import { prefs } from './store.js';
import { ask, solved, press } from './tasks.js';
import { sealOf, sealed, stamp } from './odul.js';
export const LEVEL = { 1: 'Şart', 2: 'Önemli', 3: 'Okurken gerekir' };
export const STATE = { yeni: 'Başlamadın', basladi: 'Derse başladın', okundu: 'Öğrendin, pekiştirme bekliyor', calisiliyor: 'Test tutmadı, yeniden çalış', iyi: 'Test tuttu, bir kez daha sorulacak', oturdu: 'Oturdu' };
export const DOT = { yeni: '', basladi: 'm', okundu: 'm', calisiliyor: 'm', iyi: 'm', oturdu: 'y' };
export const stateOf = (st, id) => E.topicState(st.topics[id], st.lessons['d:' + id], st.ders[id]);

// ---------- library ----------
export function library(view, { C, st, now, suggest }) {
  const due = new Set(E.dueTopics(st, now)), T = C.topics, ok = sealed(st, C), ids = [...new Set(T.map(t => t.group))], only = prefs.get('yuz.konu.sart') === true;
  const row = t => { const s = stateOf(st, t.id); return `<a class="row" href="#konu-${t.id}"><span class="o ${DOT[s]}">${s === 'oturdu' ? '✓' : ''}</span><span class="t">${esc(t.title)}</span><span class="n">${due.has(t.id) ? 'tekrar' : t.min + ' dk'}</span><span class="s">${s === 'yeni' ? esc(t.sub) : STATE[s]}${t.level === 1 ? '' : ` · ${LEVEL[t.level].toLocaleLowerCase('tr')}`}</span></a>`; };
  view.innerHTML = `<p><a href="#calis" class="soft">Çalış</a></p><h1>Konular</h1><p class="soft" style="max-width:40rem">Sınavın istediği her dil bilgisi konusu, baştan sona bir ders. Metinde gör, durak durak öğren, sınav sorusunda dene, sonunda test ol. ${ok ? `<a href="#hesap">${C.every.length} mührün ${ok} tanesi dolu.</a>` : ''}</p>
  ${suggest.length ? `<div class="sheet"><h2>Sıradaki konun</h2><div class="list" style="margin-top:.7rem">${suggest.map(row).join('')}</div></div>` : ''}
  ${C.tur.length ? `<section><h2>${esc(C.groups[C.tur[0].group])}</h2><p class="soft small" style="max-width:40rem">Dil bilgisi değil, soru çözme dersi. Hangi soru türünde neye bakacağını öğretir.</p><div class="list grid">${C.tur.map(row).join('')}</div></section>` : ''}
  <p class="chips" style="margin-top:1.4rem"><button class="chip" id="k0" aria-pressed="${!only}">Hepsi, ${T.length}</button><button class="chip" id="k1" aria-pressed="${only}">Şart olanlar, ${T.filter(t => t.level === 1).length}</button></p>
  ${ids.map(g => { const l = T.filter(t => t.group === g && (!only || t.level === 1)); return l.length ? `<section><h2>${esc(C.groups[g])}</h2><div class="list grid">${l.map(row).join('')}</div></section>` : ''; }).join('')}`;
  for (const [i, v] of [['k0', false], ['k1', true]]) $('#' + i).onclick = () => { prefs.set('yuz.konu.sart', v); library(view, { C, st, now, suggest }); $('#' + i).focus(); };
}

// ---------- test: one topic in full, or a short mixed return of several ----------
// the learner sees at which station a missed question belongs
const place = (t, k) => { const n = k[0] === 't' ? t.map[+k.slice(1)] : 0; return n ? `<p class="small"><a href="#ders-${t.id}-${n}">${n}. durak: ${md(t.st[n - 1][0])}</a></p>` : ''; };
const pool = t => [...t.test.map((q, k) => ['t' + k, q]), ...t.parts.map((p, k) => ['c' + k, p.check]), ...t.warm.map((q, k) => ['w' + k, q])];
export function pickTest(t, s) { // full test until it is passed; later only a few, missed ones first
  const P = pool(t); if (!s || s.score < E.PASS) return P.slice(0, t.test.length);
  const m = new Set(s.miss), miss = P.filter(([k]) => m.has(k)), rest = E.shuffle(P.filter(([k]) => !m.has(k)), E.hash(t.id) + s.tries * 97); return [...miss, ...rest].slice(0, 6);
}
export function test({ topics, st, record, done, quick, all = [], more }) { // all: every lesson, to count the seals; more: exam-length questions are waiting
  const Q = topics.flatMap(t => (quick ? E.pickQuick(t) : pickTest(t, st.topics[t.id])).map(([k, q]) => ({ t, k, q }))), list = topics.length > 1 ? E.shuffle(Q, E.hash(topics[0].id) + Q.length) : Q, res = [], t0 = Date.now(); let i = 0, shown = false, over = false;
  let won = true, on = false; run.open({ onClose: () => done(over, won, on) });
  const draw = () => {
    if (i >= list.length) return finish(); shown = false; run.setP(i / list.length); $('#clock').textContent = `${i + 1}/${list.length}`; const { t, q } = list[i];
    $('#w').innerHTML = `${topics.length > 1 ? `<p class="small soft">${esc(t.title)}</p>` : ''}<div id="qq"></div>`; $('#f').innerHTML = `<button class="alt" id="nx">Bilmiyorum</button>`; $('#nx').onclick = () => { if (shown) { i++; draw(); } else skip(); };
    ask($('#qq'), q, { seed: st.topics[t.id]?.tries || 0, focus: matchMedia('(pointer:fine)').matches, done: ok => { shown = true; res.push({ ...list[i], ok }); $('#f').innerHTML = `<button class="go" id="nx">Devam</button>`; $('#nx').onclick = () => { i++; draw(); }; $('#qq .fb').scrollIntoView({ block: 'nearest' }); } }); run.top();
    if (q.t === 'write' && matchMedia('(pointer:fine)').matches) $('#qq input').focus({ preventScroll: true });
  };
  const skip = () => { const { q } = list[i]; shown = true; res.push({ ...list[i], ok: false }); $('#qq').innerHTML = `<p class="stem" lang="en">${solved(q)}</p><div class="fb"><p>${md(q.why)}</p></div>`; $('#f').innerHTML = `<button class="go" id="nx">Devam</button>`; $('#nx').onclick = () => { i++; draw(); }; };
  const finish = () => {
    over = true; run.setP(1); $('#clock').textContent = ''; const right = res.filter(r => r.ok).length, news = [], full = all.filter(t => sealOf(st, t) === 'f').length, by = topics.map(t => { const r = res.filter(x => x.t === t), g = r.filter(x => x.ok).length; won = g / r.length >= E.PASS; const d = { id: t.id, right: g, n: r.length, miss: r.filter(x => !x.ok).map(x => x.k), ms: Date.now() - t0, ...(quick && { skip: 1 }) }, was = sealOf(st, t);
      if (won && was !== 'f') { if (E.gradeTopic(st.topics[t.id], d, Date.now()).days.length >= 2) news.push([t, 'f']); else if (!was) news.push([t, 'h']); }
      if (!quick || won) record(d); return { t, g, n: r.length, ok: g / r.length >= E.PASS }; }), miss = res.filter(r => !r.ok);
    $('#w').innerHTML = `${stamp(news, full + news.filter(x => x[1] === 'f').length, all.length)}<div class="score" style="margin-top:1rem"><b>${right}/${res.length}</b><p><strong>${quick ? won ? 'Konuyu geçtin.' : 'Bu konuda eksiğin var.' : by.every(x => x.ok) ? 'Test tuttu.' : by.some(x => x.ok) ? 'Bir kısmı tuttu.' : 'Henüz tutmadı.'}</strong><br>${quick ? won ? 'İki gün sonra kısa bir testle bir kez daha soracağım; o da tutunca mührün dolar.' : 'Dersi baştan al; sonunda 12 soruluk test var.' : topics.length > 1 ? by.map(x => `${esc(x.t.title)}: ${x.g}/${x.n}`).join('<br>') : by[0].ok ? news.length ? 'Yine de ara ara kısa bir testle geri gelecek.' : sealOf(st, topics[0]) === 'f' ? 'Birkaç gün sonra kısa bir testle geri gelecek.' : 'Birkaç gün sonra kısa bir testle geri gelecek; o da tutunca mührün dolar.' : 'Kaçırdığın durakları ders sayfasında işaretledim. Yarın yeniden sorulacak.'}</p></div>${miss.length ? `<section><h2>Kaçanlar</h2><div class="miss">${miss.map(({ t, k, q }) => `<div><p lang="en">${solved(q)}</p><p class="soft">${md(q.why)}</p>${quick ? '' : place(t, k)}</div>`).join('')}</div></section>` : ''}`;
    const go = more && won; $('#f').innerHTML = `${go ? '<p class="ask">Şimdi aynı konuyu gerçek sınav cümlesi boyunda, süreyle dene.</p>' : ''}<button class="${go ? 'alt' : 'go'}" id="nx">${quick && !won ? 'Derse geç' : 'Bitir'}</button>${go ? '<button class="go" id="bo">3 soruyu çöz</button>' : ''}`; $('#nx').onclick = run.close; if (go) $('#bo').onclick = () => { on = true; run.close(); }; shown = true; run.top();
  };
  run.wire({ keys: e => { if (shown && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#nx')?.click(); } else if (!shown) press($('#w'), e.key); } }); draw();
}
