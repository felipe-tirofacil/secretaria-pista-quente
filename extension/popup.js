// Popup da extensão — só mostra o estado; não guarda credencial nenhuma.
document.getElementById("abrir").addEventListener("click", () => {
  chrome.tabs.create({ url: "https://secretaria.tirofacil.com.br" });
});
chrome.runtime.sendMessage({ tipo: "TF_EXT_STATUS" }, (res) => {
  const el = document.getElementById("estado");
  if (!res || !res.ok) { el.textContent = "Extensão instalada. Abra a guia Processos na Secretaria."; return; }
  el.textContent = res.emAndamento
    ? `Consulta em andamento: ${res.cliente || ""} — ${res.estado || ""}`
    : "Pronta. Nenhuma consulta em andamento.";
});
