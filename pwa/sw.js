// The version includes the app, manifest, icons and this worker. Never cache user files.
const prefix = 'pagecut:' + self.registration.scope + ':'
const cacheName = prefix + '__PAGECUT_VERSION__'
const scope = new URL(self.registration.scope)
const shell = new URL('index.html', scope).href
const assets = ['index.html', 'manifest.webmanifest', 'pagecut-192.png', 'pagecut-512.png'].map(
  (path) => new URL(path, scope).href
)

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.addAll(assets.map((url) => new Request(url, { cache: 'reload', credentials: 'omit' })))
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((k) => k.startsWith(prefix) && k !== cacheName).map((k) => caches.delete(k))
      )
      await self.clients.claim()
    })()
  )
})

// Only a user action in the idle workspace can request an immediate upgrade.
self.addEventListener('message', (event) => {
  if (event.data === 'activate-pagecut') event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== scope.origin) return
  const key =
    request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL(shell).pathname)
      ? shell
      : url.href
  if (!assets.includes(key)) return
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(key))
      .then((hit) => hit || fetch(request))
  )
})
