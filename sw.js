/* Repo Kit service worker.
   It keeps a copy of the page shell so the app opens offline.
   It never touches api.github.com, and it never sees the token. */

const CACHE = "repo-kit-v1";

const SHELL = [
  "./",
  "index.html",
  "privacy.html",
  "404.html",
  "styles.css",
  "app.js",
  "share.js",
  "manifest.webmanifest",
  "vendor/octokit.js",
  "og-image.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // network first, so a new deploy shows on the next load; cache is the offline fallback
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((hit) => hit || (request.mode === "navigate" ? caches.match("index.html") : Response.error()))
      )
  );
});
