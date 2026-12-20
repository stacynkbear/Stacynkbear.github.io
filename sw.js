// Clover service worker (single-page build).
// Faithful adaptation of the original precaching service worker: the app
// shell is cached at install so Clover works offline and stays installable.
// The cache name follows precache.json so a new deploy replaces the old shell.
const FALLBACK_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable.png",
  "/icons/apple-touch-icon.png",
]

let activeCache = "clover-shell"

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      let urls = FALLBACK_URLS
      try {
        const response = await fetch("/precache.json", { cache: "no-store" })
        if (response.ok) {
          const manifest = await response.json()
          if (manifest && Array.isArray(manifest.urls) && manifest.urls.length > 0) {
            urls = manifest.urls
            if (typeof manifest.version === "string" && manifest.version) {
              activeCache = `clover-${manifest.version}`
            }
          }
        }
      } catch {
        // No precache list (dev server). Known routes are enough to install.
      }
      const cache = await caches.open(activeCache)
      await Promise.all(
        urls.map(async (url) => {
          try {
            const response = await fetch(url)
            if (response.ok) await cache.put(url, response)
          } catch {
            // One missing file should not block the rest of the shell.
          }
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith("clover-") && key !== activeCache)
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/recipe-photos/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webmanifest") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".ico")
  )
}

async function currentCache() {
  const keys = await caches.keys()
  const named = keys.find((key) => key === activeCache) || keys.find((key) => key.startsWith("clover-"))
  return caches.open(named || activeCache)
}

async function cachedNavigation(request) {
  const cache = await currentCache()
  let path = new URL(request.url).pathname
  if (!path.endsWith("/")) path = `${path}/`
  const candidates = [request, path, `${path}index.html`, "/"]
  for (const candidate of candidates) {
    const hit = await cache.match(candidate)
    if (hit) return hit
  }
  // Single-page app: any unknown route still boots the app shell.
  const shell = (await cache.match("/")) || (await cache.match("/index.html"))
  if (shell) return shell
  return new Response("Stacy's Kitchen is not available offline yet. Open it once while you have a signal.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Navigations: network first so deploys show up, cache fallback offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok) {
            const cache = await currentCache()
            await cache.put(request, response.clone())
          }
          return response
        } catch {
          return cachedNavigation(request)
        }
      })(),
    )
    return
  }

  // Static assets: cache first, fill the cache on first use.
  if (!isStaticAsset(url)) return

  event.respondWith(
    (async () => {
      const cache = await currentCache()
      const cached = await cache.match(request)
      if (cached) return cached
      try {
        const response = await fetch(request)
        if (response.ok) await cache.put(request, response.clone())
        return response
      } catch {
        return new Response("", { status: 504 })
      }
    })(),
  )
})