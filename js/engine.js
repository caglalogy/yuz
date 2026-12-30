// Pure learning logic: no DOM, no storage. Everything is derived from an append-only event log.
export const DAY = 864e5;
export const SECTIONS = [
  { id: 'kelime', name: 'Kelime', n: 6, from: 1, sec: 45 },
  { id: 'gramer', name: 'Dil bilgisi', n: 10, from: 7, sec: 60 },
  { id: 'cloze', name: 'Cloze test', n: 10, from: 17, sec: 90 },
  { id: 'cumle', name: 'Cümle tamamlama', n: 10, from: 27, sec: 90 },
  { id: 'ceviri', name: 'Çeviri', n: 6, from: 37, sec: 110 },
  { id: 'okuma', name: 'Okuma', n: 20, from: 43, sec: 165 },
  { id: 'diyalog', name: 'Diyalog', n: 5, from: 63, sec: 100 },
  { id: 'yakin', name: 'Yakın anlam', n: 4, from: 68, sec: 120 },
  { id: 'paragraf', name: 'Paragraf tamamlama', n: 4, from: 72, sec: 130 },
  { id: 'bozan', name: 'Anlamı bozan cümle', n: 5, from: 76, sec: 115 },
];
export const SEC = Object.fromEntries(SECTIONS.map(s => [s.id, s]));
export const sectionOfQuestion = q => SECTIONS.findLast(s => q >= s.from).id;

export const SURE = 2, UNSURE = 1, GUESS = 0;

// P(answer class | knows skill) and P(answer class | does not know it). Rows sum to 1.
// A right answer is evidence of knowledge ONLY when the learner was sure; right-but-unsure is neutral, a lucky guess counts against.
const LIK = {
  '12': [.78, .22], '11': [.14, .14], '10': [.01, .08],
  '02': [.03, .20], '01': [.03, .20], '00': [.01, .16],
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const updateKnown = (p, ok, conf) => {
  const [k, u] = LIK[(ok ? '1' : '0') + conf];
  return clamp(p * k / (p * k + (1 - p) * u), .02, .985);
};
// "Sure" given faster than anyone can read the question is treated as "unsure".
export const effectiveConf = (conf, ms, words = 25) => conf === SURE && ms < Math.min(9000, words * 90) ? UNSURE : conf;

export const PRIOR = .35;
// "biliyor" needs three different questions answered right AND sure, on at least two different days, with no fresh sure mistake
export function skillStatus(s) {
  if (!s || !s.seen) return 'olculmedi';
  if (s.p >= .95 && s.sureRight >= 3 && s.days?.length >= 2 && !s.lastSureWrong) return 'biliyor';
  if (s.p >= .85 && s.sureRight >= 2 && !s.lastSureWrong) return 'muhtemel';
  if (s.p <= .25 && s.seen >= 2) return 'bilmiyor';
  return 'belirsiz';
}

const WEIGHT = { diag: 1, verify: 1, cold: 1, /* mixed, timed and unseen, the day after */ mock: 2, prova: 1.5, drill: .6, review: 0 };

export const newState = () => ({ added: {},
  profile: {}, skills: {}, sections: {}, items: {}, cards: {}, mocks: [], days: {}, lessons: {}, vocab: {}, plans: {}, why: {}, proof: { n: 0, hit: 0 },
  topics: {}, ders: {}, feed: { n: 0, right: 0, run: 0, best: 0, days: {}, seen: {}, words: {} }, match: {},
  gun: {}, act: {}, closed: [], sets: { n: 0, list: [] }, run: null, soz: null, tur: {},
  answered: 0, minutes: 0, times: {}, conf: { sure: 0, sureRight: 0, unsure: 0, unsureRight: 0, guess: 0, guessRight: 0 },
});

// how much work of a day each record stands for, about one unit a question; only used to tell a day with study from an empty one
const WORK = { ans: 1, card: 1, vocab: 20, mock: 80, ders: 10, topic: 12, lesson: 10 };
// sets solved before the app kept a record of them: a run of answers without a break counts by the same rule as odul.js
function runEnds(st) { const r = st.run; st.run = null; if (r && !st.sets.n && r.n >= 5 && !r.slip && r.sure * 2 >= r.n) st.sets.list.push({ ts: r.last, n: r.n, said: r.said, full: r.sure === r.n }); }
function runGoes(st, d, ts, conf) {
  if (st.sets.n || !/^(cold|drill|review)$/.test(d.ctx)) return runEnds(st); const k = d.ctx === 'drill' ? d.ctx + d.sec : d.ctx; if (st.run && (st.run.k !== k || ts - st.run.last > 9e5)) runEnds(st);
  const r = st.run ||= { k, n: 0, sure: 0, said: 0, slip: 0 }; r.n++; r.last = ts; if (d.conf === SURE) { r.said++; if (!d.ok) r.slip++; else if (conf === SURE) r.sure++; }
}
export function applyEvent(st, e) {
  const d = e.data || {}; if (WORK[e.kind]) { const k = startOfDay(e.ts); st.act[k] = (st.act[k] || 0) + WORK[e.kind]; }
  switch (e.kind) {
    case 'profile': Object.assign(st.profile, d); break;
    case 'ans': {
      const conf = effectiveConf(d.conf, d.ms, d.words); runGoes(st, d, e.ts, conf);
      const it = st.items[d.item] ||= { n: 0, right: 0, wrong: 0, first: e.ts };
      const firstTime = it.n === 0;
      it.n++; it[d.ok ? 'right' : 'wrong']++; it.ok = !!d.ok; it.conf = conf; it.last = e.ts; it.choice = d.choice; it.sec = d.sec; it.skill = d.skill; if (!d.ok) it.bad = e.ts;
      // error box: wrong, or right without being sure, stays until answered right + sure on two different days
      // a twin (another question on the same skill) answers for the question that was missed, so one mistake never becomes two
      const bx = d.twin && d.twin !== d.item ? st.items[d.twin] : it;
      if (bx && (!d.ok || conf !== SURE)) { bx.box = 0; bx.due = e.ts + DAY * .8; }
      else if (bx?.box !== undefined) { bx.box++; bx.due = e.ts + DAY * (bx.box === 1 ? 2.6 : 99); if (bx.box >= 2) { delete bx.box; if (bx.bad) st.closed.push({ id: bx === it ? d.item : d.twin, by: d.item, ts: e.ts, ms: d.ms }); } }
      if (bx) bx.met = e.ts; // when this mistake was last worked on
      if (!firstTime) break; // the same question can never prove knowledge twice
      st.answered++; if (d.ev !== undefined) { st.proof.n++; if (d.ev) st.proof.hit++; }
      const c = ['guess', 'unsure', 'sure'][conf]; st.conf[c]++; if (d.ok) st.conf[c + 'Right']++;
      if (d.skill) {
        const s = st.skills[d.skill] ||= { p: PRIOR, seen: 0, sureRight: 0, wrong: 0, sec: d.sec };
        s.p = updateKnown(s.p, d.ok, conf); s.seen++; s.last = e.ts;
        if (d.ok && conf === SURE) { s.sureRight++; s.lastSureWrong = false; const k = startOfDay(e.ts); if (!(s.days ||= []).includes(k)) s.days.push(k); }
        if (!d.ok) { s.wrong++; if (conf === SURE) s.lastSureWrong = true; }
      }
      const w = WEIGHT[d.ctx] ?? .6;
      if (w && d.sec) {
        const s = st.sections[d.sec] ||= { ev: [] };
        s.ev.push({ ts: e.ts, w, ok: !!d.ok, c: conf, k: d.skill, f: d.f ?? 1 }); // f: how often the exam really asks this skill
        (st.times[d.sec] ||= []).push(d.ms);
      }
      break;
    }
    case 'plan': { const k = d.round ? `${d.day}~${d.round}` : d.day; if (!st.plans[k] || (st.plans[k].path || '') !== (d.path || '') || (st.plans[k].v || 1) < (d.v || 1)) st.plans[k] = d; break; } // first plan of the day wins, on every device, until the learner takes the other path or the plan gets a new form
    case 'vocab': st.vocab = { ...d, ts: e.ts }; break;
    case 'card': st.cards[d.w] = gradeCard(st.cards[d.w], d.g, e.ts, st.profile.examDate); break;
    case 'mock':
      st.mocks.push({ ...d, ts: e.ts }); if (isHalf(d.mock)) join(st, e.ts);
      for (const [sec, r] of Object.entries(d.by || {})) { // a full exam already has the real mix of skills; answers marked unsure never count as solid
        const s = st.sections[sec] ||= { ev: [] };
        for (let i = 0; i < r.n; i++) s.ev.push({ ts: e.ts, w: WEIGHT.mock, ok: i < r.right, c: i < r.right - r.unsureRight ? SURE : UNSURE, m: 1 });
      }
      break;
    case 'why': st.why[d.item] = d.r; break; // the learner's own reason for a mistake
    case 'lesson': st.lessons[d.id] = e.ts; break;
    case 'add': if (d.on) st.added[d.w] = { ts: e.ts, ...(d.c && { c: d.c }) }; else delete st.added[d.w]; break; // a word tapped in a text; c: its own card when the deck does not have it
    case 'topic': st.topics[d.id] = gradeTopic(st.topics[d.id], d, e.ts, st.profile.examDate); break;
    case 'ders': (st.ders[d.id] ||= {})[d.k] = { right: d.right, n: d.n, ts: e.ts, ...(d.w !== undefined && { w: d.w }) }; break; // one stage of a lesson: how many of its activities were right
    case 'feed': { // the swipe game: remembered so that cards rotate and shaky words come up sooner, never used as proof of knowledge
      const f = st.feed, k = f.days[startOfDay(e.ts)] ||= { n: 0, right: 0 }; f.n++; k.n++; if (d.ok) { f.right++; k.right++; f.best = Math.max(f.best, ++f.run); } else f.run = 0;
      if (d.id) f.seen[d.id] = { ok: !!d.ok, last: e.ts }; if (d.w) shaky(st, d.w, d.ok); break;
    }
    case 'match': { const m = st.match[d.m] ||= { plays: 0 }; m.plays++; if (!d.miss?.length && (!m.best || d.ms < m.best)) m.best = d.ms; for (const w of d.miss || []) shaky(st, w, false); break; }
    case 'gun': { const g = st.gun[d.day] ||= {}; if (d.kod) g.kod ||= e.ts; break; } // every part of the day is done; kod: the learner has filled in the bubble
    case 'set': st.run = null; st.sets.n++; if (d.clean) st.sets.list.push({ ts: e.ts, n: d.n, said: d.said, full: !!d.full, t: d.t }); break; // a finished set of questions
    case 'tur': { const t = st.tur[d.day] ||= { n: 0, k: 0, b: {} }; t.n += d.n; t.k += d.k; if (d.b) { const b = t.b[d.b] ||= { n: 0, min: 0 }; b.n += d.n; b.min += d.min || 0; } break; } // a round of word cards: questions, finished words and, for a part of the plan, its share
    case 'soz': st.soz = { t: d.t, from: d.from, n: d.n }; break; // the prize the learner promised to themselves
    case 'block': { runEnds(st); const k = st.days[d.day] ||= {}; k[d.id] = { done: d.done, min: d.min || 0 }; st.minutes += d.min || 0; break; }
  }
  return st;
}
const shaky = (st, w, ok) => { if (ok) delete st.feed.words[w]; else st.feed.words[w] = (st.feed.words[w] || 0) + 1; };
export const reduce = events => [...events].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).reduce(applyEvent, newState());

// ---------- score ----------
// Expected exam result, not just what is proven: a guess is worth the learner's own hit rate on guesses whether it happened to be right or wrong,
// so luck moves nothing. Skills are averaged by how often the exam asks them, not by how often they were practised (practice goes to weak ones).
const rate = (right, n, prior) => (right + 12 * prior) / (n + 12);
const worth = (st, x) => x.m || x.c === SURE ? +x.ok : x.c === UNSURE ? (x.ok + rate(st.conf.unsureRight, st.conf.unsure, .5)) / 2 : rate(st.conf.guessRight, st.conf.guess, .25);
const aged = (x, now) => x.w * Math.pow(.5, Math.max(0, now - x.ts) / (12 * DAY));
const mean = (st, ev, now, m0, w0) => { let a = m0 * w0, W = w0; for (const x of ev) { const w = aged(x, now); a += w * worth(st, x); W += w; } return { m: a / W, W }; };
export function sectionEstimate(st, id, now) {
  const ev = st.sections[id]?.ev || [], person = mean(st, Object.values(st.sections).flatMap(s => s.ev), now, .45, 8).m, sec = mean(st, ev, now, person, 2.5);
  const own = ev.filter(x => !x.m), full = mean(st, ev.filter(x => x.m), now, 0, 0), by = {}; for (const x of own) (by[x.k] ||= []).push(x);
  let a = 0, F = 0; for (const l of Object.values(by)) { a += l[0].f * mean(st, l, now, sec.m, 2).m; F += l[0].f; }
  const W1 = sec.W - full.W, t = clamp((W1 * (F ? a / F : sec.m) + (full.W ? full.W * full.m : 0)) / sec.W, 0, 1);
  const sure = ev.reduce((x, e) => x + (e.ok && e.c === SURE ? aged(e, now) : 0), 0) / (sec.W - 1.5);
  return { t, sd: Math.sqrt(t * (1 - t) / (sec.W + 1)), n: ev.length, solid: Math.min(t, sure) }; // solid: share answered right AND sure
}
export function scoreEstimate(st, now = Date.now()) {
  let m = 0, v = 0, measured = 0; const by = {};
  for (const s of SECTIONS) {
    const e = sectionEstimate(st, s.id, now); by[s.id] = { ...e, exp: e.t * s.n };
    m += s.n * e.t; v += s.n * e.t * (1 - e.t) + (s.n * e.sd) ** 2; if (e.n >= 3) measured += s.n;
  }
  const sd = Math.sqrt(v + (Object.values(st.sections).some(s => s.ev.some(x => x.m)) ? 1.5 : 3) ** 2), /* our own questions may be a little easier or harder than the real ones */ q = x => clamp(Math.round(x), 0, 80) * 1.25;
  return { mid: q(m), low: q(m - 1.28 * sd), high: q(m + 1.28 * sd), correct: m, by, ready: measured >= 70 };
}
export function mockResult(mock, key) {
  const by = {}; let right = 0;
  for (let i = 0; i < 80; i++) {
    const s = sectionOfQuestion(i + 1), r = by[s] ||= { right: 0, n: 0, unsureRight: 0, blank: 0 };
    r.n++; const a = mock.answers[i];
    if (!a || a === '-') r.blank++;
    else if (a === key[i]) { r.right++; right++; if (mock.marks?.includes(i + 1)) r.unsureRight++; }
  }
  return { right, score: right * 1.25, by, solid: right - Object.values(by).reduce((a, r) => a + r.unsureRight, 0) };
}

// ---------- half exams, for days too short for a whole one ----------
// the first of our own exams in two halves of forty: every section in both, reading and cloze by whole texts. Together they are the full exam
const FIRST = new Set([1, 3, 5, 7, 10, 11, 14, 17, 18, 19, 20, 21, 27, 29, 31, 33, 35, 37, 39, 41, 43, 44, 45, 46, 51, 52, 53, 54, 59, 60, 61, 62, 63, 66, 68, 70, 72, 74, 76, 79]);
export const HALVES = ['yarim1', 'yarim2'], WHOLE = 'prova1', isHalf = id => HALVES.includes(id);
export const examItems = (items, id) => items.filter(i => isHalf(id) ? i.set === WHOLE && FIRST.has(i.n) === (id === 'yarim1') : i.set === id).sort((a, b) => a.n - b.n);
function join(st, ts) { // both halves done: one more line, with the result of the whole
  const [a, b] = HALVES.map(id => st.mocks.findLast(m => m.mock === id)); if (!a || !b || st.mocks.some(m => m.mock === WHOLE)) return;
  const sum = k => (a[k] || 0) + (b[k] || 0); st.mocks.push({ mock: WHOLE, of: 2, right: sum('right'), blank: sum('blank'), rw: sum('rw'), wr: sum('wr'), ms: sum('ms'), order: { ...a.order, ...b.order }, marks: [...a.marks || [], ...b.marks || []].sort((x, y) => x - y), ts });
}

// ---------- vocabulary check with invented words ----------
export function vocabScore(real, realYes, fake, fakeYes) {
  const h = realYes / real, f = fakeYes / fake;
  return { h, f, known: f >= 1 ? 0 : clamp((h - f) / (1 - f), 0, 1), reliable: f <= .25 };
}

// ---------- spaced cards, capped by the exam date ----------
export const STEPS = [10 / 1440, 1, 2, 4, 7, 11], KNEW = 4;
export const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
export function gradeCard(c, g, ts, examDate) {
  const n = { box: 0, reps: 0, lapses: 0, ...c };
  n.reps++; n.last = ts; const last = examDate ? startOfDay(+new Date(examDate + 'T12:00')) - DAY : Infinity;
  if (g === KNEW || n.known && g > 1) { // known at first sight: asked once more after a week, then left alone
    n.known = g === KNEW ? 1 : 2; n.box = n.known === 1 ? 4 : 5; const due = startOfDay(ts) + STEPS[4] * DAY; n.due = n.known === 1 && due < last ? due : Infinity; return n;
  }
  if (g === 0) delete n.known;
  if (g === 0) { if (n.box > 1) n.lapses++; n.box = 0; }
  else if (g === 1) n.box = Math.max(1, n.box);
  else n.box = Math.min(STEPS.length - 1, n.box + (g === 3 ? 2 : 1));
  if (n.box >= 3 && !((c?.box || 0) >= 3)) n.got = ts; // the day a word was learned
  const step = STEPS[n.box];
  n.due = step < 1 ? ts + step * DAY : startOfDay(ts) + step * DAY;
  if (n.due > last && ts < last - DAY * .5) n.due = last;
  return n;
}
// word questions answered on a day; undefined when a word part of that day was finished before rounds were counted
export const wordDay = (st, day) => Object.entries(st.days[day] || {}).some(([id, b]) => /^(k1|k2|kal)(~|$)/.test(id) && b.done && b.min && !st.tur[day]?.b[id]) ? undefined : st.tur[day]?.n || 0;
// where a word stands: "ogrendin" needs right answers on different days, because box 3 cannot be reached in one
export const wordState = c => !c ? 'yeni' : c.known ? 'biliyordun' : c.box >= 3 ? 'ogrendin' : 'ogreniyor';

// ---------- topics: read, test, come back ----------
const TSTEPS = [1, 2, 4, 7]; export const PASS = .8;
export function gradeTopic(t, d, ts, examDate) {
  const n = { tries: 0, best: 0, box: 0, days: [], ...t }, r = d.right / d.n, k = startOfDay(ts), ok = r >= PASS;
  n.tries++; n.last = ts; n.first ??= ts; if (d.skip) n.skip = 1; /* passed without reading */ n.score = r; n.best = Math.max(n.best, r); n.miss = d.miss || [];
  if (!ok) n.box = 0; else if (!n.days.includes(k)) { n.days = [...n.days, k]; n.box = Math.min(TSTEPS.length, n.box + 1); }
  n.due = k + DAY * (ok ? TSTEPS[Math.max(0, n.box - 1)] + 1 : 1);
  if (examDate && n.due > +new Date(examDate + 'T00:00') - DAY) n.due = Infinity; // nothing new the day before the exam
  return n;
}
// "I know this": six questions, typed answers and corrections before choices, so that luck helps as little as possible
export function pickQuick(t) {
  const by = k => t.test.map((q, i) => ['t' + i, q]).filter(([, q]) => q.t === k), l = ['write', 'err', 'mc'].map(by), out = []; // two of each kind while they last
  for (let i = 0; out.length < 6 && i < t.test.length; i++) for (const x of l) if (x[i] && out.length < 6) out.push(x[i]); return out;
}
// a topic counts as studied when all of its stations are done or its test was taken
export const learned = (st, t) => ['gor', ...t.st.map((_, i) => i + 1)].every(k => st.ders[t.id]?.[k]);
export const studied = (st, t) => !!st.topics[t.id] || learned(st, t);
// a grammar question is asked only after its topics were studied; after a level test also where the learner has shown the skill
export function fair(st, topics, soon = []) {
  const ok = new Set([...topics.filter(t => studied(st, t)).map(t => t.id), ...soon]), measured = st.profile.path !== 'sifir';
  return i => i.sec !== 'gramer' || !i.top || i.top.every(id => ok.has(id)) || measured && (st.skills[i.skill]?.p ?? 0) >= .7;
}
export const topicState = (t, read, begun) => !t ? read ? 'okundu' : begun ? 'basladi' : 'yeni' : t.score < PASS ? 'calisiliyor' : t.days.length >= 2 ? 'oturdu' : 'iyi';
export const dueTopics = (st, now) => Object.entries(st.topics).filter(([, t]) => t.due <= now).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);

export const dueCards = (st, now) => Object.entries(st.cards).filter(([, c]) => c.due <= now).sort((a, b) => a[1].due - b[1].due).map(([w]) => w);
export const dueErrors = (st, now) => Object.entries(st.items).filter(([, i]) => i.box !== undefined && i.due <= now).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);

// ---------- what to work on ----------
export function priorities(st, now) {
  return SECTIONS.map(s => { const e = sectionEstimate(st, s.id, now); return { id: s.id, lost: s.n * (1 - e.t), t: e.t, n: e.n }; }).sort((a, b) => b.lost - a.lost);
}
// the exam-length questions of a lesson come first in the days right after it
export const lately = (st, now) => i => { const t = i.les && st.topics[i.les]; return !t ? 0 : now - (t.first ?? 0) < 3 * DAY ? 1 : .3; };
export function pickItems(bank, st, { sec, skill, n, seed = 1, allowSeen = false, easy = false, only, lift = () => 0 }) {
  const pool = bank.filter(i => (!only || only(i)) && (!sec || i.sec === sec) && (!skill || [].concat(skill).includes(i.skill)) && (allowSeen || !st.items[i.id]));
  const weak = i => { const s = st.skills[i.skill]; return (s ? 1 - s.p : .7) + (easy ? (3 - (i.lvl || 3)) * .25 : 0); };
  if (sec && !skill && pool.some(i => i.pass)) { // questions on one passage are always taken together
    const g = new Map(); for (const i of pool) g.has(i.pass) ? g.get(i.pass).push(i) : g.set(i.pass, [i]);
    const out = []; for (const a of [...g.values()].map(a => ({ a, k: a.reduce((x, i) => x + weak(i), 0) / a.length + rnd(hash(a[0].pass) + seed) * .5 })).sort((x, y) => y.k - x.k).map(x => x.a)) { if (out.length && out.length + a.length > n + 1) break; out.push(...a); }
    return out;
  }
  return pool.map(i => ({ i, k: weak(i) + lift(i) + rnd(hash(i.id) + seed) * .5 })).sort((a, b) => b.k - a.k).slice(0, n).map(x => x.i);
}
// ---------- the cold set: mixed, timed questions the day after, with a twin for each open mistake ----------
const single = (pool, st, seed, { easy = false, fresh } = {}) => { // one question: weak and unsettled skills first, on a text that was not read before
  const read = fresh && new Set(fresh.filter(i => i.pass && st.items[i.id]).map(i => i.pass)), k = i => { const s = st.skills[i.skill], u = skillStatus(s); return (s ? 1 - s.p : .7) + (u === 'belirsiz' || u === 'muhtemel' ? .2 : 0) + (easy ? (3 - (i.lvl || 3)) * .25 : 0) + (read && i.pass && !read.has(i.pass) ? .4 : 0) + rnd(hash(i.id) + seed) * .5; };
  return pool.map(i => [k(i), i]).sort((a, b) => b[0] - a[0])[0]?.[1];
};
export function twins(items, st, now, { max, seed = 1, only = () => true, used = new Set() }) {
  const by = new Map(items.map(i => [i.id, i])), bank = items.filter(i => i.set === 'bank' && !st.items[i.id] && only(i)), out = [], n = {};
  const weight = a => (a.ok ? a.conf === GUESS ? 1.5 : 1 : a.conf === SURE ? 3 : 2) + (now - (a.met || a.last) < 2.5 * DAY ? 2 : 0); // yesterday's mistakes first, those made with confidence before the others
  for (const id of dueErrors(st, now).sort((a, b) => weight(st.items[b]) - weight(st.items[a]) || st.items[b].last - st.items[a].last)) {
    if (out.length >= max) break; const q = by.get(id); if (!q || !only(q)) continue; if ((n[q.skill] || 0) >= 2 || q.sec === 'okuma' && n.okuma) continue;
    const t = single(bank.filter(i => i.skill === q.skill && !used.has(i.id)), st, seed) || q; used.add(t.id); out.push([t.id, id]); n[q.skill] = (n[q.skill] || 0) + 1; if (q.sec === 'okuma') n.okuma = 1;
  }
  return out;
}
export function coldSet(items, st, now, { n, max, secs, seed = 1, only = () => true, easy }) {
  const used = new Set(), T = twins(items, st, now, { max, seed, only, used }), bank = items.filter(i => i.set === 'bank'), pool = s => bank.filter(i => i.sec === s && !st.items[i.id] && !used.has(i.id) && only(i));
  const last = s => { const e = st.sections[s]?.ev.at(-1); return e ? Math.min(4, (now - e.ts) / DAY) : 4; }, lost = Object.fromEntries(priorities(st, now).map(x => [x.id, x.lost])), order = secs.map(s => [s, lost[s] * (1 + last(s))]).sort((a, b) => b[1] - a[1]).map(x => x[0]), out = [];
  for (let turn = 0; out.length < n && turn < 2; turn++) for (const s of order) { if (out.length >= n || turn && s === 'okuma') continue; const q = single(pool(s), st, seed, { easy, fresh: bank }); if (q) { used.add(q.id); out.push([q.id]); } } // one of every type before any type comes twice
  return shuffle([...out, ...T], seed);
}
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const rnd = a => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function shuffle(arr, seed) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(seed + i * 7919) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
