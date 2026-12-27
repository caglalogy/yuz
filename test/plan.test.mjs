import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { dayPlan, phaseOf, planKey, roundOf, teachOrder, TYPES } from '../js/plan.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const C = Object.fromEntries(['items', 'passages', 'words', 'vocab', 'skills', 'lessons', 'mocks'].map(n => [n, load(n)])); C.bank = C.items.filter(i => i.set === 'bank'); C.topics = load('topics').list; C.byId = Object.fromEntries(C.items.map(i => [i.id, i]));
C.diag = [1, 2, 3, 4, 5].map(n => C.items.filter(i => i.set === 'diag' && i.ses === n));
const ACTS = ['diag', 'vocab', 'verify', 'cards', 'drill', 'errors', 'lesson', 'mock', 'prova', 'tick', 'go', 'link', 'topic', 'topicReview', 'patterns'];
// walks a whole preparation with a learner of a given strength
export function simulate({ hours = 4, booklets = true, skill = .6, log, path, switchOn, from = 0, knows = [], more = 0 } = {}) {
  let st = E.newState(), n = 0, now; const rec = (kind, data) => E.applyEvent(st, { id: 'e' + ++n, ts: now += 1000, kind, data }), days = [];
  now = +new Date('2026-12-28T09:00'); rec('profile', { examDate: '2027-01-16', hours, booklets, ...(path && { path }) });
  const know = {}; for (const k of Object.keys(C.skills)) know[k] = E.rnd(E.hash(k)) < skill;
  const answer = (q, ctx) => { const knows = know[q.skill], ok = E.rnd(E.hash(q.id) + n) < (knows ? .93 : .3); rec('ans', { item: q.id, skill: q.skill, sec: q.sec, ok, conf: knows ? 2 : ok && n % 3 ? 1 : 0, ms: 45000, ctx, words: 30, choice: 0 }); if (!ok) know[q.skill] ||= E.rnd(n) < .25; };
  for (let d = from; d < 20; d++) {
    if (d === switchOn) { now = +new Date('2026-12-28T08:00') + d * E.DAY; rec('profile', { path: path ? 'test' : 'sifir' }); path = path ? '' : 'sifir'; }
    now = +new Date('2026-12-28T09:00') + d * E.DAY; const today = new Date(now).toISOString().slice(0, 10), seen = new Set(); let min = 0, titles = [], rounds = [];
    for (let guard = 0; guard < 99; guard++) {
      const diagLeft = C.diag.map((l, i) => ({ n: i + 1, left: l.filter(x => !st.items[x.id]).length, all: l.length }));
      const ask = round => dayPlan({ st, C, now, today, round, diagLeft, verifyLeft: Object.keys(C.skills).filter(k => /belirsiz|muhtemel/.test(E.skillStatus(st.skills[k]))).length * 2, due: E.dueCards(st, now).length, errors: E.dueErrors(st, now).length, topicsDue: E.dueTopics(st, now).length }), p = ask();
      assert.ok(p.title && p.blocks.length, today); for (const b of p.blocks) { assert.ok(ACTS.includes(b.go), b.go); assert.ok(b.title && b.sub && Number.isFinite(b.min), JSON.stringify(b)); if (b.go === 'lesson') assert.ok(C.lessons.find(l => l.id === b.les), 'lesson ' + b.les); }
      assert.equal(new Set(p.blocks.map(b => b.id)).size, p.blocks.length, 'duplicate block on ' + today + ': ' + p.blocks.map(b => b.id));
      { const kept = st.plans[planKey(today, p.round)]; if (p.freeze && (!kept || (kept.path || '') !== (p.freeze.path || ''))) rec('plan', p.freeze); }
      if (guard === 0 || p.round && p.round !== rounds.at(-1)) titles.push(p.title + ' [' + p.blocks.map(b => b.id + ' ' + b.min).join(', ') + '] ' + p.blocks.reduce((a, b) => a + b.min, 0) + ' dk');
      if (p.round && p.round !== rounds.at(-1)) rounds.push(p.round);
      const b = p.blocks.find(b => !b.done); assert.equal(p.next, !b && p.blocks.length > 0 && 19 - d > 1, 'going on is offered when all is done, never before'); if (!b && p.next && p.round < more) { rec('plan', ask(p.round + 1).freeze); assert.equal(roundOf(st, today), p.round + 1); continue; }
      if (!b || (p.title === 'Seviye testi' && min > hours * 60)) break; assert.ok(!seen.has(b.id) || b.go === 'link', 'block does not finish: ' + b.id); seen.add(b.id); const spent = b.topic && knows.includes(b.topic) ? 5 : b.min; min += spent;
      if (b.go === 'diag') C.diag[b.arg - 1].forEach(q => answer(q, 'diag')); else if (b.go === 'vocab') rec('vocab', { known: .7, no: [] });
      else if (b.go === 'drill') E.pickItems(C.bank, st, { sec: b.sec, skill: b.skill, n: b.n, easy: b.easy }).forEach(q => answer(q, 'drill'));
      else if (b.go === 'errors') E.dueErrors(st, now).slice(0, 25).forEach(id => answer(C.byId[id], 'review'));
      else if (b.go === 'patterns') { const l = C.words.filter(w => w.g && !st.cards[w.w]).slice(0, b.fresh); assert.equal(l.length, b.fresh, 'as many patterns as promised'); l.forEach(w => rec('card', { w: w.w, g: 2 })); }
      else if (b.go === 'cards') { E.dueCards(st, now).forEach(w => rec('card', { w, g: E.rnd(n) < .85 ? 2 : 0 })); C.words.filter(w => !st.cards[w.w] && !w.g).slice(0, b.fresh || 0).forEach(w => rec('card', { w: w.w, g: 2 })); }
      else if (b.go === 'lesson') rec('lesson', { id: b.les }); else if (b.go === 'topic') { assert.ok(C.topics.some(t => t.id === b.topic)); if (knows.includes(b.topic)) rec('topic', { id: b.topic, right: 6, n: 6, miss: [], skip: 1 }); else rec('topic', { id: b.topic, right: E.rnd(n) < .7 ? 11 : 7, n: 12, miss: [] }); } else if (b.go === 'topicReview') E.dueTopics(st, now).slice(0, 3).forEach(id => rec('topic', { id, right: 5, n: 6, miss: [] })); else if (b.go === 'mock' || b.go === 'prova') rec('mock', { mock: b.mock || b.set, right: 60 });
      if (b.go !== 'diag' && b.go !== 'vocab') rec('block', { day: today, id: b.id, done: true, min: spent });
    }
    days.push({ today, min, titles, did: Object.keys(st.days[today] || {}), plan: st.plans[today], test: C.diag.flat().some(q => st.items[q.id] && new Date(st.items[q.id].first).toISOString().slice(0, 10) === today) }); titles.forEach((x, i) => log?.(i ? '        +' : today, phaseOf(19 - d), min + ' dk', x));
  }
  return { st, days, C };
}
for (const o of [{}, { booklets: false }, { hours: 2 }, { hours: 6 }, { hours: 1 }, { skill: .95 }, { skill: .05 }]) test('twenty days run without a dead end ' + JSON.stringify(o), () => {
  const { st, days } = simulate(o); const H = (o.hours || 4) * 60;
  for (const d of days.slice(0, -2)) if (!d.test) assert.ok(d.min <= H * 1.2, `${d.today} has ${d.min} min for ${H}`);
  if (H >= 240) { for (const l of C.lessons.filter(l => l.kind === 'tip')) assert.ok(st.lessons[l.id], l.id + ' was never taught'); for (const d of days.slice(1, -2)) assert.ok(/okuma|deneme/.test(d.titles[0]), d.today + ' has no reading'); }
  if (H >= 240) assert.equal(st.mocks.length, o.booklets === false ? 2 : 5);
});
if (process.argv.includes('--show')) simulate({ log: console.log });
if (process.argv.includes('--zero')) simulate({ log: console.log, path: 'sifir', hours: +process.argv.at(-1) || 4, more: process.argv.includes('--more') ? 1 : 0 });

const ORDER = teachOrder(C).map(t => t.id), topicsOf = days => days.flatMap(d => d.did.filter(x => x.startsWith('k-')).map(x => x.slice(2)));
for (const o of [{}, { booklets: false }, { hours: 3 }, { hours: 2 }, { hours: 1.5 }, { hours: 1 }, { hours: 6 }, { skill: .05 }, { skill: .95 }]) test('from scratch: topics, types and words in order ' + JSON.stringify(o), () => {
  const { st, days } = simulate({ path: 'sifir', ...o }), H = (o.hours || 4) * 60, T = topicsOf(days), left = d => 19 - days.indexOf(d);
  assert.ok(days.every(d => !/Seviye testi/.test(d.titles[0])) && !Object.keys(st.items).some(id => C.byId[id].set === 'diag'), 'no level test');
  for (const d of days.slice(0, -2)) assert.ok(d.min <= H * 1.2, `${d.today} has ${d.min} min for ${H}`);
  assert.deepEqual(T.slice(0, 2), ['z-harita', 'z-genis']); assert.equal(new Set(T).size, T.length); assert.deepEqual(T, ORDER.filter(x => T.includes(x)), 'teaching order');
  if (H >= 240) assert.equal(T.length, 36); else for (const x of ['b-sistem', 'e-fiil', 'p-edilgen', 's-uzun']) assert.ok(T.includes(x), x); // when time is short, something from every family
  for (const d of days) { const g = d.did.indexOf('g-konu'); if (g >= 0) assert.ok(d.did.slice(g).every(x => !x.startsWith('k-')), d.today + ' asks grammar before its topic'); }
  // the method of a type comes before its questions, and long texts wait
  for (const s of TYPES) { const at = k => days.findIndex(d => d.did.includes(k)); if (at('s-' + s) >= 0) assert.ok(at('t-' + s) >= 0 && at('t-' + s) <= at('s-' + s), s); }
  assert.ok(!days.slice(0, 4).some(d => d.did.includes('s-okuma')), 'reading waits'); if (H >= 120) { for (const s of TYPES) assert.ok(st.lessons['tip-' + s], s); const R = days.slice(7, -2).filter(d => d.did.some(x => /s-okuma|deneme/.test(x))).length; assert.ok(R >= (H >= 240 ? 11 : 8), 'reading on ' + R + ' of 11 days'); }
  // the first full exam comes when the basic topics are behind
  const first = days.find(d => d.did.includes('deneme')); if (H >= 150) assert.equal(first.today, '2027-01-06'); else assert.equal(first, undefined);
  if (H >= 240) assert.equal(st.mocks.length, o.booklets === false ? 2 : 3);
});
test('from scratch: a known topic passes by the short test and the next one takes its place', () => {
  const known = ORDER.slice(0, 9), { days } = simulate({ path: 'sifir', knows: known }), T = topicsOf(days);
  assert.ok(known.every(x => days[0].did.includes('k-' + x)), 'all known ones on the first day'); assert.ok(days[0].min <= 240, 'freed time is used, not exceeded'); assert.equal(T.length, 36); assert.deepEqual(T, ORDER);
  for (const t of C.topics) { const q = E.pickQuick(t); assert.equal(q.length, 6, t.id); assert.equal(new Set(q.map(x => x[0])).size, 6); assert.ok(q.filter(([, x]) => x.t !== 'mc').length >= 3, t.id + ' can be passed by luck'); }
});
for (const o of [{ path: 'sifir', more: 1 }, { path: 'sifir', more: 1, hours: 2 }, { path: 'sifir', more: 3, hours: 1 }, { more: 1 }, { more: 2, hours: 1.5 }, { more: 1, booklets: false }]) test('going on to the next day after a finished one ' + JSON.stringify(o), () => {
  const { more, ...base } = o, a = simulate(base), b = simulate(o), mocks = r => r.days.filter(d => d.did.includes('deneme')).map(d => d.today), raw = r => r.days.flatMap(d => d.did).filter(x => x.startsWith('k-') && C.topics.some(t => 'k-' + t.id === x.split('~')[0])).map(x => x.split('~')[0].slice(2));
  if (!o.booklets && base.path) assert.deepEqual(mocks(b), mocks(a), 'full exams keep their dates'); assert.ok(b.days.every(d => !d.did.some(x => /^(deneme|ais|basvuru|k2)~/.test(x))), 'exams, application and evening words are not brought forward');
  const day = r => r.days.findIndex(d => d.did.some(x => /~1/.test(x))); assert.equal(day(a), -1); assert.ok(day(b) >= 0 && day(b) <= 1, 'offered from the first finished day'); assert.ok(!b.days.at(-2).did.some(x => /~/.test(x)), 'the last day is for rest');
  if (base.path) { const T = raw(b); assert.equal(new Set(T).size, T.length, 'no topic twice'); assert.ok(T.length >= raw(a).length); assert.deepEqual(T.slice(0, 2), ['z-harita', 'z-genis']); if (!o.hours) { assert.deepEqual(T, ORDER); const end = r => r.days.findIndex(d => raw({ days: r.days.slice(0, r.days.indexOf(d) + 1) }).length === 36); assert.ok(end(b) <= end(a) - 5, 'topics finish days earlier'); } }
});
for (const o of [{ switchOn: 1 }, { switchOn: 6 }, { path: 'sifir', switchOn: 3 }, { path: 'sifir', from: 8 }, { path: 'sifir', from: 14 }, { path: 'sifir', from: 17 }, { switchOn: 12, hours: 2 }]) test('the path can change on any day ' + JSON.stringify(o), () => {
  const { days } = simulate(o); for (const d of days.slice(0, -2)) if (!d.test) assert.ok(d.min <= (o.hours || 4) * 60 * 1.2, `${d.today}: ${d.min}`);
  if (o.from === 14) assert.ok(!days[0].did.includes('deneme')); // no full exam on the very first day
});

test('a day starts at midnight', () => {
  assert.equal(E.startOfDay(+new Date('2026-12-29T00:00')), +new Date('2026-12-29T00:00')); assert.equal(E.startOfDay(+new Date('2026-12-28T23:59')), +new Date('2026-12-28T00:00'));
  const run = from => { // the whole level test in one sitting that starts at the given moment
    const st = E.newState(); let n = 0, t = +new Date('2026-12-28T10:00'); const rec = (kind, data) => E.applyEvent(st, { id: 'g' + ++n, ts: t += 20000, kind, data });
    rec('profile', { examDate: '2027-01-16', hours: 4, booklets: true }); rec('vocab', { known: .7, no: [] });
    t = +new Date(from); C.diag.flat().forEach(q => rec('ans', { item: q.id, skill: q.skill, sec: q.sec, ok: true, conf: 2, ms: 20000, ctx: 'diag', words: 30, choice: 0 }));
    return today => dayPlan({ st, C, now: +new Date(today + 'T23:58'), today, diagLeft: C.diag.map((l, i) => ({ n: i + 1, left: 0, all: l.length })), verifyLeft: 0, due: 0, errors: 0 }).title;
  };
  const evening = run('2026-12-28T22:50'); assert.equal(evening('2026-12-28'), 'Seviye testi bitti'); assert.notEqual(evening('2026-12-29'), 'Seviye testi bitti'); // finished before midnight: the next day is a full one
  assert.equal(run('2026-12-29T00:10')('2026-12-29'), 'Seviye testi bitti');
});
