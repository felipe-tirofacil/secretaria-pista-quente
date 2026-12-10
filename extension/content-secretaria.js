// ---------------------------------------------------------------------------
// Content script da Secretaria (extensão Tiro Fácil)
//
// Roda nas páginas da Secretaria / tirofacil.com.br e faz a ponte entre
// a guia "Processos" (React) e o background da extensão:
//  - anuncia a extensão para a página, para a guia mostrar "Extensão
//    instalada" e usar o fluxo automático em vez do manual;
//  - escuta window.postMessage da página (origem = a própria página)
//    com { type: "TF_EXT_CONSULTAR", clienteId } e repassa ao
//    background, que abre o portal numa ABA NORMAL;
//  - repassa os avisos do background (estado da consulta, verificação
//    pedida, resultado salvo, erro) para a página, como CustomEvent
//    "tiro-facil-extensao-aviso".
// Nenhuma credencial passa por aqui: CPF/senha só circulam entre o
// background e o content script do gov.br, em memória.
//
// DETECÇÃO — POR QUE O MARCADOR É NO DOM (correção 10/12/2026):
// O content script roda num MUNDO ISOLADO do Chrome (MV3): uma
// propriedade posta em `window` aqui (ex.: window.__tiroFacilExtensao)
// NÃO aparece no `window` que a página React lê — são objetos
// diferentes. E o evento "tiro-facil-extensao-pronta" disparava uma
// só vez, no carregamento da página, ANTES de o usuário abrir a guia
// "Processos" (o componente monta só então e perdia o evento). Por
// isso a Secretaria dizia "Sem a extensão" mesmo com ela instalada.
// O DOM, ao contrário, É compartilhado entre os mundos: um atributo
// em <html> (document.documentElement.dataset) é visível para a
// página a qualquer momento. Por isso o anúncio usa:
//   1. documentElement.dataset.tiroFacilExtensao = "0.1.0" (persistente,
//      a página lê quando quiser — inclusive muito depois de carregar);
//   2. o evento "tiro-facil-extensao-pronta" (compatibilidade);
//   3. re-anúncio quando a página pede ("tiro-facil-verificar-extensao",
//      disparado pelo botão "Verificar novamente" da guia).
// ---------------------------------------------------------------------------

(function () {
  if (window.__tfSecretariaContentLoaded) return;
  window.__tfSecretariaContentLoaded = true;

  function anunciar() {
    try {
      // Marcador no DOM — visível para a página em qualquer momento.
      document.documentElement.dataset.tiroFacilExtensao = "0.1.0";
    } catch (_) {}
    try { window.__tiroFacilExtensao = true; } catch (_) {}
    window.dispatchEvent(new CustomEvent("tiro-facil-extensao-pronta", { detail: { versao: "0.1.0" } }));
  }

  anunciar();
  // A página pode pedir o re-anúncio (botão "Verificar novamente").
  window.addEventListener("tiro-facil-verificar-extensao", anunciar);
  // Se a aba voltar a ficar visível depois de instalada, anuncia de novo.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) anunciar();
  });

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
