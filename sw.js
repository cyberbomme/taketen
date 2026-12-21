/*
 * Service Worker von Take Ten: App-Dateien offline (Cache zuerst).
 * Neue Version: VERSION hier, ?v= in APP, index.html und DATEIEN (app.js) erhöhen. cache: "reload" umgeht den HTTP-Cache.
 * Pfade relativ zum Ort von sw.js, damit die App unter jeder Adresse läuft (GitHub Pages: /taketen/).
 */
const VERSION = "taketen-8";
const BASIS = new URL("./", self.location).pathname;
const APP = ["index.html", "app.js?v=7", "app.css?v=7", "texte.js?v=7", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((namen) => Promise.all(namen.filter((n) => n.startsWith("taketen-") && n !== VERSION).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(BASIS)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const startseite = url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
    const treffer = await cache.match(startseite ? "index.html" : e.request);
    return treffer || fetch(e.request);
  })());
});
