// Lets the dashboard open without a connection. It stores only the page,
// icons and fonts. Training data is handled in index.html, and API calls
// are never touched here.
const SHELL = 'coach-shell-v1';
const FONTS = 'coach-fonts-v1';
const FILES = ['./', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const HOME = new URL('./', self.location).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks
      .filter(k => /^coach-(shell|fonts)-/.test(k) && k !== SHELL && k !== FONTS)
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Newest page first, so uploads to GitHub show up on the next open. If the
// network fails or takes over 4 seconds, use the stored page.
async function page(event) {
  const cache = await caches.open(SHELL);
  const net = fetch(HOME, { cache: 'no-cache' }).then(async r => {
    if (!r.ok) throw new Error(r.status);
    await cache.put(HOME, r.clone());
    return r;
  });
  event.waitUntil(net.catch(() => {}));
  const stored = await cache.match(HOME);
  if (!stored) return net;
  const slow = new Promise(res => setTimeout(() => res(stored), 4000));
  return Promise.race([net.catch(() => stored), slow]);
}

async function stored(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') await cache.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    if (url.pathname === new URL(HOME).pathname || url.pathname.endsWith('/index.html')) e.respondWith(page(e));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(stored(req, FONTS));
  } else if (url.origin === self.location.origin && /\/(manifest\.json|icon-\d+\.png)$/.test(url.pathname)) {
    e.respondWith(stored(req, SHELL));
  }
});
