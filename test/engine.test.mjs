import fs from 'node:fs';
import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
let n = 0; const T0 = +new Date('2026-12-28T10:00');
const ans = (item, ok, conf, o = {}) => ({ id: 'e' + String(++n).padStart(5, '0'), ts: T0 + n * 6e4, kind: 'ans', data: { item, ok, conf, skill: 's', sec: 'gramer', ms: 40000, ctx: 'diag', ...o } });
const S = ev => E.reduce(ev);
test('lucky guesses never become knowledge', () => {
  const s = S(Array.from({ length: 10 }, (_, i) => ans('g' + i, true, E.GUESS))).skills.s;
  assert.notEqual(E.skillStatus(s), 'biliyor'); assert.ok(s.p < .1);
});
test('right but unsure is not enough either', () => assert.notEqual(E.skillStatus(S([1, 2, 3, 4, 5].map(i => ans('u' + i, true, E.UNSURE))).skills.s), 'biliyor'));
const later = (d, item, ok, conf) => { const e = ans(item, ok, conf); e.ts += d * E.DAY; return e; };
test('three different sure answers on two days are needed for "biliyor"', () => {
  assert.equal(E.skillStatus(S([ans('a', true, 2)]).skills.s), 'belirsiz');
  assert.equal(E.skillStatus(S([ans('a', true, 2), ans('b', true, 2)]).skills.s), 'muhtemel');
  assert.equal(E.skillStatus(S([ans('a', true, 2), ans('b', true, 2), ans('c', true, 2), ans('d', true, 2)]).skills.s), 'muhtemel', 'one day can never prove it');
  assert.equal(E.skillStatus(S([ans('a', true, 2), ans('b', true, 2), later(1, 'c', true, 2)]).skills.s), 'biliyor');
});
test('the same question twice counts once', () => assert.equal(S([ans('a', true, 2), ans('a', true, 2)]).skills.s.seen, 1));
test('a sure mistake reopens a known skill', () => assert.equal(E.skillStatus(S([ans('a', true, 2), ans('b', true, 2), later(1, 'c', true, 2), later(2, 'd', false, 2)]).skills.s), 'belirsiz'));
test('impossibly fast "sure" is downgraded', () => assert.equal(E.skillStatus(S([ans('a', true, 2, { ms: 900 }), ans('b', true, 2, { ms: 900 })]).skills.s), 'belirsiz'));
test('pure guesser is predicted near chance, strong learner near the top', () => {
  const g = [], k = [];
  for (const s of E.SECTIONS) for (let i = 0; i < 16; i++) { const lucky = i % 5 === 0; g.push(ans(s.id + 'g' + i, lucky, 0, { sec: s.id })); k.push(ans(s.id + 'k' + i, true, 2, { sec: s.id })); }
  const a = E.scoreEstimate(S(g), T0 + DAYS(1)), b = E.scoreEstimate(S(k), T0 + DAYS(1));
  assert.ok(a.mid <= 30, 'guesser ' + a.mid); assert.ok(b.mid >= 85, 'strong ' + b.mid); assert.ok(a.low < a.mid && a.mid < a.high);
});
const DAYS = d => d * E.DAY;
test('order of arrival does not change the result', () => { const ev = [ans('a', true, 2), ans('b', false, 1), ans('c', true, 2)]; assert.deepEqual(S(ev), S([...ev].reverse())); });
test('fake words lower the vocabulary score', () => { assert.equal(E.vocabScore(100, 80, 40, 0).known, .8); assert.ok(E.vocabScore(100, 80, 40, 20).known < .65); assert.equal(E.vocabScore(100, 80, 40, 20).reliable, false); });
test('cards grow, lapse and always return before the exam', () => {
  let c; c = E.gradeCard(c, 2, T0, '2027-01-16'); assert.equal(c.box, 1);
  for (let i = 1; i < 6; i++) c = E.gradeCard(c, 2, T0 + DAYS(i * 3), '2027-01-16');
  assert.ok(c.due <= +new Date('2027-01-15T12:00')); assert.equal(E.gradeCard(c, 0, T0 + DAYS(16), '2027-01-16').box, 0);
});
test('error box needs two sure rights on later attempts', () => {
  const w = ans('x', false, 1), r1 = ans('x', true, 2), r2 = ans('x', true, 2);
  assert.equal(S([w]).items.x.box, 0); assert.equal(S([w, r1]).items.x.box, 1); assert.equal(S([w, r1, r2]).items.x.box, undefined);
});
test('mock scoring by section', () => {
  const key = 'A'.repeat(80), r = E.mockResult({ answers: 'A'.repeat(70) + 'B'.repeat(10), marks: [1, 2] }, key);
  assert.equal(r.right, 70); assert.equal(r.score, 87.5); assert.equal(r.solid, 68); assert.equal(E.SECTIONS.reduce((a, s) => a + s.n, 0), 80);
  assert.equal(E.sectionOfQuestion(1), 'kelime'); assert.equal(E.sectionOfQuestion(62), 'okuma'); assert.equal(E.sectionOfQuestion(80), 'bozan');
});
test('guesses are never drawn as solid', () => { const e = E.sectionEstimate(S([1, 2, 3, 4].map(i => ans('q' + i, true, 0))), 'gramer', T0); assert.equal(e.solid, 0); assert.ok(E.sectionEstimate(S([1, 2, 3, 4].map(i => ans('q' + i, true, 2))), 'gramer', T0).solid > .6); });
test('passage sections are picked passage by passage', () => {
  const bank = Array.from({ length: 24 }, (_, i) => ({ id: 'r' + i, sec: 'okuma', skill: 'r-detail', pass: 'P' + (i >> 2) })), got = E.pickItems(bank, E.newState(), { sec: 'okuma', n: 12 });
  assert.equal(got.length, 12); assert.equal(new Set(got.map(i => i.pass)).size, 3);
});
test('skills the exam rarely asks weigh less in the score', () => {
  const mk = (p, ok, f) => [1, 2, 3, 4].map(i => { const e = ans(p + i, ok, 2, { f }); e.data.skill = p; return e; });
  assert.ok(E.sectionEstimate(S([...mk('z', true, 1), ...mk('q', false, .15)]), 'gramer', T0).t > E.sectionEstimate(S([...mk('z', true, 1), ...mk('q', false, 1)]), 'gramer', T0).t + .15);
});
test('a lucky guess does not move the expected score', () => {
  const base = [1, 2, 3, 4, 5, 6].map(i => ans('b' + i, i % 2 === 0, 2)), hit = E.sectionEstimate(S([...base, ans('g', true, 0)]), 'gramer', T0).t, miss = E.sectionEstimate(S([...base, ans('g', false, 0)]), 'gramer', T0).t;
  assert.ok(Math.abs(hit - miss) < .015, hit + ' ' + miss);
});
test('the expected score is unbiased for weak and strong candidates', () => {
  const items = JSON.parse(fs.readFileSync(new URL('../data/items.json', import.meta.url))).filter(i => i.set === 'diag'), skills = JSON.parse(fs.readFileSync(new URL('../data/skills.json', import.meta.url))); let seed = 1; const R = () => E.rnd(seed++);
  for (const base of [.1, .5, .9]) { let diff = 0; const N = 40;
    for (let t = 0; t < N; t++) { const know = Object.fromEntries(Object.keys(skills).map(k => [k, R() < base])), p = k => know[k] ? .93 : .3;
      const st = S(items.map((q, i) => ({ id: 'x' + i, ts: T0 + i * 5e4, kind: 'ans', data: { item: q.id, skill: q.skill, sec: q.sec, ok: R() < p(q.skill), conf: know[q.skill] ? (R() < .85 ? 2 : 1) : R() < .15 ? 2 : R() < .5 ? 1 : 0, ms: 5e4, ctx: 'diag', words: 30, ...(q.f ? { f: q.f } : {}) } })));
      let T = 0; for (const s of E.SECTIONS) { const ks = Object.entries(skills).filter(([, v]) => v.sec === s.id); T += s.n * ks.reduce((a, [k, v]) => a + (v.f ?? 1) * p(k), 0) / ks.reduce((a, [, v]) => a + (v.f ?? 1), 0); }
      diff += E.scoreEstimate(st, T0 + 9e6).mid - T * 1.25; }
    assert.ok(Math.abs(diff / N) < 2.5, base + ' is off by ' + diff / N); }
});
