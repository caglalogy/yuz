// Offline support. Bump V on every release so phones pick up the new files.
const V = 'yuz-24';
const DERS = 'dort yan cumle ceviri okuma diyalog yakin paragraf bozan z-harita z-genis z-gecmis z-perfect z-pastperf z-gelecek z-uyum m-guc m-zorunluluk m-tahmin m-gecmis p-edilgen p-rapor f-mastar f-cati f-kisaltma c-sifat c-isim c-kosul c-wish b-sistem b-zitlik b-neden b-zamankosul b-ekleme b-ikili e-fiil e-sifatisim e-zamanyer i-miktar i-karsilastirma i-zamir i-artikel i-ekler s-uzun s-devrik'.split(' ');
const FILES = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/main.js', 'js/ui.js', 'js/run.js', 'js/engine.js', 'js/plan.js', 'js/topics.js', 'js/ders.js', 'js/tasks.js', 'js/words.js', 'js/metin.js', 'js/play.js', 'js/gloss.js', 'js/kalip.js', 'js/kart.js', 'js/tags.js', 'js/gun.js', 'js/odul.js', 'js/store.js', 'js/config.js', 'fonts/archivo-latin-wght-normal.woff2', 'fonts/archivo-latin-ext-wght-normal.woff2', 'icons/192.png', 'icons/180.png', ...['items', 'passages', 'words', 'vocab', 'skills', 'lessons', 'mocks', 'method', 'topics', 'feed', 'gloss', 'kalip', 'metin'].map(n => 'data/' + n + '.json'), ...DERS.map(n => `data/ders/${n}.json`)];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== 'yuz-ses').map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/ses/')) { e.respondWith(sound(e.request)); return; }
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
// recordings are stored when a lesson is opened, not at install; players ask for them in pieces, so a stored one is cut here
async function sound(req) {
  const hit = await (await caches.open('yuz-ses')).match(req.url); if (!hit) return fetch(req);
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || ''); if (!m) return hit;
  const b = await hit.arrayBuffer(), n = b.byteLength, from = m[1] ? +m[1] : n - +m[2], to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  return new Response(b.slice(from, to + 1), { status: 206, headers: { 'Content-Type': 'audio/mp4', 'Content-Range': `bytes ${from}-${to}/${n}`, 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes' } });
}
