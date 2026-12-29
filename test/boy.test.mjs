import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { dayPlan } from '../js/plan.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const C = Object.fromEntries(['items', 'words', 'vocab', 'skills', 'lessons', 'mocks', 'metin'].map(n => [n, load(n)])); C.bank = C.items.filter(i => i.set === 'bank'); C.topics = load('topics').list; C.tur = load('topics').types; C.every = [...C.tur, ...C.topics]; C.byId = Object.fromEntries(C.items.map(i => [i.id, i]));
const L = C.items.filter(i => i.les), words = s => s.split(/\s+/).length;

test('every grammar lesson has three questions as long as those of the exam', () => {
  assert.equal(L.length, 3 * C.topics.length); let longest = 0; const place = [0, 0, 0, 0, 0];
  for (const t of C.topics) assert.equal(L.filter(q => q.les === t.id).length, 3, t.id);
  for (const q of L) {
    assert.equal(q.set, 'bank'); assert.equal(q.opts.length, 5); assert.equal(new Set(q.opts).size, 5, q.id); assert.ok(C.skills[q.skill], q.skill);
    if (q.sec === 'gramer') assert.deepEqual(q.top, [q.les], q.id + ' needs its own lesson only'); else assert.equal(q.sec, 'kelime');
    assert.ok(words(q.stem) >= 23 && words(q.stem) <= 40, q.id + ' ' + words(q.stem)); const gaps = q.stem.split('----').length - 1; assert.ok(gaps === 1 || gaps === 2); for (const o of q.opts) assert.equal(o.split(' / ').length, gaps, q.id);
    for (const c of q.clue) assert.ok(q.stem.includes(c), q.id + ': ' + c); q.trap.forEach((x, i) => assert.equal(!x, i === q.ans, q.id)); assert.ok(!/[—!]|\b(ilk|son|ikinci|üçüncü) (şık|seçenek)/.test(q.why + q.trap.join(' ')), q.id);
    place[q.ans]++; if (q.opts.every((o, i) => i === q.ans || o.length < q.opts[q.ans].length)) longest++;
  }
  assert.ok(Math.max(...place) - Math.min(...place) <= 4, 'answers are spread: ' + place); assert.ok(longest < L.length * .2, 'the longest option is not the answer: ' + longest);
});
const learner = () => { const st = E.newState(); let n = 0; const rec = (d, kind, data) => E.applyEvent(st, { id: 'b' + ++n, ts: +new Date(d) + n * 1000, kind, data }); rec('2026-12-28T09:00', 'profile', { examDate: '2027-01-16', hours: 4, booklets: true, path: 'sifir' }); return { st, rec }; };
test('they wait for their lesson and lead the grammar block right after it', () => {
  const { st, rec } = learner(), now = +new Date('2027-01-02T12:00'), all = C.topics; for (const q of L.filter(q => q.sec === 'gramer')) assert.ok(!E.fair(st, all)(q));
  for (const [d, id] of [['2026-12-28', 'z-perfect'], ['2026-12-28', 'z-pastperf'], ['2027-01-02', 'p-edilgen']]) rec(d + 'T10:00', 'topic', { id, right: 11, n: 12, miss: [] });
  const got = E.pickItems(C.bank, st, { sec: 'gramer', n: 6, only: E.fair(st, all), lift: E.lately(st, now) }); assert.deepEqual(got.slice(0, 3).map(q => q.les), ['p-edilgen', 'p-edilgen', 'p-edilgen'], 'today’s lesson first');
  assert.equal(E.pickItems(C.bank, st, { sec: 'gramer', n: 200, only: E.fair(st, all) }).filter(q => q.les).length, 9);
});
test('they fill the grammar block but never bring it into the day', () => {
  const { st, rec } = learner(), day = '2026-12-29', now = +new Date(day + 'T09:00'); for (const id of ['z-harita', 'z-genis']) rec('2026-12-28T10:00', 'topic', { id, right: 11, n: 12, miss: [] });
  const ask = () => dayPlan({ st, C, now, today: day, round: 0, diagLeft: C.diag || [], verifyLeft: 0, due: 0, errors: 0, topicsDue: 0 }).blocks; // both lessons have no other questions than their three long ones
  assert.ok(E.pickItems(C.bank, st, { sec: 'gramer', n: 99, only: E.fair(st, C.topics) }).length >= 6); assert.ok(!ask().some(b => b.id === 'g-konu' || b.id === 't-gramer'));
});
// ---------- half exams ----------
const EX = C.items.filter(i => i.set === 'prova1');
test('two halves make one exam', () => {
  const [a, b] = E.HALVES.map(id => E.examItems(C.items, id)); assert.equal(a.length, 40); assert.equal(b.length, 40); assert.equal(new Set([...a, ...b].map(q => q.id)).size, 80);
  for (const h of [a, b]) { for (const s of E.SECTIONS) assert.ok(Math.abs(h.filter(q => q.sec === s.id).length - s.n / 2) <= 2, s.id); assert.deepEqual(h.map(q => q.n), h.map(q => q.n).sort((x, y) => x - y)); for (const p of new Set(h.map(q => q.pass).filter(Boolean))) assert.equal(h.filter(q => q.pass === p).length, EX.filter(q => q.pass === p).length, 'texts stay whole: ' + p); }
  const { st, rec } = learner(), one = (id, right) => ({ mock: id, right, blank: 1, rw: 1, wr: 2, ms: 5e6, marks: E.examItems(C.items, id).slice(0, 2).map(q => q.n), order: Object.fromEntries(E.examItems(C.items, id).map(q => [q.n, q.ans])) });
  rec('2027-01-02T14:00', 'mock', one('yarim1', 25)); assert.equal(st.mocks.length, 1); rec('2027-01-09T14:00', 'mock', one('yarim2', 28));
  const w = st.mocks.at(-1); assert.equal(st.mocks.length, 3); assert.equal(w.mock, 'prova1'); assert.equal(w.right, 53); assert.equal(Object.keys(w.order).length, 80); assert.equal(w.marks.length, 4); assert.equal(w.ms, 1e7);
});
test('half exams come on short days only, after the methods, and never back to back', async () => {
  const { halfToday } = await import('../js/plan.js'), { st, rec } = learner(); rec('2026-12-28T09:01', 'profile', { examDate: '2027-01-16', hours: 2, booklets: true, path: 'test' });
  const at = d => halfToday({ st, C, today: d, left: Math.round((new Date('2027-01-16') - new Date(d)) / E.DAY) }); assert.equal(at('2027-01-02'), null, 'the methods first');
  for (const t of C.tur.filter(t => !t.sec)) rec('2026-12-30T10:00', 'topic', { id: t.id, right: 11, n: 12, miss: [] }); assert.equal(at('2027-01-01'), null, 'a Friday'); assert.equal(at('2027-01-02'), 'yarim1');
  rec('2027-01-02T14:00', 'mock', { mock: 'yarim1', right: 25 }); rec('2027-01-02T14:01', 'block', { day: '2027-01-02', id: 'deneme', done: true, min: 90 }); for (const d of ['2027-01-03', '2027-01-05', '2027-01-08']) assert.equal(at(d), null, d); assert.equal(at('2027-01-09'), 'yarim2');
  rec('2027-01-09T14:00', 'mock', { mock: 'yarim2', right: 25 }); assert.equal(at('2027-01-10'), null);
  const l = learner(); l.rec('2026-12-28T09:01', 'profile', { examDate: '2027-01-16', hours: 2, booklets: true, path: 'test' }); for (const t of C.tur.filter(t => !t.sec)) l.rec('2027-01-05T10:00', 'topic', { id: t.id, right: 11, n: 12, miss: [] });
  l.rec('2027-01-09T14:00', 'mock', { mock: 'yarim1', right: 25 }); l.rec('2027-01-09T14:01', 'block', { day: '2027-01-09', id: 'deneme', done: true, min: 90 }); const late = d => halfToday({ st: l.st, C, today: d, left: Math.round((new Date('2027-01-16') - new Date(d)) / E.DAY) }); assert.equal(late('2027-01-11'), null); assert.equal(late('2027-01-12'), 'yarim2', 'a late first half: the other one three days later');
});
test('an exam opened from Çalış counts for the plan', async () => {
  const { dayPlan, halfToday } = await import('../js/plan.js'), l = learner(), { st, rec } = l; rec('2026-12-28T09:01', 'profile', { examDate: '2027-01-16', hours: 2, booklets: true, path: 'test' }); for (const t of C.tur.filter(t => !t.sec)) rec('2027-01-05T10:00', 'topic', { id: t.id, right: 11, n: 12, miss: [] });
  const at = d => halfToday({ st, C, today: d, left: Math.round((new Date('2027-01-16') - new Date(d)) / E.DAY) });
  rec('2027-01-07T14:00', 'mock', { mock: 'yarim2', right: 25 }); assert.equal(at('2027-01-08'), null); assert.equal(at('2027-01-10'), 'yarim1', 'the half that is left, whichever it is');
  rec('2027-01-10T14:00', 'mock', { mock: 'yarim1', right: 25 }); rec('2027-01-10T14:01', 'block', { day: '2027-01-10', id: 'deneme', done: true, min: 90 }); assert.equal(at('2027-01-10'), null);
});
