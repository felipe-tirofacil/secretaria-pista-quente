/* Nosso Cantinho nosso-cantinho-album-form-compacto-20261228
   Service worker sem cache: nunca guarda pagina nem API, para o
   iPhone/PWA nao prender uma versao velha. Tudo vem da rede. */
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      await Promise.all(keys.map(function (k) { return caches.delete(k); }));
    } catch (err) {}
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request, { cache: "no-store" }).catch(function (err) {
      if (e.request.mode === "navigate") {
        return new Response(
          "<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Nosso Cantinho</title><body style=\"font-family:sans-serif;text-align:center;padding:40px 20px;color:#5b1026\"><h2>💕 Nosso Cantinho</h2><p>Sem internet agora. Confira a conexão e toque em Atualizar.</p><button onclick=\"location.reload()\" style=\"font-size:18px;padding:14px 22px;border:0;border-radius:14px;background:#8e1e3f;color:#fff;font-weight:800\">↻ Atualizar</button></body></html>",
          { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
        );
      }
      throw err;
    })
  );
});
