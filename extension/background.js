// ---------------------------------------------------------------------------
// Tiro Fácil — Consulta de Processos (extensão do Chrome, MV3)
//
// O QUE ELA FAZ
// Na guia "Processos" da Secretaria, ao clicar em "Consultar processo"
// de um cliente, a extensão abre o portal da PF numa ABA NORMAL do
// Chrome — chrome.tabs.create, no mesmo perfil e na mesma janela do
// despachante. NUNCA usa chrome.windows.create (janelinha/popup) e
// nunca abre janela anônima: é isso que faz o "salvar este navegador"
// do gov.br valer de verdade. A janelinha do Controle Bélico era como
// um navegador novo a cada consulta, por isso o gov.br pedia o código
// de duas etapas sempre, mesmo com "salvar navegador" marcado. Numa
// aba normal, os cookies e o navegador confiável do gov.br são os
// mesmos de sempre — o código só volta a ser pedido quando a sessão
// expirar ou os cookies forem limpos.
//
// SEGURANÇA DAS CREDENCIAIS (lido com atenção antes de mudar)
// - CPF e senha gov.br do cliente NUNCA são gravados pela extensão:
//   nem em chrome.storage, nem em localStorage, nem em arquivo, nem
//   em log. Ficam só numa variável em memória do service worker
//   (o "job" ativo), e são apagados ao terminar, ao fechar a aba,
//   ao expirar (10 min) ou ao trocar de cliente.
// - A extensão busca as credenciais direto no servidor da Secretaria
//   (POST /api/processos/:id/consultar, com o cookie da sessão do
//   despachante logado no mesmo Chrome — por isso a extensão só
//   funciona no Chrome/perfil onde o despachante está logado na
//   Secretaria). A página da Secretaria nunca recebe a senha em
//   texto puro nesse fluxo.
// - A extensão NÃO resolve CAPTCHA e NÃO burla verificação do gov.br:
//   se o gov.br pedir código de duas etapas, ela para o preenchimento
//   e avisa a Secretaria; o despachante resolve na aba do portal
//   (o cliente envia o código), e a extensão retoma a leitura
//   quando o login concluir. Se o gov.br mostrar CAPTCHA, ela também
//   para e avisa — o despachante resolve na aba.
// - Uma só consulta por vez no job da extensão (o background recusa
//   um segundo TF_EXT_CONSULTAR enquanto houver um job ativo). O
//   temporizador da guia é só informativo e NÃO trava o botão
//   "Consultar" (correção do Felipe, 10/12/2026): um clique só abre
//   o portal e não garante que o processo foi consultado.
//
// COMO O LOGIN É PREENCHIDO
// O content script (content-gov.js) roda nas páginas do gov.br e do
// Portal PF/Sinarm. Ele preenche o CPF, clica em "Continuar", preenche
// a senha e clica em "Entrar" — sempre com os seletores do gov.br
// conferidos na hora, com várias tentativas de localização. O gov.br
// muda o layout de tempos em tempos: se um campo não for encontrado,
// a extensão avisa e deixa a aba aberta para o login manual, sem
// travar a guia. Depois do login, ela lê a lista "Minhas solicitações"
// (Portal PF) ou a tabela de requerimentos (Sinarm) e devolve o
// status para a Secretaria (POST /api/processos/:id/resultado).
// LIMITE DO PREENCHIMENTO (correção 10/12/2026): exatamente CPF, senha
// e "Entrar" — e só UMA vez por consulta. Depois de clicar em "Entrar"
// o job marca loginEnviado=true; se o gov.br navegar (ex.: para a tela
// do código de 2FA) e o content script for injetado de novo, ele recebe
// loginEnviado e NÃO preenche nenhum campo — em especial nunca digita
// nada no campo do código de 2FA. Nesse passo ele só avisa a Secretaria
// e aguarda o despachante digitar o código, retomando só a leitura
// depois que o login concluir.
// ---------------------------------------------------------------------------

const SECRETARIA_ORIGINS = [
  "https://secretaria.tirofacil.com.br",
  "https://tirofacil.com.br",
];

// Job ativo — SÓ EM MEMÓRIA, nunca persistido. Apagado em limparJob().
let jobAtivo = null; // { clienteId, nome, tipo, url, cpf, senhaGov, tabId, secretariaTabId, estado, tentativasLogin, loginEnviado, criadoEm }
const JOB_TTL_MS = 10 * 60 * 1000;

function limparJob(motivo, fecharAba = false) {
  if (fecharAba && jobAtivo) {
    try { chrome.tabs.remove(jobAtivo.tabId).catch(() => {}); } catch (_) {}
  }
  // Apaga as credenciais da memória — a única cópia que a extensão tem.
  jobAtivo = null;
}

function avisarSecretaria(tabId, mensagem) {
  if (!tabId) return;
  chrome.tabs.sendMessage(tabId, { tipo: "TF_EXT_AVISO", ...mensagem }).catch(() => {});
  // A aba da Secretaria também escuta via content script; o popup
  // mostra o mesmo estado quando aberto.
}

function baseSecretaria() {
  return SECRETARIA_ORIGINS[0];
}

async function buscarConsulta(clienteId) {
  // Usa o cookie de sessão da Secretaria no mesmo Chrome/perfil.
  const res = await fetch(`${baseSecretaria()}/api/processos/${clienteId}/consultar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: "{}",
  });
  const dados = await res.json().catch(() => ({}));
  if (!res.ok || !dados.ok) {
    const erro = new Error(dados.message || `A Secretaria devolveu ${res.status}.`);
    erro.status = res.status;
    throw erro;
  }
  return dados; // { url, tipoLabel, cpf, senhaGov, temSenha, ... }
}

async function enviarResultado(clienteId, resultado) {
  const res = await fetch(`${baseSecretaria()}/api/processos/${clienteId}/resultado`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      status: resultado.status || "",
      observacao: resultado.observacao || "",
    }),
  });
  return res.json().catch(() => ({}));
}

// Detecção automática de 2FA (pedido do Felipe, 10/12/2026 às 12:47):
// quando o content script encontra a tela do código de duas etapas do
// gov.br, ele manda TF_GOV_PRECISA_2FA — e o background marca o cliente
// na Secretaria (rota /verificacao), para o selo aparecer ao lado da
// "Última consulta". Não é preenchimento manual: só marca quando a
// tela do código foi VISTA de verdade. CAPTCHA não marca (continua só
// TF_GOV_PRECISA_VERIFICACAO). Se a chamada falhar, a consulta continua
// — o selo é informação, não trava nada.
async function marcarVerificacaoDuasEtapas(clienteId) {
  try {
    await fetch(`${baseSecretaria()}/api/processos/${clienteId}/verificacao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: "{}",
    });
  } catch (_) {}
}

async function iniciarConsulta(clienteId, secretariaTabId) {
  if (jobAtivo) {
    throw new Error("Já há uma consulta em andamento. Aguarde ela terminar antes de consultar outro cliente.");
  }
  const dados = await buscarConsulta(clienteId);
  if (!dados.url) throw new Error("A Secretaria não devolveu a URL do portal.");

  // ABA NORMAL, na mesma janela e no mesmo perfil — o ponto central
  // desta extensão. Nada de chrome.windows.create, nada de aba anônima.
  const aba = await chrome.tabs.create({ url: dados.url, active: true });
  jobAtivo = {
    clienteId,
    nome: dados.nome || "",
    tipo: dados.tipoLabel || "",
    url: dados.url,
    cpf: dados.cpf || "",
    senhaGov: dados.senhaGov || "",
    tabId: aba.id,
    secretariaTabId,
    estado: "abrindo-portal",
    tentativasLogin: 0,
    loginEnviado: false,
    criadoEm: Date.now(),
  };
  // Expira o job (e apaga as credenciais da memória) se nada acontecer.
  setTimeout(() => {
    if (jobAtivo && jobAtivo.clienteId === clienteId && jobAtivo.estado !== "concluido") {
      avisarSecretaria(secretariaTabId, {
        estado: "erro",
        mensagem: "A consulta expirou sem concluir (10 min). As credenciais foram apagadas da memória da extensão. Tente de novo.",
      });
      limparJob("timeout");
    }
  }, JOB_TTL_MS);
  return { ok: true, estado: "abrindo-portal" };
}

chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  (async () => {
    try {
      if (msg.tipo === "TF_EXT_CONSULTAR") {
        const r = await iniciarConsulta(msg.clienteId, sender.tab?.id);
        responder(r);
        return;
      }
      if (msg.tipo === "TF_EXT_STATUS") {
        responder({
          ok: true,
          instalada: true,
          emAndamento: !!jobAtivo,
          estado: jobAtivo ? jobAtivo.estado : "livre",
          cliente: jobAtivo ? jobAtivo.nome : "",
        });
        return;
      }
      // O content script do gov.br/Portal PF pede as credenciais do job
      // ativo para preencher o login. Só responde se a aba que pede for
      // a aba da consulta — nunca para outra aba.
      if (msg.tipo === "TF_GOV_PEDIR_JOB") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) {
          responder({ ok: false, message: "Sem consulta ativa nesta aba." });
          return;
        }
        responder({
          ok: true,
          clienteId: jobAtivo.clienteId,
          nome: jobAtivo.nome,
          cpf: jobAtivo.cpf,
          senhaGov: jobAtivo.senhaGov,
          temSenha: !!jobAtivo.senhaGov,
          estado: jobAtivo.estado,
          loginEnviado: !!jobAtivo.loginEnviado,
        });
        return;
      }
      // O content script clicou em "Entrar": a partir daqui, nenhuma
      // reinjeção pode preencher de novo (ver content-gov.js, GUARDA 2).
      if (msg.tipo === "TF_GOV_LOGIN_ENVIADO") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) { responder({ ok: false }); return; }
        jobAtivo.loginEnviado = true;
        jobAtivo.estado = "aguardando-login";
        responder({ ok: true });
        return;
      }
      if (msg.tipo === "TF_GOV_ESTADO") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) { responder({ ok: false }); return; }
        jobAtivo.estado = msg.estado || jobAtivo.estado;
        avisarSecretaria(jobAtivo.secretariaTabId, { estado: jobAtivo.estado, mensagem: msg.mensagem || "" });
        responder({ ok: true });
        return;
      }
      // O gov.br pediu verificação/CAPTCHA: parar o preenchimento e
      // deixar o despachante resolver NA ABA (normal) que está aberta.
      // TF_GOV_PRECISA_2FA é só a tela do código de duas etapas: além
      // de avisar, MARCA o cliente na Secretaria (selo automático ao
      // lado da "Última consulta" — pedido do Felipe, 10/12/2026 às
      // 12:47). CAPTCHA (TF_GOV_PRECISA_VERIFICACAO) não marca.
      if (msg.tipo === "TF_GOV_PRECISA_2FA") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) { responder({ ok: false }); return; }
        jobAtivo.estado = "aguardando-verificacao";
        await marcarVerificacaoDuasEtapas(jobAtivo.clienteId);
        avisarSecretaria(jobAtivo.secretariaTabId, {
          estado: "aguardando-verificacao",
          mensagem: msg.mensagem || "O gov.br pediu verificação em duas etapas. Resolva na aba do portal que está aberta — o cliente envia o código e você digita, marcando \"salvar este navegador\". A extensão retoma sozinha quando o login concluir.",
        });
        responder({ ok: true });
        return;
      }
      if (msg.tipo === "TF_GOV_PRECISA_VERIFICACAO") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) { responder({ ok: false }); return; }
        jobAtivo.estado = "aguardando-verificacao";
        avisarSecretaria(jobAtivo.secretariaTabId, {
          estado: "aguardando-verificacao",
          mensagem: msg.mensagem || "O gov.br pediu verificação. Resolva na aba do portal que está aberta — o cliente envia o código e você digita, marcando \"salvar este navegador\". A extensão retoma sozinha quando o login concluir.",
        });
        responder({ ok: true });
        return;
      }
      if (msg.tipo === "TF_GOV_RESULTADO") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) { responder({ ok: false }); return; }
        const clienteId = jobAtivo.clienteId;
        const secretariaTabId = jobAtivo.secretariaTabId;
        const observacao = msg.observacao || "";
        const status = msg.status || "";
        jobAtivo.estado = "concluido";
        // Salva o resultado na Secretaria e SÓ DEPOIS apaga o job.
        const salvo = await enviarResultado(clienteId, { status, observacao });
        avisarSecretaria(secretariaTabId, {
          estado: salvo.ok ? "concluido" : "erro",
          mensagem: salvo.ok
            ? `Consulta concluída: ${status || "situação lida no portal"}.`
            : "A situação foi lida no portal, mas não consegui salvar na Secretaria. Anote o status na observação do cliente.",
        });
        limparJob("concluido");
        responder({ ok: true });
        return;
      }
      if (msg.tipo === "TF_GOV_ERRO") {
        if (!jobAtivo || sender.tab?.id !== jobAtivo.tabId) { responder({ ok: false }); return; }
        const secretariaTabId = jobAtivo.secretariaTabId;
        avisarSecretaria(secretariaTabId, { estado: "erro", mensagem: msg.mensagem || "Não consegui concluir a consulta no portal. A aba ficou aberta para o login manual." });
        // Não fecha a aba no erro: o despachante continua manual nela.
        jobAtivo = null;
        responder({ ok: true });
        return;
      }
      responder({ ok: false, message: "Mensagem desconhecida." });
    } catch (e) {
      responder({ ok: false, message: e instanceof Error ? e.message : String(e) });
    }
  })();
  return true; // resposta assíncrona
});

// Se a aba da consulta fechar, apaga o job (e as credenciais) na hora.
chrome.tabs.onRemoved.addListener((tabId) => {
  if (jobAtivo && jobAtivo.tabId === tabId) {
    const secretariaTabId = jobAtivo.secretariaTabId;
    jobAtivo = null;
    avisarSecretaria(secretariaTabId, { estado: "erro", mensagem: "A aba do portal foi fechada antes de concluir a consulta." });
  }
});
