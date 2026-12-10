// Teste DOM do painel da guia Clube de Tiro (jsdom, bundle local).
// Uso: subir o servidor local numa porta (ex.: PORT=3123, DATA_DIR
// temporário, EMAIL_PROVIDER=log) e rodar numa pasta scratch com jsdom:
//   mkdir /tmp/clube-dom-test && cd /tmp/clube-dom-test && bun add jsdom
//   cp <este arquivo> test.mjs && node test.mjs
// (rodar com node: jsdom não roda sob o Bun aqui.)
// O teste entra logado (localStorage), abre a guia Clube de Tiro, abre
// cada ferramenta pelo menu, fecha pelo título e por "Voltar ao menu",
// e confere que só a ferramenta aberta fica visível. Requer o servidor
// local no ar em http://localhost:3123/ (BASE abaixo).
import { JSDOM } from "jsdom";

const BASE = "http://localhost:3123";
const html = await (await fetch(`${BASE}/`)).text();

const routes = {
  "/api/me": { ok: true, email: "teste@exemplo.com", nome: "Teste", status: "ativa", plano: "anual", twoFactorEnabled: false },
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

// 1. Abrir a guia Clube de Tiro
clickByLabel("Clube de Tiro");
await waitFor("Painel do clube", 10000);
check("guia abre com painel/menu 'Painel do clube'", visible("Painel do clube"));
check("menu mostra as 3 ferramentas", ["Termo de Curso de Fundamentos Práticos", "Acervo de competições", "Criar minha página de despachante"].every((t) => visible(t)));
check("resumo da guia mantido", visible("Ferramentas do clube: envie o Termo de Curso"));
check("painel abre enxuto: conteúdo do Termo NÃO visível", !visible("Informe só o WhatsApp do cliente"));
check("painel abre enxuto: conteúdo de Competições NÃO visível", !visible("Modalidades simples para o clube montar"));
check("painel abre enxuto: formulário de despachante NÃO visível", !visible("Envie a sua foto de perfil"));

// 2. Termo pelo menu
clickByLabel("Termo de Curso de Fundamentos Práticos");
await waitFor("Informe só o WhatsApp do cliente", 8000);
check("menu > Termo abre só o Termo", visible("Informe só o WhatsApp do cliente"));
check("Termo aberto: Competições continua recolhida", !visible("Modalidades simples para o clube montar"));
check("Termo aberto: despachante continua recolhido", !visible("Envie a sua foto de perfil"));

// 3. Fechar pelo botão do título do Termo (recolhe no menu)
clickByLabel("Termo de Curso de Fundamentos Práticos");
await sleep(400);
check("título do Termo fecha e volta só ao menu", !visible("Informe só o WhatsApp do cliente") && visible("Painel do clube"));

// 4. Competições pelo menu
clickByLabel("Acervo de competições — provas regionais do clube");
await waitFor("Modalidades simples para o clube montar", 8000);
check("menu > Competições abre só as Competições", visible("Modalidades simples para o clube montar"));
check("Competições aberta: Termo continua recolhido", !visible("Informe só o WhatsApp do cliente"));

// 5. Voltar ao menu
clickByText("Voltar ao menu do painel");
await sleep(400);
check("'Voltar ao menu' recolhe a ferramenta", !visible("Modalidades simples para o clube montar") && visible("Painel do clube"));

// 6. Despachante pelo menu
clickByLabel("Criar minha página de despachante");
await waitFor("O mesmo cadastro do despachante, aqui dentro", 8000);
await sleep(500);
check("menu > Despachante abre só a página de despachante", visible("Nome para o link") || visible("Foto de perfil (obrigatória)"));
check("Despachante aberto: Termo continua recolhido", !visible("Informe só o WhatsApp do cliente"));

// 7. Fechar despachante pelo título e confirmar menu enxuto de novo
clickByLabel("Criar minha página de despachante");
await sleep(400);
check("título do despachante fecha e volta só ao menu", visible("Painel do clube") && !visible("Informe só o WhatsApp do cliente"));

const failed = results.filter(([, ok]) => !ok);
console.log(failed.length === 0 ? "TODOS OS TESTES DOM PASSARAM" : `${failed.length} FALHA(S)`);
process.exit(failed.length === 0 ? 0 : 1);
