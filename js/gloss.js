// Tap a word in an answered question: its Turkish in this very text, and one more tap puts it into the cards.
import { esc, sentences, speak, quiet, canSpeak, ICON, toast } from './ui.js';
import * as E from './engine.js';
const TOKEN = /[\p{L}]+(?:['’-][\p{L}]+)*/gu, LIMIT = 15, BREAK = /[.,?!;:()]|[-–_]{2,}|…/; // a group never reaches over punctuation or an open gap
export const norm = t => t.toLowerCase().replace(/’/g, "'").replace(/'s$|'$/, '');
export const tokens = t => (t.match(TOKEN) || []).map(norm);
// regular endings; everything irregular has its own line in the data
const cut = w => [w, ...[[/ies$/, 'y'], [/ied$/, 'y'], [/s$/, ''], [/es$/, ''], [/d$/, ''], [/ed$/, ''], [/(.)\1ed$/, '$1'], [/ing$/, 'e'], [/ing$/, ''], [/(.)\1ing$/, '$1']].filter(([r]) => r.test(w)).map(([r, t]) => w.replace(r, t))];

// the dictionary: words of the deck, their families, and the glossary for everything else in the app
export function dictionary(C, D) {
  const m = new Map(), multi = new Map(), put = (k, v) => { if (!m.has(k)) m.set(k, v); };
  for (const w of C.deck) if (!w.w.includes(' ')) m.set(w.w, { h: w.w, pos: w.pos, tr: w.tr });
  for (const k in D.l) { const [h, pos, tr, x] = D.l[k]; m.set(k, { h: h || k, pos, tr, rare: x === 1, fn: x === 2 }); } // 1: hardly ever met, 2: small grammar word
  for (const w of C.deck) for (const f of w.fam || []) if (!f[0].includes(' ')) put(f[0], { h: f[0], pos: f[1], tr: f[2], of: w.w });
  const one = w => { w = D.f[w] || w; const k = cut(w).find(x => m.has(x)); return k && m.get(k); };
  const add = (h, pos, tr) => { const t = tokens(h.replace(/\bone's\b/g, 'ones-own')).map(x => x === 'ones-own' ? "one's" : x), f = t[0]; if (!multi.has(f)) multi.set(f, []); if (!multi.get(f).some(x => x.h === h)) multi.get(f).push({ h, t, pos, tr }); };
  for (const w of C.deck) if (w.w.includes(' ')) add(w.w, w.pos, w.tr);
  for (const [h, pos, tr] of D.m) add(h, pos, tr);
  const solo = new Set(D.solo); // these words often stand together by chance, so they count as a group only when nothing else is there
  const by = (T, a, p) => { const no = D.no?.[p.h]; if (!no) return false; const X = T.slice(Math.max(0, a - 2), a + p.t.length + 3), x = [X, X.map(t => one(t)?.h || t)].map(y => ` ${y.join(' ')} `); return no.some(c => x.some(y => y.includes(` ${c} `))); }; // e.g. "take up to two hours" is not "take up"
  const POSS = /^(my|your|his|her|its|our|their|one)$/;
  const SELF = /^(myself|yourself|himself|herself|itself|ourselves|yourselves|themselves|oneself)$/;
  const fits = (t, p) => t === p || (p === 'oneself' ? SELF.test(t) : p === "one's" ? POSS.test(t) : one(t)?.h === p);
  // the longest group of neighbouring words around word i that means something of its own
  const group = (T, i) => { let best = null; for (let a = Math.max(0, i - 5); a <= i; a++) for (const f of new Set([T[a], one(T[a])?.h])) for (const p of multi.get(f) || []) if (a + p.t.length > i && a + p.t.length <= T.length && p.t.every((x, k) => fits(T[a + k], x)) && p.t.length > (best?.n || 1) && (!solo.has(p.h) || T.length === p.t.length) && !by(T, a, p)) best = { h: p.h, pos: p.pos, tr: p.tr, a, n: p.t.length }; return best; };
  // passage P may give a word another sense and name groups of its own
  const look = (T, i, P) => {
    const own = P?.w[T[i]], base = one(T[i]), word = own ? { h: own[0], pos: own[1], tr: own[2], gen: base && base.tr !== own[2] && base.h === own[0] ? base.tr : '', rare: base?.rare, fn: base?.fn && base.h === own[0] } : base || null;
    let g = null; for (const [s, h, pos, tr] of P?.ph || []) { const t = tokens(s); for (let a = Math.max(0, i - t.length + 1); a <= i; a++) if (t.length > (g?.n || 1) && t.every((x, k) => x === T[a + k])) g = { h, pos, tr, a, n: t.length }; }
    return { word, group: g || group(T, i) };
  };
  return { look, one };
}

let data, dic, dicOf; export const load = () => data ||= fetch('data/gloss.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { data = null; return null; });
// el: the answered question, out: where the meaning appears
export function attach({ el, out, pass, C, st, rec }) {
  load().then(D => {
    if (!out.isConnected) return; if (!D) { out.innerHTML = '<p class="ask">Sözlük açılamadı. İnternete bağlanınca bir kez aç, sonra çevrimdışı da çalışır.</p>'; return; }
    if (dicOf !== C.deck) { dic = dictionary(C, D); dicOf = C.deck; }
    const P = D.p[pass], blocks = [...el.querySelectorAll('#pt, #stem, .opt > span[lang=en]')], B = [];
    for (const b of blocks) {
      const all = [], cut = [0]; let gap = ''; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('[lang]').lang === 'en' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), N = []; while (w.nextNode()) N.push(w.currentNode);
      for (const n of N) { const f = document.createDocumentFragment(); let at = 0; for (const m of n.data.matchAll(TOKEN)) { gap += n.data.slice(at, m.index); if (all.length && BREAK.test(gap)) cut.push(all.length); gap = ''; f.append(n.data.slice(at, m.index)); const s = document.createElement('span'); s.className = 't'; s.textContent = m[0]; f.append(s); all.push(s); at = m.index + m[0].length; } gap += n.data.slice(at); f.append(n.data.slice(at)); n.replaceWith(f); }
      B.push({ b, all, cut, T: all.map(s => norm(s.textContent)), P: b.id === 'pt' ? P : null });
    }
    const flat = B.flatMap(x => x.all); let cur = null, alone = false, on = [];
    const show = s => {
      const x = B.find(x => x.all.includes(s)), i = x.all.indexOf(s), from = x.cut.findLast(c => c <= i), r = dic.look(x.T.slice(from, x.cut.find(c => c > i)), i - from, x.P); if (r.group) r.group.a += from; 
      alone = cur === s && !!r.group && !alone; cur = s;
      const g = !alone && r.group, hit = g || r.word; on.forEach(y => y.classList.remove('on')); on = g ? x.all.slice(g.a, g.a + g.n) : [s]; on.forEach(y => y.classList.add('on')); quiet(); s.scrollIntoView({ block: 'nearest' });
      if (!hit || hit.pos === 'özel ad') { out.innerHTML = `<div class="gw"><p><b lang="en">${esc(s.textContent)}</b></p><p>${hit && hit.tr !== '-' ? `${esc(hit.tr)} <span class="soft small">özel ad</span>` : 'Özel ad.'}</p></div>`; return; }
      const c = st.cards[hit.h], inDeck = C.W[hit.h], small = [hit.gen && 'Genel anlamı: ' + esc(hit.gen), g && r.word && r.word.pos !== 'özel ad' && `Yalnız <button class="text" id="g1" lang="en">${esc(s.textContent)}</button>`, !g && hit.of && `Listendeki akrabası: <span lang="en">${esc(hit.of)}</span>`, !g && !inDeck && hit.rare && 'Seyrek bir kelime, eklemesen de olur'].filter(Boolean);
      const adding = () => st.added[hit.h], today = () => Object.values(st.added).filter(a => a.ts >= E.startOfDay(Date.now())).length, label = () => c ? /ogrendin|biliyordun/.test(E.wordState(c)) ? 'Unutmuşum, tekrar sor' : 'Kartlarında' : adding() ? 'Eklendi, geri al' : 'Kartlarıma ekle';
      out.innerHTML = `<div class="gw"><p><b lang="en">${esc(hit.h)}</b> <span class="soft small">${esc(hit.pos)}</span>${canSpeak ? `<button class="text" id="gs" aria-label="Dinle">${ICON.say}</button>` : ''}</p><p class="gt">${esc(hit.tr)}</p>${small.length ? `<p class="soft small">${small.join(' · ')}</p>` : ''}</div>${hit.fn && !g || /^(sayı|kısaltma|zamir|belirteç)$/.test(hit.pos) || hit.h.includes('…') ? '' : `<button class="alt" id="ga" aria-pressed="${!!adding()}">${label()}</button>`}`;
      if (out.querySelector('#gs')) out.querySelector('#gs').onclick = () => speak('«' + hit.h + '»');
      if (out.querySelector('#g1')) out.querySelector('#g1').onclick = () => show(s);
      const ga = out.querySelector('#ga'); if (!ga) return; if (c && !/ogrendin|biliyordun/.test(E.wordState(c))) ga.disabled = true;
      ga.onclick = async () => {
        ga.disabled = true;
        if (c) { await rec('card', { w: hit.h, g: 0 }); ga.textContent = 'Bugün tekrar gelecek'; return; }
        const off = adding(); await rec('add', off ? { w: hit.h, on: 0 } : { w: hit.h, on: 1, ...(C.base[hit.h] ? {} : { c: { pos: hit.pos, tr: hit.tr, ...example(x, i, g) } }) });
        ga.disabled = false; ga.textContent = label(); ga.setAttribute('aria-pressed', !off); if (!off && today() === LIMIT) toast(`Bugün ${LIMIT} kelime ekledin, bu kadarı yeter. Fazlası sıraya girer.`);
      };
    };
    // the sentence the word was met in becomes the example on its card
    const example = (x, i, g) => {
      const a = g ? g.a : i, z = a + (g ? g.n : 1) - 1, whole = x.b.cloneNode(true); whole.querySelectorAll('small').forEach(s => s.remove()); const text = whole.textContent, r = document.createRange(); r.setStart(x.b, 0); r.setEndBefore(x.all[a]); const from = r.toString().length; r.setEndAfter(x.all[z]); const form = r.toString().slice(from);
      let at = 0; for (const s of sentences(text)) { const k = text.indexOf(s, at); at = k + s.length; if (from >= k && from < at) { const ex = s.replace(/\s+/g, ' ').trim(); return ex.split(' ').length > 4 && !/-{3,}|–{2,}/.test(ex) && ex.length <= 400 && ex.includes(form) ? { ex, form } : { ex: '', form: '' }; } }
      return { ex: '', form: '' };
    };
    // a finger is wider than the space between two words: take the nearest one
    const near = (x, y) => { let best = null, d = 16; for (const s of flat) for (const r of s.getClientRects()) { const k = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (k < d) { d = k; best = s; } } return best; };
    el.onclick = e => { if (e.target.closest('button, a, summary') || !getSelection().isCollapsed) return; const s = e.target.closest('.t') || (e.target.closest('#pt, #stem, .opt') && near(e.clientX, e.clientY)); if (s) show(s); };
    el.classList.add('tap'); out.step = d => { const k = flat.indexOf(cur); alone = false; const s = flat[k < 0 ? (d > 0 ? 0 : flat.length - 1) : Math.max(0, Math.min(flat.length - 1, k + d))]; cur = null; show(s); };
  });
}
