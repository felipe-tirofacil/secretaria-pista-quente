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
    <meta name="theme-color" content="#0a1628" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Secretaria" />
    <meta name="application-name" content="Secretaria" />
    <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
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

// Ícones de tela de início / PWA (11/12/2026): o iPhone mostrava um
// quadrado cinza com "S" ao "Adicionar à Tela de Início" porque não havia
// apple-touch-icon. Os arquivos ficam em client/public/ (fonte versionada)
// e são copiados para a raiz de client/dist/, servida pelo servidor em
// secretaria.tirofacil.com.br e em tirofacil.com.br.
for (const f of ["apple-touch-icon.png", "icon-192.png", "icon-512.png", "manifest.webmanifest", "atleta-sw.js", "atleta-icon-180.png", "atleta-icon-192.png", "atleta-icon-512.png"]) {
  await Bun.write(`./client/dist/${f}`, Bun.file(`./client/public/${f}`));
}
console.log("Ícones PWA copiados para client/dist/");

// OCR do CRAF no aparelho (28/12/2026): worker, núcleo WASM e idioma
// português servidos pela própria Secretaria — a foto do CRAF não sai
// do celular para a leitura e nada depende de CDN.
import { mkdirSync } from "node:fs";
mkdirSync("./client/dist/ocr/core", { recursive: true });
mkdirSync("./client/dist/ocr/lang", { recursive: true });
await Bun.write("./client/dist/ocr/worker.min.js", Bun.file("./node_modules/tesseract.js/dist/worker.min.js"));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"])
  await Bun.write(`./client/dist/ocr/core/${f}`, Bun.file(`./node_modules/tesseract.js-core/${f}`));
await Bun.write("./client/dist/ocr/lang/por.traineddata.gz", Bun.file("./node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz"));
console.log("OCR do CRAF copiado para client/dist/ocr/");
await Bun.write("./client/dist/pdf.worker.min.mjs", Bun.file("./node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"));
console.log("Worker do pdfjs copiado para client/dist/");

// O pdfjs-dist (usado pelas ferramentas de PDF do despachante) traz
// um caminho só para Node (`process.getBuiltinModule("module")
// .createRequire(import.meta.url)` para o canvas do Node). No
// navegador esse caminho é morto — `isNodeJS` é falso, porque não há
// `process` — e o bundle carrega como `<script type="module">`, onde
// `import.meta` seria válido. Mesmo assim, trocamos `import.meta.url`
// por uma string comum no bundle final: o teste DOM do painel avalia
// o bundle como script clássico (jsdom), onde `import.meta` é erro de
// sintaxe e travaria o teste inteiro. A troca não muda o comportamento
// no navegador, porque o trecho só roda no Node.
const jsPath = `./client/dist/${js}`;
const jsSrc = await Bun.file(jsPath).text();
const trocas = jsSrc.split("import.meta.url").length - 1;
if (trocas > 0) {
  await Bun.write(jsPath, jsSrc.split("import.meta.url").join('"secretaria://bundle"'));
  console.log(`import.meta.url substituído no bundle (${trocas}x, caminho só-Node).`);
}

console.log("Cliente compilado em client/dist/");
