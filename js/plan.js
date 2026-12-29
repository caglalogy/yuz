// Turns the measured state into today's work. Pure: same input, same plan.
import { SECTIONS, SEC, PRIOR, priorities, skillStatus, learned, studied, fair, coldSet, hash, HALVES, WHOLE, isHalf } from './engine.js';
export const phaseOf = left => left > 14 ? 'Temel dönem' : left > 7 ? 'Hız dönemi' : left > 3 ? 'Sınav provası' : left > 0 ? 'Son düzlük' : '';
// days left -> full exam. Real booklets only for people who own them.
const MOCKS = { real: [[17, 'mock', '2025-1'], [13, 'prova', 'prova1'], [10, 'mock', '2026-1'], [7, 'prova', 'prova2'], [4, 'mock', '2026-2']], none: [[14, 'prova', 'prova1'], [5, 'prova', 'prova2']],
  // from scratch: the first full exam waits until the basic topics are done
  sifir: { real: [[10, 'prova', 'prova1'], [7, 'mock', '2026-1'], [4, 'mock', '2026-2']], none: [[10, 'prova', 'prova1'], [5, 'prova', 'prova2']] } };
const mocksOf = st => (st.profile.path === 'sifir' ? MOCKS.sifir : MOCKS)[st.profile.booklets ? 'real' : 'none'];
const DIAG = [['Dil bilgisi', 55], ['Kelime ve cloze', 40], ['Cümle tamamlama ve çeviri', 40], ['Okuma', 45], ['Diyalog, yakın anlam, paragraf', 45]];

export function mockToday({ st, C, left, today }) {
  const list = mocksOf(st);
  const isDone = ([, , id]) => st.mocks.some(m => m.mock === id);
  const m = list.find(x => x[0] >= left && !isDone(x)); if (!m || left < 2) return null;
  // from scratch: a full exam proves nothing before a few days of study
  if (st.profile.path === 'sifir' && left > 4 && !st.mocks.length && Object.values(st.plans).filter(q => q.day < today && q.tops).length < 4) return null;
  const last = lastMockDay(st); return last && last !== today && daysBetween(last, today) < 2 ? null : m; // never two full exams back to back
}
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; };
const lastMockDay = st => [...Object.entries(st.days).filter(([, d]) => d.deneme?.done).map(([k]) => k), ...st.mocks.map(m => dayKey(m.ts))].sort().at(-1); // an exam taken outside the plan counts too

// days too short for a full exam: half of one on a weekend day, once both method lessons are done, and the other half a weekend later, or three days later when the exam is near. From scratch only one, in the last weekend
const SHORT = H => H >= 90 && H < 150, weekend = day => [0, 6].includes(new Date(day + 'T12:00').getDay()), dayBefore = (exam, l) => { const d = new Date(exam + 'T12:00'); d.setDate(d.getDate() - l); return dayKey(d); };
export function halfToday({ st, C, left, today }) {
  const next = HALVES.filter(id => !st.mocks.some(m => m.mock === id)), did = HALVES.length - next.length, zero = st.profile.path === 'sifir', last = lastMockDay(st), late = did && last && daysBetween(last, st.profile.examDate) <= 8;
  if (!weekend(today) && !late || left < 3 || left > (did || zero ? 8 : 15) || did > (zero ? 0 : 1) || st.mocks.some(m => m.mock === WHOLE)) return null;
  if (!did && !(C.tur || []).filter(t => !t.sec).every(t => studied(st, t))) return null;
  if (zero && Object.values(st.plans).filter(q => q.day < today && q.tops).length < 4) return null;
  return last && last !== today && daysBetween(last, today) < 3 ? null : next[0];
}

// ---------- lessons in the day ----------
// a lesson is planned in two parts: first the stations, then reading, exam questions and the test; own sentences are a choice
const PART = { a: t => [['gor', t.mins.gor], ...t.st.map((x, i) => [i + 1, x[2]])], b: t => [['oku', t.mins.oku], ['sinav', t.mins.sinav], ['test', t.mins.test]] };
export const partMin = (t, u, st) => PART[u](t).reduce((m, [k, x]) => m + (st?.ders[t.id]?.[k] ? 0 : x), 0);
export const partDone = (st, t, u) => u === 'a' ? studied(st, t) : !!st.topics[t.id];
// ---------- the text of the day ----------
// three steps: coz (read and answer), sok (open it up), kul (its words and patterns in other questions). Part a is the first two, part b the last
const TEXT = { a: ['coz', 'sok'], b: ['kul'] }, stepDone = (st, m, k) => k === 'sok' ? !!st.ders[m.id]?.sok : m[k].every(id => st.items[id]);
export const textStep = (st, m) => ['coz', 'sok', 'kul'].find(k => !stepDone(st, m, k)) ?? null;
export const textDone = (st, m, u) => TEXT[u].every(k => stepDone(st, m, k));
// minutes a day for lessons: more while the exam is far, none on the last two days
const share = (st, H, left, type) => left <= 2 ? 0 : Math.round(H * (st.profile.path === 'sifir' ? left > 10 || H < 90 ? .5 : .42 : type === undefined ? left > 10 ? .44 : left > 5 ? .36 : .25 : type ? .46 : left > 5 ? .38 : .3));
// lessons on how to read options: which question types lean on which method
export const METHOD = { okuma: 'dort', ceviri: 'dort', yakin: 'dort', cumle: 'yan', diyalog: 'yan', paragraf: 'yan', bozan: 'yan' };
// parts for one day, in order: [part, topic, minutes, stages]. The stations of a long lesson may be spread over two days, reading and test stay together
export function parts(st, queue, budget, close) { // close: too late to begin what cannot be finished today
  const out = []; let m = 0; if (budget <= 0) return out;
  for (const t of queue) if (!close || studied(st, t) || partMin(t, 'a', st) + partMin(t, 'b', st) <= budget * 1.12) for (const u of ['a', 'b']) {
    if (partDone(st, t, u)) continue; const l = PART[u](t).filter(([k]) => !st.ders[t.id]?.[k]), x = l.reduce((a, s) => a + s[1], 0), room = budget * 1.12 - m; if (x <= room || u === 'b' && !out.length) { out.push([u, t.id, x, l.map(s => String(s[0]))]); m += x; continue; }
    if (u === 'a') { const some = []; let y = 0; for (const s of l) { if (y + s[1] > room && (some.length > 1 || out.length)) break; some.push(String(s[0])); y += s[1]; } if (some.length > 1 && y >= 12 && l.length - some.length > 1 && !close) out.push([u, t.id, y, some]); else if (!out.length) out.push([u, t.id, x, l.map(s => String(s[0]))]); }
    return out;
  }
  return out;
}
const begun = (st, t) => !st.topics[t.id] && !!st.ders[t.id];
// after a level test: the lessons that win most first. A mistake in a question about the topic counts more than the general level of the skill
export function needQueue(st, C) {
  const seen = {}, n = {}, T = teachOrder(C); for (const i of C.items) if (i.top && st.items[i.id]) for (const id of i.top) { const r = seen[id] ||= [0, 0], a = st.items[i.id]; if (!a.ok) r[0]++; else if (a.conf === 2) r[1]++; }
  for (const t of T) if (studied(st, t)) n[t.skills[0]] = (n[t.skills[0]] || 0) + 1;
  const p = t => t.skills.reduce((a, s) => a + (st.skills[s]?.p ?? PRIOR), 0) / t.skills.length, known = t => t.skills.every(s => skillStatus(st.skills[s]) === 'biliyor') && !seen[t.id]?.[0];
  const need = t => { const [w, r] = seen[t.id] || [0, 0]; return (1 - p(t)) * (.5 + (C.skills[t.skills[0]].f ?? 1)) * [0, 1, .5, .25][t.level] * (1 + .5 * Math.min(3, w)) / (1 + .5 * r) * .85 ** (n[t.skills[0]] || 0) * (known(t) ? .1 : 1); };
  const open = T.filter(t => !st.topics[t.id]).map((t, i) => [t, begun(st, t) ? 9 : need(t), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  for (const [pre, id] of [['b-', 'b-sistem'], ['z-', 'z-harita']]) { // the overview of a family comes before its members
    const i = open.findIndex(x => x[0].id === id), j = open.findIndex(x => x[0].id.startsWith(pre)); if (j >= 0 && i > j && open[j][1] < 9 && open[i][1] >= open[j][1] * .4) open.splice(j, 0, ...open.splice(i, 1));
  }
  return open.map(x => x[0]);
}

// ---------- from scratch, without a level test ----------
// question types in the order they are taught: those with single sentences first, long texts later
export const TYPES = ['kelime', 'gramer', 'ceviri', 'diyalog', 'cumle', 'cloze', 'okuma', 'yakin', 'paragraf', 'bozan'];
// minutes for lessons that are left before the last two days, full exams and the days after them taken into account
export function lessonRoom(st, H, left) {
  const M = H >= 150 ? mocksOf(st).filter(x => x[0] < left && x[0] > 2 && !st.mocks.some(y => y.mock === x[2])).map(x => x[0]) : SHORT(H) && !st.mocks.length ? [8, 7, 6, 5, 4, 3].filter(l => l < left && weekend(dayBefore(st.profile.examDate, l))).slice(0, 1) : []; let m = 0;
  for (let l = left; l > 2; l--) if (!M.includes(l)) m += share(st, H, l) * (M.includes(l + 1) ? .5 : 1); return m;
}
// lessons not finished yet, in teaching order; when they do not all fit, these stay: something from every family, conjunctions first because the exam asks them most
const CORE = ['z-harita', 'b-sistem', 'z-perfect', 'p-edilgen', 'b-zitlik', 'e-fiil', 's-uzun', 'b-neden', 'z-genis', 'b-zamankosul', 'f-mastar', 'm-guc', 'b-ikili', 'f-kisaltma', 'z-pastperf', 'm-gecmis', 'e-sifatisim', 'b-ekleme', 'z-gelecek', 'c-sifat', 'e-zamanyer', 'c-isim', 'c-kosul', 'z-gecmis'];
export function teachOrder(C) {
  const T = [...C.topics], u = T.findIndex(t => t.id === 's-uzun'), k = T.findIndex(t => t.id === 'c-kosul'); if (u > k && k >= 0) T.splice(k + 1, 0, ...T.splice(u, 1)); return T; // long sentences come right after the clauses they are made of
}
export function topicQueue(st, C, room = 1e9) {
  const open = teachOrder(C).filter(t => !st.topics[t.id]), cost = t => partMin(t, 'a', st) + partMin(t, 'b', st), rank = t => begun(st, t) ? -1 : CORE.includes(t.id) ? CORE.indexOf(t.id) : 100 + t.level;
  const keep = new Set(); let m = 0; for (const [t] of open.map((t, i) => [t, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1])) { m += cost(t); if (m > room * 1.05 && keep.size) break; keep.add(t.id); } return open.filter(t => keep.has(t.id));
}

// ---------- going on after the day is finished ----------
// a finished day can be followed by the next one: a further round on the same date. New topics and questions come forward; reviews and full exams keep their own dates.
export const planKey = (day, round) => round ? `${day}~${round}` : day;
export const roundOf = (st, day) => Math.max(0, ...Object.values(st.plans).filter(q => q.day === day).map(q => q.round || 0));
export function dayPlan(x) {
  const { st, today } = x, left = daysBetween(today, st.profile.examDate), testing = st.profile.path !== 'sifir' && (st.vocab.known === undefined || x.diagLeft.some(d => d.left)), round = testing || left <= 1 ? 0 : x.round ?? roundOf(st, today);
  const p = build({ ...x, round }); p.round = round; p.next = !testing && left > 1 && p.blocks.length > 0 && p.blocks.every(b => b.done);
  const stock = x.C.items.filter(i => i.set === 'bank' && !st.items[i.id]).length; p.low = p.next && stock < (left - 1) * 30 * (st.profile.hours || 4) / 4 ? stock : undefined; // a normal day asks about 30 new questions at four hours
  if (round) { p.title = 'Sıradaki günün planı'; p.note = 'Öne aldığın çalışma. Yetişmezse sorun değil, yarın kaldığın yerden devam eder.'; for (const b of p.blocks) b.id += '~' + round; p.freeze = { ...p.freeze, round, at: x.now }; }
  return p;
}
function build(x) {
  const { st, C, now, today, round, diagLeft, verifyLeft, due, errors, topicsDue = 0 } = x, p = st.profile, H = (p.hours || 4) * 60, left = daysBetween(today, p.examDate), k = H / 240;
  const D = st.days[today] || {}, done = id => !!D[planKey(id, round)]?.done, did = (v, id) => Object.keys(v).some(k => k.split('~')[0] === id && v[k].done), past = Object.values(st.plans).filter(q => q.day < today || q.day === today && (q.round || 0) < round), B = [], add = b => B.push({ ...b, min: Math.round(b.min / 5) * 5, done: b.done ?? done(b.id) });
  const applyWin = p.examDate === '2027-01-16' && today >= '2027-01-04' && today <= '2027-01-07' && !Object.values(st.days).some(d => d.basvuru?.done);
  if (applyWin && !round) add({ id: 'basvuru', title: 'e-YDS başvurunu yap', sub: 'Bugünün ilk işi. Kontenjan dolunca erken kapanıyor. Ödeme yalnız kartla yapılıyor. Ödedikten sonra AİS\'te başvuru kaydının oluştuğunu kontrol et.', min: 10, go: 'link', twice: true, url: 'https://ais.osym.gov.tr' });
  else if (!round && p.examDate === '2027-01-16' && today < '2027-01-04' && !Object.entries(st.days).some(([d, v]) => d !== today && v.ais?.done)) add({ id: 'ais', title: 'Başvuru hazırlığı', sub: 'AİS şifren çalışıyor mu, fotoğrafın geçerli mi, bak. Eksikse 4 Ocak\'tan önce başvuru merkezine gitmen gerekir. e-YDS yalnız Adana, Ankara, İstanbul ve İzmir\'de.', min: 10, go: 'link', twice: true, url: 'https://ais.osym.gov.tr' });
  if (left <= 0) return { title: 'Sınav günü', note: 'Bugün çalışma yok.', blocks: [{ title: 'Kontrol noktaların', sub: '16. soru 15 dk, 26. soru 30 dk, 36. soru 45 dk, 42. soru 55 dk, 62. soru 1 sa 50 dk, 80. soru 2 sa 35 dk. Boş bırakma. Puansız deneme soruları eklenebilir, fazladan soru görürsen şaşırma. Salona en geç 13.30\'da giriliyor, bir saat önce orada ol.', min: 0, go: 'tick', id: 'sinav', done: done('sinav') }] };

  const zero = p.path === 'sifir', P = st.plans[planKey(today, round)], P0 = (P?.path || '') === (zero ? 'sifir' : '') ? P : undefined, neu = !P0 || (P0.v || 1) >= 3, F = P0?.v >= 2 ? P0 : undefined; /* a day that began under the older plan ends under it */ // today's choices stay fixed while the numbers move; a plan made by an older version keeps only its question types
  // 1. level test first, unless the learner starts from scratch
  const open = diagLeft.filter(d => d.left);
  if (!zero && (open.length || st.vocab.known === undefined)) {
    add({ id: 'v', title: 'Kelime taraması', sub: 'Gerçek ve uydurma kelimeler karışık. Yaklaşık 8 dakika.', min: 10, go: 'vocab', arg: 0, done: st.vocab.known !== undefined });
    if (C.lessons.some(l => l.id === 'kisa-yol')) add({ id: 'kisa', title: 'Test bitince izle: kısa yol', sub: '240 gerçek sorudan çıkan kısa kurallar. Testten önce izlersen seviyeni yanlış ölçerim.', min: 8, go: 'lesson', les: 'kisa-yol', last: 1 });
    diagLeft.forEach((d, i) => add({ id: 'd' + d.n, title: DIAG[i][0], sub: d.left === d.all ? `${d.all} soru` : d.left ? `${d.all - d.left} / ${d.all} çözüldü, kaldığın yerden devam` : 'Tamamlandı', min: DIAG[i][1], go: 'diag', arg: d.n, done: !d.left }));
    return { title: 'Seviye testi', note: 'Cevapları test sonunda bile göstermiyorum; amaç ölçmek. Bölümler arasında mola ver, istersen iki güne yay.', blocks: [...B.filter(b => !b.last), ...B.filter(b => b.last)] };
  }
  // the day the level test ends: what is left of the day, not a second full plan on top of it
  const t0 = +new Date(today + 'T00:00'), spent = diagLeft.reduce((t, d, i) => t + (C.items.some(q => q.set === 'diag' && q.ses === d.n && st.items[q.id]?.first >= t0) ? DIAG[i][1] : 0), 0);
  if (!zero && !round && spent >= H * .5) {
    diagLeft.forEach((d, i) => { if (C.items.some(q => q.set === 'diag' && q.ses === d.n && st.items[q.id]?.first >= t0)) add({ id: 'd' + d.n, title: DIAG[i][0], sub: 'Tamamlandı', min: DIAG[i][1], go: 'diag', arg: d.n, done: true }); });
    if (C.lessons.some(l => l.id === 'kisa-yol')) add({ id: 'kisa', title: 'Kısa yol', sub: '240 gerçek sorudan çıkan kısa kurallar', min: 8, go: 'lesson', les: 'kisa-yol', done: !!st.lessons['kisa-yol'] });
    return { title: 'Seviye testi bitti', note: 'Karnen hazır. Bugün kısa yolu izle ve bırak; asıl çalışma yarın başlıyor.', blocks: B };
  }
  const own = s => (C.tur || []).find(t => t.sec === s), pr = priorities(st, now), T = Object.fromEntries(pr.map(s => [s.id, s])), tip = id => C.lessons.find(l => l.kind === 'tip' && l.sec === id && !st.lessons[l.id] && !(own(id) && studied(st, own(id))));
  // some question types have a whole lesson; it takes the place of the short voice lesson, except on short days
  // and only as many as the day has room for: each one takes the time of a grammar lesson. Where most is lost comes first
  const whole = (C.tur || []).filter(t => t.sec), taken = whole.filter(t => st.topics[t.id] || begun(st, t)), most = H >= 300 ? 9 : H >= 240 ? 4 : H >= 180 && !zero ? 3 : 2;
  const pick = new Set([...taken, ...whole.filter(t => !taken.includes(t) && T[t.sec].lost >= 1).sort((a, b) => !tip(a.sec) - !tip(b.sec) || T[b.sec].lost - T[a.sec].lost).slice(0, Math.max(0, most - taken.length))].map(t => t.sec));
  const long = s => (zero ? H >= 180 : H >= 120) && left > 3 && pick.has(s) && !st.topics[own(s).id];
  const lose = id => `${SEC[id].n} sorudan yaklaşık ${Math.max(1, Math.round(T[id].lost))} tanesi risk altında`;
  const unseen = C.words.filter(w => !st.cards[w.w]), pat = unseen.filter(w => w.g).length, room = Math.max(0, Math.min(Math.round(45 * k), Math.ceil(unseen.length / Math.max(1, left - 5)))), newOk = left > 5;
  // phrasal verbs and word partners have a round of their own; they take their places from the same daily 45, never on top of it
  const zdays = past.filter(q => q.tops).length; // days already studied from scratch: patterns wait until the first words are in
  const kal = F ? F.kal || 0 : round || zero && zdays < 4 ? 0 : Math.min(Math.round(15 * k), pat, room), fresh = F?.fresh ?? (round ? Math.min(Math.round(20 * k), room) : room - kal); /* words of a further round are fewer: each new one comes back for days */

  const patterns = { id: 'kal', title: 'Öbek fiil ve kelime eşi', sub: `${kal} yeni kalıp, cümlede boşluk doldurarak`, min: 15, go: 'patterns', fresh: kal, drop: 5 };

  // 2. last days
  if (left === 1) { add({ id: 'k1', title: 'Hafif kelime tekrarı', sub: 'Yeni kelime yok, sadece bekleyen kartlar.', min: 30, go: 'cards', fresh: 0 }); add({ id: 'loj', title: 'Yarını hazırla', sub: 'Kimlik, sınava giriş belgesi, etiketsiz şeffaf şişede su, yol süresi. Akşam çalışma yok, erken uyu.', min: 15, go: 'tick' }); return { title: 'Bugün dinlen', note: 'Son gün öğrenilen az, kaybedilen uyku çoktur.', blocks: B }; }

  // 3. full exam day
  const m = mockToday({ st, C, left, today }) || (D.deneme?.done ? [left] : null);
  if (m && H >= 150 && !round) {
    add({ id: 'k1', title: 'Isınma: kelime', sub: 'Bekleyen kartlar', min: 15 * Math.min(1, k), go: 'cards', fresh: 0 });
    const nm = m[2] && (m[1] === 'mock' ? C.mocks.find(q => q.id === m[2])?.name : 'Özgün prova ' + m[2].slice(5));
    add({ id: 'deneme', title: 'Tam deneme' + (nm ? ': ' + nm : ''), sub: 'Mümkünse gerçek sınav saatinde, 13.45\'te başla. Tek oturum, kalem kâğıt yok, 180 dakika.', min: 180, go: m[1] || 'tick', mock: m[2], set: m[2] });
    const pt = H >= 225 && newOk && kal > 0; if (pt || done('kal')) add(patterns);
    if (H >= 225) add({ id: 'k2', title: 'Akşam: kelime', sub: 'Yeni kelimeler ve bekleyenler', min: pt ? 25 : 40, go: 'cards', fresh: newOk ? Math.round(fresh * .6) : 0 });
    return { title: 'Deneme günü', note: 'Analiz yarın. Bugün sonucu gör, üzerinde durma.', blocks: B };
  }

  const dort = (C.tur || []).find(t => t.id === METHOD.okuma), soon = t => t.sec ? !zero && t.sec === 'okuma' && dort && studied(st, dort) ? 0 : 2 : 1; // reading questions come every day, so the reading lesson follows its method at once
  const tur = neu && (!zero || zdays >= 1) ? (C.tur || []).filter(t => !st.topics[t.id] && (!t.sec || begun(st, t) || long(t.sec) && (!zero || TYPES.slice(0, TYPES.indexOf(t.sec)).filter(tip).length < 2)))
    .sort((a, b) => begun(st, b) - begun(st, a) || soon(a) - soon(b) || (a.sec && b.sec && !zero ? T[b.sec].lost - T[a.sec].lost : 0)) : []; // methods still to be learned, then question types where most is lost; from scratch the methods wait for the second day and a type for its turn
  const all = C.topics, find = id => all.find(t => t.id === id) || C.tur?.find(t => t.id === id), gq = zero ? topicQueue(st, C, lessonRoom(st, H, left) - (tur.length || zdays ? (C.tur || []).filter(t => !st.topics[t.id] && (!t.sec || long(t.sec))) : []).reduce((m, t) => m + partMin(t, 'a', st) + partMin(t, 'b', st), 0)) : needQueue(st, C), zq = [...tur.slice(0, 1), ...gq, ...tur.slice(1)] /* one method a day, grammar next to it */, ztypes = (H < 150 ? [...TYPES.slice(0, 5), 'okuma', ...TYPES.slice(5).filter(s => s !== 'okuma')] : TYPES).filter(tip), /* on short days reading may not wait for the other types */ scratch = zero && (F ? !!F.tops : left > 2 && (zq.length || ztypes.length));

  // half an exam on a weekend day; a day that already has its plan keeps it
  const half = SHORT(H) && !round && !P && (D.deneme?.done ? st.mocks.findLast(q => !q.of)?.mock : halfToday({ st, C, left, today }));
  if (half) {
    add({ id: 'k1', title: 'Isınma: kelime', sub: 'Bekleyen kartlar', min: 10, go: 'cards', fresh: 0 });
    add({ id: 'deneme', title: isHalf(half) ? 'Yarım deneme ' + half.slice(5) : 'Deneme', sub: '40 soru, 90 dakika, sınavın her bölümünden. Tek oturumda çöz.', min: 90, go: 'prova', set: half });
    if (H >= 110) add({ id: 'k2', title: 'Akşam: kelime', sub: 'Yeni kelimeler ve bekleyenler', min: 20 * k, go: 'cards', fresh: newOk ? Math.round(fresh * .6) : 0 });
    return { title: 'Yarım deneme günü', note: !isHalf(half) || !HALVES.every(id => id === half || st.mocks.some(q => q.mock === id)) ? 'Analiz yarın. Bugün sonucu gör, üzerinde durma.' : 'İki yarım bir tam deneme eder. Toplam sonucunu bugün, analizini yarın göreceksin.', blocks: B };
  }

  // 4. ordinary day: hardest thinking first, words at both ends of the day
  const lm = lastMockDay(st), lastOwn = st.mocks.findLast(q => !q.of), an = done('analiz') ? lastOwn : lm && daysBetween(lm, today) >= (round ? 0 : 1) && !Object.entries(st.days).some(([d, v]) => d >= lm && did(v, 'analiz')) && lastOwn, brief = an && isHalf(an.mock);
  if (round) add({ id: 'k1', title: 'Kelime', sub: newOk ? `${due ? `Bekleyen ${due} kart ve ` : ''}${fresh} yeni kelime` : 'Sadece bekleyen kartlar', min: 20 * k, go: 'cards', fresh: newOk ? fresh : 0 });
  else if (scratch) add({ id: 'k1', title: 'Sabah: kelime', sub: `${due ? `Bekleyen ${due} kart ve ` : ''}${Math.ceil(fresh * .4)} yeni kelime, kolaydan zora. Anlamını bildiğin kelime listeden düşer.`, min: (neu ? zdays ? 30 : 25 : zdays ? 35 : 25) * k, go: 'cards', fresh: newOk ? Math.ceil(fresh * .4) : 0 });
  else add({ id: 'k1', title: 'Sabah: kelime', sub: newOk ? `Bekleyen ${due} kart ve ${Math.ceil(fresh * .4)} yeni kelime` : `Bekleyen ${due} kart. Artık yeni kelime yok.`, min: (neu ? 25 : 35) * k, go: 'cards', fresh: newOk ? Math.ceil(fresh * .4) : 0 });
  const said = id => Object.values(st.days).some(v => did(v, id)), les = id => C.lessons.find(l => l.id === id);
  const small = () => {
    if (les('kisa-yol') && (!st.lessons['kisa-yol'] || done('kisa'))) add({ id: 'kisa', title: 'Kısa yol', sub: '240 gerçek sorudan çıkan kısa kurallar', min: les('kisa-yol').min, go: 'lesson', les: 'kisa-yol' });
    else if (les('sinav-gunu') && (!st.lessons['sinav-gunu'] || done('ekran'))) add({ id: 'ekran', title: 'e-YDS ekranı ve süre', sub: 'Ekranda çözme düzeni, dakika hedefleri', min: les('sinav-gunu').min, go: 'lesson', les: 'sinav-gunu' });
    else if (left > 5 && (!an || done('ornek')) && (!said('ornek') || done('ornek'))) add({ id: 'ornek', title: 'ÖSYM\'nin örnek ekranını dene', sub: 'Gerçek sınav yazılımı. Kimlik numaranla sen gireceksin; soruları değil düğmeleri öğren.', min: 15, go: 'link', url: 'https://esinav.osym.gov.tr/aday/giris', ...(H < 90 && { drop: 1 }) });
  };
  if (!scratch || zdays >= 4 || left <= 11) small();
  if (an) add({ id: 'analiz', title: 'Deneme analizi', sub: brief ? 'Yanlışlarını ve emin olmadan yaptıklarını açıklamalarıyla incele.' : 'Yanlışları ve emin olmadan yaptıklarını kitapçıktan yeniden çöz, sonra nota bak.', min: brief ? 40 * k : 60 * k, go: 'go', hash: '#deneme-' + an.mock });
  if (!neu && !scratch && verifyLeft && left > 9 && !an) add({ id: 'dog', title: 'Kesinleştirme turu', sub: `Henüz kanıtlanmamış beceriler için ${Math.min(24, verifyLeft)} yeni soru`, min: 25 * k, go: 'verify', drop: 2.5 });
  const free = s => C.items.filter(i => i.set === 'bank' && i.sec === s && !st.items[i.id]).length, again = (s, n, id) => free(s) || done(id) ? '' : `Yeni soru kalmadı. Çözdüklerinden ${n} tanesi yeniden, açıklamalı.`;
  // reading is a quarter of the exam: it is in every ordinary day, long or short
  // points at risk decide, but a section practised recently steps back so that all of them get their turn
  const owed = s => !!own(s) && studied(st, own(s)) && free(s) >= 4 && !past.some(q => q.ids?.includes('s-' + s)); // its lesson is done, its questions have not come yet
  const recent = id => { const d = past.filter(q => q.main === id || q.second === id || q.third === id).map(q => daysBetween(q.day, today)); return d.length ? Math.min(4, ...d) : 5; };
  const order = pr.map(s => s.id).filter(s => s !== 'kelime' && s !== 'gramer').map(s => [s, T[s].lost * recent(s) * (tip(s) ? left <= 10 ? 99 : 2.5 : 1) * (free(s) < 6 ? .05 : 1)]).sort((a, b) => b[1] - a[1]).map(x => x[0]) /* a type whose method is still untaught comes first, one without new questions last */;
  const sum = () => B.reduce((t, b) => t + b.min, 0), fit = () => { // too much for today: the least urgent blocks go first
    const cut = []; if (F) return B.splice(0, B.length, ...B.filter(b => b.done || b.extra || F.ids.includes(b.id)));
    while (sum() > H * 1.08) { const i = B.reduce((m, b, i) => b.drop && !b.done && (m < 0 || b.drop < B[m].drop) ? i : m, -1); if (i < 0) break; const t = neu && !scratch ? -1 : B.findIndex(b => B[i].id.startsWith('s-') && b.id === 't-' + B[i].id.slice(2) && !b.done); if (!/^[st]-/.test(B[i].id)) cut.push(B[i]); B.splice(i, 1); if (t >= 0) B.splice(t, 1); }
    for (const c of cut.sort((a, b) => b.drop - a.drop)) if (sum() + c.min <= H * 1.08 && !(c.part === 'b' && cut.some(x => x.part === 'a' && x.topic === c.topic && !B.includes(x)))) B.splice(B.length - 1, 0, c); // dropping a long block may leave room for a short one that went before it, but never for the second half of a lesson without its first
    const g = B.findIndex(b => b.id === 'g-konu' && !b.done); if (g >= 0) { const l = units.filter(u => B.some(b => b.topic === u[1] && b.part === u[0])); if (stock(l) < 4) B.splice(g, 1); else B[g].n = Math.min(B[g].n, stock(l, 1)); } // the lesson its questions belong to may have gone
  };
  // lessons: whole parts, frozen for the day; a topic passed by the short test frees its time for the next one
  const since = F?.at ?? t0, skipped = id => st.topics[id]?.skip && st.topics[id].first >= since;
  const units = F ? F.units : parts(st, zq, share(st, H, left, neu ? !!tur.length : undefined) * (brief ? .7 : an ? .5 : 1), left <= 3), planned = new Set(units.map(u => u[0] + u[1])), extra = [];
  if (F && units.some(u => skipped(u[1]))) {
    let time = 5; for (const id of new Set(units.map(u => u[1]).filter(skipped))) time += units.reduce((m, u) => m + (u[1] === id ? u[2] : 0), 0) - 5;
    const later = zero ? teachOrder(C) : [...zq, ...all.filter(t => st.topics[t.id]?.first >= since)].sort((a, b) => (st.topics[a.id]?.first || 9e15) - (st.topics[b.id]?.first || 9e15));
    out: for (const t of later) for (const u of ['a', 'b']) { if (planned.has(u + t.id) || st.topics[t.id] && !(st.topics[t.id].first >= since)) continue; const m = skipped(t.id) ? u === 'a' ? 5 : 0 : partMin(t, u); if (m > time) break out; time -= m; if (m) extra.push([u, t.id, m]); }
  }
  const lesson = ([u, id, min, ks], drop = 0, more) => {
    const t = find(id), quick = skipped(id); if (!t || quick && u === 'b' && (planned.has('a' + id) || more)) return;
    const n = u === 'a' && ks ? ks.filter(k => +k) : [], some = n.length && n.length < t.st.length, end = +n.at(-1) === t.st.length;
    add({ id: (u === 'a' ? 'k-' : 'p-') + id, title: (u === 'a' ? 'Öğren: ' : 'Pekiştir: ') + t.title, sub: quick ? 'Kısa testle geçtin.' : u === 'b' ? ks?.length === 1 ? 'Son adım: 12 soruluk test.' : 'Metin oku, sınav sorusu çöz. Sonunda 12 soruluk test.' : some ? `Bugün ${n[0] === n.at(-1) ? n[0] : n[0] + ' ile ' + n.at(-1)}. ${n.length > 1 ? 'duraklar arası' : 'durak'}${end ? ', kalan kısım' : '; kalanı sonraki güne'}.` : `Kısa metin ve ${t.st.length} durak. Anlatım, örnek ve etkinlik iç içe.`, min: quick ? 5 : min, go: 'topic', topic: id, part: u, ...(ks && { ks }), drop, ...(more && { extra: 1 }), ...((partDone(st, t, u) || u === 'a' && ks?.every(k => st.ders[id]?.[k])) && { done: true }) });
  };
  // mixed questions, timed, with a twin for each open mistake; from scratch only the types already taught
  const known = SECTIONS.map(s => s.id).filter(s => !zero || !tip(s)), cold = F ? F.cold || [] : !neu || zero && (known.length < 3 || zdays < 3) ? [] : coldSet(C.items, st, now, { n: Math.min(known.length * 2, Math.ceil((H >= 180 ? 10 : H >= 110 ? 7 : H >= 80 ? 5 : 4) * (an ? .5 : 1))), max: H >= 180 ? 6 : H >= 110 ? 4 : 2, secs: known, seed: hash(today + (round || '')), only: fair(st, all), easy: zero && zdays < 7 });
  // exam questions on grammar, only from topics that are studied by the end of today's lessons
  // the three long questions of a lesson never decide whether the block comes, or they would push lessons out; they only fill it
  const stock = (l, long) => { const soon = l.filter(u => u[0] === 'a' && PART.a(find(u[1])).every(([k]) => u[3].includes(String(k)) || st.ders[u[1]]?.[k])).map(u => u[1]), ask = fair(st, all, soon); return C.items.filter(i => i.set === 'bank' && i.sec === 'gramer' && (long || !i.les) && !st.items[i.id] && !cold.some(x => x[0] === i.id) && ask(i)).length; }, pool = stock(units), full = stock(units, 1);
  const grammar = drop => { const n = pool < 4 ? pool : Math.min(full, Math.max(4, Math.round(15 * k * 60 / 95))); if (F ? F.ids.includes('g-konu') : n >= 4 && (!tip('gramer') || tactics.includes('gramer'))) add({ id: 'g-konu', title: 'Dil bilgisi: sınav soruları', sub: 'Yalnız çalıştığın konulardan, açıklamalı.', min: Math.max(5, H / 48, 15 * k), go: 'drill', sec: 'gramer', fair: 1, n: Math.max(4, n), ...(zero && zdays < 4 && { easy: 1 }), drop }); };
  let tactics = [];
  if (cold.length) { const tw = cold.filter(x => x[1]).length, n = cold.length - tw; add({ id: 'soguk', title: 'Soğuk set', sub: `${n ? `${n} karışık soru${tw ? ` ve önceki ${tw} yanlışının ikizi` : ''}` : `Önceki ${tw} yanlışının ikizi`}. Süre geri sayar, açıklama hemen gelir.`, min: Math.max(5, cold.reduce((m, [id]) => m + SEC[C.byId[id].sec].sec + 40, 0) / 60), go: 'cold', items: cold, at: F?.at ?? now }); }
  // the text of the day takes the time of the reading drill, and its questions the time of the other drill; it waits until reading and the four questions have been taught
  const texts = C.metin || [], opened = texts.filter(m => textDone(st, m, 'a') && !textDone(st, m, 'b')), unread = texts.filter(m => !textDone(st, m, 'a')), nextText = left > 2 && (unread.find(m => m.coz.some(id => st.items[id])) || unread[0]);
  const canRead = neu && H >= 110 && dort && !tip('okuma') && (studied(st, dort) || units.some(u => u[0] === 'a' && u[1] === dort.id)), whole4 = H >= 225;
  const textBlock = ([u, id], drop) => { const m = texts.find(m => m.id === id); if (m) add({ id: (u === 'a' ? 'm-' : 'n-') + id, title: (u === 'a' ? 'Günün metni: ' : 'Metnin soruları: ') + m.title, sub: u === 'a' ? 'Önce süreyle oku ve çöz, sonra cümle cümle aç.' : 'Aynı konu, yeni cümleler. Cümle, çeviri, yakın anlam, paragraf, diyalog, bozan.', min: u === 'a' ? m.mins.coz + m.mins.sok : m.mins.kul, go: 'metin', metin: id, part: u, drop, ...(textDone(st, m, u) && { done: true }) }); };
  if (scratch) return fromScratch();
  if (neu) return ordinary();
  const main = P0?.main || (T.okuma.lost >= 3 && recent('okuma') > 1 ? 'okuma' : order[0]), second = P0?.second || (main === 'okuma' ? order.find(s => s !== main) : 'okuma'), third = P0?.third || order.find(s => s !== main && s !== second);
  const section = (s, i) => {
    const t = tip(s) || (done('t-' + s) && C.lessons.find(l => l.kind === 'tip' && l.sec === s)); if (t) add({ id: 't-' + s, title: SEC[s].name + ' taktiği', sub: 'Sesli, adım adım çözüm yöntemi', min: t.min, go: 'lesson', les: t.id });
    const m = i ? 25 : 30, n = Math.max(4, Math.round(m * k * 60 / (SEC[s].sec + 35))); add({ id: 's-' + s, title: SEC[s].name, sub: again(s, n, 's-' + s) || lose(s) + `. ${n} soru, açıklamalı.`, min: m * k, go: 'drill', sec: s, n, drop: s === 'okuma' ? 9 : [8, 7, 1][i] });
  };
  if (units[0]) lesson(units[0]); section(main, 0); units.slice(1).forEach((u, i) => lesson(u, 4 - i * .1)); extra.forEach(u => lesson(u, 0, 1)); section(second, 1);
  if (newOk && kal || done('kal')) add(patterns);
  const basic = F ? ['gramer', 'kelime'].find(s => F.ids.includes('t-' + s)) : ['gramer', 'kelime'].find(s => tip(s) && (s !== 'gramer' || pool >= 4)); if (basic) { tactics = [basic]; const t = C.lessons.find(l => l.kind === 'tip' && l.sec === basic); add({ id: 't-' + basic, title: SEC[basic].name + ' taktiği', sub: 'Sesli, adım adım çözüm yöntemi', min: t.min, go: 'lesson', les: t.id }); }
  grammar(3);
  if (topicsDue || done('konu')) add({ id: 'konu', title: 'Konu tekrarı', sub: topicsDue ? `${Math.min(3, topicsDue)} konudan kısa test, karışık sorular` : 'Tamamlandı', min: 10, go: 'topicReview', drop: 3 });
  if (errors || done('hata')) add({ id: 'hata', title: 'Yanlışlarım', sub: errors ? `${Math.min(25, errors)} soru geri döndü` : 'Tamamlandı', min: 15 * k, go: 'errors', drop: 6 });
  if (!round) add({ id: 'k2', title: 'Akşam: kelime', sub: newOk ? `${Math.floor(fresh * .6)} yeni kelime. Akşam öğrenip sabah tekrar etmek daha kalıcı.` : 'Sadece bekleyen kartlar', min: 25 * k, go: 'cards', fresh: newOk ? Math.floor(fresh * .6) : 0 });
  const last = round ? null : B.pop();
  if (F ? F.ids.includes('s-' + third) : done('s-' + third) || sum() + (last?.min || 0) + 25 * k <= H * 1.04) section(third, 2); if (last) B.push(last); fit();
  return { title: 'Bugünün planı', note: '', blocks: B, freeze: { day: today, v: 2, at: now, ...(zero && { path: 'sifir' }), main, second, third, units, fresh, kal, ids: B.map(b => b.id) } };

  // after a level test: mixed questions, a lesson, a text, then one question type on its own
  function ordinary() {
    const taught = t => !tur.includes(t) || units.some(u => u[1] === t.id), ready = s => taught(find(METHOD[s])) && taught(own(s)), pick2 = F ? F.second : [...order.filter(s => s !== 'okuma' && free(s) >= 4)].sort((a, b) => owed(b) - owed(a) || ready(b) - ready(a))[0], waiting = s => owed(s) || tip(s) && !long(s); // a type that is still to be taught, or whose lesson waits for its questions, goes before the text
    // r stands in the place of the reading drill, d in the place of the other one; no more than one opened text waits for its questions
    const plan2 = () => {
      const a = nextText && ['a', nextText.id], b = opened.map(m => ['b', m.id]); if (!canRead) return {};
      if (!whole4) return pick2 && waiting(pick2) ? { r: b[0] } : b[0] ? { d: b[0] } : a ? { r: a, d: 0 } : {};
      const r = b[1] || !a ? b.shift() : a; return { r, d: order.some(s => s !== 'okuma' && waiting(s)) ? undefined : b[0] || (a && r === a ? ['b', a[1]] : undefined) };
    }, mt = F ? F.metin || {} : plan2(), foc = !F && mt.d !== undefined ? undefined : pick2;
    const drill = (s, m, drop) => { const t = tip(s) || (done('t-' + s) && C.lessons.find(l => l.kind === 'tip' && l.sec === s)); if (t && (F || !long(s))) add({ id: 't-' + s, title: SEC[s].name + ' taktiği', sub: 'Sesli, adım adım çözüm yöntemi', min: t.min, go: 'lesson', les: t.id, drop: s === 'okuma' ? 8.5 : 4.8 }); const n = Math.max(4, Math.round(m * k * 60 / (SEC[s].sec + 35))); add({ id: 's-' + s, title: SEC[s].name, sub: again(s, n, 's-' + s) || lose(s) + `. ${n} soru, açıklamalı.`, min: Math.max(H / 48, m * k), go: 'drill', sec: s, n, drop }); };
    const pair = units[1] && units[1][1] === units[0][1], rest = units.slice(pair ? 2 : 1); if (units[0]) lesson(units[0]); if (pair) lesson(units[1]);
    if (mt.r) textBlock(mt.r, 9); else drill('okuma', 30, 9); rest.forEach((u, i) => lesson(u, 4 - i * .1)); extra.forEach(u => lesson(u, 0, 1)); if (mt.d) textBlock(mt.d, 4.2); if (foc) drill(foc, 20, owed(foc) ? 4.6 : 3.5);
    if (newOk && kal || done('kal')) add({ ...patterns, drop: 4.5 });
    const basic = F ? ['gramer', 'kelime'].find(s => F.ids.includes('t-' + s)) : ['gramer', 'kelime'].find(s => tip(s) && (s !== 'gramer' || pool >= 4)); if (basic) { tactics = [basic]; const t = C.lessons.find(l => l.kind === 'tip' && l.sec === basic); add({ id: 't-' + basic, title: SEC[basic].name + ' taktiği', sub: 'Sesli, adım adım çözüm yöntemi', min: t.min, go: 'lesson', les: t.id, drop: 2.2 }); }
    if (topicsDue || done('konu')) add({ id: 'konu', title: 'Konu tekrarı', sub: topicsDue ? `${Math.min(3, topicsDue)} konudan kısa test, karışık sorular` : 'Tamamlandı', min: 10, go: 'topicReview', drop: 5 });
    if (left <= 3 && (errors || done('hata'))) add({ id: 'hata', title: 'Yanlışlarım', sub: errors ? `${Math.min(25, errors)} soru geri döndü` : 'Tamamlandı', min: 15 * k, go: 'errors', drop: 3 }); // before the exam the old questions themselves come back once more
    const last = round ? null : { id: 'k2', title: 'Akşam: kelime', sub: newOk ? `${Math.floor(fresh * .6)} yeni kelime. Akşam öğrenip sabah tekrar etmek daha kalıcı.` : 'Sadece bekleyen kartlar', min: 20 * k, go: 'cards', fresh: newOk ? Math.floor(fresh * .6) : 0 };
    if (F ? F.ids.includes('g-konu') : sum() + (last?.min || 0) + 15 * k <= H * 1.06) grammar(2); if (last) add(last); fit();
    return { title: 'Bugünün planı', note: '', blocks: B, freeze: { day: today, v: 3, at: now, ...(zero && { path: 'sifir' }), main: 'okuma', second: foc, units, fresh, kal, cold, ...((mt.r || mt.d) && { metin: mt }), ids: B.map(b => b.id) } };
  }
  // a day for someone who starts from scratch: topics in teaching order, one question type at a time, method before questions
  function fromScratch() {
    const day = Math.max(5, H / 48), n = left > 10 ? left - 10 : Math.max(3, left - 3); // days until the first full exam
    // question types: as many a day as it takes to have met them all before the first full exam
    const first = t => !t || studied(st, t) || units.some(u => u[0] === 'a' && u[1] === t.id), ready = s => !neu || !C.tur?.length || first(find(METHOD[s])) && (!long(s) || first(own(s))); // the method and the type's own lesson come before its questions
    const can = [...TYPES.filter(s => owed(s) && !ztypes.includes(s)), ...ztypes].filter(s => (s !== 'gramer' || pool >= 4) && (s !== 'okuma' || zdays >= 4) && ready(s)), want = H < 90 ? 1 : Math.min(H >= 240 ? 2 : 1, Math.max(TYPES.some(owed) ? 1 : 0, Math.ceil(ztypes.length / (H < 150 ? left - 2 : n))));
    const types = F ? F.types : P0?.types || can.slice(0, want); tactics = types;
    const revs = F ? F.revs : TYPES.filter(s => s !== 'gramer' && !types.includes(s) && (s !== 'okuma' || H < 120) && !tip(s) && free(s) >= 6 && (!round || recent(s) > 0)).map(s => [s, T[s].lost * recent(s)]).sort((a, b) => b[1] - a[1]).slice(0, H < 90 && zq.length ? 0 : 3).map(x => x[0]);
    const drill = (s, min, isNew, drop) => { const c = Math.max(4, Math.round(min * k * 60 / (SEC[s].sec + 35))); add({ id: 's-' + s, title: SEC[s].name + ' soruları', sub: isNew ? `Sınavda ${SEC[s].n} soru. İlk ${c} soru kolaylardan, açıklamalı.` : `${c} yeni soru, açıklamalı.`, min: Math.max(day, min * k), go: 'drill', sec: s, n: c, ...(isNew && { easy: 1 }), drop }); };
    if (topicsDue || done('konu')) add({ id: 'konu', title: 'Konu tekrarı', sub: topicsDue ? `${Math.min(3, topicsDue)} konudan kısa test, karışık sorular` : 'Tamamlandı', min: 10, go: 'topicReview', drop: 9 });
    const pair = units[1] && units[1][1] === units[0][1], rest = units.slice(pair ? 2 : 1); if (units[0]) lesson(units[0]); if (pair) lesson(units[1], 8); // the two parts of one topic stay together
    const tactic = s => { if (!F && neu && (long(s) || owed(s))) return; const t = C.lessons.find(l => l.kind === 'tip' && l.sec === s); add({ id: 't-' + s, title: SEC[s].name + ' taktiği', sub: 'Sesli, adım adım çözüm yöntemi', min: t.min, go: 'lesson', les: t.id }); };
    for (const s of types) if (s !== 'gramer') { tactic(s); drill(s, s === 'okuma' ? 30 : 20, 1, 7); }
    rest.forEach((u, i) => lesson(u, 5 - i * .1)); /* the last one goes first when the day is too full */ extra.forEach(u => lesson(u, 0, 1));
    if (types.includes('gramer')) tactic('gramer'); // exam questions on grammar only after every topic of the day
    grammar(4);
    // reading is a quarter of the exam: once its method is known it comes back every day
    const read = H >= 120 && !types.includes('okuma'), mt = F ? F.metin || {} : !canRead || !read || zdays < 5 || !whole4 && sum() + (opened[0] ? 20 : 30) + 20 * k > H * 1.08 ? {} : opened[0] ? { r: ['b', opened[0].id] } : nextText ? { r: ['a', nextText.id], ...(whole4 && { d: ['b', nextText.id] }) } : {}; // lessons leave less room here, so a text usually takes two days, and on short days it never pushes a lesson out
    if (mt.r) textBlock(mt.r, 5.5); else if (read && (F ? F.ids.includes('s-okuma') : !tip('okuma') && free('okuma') >= 4)) drill('okuma', 25, 0, 5.5);
    if (newOk && kal || done('kal')) add({ ...patterns, drop: zdays % 2 ? 3 : 4.5 });
    if ((!neu || left <= 3) && (errors || done('hata'))) add({ id: 'hata', title: 'Yanlışlarım', sub: errors ? `${Math.min(25, errors)} soru geri döndü` : 'Tamamlandı', min: 15 * k, go: 'errors', drop: 6 });
    const last = { id: 'k2', title: 'Akşam: kelime', sub: newOk ? `${Math.floor(fresh * .6)} yeni kelime. Akşam öğrenip sabah tekrar etmek daha kalıcı.` : 'Sadece bekleyen kartlar', min: (neu ? 20 : 25) * k, go: 'cards', fresh: newOk ? Math.floor(fresh * .6) : 0 };
    if (mt.d && (F ? F.ids.includes('n-' + mt.d[1]) : sum() + 50 * k <= H * 1.04)) textBlock(mt.d, 2.5);
    for (const s of revs) if (F ? F.ids.includes('s-' + s) : sum() + 55 * k <= H * 1.04) drill(s, 25, 0, 2);
    if (!round) add(last); fit();
    const ok = all.filter(t => st.topics[t.id]?.best >= .8).length, used = B.filter(b => b.id.startsWith('s-')).map(b => b.sec);
    return { title: 'Bugünün planı', note: ok ? `${all.length} konunun ${ok} tanesinin testini geçtin.` : 'Önce ders, sonra soru. Zamanlarla başlıyorsun, her gün yeni ders ekleniyor. Bildiğin konuyu, sayfasındaki "Bunu biliyorum" ile geç.', blocks: B,
      freeze: { day: today, v: neu ? 3 : 2, at: now, ...(neu && { cold }), path: 'sifir', main: used[0], second: used[1], third: used[2], tops: [...new Set(units.map(u => u[1]))], units, types, revs, fresh, kal, ...(mt.r && { metin: mt }), ids: B.map(b => b.id) } };
  }
}
