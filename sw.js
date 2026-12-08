// Hält die App-Oberfläche offline verfügbar. Höhendaten und Suche brauchen weiterhin Netz, Karten nur ohne Offline-Download.
// Gespeicherte Waldwege (Cache "lwf-trk-…") bleiben bei Updates erhalten.
// Bei jeder neuen Version die Nummer in CACHE erhöhen, damit alle Geräte das Update laden.
const CACHE = "lwf-v36";
// Offline gespeicherte Kartenkacheln (index.html: offSave). Bleiben bei Updates erhalten.
const TILES = "lwf-tiles";
const TILE_HOSTS = ["geo4.service24.rlp.de", "sgx.geodatenzentrum.de", "s3.amazonaws.com"]; // Karten (RLP, BKG) und Geländedaten (Terrain Tiles)
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icon-192.png",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TILES && !k.startsWith("lwf-trk")).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const isShell = u.origin === location.origin || u.hostname === "cdnjs.cloudflare.com";
  if (TILE_HOSTS.includes(u.hostname)) { // gespeicherte Kachel zuerst, sonst Netz
    e.respondWith(caches.open(TILES).then(c => c.match(e.request, { ignoreVary: true })).then(r =>
      r && !(r.type === "opaque" && e.request.mode === "cors") ? r : fetch(e.request)));
    return;
  }
  if (!isShell) return; // übrige Kacheln, Höhen, Suche immer live
  e.respondWith(
    fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
