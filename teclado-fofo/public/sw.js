const CACHE = "teclado-da-yana-v4";
const FILES = ["/", "/index.html", "/manifest.webmanifest", "/icon-180.png", "/icon-192.png", "/icon-512.png", "/fonts/bagel-fat-one-latin-ext.woff2", "/fonts/bagel-fat-one-latin.woff2", "/fonts/baloo-2-latin-ext.woff2", "/fonts/baloo-2-latin.woff2", "/fonts/bangers-latin-ext.woff2", "/fonts/bangers-latin.woff2", "/fonts/boogaloo-latin.woff2", "/fonts/bubblegum-sans-latin-ext.woff2", "/fonts/bubblegum-sans-latin.woff2", "/fonts/cherry-bomb-one-latin-ext.woff2", "/fonts/cherry-bomb-one-latin.woff2", "/fonts/chewy-latin.woff2", "/fonts/coiny-latin-ext.woff2", "/fonts/coiny-latin.woff2", "/fonts/eater-latin-ext.woff2", "/fonts/eater-latin.woff2", "/fonts/fontdiner-swanky-latin.woff2", "/fonts/fredoka-latin-ext.woff2", "/fonts/fredoka-latin.woff2", "/fonts/fuzzy-bubbles-latin-ext.woff2", "/fonts/fuzzy-bubbles-latin.woff2", "/fonts/gaegu-latin.woff2", "/fonts/gloria-hallelujah-latin-ext.woff2", "/fonts/gloria-hallelujah-latin.woff2", "/fonts/grandstander-latin-ext.woff2", "/fonts/grandstander-latin.woff2", "/fonts/lilita-one-latin-ext.woff2", "/fonts/lilita-one-latin.woff2", "/fonts/luckiest-guy-latin-ext.woff2", "/fonts/luckiest-guy-latin.woff2", "/fonts/mystery-quest-latin-ext.woff2", "/fonts/mystery-quest-latin.woff2", "/fonts/patrick-hand-latin-ext.woff2", "/fonts/patrick-hand-latin.woff2", "/fonts/ranchers-latin-ext.woff2", "/fonts/ranchers-latin.woff2", "/fonts/rubik-bubbles-latin-ext.woff2", "/fonts/rubik-bubbles-latin.woff2", "/fonts/rubik-gemstones-latin-ext.woff2", "/fonts/rubik-gemstones-latin.woff2", "/fonts/rubik-wet-paint-latin-ext.woff2", "/fonts/rubik-wet-paint-latin.woff2", "/fonts/schoolbell-latin.woff2", "/fonts/short-stack-latin.woff2", "/fonts/sigmar-one-latin-ext.woff2", "/fonts/sigmar-one-latin.woff2", "/fonts/sniglet-latin-ext.woff2", "/fonts/sniglet-latin.woff2", "/fonts/titan-one-latin-ext.woff2", "/fonts/titan-one-latin.woff2"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match("/index.html")))
  );
});
