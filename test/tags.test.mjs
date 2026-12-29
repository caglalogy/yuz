import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../js/tags.js';
const load = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const items = load('items.json'), types = load('topics.json').types, byId = Object.fromEntries(items.map(i => [i.id, i]));
// a word question changes no sentence, and in a NOT question the wrong options are the true ones
const tagged = items.filter(q => T.groupOf(q) && q.skill !== 'r-vocab' && !(q.sec === 'okuma' && /\bNOT\b|have objected/.test(q.stem)));

test('every wrong option of the six types names its fault, and the right one has none', () => {
  assert.ok(tagged.length > 500);
  for (const q of tagged) { assert.equal(q.chg?.length, 5, q.id); q.chg.forEach((c, k) => { if (k === q.ans) return assert.equal(c, '', q.id); assert.ok(c.length === 1 || c.length === 2 && c[0] !== c[1], q.id + k); for (const x of c) assert.ok(T.groupOf(q).by[x], q.id + ' ' + x); assert.ok(q.trap[k], q.id + ' has no note at ' + k); }); }
  for (const q of items) if (!tagged.includes(q)) assert.equal(q.chg, undefined, q.id);
});
test('whole-text, translation and reading labels stay in their own kind of question', () => {
  for (const q of tagged) { const all = q.chg.join(''); if (!(q.sec === 'okuma' && /main|purpose/.test(q.skill))) if (T.groupOf(q).id === 'dort') assert.ok(!all.includes('d'), q.id); if (q.sec !== 'okuma' && T.groupOf(q).id === 'dort') assert.ok(!all.includes('s'), q.id); if (q.sec !== 'ceviri') assert.ok(!all.includes('a'), q.id); }
});
test('every label leads to a stop of a lesson that exists', () => {
  for (const g of T.GROUPS) for (const c in g.by) { const [id, k] = g.by[c][1].split('-'); assert.ok(types.find(t => t.id === id)?.st[k - 1], g.id + c); }
});
test('the names offered always hold the true ones', () => {
  for (const q of tagged) q.chg.forEach((c, k) => { if (!c) return; const l = T.offer(q, k).map(x => x[0]); for (const x of c) assert.ok(l.includes(x), q.id); assert.equal(new Set(l).size, l.length); assert.ok(l.length >= 3 && l.length <= 7, q.id); });
});
test('the tally counts only wrong answers with a label, the last twenty of each group', () => {
  const q = tagged.find(x => x.sec === 'yakin'), w = [0, 1, 2, 3, 4].filter(k => k !== q.ans), ev = (ts, d) => ({ kind: 'ans', ts, data: { item: q.id, ...d } });
  const E = [...Array(25).keys()].map(i => ev(i, { ok: false, choice: w[i < 5 ? 0 : 1] })), g = T.tally([...E].reverse().concat(ev(99, { ok: true, choice: q.ans }), ev(100, { ok: false, choice: -1 }), { kind: 'card', ts: 1, data: {} }), byId).find(g => g.id === 'dort');
  assert.equal(g.n, T.LAST); assert.deepEqual(g.top, [[q.chg[w[1]][0], 20]]); // the five oldest are forgotten
  assert.ok(T.tally([], byId).every(g => g.n === 0 && !g.top.length));
});
