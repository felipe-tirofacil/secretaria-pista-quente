/* Service worker da Área da Paciente (28/12/2026): só ajuda o Android a
   oferecer a instalação direta na tela inicial. Sem cache e sem guardar
   dado nenhum da paciente: toda busca vai direto à rede. Escopo
   /paciente, registrado só pela página da paciente. */
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request));
});
