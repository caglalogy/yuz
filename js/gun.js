// The day as one big answer bubble, the days until the exam in a row, and one real success to end the day with.
// Everything is read from records that exist anyway, so days before this screen count too. A mistake never takes anything away.
import { startOfDay, learned, isHalf } from './engine.js';
import { esc, fmt, trDate, dayKey } from './ui.js';

const start = day => +new Date(day + 'T00:00');
export const step = (day, n = 1) => { const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + n); return dayKey(+d); };
const name = day => trDate(day, { day: 'numeric', month: 'long' }).replace(' ', '\u00a0'), AT = ['ta', 'ta', 'ta', 'da', 'ta', 'da', 'da', 'ta', 'de', 'de', 'da', 'ta'];
export const onDay = day => name(day) + "'" + AT[+day.slice(5, 7) - 1];
export const dur = m => m < 90 ? `${Math.max(1, Math.round(m))} dakika` : `${fmt(Math.round(m / 30) / 2)} saat`;

// ---------- days ----------
// one finished part keeps the chain; so does study outside the plan, about twenty questions or cards
export const began = (st, day) => !!st.gun[day] || Object.values(st.days[day] || {}).some(b => b.done) || (st.act[start(day)] || 0) >= 20;
export function full(st, C, day) {
  if (st.gun[day]) return true; const D = st.days[day] || {}, ids = st.plans[day]?.ids;
  if (D.deneme?.done) return !!(D.k1?.done && (D.k2?.done || (st.profile.hours || 4) < 3.75)); // a full exam day keeps no plan
  if (ids?.length) return ids.every(id => D[id]?.done || /^[kp]-/.test(id) && st.topics[id.slice(2)]?.skip && startOfDay(st.topics[id.slice(2)].first) === start(day)); // the second half of a lesson falls away when the topic was passed by its short test
  const test = C.diag.flat().map(q => st.items[q.id]?.first); return st.vocab.ts > 0 && test.every(Boolean) && startOfDay(Math.max(st.vocab.ts, ...test)) === start(day); // the day the level test ended
}
// f: full, h: begun, g: empty, b: an empty day closed by a later full one, t: today, still open
export function road(st, C, today) {
  const exam = st.profile.examDate, seen = [...Object.keys(st.gun), ...Object.keys(st.days), ...Object.keys(st.act).map(k => dayKey(+k))].filter(d => d < today && began(st, d)).sort(), list = [], open = [];
  const end = today < exam ? today : step(exam, -1), coded = !!st.gun[today]?.kod; let mended;
  for (let d = seen[0] ?? end; d <= end; d = step(d)) {
    const c = { day: d, s: d === today ? coded ? 'f' : 't' : full(st, C, d) ? 'f' : began(st, d) ? 'h' : 'g' }; list.push(c);
    if (c.s === 'g') open.push(c); else if (c.s === 'f' && open.length) { const g = open.pop(); g.s = 'b'; if (d === today) mended = g.day; }
  }
  const begun = began(st, today), gap = open.at(-1), run = (i, closed) => { let n = 0; for (; i >= 0 && (list[i].s !== 'g' || list[i] === closed); i--) n++; return n; };
  return { list, chain: run(list.length - (end === today && !begun ? 2 : 1)), would: run(list.length - 1, gap), /* the chain if today becomes a full day */ begun, coded, mended, gap: gap?.day, full: list.filter(c => c.s === 'f').length };
}

// ---------- one true thing from the day ----------
// the rarest success first: an old mistake that is closed says more than the number of questions
export function moment(st, C, today) {
  const a = start(today), b = start(step(today)), on = t => t >= a && t < b, T = C.every.map(t => [t, st.topics[t.id]]).filter(x => x[1]);
  const m = st.mocks.findLast(m => on(m.ts)), half = m && isHalf(m.mock), before = st.mocks.filter(x => x.ts < (m?.ts || 0) && isHalf(x.mock) === half).map(x => x.right), up = m && before.length ? m.right - Math.max(...before) : 0;
  if (m) return `${half ? 'Yarım denemeyi bitirdin' : m.of ? 'İki yarım denemeyi tamamladın, birlikte' : 'Tam denemeyi bitirdin'}: <strong>${half ? 40 : 80} soruda ${m.right} doğru.</strong>${up > 0 ? ` Önceki en iyi sonucundan ${up} fazla.` : ''}`;
  const test = C.diag.flat().map(q => st.items[q.id]?.first); if (test.every(Boolean) && on(Math.max(...test))) return 'Seviye testini bitirdin. Bundan sonra plan senin eksiklerine göre kurulacak.';
  const sets = st.sets.list.filter(s => on(s.ts)), whole = sets.find(s => s.full); if (whole) return `<strong>${esc(whole.t || 'Tam set')}:</strong> ${whole.n} sorunun hepsinde emindin, hepsi de doğruydu.`;
  const closed = st.closed.filter(c => on(c.ts) && st.items[c.id].bad < a).sort((x, y) => (x.by === x.id) - (y.by === y.id) || st.items[x.id].bad - st.items[y.id].bad), c = closed[0];
  if (c) { const twin = c.by !== c.id, s = Math.round(c.ms / 1000), n = new Set(closed.map(x => x.id)).size; return `<strong>${esc(C.skills[st.items[c.id].skill]?.name || 'Eski bir hata')}:</strong> ${onDay(dayKey(st.items[c.id].bad))} yanıldığın ${twin ? 'sorunun benzerini' : 'soruyu'} bugün ${s <= 120 ? s + ' saniyede, ' : ''}emin olarak ${twin ? 'çözdün' : 'doğru yaptın'}.${n > 1 ? ` Bugün ${n} hatan kapandı.` : ''}`; }
  const firm = T.find(([, t]) => t.days.length === 2 && on(t.days[1])); if (firm) return `<strong>${esc(firm[0].title)}</strong> oturdu. Testini iki ayrı günde geçtin.`;
  const pass = T.filter(([, t]) => t.days.length === 1 && on(t.days[0])).sort((x, y) => !!x[1].skip - !!y[1].skip || y[1].score - x[1].score)[0]; if (pass) return pass[1].skip ? `<strong>${esc(pass[0].title)}</strong> konusunu bildiğini testle gösterdin.` : `<strong>${esc(pass[0].title)}</strong> dersini bitirdin ve testini %${Math.round(100 * pass[1].best)} ile geçtin.`;
  const text = C.metin.find(m => on(st.ders[m.id]?.sok?.ts)); if (text) return `<strong>${esc(text.title)}</strong> metnini cümle cümle açtın.`;
  if (sets[0]) return `<strong>Temiz set:</strong> "Eminim" dediğin ${Math.max(...sets.map(s => s.said))} sorunun hepsi doğru çıktı.`;
  const words = Object.entries(st.cards).filter(([, c]) => on(c.got)).map(x => x[0]); if (words.length) return `Bugün ${words.length} kelime daha öğrendin: <i lang="en">${words.slice(0, 3).map(esc).join(', ')}</i>${words.length > 3 ? ` ve ${words.length - 3} tane daha` : ''}.`;
  const les = C.every.find(t => learned(st, t) && on(Math.max(...Object.values(st.ders[t.id]).map(x => x.ts)))); if (les) return `<strong>${esc(les.title)}</strong> dersinin bütün duraklarını bitirdin.`;
  const sure = Object.values(st.items).filter(i => on(i.last) && i.ok && i.conf === 2).length; if (sure >= 5) return `Bugün ${sure} soruda hem emindin hem haklıydın.`;
  const min = Object.values(st.days[today] || {}).reduce((m, b) => m + (b.done ? b.min : 0), 0); return min ? `Bugün ${dur(min)} çalıştın.` : 'Bugünün bütün bölümlerini bitirdin.';
}

// what the day has brought so far, shown while it is still open
export function gains(st, today) {
  const a = start(today), b = start(step(today)), on = t => t >= a && t < b, l = [[st.sets.list.filter(s => on(s.ts)).length, 'temiz set'], [st.closed.filter(c => on(c.ts)).length, 'kapanan hata'], [Object.values(st.cards).filter(c => on(c.got)).length, 'öğrenilen kelime']].filter(x => x[0]);
  return l.length ? ` Bugünkü kazancın: ${l.map(x => x.join(' ')).join(', ')}.` : '';
}

// ---------- the sheet on top of the day ----------
// one pencil line that sweeps from edge to edge, the way a bubble is filled in on paper
export const PENCIL = 'M' + [44, 57, 70, 83, 96, 109, 122, 135, 148, 160].map((k, i) => { const a = [Math.max(4, k - 96), Math.min(96, k - 4)], p = a.map(x => `${x} ${k - x}`); return (i % 2 ? p.reverse() : p).join(' L'); }).join(' L');
const LEGEND = { f: 'Tam gün', h: 'Başladın', g: 'Boş gün', b: 'Geri dönüş' };
function row(R, exam) {
  const cells = R.list.map(c => [+c.day.slice(8), c.s, c.day]); for (let d = step(R.list.at(-1)?.day ?? step(exam, -1)); d < exam; d = step(d)) cells.push([+d.slice(8), '', d]);
  const long = cells.length > 29, from = Math.max(0, Math.min(R.list.length - 10, cells.length - 28)), show = long ? cells.slice(from, from + 28) : cells, n = k => show.filter(c => c[1] === k).length; // a long preparation shows the days around today, then dots
  return `<div class="road" role="img" aria-label="${name(show[0]?.[2] ?? exam)} ile sınav günü arası: ${Object.keys(LEGEND).filter(n).map(k => `${n(k)} ${LEGEND[k].toLocaleLowerCase('tr')}`).join(', ') || 'henüz bitmiş gün yok'}">${show.map(([d, s, day]) => `<i class="${s}" data-day="${day}">${d}</i>`).join('')}${long && from + 28 < cells.length ? '<i class="dots3">…</i>' : ''}<i class="e">100</i></div>${Object.keys(LEGEND).some(n) ? `<div class="key rk" aria-hidden="true">${Object.keys(LEGEND).filter(n).map(k => `<span><i class="${k}"></i>${LEGEND[k]}</span>`).join('')}</div>` : ''}`;
}
const chainOf = R => R.chain > 1 ? `Zincirin ${R.chain} gün.` : 'Zincirin başladı.';
export function sheet({ st, C, p, left, today, from, foot = '' }) { // from: how many parts the learner saw finished the last time
  const R = road(st, C, today), exam = st.profile.examDate;
  if (left <= 0) return `<div class="sheet">${row(R, exam)}<div class="gain">${R.full ? `<b>${R.full} günü tam bitirdin.</b>Toplam ${R.list.filter(c => c.s !== 'g' && c.s !== 'b').length} gün çalıştın.` : '<b>Hazırlık bitti.</b>Bugün yalnız sınav var.'}</div></div>`;
  const all = p.blocks.length, n = p.blocks.filter(b => b.done).length, r = p.round ? 0 : all - n, rest = p.blocks.reduce((m, b) => m + (b.done ? 0 : b.min), 0), nx = p.blocks.find(b => !b.done), ready = !R.coded && !r, seg = 100 / all;
  const h = R.coded ? `${name(today)} tamam` : ready ? 'Hepsi bitti' : !n ? `Bugün ${all} bölüm var` : r === 1 ? 'Son bölüm' : `${r} bölüm kaldı`;
  const t = R.coded ? `<strong>${chainOf(R)}</strong>${R.mended ? ` Tam gün yaptığın için ${onDay(R.mended)}ki boşluk da kapandı.` : ''}` : ready ? `Yuvarlağa basılı tut, günü kendin kodla.${R.gap ? ` ${onDay(R.gap)}ki boşluk da kapanacak.` : ''}` : `Günü kodlamana ${dur(rest)} var.${R.gap ? ` Bugün tam gün olursa ${onDay(R.gap)}ki boşluk da kapanır.` : ''}`;
  const later = `Bugünü tam bitirirsen ${R.would} gün olur.`, g = R.coded ? `<b>Günün anı</b>${moment(st, C, today)}${foot}` : R.begun ? `<b>${chainOf(R)}</b>${R.would > R.chain ? later : 'Bugün de sayıldı.'}${gains(st, today)}` : R.chain ? `<b>Zincirin ${R.chain} gün.</b>Bugün bir bölüm bitirmen sürdürmeye yeter.` : R.list.length > 1 ? `<b>Zincirin bekliyor.</b>${R.would > 1 ? later : 'Bir bölüm bitir, yeniden başlasın.'}` : '<b>Zincirin bugün başlıyor.</b>Bir bölüm bitirmen yeter.';
  return `<div class="sheet"><div class="day"><button class="bub ${R.coded ? 'ok' : ready ? 'rdy' : ''}" id="bub" ${ready ? '' : 'disabled'} aria-label="${R.coded ? `${name(today)} kodlandı` : ready ? 'Günü kodla. Basılı tut.' : `${all} bölümden ${n} tanesi bitti`}"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="bc"><circle cx="50" cy="50" r="40"/></clipPath></defs><circle class="hub" cx="50" cy="50" r="40"/><g clip-path="url(#bc)"><path class="scr" pathLength="1" d="${PENCIL}"/><circle class="fil" cx="50" cy="50" r="40"/></g><g transform="rotate(-90 50 50)">${p.blocks.map((_, i) => `<circle class="seg ${R.coded || !r || i < Math.min(n, from ?? n) ? 'on' : i < n ? 'new' : ''}" cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="${(seg - (all > 1 ? 1.4 : 0)).toFixed(2)} 100" stroke-dashoffset="${(-i * seg - .7).toFixed(2)}"/>`).join('')}</g></svg><span>${R.coded ? `${+today.slice(8)}<small>${trDate(today, { month: 'long' })}</small>` : ready ? 'Basılı tut' : `${n}/${all}<small>bölüm</small>`}</span></button><div><h2>${h}</h2><p>${t}</p></div></div>${nx ? `<button class="${ready ? 'alt' : 'go'} nxt" id="nxb">Sıradaki: ${esc(nx.title)}</button>` : ''}${row(R, exam)}<div class="gain" tabindex="-1">${g}</div></div>`;
}
// the learner fills the bubble by holding it; letting go early empties it again
export function hold(b, end, short) {
  const s = b.querySelector('.scr'), MS = 1000; let on = false, v = 0, last = 0, over = false;
  const tick = t => { if (over) return; const d = last ? t - last : 16; last = t; v = Math.min(1, Math.max(0, v + (on ? d / MS : -d / 300))); s.style.strokeDashoffset = 1 - v; if (v >= 1) { over = true; end(); return; } if (on || v > 0) requestAnimationFrame(tick); else last = 0; };
  const off = () => { if (!on) return; on = false; b.classList.remove('held'); if (!over && v < .35) short?.(); };
  b.onpointerdown = e => { if (over || on || e.button) return; try { b.setPointerCapture(e.pointerId); } catch { } on = true; b.classList.add('held'); if (v === 0) requestAnimationFrame(tick); };
  b.onpointerup = b.onpointercancel = off; b.oncontextmenu = e => e.preventDefault();
  b.onclick = e => { if (!e.detail && !over) { over = true; s.style.strokeDashoffset = 0; end(); } }; // keyboard and screen readers: one press is enough
}
