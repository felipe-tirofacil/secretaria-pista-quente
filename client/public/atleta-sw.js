// Service worker do aplicativo do atleta (28/12/2026): permite instalar
// na tela inicial (Android/Chrome) e abre rápido. Nunca guarda dados da
// conta: /api/ sempre vai à rede; só a casca e os arquivos de leitura
// do CRAF (/ocr/) ficam em cache.
const CACHE = "atleta-v2";
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // dados sempre da rede
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/atleta")));
    return;
  }
  if (url.pathname.startsWith("/ocr/") || /\.(?:js|css|png|jpg|webp|svg)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copia));
        }
        return res;
      })),
    );
  }
});
