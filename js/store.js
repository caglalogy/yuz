// Local-first event log (IndexedDB) with optional account sync over the Supabase HTTP API.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export const cloud = !!(SUPABASE_URL && SUPABASE_KEY);
const LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
export const prefs = LS;
let session = LS.get('yuz.session'), db, listeners = new Set(), syncing = null, timer;
export const user = () => session?.user || null;
export const onSync = f => listeners.add(f);
const emit = s => listeners.forEach(f => f(s));

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const dbName = () => 'yuz-' + (user()?.id || 'local');
async function open() {
  if (db?.name === dbName()) return db;
  db?.close();
  const r = indexedDB.open(dbName(), 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('events', { keyPath: 'id' }).createIndex('dirty', 'dirty'); r.result.createObjectStore('meta'); };
  return db = await req(r);
}
const tx = async (s, m = 'readonly') => (await open()).transaction(s, m).objectStore(s);
export const allEvents = async () => req((await tx('events')).getAll());
export async function add(kind, data, ts = Date.now()) {
  const e = { id: crypto.randomUUID(), ts, kind, data, dirty: 1 };
  await req((await tx('events', 'readwrite')).put(e));
  clearTimeout(timer); timer = setTimeout(sync, 1500);
  return e;
}
export async function importEvents(list) { const s = await tx('events', 'readwrite'); for (const e of list) s.put({ ...e, dirty: 1 }); await new Promise((ok, no) => { s.transaction.oncomplete = ok; s.transaction.onerror = no; }); }

// ---------- account ----------
const TR = [[/invalid login/i, 'E-posta ya da şifre yanlış.'], [/already registered|already exists/i, 'Bu e-postayla bir hesap var. Giriş yap.'], [/invite|database error saving/i, 'Davet kodu yanlış.'], [/password/i, 'Şifre en az 8 karakter olmalı.'], [/rate|too many/i, 'Çok fazla deneme oldu. Birkaç dakika sonra tekrar dene.'], [/not confirmed/i, 'E-postana gelen onay bağlantısına tıkla, sonra giriş yap.']];
const human = m => (TR.find(([r]) => r.test(m)) || [0, 'Bir sorun çıktı, tekrar dene. (' + m + ')'])[1];
async function call(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  let r;
  try { r = await fetch(SUPABASE_URL + path, { method, headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(auth && session ? { Authorization: 'Bearer ' + session.access_token } : {}), ...headers }, body: body && JSON.stringify(body) }); }
  catch { throw Object.assign(new Error('İnternet yok.'), { offline: true }); }
  const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { }
  if (!r.ok) throw Object.assign(new Error(human(j?.msg || j?.message || j?.error_description || r.statusText || String(r.status))), { status: r.status });
  return j;
}
async function setSession(j) {
  session = j?.access_token ? { access_token: j.access_token, refresh_token: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000, user: { id: j.user.id, email: j.user.email, name: j.user.user_metadata?.name } } : null;
  LS.set('yuz.session', session); await open();
}
// work done before there was an account moves into it once, so the next person on this device does not inherit it
async function adopt(local) {
  if (!local.length) return;
  await importEvents(local);
  const r = indexedDB.open('yuz-local', 1); const d = await req(r); const t = d.transaction('events', 'readwrite'); t.objectStore('events').clear();
  await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = no; }); d.close();
}
export async function signUp(name, email, password, invite) {
  const local = await allEvents();
  const j = await call('/auth/v1/signup', { method: 'POST', auth: false, body: { email, password, data: { name, invite } } });
  if (!j.access_token) return { confirm: true };
  await setSession(j); await adopt(local); await sync(); return {};
}
export async function signIn(email, password, keep) { const local = keep ? await allEvents() : []; await setSession(await call('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email, password } })); await adopt(local); await sync(); }
export async function signOut() { try { await sync(); } catch { } try { await call('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { } await setSession(null); }
export async function changePassword(password) { await fresh(); await call('/auth/v1/user', { method: 'PUT', body: { password } }); }
async function fresh() {
  if (session.exp > Date.now()) return;
  try { await setSession(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: { refresh_token: session.refresh_token } })); }
  catch (e) { if (!e.offline && e.status < 500) { session = { ...session, expired: true }; } throw e; }
}

// ---------- sync: push unsent events, pull the rest ----------
export function sync() {
  if (!cloud || !session) return Promise.resolve(false);
  return syncing ||= run().finally(() => syncing = null);
}
async function run() {
  emit('busy');
  try {
    await fresh();
    const dirty = await req((await tx('events')).index('dirty').getAll(1));
    for (let i = 0; i < dirty.length; i += 200) {
      const part = dirty.slice(i, i + 200);
      await call('/rest/v1/events?on_conflict=user_id,id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: part.map(({ id, ts, kind, data }) => ({ id, ts, kind, data })) });
      const s = await tx('events', 'readwrite'); for (const e of part) s.put({ ...e, dirty: 0 });
    }
    let cur = await req((await tx('meta')).get('cursor')) || 0, got = 0;
    const have = new Set(await req((await tx('events')).getAllKeys()));
    for (let from = Math.max(0, cur - 300); ;) { // small overlap: a slower writer may commit a lower seq later
      const rows = await call(`/rest/v1/events?select=seq,id,ts,kind,data&seq=gt.${from}&order=seq.asc&limit=1000`);
      const s = await tx('events', 'readwrite');
      for (const { seq, ...e } of rows) { if (!have.has(e.id)) { s.put({ ...e, dirty: 0 }); have.add(e.id); got++; } from = cur = Math.max(cur, seq); }
      if (rows.length < 1000) break;
    }
    await req((await tx('meta', 'readwrite')).put(cur, 'cursor'));
    emit(got ? 'new' : 'ok'); return got > 0;
  } catch (e) { emit(e.offline ? 'offline' : session?.expired ? 'expired' : 'error'); return false; }
}
