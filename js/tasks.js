// Activities: one question or exercise, anywhere on a page. Every kind calls done(ok) once.
import { $, esc, rich, md, gapify, fill } from './ui.js';
import * as E from './engine.js';
const L = 'ABCDE';
// an explanation that says "the second option" is only true while the options keep their places
export const PLACED = /(^|[^\p{L}])(([İi]lk|[Bb]irinci|[İi]kinci|[Üü]çüncü|[Dd]ördüncü|[Ss]on) (iki )?(şık|seçenek|cümle|söz|mesaj)|([Bb]irinci|[İi]kinci|[Üü]çüncü|[Dd]ördüncü|[Ss]onuncu)s[iıuü]|[Ss]on ikisi)/u;
// a question may be asked in Turkish about an English sentence given in «»; a whole paragraph gets lines of its own, one for each numbered sentence
export const stem = s => rich(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/«(.+?)»/g, (_, x) => `<i lang="en"${/\(II\)/.test(x) ? ` class="par">${x.split(/ (?=\([IV]+\) )/).map(y => `<span>${y}</span>`).join(' ')}` : x.length > 150 ? ` class="par">${x}` : `>${x}`}</i>`), tongue = s => /[çğıöşüİ]/i.test(s.replace(/«.+?»/g, '')) ? 'tr' : 'en';
// typed answers: capitals, spaces, a final stop and Turkish ı never make a right answer wrong
export const same = s => s.replace(/[İIı]/g, 'i').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/[\s.,;!?]+$/, '').trim();
const plain = s => same(s).replace(/[.,;:!?"“”()]/g, '').replace(/\s+/g, ' ');
const verdict = (ok, q, html = '') => `<p><strong>${ok ? 'Doğru.' : 'Yanlış.'}</strong> ${html}${md(q.why || '')}</p>`;
export const KIND = { mc: 'Dene', write: 'Yaz', err: 'Hatayı bul', sort: 'Ayır', match: 'Eşleştir', order: 'Cümleyi kur', find: 'Bul', kur: 'Kendin yaz', walk: 'Adım adım' };

const both = q => q.pair ? `<div class="both"><p class="soft small">${q.cut ? 'Metinden, kısaltılmış' : 'Metin'}</p><p lang="en">${rich(q.pair[0])}</p><p class="soft small">Yeni hâli</p><p lang="en"><strong>${rich(q.pair[1])}</strong></p></div>` : ''; // a sentence of a text and its changed version
const buttons = (opts, order) => `<div class="opts" role="group" aria-label="Şıklar">${order.map((o, k) => `<button class="opt" data-o="${o}"><i>${L[k]}</i><span lang="${tongue(opts[o])}">${stem(opts[o])}</span></button>`).join('')}</div>`;
const mark = (B, right, chosen) => B.forEach(x => { x.disabled = true; if (+x.dataset.o === right) x.classList.add('right'); else if (x === chosen) x.classList.add('wrong'); });

const KINDS = {
  mc(el, q, { seed, end }) {
    const own = q.opts.map((_, i) => i), order = q.keep || PLACED.test(q.why) || q.opts.every(o => /^[IV]+$/.test(o)) ? own : E.shuffle(own, E.hash(q.q) + seed);
    el.innerHTML = `${both(q)}<p class="stem" lang="${tongue(q.q)}">${gapify(stem(q.q))}</p>${buttons(q.opts, order)}<div class="fb" aria-live="polite"></div>`;
    const B = [...el.querySelectorAll('.opt')]; B.forEach(b => b.onclick = () => { const o = +b.dataset.o; mark(B, q.ans, b); if (/-{4}/.test(q.q)) $('.stem', el).innerHTML = fill(q.q, q.opts[q.ans], 0, stem(q.q)); end(o === q.ans); });
  },
  write(el, q, { focus, end }) {
    el.innerHTML = `<p class="stem" lang="${tongue(q.q)}">${gapify(stem(q.q))}</p><form class="wr"><input aria-label="Boşluğa gelecek sözcükler" lang="en" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Boşluğu yaz"><button class="go">Kontrol et</button></form><div class="fb" aria-live="polite"></div>`;
    const f = $('form', el), i = $('input', el); if (focus) i.focus({ preventScroll: true });
    f.onsubmit = e => { e.preventDefault(); if (i.readOnly || !i.value.trim()) return i.focus(); const ok = q.ans.some(a => same(a) === same(i.value)); i.readOnly = true; i.blur(); i.defaultValue = i.value; i.classList.add(ok ? 'right' : 'wrong'); $('button', f).remove(); $('.stem', el).innerHTML = fill(q.q, q.ans[0], 0, stem(q.q)); end(ok, ok ? '' : `<ins lang="en">${q.ans.map(esc).join('</ins> ya da <ins lang="en">')}</ins>. `); };
  },
  err(el, q, { end }) {
    let k = -1; el.innerHTML = `<p class="soft small">Hatalı parçaya dokun.</p><p class="stem pcs" lang="${tongue(q.q)}">${esc(q.q).replace(/\[\[(.+?)\]\]/g, (_, x) => `<button class="pc" data-k="${++k}">${x}</button>`).replace(/«(.+?)»/g, (_, x) => `<i lang="en"${/<button/.test(x) ? ' class="par"' : ''}>${x}</i>`)}</p><div class="fb" aria-live="polite"></div>`;
    const B = [...el.querySelectorAll('.pc')]; B.forEach(b => b.onclick = () => { const ok = +b.dataset.k === q.ans; B.forEach(x => x.disabled = true); B[q.ans].classList.add('was'); B[q.ans].insertAdjacentHTML('afterend', ` <ins>${esc(q.fix)}</ins>`); if (!ok) b.classList.add('wrong'); end(ok); });
  },
  // each line goes into one of two or three groups
  sort(el, q, { end }) {
    let left = q.items.length, bad = 0;
    el.innerHTML = `<p class="stem">${gapify(md(q.q))}</p><ul class="so">${q.items.map(([x], i) => `<li><p lang="${tongue(x)}">${gapify(stem(x)).replace(/_{2,}/g, '<span class="gap">----</span>')}</p><div role="group" aria-label="Grup">${q.bins.map((b, k) => `<button class="chip" data-i="${i}" data-k="${k}">${md(b)}</button>`).join('')}</div></li>`).join('')}</ul><div class="fb" aria-live="polite"></div>`;
    el.querySelectorAll('.so button').forEach(b => b.onclick = () => { const i = +b.dataset.i, B = [...b.parentNode.children], r = q.items[i][1]; if (+b.dataset.k !== r) { b.classList.add('wrong'); bad++; } B[r].classList.add('right'); B.forEach(x => x.disabled = true); if (!--left) end(bad <= 1, bad ? `${q.items.length} taneden ${q.items.length - bad} tanesini doğru ayırdın. ` : ''); });
  },
  match(el, q, { seed, end }) {
    let sel = null, left = q.pairs.length, bad = 0; const n = q.pairs.map((_, i) => i), R = E.shuffle(n, E.hash(q.pairs[0][0]) + seed + 5);
    el.innerHTML = `<p class="stem">${gapify(md(q.q))}</p><div class="eg">${[n, R].map((o, s) => `<div>${o.map(i => `<button data-s="${s}" data-i="${i}" aria-pressed="false" lang="${tongue(q.pairs[i][s])}">${stem(q.pairs[i][s])}</button>`).join('')}</div>`).join('')}</div><div class="fb" aria-live="polite"></div>`;
    const off = () => { sel?.setAttribute('aria-pressed', false); sel = null; };
    el.querySelectorAll('.eg button').forEach(b => b.onclick = () => {
      if (!sel || sel.dataset.s === b.dataset.s) { const again = sel === b; off(); if (!again) { sel = b; b.setAttribute('aria-pressed', true); } return; }
      const a = sel; off(); if (a.dataset.i === b.dataset.i) { const no = q.pairs.length - --left; for (const x of [a, b]) { x.disabled = true; x.dataset.n = no; } if (!left) end(bad <= 1, bad ? `${bad} kez yanlış eşleştirdin. ` : ''); }
      else { bad++; for (const x of [a, b]) { x.classList.remove('no'); void x.offsetWidth; x.classList.add('no'); } }
    });
  },
  order(el, q, { seed, end }) {
    const all = E.shuffle([...q.words, ...(q.extra || [])], E.hash(q.q) + seed), on = []; let tries = 0;
    el.innerHTML = `<p class="stem">${gapify(md(q.q))}</p>${q.extra?.length ? `<p class="soft small">${q.extra.length === 1 ? 'Bir parça' : q.extra.length + ' parça'} fazladan verildi.</p>` : ''}<div class="ln" lang="en" aria-label="Cümlen"></div><div class="pl" lang="en">${all.map((w, i) => `<button class="chip" data-i="${i}">${esc(w)}</button>`).join('')}</div><p class="acts"><button class="go" disabled>Kontrol et</button></p><div class="fb" aria-live="polite"></div>`;
    const line = $('.ln', el), go = $('.go', el), B = [...el.querySelectorAll('.pl button')], fb = $('.fb', el), draw = () => { line.innerHTML = on.map(i => `<button class="chip" data-i="${i}">${esc(all[i])}</button>`).join(''); B.forEach((b, i) => b.disabled = on.includes(i)); go.disabled = !on.length; line.querySelectorAll('button').forEach(b => b.onclick = () => { on.splice(on.indexOf(+b.dataset.i), 1); draw(); }); };
    B.forEach((b, i) => b.onclick = () => { on.push(i); fb.innerHTML = ''; draw(); }); draw();
    go.onclick = () => { const ok = q.ans.some(a => plain(a) === plain(on.map(i => all[i]).join(' '))); if (!ok && !tries++) { fb.innerHTML = '<p><strong>Henüz değil.</strong> Bir parça yanlış yerde ya da fazla. Dokunup geri alabilirsin.</p>'; return; } $('.pl', el).remove(); go.parentNode.remove(); line.querySelectorAll('button').forEach(b => b.disabled = true); line.classList.add(ok ? 'right' : 'wrong'); end(ok, ok ? '' : `<ins lang="en">${esc(q.ans[0])}.</ins> `); };
  },
  // tap every piece that fits, then check
  find(el, q, { end }) {
    let k = -1; el.innerHTML = `<p class="stem">${gapify(md(q.q))}</p><p class="stem pcs" lang="en">${esc(q.text).replace(/\[\[(.+?)\]\]/g, (_, x) => `<button class="pc" data-k="${++k}" aria-pressed="false">${x}</button>`)}</p><p class="acts"><button class="go" disabled>Kontrol et</button></p><div class="fb" aria-live="polite"></div>`;
    const B = [...el.querySelectorAll('.pc')], go = $('.go', el), on = b => b.getAttribute('aria-pressed') === 'true';
    B.forEach(b => b.onclick = () => { b.setAttribute('aria-pressed', !on(b)); go.disabled = !B.some(on); });
    go.onclick = () => { const ok = B.every((b, i) => on(b) === q.ok.includes(i)); B.forEach((b, i) => { b.disabled = true; b.classList.toggle('right', q.ok.includes(i)); b.classList.toggle('wrong', on(b) && !q.ok.includes(i)); }); go.parentNode.remove(); end(ok); };
  },
  // a whole sentence of one's own: other wordings may be right too, so the learner judges what the list does not know
  kur(el, q, { end }) {
    const lang = q.tr ? 'tr' : 'en';
    el.innerHTML = `<p class="stem">${gapify(md(q.q))}</p>${q.tip ? `<details class="tip"><summary>İpucu</summary><p>${md(q.tip)}</p></details>` : ''}<form class="wr"><textarea rows="2" aria-label="Cümlen" lang="${lang}" autocapitalize="sentences" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Cümleni yaz"></textarea><button class="go">Kontrol et</button></form><div class="fb" aria-live="polite"></div>`;
    const f = $('form', el), i = $('textarea', el); i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
    f.onsubmit = e => {
      e.preventDefault(); const v = i.value.trim(); if (i.readOnly || !v) return i.focus(); const ok = q.ans.some(a => plain(a) === plain(v)); i.readOnly = true; i.blur(); i.defaultValue = i.value; $('button', f).remove();
      const models = `<ins lang="${lang}">${q.ans.slice(0, 3).map(esc).join(`</ins> ya da <ins lang="${lang}">`)}</ins>`; if (ok) { i.classList.add('right'); return end(true, q.ans.length > 1 ? `Şöyle de olur: ${q.ans.filter(a => plain(a) !== plain(v)).slice(0, 2).map(a => `<ins lang="${lang}">${esc(a)}</ins>`).join(' ')} ` : ''); }
      const near = q.ans.map(a => [a, diff(v, a)]).sort((a, b) => b[1].hit - a[1].hit)[0];
      $('.fb', el).innerHTML = `<p class="soft small">Senin cümlen</p><p lang="${lang}">${near[1].html}</p><p class="soft small">Beklediğim</p><p>${models}</p><p>${md(q.why)}</p><p><strong>Seninki de aynı şeyi doğru biçimde söylüyor mu?</strong></p><p class="acts"><button class="alt" data-v="1">Evet, doğru</button><button class="alt" data-v="0">Hayır, eksiğim var</button></p>`;
      el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const y = b.dataset.v === '1'; i.classList.add(y ? 'right' : 'miss1'); b.parentNode.previousElementSibling.remove(); b.parentNode.remove(); end(y, null); });
    };
  },
  // a decision made in small steps
  walk(el, q, { seed, end }) {
    let i = 0, bad = 0; el.innerHTML = `<p class="stem" lang="${tongue(q.q)}">${gapify(stem(q.q))}</p><ol class="wk"></ol><div class="fb" aria-live="polite"></div>`;
    const next = () => {
      const s = q.steps[i]; if (!s) { $('.stem', el).innerHTML = `<ins>${esc(q.end)}</ins>`; return end(bad < 2 && bad < q.steps.length, ''); }
      const li = document.createElement('li'), order = E.shuffle(s.opts.map((_, k) => k), E.hash(s.ask) + seed); li.innerHTML = `<p><strong>${md(s.ask)}</strong></p><div class="ch" role="group">${order.map(o => `<button class="chip" data-o="${o}" lang="${tongue(s.opts[o])}">${stem(s.opts[o])}</button>`).join('')}</div>`; $('.wk', el).append(li);
      const B = [...li.querySelectorAll('button')]; B.forEach(b => b.onclick = () => { if (+b.dataset.o !== s.ans) bad++; mark(B, s.ans, b); li.insertAdjacentHTML('beforeend', `<p class="soft">${md(s.x)}</p>`); i++; next(); li.nextElementSibling?.scrollIntoView({ block: 'nearest' }); });
    }; next();
  },
};
// words of the learner that the model does not have
function diff(a, b) {
  const A = a.split(/\s+/), X = A.map(plain), Y = b.split(/\s+/).map(plain), T = X.map(() => Array(Y.length + 1).fill(0)); T.push(Array(Y.length + 1).fill(0));
  for (let i = X.length - 1; i >= 0; i--) for (let j = Y.length - 1; j >= 0; j--) T[i][j] = X[i] === Y[j] ? 1 + T[i + 1][j + 1] : Math.max(T[i + 1][j], T[i][j + 1]);
  const out = []; for (let i = 0, j = 0; i < X.length;) { if (j < Y.length && X[i] === Y[j]) { out.push(esc(A[i++])); j++; } else if (j < Y.length && T[i][j + 1] >= T[i + 1][j]) j++; else out.push(`<mark class="df">${esc(A[i++])}</mark>`); } return { html: out.join(' '), hit: T[0][0] };
}
export function ask(el, q, { seed = 0, done, focus } = {}) {
  let out = false; KINDS[q.t](el, q, { seed, focus, end: (ok, html = '') => { if (out) return; out = true; if (html !== null) $('.fb', el).innerHTML = verdict(ok, q, html); done?.(ok); } });
}
// the sentence with its answer in place
export const solved = q => {
  if (q.t === 'err') { let k = -1; return esc(q.q).replace(/\[\[(.+?)\]\]/g, (_, x) => ++k === q.ans ? `<del>${x}</del> <ins>${esc(q.fix)}</ins>` : x).replace(/«(.+?)»/g, '<i lang="en">$1</i>'); }
  if (q.t === 'find') { let k = -1; return esc(q.text).replace(/\[\[(.+?)\]\]/g, (_, x) => q.ok.includes(++k) ? `<ins>${x}</ins>` : x); }
  if (q.t === 'sort') return `<ul>${q.items.map(([x, k]) => `<li>${stem(x).replace(/_{2,}/g, '----')} <ins>${md(q.bins[k])}</ins></li>`).join('')}</ul>`;
  if (q.t === 'match') return `<ul>${q.pairs.map(([a, b]) => `<li>${stem(a)} <ins>${stem(b)}</ins></li>`).join('')}</ul>`;
  if (q.t === 'order' || q.t === 'kur') return `<ins>${esc(q.ans[0])}</ins>`; if (q.t === 'walk') return `<ins>${esc(q.end)}</ins>`;
  const a = q.t === 'mc' ? q.opts[q.ans] : q.ans[0]; return /-{4}/.test(q.q) ? fill(q.q, a, 0, stem(q.q)) : `${both(q)}${stem(q.q)} <ins>${stem(a)}</ins>`;
};
export const press = (el, key) => { const k = L.indexOf(key.toUpperCase()), n = k >= 0 ? k : '12345'.indexOf(key); if (n >= 0) el.querySelectorAll('.opt:not(:disabled), .pc:not(:disabled)')[n]?.click(); };
