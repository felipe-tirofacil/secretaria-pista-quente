// Service worker do aplicativo do atleta (28/12/2026): permite instalar
// na tela inicial (Android/Chrome) e abre rápido. Nunca guarda dados da
// conta: /api/ sempre vai à rede; só a casca e os arquivos de leitura
// do CRAF (/ocr/) ficam em cache.
const CACHE = "atleta-v6-notificacoes-corrigido-20261230";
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

// Notificações do atleta (29/12/2026): competição nova e ranking,
// com posição para 1º, 2º e 3º. Toque abre o aplicativo do atleta.
self.addEventListener("push", (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch { dados = {}; }
  const titulo = dados.title || "Atleta Tiro Fácil";
  event.waitUntil(self.registration.showNotification(titulo, {
    body: dados.body || "Toque para abrir o aplicativo do atleta.",
    icon: "/atleta-icon-192.png",
    badge: "/atleta-icon-192.png",
    tag: dados.tag || "atleta",
    renotify: true,
    silent: false,
    timestamp: Date.now(),
    data: { url: dados.url || "/atleta" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || "/atleta";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (janelas) => {
      for (const janela of janelas) {
        if (new URL(janela.url).pathname.startsWith("/atleta")) {
          const alvo = new URL(destino, self.location.origin).href;
          if (janela.url !== alvo && "navigate" in janela) await janela.navigate(alvo).catch(() => null);
          if ("focus" in janela) return janela.focus();
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});

// Se o aparelho trocar a assinatura de push (ex.: iPhone renovou o
// endpoint), reassina com a mesma chave e salva no servidor na hora,
// sem depender de o atleta abrir o aplicativo. A rota aceita a
// sessão mesmo com a trava bloqueada.
self.addEventListener("pushsubscriptionchange", (event) => {
  const antiga = event.oldSubscription;
  const chave = antiga && antiga.options ? antiga.options.applicationServerKey : null;
  event.waitUntil((async () => {
    try {
      const nova = event.newSubscription || await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: chave,
      });
      await fetch("/api/atleta/notificacoes/ativar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: nova.toJSON() }),
      });
      if (antiga && antiga.endpoint !== nova.endpoint) {
        await fetch("/api/atleta/notificacoes/desativar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: antiga.endpoint }),
        });
      }
    } catch { /* o cartão de notificações ressincroniza ao abrir */ }
  })());
});
