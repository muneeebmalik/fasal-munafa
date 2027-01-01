const CACHE = "fasal-munafa-v15";
// Asset versions must match index.html (?v=13) or the offline copy goes stale.
const ASSETS = [
  ".",
  "index.html",
  "styles.css?v=13",
  "src/theme-init.js?v=13",
  "src/calc.js?v=13",
  "src/data.js?v=13",
  "src/app.js?v=13",
  "manifest.json",
  "icon.svg",
  "icon-192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network-first so new deploys show immediately; cache is the offline fallback.
// Only successful same-origin GET responses are cached (never errors, API
// calls, or cross-origin font responses).
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then(
          (cached) => cached || caches.match("index.html"),
        ),
      ),
  );
});
