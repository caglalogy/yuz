import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { road, full, began, moment, sheet, onDay, dur, step } from '../js/gun.js'; import { dayPlan } from '../js/plan.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const C = Object.fromEntries(['items', 'words', 'vocab', 'skills', 'lessons', 'mocks', 'metin'].map(n => [n, load(n)])); C.topics = load('topics').list; C.tur = load('topics').types; C.every = [...C.tur, ...C.topics]; C.byId = Object.fromEntries(C.items.map(i => [i.id, i])); C.bank = C.items.filter(i => i.set === 'bank'); C.diag = [1, 2, 3, 4, 5].map(n => C.items.filter(i => i.set === 'diag' && i.ses === n));
// days in short: f all parts of the plan, h one part, - nothing
const at = (day, h = 10) => +new Date(`${day}T${String(h).padStart(2, '0')}:00`), D = n => step('2026-12-28', n);
function learner(days = '', { exam = '2027-01-16', hours = 4 } = {}) {
  const st = E.newState(); let n = 0; const rec = (day, kind, data, h) => E.applyEvent(st, { id: 'e' + ++n, ts: at(day, h) + n * 1000, kind, data });
  rec(D(0), 'profile', { examDate: exam, hours });
  [...days].forEach((c, i) => { if (c === '-') return; rec(D(i), 'plan', { day: D(i), v: 3, ids: ['k1', 's-okuma', 'k2'] }); for (const id of c === 'f' ? ['k1', 's-okuma', 'k2'] : ['k1']) rec(D(i), 'block', { day: D(i), id, done: true, min: 20 }); });
  return { st, rec };
}
const signs = R => R.list.map(c => c.s).join('');
test('days before today are read from the plans and the finished parts', () => {
  const { st } = learner('ffhf-ff'); const R = road(st, C, D(7)); assert.equal(signs(R), 'ffhfbft'.replace('bft', 'bfft')); assert.equal(R.chain, 7); assert.equal(R.begun, false); assert.equal(R.gap, undefined);
});
test('each full day closes one empty day, the nearest first; a day that was only begun closes none', () => {
  assert.equal(signs(road(learner('f--h').st, C, D(4))), 'fgght'); assert.equal(signs(road(learner('f--f').st, C, D(4))), 'fgbft'); assert.equal(signs(road(learner('f--ff').st, C, D(5))), 'fbbfft');
  const R = road(learner('f--f').st, C, D(4)); assert.equal(R.gap, D(1)); assert.equal(R.chain, 2); assert.equal(R.would, 5, 'closing the gap joins the days before it');
});
test('the chain waits for today and breaks only after an empty day', () => {
  assert.equal(road(learner('ff').st, C, D(2)).chain, 2); assert.deepEqual(['chain', 'would'].map(k => road(learner('ff').st, C, D(3))[k]), [0, 4]); assert.deepEqual(['chain', 'would'].map(k => road(learner('f').st, C, D(4))[k]), [0, 2]);
  const { st, rec } = learner('ff-'); rec(D(3), 'block', { day: D(3), id: 'k1', done: true, min: 20 }); let R = road(st, C, D(3)); assert.equal(signs(R), 'ffgt'); assert.equal(R.chain, 1); assert.ok(R.begun);
  rec(D(3), 'gun', { day: D(3) }); R = road(st, C, D(3)); assert.equal(signs(R), 'ffgt', 'all parts are done, but the learner has not coded the day yet'); assert.equal(R.gap, D(2));
  rec(D(3), 'gun', { day: D(3), kod: 1 }); R = road(st, C, D(3)); assert.equal(signs(R), 'ffbf'); assert.equal(R.mended, D(2)); assert.equal(R.chain, 4); assert.ok(R.coded);
  assert.equal(signs(road(st, C, D(4))), 'ffbft', 'the same picture the next day');
});
test('a finished day counts as full the next day even when it was never coded', () => { const { st } = learner('f'); assert.equal(st.gun[D(0)], undefined); assert.ok(full(st, C, D(0))); });
test('study outside the plan keeps a day from looking empty', () => {
  const { st, rec } = learner('f'); for (let i = 0; i < 19; i++) rec(D(1), 'card', { w: 'w' + i, g: 2 }); assert.equal(began(st, D(1)), false); rec(D(1), 'card', { w: 'x', g: 2 }); assert.ok(began(st, D(1))); assert.equal(signs(road(st, C, D(2))), 'fht'); assert.equal(began(st, D(0)), true);
});
test('nobody starts with an empty day', () => { const { st } = learner('--h'); assert.equal(signs(road(st, C, D(3))), 'ht'); assert.equal(signs(road(learner().st, C, D(5))), 't'); });
test('a topic passed by its short test does not leave the day unfinished, but only on that day', () => {
  for (const [d, want] of [[0, true], [2, false]]) { const { st, rec } = learner(); rec(D(0), 'plan', { day: D(0), v: 3, ids: ['k-c-kosul', 'p-c-kosul', 'k1'] }); for (const id of ['k1', 'k-c-kosul']) rec(D(0), 'block', { day: D(0), id, done: true, min: 5 }); rec(D(d), 'topic', { id: 'c-kosul', right: 6, n: 6, miss: [], skip: 1 }); assert.equal(full(st, C, D(0)), want); }
});
test('the level test and a full exam make a full day without a kept plan', () => {
  const { st, rec } = learner(); C.diag.slice(0, 2).flat().forEach(q => rec(D(0), 'ans', { item: q.id, skill: q.skill, sec: q.sec, ok: true, conf: 2, ms: 3e4, ctx: 'diag' })); rec(D(1), 'vocab', { known: .7, no: [] }); C.diag.slice(2).flat().forEach(q => rec(D(1), 'ans', { item: q.id, skill: q.skill, sec: q.sec, ok: true, conf: 2, ms: 3e4, ctx: 'diag' }));
  assert.equal(signs(road(st, C, D(2))), 'hft'); assert.match(moment(st, C, D(1)), /Seviye testini bitirdin/);
  rec(D(2), 'block', { day: D(2), id: 'k1', done: true, min: 15 }); rec(D(2), 'block', { day: D(2), id: 'deneme', done: true, min: 180 }); assert.equal(signs(road(st, C, D(3))), 'hfht'); rec(D(2), 'block', { day: D(2), id: 'k2', done: true, min: 30 }); assert.equal(signs(road(st, C, D(3))), 'hfft');
});
test('a mistake is closed only by two sure right answers, and says so once', () => {
  const { st, rec } = learner(), q = C.bank.filter(i => i.skill === 'g-ccontrast'), a = (d, i, ok, conf, twin) => rec(D(d), 'ans', { item: q[i].id, skill: q[i].skill, sec: q[i].sec, ok, conf, ms: 41000, ctx: 'cold', words: 20, ...(twin !== undefined && { twin: q[twin].id }) });
  a(0, 0, false, 2); a(1, 1, true, 2, 0); assert.equal(st.closed.length, 0); a(3, 2, true, 1, 0); assert.equal(st.closed.length, 0, 'not sure, so it starts again'); a(4, 3, true, 2, 0); a(6, 4, true, 2, 0);
  assert.deepEqual(st.closed.map(c => [c.id, c.by]), [[q[0].id, q[4].id]]); assert.equal(moment(st, C, D(6)), "<strong>Zıtlık bağlaçları:</strong> 28\u00a0Aralık'ta yanıldığın sorunun benzerini bugün 41 saniyede, emin olarak çözdün.");
  a(0, 5, true, 0); a(1, 5, true, 2); a(4, 5, true, 2); assert.equal(st.closed.length, 1, 'a lucky answer was never a mistake');
});
test('the moment of the day is the rarest true thing', () => {
  const { st, rec } = learner(); rec(D(0), 'block', { day: D(0), id: 'k1', done: true, min: 120 }); assert.equal(moment(st, C, D(0)), 'Bugün 2 saat çalıştın.');
  const w = C.words.slice(0, 5).map(x => x.w); for (const d of [0, 1, 3]) for (const x of w) rec(D(d), 'card', { w: x, g: 2 }); assert.match(moment(st, C, D(3)), /^Bugün 5 kelime daha öğrendin: .* ve 2 tane daha\.$/); assert.doesNotMatch(moment(st, C, D(1)), /öğrendin/);
  rec(D(3), 'topic', { id: 'c-kosul', right: 11, n: 12, miss: [] }); assert.match(moment(st, C, D(3)), /dersini bitirdin ve testini %92 ile geçtin/); rec(D(5), 'topic', { id: 'c-kosul', right: 6, n: 6, miss: [] }); assert.match(moment(st, C, D(5)), /oturdu/);
  rec(D(5), 'mock', { mock: 'prova1', right: 52, marks: [] }); rec(D(8), 'mock', { mock: 'prova2', right: 60, marks: [] }); assert.match(moment(st, C, D(8)), /80 soruda 60 doğru.*8 fazla/); assert.doesNotMatch(moment(st, C, D(5)), /fazla/);
});
const plan = (st, today) => dayPlan({ st, C, now: at(today, 12), today, diagLeft: C.diag.map((l, i) => ({ n: i + 1, left: l.filter(x => !st.items[x.id]).length, all: l.length })), verifyLeft: 0, due: 0, errors: 0, topicsDue: 0 });
test('the sheet draws one piece for each part and the way to the exam', () => {
  for (const exam of ['2027-01-16', '2026-12-31', '2027-01-27', '2027-06-20']) for (const d of [0, 1, 2]) { const { st } = learner('fh', { exam }), today = D(d), left = Math.round((at(exam) - at(today)) / E.DAY); if (left <= 0) continue; const p = plan(st, today), h = sheet({ st, C, p, left, today }); assert.equal((h.match(/class="seg/g) || []).length, p.blocks.length); const n = (h.match(/data-day=/g) || []).length; assert.ok(n <= 29 && h.includes(`data-day="${today}"`), exam + ' ' + n); assert.doesNotMatch(h, /undefined|NaN|[—!]/); }
  for (const d of [19, 25]) { const { st } = learner('ffhfffffffffffffff'), h = sheet({ st, C, p: plan(st, D(d)), left: 19 - d, today: D(d) }); assert.doesNotMatch(h, /undefined|NaN|class="bub/); assert.match(h, /günü tam bitirdin/); }
});
test('dates and lengths read well', () => { assert.equal(onDay('2027-01-01'), "1\u00a0Ocak'ta"); assert.equal(onDay('2027-09-03'), "3\u00a0Eylül'de"); assert.equal(onDay('2027-06-03'), "3\u00a0Haziran'da"); assert.equal(dur(45), '45 dakika'); assert.equal(dur(215), '3,5 saat'); });
