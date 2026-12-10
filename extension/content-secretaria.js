// ---------------------------------------------------------------------------
// Content script da Secretaria (extensão Tiro Fácil)
//
// Roda nas páginas da Secretaria / tirofacil.com.br e faz a ponte entre
// a guia "Processos" (React) e o background da extensão:
//  - marca window.__tiroFacilExtensao = true e dispara o evento
//    "tiro-facil-extensao-pronta", para a guia mostrar "Extensão
//    instalada" e usar o fluxo automático em vez do manual;
//  - escuta window.postMessage da página (origem = a própria página)
//    com { type: "TF_EXT_CONSULTAR", clienteId } e repassa ao
//    background, que abre o portal numa ABA NORMAL;
//  - repassa os avisos do background (estado da consulta, verificação
//    pedida, resultado salvo, erro) para a página, como CustomEvent
//    "tiro-facil-extensao-aviso".
// Nenhuma credencial passa por aqui: CPF/senha só circulam entre o
// background e o content script do gov.br, em memória.
// ---------------------------------------------------------------------------

(function () {
  if (window.__tfSecretariaContentLoaded) return;
  window.__tfSecretariaContentLoaded = true;

  window.__tiroFacilExtensao = true;
  window.dispatchEvent(new CustomEvent("tiro-facil-extensao-pronta", { detail: { versao: "0.1.0" } }));

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const dados = event.data || {};
    if (dados.type !== "TF_EXT_CONSULTAR" || !dados.clienteId) return;
    chrome.runtime.sendMessage({ tipo: "TF_EXT_CONSULTAR", clienteId: dados.clienteId }, (res) => {
      window.dispatchEvent(new CustomEvent("tiro-facil-extensao-aviso", {
        detail: res && res.ok
          ? { estado: "abrindo-portal", mensagem: "A extensão abriu o portal da PF numa aba normal do Chrome." }
          : { estado: "erro", mensagem: (res && res.message) || "Não consegui iniciar a consulta pela extensão." },
      }));
    });
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.tipo !== "TF_EXT_AVISO") return;
    window.dispatchEvent(new CustomEvent("tiro-facil-extensao-aviso", {
      detail: { estado: msg.estado || "", mensagem: msg.mensagem || "" },
    }));
  });
})();
