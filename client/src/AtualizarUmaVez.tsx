import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

// Padrao Felipe (28/12/2026): Atualizar mostra a animacao do aplicativo
// UMA vez, por 2,5 segundos, enquanto atualiza de verdade (service
// worker + caches + recarregar). A bandeira no sessionStorage faz a
// tela de carregamento depois do reload NAO repetir a animacao.
export function useVeioDeAtualizar(chave: string) {
  const [veio] = useState(() => {
    try { return sessionStorage.getItem(chave) === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { sessionStorage.removeItem(chave); } catch { /* sem sessionStorage */ }
  }, [chave]);
  return veio;
}

export async function atualizarUmaVez(chave: string, prefixosCache: string[] = []) {
  const inicio = performance.now();
  try { sessionStorage.setItem(chave, "1"); } catch { /* segue sem bandeira */ }
  try {
    const regs = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((regs ?? []).map((r) => r.update().catch(() => {})));
    if ("caches" in window) {
      const chaves = await caches.keys();
      await Promise.all(
        chaves
          .filter((k) => prefixosCache.length === 0 || prefixosCache.some((p) => k.startsWith(p)))
          .map((k) => caches.delete(k)),
      );
    }
  } catch { /* recarrega mesmo assim */ }
  const restante = 2500 - (performance.now() - inicio);
  if (restante > 0) await new Promise((r) => setTimeout(r, restante));
  window.location.reload();
}

// Secretaria: identidade propria — pasta de documentos com linhas
// acendendo e certo dourado (nada de alvo, que e do Atleta).
export function BotaoAtualizarSecretaria() {
  const [atualizando, setAtualizando] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={atualizando}
        onClick={() => { if (!atualizando) { setAtualizando(true); void atualizarUmaVez("secretaria-veio-de-atualizar"); } }}
        className="flex min-h-10 items-center gap-1.5 rounded-lg bg-[var(--brand-orange)] px-3 py-1.5 text-xs font-bold text-[#0b2239] shadow-sm disabled:opacity-70"
      >
        <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${atualizando ? "animate-spin" : ""}`} />
        Atualizar
      </button>
      {atualizando && (
        <div data-atualizar-animacao="secretaria" role="status" aria-live="polite"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#0a1628]/95 px-6">
          <div className="text-center">
            <svg viewBox="0 0 120 120" aria-hidden="true" className="secretaria-pasta mx-auto h-36 w-36">
              <rect x="22" y="34" width="76" height="62" rx="10" fill="none" stroke="#d9a441" strokeWidth="5" />
              <path d="M22 46a10 10 0 0 1 10-10h18l8 10h40" fill="none" stroke="#f0b429" strokeWidth="5" strokeLinecap="round" />
              <line className="secretaria-linha" x1="38" y1="62" x2="82" y2="62" stroke="#7ea6c4" strokeWidth="5" strokeLinecap="round" />
              <line className="secretaria-linha secretaria-linha-2" x1="38" y1="76" x2="70" y2="76" stroke="#7ea6c4" strokeWidth="5" strokeLinecap="round" />
              <path className="secretaria-certo" d="M46 88l10 10 20-22" fill="none" stroke="#f0b429" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="mt-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-white">Atualizando a Secretaria…</p>
            <p className="mt-1 text-sm font-semibold text-white/70">Aguarde um instante.</p>
          </div>
        </div>
      )}
    </>
  );
}
