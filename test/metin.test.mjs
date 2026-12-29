import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { textStep, textDone } from '../js/plan.js'; import { around } from '../js/ui.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url))), M = load('metin'), I = load('items'), P = load('passages'), W = load('words'), S = load('skills'), byId = Object.fromEntries(I.map(i => [i.id, i])), KINDS = ['p', 'mc', 'find', 'order', 'match', 'sort'];
test('every text of the day has its three steps', () => {
  assert.equal(M.length, 8); const own = I.filter(i => i.set === 'metin'), used = new Set(), deck = new Set(W.map(w => w.w));
  for (const m of M) {
    const t = P[m.id + '-P'].text, n = t.split(/\s+/).length; assert.ok(n > 270 && n < 330, m.id + ' has ' + n + ' words'); assert.equal((t.match(/\[\[/g) || []).length, 1, m.id);
    assert.equal(m.coz.length, 4); assert.equal(m.kul.length, 8); assert.ok(m.words.length >= 6 && m.words.every(w => deck.has(w)), m.id + ': words of the deck');
    for (const id of [...m.coz, ...m.kul]) { const q = byId[id]; assert.ok(q && !used.has(id), id); used.add(id); assert.ok(S[q.skill], id); assert.equal(new Set(q.opts).size, 5, id); assert.equal(q.trap[q.ans], '', id); assert.ok(q.why && q.clue.length, id); assert.equal(q.pass, m.coz.includes(id) ? m.id + '-P' : undefined, id); const src = (q.pass ? t.replace(/\[\[|\]\]/g, '') : '') + ' ' + q.stem; for (const c of q.clue) assert.ok(src.includes(c), id + ': ' + c); }
    assert.ok(m.coz.every(id => byId[id].sec === 'okuma')); assert.deepEqual([...new Set(m.kul.map(id => byId[id].sec))].sort(), ['bozan', 'ceviri', 'cumle', 'diyalog', 'paragraf', 'yakin']);
    for (const b of m.flow) { assert.ok(KINDS.includes(b.t), b.t); assert.ok(!/[—!]/.test(b.why || ''), m.id + ': ' + b.why); if (b.t === 'mc') assert.ok(b.ans < b.opts.length && b.why); if (b.t === 'find') assert.ok(b.ok.every(k => k < (b.text.match(/\[\[/g) || []).length)); }
  }
  assert.equal(used.size, own.length, 'no question without a text');
  const all = own.filter(q => q.sec !== 'bozan'), long = all.filter(q => q.opts.every((o, i) => i === q.ans || o.length < q.opts[q.ans].length)).length; assert.ok(long < all.length * .3, long + ' right options are the longest');
  const at = [0, 0, 0, 0, 0]; own.forEach(q => at[q.ans]++); assert.ok(at.every(n => n > own.length * .1), at.join());
});
test('the steps of a text follow each other', () => {
  const st = E.newState(), m = M[0]; let n = 0; const rec = (kind, data) => E.applyEvent(st, { id: 't' + ++n, ts: n * 1000, kind, data }), ans = id => rec('ans', { item: id, sec: byId[id].sec, skill: byId[id].skill, ok: true, conf: 2, ms: 4e4, ctx: 'cold', words: 30, choice: byId[id].ans });
  assert.equal(textStep(st, m), 'coz'); m.coz.slice(0, 3).forEach(ans); assert.equal(textStep(st, m), 'coz'); ans(m.coz[3]); assert.equal(textStep(st, m), 'sok'); assert.ok(!textDone(st, m, 'a'));
  rec('ders', { id: m.id, k: 'sok', right: 8, n: 11 }); assert.equal(textStep(st, m), 'kul'); assert.ok(textDone(st, m, 'a')); m.kul.forEach(ans); assert.equal(textStep(st, m), null); assert.ok(textDone(st, m, 'b'));
});
test('every word has a second sentence, and only that one leads to "öğrendin"', () => {
  const seen = new Set(); for (const w of W) { assert.ok(w.ex2 && w.ex2 !== w.ex, w.w); assert.ok(!seen.has(w.ex2), w.w); seen.add(w.ex2); const [a, f, z] = around(w, true); assert.equal(f.replace(/&#39;/g, "'"), w.form); assert.ok((a + z).length > 25, w.w + ': too short'); assert.notDeepEqual(around(w), [a, f, z]); assert.equal(new Set([w.form, ...w.d]).size, 5, w.w); }
  let c = E.gradeCard(undefined, 3, 1e12); assert.ok(c.box === 2 && E.wordState(c) === 'ogreniyor', 'a slow first right answer is not enough'); c = E.gradeCard(c, 2, 2e12); assert.equal(E.wordState(c), 'ogrendin'); // cards at box 2 are asked with the second sentence
});
