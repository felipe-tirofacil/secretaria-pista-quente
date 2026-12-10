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
// BUG CORRIGIDO 10/12/2026 (teste do Felipe, 11:09 -03): quando o gov.br
// pedia o código de 2FA, a extensão digitava o CPF de novo no campo do
// código (erro "O código deve conter 6 dígitos"). Causa: ao navegar para
// a tela do código, o content script é injetado de novo e rodar() recomeçava
// do zero — e o campo do código casava com os seletores genéricos de CPF
// ("input[inputmode='numeric']", "input[type='text']"). Correção em 3
// camadas: (1) guarda no início de rodar(): se é a tela do código, PARA
// e avisa, sem preencher nada; (2) o campo de CPF agora só é aceito por
// seletor específico de CPF (nunca genérico) e nunca se parecer com campo
// de código; (3) depois de clicar em "Entrar", o background marca
// loginEnviado — numa reinjeção posterior o script NUNCA preenche de
// novo, só observa: se o portal logou, lê o resultado; se está na tela
// do código, avisa e aguarda o despachante digitar o código. Regra geral
// daqui em diante: o preenchimento automático é EXATAMENTE CPF, senha e
// "Entrar" — nenhum outro campo, em nenhuma outra tela.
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

  // REGRESSÃO DA v0.1.2 (teste do Felipe, 11:27 -03): a v0.1.2 pôs uma
  // guarda no início de rodar() que abortava quando temVerificacao()
  // era verdadeiro — mas temVerificacao() devolvia true na tela NORMAL
  // de login do gov.br, porque a página SEMPRE traz o hCaptcha
  // embutido (<div id="hcaptcha"> + script js.hcaptcha.com, que no
  // navegador renderiza [data-sitekey]/iframe). Resultado: o portal
  // abria e NADA era digitado — nem CPF, nem senha. Correção na
  // v0.1.3: hCaptcha presente NÃO é verificação em duas etapas e NUNCA
  // bloqueia o preenchimento do login. A guarda do início de rodar()
  // usa SÓ estaNaTelaDeCodigo2FA() (texto de 2FA + campo de código, ou
  // tela sem campo de CPF nem de senha). temVerificacao() virou só
  // texto (sem consulta ao DOM de captcha) e só é usada onde a tela de
  // código já foi descartada. O captcha só é tratado depois do Entrar,
  // e só se estiver VISÍVEL (temCaptchaVisivel). O campo real de CPF
  // do gov.br, conferido na página ao vivo em 10/12/2026, é
  // <input id="accountId" name="accountId" type="tel"
  // inputmode="numeric" placeholder="Digite seu CPF"> — por isso os
  // fallbacks de CPF são placeholder "CPF" e type="tel" (nunca
  // input[type='text'] nem input[inputmode='numeric'], que casam com
  // o campo do código de 6 dígitos).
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
      t.includes("gerar código de acesso") ||
      t.includes("código gerado")
    );
  }

  // CAPTCHA de verdade (desafio visível na tela), não o widget
  // embutido e oculto que o gov.br carrega em toda tela de login.
  // Um iframe/[data-sitekey] escondido (display:none) não conta.
  function temCaptchaVisivel() {
    const els = document.querySelectorAll("iframe[src*='recaptcha'], iframe[src*='hcaptcha'], .g-recaptcha, [data-sitekey]");
    for (const el of els) {
      if (el && el.offsetParent !== null) return true;
    }
    return false;
  }

  // Tela do código de 2FA (a que o Felipe viu em 10/12/2026): o campo do
  // código é um input numérico/texto genérico — idêntico, para um seletor
  // genérico, ao campo de CPF. Por isso esta função existe separada: ela
  // é a guarda que impede QUALQUER preenchimento nessa tela.
  function estaNaTelaDeCodigo2FA() {
    const t = textoDaPagina().toLowerCase();
    const textoDeCodigo =
      t.includes("verificação em duas etapas") ||
      t.includes("verificacao em duas etapas") ||
      t.includes("confirme sua identidade") ||
      t.includes("gerar código de acesso") ||
      t.includes("código gerado") ||
      t.includes("digite abaixo o código");
    if (!textoDeCodigo) return false;
    // Campo típico de código: input de código/otp/token, ou um único
    // input numérico na tela sem campo de CPF nem de senha por perto.
    const campoCodigo = document.querySelector(
      "input[name*='code' i], input[name*='otp' i], input[name*='token' i], input[name*='codigo' i], input[id*='code' i], input[id*='otp' i]"
    );
    const temCampoSenha = !!acharInput(["#password", "input[name='password']", "input[type='password']"]);
    const temCampoCpf = !!document.querySelector("#cpf, input[name='cpf'], input[name='accountId']");
    return !!campoCodigo || (!temCampoSenha && !temCampoCpf);
  }

  // Um input é campo de código (nunca de CPF) se o nome/id sugerir
  // código/otp/token — ou se a página for a tela de 2FA.
  function ehCampoDeCodigo(el) {
    if (!el) return false;
    const id = `${el.id || ""} ${el.name || ""} ${el.getAttribute("aria-label") || ""}`.toLowerCase();
    return /code|otp|token|codigo|verific/.test(id) || estaNaTelaDeCodigo2FA();
  }

  function temCaptcha() {
    return temCaptchaVisivel();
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

  // FILTRO DA LEITURA (pedido do Felipe, 10/12/2026 às 12:50, refinado
  // às 12:51): antes a extensão lia o texto inteiro da página e jogava
  // tudo na observação — menu ("Minhas solicitações", "Iniciar nova
  // solicitação"), cabeçalhos, rodapé, versão e copyright. Agora ela lê
  // SÓ as linhas da tabela de solicitações e traz SÓ os processos já
  // protocolados que ainda estão EM ANÁLISE ou PRONTOS PARA ANÁLISE.
  // Processos completos (Deferido, Indeferido, Finalizado, Cancelado)
  // e processos aguardando documentos / em exigência NÃO aparecem.
  // Sem processo em andamento: "Nenhum processo em andamento".
  // Devolve { status, observacao, processos } — processos é a lista
  // limpa [{ solicitacao, protocolo, data, status }]; status é o do
  // primeiro processo em andamento (ou "" quando não há nenhum).
  const STATUS_EM_ANDAMENTO = [
    { norm: "em analise", label: "Em análise" },
    { norm: "pronto para analise", label: "Pronto para análise" },
    { norm: "pronto p/ analise", label: "Pronto para análise" },
  ];

  function normalizarTexto(s) {
    return (s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function statusEmAndamento(status) {
    const n = normalizarTexto(status);
    return STATUS_EM_ANDAMENTO.find((e) => n.includes(e.norm)) || null;
  }

  function textoCelula(el) {
    return (el.innerText || el.textContent || "").trim();
  }

  // Lê as linhas da tabela "Minhas solicitações" do Portal PF (ou a
  // tabela equivalente do Sinarm): colunas Solicitação, Protocolo (ou
  // Requerimento/Número), Data da solicitação e Status. Só devolve as
  // linhas com protocolo preenchido E status em análise / pronto para
  // análise — o resto é descartado aqui, nunca chega à Secretaria.
  function lerTabelaSolicitacoes() {
    const tabelas = Array.from(document.querySelectorAll("table"));
    for (const tabela of tabelas) {
      const linhas = Array.from(tabela.querySelectorAll("tr"));
      if (!linhas.length) continue;
      let idxCab = linhas.findIndex((l) => l.querySelectorAll("th").length > 0);
      if (idxCab < 0) idxCab = 0;
      const cab = Array.from(linhas[idxCab].querySelectorAll("th, td")).map(textoCelula).map(normalizarTexto);
      const idxProtocolo = cab.findIndex((h) => /protocolo|requerimento|numero/.test(h));
      const idxStatus = cab.findIndex((h) => h.includes("status") || h.includes("situacao"));
      const idxData = cab.findIndex((h) => /data/.test(h));
      const idxSolicitacao = cab.findIndex((h) => /solicitacao/.test(h));
      if (idxProtocolo < 0 || idxStatus < 0) continue;
      const processos = [];
      for (let i = idxCab + 1; i < linhas.length; i++) {
        const cels = Array.from(linhas[i].querySelectorAll("td, th")).map(textoCelula);
        if (!cels.length) continue;
        const protocolo = cels[idxProtocolo] || "";
        const status = cels[idxStatus] || "";
        if (!protocolo) continue; // sem protocolo: não é processo protocolado
        const emAndamento = statusEmAndamento(status);
        if (!emAndamento) continue; // completo ou aguardando documentos: fora
        processos.push({
          solicitacao: idxSolicitacao >= 0 ? (cels[idxSolicitacao] || "") : "",
          protocolo,
          data: idxData >= 0 ? (cels[idxData] || "") : "",
          status: emAndamento.label,
        });
      }
      if (processos.length) return processos;
    }
    return [];
  }

  // Sem tabela no DOM (Sinarm sem tabela ou layout diferente): só
  // procura os status permitidos no texto — nunca devolve menu, rodapé,
  // versão ou copyright, só o status em andamento, se houver.
  function lerStatusNoTexto() {
    const linhas = textoDaPagina().split("\n").map((l) => l.trim()).filter(Boolean);
    const achados = [];
    for (const l of linhas) {
      const e = statusEmAndamento(l);
      if (e && !achados.includes(e.label)) achados.push(e.label);
    }
    return achados;
  }

  function lerSituacao() {
    const agora = `Consultado em ${new Date().toLocaleDateString("pt-BR")} às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
    const processos = lerTabelaSolicitacoes();
    if (processos.length) {
      const linhas = processos.map(
        (p) => `• Protocolo ${p.protocolo}${p.data ? ` — ${p.data}` : ""} — ${p.status}${p.solicitacao ? ` (${p.solicitacao})` : ""}`
      );
      return {
        status: processos[0].status,
        observacao: `${agora} — Processos em andamento:\n${linhas.join("\n")}`,
        processos,
      };
    }
    const statusTexto = lerStatusNoTexto();
    if (statusTexto.length) {
      return { status: statusTexto[0], observacao: `${agora} — ${statusTexto.join(", ")}`, processos: [] };
    }
    return { status: "", observacao: `${agora} — Nenhum processo em andamento`, processos: [] };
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

    // GUARDA 1 — tela do código de 2FA: NUNCA preencher nada aqui. O campo
    // do código parece um campo de CPF para seletores genéricos — foi
    // exatamente isso que digitou o CPF no campo do código em 10/12/2026.
    // Só avisa a Secretaria e aguarda o despachante digitar o código.
    // O aviso é TF_GOV_PRECISA_2FA (não o genérico de verificação):
    // o background, ao receber, MARCA o cliente na Secretaria — selo
    // "Verificação em duas etapas" ao lado da "Última consulta"
    // (pedido do Felipe, 10/12/2026 às 12:47). CAPTCHA continua com o
    // tipo genérico e NÃO marca o selo.
    // ATENÇÃO (v0.1.3): esta guarda usa SÓ estaNaTelaDeCodigo2FA().
    // NÃO usar temVerificacao() aqui: a tela normal de login do gov.br
    // sempre traz o hCaptcha embutido, e a v0.1.2 abortava nela sem
    // digitar nada (bug do Felipe, 11:27 -03).
    if (!estaLogadoNoPortal() && estaNaTelaDeCodigo2FA()) {
      await enviar({ tipo: "TF_GOV_PRECISA_2FA", mensagem: "O gov.br pediu verificação em duas etapas. Peça o código ao cliente e digite na aba do portal, marcando \"salvar este navegador\". A extensão não digita nada no campo do código — ela retoma sozinha quando o login concluir." });
      return;
    }

    // GUARDA 2 — login já enviado (o script foi injetado de novo porque o
    // gov.br navegou, ex.: para a tela do código): NUNCA preencher de
    // novo. Só observa: se o portal logou, lê o resultado; senão, aguarda
    // a verificação manual sem tocar em nenhum campo.
    if (job.loginEnviado || job.estado === "aguardando-verificacao") {
      const logou = await esperar(() => estaLogadoNoPortal() || estaNaTelaDeCodigo2FA(), 20000);
      if (estaLogadoNoPortal()) {
        await enviar({ tipo: "TF_GOV_ESTADO", estado: "lendo-portal", mensagem: "Login concluído — lendo as solicitações no portal." });
        const r = lerSituacao();
        await enviar({ tipo: "TF_GOV_RESULTADO", status: r.status, observacao: r.observacao });
        return;
      }
      if (logou) {
        await enviar({ tipo: "TF_GOV_PRECISA_2FA", mensagem: "O gov.br pediu verificação em duas etapas. Peça o código ao cliente e digite na aba do portal, marcando \"salvar este navegador\". A extensão não digita nada no campo do código — ela retoma sozinha quando o login concluir." });
      }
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

      // CPF — primeiro por seletor específico de CPF. Os seletores
      // genéricos ("input[inputmode='numeric']", "input[type='text']")
      // continuam PROIBIDOS: eles casavam com o campo do código de 2FA
      // e digitavam o CPF nele (bug de 10/12/2026). Os fallbacks abaixo
      // só valem fora da tela do código (a GUARDA 1 já descartou ela)
      // e só casam com o campo REAL de CPF do gov.br, conferido na
      // página ao vivo em 10/12/2026: <input id="accountId"
      // name="accountId" type="tel" inputmode="numeric"
      // placeholder="Digite seu CPF"> — placeholder com "CPF" e
      // type="tel" não existem no campo do código de 6 dígitos.
      const cpfInput = acharInput([
        "#cpf", "input[name='cpf']", "input[name='accountId']", "#accountId", "input[autocomplete='username']",
        "input[placeholder*='CPF' i]", "input[type='tel']",
      ]);
      if (cpfInput && !ehCampoDeCodigo(cpfInput)) {
        preencher(cpfInput, job.cpf.replace(/\D/g, ""));
        await sleep(600);
        clicarBotaoPorTexto(["Continuar", "Avançar"]);
      }

      // Espera a tela de senha aparecer (ou a verificação, ou o portal).
      // NÃO usar temVerificacao() aqui: o hCaptcha embutido da tela de
      // login faria a espera terminar antes da senha aparecer (v0.1.3).
      const senhaApareceu = await esperar(() => {
        const s = acharInput(["#password", "input[name='password']", "input[type='password']"]);
        return !!s || estaLogadoNoPortal() || estaNaTelaDeCodigo2FA();
      }, 15000);
      if (!senhaApareceu) {
        if (temCaptchaVisivel()) {
          await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br mostrou uma verificação (CAPTCHA) antes da senha. Resolva na aba do portal que está aberta — a extensão não resolve CAPTCHA. Depois que concluir, ela retoma a leitura sozinha." });
          return;
        }
        await enviar({ tipo: "TF_GOV_ERRO", mensagem: "Não encontrei o campo de senha do gov.br — o layout pode ter mudado. Faça o login manual nesta aba; a guia Processos continua valendo." });
        return;
      }
      if (temCaptchaVisivel() && !acharInput(["input[type='password']"])) {
        await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br mostrou uma verificação (CAPTCHA). Resolva na aba do portal que está aberta — a extensão não resolve CAPTCHA. Depois que concluir, ela retoma a leitura sozinha." });
        return;
      }
      if (estaNaTelaDeCodigo2FA() && !acharInput(["input[type='password']"])) {
        await enviar({ tipo: "TF_GOV_PRECISA_2FA", mensagem: "O gov.br pediu verificação em duas etapas. Peça o código ao cliente e digite na aba do portal, marcando \"salvar este navegador\". A extensão retoma sozinha quando o login concluir." });
        return;
      }
      const senhaInput = acharInput(["#password", "input[name='password']", "input[type='password']", "input[placeholder*='senha' i]"]);
      if (senhaInput && !estaNaTelaDeCodigo2FA()) {
        preencher(senhaInput, job.senhaGov);
        await sleep(600);
        clicarBotaoPorTexto(["Entrar", "Continuar", "Acessar"]);
        // A partir daqui, o login foi enviado: nenhuma reinjeção deste
        // script pode preencher de novo (ver GUARDA 2 no início de rodar).
        await enviar({ tipo: "TF_GOV_LOGIN_ENVIADO" });
      }

      // Depois de entrar: verificação, portal logado, ou erro de login.
      const concluiu = await esperar(() => estaLogadoNoPortal() || estaNaTelaDeCodigo2FA() || temCaptchaVisivel(), 20000);
      if (temCaptchaVisivel()) {
        await enviar({ tipo: "TF_GOV_PRECISA_VERIFICACAO", mensagem: "O gov.br mostrou uma verificação (CAPTCHA) depois do login. Resolva na aba do portal que está aberta." });
        return;
      }
      if (estaNaTelaDeCodigo2FA() && !estaLogadoNoPortal()) {
        await enviar({ tipo: "TF_GOV_PRECISA_2FA", mensagem: "O gov.br pediu verificação em duas etapas. Peça o código ao cliente e digite na aba do portal, marcando \"salvar este navegador\". A extensão retoma sozinha quando o login concluir." });
        return;
      }
      if (!concluiu || !estaLogadoNoPortal()) {
        // Pode ter caído numa tela intermediária do portal (Sinarm, por
        // exemplo, não tem "Minhas solicitações"): tenta ler mesmo assim.
        // Só vale como resultado se a tabela trouxe processo em andamento
        // — "Nenhum processo em andamento" aqui não prova nada, porque
        // pode ser só que o login não concluiu.
        const r = lerSituacao();
        if (r.status || r.processos.length) {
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
