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

/* ---- Push notifications (Firebase Cloud Messaging web push) ---- */
self.addEventListener('push', (e) => {
  let p = {}
  try {
    p = e.data ? e.data.json() : {}
  } catch {
    /* not JSON */
  }
  const n = p.notification || {}
  const d = p.data || {}
  const title = n.title || d.title || 'ואל טורנס 2027'
  e.waitUntil(
    self.registration.showNotification(title, {
      body: n.body || d.body || '',
      icon: '/img/icon-192.png',
      badge: '/img/icon-192.png',
      tag: d.tag || 'ski2027',
      data: {url: d.url || '/'},
      requireInteraction: d.kind === 'sos',
      dir: 'rtl',
      lang: 'he',
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || '/'
  e.waitUntil(
    self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((cs) => {
      for (const c of cs) if ('focus' in c) return c.navigate(url).then(() => c.focus())
      return self.clients.openWindow(url)
    }),
  )
})
