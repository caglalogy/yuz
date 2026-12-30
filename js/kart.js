// A round of word cards: which word comes next, which ones are finished, and the pages that show it.
// A finished word is one known at once, or missed and then right twice; ten of them make a row, and every full row is a short stop.
import { KNEW } from './engine.js';
import { esc } from './ui.js';

export const ROW = 10;
// queue: words due; fresh: unseen words in order; stop introducing once maxMiss of them turned out to be unknown
export function round({ queue, fresh, maxMiss }) {
  const fr = new Set(fresh), pend = {}, list = [], due = { n: 0, bad: 0 }, neu = { n: 0, bad: 0 }, rep = { n: 0, ok: 0 }; let q = [], n = 0, cur, start = 0;
  { const f = [...fresh], d = [...queue]; let k = 0; while (d.length || f.length) { if (d.length) q.push(d.shift()); if ((++k % 2 === 0 || !d.length) && f.length) q.push(f.shift()); } }
  const unseen = x => fr.has(x) && pend[x] === undefined, trim = () => { if (neu.bad >= maxMiss) q = q.filter(x => !unseen(x)); }, again = d => q.splice(Math.min(q.length, d), 0, cur);
  return {
    list, get n() { return n; }, get miss() { return neu.bad; }, get row() { return list.slice(start); },
    pend: w => pend[w], isNew: () => unseen(cur),
    next() { trim(); return cur = q.shift(); },
    // quick: a new word recognised at once; box: where the word stood before this answer. g is the grade to store, if any
    answer(ok, { quick = false, box = 0 } = {}) {
      const back = pend[cur], isNew = unseen(cur); n++; if (back === undefined) { const t = isNew ? neu : due; t.n++; if (!ok) t.bad++; } else { rep.n++; if (ok) rep.ok++; }
      if (!ok) { pend[cur] = 0; again(5); return { s: 'yanlis', g: back === undefined ? 0 : undefined }; } // missed: two spaced right answers today, then tomorrow
      if (back === 0) { pend[cur] = 1; again(12); return { s: 'yari' }; }
      delete pend[cur]; fr.delete(cur); const fixed = back === 1, learnt = !fixed && !isNew && box === 2; list.push({ w: cur, fixed, learnt });
      return { s: fixed ? 'duzeldi' : learnt ? 'ogrendi' : 'tamam', g: !isNew ? 2 : quick ? KNEW : 3 }; // recognised at once: already known; after a long look it may be luck, so it comes back sooner
    },
    // a full row is worth a stop only when something still follows it
    stop() { trim(); return q.length > 0 && list.length - start >= ROW; },
    pass() { start = list.length; },
    // about how many questions are left, from how this learner has done so far: a miss brings two more, and new words come until enough of them are unknown
    left() {
      trim(); const part = (t, p, w) => (t.bad + p * w) / (t.n + w), r = Math.max(.5, (rep.ok + 7) / (rep.n + 8)) /* a bad stretch must not send the number into the thousands */, two = (1 / r + 1) / r, one = 1 + (1 - r) * two, pd = part(due, .2, 6), pn = part(neu, .5, 4); let f = 0, sum = 0;
      for (const x of q) if (unseen(x)) f++; else sum += pend[x] === 0 ? two : pend[x] === 1 ? one : 1 + pd * two;
      return Math.max(q.length ? 1 : 0, Math.round(sum + Math.min(f, (maxMiss - neu.bad) / pn) * (1 + pn * two)));
    },
  };
}

// ---------- pages ----------
export const NOUN = { kelime: ['kelime', 'kelimeyi'], kalip: ['kalıp', 'kalıbı'] };
const dots = l => l.map((c, i) => `<i class="${c.fixed ? 'r' : 'y'}" style="animation-delay:${Math.round(i * Math.min(45, 1600 / l.length))}ms"></i>`).join('');
const shelf = (l, W, cls = '', max = 10) => `<div class="dz">${l.slice(0, max).map(c => `<p class="${cls}"><span><b lang="en">${esc(c.w)}</b> ${esc(W[c.w].tr)}</span></p>`).join('')}</div>${l.length > max ? `<p class="soft small" style="margin-top:.6rem">Ve ${l.length - max} tane daha.</p>` : ''}`;
const owes = k => k > 0 ? `<p class="soft small" style="margin-top:1.4rem">Bu bölümün planda bitmiş sayılması için ${k} soru daha var.</p>` : '';

// after each full row. left: about how many questions follow; owe: how many are missing before the part of the plan counts as done
export function stopView({ row, total, left, owe = 0, W, noun }) {
  const fixed = row.filter(c => c.fixed), got = row.filter(c => c.learnt);
  return `<div class="dur"><div class="ten" aria-hidden="true">${dots(row)}</div><h1>${row.length} ${noun[0]} ${total > row.length ? 'daha ' : ''}tamam</h1><p>${total > row.length ? `Bu turda ${total} oldu, yaklaşık` : 'Yaklaşık'} ${left > 20 ? Math.round(left / 5) * 5 : left} soru kaldı.</p>
  ${fixed.length ? `<section><h2>${fixed.length === row.length ? 'Hepsinde' : fixed.length === 1 ? 'Birinde' : fixed.length + ' tanesinde'} önce yanılmıştın</h2><p class="soft">Sonra iki kez doğru yaptın.</p>${shelf(fixed, W)}</section>` : '<p class="soft" style="margin-top:.9rem">Hepsini ilk seferde bildin.</p>'}
  ${got.length ? `<p style="margin-top:1.2rem">Artık öğrendiklerin arasında: <b lang="en">${got.map(c => esc(c.w)).join(', ')}</b>.</p>` : ''}${owes(owe)}</div>`;
}
// the end of a round. day: all word questions of today, when known; early: words were left; back: the fixed ones come again tomorrow
export function endView({ list, n, day = 0, early, owe = 0, back, W, noun }) {
  const fixed = list.filter(c => c.fixed).length, got = list.filter(c => c.learnt), at = list.length - fixed;
  return `<div class="dur"><h1>${list.length} ${noun[0]} tamam</h1><p>${n} soruda.${day > n ? ` Bugün bütün kelime bölümlerinde ${day} soru çözdün.` : ''}</p>
  <div class="ten${list.length > 60 ? ' many' : ''}" role="img" aria-label="${at} ${noun[0]} ilk seferde, ${fixed} ${noun[0]} yanılıp düzelterek">${dots(list)}</div><div class="key" style="margin-top:0" aria-hidden="true">${at ? `<span><i class="y"></i>İlk seferde bildin, ${at}</span>` : ''}${fixed ? `<span><i class="r"></i>Yanılıp düzelttin, ${fixed}</span>` : ''}</div>
  ${got.length ? `<section><h2>${got.length === 1 ? 'Bir' : got.length} ${noun[1]} öğrendin</h2><p class="soft">Farklı günlerde doğru yaptın${got.every(c => W[c.w].ex2) ? ', bugün de örneğinden başka bir cümlede tanıdın' : ''}.</p>${shelf(got, W, 'l', 8)}</section>` : ''}
  ${fixed && back ? `<p class="note" style="margin-top:1.6rem">Düzelttiğin ${fixed === 1 ? '' : fixed + ' '}${noun[0]} yarın bir kez daha gelecek. Yarın da bilirsen araları açılmaya başlar.</p>` : ''}${early ? `<p class="soft small" style="margin-top:1.4rem">Kalanlar kaybolmadı, sonraki turda gelecek.</p>` : ''}${owes(owe)}</div>`;
}
