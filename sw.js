// FallShell service worker: keeps the shell's own files so it opens offline. Network first, so an update is never
// hidden behind an old copy (and an old cached module can never run beside a new page); the cache answers only when
// the network cannot. Requests outside the shell's own folder (the tools' pages, fonts, the helpers) pass untouched.
const CACHE = 'fallshell-v2';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './foldkit.js',
  './src/shell.mjs', './src/shellcase.mjs', './data/basis.json', './receipts/gate.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })
      .then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
