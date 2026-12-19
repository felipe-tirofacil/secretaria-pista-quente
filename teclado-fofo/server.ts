// Teclado da Yana: aplicativo web estatico, sem cadastro e sem coleta de dados.
const port = Number(process.env.PORT || 3000);
const root = new URL("./public/", import.meta.url).pathname;
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};
const headers = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/health") return new Response("ok", { headers });
    let path = decodeURIComponent(url.pathname);
    if (path === "/") path = "/index.html";
    if (path.includes("..")) return new Response("Nao encontrado", { status: 404, headers });
    const file = Bun.file(root + path.replace(/^\//, ""));
    if (await file.exists()) {
      const ext = path.slice(path.lastIndexOf("."));
      return new Response(file, {
        headers: { ...headers, "Content-Type": types[ext] || "application/octet-stream",
          "Cache-Control": path.endsWith(".html") || path.endsWith("sw.js") ? "no-cache" : "public, max-age=86400" },
      });
    }
    return new Response("Nao encontrado", { status: 404, headers });
  },
});
console.log("Teclado da Yana na porta " + port);
