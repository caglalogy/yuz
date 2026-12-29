// Phrasal verbs and word partners: the idea behind each group, its members, and short mixed rounds in sentences.
import { esc, md, speak } from './ui.js';
import * as E from './engine.js';
import { item, toggle } from './words.js';
// inside a group the ones met most often in exams come first
const members = (C, g) => g.w.map(w => C.base[w]);
// three from each group in turn, phrasal verbs and partners alternating, so that no round stays with one verb
export function order(C) {
  const by = C.kalip.map(g => ({ g, l: members(C, g) })), a = by.filter(x => x.g.kind === 'fiil'), b = by.filter(x => x.g.kind === 'es'), turn = [], out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) for (const x of [a[i], b[i]]) if (x) turn.push([...x.l]);
  while (turn.some(l => l.length)) for (const l of turn) out.push(...l.splice(0, 3)); return out;
}
export const queue = (C, st, now) => { const l = order(C), all = l.map(w => w.w); return { all, due: all.filter(w => st.cards[w]?.due <= now), fresh: all.filter(w => !st.cards[w]) }; };
export function screen(view, { C, st, now, round, study }) {
  const q = queue(C, st, now), known = q.all.filter(w => /ogrendin|biliyordun/.test(E.wordState(st.cards[w]))).length, n = Math.min(15, q.fresh.length);
  const list = kind => C.kalip.filter(g => g.kind === kind).map(g => { const l = members(C, g), k = l.filter(w => /ogrendin|biliyordun/.test(E.wordState(st.cards[w.w]))).length; return `<details class="kg" name="kg"><summary><span class="t">${esc(g.name)}</span><span class="n">${k} / ${l.length}</span></summary><p class="idea">${md(g.idea)}</p><div class="words">${l.map(w => item(w, st.cards[w.w], now)).join('')}</div><button class="alt" data-g="${g.id}">Bu grubu çalış</button></details>`; }).join('');
  view.innerHTML = `<p><a href="#calis" class="soft">Çalış</a></p><h1>Öbek fiiller ve kelime eşleri</h1>
  <div class="sheet"><div class="score"><b>${known}</b><p><strong>/ ${q.all.length} kalıp öğrendin.</strong><br>${q.all.length - q.fresh.length - known} tanesini öğreniyorsun.</p></div><p style="margin-top:.8rem"><button class="go" id="kr">${n || q.due.length ? `Karışık tur: ${[n && (q.fresh.length > n ? 'en çok ' : '') + n + ' yeni', q.due.length && q.due.length + ' tekrar'].filter(Boolean).join(', ')}` : 'Bugünlük bitti'}</button></p><p class="small" style="margin-top:.8rem">Her turda birkaç fiil karışır ve cümledeki boşluğu doldurursun. Karışık çalışmak daha zor gelir ama daha kalıcıdır.</p></div>
  <section><h2>Öbek fiiller</h2><p class="soft" style="margin:-.4rem 0 .6rem">Fiilin yanındaki küçük kelime anlamı çoğunlukla ele verir. Önce fikri oku, sonra üyelerine bak.</p>${list('fiil')}</section>
  <section><h2>Kelime eşleri</h2><p class="soft" style="margin:-.4rem 0 .6rem">İngilizcede hangi fiilin hangi isimle gittiği çoğunlukla Türkçedekinden farklıdır. Bunları tek parça olarak öğren.</p>${list('es')}</section>`;
  const go = view.querySelector('#kr'); if (!n && !q.due.length) go.disabled = true; go.onclick = () => round({});
  view.querySelectorAll('[data-g]').forEach(b => b.onclick = () => study(C.kalip.find(g => g.id === b.dataset.g).w));
  view.onclick = e => { if (!location.hash.startsWith('#kaliplar')) return; const s = e.target.closest('[data-say]'); if (s) return speak('«' + s.dataset.say + '»'); toggle(e, C, st, now); };
}
