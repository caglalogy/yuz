import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/engine.js'; import { dictionary, tokens } from '../js/gloss.js';
const load = n => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url)));
test('regular and irregular forms lead to the headword, and groups win over single words', () => {
  const D = { l: { gave: ['give', 'fiil', 'vermek'], stop: ['', 'fiil', 'durmak'], the: ['', 'belirteç', 'bir', 2] }, f: {}, m: [['give up', 'öbek fiil', 'vazgeçmek'], ['in spite of', 'edat', '-e rağmen']], p: {} };
  const d = dictionary({ deck: [{ w: 'study', pos: 'fiil', tr: 'incelemek', fam: [['studious', 'sıfat', 'çalışkan']] }] }, D), T = tokens("She studied, then gave up and stopped in spite of the studious boy's help.");
  const at = w => d.look(T, T.indexOf(w)); assert.equal(at('studied').word.h, 'study'); assert.equal(at('stopped').word.h, 'stop'); assert.equal(at('studious').word.of, 'study');
  assert.equal(at('gave').group.h, 'give up'); assert.equal(at('up').group.h, 'give up'); assert.equal(at('gave').word.h, 'give'); assert.equal(at('of').group.h, 'in spite of'); assert.equal(at('stopped').group, null); assert.equal(at('help').word, null);
});
test('a chance meeting of words is not a group', () => {
  const D = { l: { take: ['', 'fiil', 'almak'] }, f: {}, m: [['take up', 'öbek fiil', 'yer kaplamak']], no: { 'take up': ['take up to'] }, p: {} }, d = dictionary({ deck: [] }, D);
  assert.equal(d.look(tokens('It can take up to two hours.'), 2).group, null); assert.equal(d.look(tokens('It takes up to two hours.'), 1).group, null); assert.equal(d.look(tokens('They take up too much room.'), 1).group.h, 'take up');
});
test('a text may give a word another sense and its own groups', () => {
  const D = { l: { address: ['', 'isim', 'adres'] }, f: {}, m: [], p: {} }, d = dictionary({ deck: [] }, D), P = { w: { address: ['address', 'fiil', '-i ele almak'] }, ph: [['give way', 'give way', 'öbek fiil', 'çökmek']] };
  const T = tokens('They address it before the walls give way.'); assert.equal(d.look(T, 1, P).word.tr, '-i ele almak'); assert.equal(d.look(T, 1, P).word.gen, 'adres'); assert.equal(d.look(T, 1).word.tr, 'adres'); assert.deepEqual([d.look(T, 7, P).group.a, d.look(T, 7, P).group.n], [6, 2]);
});
test('an added word is remembered, may be taken back, and carries its own card', () => {
  const ev = (d, ts) => ({ id: 'a' + ts, ts, kind: 'add', data: d }), c = { pos: 'isim', tr: 'set', ex: 'A levee broke.', form: 'levee' };
  assert.deepEqual(E.reduce([ev({ w: 'levee', on: 1, c }, 1)]).added, { levee: { ts: 1, c } }); assert.deepEqual(E.reduce([ev({ w: 'levee', on: 1, c }, 1), ev({ w: 'levee', on: 0 }, 2)]).added, {});
});
