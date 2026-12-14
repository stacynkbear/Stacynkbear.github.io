// Cache name follows precache.json so a recipe publish replaces the old shell.
// Current shell: 8a9c9e8a4bf4
const FALLBACK_URLS = [
  "/",
  "/index.html",
  "/recipes/",
  "/recipes/index.html",
  "/recipes/new/",
  "/recipes/new/index.html",
  "/recipes/view/",
  "/recipes/view/index.html",
  "/recipes/edit/",
  "/recipes/edit/index.html",
  "/pantry/",
  "/pantry/index.html",
  "/grocery/",
  "/grocery/index.html",
  "/settings/",
  "/settings/index.html",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable.png",
  "/apple-touch-icon.png",
  "/icon.png",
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
        // The dev server has no precache list. Known routes are enough to install.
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
    url.pathname.startsWith("/_next/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webmanifest") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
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
  const url = new URL(request.url)
  let path = url.pathname
  if (!path.endsWith("/")) path = `${path}/`
  const candidates = [request, path, `${path}index.html`, url.pathname, "/"]
  for (const candidate of candidates) {
    const hit = await cache.match(candidate)
    if (hit) return hit
  }
  return new Response("Clover is not available offline yet. Open it once while you have a signal.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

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
