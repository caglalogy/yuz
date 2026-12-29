// A topic as a real lesson: a text to notice it in, stations to learn it, then reading, exam questions, own sentences and the test.
import { $, esc, rich, md, lit, gapify, fill, sentences, ICON, speak, quiet, canSpeak } from './ui.js';
import * as E from './engine.js';
import { prefs } from './store.js';
import { ask, solved, stem, tongue, KIND } from './tasks.js';
import { LEVEL, STATE, stateOf } from './topics.js';

const files = {}; export const load = id => files[id] ||= fetch(`data/ders/${id}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { delete files[id]; throw e; });
// ---------- the way through a lesson ----------
const stage = (k, h, sub, min) => ({ k, h, sub, min });
export const stages = t => [stage('gor', 'Önce kendin gör', 'İki soru ve kısa bir metin. Kuralı metinde sen fark edeceksin.', t.mins.gor), ...t.st.map(([h, can, min], i) => stage(String(i + 1), h, can, min)), stage('oku', 'Oku: ' + t.oku, 'Konuyu gerçek bir metnin içinde yakala.', t.mins.oku), stage('sinav', 'Sınavda', 'Dört soru: ilki birlikte, ikincisi adım adım, sonrası tek başına.', t.mins.sinav), { ...stage('kur', 'Kendin kur, kendin anlat', 'Dilersen. Cümle kur, konuyu bir arkadaşına anlatır gibi yaz.', t.mins.kur), opt: 1 }];
export const GOOD = .7;
const row = (st, id) => st.ders[id] || {};
export const upcoming = (st, t) => stages(t).find(s => !s.opt && !row(st, t.id)[s.k])?.k ?? (st.topics[t.id]?.score >= E.PASS ? null : 'test');
const dot = r => !r ? '' : r.right / r.n >= GOOD ? 'y' : 'm';
// what the last full test said about each station
function weak(st, t) { const T = st.topics[t.id], s = new Set(); for (const m of T?.miss || []) { const k = m[0] === 't' ? t.map[+m.slice(1)] : m[0] === 'c' ? t.map2?.[+m.slice(1)] : undefined; if (k) s.add(String(k)); } return s; }

export function home(view, id, { C, st, start, quick, lesson, drill, boy }) {
  const T = C.tur.some(t => t.id === id) ? C.tur : C.topics, i = T.findIndex(t => t.id === id), t = T[i]; if (!t) return location.hash = '#konular';
  const les = C.lessons.find(l => t.sec ? l.kind === 'tip' && l.sec === t.sec : l.id === t.les), own = t.sec ? { sec: t.sec, n: 10 } : !t.how && C.skills[t.skills[0]] && { skill: t.skills[0], n: 10 }, s = stateOf(st, id), R = row(st, id), S = stages(t), n = S.filter(x => R[x.k]).length, nx = upcoming(st, t), test = st.topics[id], W = weak(st, t), passed = test?.score >= E.PASS, near = S.find(x => x.k === nx), B = C.bank.filter(q => q.les === id), bn = B.filter(q => st.items[q.id]).length, br = B.filter(q => st.items[q.id]?.ok).length, bo = nx === null && bn < B.length, total = S.reduce((a, x) => a + (x.opt ? 0 : x.min), 0) + t.mins.test;
  const line = (x, j) => { const r = R[x.k], w = W.has(x.k), d = w ? 'm' : passed && !r && +x.k ? 'y' : dot(r); return `<a class="row${x.k === nx ? ' next' : ''}" href="#ders-${id}-${x.k}"><span class="o ${d}">${d === 'y' ? '✓' : d ? '' : j || '?'}</span><span class="t">${md(x.h)}</span><span class="n">${r ? `${r.right}/${r.n}` : x.min + ' dk'}</span><span class="s">${w ? 'Testte buradan kaçırdın, yeniden bak.' : md(x.sub)}</span></a>`; };
  view.innerHTML = `<article class="konu"><p><a href="#konular" class="soft">Konular</a></p><h1>${esc(t.title)}</h1><p class="soft">${esc(t.sub)}</p>
  <p class="small meta"><span>${LEVEL[t.level]}</span><span>${total} dk, istediğin yerde böl</span>${s === 'yeni' ? '' : `<span>${STATE[s]}</span>`}</p>
  <div class="sheet"><p class="core">${md(t.core)}</p><p class="small">${md(t.why)}</p></div>
  ${passed ? done() : ''}
  <p class="acts" style="margin-top:1.4rem">${nx === 'test' ? '<button class="go" data-t>Teste geç</button>' : bo ? '<button class="go" data-b>Sınav boyunda dene</button>' : near ? `<a class="go btn" href="#ders-${id}-${nx}">${n ? 'Devam et' : 'Derse başla'}</a>` : ''}${!t.how && !test && !n && !prefs.get('yuz.bil.' + id) ? '<button class="alt" id="bl">Bunu biliyorum</button>' : ''}${n || test ? `<a class="alt btn" href="#ders-${id}-ozet">Özet sayfası</a>` : ''}</p>
  ${!t.how && !test && !n ? `<p class="soft small" style="margin-top:.6rem">${prefs.get('yuz.bil.' + id) ? 'Kısa testte eksik çıktı, dersi baştan al.' : 'Biliyorsan 6 soruluk kısa testi çöz. 5 doğru yaparsan konuyu geçersin.'}</p>` : ''}
  <section><h2>Öğren</h2><div class="list">${S.slice(0, t.st.length + 1).map(line).join('')}</div></section>
  <section><h2>Pekiştir ve sına</h2><div class="list">${S.slice(t.st.length + 1).map((x, j) => line(x, j + t.st.length + 1)).join('')}<button class="row${nx === 'test' ? ' next' : ''}" data-t><span class="o ${passed ? 'y' : test ? 'm' : ''}">${passed ? '✓' : test ? '' : S.length}</span><span class="t">Test</span><span class="n">${test ? '%' + Math.round(100 * test.score) : t.mins.test + ' dk'}</span><span class="s">12 soru: seç, yaz, hatayı bul. 10 doğru yaparsan iki gün sonra kısa bir testle geri gelir.</span></button>${B.length ? `<button class="row${bo ? ' next' : ''}" data-b><span class="o ${br === B.length ? 'y' : bn ? 'm' : ''}">${br === B.length ? '✓' : bn ? '' : S.length + 1}</span><span class="t">Sınav boyunda</span><span class="n">${bn ? `${br}/${B.length}` : '4 dk'}</span><span class="s">${bn === B.length ? 'Üçünü de çözdün. Dokunursan yeniden sorarım.' : bn ? `${B.length - bn} soru kaldı.` : 'Gerçek sınav cümlesi uzunluğunda üç soru, süreli. Testten hemen sonra çöz.'}</span></button>` : ''}</div></section>
  ${les || own ? `<section><h2>Dilersen</h2><p class="acts">${les ? `<button class="alt" id="ls">${les.min} dakikalık sesli anlatım</button>` : ''}${own ? '<button class="alt" id="dr">Sınav tipi sorular çöz</button>' : ''}</p></section>` : ''}
  <nav class="pn" aria-label="Diğer konular">${T[i - 1] ? `<a href="#konu-${T[i - 1].id}">← ${esc(T[i - 1].title)}</a>` : '<span></span>'}${T[i + 1] ? `<a href="#konu-${T[i + 1].id}">${esc(T[i + 1].title)} →</a>` : ''}</nav></article>`;
  // the proof at the end: every ability with what the learner's own answers say about it
  function done() {
    const w = R.gor?.w; return `<section class="can"><h2>Artık bunları yapabiliyorsun</h2><ul>${t.st.map(([, can], j) => `<li class="${W.has(String(j + 1)) ? 'no' : ''}">${md(can)}${W.has(String(j + 1)) ? ` <a href="#ders-${id}-${j + 1}">Testte buradan kaçırdın, yeniden bak</a>` : ''}</li>`).join('')}</ul><p>${w !== undefined ? `Derse başlarken 2 sorudan ${w} doğru yapmıştın. Son testinde` : 'Son testinde'} her 100 sorunun ${Math.round(100 * test.score)} tanesi doğru${s === 'oturdu' ? '; iki ayrı günde kanıtladın, konu oturdu.' : '. Birkaç gün sonra kısa bir testle geri gelecek; o da tutunca "Oturdu" derim.'}</p></section>`;
  }
  view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => start([id])); view.querySelectorAll('[data-b]').forEach(b => b.onclick = () => boy(id)); if ($('#bl')) $('#bl').onclick = () => quick(id);
  if ($('#dr')) $('#dr').onclick = () => drill(own); if ($('#ls')) $('#ls').onclick = () => lesson(les.id);
}

// ---------- what explanations are made of ----------
const say = t => canSpeak ? `<button class="say" data-say="${esc(t.replace(/\[\[|\]\]/g, ''))}" aria-label="Dinle">${ICON.say}</button>` : '';
const line = b => `<figure class="tl"><div class="ax">${b.marks.map(m => { const p = m.at !== undefined, c = p ? m.at : (m.from + m.to) / 2, a = c < 28 ? `left:${p ? m.at : m.from}%` : c > 72 ? `right:${100 - (p ? m.at : m.to)}%` : `left:${c}%;transform:translateX(-50%)`; return `<div><span lang="${tongue(m.label)}" style="${a}">${esc(m.label)}</span><i class="${p ? 'pt' : ''}" style="left:${p ? m.at : m.from}%;${p ? '' : `width:${m.to - m.from}%`}"></i></div>`; }).join('')}${b.now === undefined ? '' : `<em style="left:${b.now}%"><b>şimdi</b></em>`}</div><figcaption>${md(b.x)}</figcaption></figure>`;
const tree = b => `<div class="tr"><p><strong>${md(b.q)}</strong></p>${[['yes', 'Evet'], ['no', 'Hayır']].map(([k, l]) => `<div><span class="chip">${l}</span>${typeof b[k] === 'string' ? `<p>${md(b[k])}</p>` : tree(b[k])}</div>`).join('')}</div>`;
export const BLOCK = {
  p: b => `<p>${md(b.x)}</p>`,
  idea: b => `<p class="idea">${md(b.x)}</p>`,
  talk: b => `<div class="tk"><p>${md(b.q)}</p><p>${md(b.a)}</p></div>`,
  pair: b => `<figure class="pr">${b.h ? `<figcaption>${md(b.h)}</figcaption>` : ''}<div>${b.rows.map(([en, tr]) => `<span><b lang="en">${esc(en)}</b><small>${esc(tr)}</small></span>`).join('')}</div>${b.x ? `<p class="small soft">${md(b.x)}</p>` : ''}</figure>`,
  ladder: b => `<ol class="ld">${b.list.map(([en, tr, n]) => `<li><p lang="en">${rich(en)}${say(en)}</p><p class="soft">${esc(tr)}</p>${n ? `<p class="small">${md(n)}</p>` : ''}</li>`).join('')}</ol>`,
  form: b => `<div class="tw"><table class="form">${b.rows.map(r => `<tr><th scope="row">${md(r[0])}</th><td><b lang="en">${md(r[1])}</b><span lang="en">${md(r[2])}</span></td></tr>`).join('')}</table></div>`,
  table: b => `<div class="tw"><table><thead><tr>${b.head.map(h => `<th scope="col">${md(h)}</th>`).join('')}</tr></thead>${b.rows.map(r => `<tr>${r.map(c => `<td>${md(c)}</td>`).join('')}</tr>`).join('')}</table></div>`,
  ex: b => `<div class="ex"><p lang="en">${lit(b.en, b.hl)}</p>${say(b.en)}<p class="soft">${esc(b.tr)}</p>${b.note ? `<p class="small">${md(b.note)}</p>` : ''}</div>`,
  sig: b => `<div class="sig"><p class="small soft">${md(b.label)}</p><div class="chips">${b.words.map(w => `<span class="chip" lang="en">${esc(w)}</span>`).join('')}</div></div>`,
  line, tree,
  vs: b => `<div class="vs">${[b.a, b.b].map(s => `<div><h3>${md(s.h)}</h3><p lang="en">${rich(s.en)}</p><p class="soft">${esc(s.tr)}</p></div>`).join('')}<p>${md(b.x)}</p></div>`,
  trap: b => `<div class="trap"><p lang="en"><b aria-label="Yanlış">✕</b><del>${rich(b.wrong)}</del></p><p lang="en"><b aria-label="Doğru">✓</b><span>${rich(b.right)}</span></p><p class="soft">${md(b.why)}</p></div>`,
  steps: b => `<ol>${b.list.map(x => `<li>${md(x)}</li>`).join('')}</ol>`,
  list: b => `<ul>${b.list.map(x => `<li>${md(x)}</li>`).join('')}</ul>`,
  more: b => `<details class="more"><summary>${md(b.h)}</summary>${b.flow.map(x => BLOCK[x.t](x)).join('')}</details>`,
};
const faq = L => `<section><h2>Aklına takılabilir</h2>${L.faq.map(([q, a]) => `<details class="more"><summary>${md(q)}</summary><p>${md(a)}</p></details>`).join('')}</section>`;
export const text = x => `<div class="txt"><div class="pass"><div id="pt" lang="en">${esc(x.text).split(/\n+/).map(p => `<p>${p}</p>`).join('')}</div></div>${canSpeak ? `<p><button class="text" id="rd">${ICON.say} Metni dinle</button></p>` : ''}<div id="gl" aria-live="polite"><p class="ask">Bilmediğin kelimeye dokun, Türkçesini gör.</p></div></div>`;

// ---------- one stage on its own page ----------
export function open(view, arg, X) {
  const cut = arg.lastIndexOf('-'), id = arg.slice(0, cut), k = arg.slice(cut + 1), t = X.C.every.find(t => t.id === id); if (!t) return location.hash = '#konular';
  view.innerHTML = '<p class="wait">Açılıyor…</p>'; const at = location.hash;
  load(id).then(L => { if (location.hash === at) (k === 'ozet' ? sheet : draw)(view, t, L, k, X); }).catch(e => { if (e) console.error(e); if (location.hash === at) view.innerHTML = '<p class="wait">Ders açılamadı. İnternete bağlanınca bir kez aç, sonra çevrimdışı da çalışır.</p>'; });
}
function sheet(view, t, L) {
  view.innerHTML = `<article class="konu ders"><p><a href="#konu-${t.id}" class="soft">${esc(t.title)}</a></p><h1>Özet sayfası</h1><p class="idea">${md(t.core)}</p><section>${L.sheet.map(b => BLOCK[b.t](b)).join('')}</section><section class="pocket"><h2>Cebinde kalsın</h2><ul>${t.pocket.map(x => `<li>${md(x)}</li>`).join('')}</ul></section>${faq(L)}</article>`;
  voice(view);
}
const voice = view => view.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak('«' + b.dataset.say + '»'));

function draw(view, t, L, k, X) {
  const { st, rec, tap, start, finished } = X, S = stages(t), i = S.findIndex(s => s.k === k), s = S[i], id = t.id; if (!s) return location.hash = '#konu-' + id;
  const n = +k, Z = n ? L.st[n - 1] : null, R = row(st, id), K = `yuz.ders.${id}.${k}`, was = prefs.get(K) || {}, T = [], next = S[i + 1];
  // explanation and activities in one stream
  const item = b => { if (!KIND[b.t]) return BLOCK[b.t](b); T.push(b); return `<div class="task" data-task="${T.length - 1}"></div>`; };
  const body = {
    gor: () => `<section><p class="soft">Bilmesen de cevapla. Yanlış bir tahmin, birazdan okuyacağını daha iyi hatırlatır.</p>${t.warm.map(item).join('')}</section><section><h2>${md(L.scene.h)}</h2><p class="soft">${md(L.scene.x)}</p>${text(L.scene)}${L.scene.flow.map(item).join('')}</section>`,
    oku: () => `<section><p class="soft">${md(L.read.x)}</p>${text(L.read)}${L.read.flow.map(item).join('')}</section><section><h2>Metindeki yerler</h2><p class="soft">Aynı metne bir de yapı gözüyle bak. Her parçada önce "neden böyle?" diye kendin düşün, sonra açıklamayı aç.</p>${L.read.marks.map(([a, x]) => `<details class="more"><summary><span lang="en">${esc(a)}</span></summary><p>${md(x)}</p></details>`).join('')}</section>`,
    // a reading lesson has one exam text for all four questions; it stands on top and opens again above each later question
    sinav: () => (L.pass ? `<section><p class="soft">Dört soru da bu metne bağlı, gerçek sınavdaki gibi. Metni bir kez, baştan sona oku.</p>${text({ text: L.pass })}</section>` : '') + L.exam.map((q, j) => `<section><h2>${['Birlikte çözelim', 'Adımları sen at', 'Tek başına'][Math.min(2, j)]}</h2><p class="soft small">${esc(E.SEC[q.sec].name)} sorusu</p>${L.pass && j ? `<details class="more"><summary>Metni burada aç</summary><div class="pass" lang="en">${esc(L.pass).split(/\n+/).map(p => `<p>${p}</p>`).join('')}</div></details>` : ''}<div class="task ex5" data-e="${j}"></div></section>`).join(''),
    kur: () => `<section>${L.make.map(item).join('')}</section><section><h2>Şimdi sen anlat</h2><p>${md(L.tell.q)}</p><p class="soft small">Konuyu gerçekten öğrendiğini en iyi burada anlarsın. Üç dört cümle yeter, yazdığını yalnız sen görürsün.</p><form class="wr" id="tl"><textarea rows="4" aria-label="Anlatımın" placeholder="Kendi sözlerinle yaz"></textarea><button class="go">Karşılaştır</button></form><div id="tm" aria-live="polite"></div></section>${faq(L)}`,
  }[k] || (() => `<section>${Z.flow.map(item).join('')}</section>`);
  view.innerHTML = `<article class="konu ders"><header class="way"><a href="#konu-${id}" class="soft">${esc(t.title)}</a><div class="dts" role="img" aria-label="${S.length} bölümden ${i + 1}. bölüm">${S.map((x, j) => `<i class="${j === i ? 'at ' : ''}${dot(R[x.k])}"></i>`).join('')}</div></header>
  <h1>${md(s.h)}</h1>${n ? `<p class="soft">Bu durağın sonunda: ${md(Z.can)}</p>` : ''}${body()}<section class="end" id="en"></section></article>`;
  const all = k === 'sinav' ? L.exam.map((q, j) => ({ q, j, e: 1 })).slice(1) : T.map((q, j) => ({ q, j })), res = was; // the first exam question is only watched
  const total = all.length + (k === 'kur' ? 1 : 0), count = () => Object.keys(res).length;
  const save = (j, ok) => { res[j] = ok ? 1 : 0; prefs.set(K, res); foot(true); };
  const foot = fresh => {
    const right = Object.values(res).filter(Boolean).length, full = count() >= total, old = st.ders[id]?.[k];
    if (full && fresh) { const w = k === 'gor' ? (res[0] || 0) + (res[1] || 0) : undefined; rec('ders', { id, k, right, n: total, ...(w !== undefined && { w: old?.w ?? w }) }).then(() => finished(t)); }
    const miss = Object.keys(res).filter(j => !res[j]), open = total - count(), link = c => `<a class="${c} btn" href="#ders-${id}-${next.k}"><span>${next.opt ? 'Dilersen önce' : 'Devam'}: ${md(next.h)}</span></a>`, main = full || old ? 'go' : 'alt', go = next && !next.opt ? link(main) : `<button class="${main}" id="tt">Teste geç</button>${next ? link('alt') : ''}`;
    $('#en', view).innerHTML = `${full ? `<h2>${right === total ? `Bu ${n ? 'durak' : 'bölüm'} tamam.` : right / total >= GOOD ? `Bu ${n ? 'durak' : 'bölüm'} tuttu.` : 'Burayı bir kez daha görmelisin.'}</h2><p>${total} etkinliğin ${right} tanesi doğru.${n && right / total >= GOOD ? ` <strong>${md(Z.can)}</strong>` : ''}</p>` : `<p class="soft">${count() ? `${open} etkinlik kaldı.` : `Etkinlikleri yaptıkça ${n ? 'durak' : 'bölüm'} tamamlanır.`}</p>`}<p class="acts">${full && miss.length ? '<button class="alt" id="rt">Kaçanları yeniden dene</button>' : ''}${go}</p>`;
    if ($('#rt')) $('#rt').onclick = () => { for (const j of miss) { delete res[j]; put(all.find(x => String(x.j) === j), 1); } prefs.set(K, res); foot(); const e = view.querySelector(`[data-task="${miss[0]}"],[data-e="${miss[0]}"]`); e.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
    if ($('#tt')) $('#tt').onclick = () => start([id]);
  };
  const put = (x, again) => {
    const el = view.querySelector(x.e ? `[data-e="${x.j}"]` : `[data-task="${x.j}"]`); el.className = 'task' + (x.e ? ' ex5' : '');
    const shut = ok => { el.classList.add(ok ? 'ok' : 'no'); save(x.j, ok); }, name = x.e ? '' : KIND[x.q.t];
    if (res[x.j] !== undefined && !again) { // answered on an earlier visit
      el.classList.add(res[x.j] ? 'ok' : 'no'); el.innerHTML = `<p class="kd">${name}</p>${x.q.t === 'sort' || x.q.t === 'match' || x.q.t === 'order' || x.q.t === 'kur' || x.q.t === 'find' ? `<p>${md(x.q.q)}</p>` : ''}<div class="stem" lang="${x.e ? tongue(x.q.q) : 'en'}">${x.e ? /-{4}/.test(x.q.q) ? fill(x.q.q, x.q.opts[x.q.ans]) : `${rich(x.q.q)} <ins>${rich(x.q.opts[x.q.ans])}</ins>` : solved(x.q)}</div>${x.q.why ? `<p class="soft">${md(x.q.why)}</p>` : ''}<p><button class="text">Yeniden dene</button></p>`;
      $('button', el).onclick = () => { delete res[x.j]; prefs.set(K, res); put(x, 1); foot(); }; return;
    }
    el.innerHTML = `<p class="kd">${name}</p><div></div>`; const slot = el.lastElementChild;
    x.e ? exam(slot, x.q, x.j, shut) : ask(slot, x.q, { seed: again ? Date.now() % 997 : 0, done: shut });
  };
  if (k === 'sinav') { const el = view.querySelector('[data-e="0"]'); el.innerHTML = '<div></div>'; exam(el.firstChild, L.exam[0], 0); }
  all.forEach(x => put(x)); foot(); voice(view);
  if ($('#gl')) tap(view.querySelector('.txt'), $('#gl'), null);
  if ($('#rd')) { let on = false; const b = $('#rd'), lab = b.innerHTML; b.onclick = () => { if (on) { on = false; quiet(); b.innerHTML = lab; return; } on = true; b.innerHTML = `${ICON.pause} Durdur`; const src = k === 'gor' ? L.scene.text : k === 'sinav' ? L.pass : L.read.text; speak(sentences(src.replace(/\n+/g, ' ')).map(x => '«' + x + '»').join(' '), { done: () => { on = false; if (b.isConnected) b.innerHTML = lab; } }); }; }
  if ($('#tl')) {
    const show = () => { $('#tm').innerHTML = `<div class="note"><p><strong>Anlatımında bunlar var mı?</strong></p>${L.tell.points.map(p => `<label class="tick"><input type="checkbox"><span>${md(p)}</span></label>`).join('')}</div><details class="more" open><summary>Ben şöyle anlatırdım</summary><p>${md(L.tell.model)}</p></details>`; $('#tl button')?.remove(); };
    if (res.t !== undefined) show(); $('#tl').onsubmit = e => { e.preventDefault(); const a = $('#tl textarea'); if (!a.value.trim()) return a.focus(); a.defaultValue = a.value; show(); save('t', true); };
  }
}

// ---------- exam questions: watched, then walked, then alone ----------
function exam(el, q, seed, done) {
  const demo = typeof q.steps?.[0] === 'string', L5 = 'ABCDE', whys = () => `<div class="wy">${q.opts.map((o, i) => `<p class="${i === q.ans ? 'y' : ''}"><b>${L5[i]}</b> ${md(q.whys[i])}</p>`).join('')}</div>`;
  el.innerHTML = `<p class="stem" lang="${tongue(q.q)}">${gapify(rich(q.q))}</p><div class="opts" role="group" aria-label="Şıklar">${q.opts.map((o, i) => `<button class="opt" data-o="${i}" ${demo || q.steps ? 'disabled' : ''}><i>${L5[i]}</i><span lang="${tongue(o)}">${rich(o)}</span></button>`).join('')}</div><ol class="wk"></ol><div class="fb" aria-live="polite"></div>`;
  const B = [...el.querySelectorAll('.opt')], end = b => { B.forEach((x, i) => { x.disabled = true; if (i === q.ans) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); }); if (/-{4}/.test(q.q)) $('.stem', el).innerHTML = fill(q.q, q.opts[q.ans]); };
  let i = 0, bad = 0; const wk = $('.wk', el), fb = $('.fb', el);
  if (demo) {
    const step = () => { if (i < q.steps.length) { wk.insertAdjacentHTML('beforeend', `<li><p>${md(q.steps[i++])}</p></li>`); wk.lastElementChild.scrollIntoView({ block: 'nearest' }); if (i < q.steps.length) return; } nx.remove(); end(); fb.innerHTML = `<p><strong>Şıklar tek tek</strong></p>${whys()}`; };
    el.insertAdjacentHTML('beforeend', '<p class="acts"><button class="alt">İlk adımı göster</button></p>'); const nx = el.lastElementChild; $('button', nx).onclick = () => { step(); const b = $('button', nx); if (b) b.textContent = 'Sonraki adım'; }; return;
  }
  const choose = b => { const ok = +b.dataset.o === q.ans; end(b); fb.innerHTML = `<p><strong>${ok ? 'Doğru.' : 'Yanlış.'}</strong></p>${whys()}`; done(ok && bad < 2); };
  B.forEach(b => b.onclick = () => choose(b)); if (!q.steps) return;
  const next = () => {
    const s = q.steps[i++]; if (!s) { B.forEach(b => b.disabled = false); fb.innerHTML = '<p class="soft">Şimdi şıkkı seç.</p>'; return; }
    const li = document.createElement('li'); li.innerHTML = `<p><strong>${md(s.ask)}</strong></p><div class="ch" role="group">${E.shuffle(s.opts.map((_, k) => k), E.hash(s.ask)).map(o => `<button class="chip" data-o="${o}" lang="${tongue(s.opts[o])}">${stem(s.opts[o])}</button>`).join('')}</div>`; wk.append(li);
    const C = [...li.querySelectorAll('button')]; C.forEach(b => b.onclick = () => { const o = +b.dataset.o; if (o !== s.ans) bad++; C.forEach(x => { x.disabled = true; if (+x.dataset.o === s.ans) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); }); li.insertAdjacentHTML('beforeend', `<p class="soft">${md(s.x)}</p>`); next(); });
  }; next();
}
