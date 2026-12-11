// Teste DOM do painel da guia Despachante (jsdom, bundle local).
// Mesmo molde do teste do painel do clube (test-clube-painel-menu.mjs):
// subir o servidor local numa porta (ex.: PORT=3123, DATA_DIR
// temporário, EMAIL_PROVIDER=log) e rodar numa pasta scratch com jsdom:
//   mkdir /tmp/despachante-dom-test && cd /tmp/despachante-dom-test && bun add jsdom
//   cp <este arquivo> test.mjs && node test.mjs
// (rodar com node: jsdom não roda sob o Bun aqui.)
// O teste entra logado (localStorage), abre a guia Despachante, abre
// cada ferramenta pelo menu, fecha pelo título e por "Voltar ao menu",
// e confere que só a ferramenta aberta fica visível — e que nenhuma
// função das telas se perdeu (consulta com temporizador e cadastro,
// termo com cadastro recolhido e painel de termos). Requer o servidor
// local no ar em http://localhost:3123/ (BASE abaixo).
import { JSDOM } from "jsdom";

const BASE = "http://localhost:3123";
const html = await (await fetch(`${BASE}/`)).text();

const routes = {
  "/api/me": { ok: true, email: "teste@exemplo.com", nome: "Teste", status: "ativa", plano: "anual", twoFactorEnabled: false },
  "/api/processos": { clientes: [], esperaMinutos: 30 },
  "/api/dispatcher/terms/settings": { despachante: "", assinaturaUrl: null, logoUrl: null, identTipo: "cpf", identNumero: "", clubeCr: "" },
  "/api/dispatcher/terms": { terms: [] },
  "/api/dispatcher/residencia-terms": { terms: [] },
  "/api/club/settings": { clube: "", cnpj: "", cr: "", logoUrl: null, assinaturaInstrutorUrl: null },
  "/api/club/terms": { terms: [] },
  "/api/dispatcher-page": { page: null },
  "/api/circulars": { circulars: [] },
  "/api/page": { page: null },
};

const dom = new JSDOM(html, {
  url: `${BASE}/`,
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.localStorage.setItem("iat-logged", "1");
    window.localStorage.setItem("iat-email", "teste@exemplo.com");
    window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    window.matchMedia = window.matchMedia || (() => ({
      matches: false, media: "", addListener() {}, removeListener() {},
      addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; },
    }));
    const origFetch = fetch;
    window.fetch = async (input, init) => {
      const url = String(input);
      const path = url.startsWith(BASE) ? url.slice(BASE.length) : url;
      if (path.startsWith("/api/")) {
        const key = path.split("?")[0];
        const data = routes[key] ?? { ok: true, found: false };
        return new window.Response(JSON.stringify(data), {
          status: 200, headers: { "Content-Type": "application/json" },
        });
      }
      return origFetch(input, init);
    };
  },
});

const { window } = dom;
const { document } = window;
window.addEventListener("error", (e) => console.log("PAGE ERROR:", e.message));

// O bundle é ESM autocontido (sem imports): o jsdom não executa o
// <script type="module>" externo, então avaliamos o código na janela.
const bundleSrc = html.match(/src="\/(main-[^"]+\.js)"/)?.[1];
if (!bundleSrc) throw new Error("bundle não achado no index.html");
const bundleCode = await (await fetch(`${BASE}/${bundleSrc}`)).text();
window.eval(bundleCode);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(text, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (document.body.textContent.includes(text)) return true;
    await sleep(200);
  }
  return false;
}
function visible(text) {
  // texto presente e não dentro de um ancestral [hidden]
  const els = [...document.querySelectorAll("body *")].filter(
    (el) => el.children.length === 0 && el.textContent.includes(text),
  );
  return els.some((el) => !el.closest("[hidden]"));
}
function clickByLabel(label) {
  const btn = document.querySelector(`button[aria-label="${label}"]`);
  if (!btn) throw new Error(`botão não achado: ${label}`);
  btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
}
function clickByText(text) {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.includes(text));
  if (!btn) throw new Error(`botão com texto não achado: ${text}`);
  btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
}

const results = [];
function check(name, ok) {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"} — ${name}`);
}

await waitFor("Guia do instrutor", 20000);
await sleep(500);

// 1. Abrir a guia Despachante
clickByLabel("Despachante");
await waitFor("Painel do despachante", 10000);
check("guia abre com painel/menu 'Painel do despachante'", visible("Painel do despachante"));
check("menu mostra as 4 ferramentas", ["Consulta de processos", "Contrato / Termo de autorização", "Declaração de residência", "I Hate PDFs"].every((t) => visible(t)));
check("sem botão flutuante 'I Hate PDFs'", !document.querySelector(".fixed.bottom-24"));
check("painel abre enxuto: conteúdo da Consulta NÃO visível", !visible("Próxima consulta em"));
check("painel abre enxuto: conteúdo do Termo NÃO visível", !visible("Editar dados do despachante"));
check("painel abre enxuto: conteúdo da Declaração NÃO visível", !visible("Criar declaração de residência"));
check("aviso de nenhuma ferramenta aberta", visible("Nenhuma ferramenta aberta"));

// 2. Consulta pelo menu
clickByLabel("Consulta de processos");
await waitFor("Próxima consulta em", 8000);
check("menu > Consulta abre só a Consulta", visible("Próxima consulta em"));
check("Consulta aberta: cartão do tempo + ajuste presentes", visible("Ajustar tempo"));
check("Consulta aberta: cadastro de cliente presente", visible("Cadastrar cliente"));
check("Consulta aberta: Termo continua recolhido", !visible("Editar dados do despachante"));

// 3. Fechar pelo botão do título da Consulta (recolhe no menu)
clickByLabel("Consulta de processos");
await sleep(400);
check("título da Consulta fecha e volta só ao menu", !visible("Próxima consulta em") && visible("Painel do despachante"));

// 4. Termo pelo menu
clickByLabel("Contrato / Termo de autorização");
await waitFor("Editar dados do despachante", 8000);
check("menu > Termo abre só o Termo", visible("Editar dados do despachante"));
check("Termo aberto: envio pelo WhatsApp presente", visible("Criar termo de autorização"));
check("Termo aberto: painel de termos presente", visible("Painel de termos"));
check("Termo aberto: cadastro recolhido atrás do botão", !visible("Fixar nome do(a) despachante"));
check("Termo aberto: Consulta continua recolhida", !visible("Próxima consulta em"));

// 5. Declaração de residência pelo menu
clickByLabel("Declaração de residência");
await waitFor("Criar declaração de residência", 8000);
check("menu > Declaração abre só a Declaração", visible("Criar declaração de residência"));
check("Declaração aberta: painel de declarações presente", visible("Painel de declarações"));
check("Declaração aberta: Consulta continua recolhida", !visible("Próxima consulta em"));
check("Declaração aberta: Termo continua recolhido", !visible("Editar dados do despachante"));

// 6. Voltar ao menu
clickByText("Voltar ao menu do painel");
await sleep(400);
check("'Voltar ao menu' recolhe a ferramenta", !visible("Criar declaração de residência") && visible("Painel do despachante"));

// 7. "I Hate PDFs" é o 4º cartão do menu (sem botão flutuante):
// abre as duas ferramentas de PDF
clickByLabel("I Hate PDFs");
await sleep(400);
check("cartão 'I Hate PDFs' abre as 2 ferramentas de PDF", visible("Juntar PDFs") && visible("Compactar PDFs"));
check("sem botão flutuante na guia", !document.querySelector(".fixed.bottom-24"));
clickByLabel("Juntar PDFs");
await waitFor("Escolher PDFs para juntar", 8000);
check("menu > I Hate PDFs > Juntar abre a ferramenta", visible("Juntar PDFs") && visible("Juntar e baixar o PDF único"));
check("Juntar aberta: Consulta continua recolhida", !visible("Próxima consulta em"));

// 8. Fechar a ferramenta pelo título volta ao submenu e abrir a outra
clickByLabel("Juntar PDFs");
await sleep(400);
check("título do Juntar fecha e volta ao submenu", !visible("Juntar e baixar o PDF único") && visible("Compactar PDFs"));
clickByLabel("Compactar PDFs");
await waitFor("Escolher PDF para compactar", 8000);
check("submenu > Compactar abre a ferramenta", visible("Compactar PDFs") && visible("Compactar e baixar"));
check("Compactar aberta: níveis de compressão presentes", visible("Leve — sem perda") && visible("Forte — menor tamanho"));

// 8b. "Voltar ao menu" recolhe também a ferramenta de PDF
clickByText("Voltar ao menu do painel");
await sleep(400);
check("'Voltar ao menu' recolhe a ferramenta de PDF", !visible("Compactar e baixar") && visible("Painel do despachante"));

// 9. Reabrir a Consulta e conferir que o botão "Voltar" também some com ela
clickByLabel("Consulta de processos");
await waitFor("Próxima consulta em", 8000);
check("reabrir Consulta pelo menu funciona", visible("Próxima consulta em") && visible("Voltar ao menu do painel"));

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "TODOS OS TESTES DOM PASSARAM" : `${failed.length} FALHA(S)`);
process.exit(failed.length === 0 ? 0 : 1);
