// What is wrong with a wrong option. Every wrong option of six question types carries one code in items.json (`chg`), or two when a second name is just as right.
// The names are the ones the lessons use, and each leads to the stop of the lesson that teaches it.
const four = { // the four questions of the method lesson
  e: ['Bilgi eklenmiş', 'dort-2'], k: ['Kişi ya da şey değişmiş', 'dort-3'], b: ['Bağ değişmiş', 'dort-4'], g: ['Güç değişmiş', 'dort-5'], y: ['Tersini söylüyor', 'dort-5'], z: ['Zaman değişmiş', 'yakin-5'],
  d: ['Kapsam tutmuyor', 'okuma-5'], s: ['Sorulan bu değil', 'okuma-2'], a: ['Ana haber kaymış', 'ceviri-1'], x: ['Bilgi eksik', 'ceviri-4'],
};
export const GROUPS = [
  { id: 'dort', name: 'Okuma, çeviri ve yakın anlam', secs: ['okuma', 'ceviri', 'yakin'], ask: 'Senin şıkkında ne değişmiş?', by: four },
  { id: 'cumle', name: 'Cümle tamamlama', secs: ['cumle'], ask: 'Senin şıkkın neden tutmuyor?', by: { b: ['Bağ uymuyor', 'cumle-3'], c: ['Öteki yarıyla çelişiyor', 'cumle-2'], n: ['Konu kaymış', 'cumle-3'], t: ['Zaman ya da kalıp uymuyor', 'cumle-4'] } },
  { id: 'diyalog', name: 'Diyalog', secs: ['diyalog'], ask: 'Senin şıkkın neden tutmuyor?', by: { v: ['Ayrıntısı eksik', 'diyalog-3'], t: ['Tepki tutmuyor', 'diyalog-1'], q: ['Başka soruyu soruyor', 'diyalog-2'], c: ['Sonraki sözle çelişiyor', 'diyalog-1'], l: ['Önceki söze cevap değil', 'diyalog-3'], u: ['Konuşanın tutumuna ters', 'diyalog-4'] } },
  { id: 'paragraf', name: 'Paragraf tamamlama', secs: ['paragraf'], ask: 'Senin şıkkın neden tutmuyor?', by: { l: ['Yalnız öncekine uyuyor', 'paragraf-5'], n: ['Aynı konu, başka soru', 'paragraf-5'], h: ['Erken haber', 'paragraf-5'], c: ['Ters düşüyor', 'paragraf-5'], i: ['Kendi izi boşta', 'paragraf-2'] } },
];
const OF = Object.fromEntries(GROUPS.flatMap(g => g.secs.map(s => [s, g])));
export const groupOf = q => OF[q.sec];
export const codes = (q, o) => q.chg?.[o] || '';
export const nameOf = (q, o) => { const c = codes(q, o); return c ? groupOf(q).by[c[0]][0] : ''; };
// the names offered as an answer: those that are common in this kind of question, and always the true one
const OFFER = { ceviri: 'akbgyz', yakin: 'ekbgyz', whole: 'edygk', okuma: 'ekbgy', paragraf: 'lnch', diyalog: 'vtclu' };
export const offer = (q, o) => { const g = groupOf(q), l = [...(OFFER[q.sec === 'okuma' && /main|purpose/.test(q.skill) ? 'whole' : q.sec] || Object.keys(g.by).join(''))]; for (const c of codes(q, o)) if (!l.includes(c)) l.push(c); return l.map(c => [c, g.by[c][0]]); };
// when the gap of a dialogue is a question, nearly every wrong option fails in the same way, so there is nothing to guess
export const askable = (q, o) => o !== q.ans && !!codes(q, o) && q.skill !== 'd-ask';
// the last mistakes of each group, counted by the main code
export const LAST = 20, FEW = 5;
export function tally(events, byId) {
  const seen = Object.fromEntries(GROUPS.map(g => [g.id, []]));
  for (const { kind, data: d } of [...events].sort((a, b) => a.ts - b.ts)) { if (kind !== 'ans' || d.ok) continue; const q = byId[d.item], c = q && codes(q, d.choice); if (c) seen[groupOf(q).id].push(c[0]); }
  return GROUPS.map(g => { const l = seen[g.id].slice(-LAST), n = {}; for (const c of l) n[c] = (n[c] || 0) + 1; return { ...g, n: l.length, top: Object.entries(n).sort((a, b) => b[1] - a[1]) }; });
}
