// Offline support. Bump V on every release so phones pick up the new files.
const V = 'yuz-12';
const FILES = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/main.js', 'js/ui.js', 'js/run.js', 'js/engine.js', 'js/plan.js', 'js/topics.js', 'js/words.js', 'js/play.js', 'js/gloss.js', 'js/kalip.js', 'js/store.js', 'js/config.js', 'fonts/archivo-latin-wght-normal.woff2', 'fonts/archivo-latin-ext-wght-normal.woff2', 'icons/192.png', 'icons/180.png', ...['items', 'passages', 'words', 'vocab', 'skills', 'lessons', 'mocks', 'method', 'topics', 'feed', 'gloss', 'kalip'].map(n => 'data/' + n + '.json')];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
