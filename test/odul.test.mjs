import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { judge, setView, seals, sealOf, sealed, sign, stamp, totals, promise, promiseView, promiseLine } from '../js/odul.js'; import { gains, moment } from '../js/gun.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
const C = Object.fromEntries(['items', 'skills', 'metin', 'words'].map(n => [n, load(n)])), T = load('topics'); C.topics = T.list; C.tur = T.types; C.every = [...C.tur, ...C.topics]; C.diag = [];
const Q = C.items.filter(i => i.set === 'bank' && i.sec === 'cumle'), DAY = E.DAY, t0 = +new Date('2026-12-28T10:00'), bad = /undefined|NaN|null|[—!]/;
// answers in short: e sure and right, E sure and wrong, k unsure and right, K unsure and wrong, h sure and right but too fast to have read it
const ans = (c, i) => ({ item: Q[i].id, skill: Q[i].skill, sec: 'cumle', ok: /[ekh]/.test(c), conf: /[eEh]/.test(c) ? 2 : 1, ms: c === 'h' ? 800 : 40000, words: 40, choice: 0, ctx: 'drill' }), res = s => [...s].map(ans);
test('a clean set needs no sure mistake and at least half of it marked sure', () => {
  const clean = s => judge(res(s)).clean, full = s => judge(res(s)).full;
  assert.ok(clean('eeeKK') && clean('eeekkk') && clean('eeeeKKKK')); assert.ok(!clean('eeeeeeeeeE'), 'one sure mistake'); assert.ok(!clean('eekkkk'), 'too few marked sure'); assert.ok(!clean('KKKKKK') && !clean('kkkkkk'), 'saying unsure all the time earns nothing'); assert.ok(!clean('hhhhhh'), 'answers given before reading'); assert.ok(!clean('eeee'), 'too short');
  assert.ok(full('eeeee') && clean('eeeee')); assert.ok(!full('eeeek') && !full('eeeeh'));
});
test('the page after a set', () => {
  const st = E.newState(), v = (s, o = {}) => setView({ res: res(s), title: 'Cümle tamamlama', closed: [], st, C, ...o });
  assert.match(v('eeeeeee'), /Tam set.*7 soru, hepsi emin ve doğru/); assert.match(v('eeeKk'), /Temiz set.*dediğin 3 sorunun hepsi doğru.*4\/5 doğru/s); assert.match(v('eeeeE'), /dediğin 5 sorudan 1 tanesi yanlış çıktı/); assert.match(v('ekkkk'), /En az 3 soruda emin olsaydın/);
  for (const s of ['eeeee', 'eeeKk', 'EEEEE', 'kkk', 'hhhhh', 'KKKKKKKKKKKKKKKKKKKKKKKKK']) assert.doesNotMatch(v(s), bad, s); assert.equal((v('eeeKk').match(/animation-delay/g) || []).length, 5);
  E.applyEvent(st, { id: 'a', ts: t0, kind: 'ans', data: ans('E', 0) }); E.applyEvent(st, { id: 'b', ts: t0 + DAY, kind: 'ans', data: { ...ans('e', 1), twin: Q[0].id } }); E.applyEvent(st, { id: 'c', ts: t0 + 4 * DAY, kind: 'ans', data: { ...ans('e', 2), twin: Q[0].id } }); assert.equal(st.closed.length, 1);
  const r = (l, o) => v(l, { again: true, twin: Object.fromEntries(res(l).map(x => [x.item, x.item])), ...o }); E.applyEvent(st, { id: 'd', ts: t0, kind: 'ans', data: ans('E', 5) }); E.applyEvent(st, { id: 'e', ts: t0 + DAY, kind: 'ans', data: { ...ans('e', 5), ctx: 'review' } }); assert.match(r('eeeeeeE'), /Yeniden çözdüğün 7 sorunun 6 tanesini emin olarak doğru yaptın. 1 tanesi birkaç gün sonra bir kez daha doğru yapınca kapanır\./); assert.match(r('eeeee'), /5 sorunun hepsini/); assert.match(r('kkkkk'), /emin olarak yaptığın yok/);
  const h = v('kkekk', { closed: st.closed, twin: { [Q[2].id]: Q[0].id, [Q[3].id]: Q[9].id } }); assert.match(h, /Bir hatan kapandı/); assert.match(h, /28\u00a0Aralık'ta yanılmıştın. Benzerini iki kez/); assert.match(h, /kadar 1 hata/); assert.doesNotMatch(h, bad);
});
const play = (st, list, ts, more = []) => { let n = 0; for (const [i, c] of [...list].entries()) E.applyEvent(st, { id: 'x' + ts + i, ts: ts + ++n * 60000, kind: 'ans', data: ans(c, i) }); for (const [kind, data] of more) E.applyEvent(st, { id: 'y' + ts + kind, ts: ts + ++n * 60000, kind, data }); };
test('clean sets solved before they were recorded are found in the old answers', () => {
  const st = E.newState(), end = ['block', { day: '2026-12-28', id: 's-cumle', done: true, min: 20 }]; play(st, 'eeeKKK', t0, [end]); assert.deepEqual(st.sets.list.map(s => [s.n, s.said, s.full]), [[6, 3, false]]);
  play(st, 'eeeeeE', t0 + 36e5, [end]); assert.equal(st.sets.list.length, 1); play(st, 'eee', t0 + 2 * 36e5); play(st, 'eee', t0 + 3 * 36e5, [end]); assert.equal(st.sets.list.length, 1, 'a long break ends a set'); play(st, 'eeeee', t0 + 4 * 36e5, [end]); assert.equal(st.sets.list.at(-1).full, true);
  play(st, 'eeeee', t0 + 5 * 36e5, [['set', { n: 5, said: 5, clean: 1, full: 1, t: 'Cümle tamamlama' }], end]); assert.equal(st.sets.list.length, 3, 'counted once'); play(st, 'eeeee', t0 + 6 * 36e5, [end]); assert.equal(st.sets.list.length, 3, 'from now on only finished sets count');
  assert.match(gains(st, '2026-12-28'), /^ Bugünkü kazancın: 3 temiz set/); assert.equal(gains(st, '2026-12-29'), ''); assert.match(moment(st, C, '2026-12-28'), /5 sorunun hepsinde emindin/);
});
test('seals: every lesson has its own sign, filled after two days and never emptied', () => {
  assert.equal(C.every.length, 45); assert.equal(new Set(C.every.map(sign)).size, 45); assert.ok(C.every.every(t => sign(t).length <= 5 && sign(t) !== t.title[0]));
  const st = E.newState(), t = C.topics.find(t => t.id === 'c-kosul'), go = (right, n, d, more) => E.applyEvent(st, { id: 't' + d, ts: t0 + d * DAY, kind: 'topic', data: { id: t.id, right, n, miss: [], ...more } }); assert.equal(sealOf(st, t), '');
  for (const k of ['gor', ...t.st.map((_, i) => i + 1)]) E.applyEvent(st, { id: 'd' + k, ts: t0, kind: 'ders', data: { id: t.id, k, right: 3, n: 4 } }); assert.equal(sealOf(st, t), 'h'); go(11, 12, 0); assert.equal(sealOf(st, t), 'h'); go(6, 6, 2); assert.equal(sealOf(st, t), 'f'); go(1, 6, 5); assert.equal(sealOf(st, t), 'f', 'a later mistake takes nothing back'); assert.equal(sealed(st, C), 1);
  const h = seals(st, C); assert.equal((h.match(/<a /g) || []).length, 45); assert.match(h, /1 konu oturdu\./); assert.doesNotMatch(h, bad); assert.doesNotMatch(seals(E.newState(), C), bad);
  assert.equal(stamp([], 0, 45), ''); assert.match(stamp([[t, 'f']], 9, 45), /oturdu<\/h2>.*45 mührün 9 tanesi dolu/); assert.match(stamp([[t, 'h']], 9, 45), /Mührün çizildi/); assert.match(stamp([[t, 'f'], [C.tur[0], 'f']], 9, 45), /2 konu oturdu/);
});
test('the promise: seven full days, fewer when the exam is near, then a new one', () => {
  const st = E.newState(), p = (full, room) => promise(st, full, room), soz = d => E.applyEvent(st, { id: 's' + Math.random(), ts: t0, kind: 'soz', data: d });
  assert.deepEqual([p(0, 19).n, p(2, 17).have, p(2, 17).left], [7, 2, 5]); assert.equal(p(2, 3).n, 5, 'only what still fits'); assert.equal(p(3, 0).can, false); assert.equal(p(9, 8).have, 2, 'days before a first promise count, but never as a prize already won');
  soz({ t: 'Sinema', from: 0, n: 7 }); assert.ok(!p(6, 5).won && p(6, 5).left === 1); assert.ok(p(7, 5).won && p(8, 4).won); assert.match(promiseView(p(7, 5)), /hak ettin: Sinema/); assert.match(promiseView(p(4, 1)), /kısaltabilirsin/); assert.match(promiseLine(p(6, 5)), /Sinema. 1 tam gün kaldı/);
  soz({ t: '', from: 7 }); assert.deepEqual([p(8, 4).have, p(8, 4).n, p(8, 4).won], [1, 5, false]); soz({ t: '<b>x', from: 7, n: 5 }); assert.ok(!promiseView(p(8, 4)).includes('<b>x'));
  for (const [f, r] of [[0, 19], [7, 0], [8, 4], [12, 0]]) for (const x of [promiseView(p(f, r)), promiseLine(p(f, r))]) assert.doesNotMatch(x, bad);
});
test('totals', () => { const st = E.newState(); assert.doesNotMatch(totals(st, C, 0, 0), bad); assert.match(totals(st, C, 12, 3), /<b>12<\/b>öğrenilen kelime.*<b>3\/8<\/b>/); });
