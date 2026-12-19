// Teclado da Yana: aplicativo web estatico, sem cadastro e sem coleta de dados.
const http = require("http");
const fs = require("fs");
const path = require("path");
const port = Number(process.env.PORT || 3000);
const root = path.join(__dirname, "public");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
const baseHeaders = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/health") {
    res.writeHead(200, baseHeaders); res.end("ok"); return;
  }
  let p = decodeURIComponent(url.pathname);
  if (p === "/") p = "/index.html";
  const file = path.normalize(path.join(root, p));
  if (!file.startsWith(root)) { res.writeHead(404, baseHeaders); res.end("Nao encontrado"); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, baseHeaders); res.end("Nao encontrado"); return; }
    res.writeHead(200, {
      ...baseHeaders,
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": p.endsWith(".html") || p.endsWith("sw.js") ? "no-cache" : "public, max-age=86400",
    });
    res.end(data);
  });
}).listen(port, () => console.log("Teclado da Yana na porta " + port));
