// Small helpers shared by every screen.
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// content markup: [[underlined]]
export const rich = s => esc(s).replace(/\[\[(.+?)\]\]/g, '<u>$1</u>');
// Turkish explanations: «english» and **important**
export const md = s => esc(s).replace(/(^|[\s(«])-(?=\p{L})/gu, '$1-\u2060').replace(/«(.+?)»/g, '<i lang="en">$1</i>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
export function lit(text, marks = []) { // highlight clue fragments
  let h = rich(text);
  for (const m of marks) { const k = rich(m); if (k && h.includes(k)) h = h.replace(k, '<mark>' + k + '</mark>'); }
  return h;
}
// the chosen option appears inside the gap, as on the real e-YDS screen
export const gapify = h => h.replace(/(\(\d\)\s*)?-{3,}/g, '<span class="gap">$&</span>');
export function fill(text, opt, gap, h = rich(text)) {
  if (gap) return gapify(h.replace(new RegExp('\\(' + gap + '\\)\\s*-{3,}'), () => `<ins>(${gap}) ${opt == null ? '\u2013\u2013\u2013\u2013' : rich(opt)}</ins>`));
  if (opt == null) return gapify(h);
  const n = (h.match(/-{3,}/g) || []).length, p = opt.split(/\s*\/\s*/); let k = 0;
  return h.replace(/-{3,}/g, () => `<ins>${rich(n > 1 && p.length === n ? p[k++] : opt)}</ins>`);
}
export const sentences = t => t.split(/(?<=[.!?]["”’)]?)\s+(?=[A-Z“"(\[])/);
// an example sentence around the tested form, never inside a longer word (do, not doses); other: the second sentence, kept back until the word is nearly learned
export const around = (w, other) => { const s = other && w.ex2 || w.ex, i = s.search(new RegExp('(?<![\\p{L}-])' + w.form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}-])', 'u')), k = i < 0 ? s.indexOf(w.form) : i; return [s.slice(0, k), w.form, s.slice(k + w.form.length)].map(esc); };
export const mmss = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
export const fmt = n => String(n).replace('.', ',');
export const hush = () => $('#toast').classList.remove('on');
let tt; export function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 3200); }
export const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const trDate = (k, o = { day: 'numeric', month: 'long', weekday: 'long' }) => new Date(k + 'T12:00').toLocaleDateString('tr-TR', o);
export const ICON = {
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  say: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z M16.5 9a4 4 0 010 6 M19 6.5a8 8 0 010 11"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
};

// ---------- speech: Turkish narration with English inserts written as «english» ----------
const synth = globalThis.speechSynthesis; let voices = [];
const load = () => voices = synth?.getVoices() || []; load(); synth?.addEventListener?.('voiceschanged', load);
const pick = l => { const v = voices.filter(v => v.lang.replace('_', '-').startsWith(l)); const good = /premium|enhanced|siri|gelişmiş|daniel|serena|kate|samantha|yelda|google/i; return v.find(x => good.test(x.name)) || v[0]; };
export const canSpeak = !!synth;
// one voice at a time: whatever replaces or leaves the page silences it, including the parts still waiting in line
let turn = 0, tape; export const quiet = () => { turn++; synth?.cancel(); tape?.pause(); };
export function speak(text, { lang = 'tr', rate = 1, done } = {}) {
  if (!synth) { done?.(false); return () => { }; }
  quiet(); const mine = turn;
  const parts = text.split(/«(.+?)»/).map((t, i) => [t.trim(), i % 2 ? 'en' : lang]).filter(p => /[\p{L}\p{N}]/u.test(p[0]));
  const next = i => {
    if (mine !== turn) return; if (i >= parts.length) { done?.(true); return; }
    const u = new SpeechSynthesisUtterance(parts[i][0]), v = pick(parts[i][1] === 'en' ? 'en-GB' : 'tr') || pick(parts[i][1]);
    u.lang = parts[i][1] === 'en' ? 'en-GB' : 'tr-TR'; if (v) u.voice = v; u.rate = rate * (parts[i][1] === 'en' ? .92 : 1.02);
    u.onend = () => next(i + 1); u.onerror = () => { if (mine === turn) { turn++; done?.(false); } }; synth.speak(u);
  };
  next(0);
  return () => { if (mine === turn) quiet(); };
}

// ---------- recorded narration: one clip per scene, named by a hash of its text ----------
// one audio element for everything: iPhones let it go on by itself only after a tap has started it once
const clip = h => `ses/${h}.m4a`;
export async function keep(...l) { try { const c = await caches.open('yuz-ses'); for (const h of l) if (h && !await c.match(clip(h))) await c.add(clip(h)); } catch { } } // stored for offline use, and ready before its turn
export function tell(text, h, { done } = {}) {
  if (!h) return speak(text, { done });
  quiet(); const mine = turn, a = tape ||= new Audio(), other = () => { if (mine === turn) canSpeak ? speak(text, { done }) : done?.(false); }; // no connection and not stored: the voice of the device reads it
  a.onended = () => { if (mine === turn) done?.(true); }; a.onerror = other; a.src = clip(h);
  a.play().catch(e => { if (mine === turn && e.name !== 'NotAllowedError') other(); });
  return quiet;
}
