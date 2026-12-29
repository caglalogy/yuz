// The playful side: a full-screen feed to scroll instead of social media, and a matching board.
import { $, esc, rich, md, mmss, ICON, speak, quiet, canSpeak, around } from './ui.js';
import * as E from './engine.js';
import * as run from './run.js';
const L = 'ABCD', toks = s => s.toLowerCase().split(/[,;/()]| ve | veya /).map(x => x.trim()).filter(x => x.length > 2);
const brief = t => t.replace(/\s*\([^)]*\)\s*/g, ' ').split(/\s*[,;]\s*/).map(x => x.trim()).filter(Boolean).slice(0, 2).join(', ') || t; // short enough for a tile
const clash = (a, b) => a.syn.includes(b.w) || b.syn.includes(a.w) || a.syn.some(x => b.syn.includes(x)) || toks(a.tr).some(x => toks(b.tr).includes(x));

// ---------- pairs for matching: every right side fits exactly one left side ----------
export const MODES = { es: ['Eş anlam', 'Aynı anlama gelen iki kelimeyi bul'], zit: ['Zıt anlam', 'Birbirinin tersi olan iki kelimeyi bul'], tr: ['Türkçesi', 'Kelimeyi Türkçesiyle eşle'], edat: ['Edat', 'Fiil ya da sıfatı edatıyla eşle'], kes: ['Kelime eşi', 'Fiili birlikte kullanıldığı isimle eşle'] };
const PREP = /^(\S+) (to|for|of|from|with|on|in|at|by|into|against|about|over|towards|upon)$/;
export function pairs(C, st, mode, n, seed, skip = new Set()) {
  const all = mode === 'kes' ? C.words.filter(w => w.pos === 'kelime eşi' && !/^(sifat|zarf)$/.test(w.g)).map(w => ({ w, a: w.w.slice(0, w.w.indexOf(' ')), b: w.w.slice(w.w.indexOf(' ') + 1) })) : mode === 'edat' ? C.words.map(w => ({ w, m: w.w.match(PREP) })).filter(x => x.m && x.w.pos !== 'öbek fiil').map(x => ({ w: x.w, a: x.m[1], b: x.m[2] })) : C.words.filter(w => mode === 'es' ? w.s : mode === 'zit' ? w.ant?.length : w.pos !== 'bağlaç').map(w => ({ w, a: w.w, b: mode === 'es' ? w.s : mode === 'zit' ? w.ant[0] : brief(w.tr) }));
  const has = new Set(C.words.map(w => w.w)), now = Date.now(), sh = st.feed.words;
  const key = (x, i) => { const c = st.cards[x.w.w]; return (skip.has(x.w.w) ? -9 : 0) + (sh[x.w.w] ? 1.6 : 0) + (c ? c.due <= now ? 1.2 : 1 : 1 - i / all.length) + E.rnd(E.hash(x.w.w) + seed) * 1.1; };
  const W = new Map(C.words.map(w => [w.w, w])), near = (t, w) => t === w.w || t === w.s || w.syn.includes(t); // a right side that also fits another left side would make two answers correct
  const suits = (b, y) => { const h = W.get(b); if (mode === 'zit') return y.ant.some(a => a === b || (h && near(a, h)) || (W.get(a) && near(b, W.get(a)))); return near(b, y) || !!(h && clash(h, y)); };
  const out = []; for (const x of all.map((x, i) => [x, key(x, i)]).sort((p, q) => q[1] - p[1]).map(p => p[0])) {
    if (out.length === n) break;
    if (out.some(y => y.a === x.a || y.b === x.b || y.a === x.b || y.b === x.a || (mode === 'edat' || mode === 'kes' ? has.has(`${y.a} ${x.b}`) || has.has(`${x.a} ${y.b}`) || x.w.alt?.includes(y.a) || x.w.alt2?.includes(y.a) || y.w.alt?.includes(x.a) || y.w.alt2?.includes(x.a) : clash(x.w, y.w) || suits(x.b, y.w) || suits(y.b, x.w)))) continue; out.push(x);
  }
  return out;
}
export function board(el, P, seed, { onWrong, onDone }) {
  const tr = P.every(p => p.b === brief(p.w.tr)), R = E.shuffle(P.map((_, i) => i), seed); let a = null, left = P.length;
  el.innerHTML = `<div class="bd">${[P.map((_, i) => i), R].map((ix, s) => `<div>${ix.map(i => `<button data-s="${s}" data-i="${i}" lang="${s && tr ? 'tr' : 'en'}" aria-pressed="false">${esc(s ? P[i].b : P[i].a)}</button>`).join('')}</div>`).join('')}</div>`;
  const B = [...el.querySelectorAll('button')], off = () => { a?.setAttribute('aria-pressed', false); a = null; };
  B.forEach(b => b.onclick = () => {
    if (b.disabled) return; if (a === b) return off(); if (!a || a.dataset.s === b.dataset.s) { off(); a = b; b.setAttribute('aria-pressed', true); return; }
    const x = a; off();
    if (x.dataset.i === b.dataset.i) { for (const t of [x, b]) { t.disabled = true; t.classList.add('ok'); } if (!--left) onDone(); }
    else { for (const t of [x, b]) { t.classList.remove('no'); void t.offsetWidth; t.classList.add('no'); setTimeout(() => t.classList.remove('no'), 450); } onWrong(P[+(x.dataset.s === '0' ? x : b).dataset.i]); }
  });
}
export function match({ C, st, mode, rounds = 6, size = 5, done }) {
  const used = new Set(), miss = new Map(), t0 = Date.now(), old = st.match[mode]?.best; let k = 0, iv, over = false;
  run.open({ onClose: () => done(null) }); const ck = () => { $('#clock').textContent = mmss((Date.now() - t0) / 1000); }; iv = setInterval(ck, 500);
  const next = () => {
    run.setP(k / rounds); if (k >= rounds) return finish(); const P = pairs(C, st, mode, size, t0 % 9973 + k, used); P.forEach(p => used.add(p.w.w));
    $('#w').innerHTML = `<div class="mt"><p class="soft small">${k + 1} / ${rounds} · ${MODES[mode][1]}</p><div id="bd"></div></div>`; board($('#bd'), P, t0 + k, { onWrong: p => miss.set(p.w.w, p), onDone: () => { k++; setTimeout(() => $('#bd') && next(), 420); } });
  };
  const finish = () => {
    over = true; clearInterval(iv); const ms = Date.now() - t0, clean = !miss.size, rec = clean && (!old || ms < old); run.wire({ end: () => done({ m: mode, ms, n: rounds * size, miss: [...miss.keys()] }) });
    $('#w').innerHTML = `<div class="score" style="margin-top:1rem"><b>${mmss(ms / 1000)}</b><p><strong>${clean ? rec && old ? 'Yeni rekorun, hatasız.' : 'Hatasız bitirdin.' : `${miss.size} eşte takıldın.`}</strong><br>${old ? `En iyi hatasız süren ${mmss(old / 1000)}.` : 'Rekor için hatasız bitirmek gerekir.'}</p></div>${miss.size ? `<section><h2>Bir daha bak</h2><div class="miss">${[...miss.values()].map(p => `<div><p lang="en"><b>${esc(p.w.w)}</b> ${mode === 'zit' ? '↔' : mode === 'edat' ? '' : '='} ${mode === 'edat' ? '' : `<span lang="${mode === 'tr' ? 'tr' : 'en'}">${esc(p.b)}</span>`}</p><p class="soft">${esc(p.w.tr)}</p></div>`).join('')}</div><p class="soft small">Bu kelimeler kart çalışmanda öne alındı.</p></section>` : ''}`;
    $('#f').innerHTML = `<button class="go" id="nx">Bitir</button>`; $('#nx').onclick = run.close; run.top();
  };
  run.wire({ clean: () => clearInterval(iv), keys: e => { if (over && e.key === 'Enter') $('#nx')?.click(); } }); next();
}

// ---------- the feed ----------
const NAME = { soz: 'Kelime', due: 'Tekrar zamanı', ters: 'Eş mi, zıt mı?', hata: 'Hatalı parçaya dokun', bag: 'Hangi bağlaç?', kural: 'Hangisi doğru?', ikiz: 'Karışan ikili', ayni: 'Aynı şeyi mi söylüyor?', ceviri: 'Doğru çeviri hangisi?', merak: 'Bunu biliyor muydun?', esle: 'Eşleştir', kes: 'Hangisi birlikte gider?',
  fiil: 'Cümlenin ana fiili hangisi?', neden: 'Bu şık neden yanlış?', anlam: 'Burada ne demek?', iliski: 'İki cümle arasındaki ilişki ne?', isaret: 'Vurgulu kelime neyin yerine geçiyor?', once: 'Bu cümleden hemen önce ne vardı?', ayri: 'Hangi cümle buraya ait değil?', konus: 'Eksik cevabı sonraki sözden bul' };
const CHECKS = ['Nerede yazıyor?', 'Aynı kişi, aynı şey mi?', 'Aynı bağ mı?', 'Aynı güç, aynı yön mü?']; // the four questions of the lesson on wrong options
const mark = t => esc(t).replace(/\*\*\.\.\.\*\*/, '<b class="gp">____</b>').replace(/\*\*(.+?)\*\*/g, '<b class="hw">$1</b>');
const TURN = ['due', 'kural', 'anlam', 'soz', 'merak', 'due', 'neden', 'kes', 'bag', 'soz', 'iliski', 'due', 'fiil', 'esle', 'soz', 'ters', 'ceviri', 'due', 'isaret', 'hata', 'once', 'merak', 'konus', 'due', 'ayni', 'ayri', 'soz', 'anlam', 'ikiz', 'due', 'bag', 'esle'], FIELD = ['f1', 'f2', 'f3', 'f0'];
export function deck(C, st, seed) { // endless, never runs dry: unseen cards first, then the ones seen longest ago; wrong ones sooner
  const by = {}; for (const c of C.feed) if (!c.m || st.ders[c.m]?.sok) (by[c.k] ||= []).push(c); // cards on a text of the day wait until the text has been opened, then they come first
  const F = st.feed.seen, out = new Set(); let n = 0, w = 0;
  const pick = l => { const s = c => { const f = F[c.id]; return (out.has(c.id) ? 1e6 : 0) + (f ? f.ok ? 200 + f.last / 1e12 : 60 : c.m ? -60 : 0) + E.rnd(E.hash(c.id) + seed) * 50; }; const c = l.reduce((a, b) => s(b) < s(a) ? b : a); out.add(c.id); return c; };
  const others = (x, k) => { const ok = C.words.filter(y => y.w !== x.w && !clash(x, y)), same = ok.filter(y => y.pos === x.pos); return E.shuffle(same.length > 8 ? same : ok, seed + n).slice(0, k); };
  const due = E.dueCards(st, Date.now()).filter(x => C.W[x]), known = C.words.filter(x => st.cards[x.w]), fresh = [...C.words.filter(x => !st.cards[x.w] && st.feed.words[x.w]), ...C.words.filter(x => !st.cards[x.w] && !st.feed.words[x.w])];
  const word = () => { const x = fresh[w++ % Math.max(1, fresh.length)] || C.words[w % C.words.length], o = E.shuffle([x, others(x, 1)[0]], seed + n); return { k: 'soz', w: x, opts: o.map(y => y.tr), ans: o.indexOf(x), id: 'w:' + x.w }; };
  const make = {
    due() { const x = C.W[due.shift()]; if (!x) return word(); const gap = x.d && (/^(edatlı yapı|bağlaç|kelime eşi)$/.test(x.pos) || st.cards[x.w].box >= 2), o = E.shuffle(gap ? [x.form, ...x.d.slice(0, 3)] : [x.tr, ...others(x, 3).map(y => y.tr)], seed + n); return { k: 'due', w: x, gap, other: st.cards[x.w].box >= 2, opts: o, ans: o.indexOf(gap ? x.form : x.tr), real: 1 }; },
    soz: word,
    ters() { const l = known.filter(x => x.ant?.length && x.s), x = pick((l.length > 25 ? l : C.words.filter(y => y.ant?.length && y.s)).map(x => ({ id: 't:' + x.w, x }))).x, z = E.rnd(seed + n * 31) < .5; return { k: 'ters', w: x, b: z ? x.ant[0] : x.s, opts: ['Eş anlamlı', 'Zıt anlamlı'], ans: z ? 1 : 0, id: 't:' + x.w }; },
    kes() { const l = C.words.filter(x => x.pos === 'kelime eşi'); if (!l.length) return word(); const x = pick(l.map(x => ({ id: 'k:' + x.w, x }))).x, o = E.shuffle([x.form, ...x.d.slice(0, 2)], seed + n); return { k: 'kes', w: x, gap: 1, opts: o, ans: o.indexOf(x.form), id: 'k:' + x.w }; },
    esle() { const m = ['es', 'zit', 'tr', 'edat', 'kes'][Math.floor(E.rnd(seed + n) * 5)]; return { k: 'esle', m, P: pairs(C, st, m, 4, seed + n) }; },
  };
  return () => { const k = TURN[n % TURN.length]; n++; return make[k] ? make[k]() : by[k]?.length ? { ...pick(by[k]) } : word(); };
}
export function feed({ C, st, rec, topic, plan, done }) {
  const seed = Date.now() % 1e6, next = deck(C, st, seed), log = [], again = [], d0 = st.feed.days[E.startOfDay(Date.now())]?.n || 0; let made = 0, answered = 0, streak = 0, top = 0, leave = null;
  run.open({ cls: 'feed', onClose: () => (leave || done)() }); $('#foot').remove(); const body = $('#body'); body.innerHTML = ''; body.setAttribute('aria-label', 'Kartlar'); body.setAttribute('role', 'region');
  $('#run header .p').outerHTML = '<div class="strip" id="sp" aria-hidden="true"></div>'; const strip = () => { const row = log.slice(Math.floor((log.length - (log.length % 10 ? 0 : log.length ? 1 : 0)) / 10) * 10); $('#sp').innerHTML = Array.from({ length: 10 }, (_, i) => `<i class="${row[i] === undefined ? '' : row[i].ok ? 'y' : 'n'}"></i>`).join(''); $('#clock').textContent = streak > 1 ? 'Seri ' + streak : ''; };
  const text = c => {
    if (c.gap) { const [a, , z] = around(c.w, c.other); return `<p class="se" lang="en">${a}<b class="gp">____</b>${z}</p>`; }
    if (c.k === 'due' || c.k === 'soz') return `<p class="bw" lang="en">${esc(c.w.w)}</p>`;
    if (c.k === 'ters') return `<p class="bw" lang="en">${esc(c.w.w)}</p><p class="bw b2" lang="en">${esc(c.b)}</p>`;
    if (c.k === 'hata') { let k = -1; return `<p class="se" lang="en">${esc(c.q).replace(/\[\[(.+?)\]\]/g, (_, x) => `<button class="pc" data-k="${++k}">${x}</button>`)}</p>`; }
    if (c.k === 'ayni') return `<p class="se" lang="en">${esc(c.a)}</p><p class="se b2" lang="en">${esc(c.b)}</p>`;
    if (c.k === 'neden') return `<div><p class="soft2">Metin</p><p class="se" lang="en">${esc(c.a)}</p></div><div class="b2"><p class="soft2">Şık</p><p class="se" lang="en">${esc(c.b)}</p></div>`;
    if (c.k === 'once') return `<p class="se" lang="en"><b class="gp">____</b></p><p class="se b2" lang="en">${esc(c.en)}</p>`;
    if (c.k === 'konus') return c.dia.map(([w, t]) => `<p class="se" lang="en"><b class="who">${w}</b> ${t === '----' ? '<b class="gp">____</b>' : esc(t)}</p>`).join('');
    if (c.k === 'ayri') return '';
    if (c.k === 'fiil' || c.k === 'anlam' || c.k === 'iliski' || c.k === 'isaret') return `<p class="se" lang="en">${mark(c.en)}</p>`;
    if (c.k === 'ceviri') return `<p class="se" lang="en">${esc(c.en)}</p>`;
    if (c.k === 'merak') return `<p class="se" lang="en">${esc(c.en).replace(esc(c.w), `<b class="hw">${esc(c.w)}</b>`)}</p><p class="cl" lang="en">${esc(c.q)}</p>`;
    return `<p class="se" lang="en">${esc(c.q).replace(/-{4}/, '<b class="gp">____</b>')}</p>`;
  };
  const opts = c => c.k === 'ayni' ? ['Farklı', 'Aynı'] : c.k === 'merak' ? ['Yanlış', 'Doğru'] : c.k === 'neden' ? CHECKS : c.opts;
  const back = c => c.w?.w ? `<p><b lang="en">${esc(c.w.w)}</b> ${esc(c.w.tr)}</p>${c.k === 'ters' ? `<p lang="en">${esc([c.w.s, ...c.w.syn.filter(x => x !== c.w.s)].slice(0, 3).join(', '))} <span lang="tr">↔</span> ${esc(c.w.ant.join(', '))}</p>` : c.gap || !c.w.ex ? '' : `<p lang="en">${esc(c.w.ex)}</p>`}` : `<p>${c.k === 'merak' ? `<b lang="en">${esc(c.w)}</b> ${esc(c.tr)}. ` : ''}${md(c.why)}</p>`;
  const add = c => {
    const s = document.createElement('section'), i = made++; s.className = 'cd ' + FIELD[i % 4] + ' k-' + c.k; s.tabIndex = -1; body.append(s);
    if (c.k === 'son') return recap(s);
    s.innerHTML = `<div class="disc" aria-hidden="true"></div><p class="kd">${NAME[c.k]}${c.k === 'esle' ? ': ' + MODES[c.m][0].toLocaleLowerCase('tr') : ''}</p><div class="tx">${c.k === 'esle' ? '' : text(c)}</div><div class="bk" aria-live="polite"></div><div class="an">${c.k === 'hata' || c.k === 'esle' ? '' : opts(c).map((o, k) => `<button data-k="${k}" lang="${/^(bag|kural|ikiz|fiil|once|ayri|konus)$/.test(c.k) || c.gap ? 'en' : 'tr'}">${esc(o)}</button>`).join('')}</div><p class="up" aria-hidden="true">Kaydır</p>`;
    if (c.k === 'esle') { let bad = 0; board($('.tx', s), c.P, seed + i, { onWrong: p => { bad++; rec('feed', { k: 'esle', w: p.w.w, ok: false }); }, onDone: () => close(s, c, !bad, bad ? `<p>${bad} yanlış denemeyle bitti.</p>` : '<p>Hatasız eşledin.</p>', !!bad) }); return; }
    s.querySelectorAll('.an button, .pc').forEach(b => b.onclick = () => answer(s, c, b));
  };
  const answer = (s, c, b) => {
    if (s.dataset.done) return; const k = +b.dataset.k, ok = k === c.ans;
    s.querySelectorAll('.an button').forEach(x => { x.disabled = true; if (+x.dataset.k === c.ans) x.classList.add('y'); else if (x === b) x.classList.add('n'); });
    if (c.k === 'hata') { const P = [...s.querySelectorAll('.pc')]; P.forEach(x => x.disabled = true); P[c.ans].classList.add('was'); P[c.ans].insertAdjacentHTML('afterend', ` <ins>${esc(c.fix)}</ins>`); if (!ok) b.classList.add('n'); }
    else if ($('.gp', s) && c.k !== 'iliski') $('.gp', s).textContent = c.gap ? c.w.form : c.opts[c.ans];
    const got = c.real && ok && c.other && c.w.ex2 && st.cards[c.w.w].box === 2 && !st.cards[c.w.w].known;
    if (c.real) rec('card', { w: c.w.w, g: ok ? 2 : 0 }); // four options, a due word: the same test as in the cards, so it counts
    close(s, c, ok, back(c) + (got ? '<p>Örneğinden başka bir cümlede tanıdın. Bu kelimeyi öğrendin.</p>' : '') + (!ok && C.topics.some(t => t.id === c.topic) ? `<button class="text" data-c="${c.topic}">Konuyu aç: ${esc(C.topics.find(t => t.id === c.topic).title)}</button>` : '') + (canSpeak && c.w?.w ? `<button class="say" aria-label="Dinle">${ICON.say}</button>` : ''));
    if ($('[data-c]', s)) $('[data-c]', s).onclick = () => { leave = () => topic(c.topic); run.close(); }; if ($('.say', s)) $('.say', s).onclick = () => speak('«' + c.w.w + '»');
    if (!ok) again.push({ at: made + 5, c: { ...c, real: 0 } });
  };
  const close = (s, c, ok, html, quiet) => {
    s.dataset.done = 1; s.classList.add(ok ? 'yes' : 'non'); $('.bk', s).innerHTML = html; answered++; log.push({ ok, c }); streak = ok ? streak + 1 : 0; top = Math.max(top, streak);
    if (!quiet) rec('feed', { k: c.k, ok, ...(c.id ? { id: c.id } : {}), ...(c.w?.w && (c.k !== 'ters' || !ok) ? { w: c.w.w } : {}) }); strip(); if (answered % 20 === 0) again.unshift({ at: 0, c: { k: 'son' } }); fill();
  };
  const recap = s => {
    s.dataset.done = 1; const l = log.slice(-20), r = l.filter(x => x.ok).length, m = [...new Map(l.filter(x => !x.ok && x.c.w?.w).map(x => [x.c.w.w, x.c.w])).values()].slice(0, 4), day = d0 + answered, p = plan();
    s.innerHTML = `<div class="disc" aria-hidden="true"></div><p class="kd">Son 20 kart</p><div class="tx"><p class="bw">${r} doğru</p><p class="se">Bugün ${day} kart. En uzun serin ${Math.max(top, st.feed.best)}.</p>${m.length ? `<dl>${m.map(w => `<dt lang="en">${esc(w.w)}</dt><dd>${esc(w.tr)}</dd>`).join('')}</dl>` : ''}</div><div class="an"><button class="stop">${p ? 'Plana dön: ' + esc(p.title) : 'Burada bırak'}</button></div><p class="up" aria-hidden="true">Devam için kaydır</p>`; $('.stop', s).onclick = () => { leave = () => { location.hash = '#bugun'; }; run.close(); };
  };
  const fill = () => { const at = Math.round(body.scrollTop / Math.max(1, body.clientHeight)); while (made < at + 4) { const k = again.findIndex(x => x.at <= made); add(k >= 0 ? again.splice(k, 1)[0].c : next()); } };
  const step = d => { const H = body.clientHeight, i = Math.round(body.scrollTop / H) + d; body.children[Math.max(0, i)]?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  let seen = 0; body.addEventListener('scroll', () => { const at = Math.round(body.scrollTop / Math.max(1, body.clientHeight)); if (at !== seen) { seen = at; quiet(); } fill(); }, { passive: true }); strip(); fill(); body.children[0].focus({ preventScroll: true });
  run.wire({ keys: e => { const s = body.children[Math.round(body.scrollTop / body.clientHeight)]; if (/^(ArrowDown| |Enter|PageDown)$/.test(e.key) && e.target.tagName !== 'BUTTON') { e.preventDefault(); step(1); } else if (/^(ArrowUp|PageUp)$/.test(e.key)) { e.preventDefault(); step(-1); } else { const k = L.indexOf(e.key.toUpperCase()), n = k >= 0 ? k : '1234'.indexOf(e.key); if (n >= 0) s?.querySelectorAll('.an button:not(:disabled), .pc:not(:disabled)')[n]?.click(); } } });
}
