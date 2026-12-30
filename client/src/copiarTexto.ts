// Copiar texto no iPhone/PWA (30/12/2026): o navigator.clipboard pode
// nao existir ou recusar dentro do aplicativo instalado, e o botao
// parecia morto. Primeiro tenta a selecao classica ainda dentro do
// toque (execCommand), depois a Clipboard API. Se os dois falharem,
// quem chama mostra o texto selecionado para copiar na mao.
export async function copiarTexto(texto: string): Promise<boolean> {
  if (!texto) return false;
  try {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.contentEditable = "true";
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.width = "2em";
    area.style.height = "2em";
    area.style.padding = "0";
    area.style.border = "none";
    area.style.outline = "none";
    area.style.boxShadow = "none";
    area.style.background = "transparent";
    area.style.fontSize = "16px";
    area.style.opacity = "0.01";
    const rolagemX = window.scrollX;
    const rolagemY = window.scrollY;
    document.body.appendChild(area);
    area.focus({ preventScroll: true });
    area.select();
    area.setSelectionRange(0, texto.length);
    let copiou = false;
    try { copiou = document.execCommand("copy"); } catch { copiou = false; }
    document.body.removeChild(area);
    window.scrollTo(rolagemX, rolagemY);
    if (copiou) return true;
  } catch { /* tenta a Clipboard API abaixo */ }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch { /* sem permissao: quem chama mostra o texto */ }
  return false;
}
