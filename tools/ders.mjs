// Lessons: checks one lesson file, and writes the short index the app loads at start (headings, minutes, test map) into data/topics.json.
//   node tools/ders.mjs check <file> [...]      node tools/ders.mjs build
import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const D = new URL('../data/', import.meta.url), read = u => JSON.parse(fs.readFileSync(u));
const SECS = ['kelime', 'gramer', 'cloze', 'cumle', 'ceviri', 'okuma', 'diyalog', 'yakin', 'paragraf', 'bozan'];
export const TASKS = ['mc', 'write', 'err', 'sort', 'match', 'order', 'find', 'kur', 'walk'], BLOCKS = ['p', 'idea', 'talk', 'pair', 'ladder', 'form', 'table', 'ex', 'sig', 'line', 'tree', 'vs', 'trap', 'steps', 'list', 'more'];
const SIZE = { 1: [28000, 53000, 5, 7], 2: [22000, 43000, 4, 6], 3: [17000, 33000, 3, 5] }; // characters of the file and stations, by level
const low = s => s.toLowerCase().replace(/[.,;:!?"“”()]/g, '').replace(/\s+/g, ' ').trim();
export function check(L, t) {
  const E = [], bad = (w, m) => E.push(w + ': ' + m), str = (w, s, min = 1, max = 900) => { if (typeof s !== 'string' || s.trim().length < min) bad(w, 'text missing'); else { if (s.length > max) bad(w, `too long (${s.length} > ${max})`); if ((s.match(/«/g) || []).length !== (s.match(/»/g) || []).length) bad(w, 'unbalanced «»'); if ((s.match(/\*\*/g) || []).length % 2) bad(w, 'unbalanced **'); if (/»[a-zçğıöşü]/.test(s)) bad(w, 'suffix after » needs an apostrophe: «be»\'yi'); if (/—|!|[\u{1F300}-\u{1FAFF}]/u.test(s) && !/en$|text$/.test(w)) bad(w, 'no em dash, exclamation mark or emoji'); } };
  const list = (w, a, min, max = 99) => { if (!Array.isArray(a) || a.length < min || a.length > max) { bad(w, `needs ${min} to ${max} entries, has ${a?.length}`); return []; } return a; }, uniq = (w, a) => { if (new Set(a.map(low)).size !== a.length) bad(w, 'the same entry twice'); };
  const idx = (w, k, n) => { if (!Number.isInteger(k) || k < 0 || k >= n) bad(w, 'answer index out of range'); };
  const marks = s => (s.match(/\[\[.+?\]\]/g) || []).length;
  const task = (w, q) => {
    if (q.t !== 'walk' || q.why) str(w + '.why', q.why, 20, 520);
    if (q.t === 'mc') { str(w + '.q', q.q, 5, 420); list(w + '.opts', q.opts, 2, 5); uniq(w + '.opts', q.opts); idx(w, q.ans, q.opts.length); if (/-{3,}/.test(q.q) && !/(^|[^-])-{4}([^-]|$)/.test(q.q)) bad(w, 'a gap is exactly ----'); }
    else if (q.t === 'write') { if ((q.q.match(/-{4}/g) || []).length !== 1) bad(w, 'exactly one ----'); list(w + '.ans', q.ans, 1); }
    else if (q.t === 'err') { const n = marks(q.q); if (n < 3 || n > 4) bad(w, '3 or 4 marked pieces'); idx(w, q.ans, n); str(w + '.fix', q.fix); }
    else if (q.t === 'sort') { list(w + '.bins', q.bins, 2, 3); list(w + '.items', q.items, 4, 8).forEach(([s, k], i) => { str(`${w}.items${i}`, s, 2, 160); idx(w, k, q.bins.length); }); uniq(w, q.items.map(x => x[0])); if (q.bins.some((_, k) => !q.items.some(x => x[1] === k))) bad(w, 'an empty group'); str(w + '.q', q.q, 5, 300); }
    else if (q.t === 'match') { list(w + '.pairs', q.pairs, 4, 6); uniq(w, q.pairs.map(x => x[0])); uniq(w, q.pairs.map(x => x[1])); str(w + '.q', q.q, 5, 300); }
    else if (q.t === 'order') { list(w + '.words', q.words, 4, 9); const a = low(q.words.join(' ')).split(' ').sort().join(' '); for (const x of list(w + '.ans', q.ans, 1)) if (low(x).split(' ').sort().join(' ') !== a) bad(w, `answer does not use exactly the given words: ${x}`); if (q.extra?.some(x => q.words.map(low).includes(low(x)))) bad(w, 'an extra word is also a needed word'); }
    else if (q.t === 'find') { const n = marks(q.text || ''); if (n < 3) bad(w, 'at least 3 marked pieces'); list(w + '.ok', q.ok, 1).forEach(k => idx(w, k, n)); if (q.ok?.length === n) bad(w, 'every piece is right'); str(w + '.q', q.q, 5, 300); }
    else if (q.t === 'kur') { str(w + '.q', q.q, 5, 300); list(w + '.ans', q.ans, 1, 8); }
    else if (q.t === 'walk') { str(w + '.q', q.q, 10, 420); str(w + '.end', q.end, 10, 420); steps(w, q.steps); }
    else bad(w, 'unknown activity ' + q.t);
  };
  const steps = (w, l) => list(w + '.steps', l, 2, 5).forEach((s, i) => { str(`${w}.s${i}.ask`, s.ask, 5, 220); list(`${w}.s${i}.opts`, s.opts, 2, 4); idx(`${w}.s${i}`, s.ans, s.opts?.length); str(`${w}.s${i}.x`, s.x, 15, 360); });
  const tree = (w, b) => { str(w + '.q', b.q, 4, 200); for (const k of ['yes', 'no']) typeof b[k] === 'string' ? str(w + '.' + k, b[k], 3, 220) : b[k] ? tree(w + '.' + k, b[k]) : bad(w, k + ' missing'); };
  const block = (w, b, inner) => {
    if (b.t === 'p' || b.t === 'idea') str(w, b.x, 15, b.t === 'idea' ? 260 : 620);
    else if (b.t === 'talk') { str(w + '.q', b.q, 8, 220); str(w + '.a', b.a, 30, 620); }
    else if (b.t === 'pair') list(w + '.rows', b.rows, 2, 8).forEach(r => { if (r.length !== 2) bad(w, 'rows are [english, turkish]'); });
    else if (b.t === 'ladder') list(w + '.list', b.list, 2, 9).forEach(r => { if (r.length < 2 || !r.every(x => typeof x === 'string')) bad(w, 'rows are [english, turkish, note]'); });
    else if (b.t === 'form') list(w + '.rows', b.rows, 2, 12).forEach(r => { if (r.length !== 3) bad(w, 'rows have 3 cells'); });
    else if (b.t === 'table') { list(w + '.head', b.head, 2, 3); list(w + '.rows', b.rows, 2, 12).forEach(r => { if (r.length !== b.head.length) bad(w, 'row length differs from head'); }); }
    else if (b.t === 'ex') { str(w + '.en', b.en, 5, 320); str(w + '.tr', b.tr, 5, 360); for (const h of b.hl || []) if (!b.en.includes(h)) bad(w, 'hl is not in the sentence: ' + h); }
    else if (b.t === 'sig') { str(w, b.label, 3, 120); list(w, b.words, 3, 14); }
    else if (b.t === 'line') { str(w, b.x, 10, 320); list(w, b.marks, 1, 4).forEach(m => { if (m.at === undefined && !(m.from < m.to)) bad(w, 'a mark needs at, or from < to'); if (!m.label) bad(w, 'label'); }); }
    else if (b.t === 'tree') tree(w, b);
    else if (b.t === 'vs') { for (const s of [b.a, b.b]) { str(w, s?.h, 2, 60); str(w, s?.en, 4, 240); str(w, s?.tr, 4, 260); } str(w, b.x, 10, 420); }
    else if (b.t === 'trap') { str(w, b.wrong, 3, 240); str(w, b.right, 3, 240); str(w, b.why, 15, 520); if (b.wrong === b.right) bad(w, 'wrong = right'); }
    else if (b.t === 'steps' || b.t === 'list') list(w, b.list, 2, 8).forEach((x, i) => str(w + i, x, 3, 360));
    else if (b.t === 'more') { if (inner) bad(w, 'more inside more'); str(w, b.h, 5, 100); list(w, b.flow, 1, 5).forEach((x, i) => TASKS.includes(x.t) ? bad(w, 'no activities inside more') : block(`${w}.${i}`, x, 1)); }
    else bad(w, 'unknown block ' + b.t);
  };
  const flow = (w, l) => l.forEach((x, i) => TASKS.includes(x.t) ? task(`${w}.${i}.${x.t}`, x) : block(`${w}.${i}.${x.t}`, x));
  const S = SIZE[t.level], size = JSON.stringify(L).length;
  if (size < S[0] || size > S[1]) bad('file', `${size} characters, level ${t.level} needs ${S[0]} to ${S[1]}`);
  if (L.id !== t.id) bad('id', L.id);
  str('scene.h', L.scene?.h, 3, 60); str('scene.x', L.scene?.x, 10, 260); { const n = words(L.scene.text); if (n < 70 || n > 140) bad('scene.text', n + ' words, needs 70 to 140'); } list('scene.flow', L.scene.flow, 3, 6); flow('scene', L.scene.flow);
  list('st', L.st, S[2], S[3]).forEach((z, i) => {
    const w = `st${i + 1}`; str(w + '.h', z.h, 3, 60); str(w + '.can', z.can, 10, 140); list(w + '.flow', z.flow, 9, 24); flow(w, z.flow); const T = z.flow.filter(x => TASKS.includes(x.t)), n = T.length;
    if (n < 4 || n > 8) bad(w, `${n} activities, needs 4 to 8`); if (new Set(T.map(x => x.t)).size < 3) bad(w, 'at least 3 different kinds of activity'); if (z.flow[0].t !== 'idea') bad(w, 'starts with idea'); if (z.flow.filter(x => x.t === 'p').length < 4) bad(w, 'at least 4 paragraphs of explanation');
    let run = 0; for (const x of z.flow) { run = TASKS.includes(x.t) ? 0 : run + 1; if (run > 5) { bad(w, 'more than 5 blocks without an activity'); break; } }
  });
  str('read.h', L.read?.h, 3, 60); str('read.x', L.read?.x, 10, 300); { const n = words(L.read.text); if (n < 150 || n > 250) bad('read.text', n + ' words, needs 150 to 250'); } list('read.marks', L.read.marks, 5, 9).forEach(([a, x]) => { if (!L.read.text.includes(a)) bad('read.marks', 'not in the text: ' + a); str('read.marks', x, 10, 320); }); list('read.flow', L.read.flow, 5, 7); flow('read', L.read.flow);
  list('exam', L.exam, 4, 4).forEach((q, i) => { const w = 'exam' + i; if (!SECS.includes(q.sec)) bad(w, 'sec'); str(w + '.q', q.q, 20, 900); list(w + '.opts', q.opts, 5, 5); uniq(w, q.opts); idx(w, q.ans, 5); list(w + '.whys', q.whys, 5, 5).forEach(x => str(w + '.whys', x, 8, 320)); if (i === 0) list(w + '.steps', q.steps, 3, 6).forEach(x => str(w + '.steps', x, 15, 420)); else if (i === 1) steps(w, q.steps); else if (q.steps) bad(w, 'the last two have no steps'); });
  if (L.pass) { const n = words(L.pass); if (n < 170 || n > 230) bad('pass', n + ' words, needs 170 to 230'); } else if (new Set((L.exam || []).map(q => q.sec)).size < 2) bad('exam', 'at least 2 question types'); /* pass: one text with all four questions, as in the reading part of the exam */ if (new Set((L.exam || []).map(q => q.ans)).size < 3) bad('exam', 'right answers sit in at least 3 different places');
  list('make', L.make, 5, 6); flow('make', L.make); if (L.make.some(x => !['order', 'kur'].includes(x.t)) || L.make.filter(x => x.t === 'kur').length < 3) bad('make', 'only order and kur, at least 3 kur');
  str('tell.q', L.tell?.q, 20, 300); list('tell.points', L.tell?.points, 3, 6).forEach(x => str('tell.points', x, 8, 200)); str('tell.model', L.tell?.model, 150, 900);
  list('faq', L.faq, 4, 7).forEach(([q, a]) => { str('faq.q', q, 8, 160); str('faq.a', a, 40, 620); }); list('sheet', L.sheet, 2, 5).forEach((b, i) => { if (TASKS.includes(b.t)) bad('sheet', 'no activities'); else block('sheet' + i, b); });
  list('map', L.map, 12, 12).forEach(k => { if (!Number.isInteger(k) || k < 1 || k > L.st.length) bad('map', 'station number 1 to ' + L.st.length); });
  const all = [...L.scene.flow, ...L.st.flatMap(z => z.flow), ...L.read.flow, ...L.make].filter(x => TASKS.includes(x.t)), key = q => low(q.t === 'find' ? q.text : q.q + (q.items || q.pairs || '').toString()); uniq('activities', all.map(key));
  const mc = all.filter(q => q.t === 'mc'), first = mc.filter(q => q.ans === 0).length; if (mc.length > 5 && first > mc.length * .6) bad('mc', 'the right option is first too often');
  // the questions of the first look, the later checks and the closing test are only fair when the lesson does not show them
  const own = new Set([...(t.warm || []), ...(t.parts || []).map(p => p.check), ...(t.test || [])].map(q => q && low(q.q.replace(/\[\[|\]\]/g, '')))), walk = o => typeof o === 'string' ? (o.split(' ').length > 4 && own.has(low(o.replace(/\[\[|\]\]|\*\*|[«»]/g, ''))) ? bad('repeat', 'this is a question of the topic test: ' + o) : 0) : o && typeof o === 'object' ? Object.values(o).forEach(walk) : 0; walk(L);
  return E;
}
// minutes: explanations at a studying pace of 150 words, plus thinking time on each activity
const TIME = { mc: .4, write: .5, err: .5, sort: .8, match: .7, order: .7, find: .6, kur: 1, walk: .9 };
const words = x => typeof x === 'string' ? x.split(/\s+/).filter(Boolean).length : Array.isArray(x) ? x.reduce((a, y) => a + words(y), 0) : x && typeof x === 'object' ? Object.entries(x).reduce((a, [k, y]) => a + (k === 't' || k === 'hl' ? 0 : words(y)), 0) : 0;
const mins = l => l.reduce((a, x) => a + (TIME[x.t] ?? 0) + words(x) / (TIME[x.t] || x.t === 'more' ? 190 : 150), 0);
export const index = (L, t) => ({ st: L.st.map(z => [z.h, z.can, Math.max(4, Math.round(mins(z.flow)))]), oku: L.read.h, map: L.map, mins: { gor: Math.round(1.5 + words(L.scene.text) / 100 + mins(L.scene.flow)), oku: Math.round(words(L.read.text) / 90 + mins(L.read.flow) + L.read.marks.length * .25), sinav: Math.round(L.exam.length * .6 + words(L.exam) / 170 + (L.pass ? words(L.pass) / 90 : 0)), kur: Math.round(2 + mins(L.make) + L.faq.length * .25), test: 6 } });
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2), T = read(new URL('topics.json', D)), all = [...T.types, ...T.list]; // types: the lessons on how to solve a kind of question
  if (cmd === 'check') { let n = 0; for (const f of a) { let e; try { const L = JSON.parse(fs.readFileSync(f)); e = check(L, all.find(t => t.id === L.id) || { id: '?', level: 1 }); } catch (x) { e = [x.stack.split('\n').slice(0, 3).join(' ')]; } n += e.length; console.log(f.split('/').pop(), e.length ? '\n  ' + e.join('\n  ') : 'OK'); } process.exit(n ? 1 : 0); }
  if (cmd === 'build') { for (const t of all) { const f = new URL(`ders/${t.id}.json`, D); if (!fs.existsSync(f)) { console.log('no lesson yet:', t.id); continue; } const L = read(f); Object.assign(t, index(L, t)); t.parts = t.parts.map(p => ({ h: p.h, check: p.check })); const m = t.mins; t.a = m.gor + t.st.reduce((x, s) => x + s[2], 0); t.b = m.oku + m.sinav + m.test; /* writing your own is offered, not planned */ t.min = t.a + t.b; console.log(t.id, t.st.length, 'stations', t.a, '+', t.b, 'min'); } fs.writeFileSync(new URL('topics.json', D), JSON.stringify(T)); }
}
