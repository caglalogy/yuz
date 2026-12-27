import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { dayPlan, phaseOf } from '../js/plan.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const C = Object.fromEntries(['items', 'passages', 'words', 'vocab', 'skills', 'lessons', 'mocks'].map(n => [n, load(n)])); C.bank = C.items.filter(i => i.set === 'bank'); C.topics = load('topics').list; C.byId = Object.fromEntries(C.items.map(i => [i.id, i]));
C.diag = [1, 2, 3, 4, 5].map(n => C.items.filter(i => i.set === 'diag' && i.ses === n));
const ACTS = ['diag', 'vocab', 'verify', 'cards', 'drill', 'errors', 'lesson', 'mock', 'prova', 'tick', 'go', 'link', 'topic', 'topicReview', 'patterns'];
// walks a whole preparation with a learner of a given strength
export function simulate({ hours = 4, booklets = true, skill = .6, log } = {}) {
  let st = E.newState(), n = 0, now; const rec = (kind, data) => E.applyEvent(st, { id: 'e' + ++n, ts: now += 1000, kind, data }), days = [];
  now = +new Date('2026-12-28T09:00'); rec('profile', { examDate: '2027-01-16', hours, booklets });
  const know = {}; for (const k of Object.keys(C.skills)) know[k] = E.rnd(E.hash(k)) < skill;
  const answer = (q, ctx) => { const knows = know[q.skill], ok = E.rnd(E.hash(q.id) + n) < (knows ? .93 : .3); rec('ans', { item: q.id, skill: q.skill, sec: q.sec, ok, conf: knows ? 2 : ok && n % 3 ? 1 : 0, ms: 45000, ctx, words: 30, choice: 0 }); if (!ok) know[q.skill] ||= E.rnd(n) < .25; };
  for (let d = 0; d < 20; d++) {
    now = +new Date('2026-12-28T09:00') + d * E.DAY; const today = new Date(now).toISOString().slice(0, 10), seen = new Set(); let min = 0, titles = [];
    for (let guard = 0; guard < 40; guard++) {
      const diagLeft = C.diag.map((l, i) => ({ n: i + 1, left: l.filter(x => !st.items[x.id]).length, all: l.length }));
      const p = dayPlan({ st, C, now, today, diagLeft, verifyLeft: Object.keys(C.skills).filter(k => /belirsiz|muhtemel/.test(E.skillStatus(st.skills[k]))).length * 2, due: E.dueCards(st, now).length, errors: E.dueErrors(st, now).length, topicsDue: E.dueTopics(st, now).length });
      assert.ok(p.title && p.blocks.length, today); for (const b of p.blocks) { assert.ok(ACTS.includes(b.go), b.go); assert.ok(b.title && b.sub && Number.isFinite(b.min), JSON.stringify(b)); if (b.go === 'lesson') assert.ok(C.lessons.find(l => l.id === b.les), 'lesson ' + b.les); }
      assert.equal(new Set(p.blocks.map(b => b.id)).size, p.blocks.length, 'duplicate block on ' + today + ': ' + p.blocks.map(b => b.id));
      if (p.freeze && !st.plans[today]) rec('plan', p.freeze);
      if (guard === 0) titles.push(p.title + ' [' + p.blocks.map(b => b.id + ' ' + b.min).join(', ') + '] ' + p.blocks.reduce((a, b) => a + b.min, 0) + ' dk');
      const b = p.blocks.find(b => !b.done); if (!b || (p.title === 'Seviye testi' && min > hours * 60)) break; assert.ok(!seen.has(b.id) || b.go === 'link', 'block does not finish: ' + b.id); seen.add(b.id); min += b.min;
      if (b.go === 'diag') C.diag[b.arg - 1].forEach(q => answer(q, 'diag')); else if (b.go === 'vocab') rec('vocab', { known: .7, no: [] });
      else if (b.go === 'drill') E.pickItems(C.bank, st, { sec: b.sec, skill: b.skill, n: b.n }).forEach(q => answer(q, 'drill'));
      else if (b.go === 'errors') E.dueErrors(st, now).slice(0, 25).forEach(id => answer(C.byId[id], 'review'));
      else if (b.go === 'patterns') { const l = C.words.filter(w => w.g && !st.cards[w.w]).slice(0, b.fresh); assert.equal(l.length, b.fresh, 'as many patterns as promised'); l.forEach(w => rec('card', { w: w.w, g: 2 })); }
      else if (b.go === 'cards') { E.dueCards(st, now).forEach(w => rec('card', { w, g: E.rnd(n) < .85 ? 2 : 0 })); C.words.filter(w => !st.cards[w.w] && !w.g).slice(0, b.fresh || 0).forEach(w => rec('card', { w: w.w, g: 2 })); }
      else if (b.go === 'lesson') rec('lesson', { id: b.les }); else if (b.go === 'topic') { assert.ok(C.topics.some(t => t.id === b.topic)); rec('topic', { id: b.topic, right: E.rnd(n) < .7 ? 11 : 7, n: 12, miss: [] }); } else if (b.go === 'topicReview') E.dueTopics(st, now).slice(0, 3).forEach(id => rec('topic', { id, right: 5, n: 6, miss: [] })); else if (b.go === 'mock' || b.go === 'prova') rec('mock', { mock: b.mock || b.set, right: 60 });
      if (b.go !== 'diag' && b.go !== 'vocab') rec('block', { day: today, id: b.id, done: true, min: b.min });
    }
    days.push({ today, min, titles, test: C.diag.flat().some(q => st.items[q.id] && new Date(st.items[q.id].first).toISOString().slice(0, 10) === today) }); log?.(today, phaseOf(19 - d), min + ' dk', titles[0]);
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
