// Runs in the browser while developing: opens every stage of a lesson, answers it rightly (or wrongly) and reports what breaks.
//   const { run } = await import('/tools/solve.js'); await run(['p-edilgen'])
const wait = ms => new Promise(r => setTimeout(r, ms)), low = s => s.toLowerCase().replace(/[.,;:!?"“”()]/g, '').replace(/\s+/g, ' ').trim();
const T = ['mc', 'write', 'err', 'sort', 'match', 'order', 'find', 'kur', 'walk'];
async function solve(el, q, wrong) {
  const all = s => [...el.querySelectorAll(s)], put = (i, v) => { i.value = v; i.form.requestSubmit(); };
  if (q.t === 'mc') el.querySelector(`.opt[data-o="${wrong ? (q.ans + 1) % q.opts.length : q.ans}"]`).click();
  else if (q.t === 'write') put(el.querySelector('input'), wrong ? 'xx' : q.ans[0]);
  else if (q.t === 'err') all('.pc')[wrong ? (q.ans + 1) % all('.pc').length : q.ans].click();
  else if (q.t === 'sort') q.items.forEach(([, k], i) => { const B = all(`.so button[data-i="${i}"]`); B[wrong ? (k + 1) % B.length : k].click(); });
  else if (q.t === 'match') q.pairs.forEach((_, i) => { if (wrong) { all('.eg button[data-s="0"]:not(:disabled)')[0].click(); all('.eg button[data-s="1"]:not(:disabled)').find(b => b.dataset.i !== el.querySelector('.eg [aria-pressed=true]')?.dataset.i)?.click(); el.querySelector('.eg [aria-pressed=true]')?.click(); } all('.eg button').filter(b => b.dataset.i === String(i)).forEach(b => b.click()); });
  else if (q.t === 'order') { let rest = low(q.ans[0]); const go = () => { const B = all('.pl button:not(:disabled)').filter(b => (rest + ' ').startsWith(low(b.textContent) + ' ')).sort((a, b) => b.textContent.length - a.textContent.length)[0]; if (!B) return false; rest = rest.slice(low(B.textContent).length).trim(); B.click(); return true; }; while (rest && go()); if (rest) throw Error('order cannot be built: ' + q.ans[0]); if (wrong) el.querySelector('.ln button').click(); el.querySelector('.acts .go').click(); if (wrong) el.querySelector('.acts .go').click(); }
  else if (q.t === 'find') { (wrong ? [all('.pc').findIndex((_, i) => !q.ok.includes(i))] : q.ok).forEach(k => all('.pc')[k].click()); el.querySelector('.acts .go').click(); }
  else if (q.t === 'kur') { put(el.querySelector('textarea'), wrong ? 'my own words' : q.ans[0]); if (wrong) el.querySelector('[data-v="0"]').click(); }
  else if (q.t === 'walk') for (const s of q.steps) el.querySelector(`.wk li:last-child button[data-o="${wrong ? (s.ans + 1) % s.opts.length : s.ans}"]`).click();
}
export async function run(ids, { wrong = false, stages } = {}) {
  const topics = (await (await fetch('data/topics.json')).json()).list, out = [], bad = (...x) => out.push(x.join(' ')), miss = new Set(); let n = 0;
  addEventListener('error', e => bad('error', e.message)); addEventListener('unhandledrejection', e => bad('rejection', e.reason));
  for (const id of ids || topics.map(t => t.id)) {
    const t = topics.find(t => t.id === id), L = await (await fetch(`data/ders/${id}.json`)).json(); if (!wrong) Object.keys(localStorage).filter(k => k.startsWith('yuz.ders.' + id)).forEach(k => localStorage.removeItem(k)); else Object.keys(localStorage).filter(k => k.startsWith('yuz.ders.' + id)).forEach(k => localStorage.removeItem(k));
    for (const k of stages || ['gor', ...L.st.map((_, i) => String(i + 1)), 'oku', 'sinav', 'kur', 'ozet']) {
      location.hash = `#ders-${id}-${k}`; for (let w = 0; w < 60 && !document.querySelector('.ders h1'); w++) await wait(25); await wait(30); const at = `${id} ${k}`;
      if (!document.querySelector('.ders h1')) { bad(at, 'did not open'); continue; }
      const wide = () => { if (document.documentElement.scrollWidth > innerWidth + 1) bad(at, 'wider than the screen', document.documentElement.scrollWidth); for (const e of document.querySelectorAll('.konu *')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).overflowX === 'visible' && !e.closest('.tl')) { bad(at, 'overflow in', e.className || e.tagName, e.textContent.slice(0, 50)); break; } }; wide();
      if (/undefined|NaN|\[object/.test(document.querySelector('.ders').textContent)) bad(at, 'undefined on the page');
      if (k === 'ozet') continue;
      if (k === 'sinav') { const B = document.querySelector('[data-e="0"]'); while (B.querySelector('.acts button')) B.querySelector('.acts button').click(); for (let j = 1; j < 4; j++) { const e = document.querySelector(`[data-e="${j}"]`), q = L.exam[j]; for (const s of q.steps || []) e.querySelector(`.wk li:last-child button[data-o="${s.ans}"]`).click(); e.querySelector(`.opt[data-o="${wrong ? (q.ans + 1) % 5 : q.ans}"]`).click(); } }
      else { const l = (k === 'gor' ? [...t.warm, ...L.scene.flow] : k === 'oku' ? L.read.flow : k === 'kur' ? L.make : L.st[+k - 1].flow).filter(x => T.includes(x.t)); for (const [j, q] of l.entries()) try { await solve(document.querySelector(`[data-task="${j}"]`), q, wrong); n++; if (!document.querySelector(`[data-task="${j}"]`).classList.contains(wrong ? 'no' : 'ok')) bad(at, `activity ${j} ${q.t} ended the other way`); } catch (e) { bad(at, `activity ${j} ${q.t}`, e.message); } }
      if (k === 'kur') { document.querySelector('#tl textarea').value = 'deneme'; document.querySelector('#tl').requestSubmit(); }
      if (k === 'gor' || k === 'oku') for (const s of document.querySelectorAll('#pt span, #pt button, #pt [data-i]')) { s.click(); if (/Özel ad|bulamadım|yok\b/.test(document.querySelector('#gl').textContent)) miss.add(s.textContent); }
      await wait(20); wide(); if (!document.querySelector('.end h2')) bad(at, 'stage did not finish');
    }
  }
  return { activities: n, problems: out, words: [...miss] };
}
