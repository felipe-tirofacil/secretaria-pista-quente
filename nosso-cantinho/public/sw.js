/* Nosso Cantinho nosso-cantinho-notificacoes-icone-proprio-20261230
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

self.addEventListener("push", function (e) {
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = { body: e.data ? e.data.text() : "" }; }
  var title = data.title || "Nosso Cantinho";
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || "Tem novidade esperando por você.",
    icon: data.icon || "/icon-192.png",
    badge: data.badge || "/favicon-32.png",
    tag: data.tag || "nosso-cantinho",
    renotify: true,
    data: { url: data.url || "/" }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil((async function () {
    var list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (var i = 0; i < list.length; i++) {
      if ("focus" in list[i]) { await list[i].focus(); if ("navigate" in list[i]) await list[i].navigate(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});
