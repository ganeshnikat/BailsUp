// Keeps a copy of the app on the device so it opens without a connection.
// Add any new file the app needs to this list.
const CACHE = 'cricket-scorer';
const FILES = ['./', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const urls = FILES.map(f => new URL(f, self.registration.scope).href);
const home = urls[0];

// all files or none, so an update cut off by poor signal never mixes old and new versions
async function download() {
  const replies = await Promise.all(urls.map(u => fetch(u, { cache: 'no-cache' })));
  if (replies.some(r => !r.ok)) throw new Error('Download failed');
  const cache = await caches.open(CACHE);
  // no-cache: otherwise the browser can keep reusing its own older copy after an update
  await Promise.all(replies.map((r, k) => cache.put(urls[k], new Response(r.body, {
    headers: { 'Content-Type': r.headers.get('Content-Type'), 'Cache-Control': 'no-cache' }
  }))));
}

self.addEventListener('install', e => e.waitUntil(download().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// the page asks for this once it has loaded; the new version shows the next time the app opens
self.addEventListener('message', e => {
  if (e.data === 'update') e.waitUntil(download().catch(() => {}));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.search = url.hash = '';
  const key = url.href === `${home}index.html` ? home : url.href;
  if (!urls.includes(key)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => hit || fetch(e.request)));
});
