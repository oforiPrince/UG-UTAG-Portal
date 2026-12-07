const CACHE = "ug-utag-public-v3";
const OFFLINE_PAGE = "/offline-fallback.html";
const PUBLIC_SECTIONS = new Set([
  "", "about", "contact", "events", "gallery", "leadership", "news",
  "offline", "resources", "search",
]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.add(new Request(new URL(OFFLINE_PAGE, self.location.origin), { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => /^ug-utag-public-v\d+$/.test(name) && name !== CACHE)
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !PUBLIC_SECTIONS.has(url.pathname.split("/")[1])) return;

  // Next.js documents, route payloads and chunks must come from the same build.
  // Only the standalone offline page can be served from this cache.
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(OFFLINE_PAGE)) ?? Response.error();
  }));
});
