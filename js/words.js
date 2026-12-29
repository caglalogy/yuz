// Every word of the deck in one place: learned, learning, due again, not met yet.
import { $, esc, ICON, speak, canSpeak, around } from './ui.js';
import * as E from './engine.js';
import { prefs } from './store.js';
const DAYMS = E.DAY, TAB = [['hepsi', 'Hepsi'], ['ogrendin', 'Öğrendin'], ['ogreniyor', 'Öğreniyorsun'], ['biliyordun', 'Zaten biliyordun'], ['tekrar', 'Tekrar zamanı'], ['yeni', 'Yeni']];
const DOT = { yeni: '', ogreniyor: 'm', ogrendin: 'y', biliyordun: 'y' };
const low = s => s.toLocaleLowerCase('tr');
export const counts = (C, st, now) => { const n = { hepsi: C.words.length, ogrendin: 0, ogreniyor: 0, biliyordun: 0, tekrar: 0, yeni: 0 }; n.ekledigin = Object.keys(st.added).filter(w => C.W[w]).length; for (const w of C.words) { const c = st.cards[w.w]; n[E.wordState(c)]++; if (c && c.due <= now) n.tekrar++; } return n; };
const when = (c, now) => { if (!c || c.due === Infinity) return ''; const d = Math.round((E.startOfDay(c.due) - E.startOfDay(now)) / DAYMS); return c.due <= now ? 'tekrar zamanı' : d <= 0 ? 'bugün' : d === 1 ? 'yarın' : d + ' gün sonra'; };
export const item = (w, c, now) => `<div class="wd"><button aria-expanded="false" data-w="${esc(w.w)}"><i class="${DOT[E.wordState(c)]}"></i><span class="t" lang="en">${esc(w.w)}</span><span class="n">${when(c, now)}</span><span class="s"><span>${esc(w.tr)}</span></span></button></div>`;
// open or close the details under a word
export function toggle(e, C, st, now) {
  const b = e.target.closest('button[data-w]'); if (!b) return; const p = b.parentNode, open = b.getAttribute('aria-expanded') === 'true'; b.setAttribute('aria-expanded', !open);
  if (open) p.querySelector('.d').remove(); else p.insertAdjacentHTML('beforeend', `<div class="d">${detail(C.W[b.dataset.w], st.cards[b.dataset.w], now)}</div>`);
}
const shown = (w, other) => `<p class="ex" lang="en">${around(w, other).map((x, i) => i === 1 ? `<b>${x}</b>` : x).join('')}</p>`; // the second sentence stays hidden until the word has been recognised in it
export const detail = (w, c, now) => `${w.ex ? shown(w) : ''}${w.ex2 && E.wordState(c) === 'ogrendin' ? shown(w, true) : ''}
  <dl>${[['Tür', esc(w.pos)], ['Eş anlam', w.syn.length && `<span lang="en">${esc(w.syn.join(', '))}</span>`], ['Zıt anlam', w.ant?.length && `<span lang="en">${esc(w.ant.join(', '))}</span>`], ['Ailesi', w.fam?.length && w.fam.map(f => `<span lang="en">${esc(f[0])}</span> <span class="soft">${esc(f[1])}, ${esc(f[2])}</span>`).join('<br>')], ['Kalıp', w.col && w.col !== w.w && `<span lang="en">${esc(w.col)}</span>`], ['Başka fiil', w.alt?.length && `<span lang="en">${esc(w.alt.join(', '))}</span>`], ['Geçmiş', c && `${c.reps} kez soruldu${c.lapses ? `, ${c.lapses} kez unuttun` : ''}.${c.due === Infinity ? ' Biliyorsun, artık sormuyorum.' : ` Sıradaki: ${when(c, now)}.`}`]].filter(x => x[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${w.own ? '<p class="soft small" style="margin-top:.5rem">Bunu bir metinden sen ekledin.</p>' : ''}${canSpeak ? `<button class="text" data-say="${esc(w.w)}">${ICON.say} Dinle</button>` : ''}`;
export function screen(view, { C, st, now, study }) {
  const n = counts(C, st, now), o = { tab: 'hepsi', q: '', pos: '', sort: 'sira', hide: false, ...prefs.get('yuz.kelimeler'), q: '' }, pos = [...new Set(C.words.map(w => w.pos))], pct = k => 100 * n[k] / n.hepsi;
  if (o.tab === 'ekledigin' && !n.ekledigin) o.tab = 'hepsi';
  view.innerHTML = `<p><a href="#calis" class="soft">Çalış</a></p><h1>Kelimelerin</h1>
  <div class="sheet"><div class="score"><b>${n.ogrendin}</b><p><strong>kelime öğrendin.</strong><br>${n.ogreniyor} tanesini öğreniyorsun, ${n.biliyordun ? `${n.biliyordun} tanesini zaten biliyordun, ` : ''}${n.yeni} tanesiyle daha tanışmadın.</p></div><div class="mix" role="img" aria-label="${n.ogrendin + n.biliyordun} öğrenildi ya da biliniyordu, ${n.ogreniyor} öğreniliyor, ${n.yeni} yeni"><i class="y" style="width:${pct('ogrendin') + pct('biliyordun')}%"></i><i class="m" style="width:${pct('ogreniyor')}%"></i></div><p class="small" style="margin-top:.8rem">Bir kelimeye "öğrendin" demem için onu ayrı günlerde doğru bilmen, son seferinde de örneğinden başka, yeni bir cümlede tanıman gerekir. İlk görüşte hemen bildiğin kelimeyi bir hafta sonra bir kez daha sorar, bilirsen bırakırım.</p></div>
  <div class="chips tabs" role="group" aria-label="Hangi kelimeler">${[...TAB, ...(n.ekledigin ? [['ekledigin', 'Eklediğin']] : [])].map(([k, t]) => `<button class="chip" data-t="${k}" aria-pressed="${o.tab === k}">${t} <b>${n[k]}</b></button>`).join('')}</div>
  <div class="find"><input id="kq" type="search" enterkeyhint="search" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="İngilizce ya da Türkçe ara" aria-label="Kelime ara"><select id="kp" aria-label="Tür"><option value="">Bütün türler</option>${pos.map(p => `<option ${o.pos === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select><select id="ks" aria-label="Sıralama">${[['sira', 'Önem sırası'], ['az', 'A–Z'], ['son', 'Son çalışılan'], ['zor', 'En çok unutulan']].map(([k, t]) => `<option value="${k}" ${o.sort === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <label class="tick" style="margin-top:.6rem"><input type="checkbox" id="kh" ${o.hide ? 'checked' : ''}><span>Türkçelerini gizle, kendimi deneyeyim</span></label>
  <p class="acts" id="kc" aria-live="polite"></p><div class="words" id="kl"></div><div id="km"></div>`;
  let L = [], shown = 0; const list = $('#kl'), more = $('#km');
  const add = () => { list.insertAdjacentHTML('beforeend', L.slice(shown, shown += 60).map(w => item(w, st.cards[w.w], now)).join('')); };
  const io = new IntersectionObserver(e => { if (!more.isConnected) return io.disconnect(); if (e[0].isIntersecting && shown < L.length) { add(); io.unobserve(more); io.observe(more); } }, { rootMargin: '900px' });
  const draw = () => {
    prefs.set('yuz.kelimeler', { tab: o.tab, pos: o.pos, sort: o.sort, hide: o.hide }); const q = low(o.q.trim()), of = w => st.cards[w.w];
    L = C.words.filter(w => (o.tab === 'hepsi' || (o.tab === 'ekledigin' ? st.added[w.w] : o.tab === 'tekrar' ? of(w)?.due <= now : E.wordState(of(w)) === o.tab)) && (!o.pos || w.pos === o.pos) && (!q || w.w.toLowerCase().includes(q) || low(w.tr).includes(q)));
    if (q) L.sort((a, b) => (b.w.toLowerCase().startsWith(q) - a.w.toLowerCase().startsWith(q)));
    else if (o.sort === 'az') L.sort((a, b) => a.w.localeCompare(b.w, 'en')); else if (o.sort === 'son') L.sort((a, b) => (of(b)?.last || 0) - (of(a)?.last || 0)); else if (o.sort === 'zor') L.sort((a, b) => (of(b)?.lapses || 0) + (st.feed.words[b.w] || 0) - (of(a)?.lapses || 0) - (st.feed.words[a.w] || 0)); else if (o.tab === 'tekrar') L.sort((a, b) => of(a).due - of(b).due);
    view.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === o.tab)); list.innerHTML = ''; list.classList.toggle('hide', o.hide); shown = 0; add(); io.unobserve(more); io.observe(more);
    $('#kc').innerHTML = L.length ? `<button class="go" id="kg">${L.length > 20 ? 'İlk 20 kelimeyi çalış' : L.length === 1 ? 'Bu kelimeyi çalış' : `Bu ${L.length} kelimeyi çalış`}</button><span class="soft small">${L.length} kelime</span>` : `<span class="soft">${o.q ? 'Bu aramaya uyan kelime yok.' : { tekrar: 'Şu an tekrar bekleyen kelime yok.', ogrendin: 'Henüz yok. İlk kelimeler birkaç gün içinde buraya geçer.', ogreniyor: 'Şu an öğrenmekte olduğun kelime yok.', biliyordun: 'Henüz yok. İlk görüşte hemen bildiğin kelimeler buraya gelir.', yeni: 'Hepsiyle tanıştın.' }[o.tab] || 'Bu türde kelime yok.'}</span>`;
    if ($('#kg')) $('#kg').onclick = () => study(L.slice(0, 20).map(w => w.w));
  };
  view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { o.tab = b.dataset.t; draw(); }); $('#kq').oninput = e => { o.q = e.target.value; draw(); }; $('#kp').onchange = e => { o.pos = e.target.value; draw(); }; $('#ks').onchange = e => { o.sort = e.target.value; draw(); }; $('#kh').onchange = e => { o.hide = e.target.checked; draw(); };
  list.onclick = e => { const s = e.target.closest('[data-say]'); if (s) return speak('«' + s.dataset.say + '»'); toggle(e, C, st, now); };
  draw();
}
