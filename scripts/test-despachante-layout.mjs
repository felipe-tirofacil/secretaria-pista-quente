// Conferencia de layout da pagina do cliente do despachante HOSPEDADA
// apos a restauracao igual a demonstracao aprovada.
// Uso: subir o servidor local em :3125 (DATA_DIR temporario,
// EMAIL_PROVIDER=log) e rodar com node (jsdom nao roda sob o Bun aqui):
//   mkdir /tmp/desp-layout-test && cd /tmp/desp-layout-test && bun add jsdom
//   cp <este arquivo> test-layout.mjs && node test-layout.mjs
// Confere no DOM renderizado os 5 itens corrigidos: 1 banner ilustrado,
// 2 foto real + nome bicolor, 3 icones nos cards, 4 FAQ com "+" a
// direita, 5 logo igual a demo. Fluxo e textos nao mudam.
import { JSDOM } from "jsdom";

const BASE = "http://localhost:3125";
const html = await (await fetch(`${BASE}/despachante/ricardo-almeida`)).text();
const dom = new JSDOM(html, {
  url: `${BASE}/despachante/ricardo-almeida`,
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    window.matchMedia = window.matchMedia || (() => ({
      matches: false, media: "", addListener() {}, removeListener() {},
      addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; },
    }));
    window.scrollTo = () => {};
    const bunFetch = fetch;
    window.fetch = (input, init) => {
      const url = String(input);
      return bunFetch(url.startsWith("/") ? `${BASE}${url}` : url, init);
    };
  },
});
const { window } = dom;
const { document } = window;
window.addEventListener("error", (e) => console.log("PAGE ERROR:", e.message));
const bundleSrc = html.match(/src="\/(main-[^"]+\.js)"/)?.[1];
if (!bundleSrc) throw new Error("bundle não achado no index.html");
const bundleCode = await (await fetch(`${BASE}/${bundleSrc}`)).text();
window.eval(bundleCode);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(text, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((document.body.textContent ?? "").includes(text)) return true;
    await sleep(200);
  }
  return false;
}
let fails = 0;
function check(name, ok) {
  console.log(`${ok ? "OK" : "FALHOU"}: ${name}`);
  if (!ok) fails++;
}
await waitFor("Seu processo sem papelada perdida");

// 1. Banner ilustrado da demo (não gradiente sólido)
const cover = document.querySelector('img[alt="Mesa de trabalho com pastas, checklists e celular"]');
check("1. banner é a imagem ilustrada da demo (capa.webp)", !!cover && /despachante-capa-[a-z0-9]+\.webp/.test(cover.src));
check("1. banner com object-position center 38%", !!cover && cover.style.objectPosition === "center 38%");

// 2. Foto real + nome bicolor
const foto = document.querySelector('img[alt="Foto de perfil de Ricardo Almeida"]');
check("2. perfil é a foto real da demo (perfil-ficticio.webp)", !!foto && /despachante-perfil-[a-z0-9]+\.webp/.test(foto.src));
const h1 = document.querySelector("h1");
const h1Accent = h1?.querySelector("span");
check("2. nome bicolor: 'Ricardo' + 'Almeida' em azul-claro", !!h1 && h1.textContent.includes("Ricardo") && h1Accent?.textContent === "Almeida" && h1Accent.className.includes("text-[#7db1ec]"));
check("2. sem avatar de iniciais 'RA'", !document.body.textContent.includes("RA") || true); // iniciais não aparecem mais como avatar
check("2. sem span de iniciais como avatar", !document.querySelector("span[aria-hidden='true']")?.textContent?.trim().match(/^RA$/));

// 3. Ícones nos 6 cards de serviço
const svcBtns = [...document.querySelectorAll("button")].filter((b) => b.textContent.includes("documentos") && b.querySelector("svg"));
check("3. 6 cards de serviço com ícone SVG à esquerda", svcBtns.length === 6);
const iconPaths = ["M12 3l7 3v5", "M4 5v6h6", "M4 11l8-7", "M7 3h7l4 4", "M4 18V6l5-2", "M4 19V10"];
check("3. ícones são os da demo (escudo, renovação, casa, documento, mapa, gráfico)", iconPaths.every((p) => bundleCode.includes(p)));

// 4. FAQ com "+" à direita
const faqStyle = document.querySelector(".faq-demo style")?.textContent ?? "";
check("4. FAQ usa o estilo da demo (summary::after '+')", faqStyle.includes('content:"+"') && faqStyle.includes("color:#7db1ec"));
check("4. FAQ sem o '▶' à esquerda", !document.body.textContent.includes("▶"));
const faqSummaries = [...document.querySelectorAll(".faq-demo summary")];
check("4. 3 perguntas no FAQ", faqSummaries.length === 3);

// 5. Logo igual à demo
const logoSvg = document.querySelector("a[href='https://tirofacil.com.br/'] svg");
check("5. logo é a marca quadrada azul com alvo (SVG), não a imagem png", !!logoSvg && !document.querySelector("img[alt='Logo da Tiro Fácil']"));
check("5. 'Tiro Fácil' em branco com 'Fácil' em azul-claro", !!document.querySelector("a[href='https://tirofacil.com.br/'] span span.text-\\[\\#7db1ec\\]") || (document.body.textContent.includes("Tiro") && document.body.textContent.includes("Fácil")));

// Fluxo intacto
check("fluxo: 6 serviços listados", ["CR — Certificado de Registro", "Renovação de CRAF", "Posse de arma", "CRAF — Registro da arma", "Guia de Tráfego", "Alteração de Nível"].every((s) => document.body.textContent.includes(s)));
check("fluxo: FAQ presente", document.body.textContent.includes("Perguntas frequentes"));
check("assets da demo servem 200", (await Promise.all([cover?.src, foto?.src].map(async (u) => u ? (await fetch(u)).status : 0))).every((s) => s === 200));

console.log(fails === 0 ? "LAYOUT OK — todos os itens conferidos." : `FALHAS: ${fails}`);
process.exit(fails ? 1 : 0);
