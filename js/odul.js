// What the learner has earned: clean sets, closed mistakes, a seal for each lesson, and a promise to oneself.
// Work is rewarded, not luck, and nothing earned is ever taken back.
import { SEC, SURE, effectiveConf, studied } from './engine.js';
import { esc, mmss, dayKey } from './ui.js';
import { PENCIL, onDay } from './gun.js';

// ---------- a set of questions ----------
const solid = r => r.ok && effectiveConf(r.conf, r.ms, r.words) === SURE;
// clean: whatever was marked "Eminim" was right, and at least half of the set was, so nobody can hide behind "Kararsızım"; full: all of it sure and right
export function judge(res) {
  const n = res.length, said = res.filter(r => r.conf === SURE), slip = said.filter(r => !r.ok).length, sure = res.filter(solid).length, need = Math.ceil(n / 2);
  return { n, ok: res.filter(r => r.ok).length, said: said.length, slip, sure, need, clean: n >= 5 && !slip && sure >= need, full: n >= 5 && sure === n };
}
export function setView({ res, title, closed, st, C, purse, twin = {}, again }) { // twin: which old mistake a question answers for; again: the old questions themselves came back
  const j = judge(res), sum = f => res.reduce((a, r) => a + f(r), 0), open = j.n - j.sure, tw = res.filter(r => twin[r.item]), fixed = tw.filter(solid).length, rest = tw.filter(r => solid(r) && st.items[twin[r.item]]?.box !== undefined).length;
  const time = `Süren ${mmss(sum(r => r.ms) / 1000)}, sınav hızı ${mmss(sum(r => SEC[r.sec].sec))}.`;
  const head = j.clean ? `<h1 style="margin-top:1rem">${j.full ? 'Tam set' : 'Temiz set'}</h1><p style="margin-top:.4rem">${j.full ? `${j.n} soru, hepsi emin ve doğru.` : `"Eminim" dediğin ${j.said} sorunun hepsi doğru.`}</p><p class="soft small" style="margin-top:.2rem">${esc(title)}, ${j.ok}/${j.n} doğru. ${time}</p>`
    : `<div class="score" style="margin-top:1rem"><b>${j.ok}/${j.n}</b><p><strong>${esc(title)}</strong><br>${time}</p></div>${j.n < 5 ? '' : `<p style="margin-top:.9rem">${j.slip ? `"Eminim" dediğin ${j.said} sorudan ${j.slip} tanesi yanlış çıktı. Hepsi doğru olsaydı temiz set olurdu.` : `Emin olup yanıldığın soru yok. En az ${j.need} soruda emin olsaydın temiz set olurdu.`}</p>`}`;
  return `${head}<div class="ten" role="img" aria-label="${j.sure} emin ve doğru, ${j.ok - j.sure} doğru ama emin değil, ${j.n - j.ok} yanlış">${res.map((r, i) => `<i class="${solid(r) ? 'y' : r.ok ? 'm' : ''}" style="animation-delay:${Math.min(i, 14) * 60}ms"></i>`).join('')}</div><div class="key" style="margin-top:0" aria-hidden="true"><span><i class="y"></i>Emin ve doğru</span><span><i class="m"></i>Doğru, emin değildin</span><span><i></i>Yanlış</span></div>
  ${closed.length ? `<section><h2>${closed.length === 1 ? 'Bir' : closed.length} hatan kapandı</h2><div class="list">${closed.slice(0, 6).map(c => { const it = st.items[c.id]; return `<div class="row done"><span class="o">✓</span><span class="t">${esc(C.skills[it.skill]?.name || SEC[it.sec].name)}</span><span class="n">${mmss(c.ms / 1000)}</span><span class="s">${onDay(dayKey(it.bad))} yanılmıştın. ${c.by === c.id ? 'Aynı soruyu' : 'Benzerini'} iki kez emin olarak doğru yaptın.</span></div>`; }).join('')}</div><p class="soft small" style="margin-top:.7rem">${closed.length > 6 ? `Ve ${closed.length - 6} hata daha. ` : ''}Şimdiye kadar ${st.closed.length} hata kapattın.</p></section>` : ''}
  ${tw.length ? `<p style="margin-top:1.2rem">${again ? `Yeniden çözdüğün ${tw.length} sorunun ` : `Önceki ${tw.length} yanlışının benzeri bu setteydi, `}${fixed === tw.length && again ? 'hepsini emin olarak doğru yaptın' : fixed ? `${fixed} tanesini emin olarak doğru yaptın` : again ? 'emin olarak yaptığın yok' : 'henüz düzelen yok'}.${rest ? ` ${rest === fixed ? 'Birkaç' : `${rest} tanesi birkaç`} gün sonra bir kez daha doğru yapınca ${rest === fixed && rest > 1 ? 'hepsi kapanır' : 'kapanır'}.` : ''}</p>` : ''}
  ${open ? `<p class="note" style="margin-top:1.2rem">${open === 1 ? 'Kaçan ya da emin olmadığın bir soru var. Yerine' : `Kaçan ya da emin olmadığın ${open} soru var. Yerlerine`}, önümüzdeki günlerde aynı beceriyi soran başka sorular gelecek.</p>` : ''}
  <details class="more" style="margin-top:1.2rem"><summary>Soru soru sonuç ve süre</summary><div class="list">${res.map(r => `<div class="row"><span class="o ${solid(r) ? 'y' : r.ok ? 'm' : ''}">${r.ok ? '✓' : '✕'}</span><span class="t">${esc(SEC[r.sec].name)}</span><span class="n">${mmss(r.ms / 1000)}</span><span class="s">${solid(r) ? 'Emin ve doğru' : !r.ok ? 'Yanlış' : r.conf === SURE ? 'Doğru, ama okumadan seçtin' : 'Doğru, ama emin değildin'}${!purse && r.ms / 1000 > SEC[r.sec].sec * 1.25 ? ` · hedef ${mmss(SEC[r.sec].sec)}` : ''}</span></div>`).join('')}</div></details>`;
}

// ---------- seals: one for each lesson ----------
const KEY = { dort: '4?', yan: '↔', cumle: '...', ceviri: 'TR', okuma: '¶', diyalog: 'A:B', yakin: '≈', paragraf: '+1', bozan: '×', 'z-harita': 'now', 'z-genis': '-s', 'z-gecmis': '-ed', 'z-perfect': 'have', 'z-pastperf': 'had', 'z-gelecek': 'will', 'z-uyum': 'when', 'm-guc': 'can', 'm-zorunluluk': 'must', 'm-tahmin': 'may', 'm-gecmis': '’ve', 'p-edilgen': 'be', 'p-rapor': 'said', 'f-mastar': 'to', 'f-cati': '-ing', 'f-kisaltma': 'V3', 'c-sifat': 'who', 'c-isim': 'that', 'c-kosul': 'if', 'c-wish': 'wish', 'b-sistem': 'but', 'b-zitlik': 'yet', 'b-neden': 'so', 'b-zamankosul': 'until', 'b-ekleme': 'also', 'b-ikili': 'both', 'e-fiil': 'on', 'e-sifatisim': 'of', 'e-zamanyer': 'at', 'i-miktar': 'few', 'i-karsilastirma': '-er', 'i-zamir': 'one', 'i-artikel': 'the', 'i-ekler': '-ness', 's-uzun': 'long', 's-devrik': 'only' };
export const sign = t => KEY[t.id] || t.title[0];
// h: the lesson is done, f: its test was passed on two different days. A test that fails later sends the topic back to work but leaves the seal
export const sealOf = (st, t) => st.topics[t.id]?.days.length >= 2 ? 'f' : studied(st, t) ? 'h' : '';
export const sealed = (st, C) => C.every.filter(t => sealOf(st, t) === 'f').length;
const SAY = { f: 'oturdu', h: 'ders bitti, test bekliyor', '': 'henüz boş' };
export function seals(st, C) {
  const f = sealed(st, C), h = C.every.filter(t => sealOf(st, t) === 'h').length;
  return `<section><h2>Mühürlerin</h2><p class="soft">${f || h ? [f && `${f} konu oturdu`, h && `${h} konu testini bekliyor`].filter(Boolean).join(', ') + '.' : 'Her dersin bir mührü var.'} Ders bitince mühür çizilir, testini iki ayrı günde geçince dolar.</p><div class="seals">${C.every.map(t => { const s = sealOf(st, t), k = sign(t); return `<a href="#konu-${t.id}" class="${s}${k.length > 3 ? ' u' : ''}" title="${esc(t.title)}" aria-label="${esc(t.title)}: ${SAY[s]}">${esc(k)}</a>`; }).join('')}</div></section>`;
}
// after a test: the seal that has just been filled in, or drawn. news: [topic, 'f' or 'h'], count: how many are full now
export const stamp = (news, count, of) => !news.length ? '' : `<div class="sl">${news.map(([t, s]) => `<div class="bub ${s}" aria-hidden="true"><svg viewBox="0 0 100 100"><defs><clipPath id="s-${t.id}"><circle cx="50" cy="50" r="46"/></clipPath></defs><circle class="hub" cx="50" cy="50" r="46"/>${s === 'f' ? `<g clip-path="url(#s-${t.id})"><path class="scr" pathLength="1" d="${PENCIL}"/><circle class="fil" cx="50" cy="50" r="46"/></g>` : ''}<circle class="rim" cx="50" cy="50" r="46"/></svg><span>${esc(sign(t))}</span></div>`).join('')}</div><div class="sw"><h2>${news[0][1] === 'h' ? 'Mührün çizildi' : news.length > 1 ? `${news.length} konu oturdu` : `${esc(news[0][0].title)} oturdu`}</h2><p class="soft">${news[0][1] === 'f' ? `Testini iki ayrı günde geçtin. ${of} mührün ${count} tanesi dolu.` : 'Birkaç gün sonraki kısa testi de geçince dolacak.'}</p></div>`;

// ---------- totals ----------
export const totals = (st, C, learnt, texts) => `<section><h2>Topladıkların</h2><div class="facts two">${[[st.closed.length, 'kapanan hata'], [st.sets.list.length, 'temiz set'], [learnt, 'öğrenilen kelime'], [`${texts}/${C.metin.length}`, 'bitirilen metin']].map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('')}</div><p class="soft small" style="margin-top:.8rem">Temiz set: en az yarısında "Eminim" dediğin ve hiç yanılmadığın set. Yanlış yapman topladıklarını azaltmaz.</p></section>`;

// ---------- a promise to oneself ----------
const GOAL = 7;
// full: days finished so far; room: days that can still become full before the exam. The count starts where the last promise ended
export function promise(st, full, room) {
  const s = st.soz, from = s?.from ?? Math.floor(full / GOAL) * GOAL, have = Math.max(0, full - from), next = Math.min(GOAL, have + room), n = s?.t ? s.n : next;
  return { t: s?.t || '', from, have: Math.min(have, n), n, left: Math.max(0, n - have), next, room, can: s?.t || room > 0 && n > have, won: !!s?.t && have >= n };
}
export function promiseView(p) {
  if (!p.can) return ''; const row = `<div class="ten" aria-hidden="true">${Array.from({ length: p.n }, (_, i) => `<i class="${i < p.have ? 'y' : ''}"></i>`).join('')}</div>`;
  return `<section id="soz"><h2>Kendine söz</h2>${p.won ? `<p><strong>Sözünü hak ettin: ${esc(p.t)}</strong></p>${row}<p><button class="go" id="sok">Aldım${p.room ? ', yenisini yazacağım' : ''}</button></p>` : p.t ? `<p><strong>${esc(p.t)}</strong></p>${row}<p class="soft">${p.n} tam günden ${p.have} tanesi bitti, ${p.left} kaldı.${p.left > p.room ? ' Sınava kadar yetişmiyor, sözünü kısaltabilirsin.' : ''} <button class="text" id="sdg">Değiştir</button></p>` : ''}${p.won || !(p.next > p.have) ? '' : `<form id="sf2" ${p.t ? 'hidden' : ''}><label>${p.next} tam günü bitirince kendine ne vereceksin?<input id="st" maxlength="60" required autocomplete="off" value="${esc(p.t)}" placeholder="Cuma akşamı sinema"></label>${p.t || !p.have ? '' : `<p class="soft small">${p.have} tam günün sayıldı bile, ${p.left} kaldı.</p>`}<button class="alt">Söz ver</button></form>`}</section>`;
}
export const promiseLine = p => !p.can ? '' : p.won ? `<p style="margin-top:.6rem"><a href="#hesap"><strong>Sözünü hak ettin: ${esc(p.t)}</strong></a></p>` : p.t ? `<p class="soft" style="margin-top:.6rem">Kendine sözün: ${esc(p.t)}. ${p.left} tam gün kaldı.</p>` : `<p style="margin-top:.6rem"><a href="#hesap">${p.n} tam gün için kendine bir söz ver</a></p>`;
