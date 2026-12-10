// Build do cliente com Bun.build + Tailwind.
// Gera client/dist/ (servido por server/src/index.ts) incluindo index.html
// com os nomes dos assets com hash gerados pelo build.
import { build } from "bun";
import tailwind from "bun-plugin-tailwind";

const result = await build({
  entrypoints: ["./client/src/main.tsx"],
  outdir: "./client/dist",
  target: "browser",
  minify: true,
  sourcemap: "none",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [tailwind],
  naming: { entry: "[dir]/[name]-[hash].[ext]", asset: "[dir]/[name]-[hash].[ext]" },
  // Caminhos ABSOLUTOS para os assets importados ("/assets/..."): sem isto
  // o Bun emite "./assets/..." e em rotas aninhadas (/despachante/<slug>,
  // /acesso-simulado) o navegador resolve para /despachante/assets/...,
  // onde o SPA devolve o index.html (200 text/html) e a imagem quebra
  // (alt + ícone "?"), como aconteceu com capa/perfil do despachante em
  // 2026-12-10. Mesmo motivo do /main-*.js absoluto no index.html.
  publicPath: "/",
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const outputs = result.outputs.map((o) => o.path.split("/").pop() ?? "");
const js = outputs.find((n) => n.endsWith(".js"));
const css = outputs.find((n) => n.endsWith(".css"));
if (!js) throw new Error("build sem saída JS");

const html = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <link rel="icon" href="data:," />
    <title>Secretaria Pista Quente</title>
    ${css ? `<link rel="stylesheet" href="/${css}" />` : ""}
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/${js}"></script>
  </body>
</html>
`; // Caminhos ABSOLUTOS (/main-*.js): o cliente é um SPA com rotas
// aninhadas (/despachante/<slug>, /acesso-simulado) e caminho relativo
// ("./main-*.js") resolveria para /despachante/main-*.js — 404 —
// deixando a página em branco. Com "/" o bundle sempre vem da raiz.
await Bun.write("./client/dist/index.html", html);

console.log("Cliente compilado em client/dist/");
