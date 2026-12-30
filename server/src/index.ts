// ---------------------------------------------------------------------------
// Secretaria Pista Quente — servidor Bun (Railway)
//  - Serve o cliente React estatico (client/dist, quando existir)
//  - API REST em /api/* (server/src/routes.ts)
//  - Webhook da Kiwify em POST /webhooks/kiwify (HMAC-SHA1, idempotente)
//  - Paginas geradas em /paginas/<slug>/ e uploads em /api/uploads/*
// ---------------------------------------------------------------------------
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { getDb, dataDir } from "./db";
import { handleApi, handlePublicCampanha, handlePublicGovTerm, handlePublicResidenciaTerm, handlePublicTerm, json } from "./routes";
import { handleKiwifyEvent, isValidSignature, parseKiwifyPayload } from "./kiwify";
import { handleAsaasWebhook } from "./asaas";
import { handleJoiceApi, JOICE_SECURITY_HEADERS } from "./joice";
import {
  findConfigByVerifyToken,
  findValidAppSecret,
  processWhatsAppWebhook,
} from "./whatsapp";
import { scheduleBackups } from "./backup";
import { scheduleDailyUpdates } from "./dailyUpdates";
import { agendarAvisosDocumentos } from "./atletaPush";
import { uploadPath } from "./storage";

const PORT = Number(process.env.PORT ?? 3000);
const CLIENT_DIST = join(import.meta.dir, "../../client/dist");
// Pagina principal da Tiro Fácil (artefato tiro-facil-pagina-principal),
// servida direto no dominio tirofacil.com.br, sem redirecionamento para o
// muse.ai. Os arquivos ficam em main-page/ (copia do build do artefato) e
// so sao servidos quando o Host e tirofacil.com.br (ou www). Qualquer outro
// host continua servindo a Secretaria normalmente.
const MAIN_PAGE_DIR = join(import.meta.dir, "../../main-page");
const MAIN_PAGE_HOSTS = new Set(["tirofacil.com.br", "www.tirofacil.com.br"]);
// Pagina premium de Felipe Cruz (artefato formulario-de-laudo-de-tiro-premium),
// servida direto em tirofacil.com.br/instrutorfelipecruz, sem
// redirecionamento para o muse.ai. Os arquivos ficam em felipe-page/
// (copia do build do artefato, com os assets reescritos para o caminho
// absoluto /instrutorfelipecruz/assets/*) e so sao servidos no host
// principal, como a pagina principal.
const FELIPE_PAGE_DIR = join(import.meta.dir, "../../felipe-page");
// Pagina do Clube de Tiro IAT Sao Pedro da Aldeia (cadastro de
// 11/12/2026, sem assinatura paga — montada mesmo assim por ordem do
// Felipe), mesmo modelo da premium, em tirofacil.com.br/clubedetiroiat.
// Arquivos em clubedetiroiat-page/, assets em /clubedetiroiat/assets/*.
// O cadastro veio sem fotos: capa e avatar sao provisórios (gradiente
// azul-marinho + logo da Tiro Fácil) até o clube enviar as fotos.
const CLUBE_IAT_PAGE_DIR = join(import.meta.dir, "../../clubedetiroiat-page");
// Páginas de conteúdo para o Google (SEO, 13/12/2026): respondem o que
// o aluno pesquisa e levam para a página de agendamento do Felipe.
const CONTEUDO_PAGE_DIR = join(import.meta.dir, "../../conteudo-page");
// Política de Privacidade pública (11/12/2026, publicação autorizada
// pelo Felipe): exigida pela Meta para publicar o aplicativo
// "Tiro Fácil" do Gerenciador WhatsApp. Servida em qualquer host —
// tirofacil.com.br/privacidade é a URL cadastrada no aplicativo.
const PRIVACIDADE_PAGE_DIR = join(import.meta.dir, "../../privacidade-page");
// Pagina de apresentacao do simulado (venda direta pelo Asaas,
// 15/12/2026, ordem do Felipe): tirofacil.com.br/simulado. Arquivos em
// simulado-page/. ATENCAO: ainda existe regra de redirecionamento no
// Cloudflare para /simulado (aponta para o artefato antigo de
// apresentacao, com checkout Kiwify) — enquanto ela existir, o pedido
// nem chega aqui no dominio principal; em secretaria.tirofacil.com.br
// a pagina ja abre. Desligar a regra e clique do Felipe no Cloudflare.
const SIMULADO_PAGE_DIR = join(import.meta.dir, "../../simulado-page");
// Joice Ferreira Fisioterapia (14/12/2026): cadastro da paciente e
// painel dela em joiceferreirafisio.com.br, mesmo servidor. A cliente
// nunca ve marca Tiro Facil. Arquivos em joice-page/.
const JOICE_PAGE_DIR = join(import.meta.dir, "../../joice-page");
const JOICE_HOSTS = new Set(["joiceferreirafisio.com.br", "www.joiceferreirafisio.com.br", "joice-fisioterapia-production.up.railway.app"]);
function isJoiceHost(req: Request): boolean {
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  return JOICE_HOSTS.has(host);
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webmanifest": "application/manifest+json",
  ".gz": "application/gzip",
  ".mjs": "text/javascript; charset=utf-8",
};

function serveFile(file: string): Response | null {
  if (!existsSync(file)) return null;
  const ext = file.slice(file.lastIndexOf("."));
  return new Response(readFileSync(file), {
    headers: { "Content-Type": MIME[ext] ?? "application/octet-stream" },
  });
}

// Serve um arquivo da pagina principal, com suporte a Range (o video
// precisa de byte-range para tocar progressivamente no navegador).
function serveMainPageFile(file: string, req: Request): Response | null {
  if (!existsSync(file)) return null;
  const data = readFileSync(file);
  const ext = file.slice(file.lastIndexOf("."));
  const headers: Record<string, string> = {
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
  };
  const range = req.headers.get("range");
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), data.length - 1) : data.length - 1;
      if (start < data.length && start <= end) {
        headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
        headers["Content-Length"] = String(end - start + 1);
        return new Response(data.subarray(start, end + 1), { status: 206, headers });
      }
    }
  }
  headers["Content-Length"] = String(data.length);
  return new Response(data, { headers });
}

function isMainPageHost(req: Request): boolean {
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  return MAIN_PAGE_HOSTS.has(host);
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === "/healthz") return json({ ok: true, service: "secretaria-pista-quente" });

    // Manifesto do aplicativo do atleta (28/12/2026): instalar na tela
    // inicial abre de volta o link do clube (/atleta?atleta=<token>), não
    // a Secretaria. O token é o mesmo link de cadastro enviado ao atleta;
    // o link antigo /?atleta=<token> continua funcionando (abaixo).
    if (path === "/atleta.webmanifest") {
      const token = url.searchParams.get("atleta") ?? "";
      const start = token.length >= 20 ? `/atleta?atleta=${encodeURIComponent(token)}` : "/atleta";
      return new Response(JSON.stringify({
        name: "Atleta Tiro Fácil",
        short_name: "Atleta",
        id: "/atleta",
        description: "Documentos, armas, competições e histórico do atleta.",
        start_url: start,
        scope: "/atleta",
        display: "standalone",
        background_color: "#0a1628",
        theme_color: "#0a1628",
        icons: [
          { src: "/atleta-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/atleta-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/atleta-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      }), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } });
    }

    // HTML inicial do Atleta (28/12/2026, foto do Felipe: icone Atleta com
    // nome "Secretaria"): o Safari le titulo/apple-mobile-web-app-title/
    // manifesto do HTML que chega, antes de qualquer script trocar. Por
    // isso /atleta e o link antigo /?atleta=<token> recebem a casca ja com
    // titulo, nome, manifesto e icone do Atleta, sem depender de troca
    // dinamica depois do carregamento. Token, login, sessao e trava
    // PIN/Face ID seguem os mesmos (o aplicativo le ?atleta= da URL).
    if ((path === "/atleta" || path === "/atleta/" || (path === "/" && url.searchParams.has("atleta"))) && existsSync(join(CLIENT_DIST, "index.html"))) {
      const token = url.searchParams.get("atleta") ?? "";
      const manifesto = token ? `/atleta.webmanifest?atleta=${encodeURIComponent(token)}` : "/atleta.webmanifest";
      let html = readFileSync(join(CLIENT_DIST, "index.html"), "utf8");
      html = html
        .replace(/<title>[^<]*<\/title>/, "<title>Atleta</title>")
        .replace(/<meta name="apple-mobile-web-app-title" content="[^"]*" \/>/,
          '<meta name="apple-mobile-web-app-title" content="Atleta" />\n    <meta name="application-name" content="Atleta" />')
        .replace(/<link rel="manifest" href="[^"]*" \/>/, `<link rel="manifest" href="${manifesto}" />`)
        .replace(/<link rel="apple-touch-icon" sizes="180x180" href="[^"]*" \/>/,
          '<link rel="apple-touch-icon" sizes="180x180" href="/atleta-icon-180.png" />')
        .replace(/<link rel="icon" type="image\/png" sizes="192x192" href="[^"]*" \/>/,
          '<link rel="icon" type="image/png" sizes="192x192" href="/atleta-icon-192.png" />');
      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    // --- Joice Ferreira Fisioterapia ------------------------------------
    if (path.startsWith("/api/joice/")) {
      const res = await handleJoiceApi(req, url);
      if (res) return res;
    }
    if (isJoiceHost(req)) {
      if (path === "/robots.txt") {
        return new Response(
          "User-agent: *\nAllow: /$\nDisallow: /painel\nDisallow: /paciente\nDisallow: /evolucao/\nDisallow: /api/\n",
          { headers: { "Content-Type": "text/plain; charset=utf-8", ...JOICE_SECURITY_HEADERS } },
        );
      }
      if (path === "/logo.png" || path === "/logo-nova.png" || path === "/cartao-apresentacao.jpg" || path === "/foto-padrao-proxima-aula.jpg" || path === "/apple-touch-icon.png" || path === "/icon-192.png" || path === "/icon-512.png" || path === "/manifest.webmanifest" || path === "/manifest-painel.webmanifest" || path === "/manifest-paciente.webmanifest" || path === "/joice-paciente-sw.js") {
        const logo = serveFile(join(JOICE_PAGE_DIR, path.slice(1)));
        if (logo) {
          for (const [k, v] of Object.entries(JOICE_SECURITY_HEADERS)) logo.headers.set(k, v);
          // Manifesto e service worker da paciente nunca em cache: a
          // instalacao precisa enxergar nome/icone/start_url atuais.
          logo.headers.set("Cache-Control",
            (path.endsWith(".webmanifest") || path === "/joice-paciente-sw.js")
              ? "no-store" : "public, max-age=86400");
          return logo;
        }
      }
      // Cadastro publico = joice-page/cadastro.html, com o cartao de
      // apresentacao da Joice no topo; painel/evolucao seguem no index.html.
      const paginaJoice = (path === "/" || path === "/cadastro") ? "cadastro.html" : (path === "/paciente" || path === "/paciente/") ? "paciente.html" : (path === "/demo" || path === "/demo/") ? "demo.html" : "index.html";
      const index = serveFile(join(JOICE_PAGE_DIR, paginaJoice));
      if (index) {
        for (const [k, v] of Object.entries(JOICE_SECURITY_HEADERS)) index.headers.set(k, v);
        index.headers.set("Content-Security-Policy",
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
          "img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; font-src 'self' https://fonts.gstatic.com; " +
          "frame-src https://www.youtube-nocookie.com https://www.youtube.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
        // O player embutido do YouTube (exercicios para casa) precisa
        // receber a origem da pagina; sem isso ele mostra erro. So a
        // origem vai, nunca o endereco completo nem dados da paciente.
        index.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
        if (path.startsWith("/painel") || path.startsWith("/paciente") || path.startsWith("/evolucao") || path.startsWith("/demo"))
          index.headers.set("X-Robots-Tag", "noindex, nofollow");
        // Anti-cache total do HTML da Joice (16/12/2026): o Safari do
        // iPhone segurava a versao antiga/quebrada da Area da Paciente
        // em tela bege em branco mesmo apos a correcao publicada.
        index.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        index.headers.set("Pragma", "no-cache");
        index.headers.set("Expires", "0");
        return index;
      }
    }

    // --- Política de Privacidade em /privacidade -----------------------
    // Página pública (qualquer host) exigida pela Meta para publicar o
    // aplicativo "Tiro Fácil". URL cadastrada no aplicativo:
    // https://tirofacil.com.br/privacidade
    if (path === "/privacidade" || path === "/privacidade/") {
      const index = serveMainPageFile(join(PRIVACIDADE_PAGE_DIR, "index.html"), req);
      if (index) return index;
    }

    // --- Apresentacao do simulado em /simulado (venda direta Asaas) ------
    // Pagina publica (qualquer host): botoes de pagamento Asaas por
    // produto + "ja comprei" para /acesso-simulado. No dominio
    // principal, so aparece depois que a regra de redirecionamento do
    // Cloudflare para /simulado for desligada (ver SIMULADO_PAGE_DIR).
    if (path === "/simulado" || path === "/simulado/") {
      const index = serveMainPageFile(join(SIMULADO_PAGE_DIR, "index.html"), req);
      if (index) return index;
    }

    // --- Extensão do Chrome "Tiro Fácil — Consulta de Processos" --------
    // O .zip é gerado por ./scripts/build-extensao.sh a partir de
    // extension/ (fonte versionada) e servido aqui para instalar
    // carregando descompactada no Chrome. Não há credencial no zip.
    if (path === "/extensao/tiro-facil-processos.zip") {
      const zip = serveFile(join(import.meta.dir, "../../extension/tiro-facil-processos.zip"));
      if (zip) {
        zip.headers.set("Content-Type", "application/zip");
        zip.headers.set("Content-Disposition", "attachment; filename=tiro-facil-processos.zip");
        // Anti-cache (10/12/2026): o Felipe baixava o zip velho (7 arquivos,
        // sem logo e sem a correção de detecção) porque o navegador/CDN
        // segurava o arquivo antigo em cache. O botão na guia Processos
        // usa ?v=0.1.2 e estes headers impedem qualquer cache do zip.
        zip.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        zip.headers.set("Pragma", "no-cache");
        zip.headers.set("Expires", "0");
        return zip;
      }
      return new Response("Extensão ainda não empacotada no servidor.", { status: 404 });
    }

    // --- Pagina principal em tirofacil.com.br (sem redirect p/ muse.ai) ---
    // So intercepta "/" e "/assets/*" no host principal. Todo o resto
    // (rotas /api, /webhooks, /paginas, /healthz, /despachante/*) continua
    // como antes, em qualquer host. O atalho /simulado ainda e regra de
    // redirecionamento no Cloudflare e continua disparando antes de chegar
    // aqui; /despachante-demo e /demonstracao-despachante tambem sao regras
    // no Cloudflare e, quando desativadas, caem na pagina hospedada do
    // despachante (React). O atalho /instrutorfelipecruz era regra de
    // redirecionamento no Cloudflare e foi DESATIVADO em 10/12/2026 — a
    // pagina premium agora e servida aqui (felipe-page/), sem passar pelo
    // muse.ai. Se a regra voltar a existir no Cloudflare, ela dispara
    // antes de chegar aqui e a pagina hospedada nao e alcancada.
    if (isMainPageHost(req)) {
      // SEO (13/12/2026): robots e sitemap para o Google indexar a
      // página principal e as páginas de instrutor/clube.
      if (path === "/robots.txt") {
        return new Response(
          "User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://tirofacil.com.br/sitemap.xml\n",
          { headers: { "Content-Type": "text/plain; charset=utf-8" } },
        );
      }
      if (path === "/sitemap.xml") {
        const urls = [
          "https://tirofacil.com.br/",
          "https://tirofacil.com.br/instrutorfelipecruz",
          "https://tirofacil.com.br/laudo-de-tiro",
          "https://tirofacil.com.br/clubedetiroiat",
          "https://tirofacil.com.br/simulado",
          "https://tirofacil.com.br/privacidade",
        ];
        const xml =
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n") +
          "\n</urlset>\n";
        return new Response(xml, {
          headers: { "Content-Type": "application/xml; charset=utf-8" },
        });
      }
      if (path === "/laudo-de-tiro" || path === "/laudo-de-tiro/") {
        const index = serveMainPageFile(join(CONTEUDO_PAGE_DIR, "laudo-de-tiro.html"), req);
        if (index) return index;
      }
      if (path === "/") {
        const index = serveMainPageFile(join(MAIN_PAGE_DIR, "index.html"), req);
        if (index) return index;
      }
      if (path.startsWith("/assets/") && !path.includes("..")) {
        const file = serveMainPageFile(join(MAIN_PAGE_DIR, path), req);
        if (file) return file;
      }
      // --- Pagina premium de Felipe Cruz em /instrutorfelipecruz --------
      // Aceita com e sem barra final; os assets ficam em
      // /instrutorfelipecruz/assets/* (caminho absoluto no HTML).
      if (path === "/instrutorfelipecruz" || path === "/instrutorfelipecruz/") {
        const index = serveMainPageFile(join(FELIPE_PAGE_DIR, "index.html"), req);
        if (index) return index;
      }
      if (path.startsWith("/instrutorfelipecruz/assets/") && !path.includes("..")) {
        const file = serveMainPageFile(join(FELIPE_PAGE_DIR, path.slice("/instrutorfelipecruz/".length)), req);
        if (file) return file;
      }
      // --- Pagina do Clube de Tiro IAT em /clubedetiroiat -----------------
      // Mesmo padrão da premium de Felipe: com e sem barra final; assets
      // em /clubedetiroiat/assets/* (caminho absoluto no HTML).
      if (path === "/clubedetiroiat" || path === "/clubedetiroiat/") {
        const index = serveMainPageFile(join(CLUBE_IAT_PAGE_DIR, "index.html"), req);
        if (index) return index;
      }
      if (path.startsWith("/clubedetiroiat/assets/") && !path.includes("..")) {
        const file = serveMainPageFile(join(CLUBE_IAT_PAGE_DIR, path.slice("/clubedetiroiat/".length)), req);
        if (file) return file;
      }
    }

    // --- Webhook WhatsApp (Gerenciador Tiro Fácil WhatsApp) --------------
    // GET: verificação da Meta (hub.mode=subscribe + hub.verify_token).
    // POST: mensagens de entrada, com assinatura HMAC-SHA256
    // (X-Hub-Signature-256) validada contra cada App Secret conhecido;
    // sem segredo configurado, nada é aceito. Idempotente pelo wamid.
    if (path === "/webhooks/whatsapp" && req.method === "GET") {
      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token") ?? "";
      const challenge = url.searchParams.get("hub.challenge") ?? "";
      if (mode === "subscribe" && token && challenge) {
        const config = await findConfigByVerifyToken(token);
        if (config) return new Response(challenge, { headers: { "Content-Type": "text/plain" } });
      }
      return json({ ok: false, message: "Verificação do webhook inválida." }, 403);
    }
    if (path === "/webhooks/whatsapp" && req.method === "POST") {
      const raw = await req.text();
      const signature = req.headers.get("x-hub-signature-256");
      const secret = await findValidAppSecret(raw, signature);
      if (!secret) {
        console.warn("[webhook-whatsapp] assinatura invalida ou segredo nao configurado — webhook recusado");
        return json({ ok: false, message: "Assinatura do webhook inválida." }, 401);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return json({ ok: false, message: "Corpo do webhook não é JSON." }, 400);
      }
      try {
        const result = await processWhatsAppWebhook(parsed);
        return json(result, 200);
      } catch (e) {
        console.error("[webhook-whatsapp] erro inesperado:", e);
        return json({ ok: false, message: "Não foi possível processar o webhook agora." }, 500);
      }
    }

    // --- Webhook Kiwify (corpo cru, para validar o HMAC-SHA1) --------------
    if (path === "/webhooks/kiwify" && req.method === "POST") {
      const token = process.env.KIWIFY_WEBHOOK_TOKEN ?? "";
      if (!token) {
        console.error("[webhook] KIWIFY_WEBHOOK_TOKEN nao configurado — webhook recusado");
        return json({ ok: false, message: "Webhook nao configurado no servidor." }, 500);
      }
      const raw = await req.text();
      const signature = url.searchParams.get("signature") ?? req.headers.get("x-kiwify-signature");
      if (!isValidSignature(raw, signature, token)) {
        console.warn("[webhook] assinatura invalida — webhook recusado");
        return json({ ok: false, message: "Assinatura do webhook invalida." }, 401);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return json({ ok: false, message: "Corpo do webhook nao e JSON." }, 400);
      }
      const payload = parseKiwifyPayload(parsed);
      if (!payload) return json({ ok: false, message: "Webhook sem e-mail ou evento." }, 400);
      const result = await handleKiwifyEvent(payload);
      return json(result, result.ok ? 200 : 400);
    }

    // --- Webhook Asaas (assinatura direta) -------------------------------
    if (path === "/webhooks/asaas" && req.method === "POST") {
      const expected = process.env.ADMIN_TOKEN ?? "";
      if (!expected || req.headers.get("asaas-access-token") !== expected) {
        return json({ ok: false, message: "Token do webhook invalido." }, 401);
      }
      let parsed: unknown;
      try { parsed = JSON.parse(await req.text()); } catch {
        return json({ ok: false, message: "Corpo do webhook nao e JSON." }, 400);
      }
      const result = await handleAsaasWebhook(parsed);
      return json(result, result.ok ? 200 : 400);
    }

    // --- Pagina publica do termo do curso (link unico, sem login) --------
    // Erro inesperado dentro do handler NÃO pode derrubar a conexão
    // (mesma correção do termo gov.br, "Failed to fetch", 10/12/2026):
    // devolve JSON 500 com mensagem em português, para a tela mostrar
    // o motivo e o cliente poder tentar de novo sem perder o termo.
    if (path.startsWith("/api/public/term/")) {
      try {
        const res = await handlePublicTerm(req, url);
        if (res) return res;
      } catch (e) {
        console.error("[course-term] erro inesperado no envio:", e);
        return json({ ok: false, message: "Não foi possível enviar o termo agora. Confira a internet e toque em Enviar de novo." }, 500);
      }
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- Pagina publica do termo de autorizacao gov.br (link unico) -----
    // Erro inesperado dentro do handler NÃO pode derrubar a conexão
    // (o cliente via "Failed to fetch" ao enviar o termo, 10/12/2026):
    // devolve JSON 500 com mensagem em português, para a tela mostrar
    // o motivo e o cliente poder tentar de novo sem perder o termo.
    if (path.startsWith("/api/public/gov-term/")) {
      try {
        const res = await handlePublicGovTerm(req, url);
        if (res) return res;
      } catch (e) {
        console.error("[gov-term] erro inesperado no envio:", e);
        return json({ ok: false, message: "Não foi possível enviar o termo agora. Confira a internet e toque em Enviar de novo." }, 500);
      }
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- Pagina publica da Declaração de residência (link unico) -----
    // Mesmo padrão do termo gov.br: erro inesperado dentro do handler
    // devolve JSON 500 em português, em vez de derrubar a conexão
    // (o cliente veria "Failed to fetch" ao enviar).
    if (path.startsWith("/api/public/residencia-term/")) {
      try {
        const res = await handlePublicResidenciaTerm(req, url);
        if (res) return res;
      } catch (e) {
        console.error("[residencia-term] erro inesperado no envio:", e);
        return json({ ok: false, message: "Não foi possível enviar a declaração agora. Confira a internet e toque em Enviar de novo." }, 500);
      }
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- Pagina publica da campanha mensal de competição (link) -------
    // Mesmo padrão do termo gov.br: erro inesperado dentro do handler
    // devolve JSON 500 em português, em vez de derrubar a conexão
    // (o atirador veria "Failed to fetch" ao enviar).
    if (path.startsWith("/api/public/campanha/")) {
      try {
        const res = await handlePublicCampanha(req, url);
        if (res) return res;
      } catch (e) {
        console.error("[campanha] erro inesperado no envio:", e);
        return json({ ok: false, message: "Não foi possível enviar a inscrição agora. Confira a internet e toque em Enviar de novo." }, 500);
      }
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- API -----------------------------------------------------------------
    if (path.startsWith("/api/")) {
      // Uploads de fotos (chave aleatoria; arquivo publico por design, como
      // na pagina do instrutor). Circulares NAO passam por aqui.
      if (path.startsWith("/api/uploads/") && req.method === "GET") {
        const rel = decodeURIComponent(path.slice("/api/uploads/".length));
        if (rel.includes("..") || rel.startsWith("/")) return new Response("Not found", { status: 404 });
        if (rel.startsWith("circulares/")) return new Response("Not found", { status: 404 });
        // Documentos do instrutor (CRAF, guias) nunca são públicos:
        // só saem pela rota autenticada /api/documentos/:id/arquivo.
        if (rel.startsWith("documentos/") || rel.startsWith("atleta-documentos/")) return new Response("Not found", { status: 404 });
        const file = serveFile(uploadPath(rel));
        return file ?? new Response("Not found", { status: 404 });
      }
      try {
        const res = await handleApi(req, url);
        if (res) return res;
      } catch (e) {
        // Erro inesperado da API precisa voltar em JSON. Sem isto, o
        // navegador recebia resposta não-JSON e a tela de login dizia
        // apenas para conferir a internet, escondendo a causa real.
        console.error(`[api] erro inesperado em ${req.method} ${path}:`, e);
        return json(
          {
            ok: false,
            message:
              "Não foi possível concluir agora. Tente de novo em instantes.",
          },
          500,
        );
      }
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- Paginas geradas do instrutor ---------------------------------------
    if (path.startsWith("/paginas/")) {
      const slug = path.split("/")[2] ?? "";
      const file = serveFile(join(dataDir(), "pages", slug, "index.html"));
      return file ?? new Response("Página não encontrada.", { status: 404 });
    }

    // --- Cliente React --------------------------------------------------------
    if (existsSync(CLIENT_DIST)) {
      if (path === "/" || !path.includes(".")) {
        const index = serveFile(join(CLIENT_DIST, "index.html"));
        if (index) return index;
      }
      const file = serveFile(join(CLIENT_DIST, path));
      if (file) {
        // Service worker nunca em cache (29/12/2026): sem este
        // cabeçalho a Cloudflare guardava o atleta-sw.js por 4
        // horas e o iPhone ficava com o worker antigo, sem as
        // correções de notificação.
        if (path === "/atleta-sw.js")
          file.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        return file;
      }
      const index = serveFile(join(CLIENT_DIST, "index.html"));
      if (index) return index;
    }

    return new Response(
      "Secretaria Pista Quente — servidor no ar, mas o cliente React ainda não foi colocado em client/dist. Veja client/README.md.",
      { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  },
});

// Garante que o banco/migracao roda na subida.
getDb();
// Backup automatico do banco: 1x na subida (apos 1 min) e a cada 24h.
// Sem custo extra: usa o proprio SQLite (VACUUM INTO) no volume /data.
scheduleBackups();
// Atualização diária das guias (11/12/2026): CAC News entra sozinha todo
// dia + verificação das páginas oficiais da PF (listas, editais, normas).
// Mesmo padrão do backup — 1x na subida (apos 2 min) e a cada 24h.
scheduleDailyUpdates();
// Avisos de CR/CRAF/GT vencendo ou vencido para quem ativou push.
agendarAvisosDocumentos();
console.log(`Secretaria Pista Quente no ar em http://localhost:${server.port}`);
console.log(`DATA_DIR=${dataDir()} | EMAIL_PROVIDER=${process.env.EMAIL_PROVIDER ?? "log"} | KIWIFY_WEBHOOK=${process.env.KIWIFY_WEBHOOK_TOKEN ? "configurado" : "FALTA CONFIGURAR"}`);
