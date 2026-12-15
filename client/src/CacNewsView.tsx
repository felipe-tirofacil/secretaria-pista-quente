// Tiro Fácil News (pedido do Felipe, 11/12/2026): notícias diárias sobre CAC e
// reação a assalto, atualizadas todo dia pelo servidor (Google Notícias,
// sem chave). Layout com foto da notícia (pedido dele em 13/12/2026):
// primeira notícia em destaque grande com a foto de capa, as outras em
// cartões com foto no topo — sem foto, bloco azul-marinho com o ícone.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Instagram, Newspaper, Play, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { api } from "./api";
import reporterOficial from "./assets/reporter-oficial.jpg";

// Repórter oficial do Tiro Fácil News (decisão do Felipe, 15/12/2026):
// as publicações dela no Instagram também ficam aqui na Secretaria, e o
// campo do Instagram oficial mora nesta guia.
const INSTAGRAM_OFICIAL = "https://www.instagram.com/tirofacil.oficial/";
const VIDEOS_REPORTER = [
  {
    titulo: "Saiu o edital do CFO da PMERJ — 100 vagas para oficial",
    data: "15/12/2026",
    fonte: "Edital de Abertura nº 001/2026, Diário Oficial do RJ de 15/12/2026",
    url: "https://www.instagram.com/tirofacil.oficial/reel/Dg-P2sAJYHq/",
  },
];

type Filtro = "todas" | "cac" | "reacao" | "livre";

export type Noticia = {
  id: number;
  title: string;
  summary: string;
  category: "cac" | "reacao" | "livre";
  source: string;
  url: string;
  imageUrl?: string;
  publishedAt: string;
};

function formatarData(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function SeloCategoria({ category }: { category: Noticia["category"] }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-bold shadow-sm ${
        category === "cac"
          ? "bg-[#0b2239] text-white"
          : category === "livre"
            ? "bg-emerald-700 text-white"
            : "bg-[var(--brand-orange)] text-white"
      }`}
    >
      {category === "cac" ? "CAC" : category === "livre" ? "Meu interesse" : "Reação a assalto"}
    </span>
  );
}

// Foto da notícia; se não tiver ou falhar ao carregar, bloco azul-marinho
// com o ícone de jornal — o cartão nunca fica quebrado.
export function FotoNoticia({
  noticia,
  className,
}: {
  noticia: Noticia;
  className: string;
}) {
  const [falhou, setFalhou] = useState(false);
  if (!noticia.imageUrl || falhou) {
    // Foto padrão da Tiro Fácil News (pedido do Felipe, 13/12/2026):
    // notícia sem foto na fonte sai com a marca e o aviso, em vez de
    // um bloco vazio que parece erro.
    return (
      <div
        role="img"
        aria-label="Essa notícia não tem foto!"
        className={`relative flex flex-col items-center justify-center gap-1.5 overflow-hidden bg-gradient-to-br from-[#071a2e] via-[#0b2239] to-[#1e5a86] px-4 text-center ${className}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="h-14 w-14 shrink-0 sm:h-16 sm:w-16"
        >
          <circle cx="50" cy="50" r="46" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="5" />
          <circle cx="50" cy="50" r="32" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="5" />
          <circle cx="50" cy="50" r="18" fill="none" stroke="var(--brand-orange)" strokeWidth="5" />
          <circle cx="50" cy="50" r="6" fill="var(--brand-orange)" />
        </svg>
        <p className="font-[family-name:var(--font-display)] text-base font-extrabold tracking-[0.18em] text-white sm:text-lg">
          TIRO FÁCIL <span className="text-[var(--brand-orange)]">NEWS</span>
        </p>
        <p className="text-sm font-semibold text-[#b9cbdc]">
          Essa notícia não tem foto!
        </p>
      </div>
    );
  }
  return (
    <img
      src={noticia.imageUrl}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFalhou(true)}
      className={`object-cover ${className}`}
    />
  );
}

function Destaque({ noticia }: { noticia: Noticia }) {
  return (
    <li className="overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_2px_4px_rgba(11,34,57,0.06),0_20px_40px_-20px_rgba(11,34,57,0.45)]">
      <a href={noticia.url} target="_blank" rel="noreferrer" className="block">
        <div className="relative">
          <FotoNoticia noticia={noticia} className="aspect-[16/8] w-full sm:aspect-[16/6]" />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#071a2e]/95 via-[#071a2e]/35 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <SeloCategoria category={noticia.category} />
              <span className="text-xs font-semibold text-white/85">
                {formatarData(noticia.publishedAt)}
                {noticia.source ? ` · ${noticia.source}` : ""}
              </span>
            </div>
            <h3 className="mt-3 font-[family-name:var(--font-display)] text-xl font-extrabold leading-tight text-white sm:text-2xl">
              {noticia.title}
            </h3>
          </div>
        </div>
      </a>
      {noticia.summary && (
        <p className="px-5 py-4 text-sm leading-relaxed text-[var(--dim)] sm:px-6">
          {noticia.summary}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 px-5 pb-5 sm:px-6">
        <span className="min-w-0 truncate text-xs text-[var(--dim)]">{noticia.source}</span>
        <a
          href={noticia.url}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1 text-sm font-bold text-[var(--accent)]"
        >
          Ler na fonte
          <ExternalLink aria-hidden="true" className="h-4 w-4" />
        </a>
      </div>
    </li>
  );
}

function Cartao({ noticia }: { noticia: Noticia }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
      <a href={noticia.url} target="_blank" rel="noreferrer" className="relative block">
        <FotoNoticia noticia={noticia} className="aspect-[16/9] w-full" />
        <span className="absolute left-3 top-3">
          <SeloCategoria category={noticia.category} />
        </span>
      </a>
      <div className="flex flex-1 flex-col p-5">
        <span className="text-xs text-[var(--dim)]">{formatarData(noticia.publishedAt)}</span>
        <h3 className="mt-2 text-base font-bold leading-snug">{noticia.title}</h3>
        {noticia.summary && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--dim)]">
            {noticia.summary}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="min-w-0 truncate text-xs text-[var(--dim)]">{noticia.source}</span>
          <a
            href={noticia.url}
            target="_blank"
            rel="noreferrer"
            className="flex shrink-0 items-center gap-1 text-sm font-bold text-[var(--accent)]"
          >
            Ler na fonte
            <ExternalLink aria-hidden="true" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </li>
  );
}

export function CacNewsView() {
  const queryClient = useQueryClient();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [interessesAbertos, setInteressesAbertos] = useState(false);

  const interesses = useQuery({
    queryKey: ["cac-news-interests"],
    queryFn: () => api.getNewsInterests(),
  });
  const catalogo: { id: string; label: string; keywords: string[] }[] =
    interesses.data?.catalogo ?? [];
  const selecionados: string[] = interesses.data?.selecionados ?? [];
  const livres: string[] = interesses.data?.livres ?? [];
  const [novoInteresse, setNovoInteresse] = useState("");

  const salvarInteresses = useMutation({
    mutationFn: (args: { selecionados: string[]; livres: string[] }) =>
      api.saveNewsInterests(args.selecionados, args.livres),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cac-news-interests"] });
      queryClient.invalidateQueries({ queryKey: ["cac-news"] });
    },
  });

  function alternarInteresse(id: string) {
    const novos = selecionados.includes(id)
      ? selecionados.filter((i) => i !== id)
      : [...selecionados, id];
    salvarInteresses.mutate({ selecionados: novos, livres });
  }

  function fixarInteresseLivre() {
    const termo = novoInteresse.trim().slice(0, 40);
    if (termo.length < 3 || livres.length >= 5) return;
    if (livres.some((t) => t.toLowerCase() === termo.toLowerCase())) return;
    setNovoInteresse("");
    salvarInteresses.mutate({ selecionados, livres: [...livres, termo] });
  }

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
      livre: items.filter((i) => i.category === "livre").length,
    }),
    [items],
  );
  const palavrasInteresses = [
    ...catalogo.filter((c) => selecionados.includes(c.id)).flatMap((c) => c.keywords),
    ...livres.map((t) => t.toLowerCase()),
  ];
  const termo = busca.trim().toLowerCase();
  const visiveis = items.filter((i) => {
    if (filtro !== "todas" && i.category !== filtro) return false;
    const texto = `${i.title} ${i.summary} ${i.source}`.toLowerCase();
    if (
      palavrasInteresses.length > 0 &&
      i.category !== "livre" &&
      !palavrasInteresses.some((k) => texto.includes(k))
    )
      return false;
    if (termo && !texto.includes(termo)) return false;
    return true;
  });
  const [destaque, ...resto] = visiveis;

  const filtros: { key: Filtro; label: string }[] = [
    { key: "todas", label: "Todas" },
    { key: "cac", label: "CAC" },
    { key: "reacao", label: "Reação a assalto" },
    ...(livres.length > 0
      ? [{ key: "livre" as Filtro, label: "Meus interesses" }]
      : []),
  ];

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
            Tiro Fácil News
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

      <section aria-label="Repórter do Tiro Fácil News e Instagram oficial" className="mt-5 overflow-hidden rounded-[24px] bg-gradient-to-br from-[#071a2e] via-[#0b2239] to-[#1e5a86] text-white shadow-[0_20px_40px_-20px_rgba(11,34,57,0.55)]">
        <div className="flex items-center gap-4 p-5 sm:p-6">
          <img src={reporterOficial} alt="Repórter oficial do Tiro Fácil News" className="h-20 w-20 shrink-0 rounded-full border-2 border-[var(--gold)] object-cover sm:h-24 sm:w-24" />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight sm:text-xl">
              Nossa repórter do <span className="text-[var(--brand-orange)]">Tiro Fácil News</span>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[#b9cbdc]">
              As notícias narradas por ela saem no Instagram oficial e ficam
              guardadas aqui também.
            </p>
            <a href={INSTAGRAM_OFICIAL} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 font-[family-name:var(--font-display)] text-sm font-extrabold text-[#0b2239]">
              <Instagram aria-hidden="true" className="h-4 w-4" />
              @tirofacil.oficial
            </a>
          </div>
        </div>
        <ul className="space-y-3 px-5 pb-5 sm:px-6 sm:pb-6">
          {VIDEOS_REPORTER.map((v) => (
            <li key={v.url}>
              <a href={v.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-[16px] bg-white/10 p-4 transition-colors hover:bg-white/15">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-orange)] text-white">
                  <Play aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-bold leading-snug">{v.titulo}</span>
                  <span className="mt-0.5 block text-xs text-[#b9cbdc]">{v.data} · Fonte: {v.fonte}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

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

      <div className="mt-4 flex gap-2">
        <label className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--dim)]"
          />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pesquisar nas notícias…"
            aria-label="Pesquisar nas notícias"
            className="min-h-11 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-11 pr-10 text-[15px] outline-none transition-shadow placeholder:text-[var(--dim)] focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca("")}
              aria-label="Limpar pesquisa"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dim)]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => setInteressesAbertos((v) => !v)}
          aria-expanded={interessesAbertos}
          className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold transition-colors ${
            selecionados.length + livres.length > 0
              ? "bg-[var(--accent)] text-[var(--on-accent)]"
              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
          }`}
        >
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
          Meus interesses
          {selecionados.length + livres.length > 0 && (
            <span>· {selecionados.length + livres.length}</span>
          )}
        </button>
      </div>

      {interessesAbertos && (
        <div className="mt-3 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="font-[family-name:var(--font-display)] text-base font-bold">
            O que você quer acompanhar?
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Toque nos temas do seu interesse. A lista passa a mostrar só
            notícias desses temas. Sem nenhum tema marcado, mostra tudo.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {catalogo.map((c) => {
              const ativo = selecionados.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarInteresse(c.id)}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                    ativo
                      ? "bg-[#0b2239] text-white"
                      : "border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                  }`}
                >
                  {ativo && <Check aria-hidden="true" className="h-4 w-4" />}
                  {c.label}
                </button>
              );
            })}
          </div>
          <p className="mt-5 font-[family-name:var(--font-display)] text-sm font-bold">
            Ou escreva o seu interesse
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Escreva um tema, toque em Fixar e a plataforma busca as
            notícias dele para você, todo dia. Até 5 temas.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={novoInteresse}
              onChange={(e) => setNovoInteresse(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fixarInteresseLivre()}
              placeholder="Escreva um tema qualquer…"
              aria-label="Escrever um interesse"
              maxLength={40}
              className="min-h-11 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-[15px] outline-none placeholder:text-[var(--dim)] focus:border-[var(--brand-orange)]"
            />
            <button
              type="button"
              onClick={fixarInteresseLivre}
              disabled={novoInteresse.trim().length < 3 || livres.length >= 5 || salvarInteresses.isPending}
              className="min-h-11 shrink-0 rounded-full bg-[#0b2239] px-5 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-50"
            >
              {salvarInteresses.isPending ? "Buscando…" : "Fixar"}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm text-[var(--dim)]">Sugestões:</span>
            {["Esporte", "Lazer", "Concurso público"].map((sugestao) => (
              <button
                key={sugestao}
                type="button"
                disabled={
                  livres.length >= 5 ||
                  livres.some((t) => t.toLowerCase() === sugestao.toLowerCase()) ||
                  salvarInteresses.isPending
                }
                onClick={() =>
                  salvarInteresses.mutate({
                    selecionados,
                    livres: [...livres, sugestao],
                  })
                }
                className="min-h-11 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-sm font-bold disabled:opacity-50"
              >
                {sugestao}
              </button>
            ))}
          </div>
          {livres.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {livres.map((termoLivre) => (
                <span
                  key={termoLivre}
                  className="flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
                >
                  {termoLivre}
                  <button
                    type="button"
                    aria-label={`Remover interesse ${termoLivre}`}
                    onClick={() =>
                      salvarInteresses.mutate({
                        selecionados,
                        livres: livres.filter((t) => t !== termoLivre),
                      })
                    }
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {selecionados.length + livres.length > 0 && (
            <button
              type="button"
              onClick={() => salvarInteresses.mutate({ selecionados: [], livres: [] })}
              className="mt-4 text-sm font-bold text-[var(--accent)]"
            >
              Limpar interesses e mostrar tudo
            </button>
          )}
        </div>
      )}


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
          {termo
            ? `Nenhuma notícia encontrada para “${busca.trim()}”.`
            : selecionados.length + livres.length > 0
              ? "Nenhuma notícia dos seus interesses hoje. Limpe os interesses para ver tudo."
              : "Nenhuma notícia nessa categoria hoje."}
        </p>
      )}

      {destaque && (
        <ul className="mt-5">
          <Destaque noticia={destaque} />
        </ul>
      )}
      {resto.length > 0 && (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {resto.map((n) => (
            <Cartao key={n.id} noticia={n} />
          ))}
        </ul>
      )}

      <div className="mt-6 flex items-start gap-3 rounded-[20px] bg-[var(--surface)] px-5 py-4">
        <Newspaper aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--dim)]" />
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          As notícias vêm do Google Notícias, buscando “CAC” e “reação a
          assalto” — nada inventado, só o que saiu, com a foto e o link da
          fonte original.
        </p>
      </div>
    </div>
  );
}
