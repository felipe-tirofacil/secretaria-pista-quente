// CAC News (pedido do Felipe, 11/12/2026): notícias diárias sobre CAC e
// reação a assalto, atualizadas todo dia pelo servidor (Google Notícias,
// sem chave). Cada notícia entra com título, resumo, data, fonte e link
// para ler na fonte — nada inventado, só o que saiu.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { api } from "./api";

type Filtro = "todas" | "cac" | "reacao";

type Noticia = {
  id: number;
  title: string;
  summary: string;
  category: "cac" | "reacao";
  source: string;
  url: string;
  publishedAt: string;
};

function formatarData(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function CacNewsView() {
  const queryClient = useQueryClient();
  const [filtro, setFiltro] = useState<Filtro>("todas");

  const list = useQuery({
    queryKey: ["cac-news"],
    queryFn: () => api.listCacNews({}),
  });

  const refresh = useMutation({
    mutationFn: () => api.refreshCacNews({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cac-news"] }),
  });

  const items: Noticia[] = list.data?.items ?? [];
  const updatedAt: string | null = list.data?.updatedAt ?? null;
  const atualizadoHoje = updatedAt
    ? new Date(updatedAt).toDateString() === new Date().toDateString()
    : false;

  const counts = useMemo(
    () => ({
      todas: items.length,
      cac: items.filter((i) => i.category === "cac").length,
      reacao: items.filter((i) => i.category === "reacao").length,
    }),
    [items],
  );
  const visiveis = filtro === "todas" ? items : items.filter((i) => i.category === filtro);

  const filtros: { key: Filtro; label: string }[] = [
    { key: "todas", label: "Todas" },
    { key: "cac", label: "CAC" },
    { key: "reacao", label: "Reação a assalto" },
  ];

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
            CAC News
          </h2>
          <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
            O que saiu sobre CAC e reação a assalto, num lugar só — atualizado
            todo dia.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending}
          aria-label="Buscar notícias novas agora"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-colors hover:text-[var(--text)] disabled:opacity-50"
        >
          <RefreshCw aria-hidden="true" className={`h-5 w-5 ${refresh.isPending ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {atualizadoHoje && (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
            Atualizado hoje
          </span>
        )}
        {updatedAt && !atualizadoHoje && (
          <span className="rounded-full bg-[var(--bg)] px-3 py-1 text-xs font-semibold text-[var(--dim)]">
            Última atualização: {formatarData(updatedAt)}
          </span>
        )}
        {refresh.isError && (
          <span role="alert" className="text-xs font-medium text-red-600">
            Não foi possível buscar agora. Tente de novo mais tarde.
          </span>
        )}
      </div>

      <div className="mt-4 flex gap-2" role="tablist" aria-label="Filtrar notícias">
        {filtros.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filtro === f.key}
            onClick={() => setFiltro(f.key)}
            className={`min-h-11 rounded-full px-4 py-2 font-[family-name:var(--font-display)] text-sm font-bold transition-colors ${
              filtro === f.key
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {f.label} · {counts[f.key]}
          </button>
        ))}
      </div>

      {list.isPending && (
        <p className="mt-6 text-sm text-[var(--dim)]">Carregando notícias…</p>
      )}
      {list.isError && (
        <p role="alert" className="mt-6 text-sm text-red-600">
          Não foi possível carregar as notícias. Tente de novo mais tarde.
        </p>
      )}
      {list.data && visiveis.length === 0 && (
        <p className="mt-6 text-sm text-[var(--dim)]">
          Nenhuma notícia nessa categoria hoje.
        </p>
      )}

      <ul className="mt-5 flex flex-col gap-3">
        {visiveis.map((n) => (
          <li
            key={n.id}
            className="tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  n.category === "cac"
                    ? "bg-[#0b2239] text-white"
                    : "bg-[var(--brand-orange)]/15 text-[var(--brand-orange)]"
                }`}
              >
                {n.category === "cac" ? "CAC" : "Reação a assalto"}
              </span>
              <span className="text-xs text-[var(--dim)]">{formatarData(n.publishedAt)}</span>
            </div>
            <h3 className="mt-3 text-base font-bold leading-snug">{n.title}</h3>
            {n.summary && (
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{n.summary}</p>
            )}
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-xs text-[var(--dim)]">{n.source}</span>
              <a
                href={n.url}
                target="_blank"
                rel="noreferrer"
                className="flex shrink-0 items-center gap-1 text-sm font-bold text-[var(--accent)]"
              >
                Ler na fonte
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </a>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex items-start gap-3 rounded-[20px] bg-[var(--surface)] px-5 py-4">
        <Newspaper aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--dim)]" />
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          As notícias vêm do Google Notícias, buscando “CAC” e “reação a
          assalto” — nada inventado, só o que saiu, com o link da fonte
          original.
        </p>
      </div>
    </div>
  );
}
