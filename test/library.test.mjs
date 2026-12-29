import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { METHOD, needQueue, parts } from '../js/plan.js'; import { check, index } from '../tools/ders.mjs';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const T = load('topics'), ALL = [...T.types, ...T.list], F = load('feed'), W = load('words'), SK = load('skills'), LES = load('lessons'), day = (d, h = 10) => +new Date('2026-12-28T00:00') + d * E.DAY + h * 36e5;
const ev = (kind, data, ts) => ({ id: Math.random().toString(36), ts, kind, data }), S = l => E.reduce([ev('profile', { examDate: '2027-01-16', hours: 4 }, day(0, 0)), ...l]);
const tst = (right, d, h) => ev('topic', { id: 'x', right, n: 12, miss: ['t1'] }, day(d, h));

test('a topic settles only after passing on two different days', () => {
  assert.equal(E.topicState(undefined), 'yeni'); assert.equal(E.topicState(undefined, 1), 'okundu');
  assert.equal(E.topicState(S([tst(7, 0)]).topics.x), 'calisiliyor');
  assert.equal(E.topicState(S([tst(10, 0), tst(12, 0, 11)]).topics.x), 'iyi', 'the same day twice is not enough');
  assert.equal(E.topicState(S([tst(10, 0), tst(11, 2)]).topics.x), 'oturdu');
  assert.equal(E.topicState(S([tst(10, 0), tst(11, 2), tst(3, 5)]).topics.x), 'calisiliyor', 'a failed return reopens it');
});
test('topics come back: next day after a miss, later and later after a pass, never on the last day', () => {
  const due = (l, d) => E.dueTopics(S(l), day(d, 0) + 1).length;
  assert.equal(due([tst(5, 0)], 0), 0); assert.equal(due([tst(5, 0)], 1), 1);
  assert.equal(due([tst(12, 0)], 1), 0); assert.equal(due([tst(12, 0)], 2), 1);
  assert.equal(due([tst(12, 0), tst(12, 2)], 4), 0); assert.equal(due([tst(12, 0), tst(12, 2)], 5), 1);
  assert.equal(due([tst(12, 18)], 18.9), 0);
});
test('the game never proves knowledge, it only brings shaky words forward', () => {
  const st = S([ev('feed', { k: 'soz', w: 'emerge', ok: false, id: 'w:emerge' }, day(0)), ev('feed', { k: 'kural', id: 'kural-001', ok: true }, day(0) + 1e3), ev('feed', { k: 'kural', id: 'kural-002', ok: true }, day(0) + 2e3), ev('match', { m: 'es', ms: 60000, n: 30, miss: ['decline'] }, day(0) + 3e3)]);
  assert.deepEqual(Object.keys(st.skills), []); assert.deepEqual(Object.keys(st.cards), []); assert.deepEqual(Object.keys(st.feed.words).sort(), ['decline', 'emerge']);
  assert.equal(st.feed.best, 2); assert.equal(st.feed.days[E.startOfDay(day(0))].n, 3); assert.equal(st.match.es.best, undefined, 'a round with mistakes is no record');
  assert.equal(S([ev('match', { m: 'es', ms: 50000, n: 30, miss: [] }, day(0)), ev('match', { m: 'es', ms: 70000, n: 30, miss: [] }, day(1))]).match.es.best, 50000);
});
test('a word counts as learned only after answers on different days', () => {
  const c = (g, d) => ev('card', { w: 'emerge', g }, day(d)); assert.equal(E.wordState(undefined), 'yeni');
  assert.equal(E.wordState(S([c(3, 0)]).cards.emerge), 'ogreniyor'); assert.equal(E.wordState(S([c(3, 0), c(2, 2)]).cards.emerge), 'ogrendin'); assert.equal(E.wordState(S([c(3, 0), c(2, 2), c(0, 6)]).cards.emerge), 'ogreniyor');
});
test('a word known at first sight is asked once more and then left alone', () => {
  const c = (g, d) => ev('card', { w: 'emerge', g }, day(d)), w = l => S(l).cards.emerge; let x = w([c(E.KNEW, 0)]);
  assert.equal(E.wordState(x), 'biliyordun'); assert.equal(x.due, day(7, 0)); assert.equal(w([c(E.KNEW, 0), c(2, 7)]).due, Infinity); assert.equal(E.wordState(w([c(E.KNEW, 0), c(2, 7)])), 'biliyordun');
  x = w([c(E.KNEW, 0), c(0, 7)]); assert.equal(E.wordState(x), 'ogreniyor'); assert.ok(x.due < day(8), 'forgotten: back to learning');
  assert.equal(w([c(E.KNEW, 15)]).due, Infinity, 'too late for another check');
});
test('a twin settles the mistake it stands for and never adds a second one', () => {
  const I = load('items').filter(i => i.set === 'bank' && i.skill === 'r-detail'), [a, b, c] = I, ans = (q, ok, d, more) => ev('ans', { item: q.id, skill: q.skill, sec: q.sec, ok, conf: 2, ms: 9000, ctx: 'cold', ...more }, day(d));
  const st = S([ans(a, false, 0)]); assert.deepEqual(E.dueErrors(st, day(1)), [a.id]);
  const [[t, m]] = E.twins(load('items'), st, day(1), { max: 4 }); assert.equal(m, a.id); assert.notEqual(t, a.id); assert.equal(I.find(i => i.id === t).skill, a.skill);
  E.applyEvent(st, ans(b, false, 1, { twin: a.id })); assert.equal(st.items[b.id].box, undefined, 'the twin itself is no second mistake'); assert.deepEqual(E.dueErrors(st, day(2)), [a.id]);
  E.applyEvent(st, ans(c, true, 2, { twin: a.id })); assert.equal(E.dueErrors(st, day(3)).length, 0); assert.deepEqual(E.dueErrors(st, day(5)), [a.id], 'asked once more after a few days');
  E.applyEvent(st, ans(I[3], true, 5, { twin: a.id })); assert.equal(st.items[a.id].box, undefined); assert.equal(E.dueErrors(st, day(16)).length, 0, 'two right twins settle it');
});
test('the plan offers the needed lesson first and moves on when it is done', () => {
  const C = { topics: T.list, skills: SK, items: load('items') }, st = S([]), miss = (id, n) => { for (const i of C.items.filter(i => i.top?.[0] === id && i.set === 'diag').slice(0, n)) E.applyEvent(st, ev('ans', { item: i.id, skill: i.skill, sec: i.sec, ok: false, conf: 0, ms: 9000, ctx: 'diag' }, day(0))); };
  for (const s of Object.keys(SK)) if (s.startsWith('g-')) st.skills[s] = { p: .9, seen: 5, sureRight: 4, wrong: 0, days: [1, 2] }; st.skills['g-passive'].p = .2; miss('p-edilgen', 3);
  assert.equal(needQueue(st, C)[0].id, 'p-edilgen'); const t = needQueue(st, C)[0];
  const [p] = parts(st, [t], t.a); assert.equal(p[0], 'a'); assert.deepEqual(p[3], ['gor', ...t.st.map((_, i) => String(i + 1))]);
  const short = parts(st, [t], 20)[0]; assert.ok(short[2] <= 23 && short[3].length < p[3].length, 'a long lesson can be spread'); for (const k of short[3]) E.applyEvent(st, ev('ders', { id: t.id, k, right: 3, n: 4 }, day(0))); assert.equal(needQueue(st, C)[0].id, t.id, 'a lesson that was begun goes on'); assert.equal(parts(st, [t], 99)[0][3][0], String(+short[3].at(-1) + 1));
  E.applyEvent(st, ev('topic', { id: t.id, right: 12, n: 12 }, day(0))); assert.notEqual(needQueue(st, C)[0].id, t.id);
});
test('grammar questions wait for their lesson', () => {
  const items = load('items').filter(i => i.sec === 'gramer'), st = S([ev('profile', { examDate: '2027-01-16', hours: 4, path: 'sifir' }, day(0, 0))]); for (const i of items) assert.ok(i.top?.length && i.top.every(id => T.list.some(t => t.id === id)), i.id + ' belongs to no lesson');
  assert.equal(items.filter(E.fair(st, T.list)).length, 0); E.applyEvent(st, ev('topic', { id: 'p-edilgen', right: 11, n: 12 }, day(0))); const l = items.filter(E.fair(st, T.list)); assert.ok(l.length >= 4 && l.every(i => i.top.every(x => x === 'p-edilgen')));
});

test('options keep their places when the explanation counts them', async () => {
  globalThis.document = { querySelector: () => null, addEventListener() {} }; globalThis.addEventListener = () => {}; globalThis.localStorage = { getItem: () => null, setItem() {} }; const { PLACED } = await import('../js/tasks.js');
  for (const x of ['İlk şık gücü artırıyor.', 'Üçüncüsü ters.', 'yalnız ikinci şık ikisini de söylüyor', 'Metin belli; sonuncusu olmuş sayıyor.']) assert.ok(PLACED.test(x), x); for (const x of ['Diğerleri konu dışı.', 'Bu bir ilke.', 'Son yıllarda arttı.']) assert.ok(!PLACED.test(x), x);
});
test('every matching round has exactly one solution', async () => {
  globalThis.document = { querySelector: () => null, addEventListener() {} }; globalThis.addEventListener = () => {}; globalThis.localStorage = { getItem: () => null, setItem() {} };
  const { pairs } = await import('../js/play.js'), C = { words: W, deck: W }, st = E.newState(), H = new Map(W.map(w => [w.w, w]));
  for (const m of ['es', 'zit', 'tr', 'edat', 'kes']) { const skip = new Set(); for (let s = 0; s < 60; s++) {
    if (s % 6 === 0) skip.clear(); const P = pairs(C, st, m, 5, s * 131 + 7, skip); P.forEach(p => skip.add(p.w.w)); assert.equal(P.length, 5, m); assert.equal(new Set(P.flatMap(p => [p.a, p.b])).size, 10, m);
    for (const x of P) for (const y of P) if (x !== y) assert.ok(m === 'edat' || m === 'kes' ? !H.has(x.a + ' ' + y.b) && !y.w.alt?.includes(x.a) : m === 'zit' ? !x.w.ant.includes(y.b) : ![x.w.s, ...x.w.syn].includes(y.b), `${m}: ${y.b} fits exactly one word, not ${x.a} and ${y.a}`);
  } }
});

// ---------- content ----------
const Q = q => { if (q.t === 'mc') { assert.ok(q.ans >= 0 && q.ans < q.opts.length, q.q); assert.equal(new Set(q.opts).size, q.opts.length, q.q); } else if (q.t === 'write') { assert.equal(q.q.split('----').length, 2, q.q); assert.ok(q.ans.length); } else { const n = q.q.match(/\[\[.+?\]\]/g).length; assert.ok(q.t === 'err' && n >= 3 && q.ans < n && q.fix, q.q); } assert.ok(q.why, q.q); };
test('the library is complete', () => {
  assert.equal(T.list.length, 36); assert.equal(ALL.length, 45); assert.equal(new Set(ALL.map(t => t.id)).size, ALL.length); const all = []; assert.ok(T.types.every(t => t.how) && Object.values(METHOD).every(m => T.types.some(t => t.id === m)));
  for (const t of ALL) { assert.ok(T.groups[t.group], t.id); assert.ok(!t.les || LES.some(l => l.id === t.les), t.id); for (const s of t.skills) assert.ok(SK[s], t.id + ' ' + s); assert.equal(t.test.length, 12, t.id); assert.ok(t.parts.length >= 4 && t.parts.every(p => p.check && !p.blocks)); const q = [...t.warm, ...t.parts.map(p => p.check), ...t.test]; q.forEach(Q); all.push(...q.map(x => x.q)); }
  assert.equal(new Set(all).size, all.length, 'no question twice');
  for (const s of Object.keys(SK).filter(s => s.startsWith('g-'))) assert.ok(T.list.some(t => t.skills.includes(s)), s + ' has no topic');
});
const lesson = id => JSON.parse(fs.readFileSync(new URL(`../data/ders/${id}.json`, import.meta.url))), english = L => { // every English sentence a lesson asks or shows
  const out = [], add = s => { const x = s.replace(/\[\[|\]\]|\*\*/g, '').trim(); if (x.split(' ').length > 5) out.push(x); }; const go = b => { if (b.t === 'ex') add(b.en); if (b.t === 'ladder') b.list.forEach(x => add(x[0])); if (b.t === 'vs') { add(b.a.en); add(b.b.en); } if (b.t === 'trap') add(b.right); if (['mc', 'write', 'err', 'walk'].includes(b.t) && !/[çğıöşüİ]/i.test(b.q)) add(b.q); if (b.t === 'sort') b.items.forEach(x => add(x[0])); if (b.t === 'more') b.flow.forEach(go); };
  [...L.scene.flow, ...L.st.flatMap(z => z.flow), ...L.read.flow, ...L.make].forEach(go); L.exam.forEach(q => add(q.q)); return out;
};
test('every lesson is complete, and what the app loads at start agrees with it', () => {
  const files = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), seen = new Map(), tests = new Set(ALL.flatMap(t => [...t.warm, ...t.parts.map(p => p.check), ...t.test].map(q => q.q.replace(/\[\[|\]\]/g, ''))));
  for (const t of ALL) {
    const L = lesson(t.id); assert.deepEqual(check(L, t), [], t.id); assert.deepEqual(index(L, t), { st: t.st, oku: t.oku, map: t.map, mins: t.mins }, t.id + ': run tools/ders.mjs build'); assert.equal(t.min, t.a + t.b); assert.ok(t.min >= 25 && t.min <= 90, t.id + ' takes ' + t.min); assert.ok(files.includes(t.id), t.id + ' is not stored for offline use');
    assert.ok(new Set(t.map).size >= t.st.length - 2, t.id + ': most stations are tested'); for (const s of new Set(english(L))) { assert.ok(!seen.has(s), `${t.id} and ${seen.get(s)}: ${s}`); seen.set(s, t.id); assert.ok(!tests.has(s), t.id + ' gives away a test question: ' + s); }
  }
});
const NEW = { fiil: 15, neden: 15, anlam: 35, iliski: 15, isaret: 15, once: 10, ayri: 10, konus: 10 };
test('the eight newer kinds of cards ask what they promise', () => {
  const texts = new Set(load('metin').map(m => m.id)); for (const k in NEW) assert.ok(F.filter(c => c.k === k).length >= NEW[k], k);
  for (const c of F.filter(c => NEW[c.k])) {
    assert.equal(c.opts?.length ?? 4, { neden: 4, fiil: 2 }[c.k] || 3, c.id); if (c.opts) assert.equal(new Set(c.opts).size, c.opts.length, c.id); assert.ok(!c.m || texts.has(c.m), c.id); assert.ok(!/[—!]/.test(c.why), c.id);
    if (c.k === 'fiil') assert.ok(c.en.indexOf(c.opts[0]) >= 0 && c.en.lastIndexOf(c.opts[1]) > c.en.indexOf(c.opts[0]), c.id); if (/anlam|isaret|iliski/.test(c.k)) assert.equal(c.en.split('**').length, 3, c.id); if (c.k === 'iliski') assert.ok(c.en.includes('**...**'), c.id);
    if (c.k === 'konus') assert.equal(c.dia.filter(x => x[1] === '----').length, 1, c.id); if (c.k === 'neden') assert.ok(c.a && c.b && c.a !== c.b && c.ans < 4, c.id);
  }
});
test('cards on a text wait until the text has been opened', async () => {
  const { deck } = await import('../js/play.js'), C = { feed: F, words: W, W: Object.fromEntries(W.map(w => [w.w, w])), topics: T.list }, run = st => { const next = deck(C, st, 7), l = []; for (let i = 0; i < 160; i++) l.push(next()); return l; }, texts = c => c.k !== 'esle' && c.m;
  assert.ok(run(S([])).every(c => !texts(c))); const open = run(S([ev('ders', { id: 'm1', k: 'sok', right: 9, n: 11 }, day(0))])), own = open.filter(texts); assert.ok(own.length === F.filter(c => c.m === 'm1').length && own.every(c => c.m === 'm1')); assert.ok(open.findIndex(texts) < 14, 'soon after'); assert.equal(new Set(open.map(c => c.k)).size, 19);
});
test('game cards are sound', () => {
  assert.ok(F.length > 600); assert.equal(new Set(F.map(c => c.id)).size, F.length); const ids = new Set(T.list.map(t => t.id));
  for (const c of F) { assert.ok(['hata', 'bag', 'kural', 'ikiz', 'ayni', 'ceviri', 'merak', ...Object.keys(NEW)].includes(c.k)); if (c.topic) assert.ok(ids.has(c.topic), c.id); if (c.opts) assert.ok(c.ans < c.opts.length, c.id); if (c.k === 'merak') assert.ok(c.en.includes(c.w) && /^https:/.test(c.src), c.id); assert.ok(c.why, c.id); }
});
test('synonyms and antonyms never contradict each other', () => {
  assert.ok(W.filter(w => w.s).length > 900); assert.ok(W.filter(w => w.ant).length > 350);
  for (const w of W) { assert.notEqual(w.s, w.w); for (const a of w.ant || []) assert.ok(a !== w.s && a !== w.w && !w.syn.includes(a), w.w + ' / ' + a); }
});
test('phrasal verbs and word partners: every group is taught, every round mixes several', async () => {
  const { order } = await import('../js/kalip.js'), K = load('kalip'), C = { kalip: K, deck: W, base: Object.fromEntries(W.map(w => [w.w, w])) }, l = order(C);
  assert.equal(l.length, W.filter(w => w.g).length); assert.equal(new Set(l).size, l.length); assert.ok(l.length > 230);
  for (const g of K) { assert.ok(g.name && g.idea && g.w.length >= 6, g.id); for (const w of g.w) assert.equal(C.base[w].g, g.id); }
  for (let i = 0; i + 12 <= l.length * .7; i += 12) assert.ok(new Set(l.slice(i, i + 12).map(w => w.g)).size >= 4, 'round ' + i / 12);
  for (const w of l.filter(w => w.pos === 'kelime eşi')) { assert.equal(w.ex.split(/[^\p{L}-]+/u).filter(x => x === w.form).length, 1, w.w); assert.equal(new Set([w.form, ...w.d]).size, 5, w.w); assert.ok(!w.alt?.some(a => w.d.some(d => d === a)), w.w + ': a wrong option that is also right'); }
});
test('every word of every text opens', () => {
  const G = load('gloss'), P = load('passages'), I = load('items'), TR = /[çğıöşüÇĞİÖŞÜ]/; return import('../js/gloss.js').then(({ dictionary, tokens }) => {
    const d = dictionary({ deck: W }, G), miss = new Map(), see = (t, p) => { const T = tokens(t.replace(/\[\[|\]\]/g, '')); T.forEach((w, i) => { const r = d.look(T, i, p); if (!r.word && !r.group) miss.set(w, (miss.get(w) || 0) + 1); else for (const x of [r.word, r.group]) if (x) assert.ok(x.h && x.pos && x.tr, w); }); };
    for (const id in P) { assert.ok(G.p[id], id + ' was read'); see(P[id].text, G.p[id]); for (const [s] of G.p[id].ph) assert.ok(P[id].text.replace(/’/g, "'").includes(s.replace(/’/g, "'")), id + ': ' + s); }
    for (const q of I) { if (q.stem && !TR.test(q.stem)) see(q.stem); for (const o of q.opts) if (!TR.test(o)) see(o); }
    for (const t of ALL) for (const x of [lesson(t.id).scene.text, lesson(t.id).read.text]) { const K = tokens(x), raw = x.match(/[\p{L}]+(?:['’-][\p{L}]+)*/gu); K.forEach((w, i) => { const r = d.look(K, i); assert.ok(r.word || r.group || /^\p{Lu}/u.test(raw[i]) || w.length < 2, `${t.id}: no meaning for ${w}`); }); }
    const odd = [...miss.keys()].filter(w => w.length > 1); assert.ok(odd.length < 260, 'only names stay without a meaning: ' + odd.length);
  });
});
test('every scene of the voice lessons is recorded, and the recording belongs to its text', async () => {
  const { createHash } = await import('node:crypto'), voice = fs.readFileSync(new URL('../tools/ses.py', import.meta.url), 'utf8').match(/^VOICE = '(\w+)'/m)[1], name = t => createHash('sha256').update(voice + t).digest('hex').slice(0, 12), used = new Set();
  for (const l of LES) for (const s of l.scenes) for (const [k, t] of [['a', s.say], ['b', s.after]]) if (t) { assert.equal(s[k], name(t), l.id + ': run tools/ses.py names and record'); used.add(s[k] + '.m4a'); const f = new URL(`../ses/${s[k]}.m4a`, import.meta.url); assert.ok(fs.existsSync(f), `${l.id}: ${s[k]} is not recorded`); const size = fs.statSync(f).size; assert.ok(size > t.length * 150 && size < t.length * 1400, `${l.id}: ${s[k]} has ${size} bytes for ${t.length} characters`); }
  for (const f of fs.readdirSync(new URL('../ses/', import.meta.url))) assert.ok(used.has(f), f + ' is not used');
});
