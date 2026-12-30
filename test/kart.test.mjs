import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { round, stopView, endView, NOUN, ROW } from '../js/kart.js';
const words = JSON.parse(fs.readFileSync(new URL('../data/words.json', import.meta.url))), W = Object.fromEntries(words.map(w => [w.w, w])), plain = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const ids = (n, p) => Array.from({ length: n }, (_, i) => p + i);
// ok: what the learner does, from the word and how often it was asked before
function play(o, ok, box = () => 1) {
  const R = round(o), asked = {}, log = [], stops = [], grades = {}; let w;
  for (;;) { if (R.stop()) { stops.push({ n: R.n, row: R.row, left: R.left() }); R.pass(); } if (!(w = R.next())) break; const k = asked[w] = (asked[w] || 0) + 1, r = R.answer(ok(w, k), { quick: true, box: box(w) }); log.push([w, r.s]); if (r.g !== undefined) (grades[w] ||= []).push(r.g); assert.ok(log.length < 9999); }
  return { R, log, stops, grades, asked };
}

test('a missed word is finished only after two right answers with other words in between', () => {
  const { R, log, grades } = play({ queue: ids(30, 'q'), fresh: [], maxMiss: 0 }, (w, k) => w !== 'q3' || k > 1), at = log.map((x, i) => x[0] === 'q3' ? i : -1).filter(i => i >= 0);
  assert.deepEqual(at.map(i => log[i][1]), ['yanlis', 'yari', 'duzeldi']); assert.ok(at[1] - at[0] > 4 && at[2] - at[1] > 9); assert.deepEqual(grades.q3, [0, 2]);
  assert.equal(R.list.length, 30); assert.equal(new Set(R.list.map(c => c.w)).size, 30); assert.equal(R.n, 32); assert.deepEqual(R.list.filter(c => c.fixed).map(c => c.w), ['q3']);
  const again = play({ queue: ids(8, 'q'), fresh: [], maxMiss: 0 }, (w, k) => w !== 'q0' || k === 2 || k > 3); assert.deepEqual(again.log.filter(x => x[0] === 'q0').map(x => x[1]), ['yanlis', 'yari', 'yanlis', 'yari', 'duzeldi']); assert.deepEqual(again.grades.q0, [0, 2]);
});
test('new words stop coming once enough of them were unknown', () => {
  const { R, asked } = play({ queue: ids(10, 'q'), fresh: ids(90, 'f'), maxMiss: 12 }, (w, k) => w[0] === 'q' || k > 1); assert.equal(R.miss, 12); assert.equal(Object.keys(asked).filter(w => w[0] === 'f').length, 12);
  const known = play({ queue: [], fresh: ids(36, 'f'), maxMiss: 12 }, () => true); assert.equal(known.R.list.length, 36); assert.deepEqual(known.grades.f0, [E.KNEW]);
});
test('every ten finished words make a stop, and the last row leads to the end instead', () => {
  const a = play({ queue: ids(35, 'q'), fresh: [], maxMiss: 0 }, (w, k) => k > 1 || +w.slice(1) % 4); assert.deepEqual(a.stops.map(s => s.row.length), [ROW, ROW, ROW]);
  assert.deepEqual(a.stops.flatMap(s => s.row.map(c => c.w)), a.R.list.slice(0, 30).map(c => c.w)); assert.equal(a.R.row.length, 5);
  assert.equal(play({ queue: ids(20, 'q'), fresh: [], maxMiss: 0 }, () => true).stops.length, 1); assert.equal(play({ queue: ids(9, 'q'), fresh: [], maxMiss: 0 }, () => true).stops.length, 0);
  // unseen words that will not be asked any more are nothing to go on for
  const b = round({ queue: [], fresh: ids(30, 'f'), maxMiss: 1 }); let k = 0; for (let w; k < 60 && (w = b.next()); k++) b.answer(k > 0); assert.equal(b.stop(), false); assert.equal(b.left(), 0);
});
test('the number of questions left is close to what really comes', () => {
  const off = []; for (let s = 0; s < 120; s++) { let z = 0; const r = () => E.rnd(s * 997 + ++z), pk = .2 + .6 * r(), rc = .6 + .35 * r(); const p = play({ queue: ids(20 + s, 'q'), fresh: ids(54, 'f'), maxMiss: 18 }, (w, k) => r() < (k > 1 ? .85 : w[0] === 'f' ? pk : rc)); for (const x of p.stops) off.push((x.left - (p.R.n - x.n)) / Math.max(10, p.R.n - x.n)); }
  off.sort((a, b) => a - b); assert.ok(Math.abs(off[off.length >> 1]) < .08, 'middle ' + off[off.length >> 1]); assert.ok(off[Math.floor(off.length * .1)] > -.35 && off[Math.floor(off.length * .9)] < .35);
});
test('somebody who keeps missing the repeats still sees a sensible number', () => {
  const R = round({ queue: ids(60, 'q'), fresh: ids(54, 'f'), maxMiss: 18 }); for (let i = 0; i < 400; i++) { R.next(); R.answer(false); assert.ok(R.left() <= 114 * 7, 'shows ' + R.left()); }
});
test('learned is said only on the step that makes a word learned', () => {
  const R = round({ queue: ['a', 'b', 'c'], fresh: ['d'], maxMiss: 5 }), s = {}; let w; const box = { a: 2, b: 1, c: 2 }; let first = true; while (w = R.next()) { const ok = !(w === 'c' && first); if (w === 'c') first = false; s[w] = R.answer(ok, { box: box[w] || 0, quick: false }).s; }
  assert.deepEqual(s, { a: 'ogrendi', b: 'tamam', c: 'duzeldi', d: 'tamam' });
  const c = E.gradeCard({ box: 2, reps: 2, lapses: 0 }, 2, Date.now(), '2027-01-16'); assert.equal(c.box, 3); assert.ok(c.got);
});
test('rounds are counted by day and by part of the plan, over several sittings', () => {
  const st = E.newState(), day = '2026-12-31', ts = +new Date(day + 'T21:00'), ev = (kind, data, t = ts) => E.applyEvent(st, { id: String(Math.random()), ts: t, kind, data });
  assert.equal(E.wordDay(st, day), 0); ev('tur', { day, n: 26, k: 11, min: 4, b: 'k1' }); ev('tur', { day, n: 30, k: 14, min: 5, b: 'k1' }); ev('tur', { day, n: 12, k: 9, min: 2 }); ev('block', { day, id: 'k1', done: true, min: 9 });
  assert.deepEqual(st.tur[day], { n: 68, k: 34, b: { k1: { n: 56, min: 9 } } }); assert.equal(E.wordDay(st, day), 68);
  ev('tur', { day, n: 40, k: 20, min: 6, b: 'k2' }, ts + 4 * 36e5); assert.equal(E.wordDay(st, day), 108, 'a round that runs past midnight stays with its day');
  ev('block', { day, id: 'kal', done: true, min: 15 }); assert.equal(E.wordDay(st, day), undefined, 'a part done before rounds were counted: no total rather than a wrong one');
  const free = E.newState(); E.applyEvent(free, { id: 'x', ts, kind: 'block', data: { day, id: 'k1', done: true, min: 0 } }); assert.equal(E.wordDay(free, day), 0, 'a part with nothing to ask does not hide the total');
});
test('the pages say what happened, in words that fit the numbers', () => {
  const w = words.slice(0, 40).map(x => x.w), row = (f, l = 0) => w.slice(0, 10).map((x, i) => ({ w: x, fixed: i < f, learnt: i >= 10 - l })), noun = NOUN.kelime, S = (f, o = {}) => plain(stopView({ row: row(f, o.l), total: 40, left: 63, W, noun, ...o }));
  assert.match(S(0), /10 kelime daha tamam Bu turda 40 oldu, yaklaşık 65 soru kaldı\. Hepsini ilk seferde bildin\./); assert.match(S(1), /Birinde önce yanılmıştın/); assert.match(S(4), /4 tanesinde önce yanılmıştın Sonra iki kez doğru yaptın\./); assert.match(S(10), /Hepsinde önce yanılmıştın/);
  assert.match(S(0, { total: 10, left: 7 }), /^10 kelime tamam Yaklaşık 7 soru kaldı\./); assert.match(S(2, { l: 2 }), new RegExp('Artık öğrendiklerin arasında: ' + w[8] + ', ' + w[9])); assert.match(S(2, { owe: 14 }), /planda bitmiş sayılması için 14 soru daha var/); assert.doesNotMatch(S(2), /planda/);
  const list = w.map((x, i) => ({ w: x, fixed: i % 4 === 0, learnt: i > 28 && i % 4 !== 0 })), e = plain(endView({ list, n: 71, day: 216, back: true, W, noun })), got = list.filter(c => c.learnt).length;
  assert.match(e, /^40 kelime tamam 71 soruda\. Bugün bütün kelime bölümlerinde 216 soru çözdün\./); assert.match(e, /İlk seferde bildin, 30/); assert.match(e, /Yanılıp düzelttin, 10/); assert.match(e, new RegExp(got + ' kelimeyi öğrendin')); assert.match(e, /Düzelttiğin 10 kelime yarın/); assert.doesNotMatch(e, /Kalanlar/);
  const only = plain(endView({ list: list.filter(c => !c.fixed && !c.learnt), n: 71, day: 71, early: true, owe: 3, back: false, W, noun: NOUN.kalip })); assert.doesNotMatch(only, /Bugün|Yanılıp|yarın|öğrendin/); assert.match(only, /Kalanlar kaybolmadı/); assert.match(only, /kalıp tamam/);
  for (const t of [e, only, S(3), S(0)]) assert.doesNotMatch(t, /undefined|NaN|[!—]/);
});
