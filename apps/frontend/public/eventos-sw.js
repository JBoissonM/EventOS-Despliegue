const CACHE = "eventos-offline-v1";
const OFFLINE = new URL("eventos-offline.html", self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(OFFLINE, { cache: "reload", credentials: "omit" }))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("eventos-offline-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || request.mode !== "navigate" || url.origin !== self.location.origin || /(?:^|\/)api(?:\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const fallback = await caches.match(OFFLINE, { cacheName: CACHE });
    return fallback || new Response("Sin conexión. Vuelve a intentarlo cuando recuperes Internet.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }));
});
