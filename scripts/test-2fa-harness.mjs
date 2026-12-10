// Harness: simula o content-gov.js da extensão numa tela de 2FA e numa
// tela de login normal, e prova que o campo do código nunca é preenchido.
// Uso: node /tmp/test-2fa-harness.mjs
import fs from "node:fs";

const src = fs.readFileSync(
  new URL("../extension/content-gov.js", import.meta.url),
  "utf8"
);

function makeEnv({ bodyText, job, hcaptcha = null }) {
  const messages = [];
  const fills = [];
  class FakeInput {
    constructor(id, name, extra = {}) {
      this.id = id;
      this.name = name;
      this.type = extra.type || "text";
      this.placeholder = extra.placeholder || "";
      this.value = "";
      this.offsetParent = {};
      this.disabled = false;
    }
    getAttribute(name) {
      if (name === "aria-label") return null;
      if (name === "placeholder") return this.placeholder;
      return null;
    }
    dispatchEvent() {}
  }
  const codeInput = new FakeInput("code", "code");
  // Campo REAL de CPF do gov.br, conferido na página ao vivo em
  // 10/12/2026: id/name accountId, type tel, placeholder "Digite seu CPF".
  const cpfInput = new FakeInput("accountId", "accountId", { type: "tel", placeholder: "Digite seu CPF" });
  const senhaInput = new FakeInput("password", "password", { type: "password", placeholder: "Digite sua senha" });
  // Widget hCaptcha embutido na tela de login do gov.br: existe no DOM
  // (div#hcaptcha + [data-sitekey] quando renderizado), mas fica
  // OCULTO até um desafio aparecer — offsetParent null = não visível.
  const hcaptchaEl = hcaptcha ? { offsetParent: hcaptcha.visible ? {} : null } : null;
  const env = {
    bodyText,
    messages,
    fills,
    codeInput,
    cpfInput,
    senhaInput,
    setBody(t) { env.bodyText = t; },
  };
  const listeners = {};
  globalThis.window = {
    __tfGovContentLoaded: false,
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    dispatchEvent: () => {},
    location: { href: "https://sso.acesso.gov.br/login?client_id=servicos.dpf.gov.br", hostname: "sso.acesso.gov.br" },
    HTMLInputElement: (function () { function H() {} return H; })(),
  };
  // setter de value no protótipo, como o navegador: preencher() usa ele.
  Object.defineProperty(globalThis.window.HTMLInputElement.prototype, "value", {
    set(v) { this._v = v; fills.push({ id: this.id, value: v }); this.value = v; },
    get() { return this._v || ""; },
    configurable: true,
  });
  globalThis.location = globalThis.window.location;
  globalThis.Event = class { constructor() {} };
  globalThis.FocusEvent = class { constructor() {} };
  globalThis.CustomEvent = class { constructor() {} };
  globalThis.document = {
    get body() { return { innerText: env.bodyText }; },
    querySelector: (sel) => {
      if (sel.includes("code") || sel.includes("otp") || sel.includes("token") || sel.includes("codigo")) return codeInput;
      if (sel === "#cpf" || sel.includes("name='cpf'") || sel.includes("accountId") || sel.includes("username")) return cpfInput;
      if (sel.includes("placeholder") && sel.toLowerCase().includes("cpf")) return cpfInput;
      if (sel.includes("type='tel'")) return cpfInput;
      if (sel === "#password" || sel.includes("name='password'") || sel.includes("type='password'")) return senhaInput;
      if (sel.includes("placeholder") && sel.toLowerCase().includes("senha")) return senhaInput;
      if (sel.includes("recaptcha") || sel.includes("g-recaptcha") || sel.includes("sitekey")) return hcaptchaEl;
      return null;
    },
    querySelectorAll: (sel) => {
      if (hcaptchaEl && (sel.includes("hcaptcha") || sel.includes("recaptcha") || sel.includes("sitekey"))) return [hcaptchaEl];
      return [];
    },
  };
  globalThis.chrome = {
    runtime: {
      sendMessage: (msg, cb) => {
        messages.push(msg);
        if (msg.tipo === "TF_GOV_PEDIR_JOB") cb({ ok: true, cpf: "15294992752", senhaGov: "SenhaTeste123", loginEnviado: job.loginEnviado, estado: job.estado });
        else cb({ ok: true });
      },
    },
  };
  return env;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
function check(nome, cond) {
  console.log(cond ? `OK: ${nome}` : `FALHOU: ${nome}`);
  if (!cond) falhas++;
}

// Cenário A: tela do código de 2FA, job fresco (antes do Entrar).
{
  const env = makeEnv({
    bodyText: "Confirme sua identidade com a Verificação em duas etapas\nClique em Gerar código de acesso em seu aplicativo gov.br e digite abaixo o código gerado.",
    job: { loginEnviado: false, estado: "preenchendo-login" },
  });
  eval(src);
  await sleep(1500);
  check("A) campo do código NÃO foi preenchido", env.codeInput.value === "");
  check("A) extensão avisou 2FA com o tipo novo (marca o selo)", env.messages.some((m) => m.tipo === "TF_GOV_PRECISA_2FA"));
  check("A) CPF não foi digitado em lugar nenhum", !env.fills.some((f) => f.value === "15294992752"));
  delete globalThis.window; delete globalThis.document; delete globalThis.chrome; delete globalThis.location;
}

// Cenário B: reinjeção na tela do código, login já enviado.
{
  const env = makeEnv({
    bodyText: "Confirme sua identidade com a Verificação em duas etapas\nClique em Gerar código de acesso em seu aplicativo gov.br e digite abaixo o código gerado.",
    job: { loginEnviado: true, estado: "aguardando-verificacao" },
  });
  eval(src);
  await sleep(1500);
  check("B) campo do código NÃO foi preenchido (reinjeção)", env.codeInput.value === "");
  check("B) extensão avisou 2FA com o tipo novo (reinjeção)", env.messages.some((m) => m.tipo === "TF_GOV_PRECISA_2FA"));
  check("B) nada foi preenchido", env.fills.length === 0);
  delete globalThis.window; delete globalThis.document; delete globalThis.chrome; delete globalThis.location;
}

// Cenário C: tela de login normal — CPF, senha e Entrar continuam funcionando.
{
  const env = makeEnv({
    bodyText: "Entrar com gov.br\nCPF\nDigite sua senha",
    job: { loginEnviado: false, estado: "preenchendo-login" },
  });
  eval(src);
  await sleep(1200);
  env.setBody("Minhas solicitações\nConcessão de CR | Em análise");
  await sleep(2500);
  check("C) CPF foi preenchido no campo de CPF", env.cpfInput.value === "15294992752");
  check("C) senha foi preenchida", env.senhaInput.value === "SenhaTeste123");
  check("C) login enviado foi marcado", env.messages.some((m) => m.tipo === "TF_GOV_LOGIN_ENVIADO"));
  check("C) resultado lido após o login", env.messages.some((m) => m.tipo === "TF_GOV_RESULTADO"));
  delete globalThis.window; delete globalThis.document; delete globalThis.chrome; delete globalThis.location;
}

// Cenário D (REGRESSÃO da v0.1.2, teste do Felipe 11:27 -03): tela
// REAL de login do gov.br — campo accountId type=tel com placeholder
// "Digite seu CPF" E o hCaptcha embutido (div#hcaptcha + [data-sitekey]
// presente no DOM, mas OCULTO). A extensão tem que preencher CPF e
// senha normalmente, e NÃO pode abortar como "verificação".
{
  const env = makeEnv({
    bodyText: "Digite seu CPF para criar ou acessar sua conta gov.br\nCPF\nContinuar",
    job: { loginEnviado: false, estado: "preenchendo-login" },
    hcaptcha: { visible: false },
  });
  eval(src);
  await sleep(1500);
  check("D) CPF foi preenchido no campo accountId (tela real com hCaptcha oculto)", env.cpfInput.value === "15294992752");
  check("D) senha foi preenchida", env.senhaInput.value === "SenhaTeste123");
  check("D) login enviado foi marcado", env.messages.some((m) => m.tipo === "TF_GOV_LOGIN_ENVIADO"));
  check("D) NÃO avisou verificação em duas etapas na tela de login", !env.messages.some((m) => m.tipo === "TF_GOV_PRECISA_VERIFICACAO" || m.tipo === "TF_GOV_PRECISA_2FA"));
  delete globalThis.window; delete globalThis.document; delete globalThis.chrome; delete globalThis.location;
}

console.log(falhas === 0 ? "HARNESS 2FA: TUDO OK" : `HARNESS 2FA: ${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
