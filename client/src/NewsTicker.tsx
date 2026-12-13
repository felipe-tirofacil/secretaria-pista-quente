// Janela flutuante de notícias (pedido do Felipe, 13/12/2026): só na
// versão para computador, sobreposta a todas as guias, passando as
// manchetes da Tiro Fácil News com foto. Recolhe para uma pílula; fechar
// esconde até o dia seguinte (guardado no aparelho).
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Newspaper, X } from "lucide-react";
import { api } from "./api";
import { FotoNoticia, SeloCategoria, type Noticia } from "./CacNewsView";

const CHAVE_FECHADO = "spq-news-fechado-em";
const CHAVE_RECOLHIDO = "spq-news-recolhido";
const ROTACAO_MS = 8000;

function fechadoHoje(): boolean {
  try {
    return localStorage.getItem(CHAVE_FECHADO) === new Date().toDateString();
  } catch {
    return false;
  }
}

export function NewsTicker({ onOpenNews }: { onOpenNews: () => void }) {
  const [fechado, setFechado] = useState(fechadoHoje);
  const [recolhido, setRecolhido] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_RECOLHIDO) === "1";
    } catch {
      return false;
    }
  });
  const [indice, setIndice] = useState(0);
  const [pausado, setPausado] = useState(false);

  const list = useQuery({
    queryKey: ["cac-news"],
    queryFn: () => api.listCacNews({}),
    staleTime: 10 * 60 * 1000,
  });
  const items: Noticia[] = (list.data?.items ?? []).slice(0, 8);
  const atual = items.length > 0 ? items[indice % items.length] : null;

  useEffect(() => {
    if (fechado || recolhido || pausado || items.length < 2) return;
    const t = setInterval(
      () => setIndice((i) => (i + 1) % items.length),
      ROTACAO_MS,
    );
    return () => clearInterval(t);
  }, [fechado, recolhido, pausado, items.length]);

  if (fechado || !atual) return null;

  function recolher(v: boolean) {
    setRecolhido(v);
    try {
      localStorage.setItem(CHAVE_RECOLHIDO, v ? "1" : "0");
    } catch {
      // sem armazenamento, vale só nesta abertura
    }
  }

  function fechar() {
    setFechado(true);
    try {
      localStorage.setItem(CHAVE_FECHADO, new Date().toDateString());
    } catch {
      // sem armazenamento, vale só nesta abertura
    }
  }

  if (recolhido) {
    return (
      <button
        type="button"
        onClick={() => recolher(false)}
        aria-label="Abrir janela de notícias Tiro Fácil News"
        className="fixed bottom-40 right-6 z-40 hidden items-center gap-2 rounded-full bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-white shadow-[0_16px_32px_-12px_rgba(11,34,57,0.7)] ring-2 ring-[var(--brand-orange)] lg:flex"
      >
        <Newspaper aria-hidden="true" className="h-5 w-5" />
        Tiro Fácil News
      </button>
    );
  }

  return (
    <aside
      aria-label="Notícias Tiro Fácil News"
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      className="fixed bottom-40 right-6 z-40 hidden w-[360px] overflow-hidden rounded-[20px] border border-[#1e4258] bg-[#071a2e] text-white shadow-[0_24px_48px_-16px_rgba(6,22,39,0.85)] lg:block"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <button
          type="button"
          onClick={onOpenNews}
          className="flex items-center gap-2 font-[family-name:var(--font-display)] text-sm font-extrabold tracking-wide"
        >
          <Newspaper aria-hidden="true" className="h-4 w-4 text-[var(--brand-orange)]" />
          Tiro Fácil News
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => recolher(true)}
            aria-label="Recolher janela de notícias"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8fa9bf] transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronRight aria-hidden="true" className="h-5 w-5 rotate-90" />
          </button>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar janela de notícias por hoje"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8fa9bf] transition-colors hover:bg-white/10 hover:text-white"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <a
        key={atual.id}
        href={atual.url}
        target="_blank"
        rel="noreferrer"
        className="block px-4 pb-2 pt-2"
      >
        <div className="relative overflow-hidden rounded-[14px]">
          <FotoNoticia noticia={atual} className="aspect-[16/8] w-full" />
          <span className="absolute left-2.5 top-2.5">
            <SeloCategoria category={atual.category} />
          </span>
        </div>
        <p className="mt-3 line-clamp-3 font-[family-name:var(--font-display)] text-[15px] font-bold leading-snug">
          {atual.title}
        </p>
        <p className="mt-1.5 truncate text-xs text-[#8fa9bf]">
          {atual.source}
        </p>
      </a>

      <div className="flex items-center justify-between px-4 pb-3.5 pt-1">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {items.map((n, i) => (
            <span
              key={n.id}
              className={`h-1.5 rounded-full transition-all ${
                i === indice % items.length
                  ? "w-5 bg-[var(--brand-orange)]"
                  : "w-1.5 bg-white/25"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Notícia anterior"
            onClick={() =>
              setIndice((i) => (i - 1 + items.length) % items.length)
            }
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8fa9bf] transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Próxima notícia"
            onClick={() => setIndice((i) => (i + 1) % items.length)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8fa9bf] transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenNews}
            className="ml-1 text-xs font-bold text-[var(--brand-orange)]"
          >
            Ver todas
          </button>
        </div>
      </div>
    </aside>
  );
}
