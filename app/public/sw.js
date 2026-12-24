/* Offline support. The page shell and static data are cached as they are used, map tiles are kept
   (including the area saved with the "save map" button), Firestore has its own device cache. */
const V = 'v1'
const SHELL = 'shell-' + V
const STATIC = 'static-' + V
const TILES = 'tiles-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(['/', '/manifest.webmanifest'])).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => ![SHELL, STATIC, TILES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const put = async (name, req, res) => {
  if (res && res.ok) (await caches.open(name)).put(req, res.clone())
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Map tiles: cache first, the tile never changes.
  if (/tile\.opentopomap\.org$/.test(url.hostname)) {
    e.respondWith(
      caches.open(TILES).then(async (c) => (await c.match(req)) || fetch(req).then((r) => ((r.ok || r.type === 'opaque') && c.put(req, r.clone()), r)).catch(() => Response.error())),
    )
    return
  }
  if (url.origin !== location.origin) return

  // Pages: network first, fall back to the cached app shell (single page app).
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => put(SHELL, '/', r)).catch(() => caches.match('/')))
    return
  }
  // Hashed build files never change: cache first.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(req).then((m) => m || fetch(req).then((r) => put(STATIC, req, r))))
    return
  }
  // Images and data (routes, trails, graph): serve the cached copy and refresh it in the background.
  if (/^\/(img|data)\//.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
    e.respondWith(
      caches.match(req).then((m) => {
        const net = fetch(req).then((r) => put(STATIC, req, r)).catch(() => m)
        return m || net
      }),
    )
  }
})
