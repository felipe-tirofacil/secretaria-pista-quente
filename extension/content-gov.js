// ---------------------------------------------------------------------------
// Content script do gov.br / Portal PF / Sinarm (extensão Tiro Fácil)
//
// Roda nas páginas oficiais do login gov.br e dos sistemas da PF. Ele:
//  1. pede ao background o job ativo (CPF + senha do cliente, só em
//     memória) — só recebe se esta aba for a aba da consulta;
//  2. preenche o CPF, clica em "Continuar", preenche a senha e clica
//     em "Entrar", sempre na ABA NORMAL que a extensão abriu (mesmo
//     perfil/cookies do despachante — é o que mantém o navegador
//     confiável do gov.br);
//  3. se o gov.br pedir verificação em duas etapas ou mostrar CAPTCHA,
//     PARA e avisa: o despachante resolve na aba. Nada de tentar
//     burlar CAPTCHA ou adivinhar código;
//  4. depois do login, lê a lista de solicitações do Portal PF
//     ("Minhas solicitações") ou a tabela de requerimentos do Sinarm
//     e devolve o status para a Secretaria.
//
// FRAGILIDADE ASSUMIDA (e documentada): o gov.br e a PF mudam o
// layout de tempos em tempos, e os seletores abaixo são "melhor
// esforço" — vários fallbacks por campo, com espera por MutationObserver.
// Se um campo não for encontrado, a extensão avisa e deixa a aba aberta
// para o login manual, sem travar a guia. Nada aqui depende de um
// seletor único.
// ---------------------------------------------------------------------------

(function () {
  if (window.__tfGovContentLoaded) return;
  window.__tfGovContentLoaded = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function enviar(msg) {
    return new Promise((resolve) => {
      try { chrome.runtime.sendMessage(msg, (res) => resolve(res || { ok: false })); }
      catch (_) { resolve({ ok: false }); }
    });
  }

  function textoDaPagina() {
    return (document.body ? document.body.innerText : "") || "";
  }

  function acharInput(candidatos) {
    for (const sel of candidatos) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function preencher(el, valor) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    if (setter) setter.call(el, valor);
    else el.value = valor;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
  }

  function clicarBotaoPorTexto(textos) {
    const botoes = Array.from(document.querySelectorAll("button, input[type=submit], a"));
    for (const t of textos) {
      const b = botoes.find((el) => (el.innerText || el.value || "").trim().toLowerCase().includes(t.toLowerCase()));
      if (b && !b.disabled) { b.click(); return true; }
    }
    const submit = document.querySelector("form button[type=submit], form input[type=submit]");
    if (submit && !submit.disabled) { submit.click(); return true; }
    return false;
  }

  function temVerificacao() {
    const t = textoDaPagina().toLowerCase();
    return (
      t.includes("verificação em duas etapas") ||
      t.includes("verificacao em duas etapas") ||
      t.includes("código de verificação") ||
      t.includes("codigo de verificacao") ||
      t.includes("autenticação de dois fatores") ||
      t.includes("digite o código") ||
      t.includes("confirme sua identidade") ||
      !!document.querySelector("iframe[src*='recaptcha'], .g-recaptcha, [data-sitekey]")
    );
  }

  function temCaptcha() {
    return !!document.querySelector("iframe[src*='recaptcha'], iframe[src*='hcaptcha'], .g-recaptcha, [data-sitekey]");
  }

  function estaLogadoNoPortal() {
    const t = textoDaPagina();
    return t.includes("Minhas solicitações") || t.includes("Minhas Solicitações") || t.includes("minhas solicitacoes");
  }

  function estaNaTelaDeLoginGov() {
    const url = location.href;
    if (!url.includes("sso.acesso.gov.br")) return false;
    const t = textoDaPagina();
    return t.includes("CPF") || t.includes("Digite sua senha") || t.includes("Entrar com gov.br");
  }

  // Extrai as solicitações da lista do Portal PF ou da tabela do Sinarm.
  // Devolve { status, observacao } — o primeiro item da lista é o mais
  // recente; se houver número de requerimento na página, tenta casar.
  function lerSituacao() {
    const linhas = textoDaPagina()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const idx = linhas.findIndex((l) => /minhas solicita/i.test(l));
    const trecho = (idx >= 0 ? linhas.slice(idx, idx + 40) : linhas.slice(0, 40)).join(" | ");
    // Status conhecidos do Portal PF / Sinarm (etiquetas da lista).
    const statusConhecidos = [
      "Em análise", "Em deferimento", "Deferido", "Indeferido", "Aguardando documentação",
      "Aguardando pagamento", "Pronto para análise", "Exigência", "Em exigência",
      "Finalizado", "Cancelado", "Rascunho", "Aguardando análise", "Em processamento",
    ];
    const status = statusConhecidos.find((s) => textoDaPagina().includes(s)) || "";
    return {
      status,
      observacao: `Consultado em ${new Date().toLocaleDateString("pt-BR")} às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} — ${trecho.slice(0, 500)}`,
    };
  }

  async function esperar(condicao, timeoutMs = 15000, passoMs = 500) {
    const fim = Date.now() + timeoutMs;
    while (Date.now() < fim) {
      if (condicao()) return true;
      await sleep(passoMs);
    }
    return condicao();
  }

  async function rodar() {
    const job = await enviar({ tipo: "TF_GOV_PEDIR_JOB" });
    if (!job.ok) return; // sem consulta ativa nesta aba: não faz nada
    if (!job.cpf || !job.senhaGov) {
      await enviar({ tipo: "TF_GOV_ERRO", mensagem: "Este cliente não tem CPF e senha gov.br salvos. Edite o cliente na guia Processos e salve as credenciais, com a autorização registrada — ou faça o login manual nesta aba." });
      return;
    }

    // Já logado (navegador confiável, sessão ativa): vai direto ler.
    if (estaLogadoNoPortal()) {
      await enviar({ tipo: "TF_GOV_ESTADO", estado: "lendo-portal", mensagem: "Sessão gov.br já ativa neste navegador — lendo as solicitações." });
      const r = lerSituacao();
      await enviar({ tipo: "TF_GOV_RESULTADO", status: r.status, observacao: r.observacao });
      return;
    }

    // Tela de login do gov.br: CPF -> Continuar -> senha -> Entrar.
    if (estaNaTelaDeLoginGov() || location.hostname.includes("sso.acesso.gov.br")) {
      await enviar({ tipo: "TF_GOV_ESTADO", estado: "preenchendo-login", mensagem: "Preenchendo o login gov.br na aba do portal." });

      const cpfInput = acharInput([
        "#cpf", "input[name='cpf']", "input[name='accountId']", "input[autocomplete='username']",
        "input[inputmode='numeric']", "input[type='text']",
      ]);
      if (cpfInput) {
        preencher(cpfInput, job.cpf.replace(/\D/g, ""));
        await sleep(600);
        clicarBotaoPorTexto(["Continuar", "Avançar"]);
      }

      // Espera a tela de senha aparecer (ou a verificação, ou o portal).
      const senhaApareceu = await esperar(() => {
        const s = acharInput(["#password", "input[name='password']", "input[type='password']"]);
        return !!s || estaLogadoNoPortal() || temVerificacao();
      }, 15000);
      if (!senhaApareceu) {
        await enviar({ tipo: "TF_GOV_ERRO", mensagem: "Não encontrei o campo de senha do gov.br — o layout pode ter mudado. Faça o login manual nesta aba; a guia Processos continua valendo." });
        return;
      }
      if (temCaptcha()) {
        await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br mostrou uma verificação (CAPTCHA). Resolva na aba do portal que está aberta — a extensão não resolve CAPTCHA. Depois que concluir, ela retoma a leitura sozinha." });
        return;
      }
      if (temVerificacao() && !acharInput(["input[type='password']"])) {
        await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br pediu verificação em duas etapas. Peça o código ao cliente e digite na aba do portal, marcando \"salvar este navegador\". A extensão retoma sozinha quando o login concluir." });
        return;
      }
      const senhaInput = acharInput(["#password", "input[name='password']", "input[type='password']"]);
      if (senhaInput) {
        preencher(senhaInput, job.senhaGov);
        await sleep(600);
        clicarBotaoPorTexto(["Entrar", "Continuar", "Acessar"]);
      }

      // Depois de entrar: verificação, portal logado, ou erro de login.
      const concluiu = await esperar(() => estaLogadoNoPortal() || temVerificacao() || temCaptcha(), 20000);
      if (temCaptcha()) {
        await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br mostrou uma verificação (CAPTCHA) depois do login. Resolva na aba do portal que está aberta." });
        return;
      }
      if (temVerificacao() && !estaLogadoNoPortal()) {
        await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br pediu verificação em duas etapas. Peça o código ao cliente e digite na aba do portal, marcando \"salvar este navegador\". A extensão retoma sozinha quando o login concluir." });
        return;
      }
      if (!concluiu || !estaLogadoNoPortal()) {
        // Pode ter caído numa tela intermediária do portal (Sinarm, por
        // exemplo, não tem "Minhas solicitações"): tenta ler mesmo assim.
        const r = lerSituacao();
        if (r.status) {
          await enviar({ tipo: "TF_GOV_RESULTADO", status: r.status, observacao: r.observacao });
          return;
        }
        await enviar({ tipo: "TF_GOV_ERRO", mensagem: "O login não concluiu ou a página do portal mudou. Verifique na aba do portal se entrou com a conta certa e anote o status na guia Processos." });
        return;
      }
    }

    // Logado: lê a lista de solicitações.
    await enviar({ tipo: "TF_GOV_ESTADO", estado: "lendo-portal", mensagem: "Login concluído — lendo as solicitações no portal." });
    await esperar(() => estaLogadoNoPortal(), 15000);
    const resultado = lerSituacao();
    await enviar({ tipo: "TF_GOV_RESULTADO", status: resultado.status, observacao: resultado.observacao });
  }

  // Retoma sozinho depois que o despachante resolve a verificação na
  // aba: qualquer navegação na aba (login concluído) reexecuta.
  rodar().catch(() => {});
})();
