import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { METHOD, dayPlan, phaseOf, planKey, roundOf, teachOrder, TYPES } from '../js/plan.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const C = Object.fromEntries(['items', 'passages', 'words', 'vocab', 'skills', 'lessons', 'mocks'].map(n => [n, load(n)])); C.bank = C.items.filter(i => i.set === 'bank'); C.topics = load('topics').list; C.tur = load('topics').types; C.every = [...C.tur, ...C.topics]; C.metin = load('metin'); C.byId = Object.fromEntries(C.items.map(i => [i.id, i]));
C.diag = [1, 2, 3, 4, 5].map(n => C.items.filter(i => i.set === 'diag' && i.ses === n));
const ACTS = ['diag', 'vocab', 'verify', 'cards', 'drill', 'errors', 'lesson', 'mock', 'prova', 'tick', 'go', 'link', 'topic', 'topicReview', 'patterns', 'cold', 'metin'];
// walks a whole preparation with a learner of a given strength
export function simulate({ hours = 4, booklets = true, skill = .6, log, path, switchOn, from = 0, knows = [], more = 0 } = {}) {
  let st = E.newState(), n = 0, now; const asked = [], cold = []; const rec = (kind, data) => E.applyEvent(st, { id: 'e' + ++n, ts: now += 1000, kind, data }), days = [];
  now = +new Date('2026-12-28T09:00'); rec('profile', { examDate: '2027-01-16', hours, booklets, ...(path && { path }) });
  const know = {}; for (const k of Object.keys(C.skills)) know[k] = E.rnd(E.hash(k)) < skill;
  const answer = (q, ctx, twin) => { const knows = know[q.skill], ok = E.rnd(E.hash(q.id) + n) < (knows ? .93 : .3); rec('ans', { item: q.id, skill: q.skill, sec: q.sec, ok, conf: knows ? 2 : ok && n % 3 ? 1 : 0, ms: 45000, ctx, words: 30, choice: 0, ...(twin && { twin }) }); if (!ok) know[q.skill] ||= E.rnd(n) < .25; };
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
      else if (b.go === 'drill') { const l = E.pickItems(C.bank, st, { sec: b.sec, n: b.n, easy: b.easy, ...(b.fair && { only: E.fair(st, C.topics), lift: E.lately(st, now) }) }); if (b.fair) assert.ok(l.length >= 4, 'grammar questions run out on ' + today); for (const q of l) if (q.sec === 'gramer') asked.push([today, q, E.fair(st, C.topics)(q)]); l.forEach(q => answer(q, 'drill')); } // judged when the set is put together: its own answers move the skill
      else if (b.go === 'cold') { cold.push([today, b.items, d]); b.items.forEach(([id, tw]) => { const q = C.byId[id]; if (q.sec === 'gramer') asked.push([today, q, E.fair(st, C.topics)(q)]); answer(q, 'cold', tw); }); }
      else if (b.go === 'metin') { const m = C.metin.find(m => m.id === b.metin); for (const id of b.part === 'a' ? m.coz : m.kul) if (!st.items[id]) answer(C.byId[id], 'cold'); if (b.part === 'a') rec('ders', { id: m.id, k: 'sok', right: 9, n: 11 }); }
      else if (b.go === 'errors') E.dueErrors(st, now).slice(0, 25).forEach(id => answer(C.byId[id], 'review'));
      else if (b.go === 'patterns') { const l = C.words.filter(w => w.g && !st.cards[w.w]).slice(0, b.fresh); assert.equal(l.length, b.fresh, 'as many patterns as promised'); l.forEach(w => rec('card', { w: w.w, g: 2 })); }
      else if (b.go === 'cards') { E.dueCards(st, now).forEach(w => rec('card', { w, g: E.rnd(n) < .85 ? 2 : 0 })); C.words.filter(w => !st.cards[w.w] && !w.g).slice(0, b.fresh || 0).forEach(w => rec('card', { w: w.w, g: 2 })); }
      else if (b.go === 'lesson') rec('lesson', { id: b.les }); else if (b.go === 'topic') { const t = C.every.find(t => t.id === b.topic); if (knows.includes(b.topic)) rec('topic', { id: b.topic, right: 6, n: 6, miss: [], skip: 1 }); else { for (const k of b.ks || (b.part === 'a' ? ['gor', ...t.st.map((_, i) => String(i + 1))] : ['oku', 'sinav', 'kur'])) if (k !== 'test') rec('ders', { id: t.id, k, right: 4, n: 5 }); if (b.part === 'b') { assert.ok(E.learned(st, t), 'the stations come before the test'); rec('topic', { id: b.topic, right: E.rnd(n) < .7 ? 11 : 7, n: 12, miss: [] }); } } } else if (b.go === 'topicReview') E.dueTopics(st, now).slice(0, 3).forEach(id => rec('topic', { id, right: 5, n: 6, miss: [] })); else if (b.go === 'mock' || b.go === 'prova') rec('mock', { mock: b.mock || b.set, right: 60 });
      if (b.go !== 'diag' && b.go !== 'vocab') rec('block', { day: today, id: b.id, done: true, min: spent });
    }
    days.push({ today, min, titles, did: Object.keys(st.days[today] || {}), plan: st.plans[today], test: C.diag.flat().some(q => st.items[q.id] && new Date(st.items[q.id].first).toISOString().slice(0, 10) === today) }); titles.forEach((x, i) => log?.(i ? '        +' : today, phaseOf(19 - d), min + ' dk', x));
  }
  return { st, days, C, asked, cold };
}
// a type is taught by its short voice lesson or by its own whole lesson
const met = (st, s) => st.lessons['tip-' + s] || C.tur.some(t => t.sec === s && st.topics[t.id]);
for (const o of [{}, { booklets: false }, { hours: 2 }, { hours: 6 }, { hours: 1 }, { skill: .95 }, { skill: .05 }]) test('twenty days run without a dead end ' + JSON.stringify(o), () => {
  const { st, days, cold } = simulate(o); const H = (o.hours || 4) * 60;
  for (const d of days.slice(0, -2)) if (!d.test) assert.ok(d.min <= H * 1.2, `${d.today} has ${d.min} min for ${H}`);
  if (H >= 240) { for (const l of C.lessons.filter(l => l.kind === 'tip')) assert.ok(l.sec ? met(st, l.sec) : st.lessons[l.id], l.id + ' was never taught'); for (const d of days.slice(1, -2)) assert.ok(/okuma|deneme|m-m\d/.test(d.titles[0]) || cold.some(([day, l]) => day === d.today && l.some(x => C.byId[x[0]].sec === 'okuma')), d.today + ' has no reading'); }
  if (H >= 240) assert.equal(st.mocks.length, o.booklets === false ? 2 : 5);
});
if (process.argv.includes('--show')) simulate({ log: console.log });
if (process.argv.includes('--zero')) simulate({ log: console.log, path: 'sifir', hours: +process.argv.at(-1) || 4, more: process.argv.includes('--more') ? 1 : 0 });

const ORDER = teachOrder(C).map(t => t.id), topicsOf = days => [...new Set(days.flatMap(d => d.did.filter(x => x.startsWith('k-')).map(x => x.slice(2).split('~')[0])).filter(x => !C.tur.some(t => t.id === x)))], LEAST = { 60: 4, 90: 6, 120: 7, 180: 10, 240: 14, 360: 24 }, turns = T => T.filter((x, i) => i && ORDER.indexOf(x) < ORDER.indexOf(T[i - 1])).length; // a lesson that did not seem to fit may still find a place at the end
for (const o of [{}, { booklets: false }, { hours: 3 }, { hours: 2 }, { hours: 1.5 }, { hours: 1 }, { hours: 6 }, { skill: .05 }, { skill: .95 }]) test('from scratch: topics, types and words in order ' + JSON.stringify(o), () => {
  const { st, days, cold } = simulate({ path: 'sifir', ...o }), H = (o.hours || 4) * 60, T = topicsOf(days), left = d => 19 - days.indexOf(d);
  assert.ok(days.every(d => !/Seviye testi/.test(d.titles[0])) && !Object.keys(st.items).some(id => C.byId[id].set === 'diag'), 'no level test');
  for (const d of days.slice(0, -2)) assert.ok(d.min <= H * 1.2, `${d.today} has ${d.min} min for ${H}`);
  assert.equal(T[0], 'z-harita'); assert.ok(turns(T) <= 3, 'teaching order');
  assert.ok(T.length >= LEAST[H], T.length + ' lessons'); for (const x of ['b-sistem', 'z-perfect', 'p-edilgen', ...(H >= 90 ? ['b-zitlik'] : [])]) assert.ok(T.includes(x), x); // when time is short, something from every family
  assert.ok(T.filter(x => st.topics[x]).length >= T.length - 1, 'a lesson that was begun is finished');
  for (const d of days) { const g = d.did.indexOf('g-konu'); if (g >= 0) assert.ok(d.did.slice(g).every(x => !x.startsWith('k-')), d.today + ' asks grammar before its topic'); }
  // the method of a type comes before its questions, and long texts wait
  for (const s of TYPES) { const at = k => days.findIndex(d => d.did.includes(k)); const own = C.tur.find(t => t.sec === s), by = at('t-' + s) >= 0 ? at('t-' + s) : own ? at('k-' + own.id) : -1; if (at('s-' + s) >= 0) assert.ok(by >= 0 && by <= at('s-' + s), s); }
  assert.ok(!days.slice(0, 4).some(d => d.did.includes('s-okuma')), 'reading waits'); if (H >= 120) { for (const s of TYPES) assert.ok(met(st, s), s); const R = days.slice(7, -2).filter(d => d.did.some(x => /s-okuma|deneme|^m-/.test(x)) || cold.some(([day, l]) => day === d.today && l.some(x => C.byId[x[0]].sec === 'okuma'))).length; assert.ok(R >= (H >= 240 ? 11 : 6), 'reading on ' + R + ' of 11 days'); /* short days: the cold set brings a text too */ }
  // the first full exam comes when the basic topics are behind
  const first = days.find(d => d.did.includes('deneme')); if (H >= 150) assert.equal(first.today, '2027-01-06'); else assert.equal(first?.today, H >= 90 ? '2027-01-09' : undefined, 'half an exam on the last weekend, none on the shortest days'); if (H < 150) assert.deepEqual(st.mocks.map(m => m.mock), H >= 90 ? ['yarim1'] : []);
  if (H >= 240) assert.equal(st.mocks.length, o.booklets === false ? 2 : 3);
});
for (const o of [{}, { hours: 2 }, { hours: 1 }, { skill: .05 }, { path: 'sifir' }, { path: 'sifir', hours: 2 }, { path: 'sifir', hours: 1 }]) test('methods, cold sets and twins ' + JSON.stringify(o), () => {
  const { st, days, cold, asked } = simulate(o), H = (o.hours || 4) * 60, at = k => days.findIndex(d => d.did.includes(k)), start = o.path ? 0 : days.findIndex(d => !/Seviye testi/.test(d.titles[0]));
  for (const t of C.tur.filter(t => !t.sec)) assert.ok(at('p-' + t.id) >= 0 && at('p-' + t.id) <= start + (H >= 120 ? 5 : 7), t.id + ' is learned in the first days'); // both methods come before most of the questions
  if (o.path) for (const [s, m] of Object.entries(METHOD)) if (at('s-' + s) >= 0) assert.ok(at('k-' + m) >= 0 && at('k-' + m) <= at('s-' + s), s + ' waits for its method');
  assert.ok(cold.length >= 10); const once = new Set();
  for (const [day, items] of cold) {
    assert.equal(new Set(items.map(x => x[0])).size, items.length, day + ': a question twice in one set'); const fresh = items.filter(x => !x[1]).map(x => C.byId[x[0]]), n = new Set(fresh.map(q => q.sec)).size; assert.ok(fresh.length <= n * 2, day + ': one of every type before a type repeats');
    for (const [id, missed] of items) { assert.ok(!once.has(id) || id === missed, 'a cold question was used before: ' + id); once.add(id); if (missed) assert.equal(C.byId[id].skill, C.byId[missed].skill, 'a twin asks the same skill'); }
  }
  assert.ok(asked.every(([, q, fair]) => fair), 'grammar only after its lesson: ' + asked.find(x => !x[2])?.[1].id);
  for (const [day, p] of Object.entries(st.plans)) if (p.v === 3 && p.cold) assert.ok(p.ids.includes('soguk') === !!p.cold.length, day + ': the set of the day is part of its plan');
});
test('a day that began under the older plan ends under it', () => {
  const st = E.newState(); let n = 0, now = +new Date('2027-01-02T09:00'); const rec = (kind, data) => E.applyEvent(st, { id: 'o' + ++n, ts: now += 1000, kind, data }), day = '2027-01-02';
  rec('profile', { examDate: '2027-01-16', hours: 4, booklets: true, path: 'sifir' }); const ask = (today = day) => dayPlan({ st, C, now, today, round: 0, diagLeft: C.diag.map((l, i) => ({ n: i + 1, left: l.length, all: l.length })), verifyLeft: 0, due: 0, errors: 0, topicsDue: 0 });
  const t = C.topics.find(t => t.id === 'z-harita'), old = { day, v: 2, at: now, path: 'sifir', main: 'kelime', tops: ['z-harita'], units: [['a', 'z-harita', t.a, ['gor', ...t.st.map((_, i) => String(i + 1))]]], types: ['kelime'], revs: [], fresh: 20, kal: 0, ids: ['k1', 'k-z-harita', 't-kelime', 's-kelime', 'k2'] };
  rec('plan', old); const p = ask(); assert.deepEqual(p.blocks.map(b => b.id), old.ids); assert.equal(p.freeze.v, 2); assert.equal(ask('2027-01-03').freeze.v, 3, 'the next day follows the new one');
});
test('from scratch: a known topic passes by the short test and the next one takes its place', () => {
  const known = ORDER.slice(0, 9), { days } = simulate({ path: 'sifir', knows: known }), T = topicsOf(days);
  assert.ok(known.every(x => days[0].did.includes('k-' + x)), 'all known ones on the first day'); assert.ok(days[0].min <= 240, 'freed time is used, not exceeded'); assert.ok(T.length >= 22, T.length + ' lessons'); assert.ok(turns(T) <= 2);
  for (const t of C.topics) { const q = E.pickQuick(t); assert.equal(q.length, 6, t.id); assert.equal(new Set(q.map(x => x[0])).size, 6); assert.ok(q.filter(([, x]) => x.t !== 'mc').length >= 3, t.id + ' can be passed by luck'); }
});
for (const o of [{ path: 'sifir', more: 1 }, { path: 'sifir', more: 1, hours: 2 }, { path: 'sifir', more: 3, hours: 1 }, { more: 1 }, { more: 2, hours: 1.5 }, { more: 1, booklets: false }]) test('going on to the next day after a finished one ' + JSON.stringify(o), () => {
  const { more, ...base } = o, a = simulate(base), b = simulate(o), mocks = r => r.days.filter(d => d.did.includes('deneme')).map(d => d.today);
  if (!o.booklets && base.path) assert.deepEqual(mocks(b), mocks(a), 'full exams keep their dates'); assert.ok(b.days.every(d => !d.did.some(x => /^(deneme|ais|basvuru|k2)~/.test(x))), 'exams, application and evening words are not brought forward');
  const day = r => r.days.findIndex(d => d.did.some(x => /~1/.test(x))); assert.equal(day(a), -1); assert.ok(day(b) >= 0 && day(b) <= 1, 'offered from the first finished day'); assert.ok(!b.days.at(-2).did.some(x => /~/.test(x)), 'the last day is for rest');
  if (base.path) { const T = topicsOf(b.days); assert.equal(T[0], 'z-harita'); assert.ok(T.length >= topicsOf(a.days).length + (o.hours ? 0 : 5), 'going on brings more lessons'); }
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
for (const o of [{}, { hours: 2 }, { hours: 1 }, { skill: .05 }, { path: 'sifir' }, { path: 'sifir', hours: 3 }, { path: 'sifir', hours: 2 }]) test('a question type with its own lesson ' + JSON.stringify(o), () => {
  const { st, days } = simulate(o), H = (o.hours || 4) * 60, whole = H >= (o.path ? 180 : 120), at = k => days.findIndex(d => d.did.includes(k)); assert.ok(C.tur.some(t => t.sec));
  for (const t of C.tur.filter(t => t.sec)) { const k = at('k-' + t.id), s = at('s-' + t.sec), v = at('t-' + t.sec), m = at('k-' + METHOD[t.sec]);
    if (!whole) { assert.ok(k < 0 && (v >= 0 || H < 90), t.id + ': short days keep the short voice lesson'); continue; }
    if (k < 0) { assert.ok(v >= 0, t.id + ' is taught one way or the other'); continue; }
    assert.ok(v < 0, t.id + ': never both'); assert.ok(m >= 0 && m <= k, t.id + ' comes after its method'); assert.ok(at('p-' + t.id) >= k && st.topics[t.id], t.id + ' is finished');
    if (t.sec === 'okuma' && !o.path) assert.ok(s >= 0 && k <= m + 4, 'reading comes every day, so its lesson follows the method within a few days: ' + k); // a mock day and an analysis day may lie between
    else assert.ok(s >= k && s <= k + 6, t.id + ': its questions follow its lesson'); }
  const n = C.tur.filter(t => t.sec && at('k-' + t.id) >= 0).length; assert.ok(n <= (H >= 300 ? 9 : H >= 240 ? 4 : H >= 180 && !o.path ? 3 : 2), n + ' whole type lessons leave no room for grammar');
});
test('a day that began with the short voice lesson keeps it', () => {
  const { st } = simulate(), now = +new Date('2026-12-29T10:00'), today = '2026-12-29', s = structuredClone(st); s.topics = {}; s.ders = {}; s.lessons = {}; s.items = Object.fromEntries(C.diag.flat().map(q => [q.id, { first: +new Date('2026-12-28T10:00'), ok: false, conf: 1, n: 1 }])); s.days = {}; s.mocks = [];
  s.plans = { [today]: { day: today, v: 3, at: now, main: 'okuma', second: 'yakin', units: [], fresh: 10, kal: 0, cold: [], ids: ['k1', 't-yakin', 's-yakin', 'k2'] } };
  const p = dayPlan({ st: s, C, now, today, diagLeft: C.diag.map((l, i) => ({ n: i + 1, left: 0, all: l.length })), verifyLeft: 0, due: 0, errors: 0, topicsDue: 0 }); assert.ok(p.blocks.some(b => b.id === 't-yakin'), p.blocks.map(b => b.id).join());
});
