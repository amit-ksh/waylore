// Lets a saved city open without a connection. It stores nothing by itself: src/offline.ts fills the
// caches when someone saves a city. Until then every request simply goes to the network.
// Hosts send "Vary: Origin", which would stop a saved copy matching the same file asked for another way.
const saved = (what) => caches.match(what, { ignoreVary: true });
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate" && url.origin === location.origin) {
    e.respondWith(fetch(request).catch(async () => (await saved("/index.html")) ?? Response.error()));
  } else if (url.origin === location.origin && url.pathname.startsWith("/assets/")) {
    e.respondWith(saved(request.url).then((hit) => hit ?? fetch(request)));
  } else if (url.origin === location.origin || url.hostname.endsWith(".wikimedia.org")) {
    e.respondWith(fetch(request).catch(async () => (await saved(request.url)) ?? Response.error()));
  }
});
