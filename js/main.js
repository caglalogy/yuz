import { $, esc, rich, md, fmt, mmss, toast, dayKey, trDate, quiet, canSpeak } from './ui.js';
import * as E from './engine.js';
import * as store from './store.js';
import * as run from './run.js';
import { dayPlan, phaseOf, planKey, teachOrder, needQueue, METHOD } from './plan.js';
import * as topics from './topics.js';
import * as ders from './ders.js';
import * as words from './words.js';
import * as metin from './metin.js';
import * as play from './play.js';
import * as gloss from './gloss.js';
import * as kalip from './kalip.js';
import * as tags from './tags.js';
import * as gun from './gun.js';
import * as odul from './odul.js';

let C, st = E.newState(), events = [];
const view = $('#view'), today = () => dayKey();
const BIL = { biliyor: 'Kanıtlandı', muhtemel: 'Muhtemelen biliyorsun', belirsiz: 'Kesin değil', bilmiyor: 'Eksik', olculmedi: 'Ölçülmedi' };

// ---------- content ----------
async function loadContent() {
  const names = ['items', 'passages', 'words', 'vocab', 'skills', 'lessons', 'mocks', 'method', 'topics', 'feed', 'kalip', 'metin'];
  const got = await Promise.all(names.map(n => fetch('data/' + n + '.json').then(r => { if (!r.ok) throw new Error(n); return r.json(); })));
  C = Object.fromEntries(names.map((n, i) => [n, got[i]]));
  C.groups = C.topics.groups; C.tur = C.topics.types || []; C.topics = C.topics.list; C.every = [...C.tur, ...C.topics]; C.byId = Object.fromEntries(C.items.map(i => [i.id, i])); C.deck = C.words; C.base = Object.fromEntries(C.words.map(w => [w.w, w]));
  C.bank = C.items.filter(i => i.set === 'bank');
  C.diag = [1, 2, 3, 4, 5].map(n => C.items.filter(i => i.set === 'diag' && i.ses === n));
}
async function reload() { events = await store.allEvents(); st = E.reduce(events); own(); }
// words the learner met in a text and added, when the deck does not have them, become cards of their own
function own() { if (!C) return; C.words = [...C.deck, ...Object.entries(st.added).filter(([w, a]) => a.c && !C.base[w]).map(([w, a]) => ({ syn: [], ...a.c, w, own: 1 }))]; C.W = Object.fromEntries(C.words.map(w => [w.w, w])); }
async function rec(kind, data) { const e = await store.add(kind, data); events.push(e); E.applyEvent(st, e); if (kind === 'add') own(); return e; }
const record = a => { rec('ans', a).catch(() => toast('Kaydedilemedi. Depolama alanını kontrol et.')); };

// ---------- actions the plan and the menus can start ----------
const opened = new Set(); // links that count as done only after the learner comes back and says so
const tap = (el, out, pass) => gloss.attach({ el, out, pass, C, st, rec });
const seedNow = () => E.hash(today() + st.answered);
function startItems(items, { ctx = 'drill', feedback = true, total, offset, after, seed = 11, ...more } = {}) {
  if (!items.length) { toast('Bu bölümde yeni soru kalmadı.'); after?.(false); return; }
  // questions that share a passage stay together
  const g = new Map(); for (const i of items) { const k = i.pass || i.id; g.has(k) ? g.get(k).push(i) : g.set(k, [i]); }
  // a set that is long enough ends with a page: what was earned, what is still open
  const { report, ...rest } = more, S = new Set(items.map(i => i.sec)), K = new Set(items.map(i => i.skill)), title = report || (ctx === 'review' ? 'Yanlışlarım' : K.size === 1 ? C.skills[items[0].skill].name : S.size === 1 ? E.SEC[items[0].sec].name : 'Soru seti'), before = st.closed.length;
  const result = !feedback || !report && items.length < 3 ? undefined : (res, purse) => { const j = odul.judge(res); rec('set', { n: j.n, ok: j.ok, said: j.said, sure: j.sure, clean: +j.clean, full: +j.full, t: title }); return odul.setView({ res, title, closed: st.closed.slice(before), st, C, purse, ...(ctx === 'review' ? { again: true, twin: Object.fromEntries(items.map(i => [i.id, i.id])) } : { twin: more.twin }) }); };
  run.questions({ items: [...g.values()].flatMap(a => a.sort((x, y) => (x.k || 0) - (y.k || 0))), passages: C.passages, feedback, ctx, seed, record, hint, often, tap, why: (item, r) => rec('why', { item, r }), total, offset, ...rest, result, done: (res, full) => { render(); if (res.length && !(result && full)) summary(res, full, after); else after?.(full); } });
}
function summary(res, full, after) {
  const ok = res.filter(r => r.ok).length, solid = res.filter(r => r.ok && r.conf === 2).length, lucky = ok - solid, sure = res.filter(r => r.conf === 2).length;
  toast(`${res.length} soru: ${solid} sağlam doğru${lucky ? `, ${lucky} emin olmadan doğru` : ''}, ${res.length - ok} yanlış.`); after?.(full);
}
// after a mistake the short card of the topic is one tap away, without leaving the questions
const hint = q => { const m = [C.tur.find(t => t.sec === q.sec), C.tur.find(t => t.id === METHOD[q.sec])].find(t => t && E.studied(st, t)); if (m) return `<details class="hint"><summary>Yöntemi hatırla: ${esc(m.title)}</summary><ul>${m.pocket.map(x => `<li>${md(x)}</li>`).join('')}</ul></details>`; const t = C.topics.find(t => t.id === q.top?.[0]) || C.topics.find(t => t.skills[0] === q.skill && t.level === 1) || C.topics.find(t => t.skills[0] === q.skill); return t && q.sec === 'gramer' ? `<details class="hint"><summary>Konuyu hatırla: ${esc(t.title)}</summary><ul>${t.pocket.map(x => `<li>${md(x)}</li>`).join('')}</ul></details>` : ''; };
// how often the fault of this option was among the last mistakes, this one included, and where it is taught
const often = (q, o) => { const g = tags.tally(events, C.byId).find(g => g.id === tags.groupOf(q).id), c = tags.codes(q, o)[0]; return { n: g.top.find(x => x[0] === c)?.[1] || 0, of: g.n, at: stop(g.by[c][1]) }; };
const stop = at => { const [id, k] = at.split('-'), t = C.tur.find(t => t.id === id); return `${esc(t.title)}, ${k}. durak`; };
const studyWords = l => { const t = Date.now(), ok = new Set(l.filter(w => !st.cards[w] || st.cards[w].due <= t)); // answering early proves little, so only a mistake counts then
  run.cards({ ...tour(), queue: l.filter(w => st.cards[w]), fresh: l.filter(w => !st.cards[w]), maxMiss: 99, early: w => !ok.has(w), record: (w, g) => { if (!g) ok.add(w); if (ok.has(w)) rec('card', { w, g }); } }); }; // once missed, its two right answers count like any other
// what every round of cards shares. b: the part of today's plan it belongs to; need: how many questions make that part count as done, over all sittings of the day
function tour(b, need = 0) {
  const t0 = Date.now(), day = today(), id = b?.id, had = { n: 0, min: 0, ...(id && st.tur[day]?.b[id]) }; let kept; // a round that runs past midnight belongs to the day it began
  return {
    words: C.W, boxes: w => st.cards[w]?.box, record: (w, g) => rec('card', { w, g }), owe: n => id && !b.done ? Math.max(0, need - had.n - n) : 0,
    end({ n, k, whole }) {
      if (!n) return {}; const min = Math.round((Date.now() - t0) / 6e4), before = E.wordDay(st, day), done = id && (whole || had.n + n >= need);
      kept = Promise.all([rec('tur', { day, n, k, min, ...(id && { b: id }) }), done && rec('block', { day, id, done: true, min: had.min + min })]);
      return { day: before === undefined ? 0 : before + n, back: daysLeft() > 1 };
    },
    done({ n, k, paged, noun }) { Promise.resolve(kept).finally(render); if (n && !paged) toast(k ? `${n} soruda ${k} ${noun} tamam.` : `${n} soru çözdün.`); },
  };
}
const zero = () => st.profile.path === 'sifir';
// what to study next: topics waiting for their return test, then lessons already begun, then the order of the plan
const nextTopics = () => { const due = E.dueTopics(st, Date.now()).filter(id => C.topics.some(t => t.id === id)), q = (zero() ? teachOrder(C) : needQueue(st, C)).filter(t => !st.topics[t.id] && !due.includes(t.id)); return [...due.map(id => C.topics.find(t => t.id === id)).filter(Boolean), ...q.filter(t => st.ders[t.id]), ...q.filter(t => !st.ders[t.id])].slice(0, 3); };
// questions about a topic that was never studied wait for its lesson; in the last days they come anyway
const errorsNow = () => { const ok = daysLeft() <= 4 ? () => true : E.fair(st, C.topics); return E.dueErrors(st, Date.now()).filter(i => C.byId[i] && ok(C.byId[i])); };
// parts of a lesson close their own line in today's plan; without a redraw, because the learner may still be reading the page
const settle = id => { const l = dayPlan(ctxAll()).blocks.filter(b => (b.topic === id || b.metin === id) && b.done && !st.days[today()]?.[b.id]?.done); for (const b of l) rec('block', { day: today(), id: b.id, done: true, min: b.min }); return l.length; };
const examBlock = () => dayPlan(ctxAll()).blocks.find(b => b.id === 'deneme' && !b.done)?.id; // an exam opened from Çalış also ends the exam of today's plan
const blockDone = id => (min) => rec('block', { day: today(), id, done: true, min }).then(render);
export const actions = {
  diag(n) { const all = C.diag[n - 1], left = all.filter(i => !st.items[i.id]); startItems(left, { ctx: 'diag', feedback: false, total: all.length, offset: all.length - left.length }); },
  vocab() { run.vocabCheck({ list: E.shuffle([...C.vocab.real.map(w => ({ ...w, real: 1 })), ...C.vocab.fake.map(w => ({ w }))], 7), done: yes => { if (!yes) return; const S = new Set(yes), r = E.vocabScore(C.vocab.real.length, C.vocab.real.filter(x => S.has(x.w)).length, C.vocab.fake.length, C.vocab.fake.filter(w => S.has(w)).length); const bands = {}; for (const x of C.vocab.real) { const b = bands[x.lvl] ||= [0, 0]; b[1]++; if (S.has(x.w)) b[0]++; } rec('vocab', { ...r, bands, no: C.vocab.real.filter(x => !S.has(x.w)).map(x => x.w) }).then(render); } }); },
  verify(b) { startItems(verifyQueue().slice(0, 24), { ctx: 'verify', feedback: false, after: b && blockDone(b.id) }); },
  cards(b) {
    const q = cardQueue(), due = q.due, last = daysLeft() <= 1, cap = b?.fresh || (b ? last ? 0 : Math.min(10, q.added.length) : 30), fresh = b && !b.fresh ? q.added : q.fresh; /* words the learner chose still come when nothing else new does */ if (!due.length && !(cap && fresh.length)) { toast('Şu an tekrar edilecek kelime yok.'); if (b?.id) blockDone(b.id)(0); return; }
    const some = due.slice(0, 220); run.cards({ ...tour(b, 40), queue: some, fresh: cap ? fresh.slice(0, cap * 3) : [], maxMiss: cap || 0 });
  },
  patterns(b) {
    const { due, fresh } = kalip.queue(C, st, Date.now()), cap = b?.fresh ?? 15; if (!due.length && !fresh.length) { toast('Bugün için kalıp kalmadı.'); if (b?.id) blockDone(b.id)(0); return; }
    run.cards({ ...tour(b, 12), queue: due.slice(0, 60), fresh: fresh.slice(0, cap * 2), maxMiss: cap });
  },
  drill(b) { const only = b.fair ? E.fair(st, C.topics) : undefined, its = E.pickItems(C.bank, st, { sec: b.sec, skill: b.skill, n: b.n || 15, seed: seedNow(), easy: !!b.easy, only, lift: E.lately(st, Date.now()) }); if (b.fair && !its.length && !C.bank.some(i => i.sec === 'gramer' && st.items[i.id] && only(i))) { toast('Önce bugünün dersini çalış; sorular o konudan gelecek.'); return; } const more = its.length ? its : E.pickItems(C.bank, st, { sec: b.sec, skill: b.skill, n: b.n || 15, seed: seedNow(), allowSeen: true, only }); const t = Date.now(); startItems(more, { after: f => { if (f && b.id) blockDone(b.id)(Math.round((Date.now() - t) / 6e4)); } }); },
  // three questions as long as those of the exam, for one lesson; answered ones are asked again only when nothing new is left
  boy(id) { const all = C.bank.filter(q => q.les === id), left = all.filter(q => !st.items[q.id]), its = left.length ? left : all; startItems(its, { timed: true, report: 'Sınav boyunda: ' + C.topics.find(t => t.id === id).title, total: all.length, offset: all.length - its.length }); },
  // the day after: mixed, timed, and a twin for every open mistake. What was answered before a break is not asked again
  cold(b) {
    const its = [], twin = {}; for (const [id, m] of b.items) { const q = C.byId[id], a = st.items[id]; if (!q || a && (m !== id || a.last >= b.at)) continue; its.push(q); if (m) twin[id] = m; }
    if (!its.length) { toast('Bugünkü soğuk set tamam.'); blockDone(b.id)(0); return; } const t = Date.now();
    startItems(its, { ctx: 'cold', seed: E.hash(today()), timed: true, twin, report: 'Soğuk set', total: b.items.length, offset: b.items.length - its.length, after: f => { if (f) blockDone(b.id)(Math.round((Date.now() - t) / 6e4)); } });
  },
  errors(b) { const ids = errorsNow().slice(0, 25); if (!ids.length) { toast('Bugün tekrar edilecek yanlış yok.'); if (b?.id) blockDone(b.id)(0); return; } startItems(ids.map(i => C.byId[i]), { ctx: 'review', after: f => f && b?.id && blockDone(b.id)(20) }); },
  lesson(b) { const les = C.lessons.find(l => l.id === b.les); run.lesson({ les, done: end => { if (end) { rec('lesson', { id: les.id }); if (les.sec || les.skill) toast('Şimdi aynı konudan sorular çöz.'); if (b.id) blockDone(b.id)(les.min); } render(); } }); },
  mock(b) { const m = C.mocks.find(x => x.id === b.mock); run.sheet({ mock: m, done: d => { if (d) { const bid = b.id || examBlock(), r = E.mockResult({ answers: d.a, marks: d.m }, m.key); rec('mock', { mock: m.id, answers: d.a, marks: d.m, ms: d.used, right: r.right, by: r.by }).then(() => { store.prefs.set('yuz.sheet.' + m.id, null); if (bid) blockDone(bid)(Math.round(d.used / 6e4)); location.hash = '#deneme-' + m.id; render(); }); } else render(); } }); },
  prova(b) {
    const its = E.examItems(C.items, b.set); if (st.mocks.some(m => m.mock === b.set)) return location.hash = '#deneme-' + b.set;
    run.exam({ id: b.set, items: its, passages: C.passages, minutes: E.isHalf(b.set) ? 90 : 180, done: async d => {
      if (!d) return render(); const bid = b.id || examBlock(); let right = 0, rw = 0, wr = 0, blank = 0; const order = {};
      for (const q of its) { const o = d.a[q.id], ok = o === q.ans, f = d.f[q.id]; order[q.n] = o ?? -1; if (o === undefined) blank++; if (ok) right++; if (f !== undefined && o !== undefined && f !== o) { if (f === q.ans) rw++; if (ok) wr++; } await rec('ans', { item: q.id, skill: q.skill, sec: q.sec, ok, conf: o === undefined ? 0 : d.m.includes(q.id) ? 1 : 2, ms: Math.min(d.t[q.id] || 0, 6e5), choice: o ?? -1, ctx: 'prova', words: 0 }); }
      await rec('mock', { mock: b.set, right, blank, rw, wr, ms: d.used, order, marks: its.filter(q => d.m.includes(q.id)).map(q => q.n) }); store.prefs.set('yuz.exam.' + b.set, null); if (bid) await blockDone(bid)(Math.round(d.used / 6e4)); location.hash = '#deneme-' + b.set; render();
    } });
  },
  link(b) { if (b.twice && !opened.has(b.id)) { opened.add(b.id); open(b.url, '_blank', 'noopener'); toast('Bitirince bu satıra bir kez daha dokun.'); return; } if (!b.twice) open(b.url, '_blank', 'noopener'); blockDone(b.id)(b.min); },
  tick(b) { blockDone(b.id)(b.min); },
  go(b) { location.hash = b.hash; },
  topic(b) { const t = C.every.find(t => t.id === b.topic), k = ders.upcoming(st, t); settle(t.id); location.hash = st.ders[t.id] && k && k !== 'test' ? `#ders-${t.id}-${k}` : '#konu-' + t.id; },
  metin(b) { location.hash = '#metin-' + b.metin; },
  // the questions of a text: the first four share one clock, because the reading itself takes most of it
  solveText(m, k) { const all = m[k].map(id => C.byId[id]), left = all.filter(q => !st.items[q.id]); startItems(left, { ctx: 'cold', timed: k === 'coz' ? 'all' : true, report: k === 'coz' ? m.title : 'Başka cümlede tanı', total: all.length, offset: all.length - left.length, after: () => { if (settle(m.id)) toast('Bugünkü planında bu bölüm tamam.'); render(); scrollTo(0, 0); } }); },
  testTopics(ids, b, quick) { const l = ids.map(i => C.every.find(t => t.id === i)).filter(Boolean); if (!l.length) { toast('Şu an tekrar edilecek konu yok.'); if (b?.id) blockDone(b.id)(0); return; } const t = Date.now(); topics.test({ topics: l, st, quick, all: C.every, record: d => rec('topic', d), more: l.length === 1 && C.bank.some(q => q.les === l[0].id && !st.items[q.id]), done: (end, ok, on) => { if (!end) return; if (quick && !ok) { store.prefs.set('yuz.bil.' + ids[0], 1); render(); scrollTo(0, 0); return; } const min = Math.max(1, Math.round((Date.now() - t) / 6e4)), open = ids.map(settle).some(Boolean); if (b?.id) blockDone(b.id)(min); else if (open) toast('Bugünkü planında bu ders tamam.'); render(); scrollTo(0, 0); if (on) actions.boy(l[0].id); } }); },
  topicReview(b) { actions.testTopics(E.dueTopics(st, Date.now()).slice(0, 3), b); },
  feed() { play.feed({ C, st, rec: (k, d) => { rec(k, d).catch(() => { }); }, topic: id => { location.hash = '#konu-' + id; }, plan: () => dayPlan(ctxAll()).blocks.find(b => !b.done && b.min), done: render }); },
  match(mode) { play.match({ C, st, mode, done: r => { if (r) rec('match', r); render(); } }); },
};
function cardQueue() {
  const yes = new Set(st.vocab.no ? C.vocab.real.map(x => x.w).filter(w => !st.vocab.no.includes(w)) : []);
  const added = Object.entries(st.added).filter(([w]) => C.W[w] && !st.cards[w]).sort((a, b) => a[1].ts - b[1].ts).map(x => x[0]), mine = new Set(added);
  const nw = C.words.filter(w => !st.cards[w.w] && !mine.has(w.w) && (!w.g || st.feed.words[w.w])).map(w => w.w); // patterns wait for their own round
  // words claimed as known in the check come last, but are still tested
  if (zero()) nw.sort((a, b) => (C.W[a].lvl || 2) - (C.W[b].lvl || 2)); // from scratch: easy words first, the more useful ones first among them
  const sh = nw.filter(w => st.feed.words[w]), rest = nw.filter(w => !st.feed.words[w]); // words missed in a game are taught first
  return { due: E.dueCards(st, Date.now()).filter(w => C.W[w]), added, fresh: [...added, ...sh, ...rest.filter(w => !yes.has(w)), ...rest.filter(w => yes.has(w))] };
}
// after the level test: every skill that is still uncertain gets fresh questions until it is settled
function verifyQueue() {
  const only = E.fair(st, C.topics), out = []; for (const [id] of Object.entries(C.skills)) { const s = st.skills[id]; if (!s) continue; const k = E.skillStatus(s); if (k !== 'belirsiz' && k !== 'muhtemel') continue; if (k === 'muhtemel' && s.last > E.startOfDay(Date.now())) continue; out.push(...E.pickItems(C.bank, st, { skill: id, n: k === 'muhtemel' ? 1 : 2, seed: 3, only }).map(i => [i, (1 - s.p) * (i.f ?? 1)])); } return out.sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
const daysLeft = () => Math.round((new Date(st.profile.examDate + 'T12:00') - new Date(today() + 'T12:00')) / E.DAY);
const diagLeft = () => C.diag.map((d, i) => ({ n: i + 1, left: d.filter(x => !st.items[x.id]).length, all: d.length }));
const ctxAll = () => ({ st, C, now: Date.now(), today: today(), diagLeft: diagLeft(), verifyLeft: verifyQueue().length, due: E.dueCards(st, Date.now()).length, errors: errorsNow().length, topicsDue: E.dueTopics(st, Date.now()).length });

// ---------- screens ----------
function bubbles(sc) {
  let h = ''; for (const s of E.SECTIONS) { const e = sc.by[s.id], solid = Math.round(s.n * e.solid), mid = Math.round(s.n * e.t); for (let k = 0; k < s.n; k++) h += `<i class="${e.n < 3 ? '' : k < solid ? 'y' : k < mid ? 'm' : ''}" title="${esc(s.name)} ${s.from + k}">${s.from + k}</i>`; } return h;
}
const row = (b, i, next) => `<button class="row ${b.done ? 'done' : ''} ${next ? 'next' : ''}" data-b="${i}"><span class="o">${b.done ? '✓' : i + 1}</span><span class="t">${esc(b.title)}</span><span class="n">${b.min ? b.min + ' dk' : ''}</span><span class="s">${esc(b.sub)}</span></button>`;
// the 80 questions of the exam as they stand today
const scoreSheet = () => { const sc = E.scoreEstimate(st); return `<div class="sheet"><div class="score">${sc.ready ? `<b>${fmt(sc.mid)}</b><p><strong>Bugün girsen beklenen puanın.</strong><br>Büyük ihtimalle ${fmt(sc.low)} ile ${fmt(sc.high)} arası.${zero() && !st.mocks.length ? ' Alıştırmalardan hesapladım; ilk denemede netleşir.' : ''}</p>` : `<b>?</b><p><strong>Puanını henüz bilmiyoruz.</strong><br>${zero() ? 'Soru çözdükçe burada gerçekçi bir tahmin belirecek.' : 'Seviye testini bitirince burada gerçekçi bir tahmin göreceksin.'}</p>`}</div>
    <div class="dots" role="img" aria-label="Sınavın 80 sorusu: ${sc.ready ? `beklenen ${Math.round(sc.correct)} doğru` : 'henüz ölçülmedi'}">${bubbles(sc)}</div><div class="key"><span><i class="y"></i>Sağlam</span><span><i class="m"></i>Kesin değil</span><span><i></i>${sc.ready ? 'Kazanılacak' : 'Ölçülmedi'}</span></div></div>`; };
const vow = () => { const R = gun.road(st, C, today()), left = daysLeft(); return odul.promise(st, R.full, Math.max(0, left - (R.coded ? 1 : 0))); }; // days that can still be finished, today included until it is coded
let seen = {}; // how many parts of the day were finished when the learner last saw the ring
const screens = {
  bugun() {
    const p = dayPlan(ctxAll()), left = daysLeft(), nx = p.blocks.findIndex(b => !b.done), tot = p.blocks.reduce((a, b) => a + b.min, 0);
    const kept = st.plans[planKey(today(), p.round)]; if (p.freeze && (!kept || (kept.path || '') !== (p.freeze.path || '') || (kept.v || 1) < p.freeze.v)) rec('plan', p.freeze);
    view.innerHTML = `<h1>${left > 0 ? `Sınava ${left} gün` : left === 0 ? 'Bugün sınav günü' : 'Sınav geçti'}</h1><p class="soft">${trDate(today())} · ${esc(phaseOf(left))}</p>
    ${gun.sheet({ st, C, p, left, today: today(), from: seen.day === today() + '~' + p.round ? seen.n : undefined, foot: odul.promiseLine(vow()) })}
    <section id="gun"><h2>${esc(p.title)}</h2>${p.next ? `<div class="note" style="margin-bottom:1.1rem"><p><strong>${p.round ? 'Bunu da bitirdin.' : 'Bugünü bitirdin.'}</strong> Burada bırakabilirsin. Devam etmek istersen sıradaki günün konularını ve sorularını şimdi aç; yarın kaldığın yerden sürer.${p.low === undefined ? '' : p.low ? ` <strong>Yeni soruların azaldı:</strong> ${p.low} tane kaldı. Her gün öne geçersen son günlerde çözdüğün sorular yeniden gelir.` : ' <strong>Yeni soru kalmadı:</strong> çözdüğün sorular yeniden gelecek.'}</p><p style="margin-top:.8rem"><button class="${st.gun[today()]?.kod ? 'go' : 'alt'}" id="nxd">Sıradaki güne geç</button></p></div>` : p.note ? `<p class="soft" style="margin:-.4rem 0 .9rem">${esc(p.note)}</p>` : ''}<div class="list">${p.blocks.map((b, i) => row(b, i, i === nx)).join('')}</div><p class="soft small" style="margin-top:.7rem">Toplam ${fmt(Math.round(tot / 6) / 10)} saat. Sırayla git; kaçırdığın blok yarına yığılmaz, plan kendini yeniden kurar.</p>${p.title === 'Seviye testi' ? '<p class="note" style="margin-top:1.2rem;max-width:40rem"><strong>Test çözmek istemiyor musun?</strong> Konuları, kelimeleri ve soru tiplerini baştan, sırayla öğrenerek de ilerleyebilirsin. <button class="text" id="sfr" style="display:block;padding-inline:0">Sıfırdan başla</button></p>' : ''}</section>`;
    if ($('#nxd')) $('#nxd').onclick = e => { e.target.disabled = true; rec('plan', dayPlan({ ...ctxAll(), round: p.round + 1 }).freeze).then(() => { render(); $('#gun').scrollIntoView(); }); };
    // a part that has just been finished: the learner sees its piece of the ring fill in
    const now = { day: today() + '~' + p.round, n: p.blocks.filter(b => b.done).length }, more = seen.day === now.day && now.n > seen.n; seen = now;
    const fresh = view.querySelectorAll('.seg.new'); if (fresh.length) requestAnimationFrame(() => requestAnimationFrame(() => fresh.forEach(x => x.classList.add('on')))); if (more) scrollTo({ top: 0, behavior: 'smooth' });
    const bub = $('#bub'); if (bub && !bub.disabled) { if (!st.gun[today()]) rec('gun', { day: today() }); gun.hold(bub, coded, () => toast('Bir saniye basılı tut.')); }
    if ($('#nxb')) $('#nxb').onclick = () => { const b = p.blocks[nx]; actions[b.go](b.arg ?? b); };
    if ($('#sfr')) $('#sfr').onclick = () => rec('profile', { path: 'sifir' }).then(() => { toast('Artık sıfırdan ilerliyorsun. Hesap sayfasından geri dönebilirsin.'); render(); scrollTo(0, 0); });
    view.querySelectorAll('[data-b]').forEach(e => e.onclick = () => { const b = p.blocks[+e.dataset.b]; actions[b.go](b.arg ?? b); });
  },
  calis() {
    const pr = Object.fromEntries(E.priorities(st, Date.now()).map(x => [x.id, x])), c = ctxAll(), L = C.lessons, wc = words.counts(C, st, Date.now()), kq = kalip.queue(C, st, Date.now()), only = E.fair(st, C.topics), fair = C.bank.filter(i => i.sec === 'gramer' && !st.items[i.id] && only(i)).length >= 5; // enough new questions from lessons already taken
    view.innerHTML = `<h1>Çalış</h1><p class="soft">Plan dışında çalışmak istediğinde.</p>
    <section><h2>Ders çalış</h2><div class="list grid"><a class="row" href="#konular"><span class="o">${C.topics.length}</span><span class="t">Konular</span><span class="n">${c.topicsDue ? c.topicsDue + ' tekrar' : ''}</span><span class="s">Her konu baştan sona bir ders: metin, etkinlik, sınav sorusu ve test. ${odul.sealed(st, C)} mührün dolu.</span></a><a class="row" href="#metinler"><span class="o">${C.metin.length}</span><span class="t">Günün metni</span><span class="n"></span><span class="s">Önce süreyle çöz, sonra cümle cümle aç. ${metin.doneTexts(st, C)} metin bitti.</span></a><a class="row" href="#kelimeler"><span class="o">A</span><span class="t">Kelimelerin</span><span class="n">${wc.tekrar ? wc.tekrar + ' tekrar' : ''}</span><span class="s">${wc.ogrendin} öğrendin, ${wc.ogreniyor} öğreniyorsun, ${wc.yeni} yeni. Hepsini gör, ara, çalış.</span></a><a class="row" href="#kaliplar"><span class="o">+</span><span class="t">Öbek fiiller ve kelime eşleri</span><span class="n">${kq.due.length ? kq.due.length + ' tekrar' : ''}</span><span class="s"><span lang="en">rule out, pose a threat</span>: ${kq.all.length} kalıp, gruplar halinde. ${kq.all.length - kq.fresh.length} tanesine başladın.</span></a></div></section>
    <section><h2>Her gün</h2><div class="list grid"><button class="row" data-a="cards"><span class="o">K</span><span class="t">Kelime kartları</span><span class="n">${c.due || ''}</span><span class="s">${c.due ? c.due + ' kart tekrar bekliyor' : 'Yeni kelime öğren'}. ${Object.keys(st.cards).length} / ${C.words.length} kelimeye başladın.</span></button><button class="row" data-a="errors"><span class="o">Y</span><span class="t">Yanlışlarım</span><span class="n">${c.errors || ''}</span><span class="s">Yanlışlar ve emin olmadan yaptığın doğrular burada döner.</span></button></div></section>
    <section><h2>Soru tipleri</h2><div class="list grid">${E.SECTIONS.map(s => { const n = C.bank.filter(i => i.sec === s.id), seen = n.filter(i => st.items[i.id]).length, l = L.find(x => x.sec === s.id && x.kind === 'tip'), t = C.tur.find(x => x.sec === s.id); return `<div class="row" style="cursor:default"><span class="o">${s.n}</span><span class="t">${esc(s.name)}</span><span class="n">${seen}/${n.length}</span><span class="s">Sınavda ${s.n} soru${pr[s.id].n >= 3 ? ` · şu an yaklaşık ${Math.round(pr[s.id].t * s.n)} doğru` : ''}${s.id === 'gramer' && fair ? ' · sorular çalıştığın konulardan' : ''}<br>${t ? `<a class="text" href="#konu-${t.id}">Derse git</a> ` : ''}${l ? `<button class="text" data-l="${l.id}">${st.lessons[l.id] ? 'Taktiği tekrar izle' : 'Taktiği izle'}</button> ` : ''}<button class="text" data-d="${s.id}">Soru çöz</button></span></div>`; }).join('')}</div></section>
    <section><h2>Sesli dersler</h2><div class="list grid">${[...L.filter(l => l.kind === 'tip' && !l.sec), ...L.filter(l => l.kind !== 'tip')].map(l => `<button class="row ${st.lessons[l.id] ? 'done' : ''}" data-l="${l.id}"><span class="o">${st.lessons[l.id] ? '✓' : '▸'}</span><span class="t">${esc(l.title)}</span><span class="n">${l.min} dk</span><span class="s">${esc(l.sub || '')}</span></button>`).join('')}</div></section>
    <section><h2>Denemeler</h2><div class="list">${(st.profile.booklets ? C.mocks : []).map(m => { const d = st.mocks.findLast(x => x.mock === m.id); return `<button class="row ${d ? 'done' : ''}" data-m="${m.id}"><span class="o">${d ? '✓' : '80'}</span><span class="t">${esc(m.name)}</span><span class="n">${d ? fmt(d.right * 1.25) : '180 dk'}</span><span class="s">${esc(d ? 'Sonucu ve çözüm notlarını gör' : m.sub)}</span></button>`; }).join('')}${provas().flatMap(([s]) => s === E.WHOLE && split() ? E.HALVES : [s]).map(s => { const d = st.mocks.findLast(x => x.mock === s), h = E.isHalf(s); return `<button class="row ${d ? 'done' : ''}" data-p="${s}"><span class="o">${d ? '✓' : h ? '40' : '80'}</span><span class="t">${examName(s)}</span><span class="n">${d ? h ? `${d.right}/40` : fmt(d.right * 1.25) : h ? '90 dk' : '180 dk'}</span><span class="s">${d ? 'Sonucu ve açıklamaları gör' : h ? 'Sınavın her bölümünden soru var. İkisi birlikte bir tam deneme eder.' : 'Gerçek e-YDS ekranına benzer düzen. Kitapçık gerekmez.'}</span></button>`; }).join('')}</div></section>`;
    const on = (k, f) => view.querySelectorAll(`[data-${k}]`).forEach(e => e.onclick = () => f(e.dataset[k]));
    on('a', a => actions[a]()); on('l', les => actions.lesson({ les })); on('d', sec => actions.drill({ sec, n: 15, fair: sec === 'gramer' && fair })); on('p', set => actions.prova({ set }));
    on('m', m => st.mocks.some(x => x.mock === m) ? location.hash = '#deneme-' + m : actions.mock({ mock: m }));
  },
  konular() { topics.library(view, { C, st, now: Date.now(), suggest: nextTopics() }); },
  konu(id) { ders.home(view, id, { C, st, start: ids => actions.testTopics(ids), quick: id => actions.testTopics([id], null, true), lesson: les => actions.lesson({ les }), drill: b => actions.drill(b), boy: id => actions.boy(id) }); },
  ders(a) { ders.open(view, a, { C, st, rec, tap, start: ids => actions.testTopics(ids), finished: t => { const sealed = E.learned(st, t) && !st.lessons['d:' + t.id]; if (sealed) rec('lesson', { id: 'd:' + t.id }); const l = [settle(t.id) && 'Bugünkü planında bu bölüm tamam.', sealed && 'Bu dersin mührü çizildi.'].filter(Boolean); if (l.length) toast(l.join(' ')); } }); },
  metinler() { metin.list(view, { C, st }); },
  metin(a) { const [id, k] = a.split('-'); k ? metin.work(view, id, { C, st, rec, tap, finished: id => { if (settle(id)) toast('Bugünkü planında bu bölüm tamam.'); } }) : metin.home(view, id, { C, st, solve: actions.solveText, review: ids => run.questions({ items: ids.map(i => C.byId[i]), passages: C.passages, seed: 11, tap, review: Object.fromEntries(ids.map(i => [i, st.items[i].choice])), done: () => render() }) }); },
  kaliplar() { kalip.screen(view, { C, st, now: Date.now(), round: () => actions.patterns(), study: studyWords }); },
  kelimeler() { words.screen(view, { C, st, now: Date.now(), study: studyWords }); },
  oyna() {
    const d = st.feed.days[E.startOfDay(Date.now())], due = cardQueue().due.length;
    view.innerHTML = `<h1>Oyna</h1><button class="hero" id="fe"><span class="disc" aria-hidden="true"></span><span class="h">Kaydır</span><span>Canın telefonda boş boş gezinmek isteyince bunu aç. Her kart birkaç saniye${due ? `, bekleyen ${due} kelimen de aralarında` : ''}.</span><b>Başla</b></button>
    <p class="soft small" style="margin-top:.8rem">${d ? `Bugün ${d.n} kart, ${d.right} doğru. ` : ''}${st.feed.best > 2 ? `En uzun serin ${st.feed.best}.` : ''}</p>
    <section><h2>Eşleştir</h2><p class="soft" style="margin:-.4rem 0 .9rem">Altı tur, her turda beş çift. Süre tutulur.</p><div class="list grid">${Object.entries(play.MODES).map(([k, [t, s]]) => `<button class="row" data-m="${k}"><span class="o">${{ es: '=', zit: '↔', tr: 'Tr', edat: 'to', kes: '+' }[k]}</span><span class="t">${t}</span><span class="n">${st.match[k]?.best ? mmss(st.match[k].best / 1000) : ''}</span><span class="s">${s}</span></button>`).join('')}</div></section>
    <p class="soft small" style="margin-top:1.6rem;max-width:40rem">Oyundaki doğrular seviyeni yükseltmez, çünkü iki şıkta şans payı büyük. Dört şıklı "Tekrar zamanı" kartları ise gerçek tekrar sayılır. Takıldığın kelimeler kart çalışmanda öne gelir.</p>`;
    $('#fe').onclick = () => actions.feed(); view.querySelectorAll('[data-m]').forEach(b => b.onclick = () => actions.match(b.dataset.m));
  },
  karne() {
    const sc = E.scoreEstimate(st), cf = st.conf, by = {}; for (const [id, s] of Object.entries(C.skills)) (by[s.sec] ||= []).push([id, s.name, E.skillStatus(st.skills[id])]);
    const all = Object.keys(C.skills), k = all.filter(i => E.skillStatus(st.skills[i]) === 'biliyor').length, mu = all.filter(i => E.skillStatus(st.skills[i]) === 'muhtemel').length, med = a => { a = [...a].sort((x, y) => x - y); return a[a.length >> 1]; };
    view.innerHTML = `<h1>${sc.ready ? `Beklenen puanın ${fmt(sc.mid)}` : 'Karne'}</h1><p class="soft">${sc.ready ? 'Şansla yaptığın doğrular bu tahmini yükseltmez.' : zero() ? 'Soru çözdükçe dolacak. Şimdiye kadar ölçülenler aşağıda.' : 'Seviye testi bitince dolacak. Şimdiye kadar ölçülenler aşağıda.'}</p>
    ${sc.ready ? `<div class="scale" role="img" aria-label="Beklenen ${sc.mid}, aralık ${sc.low}–${sc.high}"><i style="left:${sc.low}%;width:${sc.high - sc.low}%"></i><b style="left:${sc.mid}%"></b><em style="left:47.2%"></em><span style="left:0">0</span>${sc.low > 8 ? `<span style="left:${sc.low}%">${fmt(sc.low)}</span>` : ''}${sc.high < 92 ? `<span style="left:${sc.high}%">${fmt(sc.high)}</span>` : ''}<span style="left:100%">100</span></div><p class="soft small">İnce çizgi, ÖSYM'nin yayımladığı en son YDS ortalaması: 47 puan (2018 ilkbahar).</p>` : ''}
    <section class="facts"><div><b>${k}/${all.length}</b>beceri kanıtlandı${mu ? `, ${mu} tanesi muhtemel` : ''}</div><div><b>${cf.sure ? '%' + Math.round(100 * cf.sureRight / cf.sure) : '–'}</b>"Eminim" dediğinde doğru</div><div><b>${cf.unsureRight + cf.guessRight}</b>doğru, bilgi sayılmadı</div><div><b>${st.vocab.known !== undefined ? '%' + Math.round(st.vocab.known * 100) : '–'}</b>sınav kelimelerini tanıma</div></section>
    ${st.vocab.known !== undefined && !st.vocab.reliable ? '<p class="note" style="margin-top:1rem">Kelime taramasında uydurma kelimelerin dörtte birinden fazlasına "Biliyorum" dedin. Bu yüzden kelime sonucu güvenilir değil.</p>' : ''}
    <section><h2>Puan nerede?</h2><div class="list">${E.SECTIONS.map(s => { const e = sc.by[s.id], t = st.times[s.id]; return `<div class="row"><span class="o">${s.n}</span><span class="t">${esc(s.name)}</span><span class="n">${e.n >= 3 ? `${fmt(Math.round(e.t * s.n * 10) / 10)} / ${s.n}` : 'ölçülmedi'}</span><span class="s">${t?.length >= 3 ? `Soru başına ${Math.round(med(t) / 1000)} sn, hedef ${s.sec} sn` : `Hedef: soru başına ${s.sec} sn`}</span><span class="bar"><i style="width:${e.n >= 3 ? 100 * e.t : 0}%"></i></span></div>`; }).join('')}</div></section>
    ${reasons()}${traps()}<section><h2>Beceri haritası</h2><p class="soft small" style="margin-bottom:.8rem">"Kanıtlandı" demem için üç farklı soruda, iki ayrı günde, emin olarak doğru yapman gerekir. Şans yetmez.</p><div class="key" style="margin:0 0 1rem">${Object.entries(BIL).map(([c, t]) => `<b class="chip ${c}" style="font-weight:500">${t}</b>`).join('')}</div>${E.SECTIONS.filter(s => by[s.id]).map(s => `<h3 style="margin:1.1rem 0 .5rem">${esc(s.name)}</h3><div class="chips">${by[s.id].map(([id, n, c]) => `<button class="chip ${c}" data-s="${id}" title="${BIL[c]}">${esc(n)}</button>`).join('')}</div>`).join('')}</section>`;
    view.querySelectorAll('[data-s]').forEach(e => e.onclick = () => actions.drill({ skill: e.dataset.s, n: 10 }));
  },
  hesap() {
    const u = store.user(), p = st.profile, signed = !store.cloud || u;
    const box = (t, sub, body, id = '') => `<details><summary><span class="t">${t}</span><span class="s"${id && ` id="${id}"`}>${sub}</span></summary><div>${body}</div></details>`, learnt = words.counts(C, st, Date.now()).ogrendin;
    view.innerHTML = `<h1>${esc(p.name || u?.name || 'Hesap')}</h1>${signed ? '' : `<section>${authForm('up')}</section>`}${scoreSheet()}
    ${odul.seals(st, C)}${odul.totals(st, C, learnt, metin.doneTexts(st, C))}${odul.promiseView(vow())}
    <section><h2>Ayarlar</h2><div class="list ay">${box('Plan ayarların', `Sınav ${trDate(p.examDate, { day: 'numeric', month: 'long', year: 'numeric' })}, günde ${fmt(p.hours || 4)} saat`, `<form id="pf"><label>Adın<input id="pn" autocomplete="given-name" maxlength="40" value="${esc(p.name || '')}"></label><label>Sınav tarihin<input id="pd" type="date" required value="${esc(p.examDate)}"></label><label>Günde kaç saat?<select id="ph">${[1, 1.5, 2, 3, 4, 5, 6].map(h => `<option value="${h}" ${h === p.hours ? 'selected' : ''}>${fmt(h)} saat</option>`).join('')}</select></label>${ways(p.path)}<label class="tick"><input type="checkbox" id="pb" ${p.booklets ? 'checked' : ''}><span>2025 Mart, 2026 Nisan ve 2026 Kasım YDS kitapçıkları bende var</span></label><button class="go">Kaydet</button></form>`)}
    ${u ? box('Giriş ve eşitleme', 'İlerlemen hesabında saklanıyor.', `<p>${esc(u.email)}</p><p style="margin-top:.8rem"><button class="alt" id="syn">Şimdi eşitle</button> <button class="text" id="out">Çıkış yap</button></p><h3 style="margin:1.3rem 0 .7rem">Şifreni değiştir</h3><form id="cf"><input type="email" autocomplete="username" value="${esc(u.email)}" hidden><label>Yeni şifre<input id="cw" type="password" minlength="8" required autocomplete="new-password"></label><button class="alt">Değiştir</button></form>`, 'sy') : store.cloud ? '' : box('Giriş ve eşitleme', 'Hesap sunucusu bağlı değil.', '<p>İlerlemen bu cihazda saklanıyor.</p>')}
    ${box("Telefona ya da Mac'e kur", 'iPhone, Android ve Mac için', `<p><strong>iPhone:</strong> ${HOW.phone}</p><p style="margin-top:.5rem"><strong>Android:</strong> ${HOW.android}</p><p style="margin-top:.5rem"><strong>Mac:</strong> ${HOW.mac}</p>${installed || store.user() ? '' : '<p class="soft small" style="margin-top:.5rem">Tarayıcıda çalıştıysan önce burada hesap aç, sonra kurulu uygulamada giriş yap.</p>'}`)}
    ${box('Verilerin', `${events.length} kayıt`, `<p><button class="alt" id="cp">Yedeği kopyala</button></p><p class="soft small" style="margin-top:.5rem">Yedek, panoya metin olarak kopyalanır.</p><h3 style="margin:1.3rem 0 .7rem">Yedekten geri yükle</h3><form id="rf"><label>Kopyaladığın yedeği buraya yapıştır<textarea id="rt" rows="4" required spellcheck="false"></textarea></label><button class="alt">Geri yükle</button><p class="soft small">Buradaki kayıtlar silinmez, yedektekiler eklenir.</p></form>`)}
    <a class="row" href="#yontem"><span class="t">Bu plan neye dayanıyor?</span><span class="s">${C.method.sources.length} kaynak ve 240 gerçek soru</span></a></div></section>`;
    // the promise: written by the learner, kept with the other records
    const V = vow(); if ($('#sdg')) $('#sdg').onclick = () => { if ($('#sf2')) { $('#sf2').hidden = false; $('#st').focus(); } }; if ($('#sok')) $('#sok').onclick = () => rec('soz', { t: '', from: V.from + V.n }).then(() => { render(); $('#soz')?.scrollIntoView({ block: 'center' }); });
    if ($('#sf2')) $('#sf2').onsubmit = e => { e.preventDefault(); const t = $('#st').value.trim(); if (t) rec('soz', { t, from: V.from, n: V.next }).then(() => { toast('Sözün kaydedildi.'); render(); }); };
    $('#rf').onsubmit = async e => {
      e.preventDefault(); let l = null; try { l = JSON.parse($('#rt').value); } catch { }
      const kinds = ['profile', 'ans', 'plan', 'vocab', 'card', 'mock', 'why', 'lesson', 'block', 'topic', 'ders', 'feed', 'match', 'add', 'gun', 'set', 'soz', 'tur'];
      if (!Array.isArray(l) || !l.length || !l.every(x => x && typeof x.id === 'string' && Number.isFinite(x.ts) && kinds.includes(x.kind) && x.data && typeof x.data === 'object')) return toast('Bu bir yedek değil. Metnin tamamını yapıştırdığından emin ol.');
      try { const n = events.length; await store.importEvents(l.map(({ id, ts, kind, data }) => ({ id, ts, kind, data }))); await reload(); render(); toast(`${events.length - n} kayıt eklendi.`); store.sync?.(); } catch { toast('Geri yüklenemedi. Depolama alanını kontrol et.'); }
    };
    $('#pf').onsubmit = e => { e.preventDefault(); rec('profile', { name: $('#pn').value.trim(), examDate: $('#pd').value, hours: +$('#ph').value, booklets: $('#pb').checked, path: way(e.target) }).then(() => { toast('Kaydedildi. Plan yenilendi.'); render(); }); };
    $('#cp').onclick = () => navigator.clipboard.writeText(JSON.stringify(events.map(({ dirty, ...e }) => e))).then(() => toast('Yedek kopyalandı.'), () => toast('Kopyalanamadı.'));
    if (u) { $('#cf').onsubmit = e => { e.preventDefault(); store.changePassword($('#cw').value).then(() => { toast('Şifren değişti.'); render(); }, x => toast(x.message)); }; $('#syn').onclick = () => store.sync(); $('#out').onclick = async () => { await store.signOut(); await reload(); boot(); }; } else if (store.cloud) wireAuth();
  },
  yontem() {
    const m = C.method;
    view.innerHTML = `<p><a href="#hesap" class="soft">Hesap</a></p><h1>Bu plan neye dayanıyor?</h1>${m.parts.map(p => `<section><h2>${esc(p.h)}</h2>${p.p ? `<p style="max-width:44rem">${esc(p.p)}</p>` : ''}${p.table ? `<div style="overflow-x:auto"><table>${p.table.map((r, i) => `<tr>${r.map(c => i ? `<td>${esc(c)}</td>` : `<th scope="col">${esc(c)}</th>`).join('')}</tr>`).join('')}</table></div>` : ''}${p.list ? `<ul style="max-width:44rem">${p.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>`).join('')}
    <section><h2>Kaynaklar</h2><ol style="max-width:44rem">${m.sources.map(x => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a>${x.n ? ` <span class="soft">${esc(x.n)}</span>` : ''}</li>`).join('')}</ol></section>`;
  },
  deneme(id) {
    const half = E.isHalf(id), own = half || id.startsWith('prova'), m = own ? { name: examName(id) } : C.mocks.find(x => x.id === id), d = st.mocks.findLast(x => x.mock === id); if (!d || !m) return location.hash = '#calis';
    const sum = half && st.mocks.findLast(x => x.mock === E.WHOLE && x.of), its = own ? E.examItems(C.items, id) : [], by = own ? {} : d.by;
    if (own) for (const q of its) { const r = by[q.sec] ||= { right: 0, n: 0, unsureRight: 0 }; r.n++; if (d.order[q.n] === q.ans) { r.right++; if (d.marks.includes(q.n)) r.unsureRight++; } }
    const wrong = own ? its.filter(q => d.order[q.n] !== q.ans || d.marks.includes(q.n)) : [...Array(80).keys()].filter(i => d.answers[i] !== m.key[i] || d.marks.includes(i + 1));
    const miss = {}; if (own) for (const q of wrong) for (const t of (q.top || []).filter(t => !E.studied(st, C.topics.find(x => x.id === t))).slice(0, 1)) miss[t] = (miss[t] || 0) + 1; const later = Object.entries(miss).map(([t, n]) => [C.topics.find(x => x.id === t), n]);
    view.innerHTML = `<p><a href="#calis" class="soft">Çalış</a></p><h1>${esc(m.name)}: ${half ? `${d.right}/${its.length}` : fmt(d.right * 1.25)}</h1><p class="soft">${half ? `Tam sınavda bu oran ${fmt(Math.round(d.right / its.length * 80) * 1.25)} puan eder. ` : `${d.of ? 'İki yarım denemenin toplamı. ' : ''}${d.right} doğru. `}${mmss(d.ms / 1000)} sürdü. ${d.marks.length} soruda emin değildin.${d.rw || d.wr ? ` Cevap değiştirerek ${d.wr} soru kazandın, ${d.rw} soru kaybettin.` : ''}</p>${sum ? `<p style="margin-top:.8rem"><strong>İki yarım birlikte ${fmt(sum.right * 1.25)} puan.</strong> 80 soruda ${sum.right} doğru. <a class="text" href="#deneme-${E.WHOLE}">Toplam sonucu gör</a></p>` : ''}
    <section><h2>Bölüm bölüm</h2><div class="list">${E.SECTIONS.filter(s => by[s.id]).map(s => { const r = by[s.id]; return `<div class="row"><span class="o">${r.n}</span><span class="t">${esc(s.name)}</span><span class="n">${r.right} / ${r.n}</span><span class="s">${r.unsureRight ? r.unsureRight + ' tanesi emin olmadan doğru' : ''}</span><span class="bar"><i style="width:${100 * r.right / r.n}%"></i></span></div>`; }).join('')}</div></section>
    ${later.length ? `<section><h2>Henüz çalışmadığın konulardan</h2><p class="soft" style="margin-bottom:.8rem">Bu konuların dersini henüz almadın, o yüzden yanlış yapman normal. ${zero() ? 'Dersleri planında sırayla geliyor' : 'Dersleri planında öne aldım'}; ders bitince bu sorular yeniden gelecek.</p><div class="list">${later.map(([t, n]) => `<a class="row" href="#konu-${t.id}"><span class="o">${n}</span><span class="t">${esc(t.title)}</span><span class="n">${t.min} dk</span><span class="s">${n} soru bu dersten</span></a>`).join('')}</div></section>` : ''}
    <section><h2>İncelemen gereken ${wrong.length} soru</h2>${own ? `<p class="soft" style="margin-bottom:.8rem">Yarın bu sorular "Yanlışlarım"da da karşına çıkacak.</p>${wrong.length ? '<button class="go" id="rv">Açıklamalarıyla incele</button>' : ''}` : `<p class="soft" style="margin-bottom:.8rem">Kitapçığı aç. Önce soruyu yeniden çöz, sonra ipucuna bak.</p><div class="list">${wrong.map(i => { const n = m.notes?.[i]; return `<details class="row" style="display:block"><summary><b>${i + 1}.</b> ${esc(E.SEC[E.sectionOfQuestion(i + 1)].name)} <span class="soft">· sen: ${d.answers[i] === '-' ? 'boş' : d.answers[i]}${d.answers[i] === m.key[i] ? ' (doğru, emin değildin)' : ''}</span></summary><p style="margin-top:.6rem"><strong>Cevap ${m.key[i]}.</strong> ${esc(n?.solve || '')}</p>${n?.traps?.length ? `<p class="soft">Tuzak: ${esc(n.traps.join('; '))}</p>` : ''}</details>`; }).join('')}</div>`}</section>`;
    if ($('#rv')) $('#rv').onclick = () => run.questions({ items: wrong, passages: C.passages, seed: 29, tap, review: Object.fromEntries(its.map(q => [q.id, d.order[q.n]])), done: () => render() });
  },
};
// the bubble is full: the day is coded, and an earlier empty day closes a moment later
async function coded() {
  await rec('gun', { day: today(), kod: 1 }); render(); if (!$('.bub.ok')) return; $('.bub.ok').classList.add('fresh'); $('.gain').classList.add('in'); $('.gain').focus({ preventScroll: true });
  const cell = d => view.querySelector(`.road [data-day="${d}"]`), m = gun.road(st, C, today()).mended, g = m && cell(m); cell(today())?.classList.add('pop');
  if (g) { g.className = 'g'; setTimeout(() => { g.className = 'b pop'; }, 650); }
}
const reasons = () => { const n = {}; for (const r of Object.values(st.why)) n[r] = (n[r] || 0) + 1; const t = Object.values(n).reduce((a, b) => a + b, 0), top = Object.entries(n).sort((a, b) => b[1] - a[1]); const p = st.proof;
  return t >= 5 || p.n >= 5 ? `<section><h2>Neden puan kaçıyor?</h2><div class="list">${t >= 5 ? top.map(([k, v]) => `<div class="row"><span class="o">${v}</span><span class="t">${esc(run.WHYS[k] || k)}</span><span class="n">%${Math.round(100 * v / t)}</span></div>`).join('') : ''}${p.n >= 5 ? `<div class="row"><span class="o">${p.n}</span><span class="t">Okumada kanıt cümlesini bulma</span><span class="n">%${Math.round(100 * p.hit / p.n)}</span></div>` : ''}</div></section>` : ''; };
// what the wrong options did to the learner, and the stop of the lesson that teaches it
const traps = () => { const l = tags.tally(events, C.byId).filter(g => g.n >= tags.FEW); if (!l.length) return '';
  return `<section><h2>Yanlış şıklar seni nasıl kandırıyor?</h2>${l.map(g => { const [c, n] = g.top[0], clear = n > 2 && n > (g.top[1]?.[1] || 0); return `<h3 style="margin:1.1rem 0 .3rem">${g.name}</h3><p class="soft small">Son ${g.n} yanlışında ${clear ? `en sık olan: <strong>${g.by[c][0].toLocaleLowerCase('tr')}</strong>. Önce o durağa bak.` : 'öne çıkan bir tür yok.'}</p><div class="list">${g.top.slice(0, 3).map(([c, n]) => { const [name, at] = g.by[c], [id, k] = at.split('-'); return `<a class="row" href="#ders-${at}"><span class="o">${n}</span><span class="t">${name}</span><span class="n">%${Math.round(100 * n / g.n)}</span><span class="s">${stop(at)}: ${md(C.tur.find(t => t.id === id).st[k - 1][0])}</span></a>`; }).join('')}</div>`; }).join('')}</section>`; };
// on short days the first of our own exams comes in halves, until both are done or it was taken whole
const split = () => !st.mocks.some(m => m.mock === E.WHOLE) && ((st.profile.hours || 4) < 2.5 || st.mocks.some(m => E.isHalf(m.mock)));
const examName = id => (E.isHalf(id) ? 'Yarım deneme ' : 'Özgün prova ') + id.slice(5);
const provas = () => { const g = {}; for (const i of C.items) if (i.set.startsWith('prova')) (g[i.set] ||= []).push(i); return Object.entries(g).sort(); };

// ---------- account ----------
const authForm = (mode = 'in') => `<form id="af" data-mode="${mode}"><h2>${mode === 'in' ? 'Giriş yap' : 'Hesap aç'}</h2>${mode === 'up' ? '<label>Adın<input id="an" autocomplete="given-name" required maxlength="40"></label>' : ''}<label>E-posta<input id="ae" type="email" autocomplete="email" required></label><label>Şifre<input id="ap" type="password" minlength="8" required autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}"></label>${mode === 'up' ? '<label>Davet kodu<input id="ai" autocapitalize="none" autocomplete="off" required></label>' : ''}${!events.length ? '' : mode === 'up' ? '<p class="soft small">Bu cihazdaki ilerlemen hesabına geçer.</p>' : '<label class="tick"><input type="checkbox" id="ak" checked><span>Bu cihazdaki ilerlemeyi de hesabıma ekle</span></label>'}<p class="err" id="ar" role="alert" hidden></p><button class="go">${mode === 'in' ? 'Giriş yap' : 'Hesap aç'}</button><button type="button" class="text" id="am">${mode === 'in' ? 'Hesabın yok mu? Hesap aç' : 'Hesabın var mı? Giriş yap'}</button>${mode === 'in' ? '<p class="soft small">Şifreni unuttuysan, uygulamayı seninle paylaşan kişiden yeni şifre iste.</p>' : ''}</form>`;
function wireAuth() {
  const f = $('#af'), mode = f.dataset.mode; $('#am').onclick = () => { f.outerHTML = authForm(mode === 'in' ? 'up' : 'in'); wireAuth(); };
  f.onsubmit = async e => { e.preventDefault(); const b = $('.go', f), er = $('#ar'); b.disabled = true; er.hidden = true;
    try { if (mode === 'in') await store.signIn($('#ae').value.trim(), $('#ap').value, $('#ak')?.checked); else { const r = await store.signUp($('#an').value.trim(), $('#ae').value.trim(), $('#ap').value, $('#ai').value.trim()); if (r.confirm) { er.textContent = 'E-postana onay bağlantısı gönderdik. Tıkla, sonra giriş yap.'; er.hidden = false; b.disabled = false; return; } } await reload(); boot(); }
    catch (x) { er.textContent = x.message; er.hidden = false; b.disabled = false; } };
}
// phones keep an installed app's records apart from the browser's, so work done in the browser first would seem lost
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const UA = navigator.userAgent, isPhone = /iPhone|iPad|Android/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), isMac = !isPhone && /Macintosh/.test(UA);
const HOW = {
  phone: "Safari'de Paylaş'a bas (adres çubuğundaki menünün içinde olabilir), sonra \"Ana Ekrana Ekle\"yi seç. Listede yoksa aşağı ok düğmesiyle listeyi genişlet.",
  android: "Chrome'da sağ üstteki menüden \"Ana ekrana ekle\"yi seç.",
  mac: "Safari'de Dosya menüsünden \"Dock'a Ekle\"yi seç."
};
const first = () => installed || !(isPhone || isMac) ? '' : `<p class="note" style="margin-top:1.4rem;max-width:34rem"><strong>Önce kur, sonra başla.</strong> ${HOW[/Android/.test(UA) ? 'android' : isPhone ? 'phone' : 'mac']} ${store.cloud ? 'Simgeden girip hesabını orada aç; tarayıcıdaki girişin kurulu uygulamaya geçmez.' : 'Uygulamayı oradaki simgeden açıp başla; tarayıcıda yaptıkların kurulu uygulamada görünmez.'}</p>`;
const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) || [...view.querySelectorAll('input:not([type=checkbox]):not([type=date]), textarea')].some(i => i.value !== i.defaultValue);
const reading = () => /^#(konu-|ders-|metin-|kelimeler|kaliplar)/.test(location.hash); // keep the place and the answers on a page being studied
// two ways to begin: measure first, or learn everything in order without a test
const ways = (now = 'test') => `<fieldset><legend>Nasıl ilerlemek istersin?</legend>${[['test', 'Önce seviyemi ölç', 'Yaklaşık 4 saatlik test, iki güne yayabilirsin. Sonra yalnız eksiklerini çalışırsın. İngilizcen iyiyse bunu seç.'], ['sifir', 'Sıfırdan başla', 'Test yok. Konuları, kelimeleri ve soru tiplerini baştan, sırayla öğrenirsin. Bildiğin konuyu kısa bir testle geçersin.']].map(([v, t, s]) => `<label class="tick"><input type="radio" name="yol" value="${v}" ${v === (now || 'test') ? 'checked' : ''}><span><b>${t}</b><br><span class="soft">${s}</span></span></label>`).join('')}</fieldset>`;
const way = f => new FormData(f).get('yol') || 'test';
function welcome() {
  $('#tabs').hidden = true; const u = store.user();
  view.innerHTML = `<h1>YDS'ye hedefin 100</h1><p class="soft" style="max-width:34rem;margin-top:.6rem">Her gün ne çalışacağını ben söylerim, sen yalnız puan getirecek işi yaparsın. İster önce seviyeni ölç, ister sıfırdan öğrenerek ilerle.</p>${first()}<div class="sheet"><div class="dots" aria-hidden="true">${Array.from({ length: 80 }, (_, i) => `<i>${i + 1}</i>`).join('')}</div></div>
  ${store.cloud && !u ? `<section>${authForm('up')}<p style="margin-top:1rem"><button class="text" id="skip">Hesapsız dene</button></p></section>` : `<section>${start(u?.name)}</section>`}`;
  if (store.cloud && !u) { wireAuth(); $('#skip').onclick = () => { $('section', view).innerHTML = start(); wire(); }; } else wire();
  function start(n = '') { return `<form id="sf"><label>Adın<input id="sn" autocomplete="given-name" maxlength="40" value="${esc(n || '')}"></label><label>Sınav tarihin<input id="sd" type="date" required value="2027-01-16"></label><label>Günde kaç saat çalışacaksın?<select id="sh">${[1, 1.5, 2, 3, 4, 5, 6].map(h => `<option value="${h}" ${h === 4 ? 'selected' : ''}>${fmt(h)} saat</option>`).join('')}</select></label>${ways()}<label class="tick"><input type="checkbox" id="sb"><span>2025 Mart, 2026 Nisan ve 2026 Kasım YDS kitapçıkları bende var</span></label><button class="go">Başla</button></form>`; }
  function wire() { $('#sf').onsubmit = e => { e.preventDefault(); rec('profile', { name: $('#sn').value.trim(), examDate: $('#sd').value, hours: +$('#sh').value, booklets: $('#sb').checked, path: way(e.target), start: today() }).then(() => { location.hash = '#bugun'; boot(); }); }; }
}

// ---------- router ----------
function render() {
  if (!$('#run').hidden) return; const [r, ...a] = (location.hash.slice(1) || 'bugun').split('-'); if (!st.profile.examDate) return welcome();
  $('#tabs').hidden = false; $('#tabs').querySelectorAll('a').forEach(x => x.hash === '#' + ({ deneme: 'calis', konular: 'calis', konu: 'calis', ders: 'calis', kelimeler: 'calis', kaliplar: 'calis', metin: 'calis', metinler: 'calis', yontem: 'hesap' }[r] || r) ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  (screens[r] || screens.bugun)(a.join('-'));
}
let lastHash = location.hash; addEventListener('hashchange', () => { if (location.hash !== lastHash) { lastHash = location.hash; quiet(); render(); scrollTo(0, 0); } });
store.onSync(async s => { const e = $('#sy'); if (e) e.textContent = { busy: 'Eşitleniyor…', ok: 'İlerlemen hesabında saklanıyor.', new: 'İlerlemen hesabında saklanıyor.', offline: 'İnternet yok. Çalışmaya devam et, sonra eşitlenir.', error: 'Eşitlenemedi. Birazdan tekrar denenecek.', expired: 'Oturumun kapandı. Çıkış yapıp yeniden giriş yap; bu cihazdaki kayıtların duruyor.' }[s]; if (s === 'new') { await reload(); if (!typing() && !reading()) render(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { store.sync(); if (!typing() && !reading()) render(); } }); addEventListener('online', () => store.sync());
function boot() { render(); store.sync(); }
try { await loadContent(); await reload(); boot(); navigator.storage?.persist?.(); }
catch (e) { console.error(e); view.innerHTML = '<p class="wait">Açılamadı. İnternetini kontrol edip sayfayı yenile.</p>'; }
// a new release reaches an installed phone by itself, but never in the middle of a question or a form
if (navigator.serviceWorker && (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw'))) {
  const sw = navigator.serviceWorker; let had = !!sw.controller, stale = false;
  const swap = () => { if (stale && $('#run').hidden && !typing() && !reading()) location.reload(); };
  sw.addEventListener('controllerchange', () => { stale = had; had = true; swap(); }); // the very first one is only the install
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { swap(); r.update().catch(() => { }); } })).catch(() => { });
  addEventListener('hashchange', swap);
}
