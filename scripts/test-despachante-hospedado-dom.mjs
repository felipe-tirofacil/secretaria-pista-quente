// Teste DOM da pagina do cliente do despachante HOSPEDADA (jsdom).
// Uso: subir o servidor local numa porta (ex.: PORT=3124, DATA_DIR
// temporário, EMAIL_PROVIDER=log) e rodar numa pasta scratch com jsdom:
//   mkdir /tmp/desp-dom-test && cd /tmp/desp-dom-test && bun add jsdom
//   cp <este arquivo> test.mjs && bun test.mjs
// Requer o servidor local no ar em http://localhost:3124/ (BASE abaixo).
// Mesmo padrao do test-clube-painel-menu.mjs: o jsdom nao executa o
// <script type="module"> externo, entao o bundle e avaliado na janela.
// Abre /despachante/ricardo-almeida e confere titulo, 6 servicos,
// escolha do servico, checklist com anexos, navegacao ate a etapa 3 e
// a ficha na revisao. Sem Drive conectado, o anexo cai no fallback local.
import { JSDOM } from "jsdom";

const BASE = "http://localhost:3124";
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
function text() { return document.body.textContent ?? ""; }
function clickByText(txt) {
  const els = [...document.querySelectorAll("button, a, summary")];
  const el = els.find((e) => (e.textContent ?? "").trim().includes(txt));
  if (!el) return false;
  el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  return true;
}

check("pagina carrega (titulo)", await waitFor("Seu processo sem papelada perdida"));
check("nome do despachante Ricardo Almeida", text().includes("Ricardo Almeida"));
check("etapa 1 'Qual serviço você precisa?'", text().includes("Qual serviço você precisa?"));
check("6 servicos listados", ["CR — Certificado de Registro", "Renovação de CRAF", "Posse de arma", "CRAF — Registro da arma", "Guia de Tráfego", "Alteração de Nível"].every((s) => text().includes(s)));
check("barra 'Pular para' presente", text().includes("Pular para:"));

check("clicar no servico CR", clickByText("CR — Certificado de Registro"));
await sleep(300);
check("clicar em 'Ver documentos do serviço'", clickByText("Ver documentos do serviço"));
check("etapa 2 'Checklist de documentos'", await waitFor("Checklist de documentos"));
check("checklist CR com Certidões de antecedentes", text().includes("Certidões de antecedentes"));
check("botao 'Anexar foto ou PDF' presente", text().includes("Anexar foto ou PDF"));
check("situacao dos documentos presente", text().includes("Já tenho todos separados"));

check("escolher 'Já tenho todos separados'", clickByText("Já tenho todos separados"));
await sleep(200);
check("clicar em 'Preencher meus dados'", clickByText("Preencher meus dados"));
check("etapa 3 'Seus dados'", await waitFor("Seus dados"));
check("campo Nome completo presente", !!document.querySelector('input[placeholder="Seu nome completo"]'));

const nome = document.querySelector('input[placeholder="Seu nome completo"]');
const setNative = (el, v) => {
  const proto = el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
  setter.call(el, v);
  el.dispatchEvent(new window.Event("input", { bubbles: true }));
};
setNative(nome, "Maria Silva");
nome.dispatchEvent(new window.Event("blur", { bubbles: true }));
const setVal = (ph, v) => {
  const el = document.querySelector(`input[placeholder="${ph}"]`);
  if (!el) return false;
  setNative(el, v);
  return true;
};
setVal("000.000.000-00", "12345678901");
setVal("(00) 00000-0000", "22988887777");
setVal("voce@email.com", "maria@exemplo.com");
setVal("00000-000", "28940000");
setVal("Rua, avenida…", "Rua das Flores");
setVal("Nº", "123");
setVal("Seu bairro", "Centro");
setVal("Sua cidade", "São Pedro da Aldeia");
const uf = document.querySelector("select");
if (uf) { setNative(uf, "RJ"); uf.dispatchEvent(new window.Event("change", { bubbles: true })); }
await sleep(300);
check("clicar em 'Revisar e montar a ficha'", clickByText("Revisar e montar a ficha"));
check("etapa 4 'Revisão e envio'", await waitFor("Revisão e envio"));
check("revisao mostra Maria Silva", text().includes("Maria Silva"));
check("ficha do WhatsApp gerada", text().includes("FICHA DO CLIENTE — DESPACHANTE"));
check("botao WhatsApp presente", text().includes("Enviar para o despachante no WhatsApp"));
const wa = document.querySelector('a[href^="https://wa.me/"]');
check("link wa.me aponta para o WhatsApp do despachante", !!wa && wa.href.includes("5511999999999"));
check("FAQ presente", text().includes("Perguntas frequentes"));

window.close();
console.log(fails === 0 ? "FIM — todos os passos passaram." : `FIM — ${fails} FALHA(S).`);
process.exit(fails === 0 ? 0 : 1);
