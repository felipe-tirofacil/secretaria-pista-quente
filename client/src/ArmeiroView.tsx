// Guia do Armeiro — lista de peças por modelo, extraída dos manuais
// oficiais. NADA de diagrama desenhado (decisão do Felipe, 2026-12-11:
// ele não confia no desenho) e nenhuma imagem de manual reproduzida —
// só a lista digitada + link para o manual oficial.
// PUBLICADO EM 2026-12-11: 80 modelos (Nível A com códigos + Nível B
// sem códigos), 5.117 linhas de peças. Dados gerados por
// scripts/gerar-armeiro.py a partir de ~/workspace/lista-pecas-*.md.
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ExternalLink,
  Search,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { ARMAS_ARMEIRO, AVISO_ARMEIRO, type ArmaArmeiro } from "./armeiro";
import masadaUrl from "./assets/armeiro-masada.png";
import rt66Url from "./assets/armeiro-rt66.png";
import pumaUrl from "./assets/armeiro-puma.png";

const FOTOS: Record<string, string> = {
  masada: masadaUrl,
  rt66: rt66Url,
  puma: pumaUrl,
};

// Foto oficial da arma montada (decisão do Felipe, 2026-12-11, assumindo
// o risco): fotoUrl é a foto oficial, direto do site do fabricante, com
// crédito em fotoFonte. Se a imagem oficial não carregar (ex.: o site do
// fabricante bloquear o carregamento), cai para "Foto em breve".
function FotoArma({
  fotoLocal,
  fotoUrl,
  fotoFonte,
  nome,
  altura,
}: {
  fotoLocal?: string;
  fotoUrl: string;
  fotoFonte: string;
  nome: string;
  altura: string;
}) {
  const [erro, setErro] = useState(false);
  const src = fotoLocal || (fotoUrl && !erro ? fotoUrl : "");
  return (
    <span className="block bg-white p-3">
      {src ? (
        <>
          <img
            src={src}
            alt={nome}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setErro(true)}
            className={`mx-auto ${altura} w-full object-contain`}
          />
          {fotoFonte && !fotoLocal ? (
            <span className="mt-1 block text-center text-xs text-[var(--dim)]">
              Foto: {fotoFonte}
            </span>
          ) : null}
        </>
      ) : (
        <span
          className={`flex ${altura} items-center justify-center text-sm font-bold text-[var(--dim)]`}
        >
          Foto em breve
        </span>
      )}
    </span>
  );
}

function normalizar(s: string) {
  return (s || "")
    .normalize("NFD")
    .replace(/[ -]/g, "")
    .toLowerCase();
}

export function ArmeiroView() {
  const [aberta, setAberta] = useState<ArmaArmeiro | null>(null);
  const [busca, setBusca] = useState("");
  const [buscaModelo, setBuscaModelo] = useState("");

  const modelos = useMemo(() => {
    const q = normalizar(buscaModelo.trim());
    if (!q) return ARMAS_ARMEIRO;
    return ARMAS_ARMEIRO.filter((a) =>
      normalizar([a.nome, a.fabricante, a.tipo, a.calibre].join(" ")).includes(q),
    );
  }, [buscaModelo]);

  const filtrados = useMemo(() => {
    if (!aberta) return [];
    const q = normalizar(busca.trim());
    const todos = aberta.grupos.flatMap((g) =>
      g.pecas.map((p) => ({ grupo: g.titulo, ...p })),
    );
    if (!q) return todos;
    return todos.filter((p) =>
      normalizar([p.num, p.nome, p.original, p.codigo].join(" ")).includes(q),
    );
  }, [aberta, busca]);

  const totalPecas = ARMAS_ARMEIRO.reduce(
    (n, a) => n + a.grupos.reduce((m, g) => m + g.pecas.length, 0),
    0,
  );

  if (!aberta) {
    return (
      <div className="px-4 pb-6 pt-5 sm:px-5">
        <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
        <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
          Armeiro
        </h2>
        <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
          Lista de peças de cada arma, extraída do manual oficial do
          fabricante. Toque numa arma para ver a lista.
        </p>
        <p className="mt-2 text-sm font-bold">
          {ARMAS_ARMEIRO.length} modelos · {totalPecas.toLocaleString("pt-BR")}{" "}
          linhas de peças
        </p>
        <label className="mt-3 block">
          <span className="text-sm font-bold">Buscar arma</span>
          <span className="relative mt-1 block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dim)]" />
            <input
              type="search"
              value={buscaModelo}
              onChange={(e) => setBuscaModelo(e.target.value)}
              placeholder="Ex.: IA2, Glock, Boito, 9 mm…"
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-9 pr-3 text-[15px]"
            />
          </span>
        </label>
        {ARMAS_ARMEIRO.length === 0 && (
          <>
            <p className="mt-2 text-sm text-[var(--dim)]">
              Nenhuma arma com detalhamento completo ainda. Só entram aqui
              modelos com lista completa peça por peça, conferida no manual
              oficial, sem lacuna e sem dado “a confirmar”.
            </p>
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm leading-relaxed">
              <p className="font-bold">Por que a lista está vazia?</p>
              <p className="mt-1 text-[var(--dim)]">
                Os 4 modelos do piloto foram retirados por não terem
                detalhamento completo: a Masada só traz 6 conjuntos no manual;
                o RT66 e a Pump 12 (586.2) só foram conferidos em cópias de
                terceiros, sem o manual oficial; e a Puma não traz códigos de
                peça e tem 2 quantidades “a confirmar”. Assim que um modelo
                tiver a lista completa conferida, ele entra aqui.
              </p>
            </div>
          </>
        )}
        {modelos.length === 0 && ARMAS_ARMEIRO.length > 0 && (
          <p className="mt-4 text-sm text-[var(--dim)]">
            Nenhum modelo com esse nome. Tente outro termo.
          </p>
        )}
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm leading-relaxed">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <span>{AVISO_ARMEIRO}</span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {modelos.map((a) => {
            const n = a.grupos.reduce((m, g) => m + g.pecas.length, 0);
            const foto = FOTOS[a.foto];
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setAberta(a);
                  setBusca("");
                }}
                className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-sm"
              >
                <FotoArma
                  fotoLocal={foto}
                  fotoUrl={a.fotoUrl}
                  fotoFonte={a.fotoFonte}
                  nome={a.nome}
                  altura="h-28"
                />
                <span className="block border-t border-[var(--border)] p-4">
                  <span className="flex items-center gap-2 font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-tight">
                    <Wrench aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--brand-orange)]" />
                    {a.nome}
                  </span>
                  <span className="mt-1 block text-sm text-[var(--dim)]">
                    {a.fabricante} · {a.tipo} · {a.calibre}
                  </span>
                  <span className="mt-1 block text-sm text-[var(--dim)]">
                    {n} linhas de peças · {a.fonteStatus === "oficial" ? "manual oficial" : "manual oficial — link a confirmar"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          Fonte das listas: manuais oficiais dos fabricantes, citados em cada
          ficha com edição e link. Nomes, códigos e quantidades são dados
          técnicos do manual; a vista explodida desenhada é obra do fabricante
          e por isso não é reproduzida aqui — ela está no PDF oficial.
        </p>
      </div>
    );
  }

  const foto = FOTOS[aberta.foto];
  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <button
        type="button"
        onClick={() => setAberta(null)}
        className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Voltar às armas
      </button>
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        {aberta.nome}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
        {aberta.fabricante} · {aberta.tipo} · {aberta.modelo}
      </p>
      <span className="mt-4 block overflow-hidden rounded-3xl border border-[var(--border)]">
        <FotoArma
          fotoLocal={foto}
          fotoUrl={aberta.fotoUrl}
          fotoFonte={aberta.fotoFonte}
          nome={aberta.nome}
          altura="h-40"
        />
      </span>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {[
          ["Calibre", aberta.calibre],
          ["Capacidade", aberta.capacidade],
          ["Cano", aberta.cano],
          ["Peso", aberta.peso],
          ["Comprimento", aberta.comprimento],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <span key={k} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-bold leading-snug">{v}</dd>
            </span>
          ))}
      </dl>
      <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm leading-relaxed">
        <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <span>{AVISO_ARMEIRO}</span>
      </div>
      <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="text-sm font-bold">Manual oficial</p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          {aberta.manualTitulo} — {aberta.manualEdicao}
        </p>
        {aberta.manualUrl ? (
          <>
            <a
              href={aberta.manualUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--brand-orange)]"
            >
              Ver manual oficial (PDF) <ExternalLink aria-hidden="true" className="h-4 w-4" />
            </a>
            <a
              href={aberta.manualUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 block text-sm font-bold text-[var(--brand-orange)]"
            >
              Ver vista explodida no manual oficial{" "}
              <ExternalLink aria-hidden="true" className="inline h-4 w-4" />
            </a>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              A vista explodida está dentro do PDF oficial, na seção de
              lista de peças.
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm font-bold text-amber-700">
            Link do manual oficial a confirmar com o fabricante.
          </p>
        )}
        <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
          {aberta.manualUrlRotulo}
        </p>
        <p className="mt-3 rounded-2xl bg-amber-500/10 p-3 text-sm leading-relaxed">
          {aberta.fonteAviso}
        </p>
      </div>
      <label className="mt-5 block">
        <span className="text-sm font-bold">Buscar peça pelo nome</span>
        <span className="relative mt-1 block">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dim)]" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Ex.: extrator, mola do percussor…"
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-9 pr-3 text-[15px]"
          />
        </span>
      </label>
      <p className="mt-3 text-sm text-[var(--dim)]">
        {filtrados.length}{" "}
        {filtrados.length === 1 ? "peça" : "peças"}
        {busca.trim() ? " na busca" : " na lista"} · código em branco =
        não consta no manual.
      </p>
      {aberta.outrasPecasCitadas.length > 0 && (
        <details className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <summary className="cursor-pointer text-sm font-bold">
            Outras peças citadas no manual (sem numeração oficial)
          </summary>
          <ul className="mt-2 list-disc pl-5 text-sm leading-relaxed text-[var(--dim)]">
            {aberta.outrasPecasCitadas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </details>
      )}
      {aberta.grupos.map((g) => {
        const doGrupo = filtrados.filter((p) => p.grupo === g.titulo);
        if (doGrupo.length === 0) return null;
        return (
          <section key={g.titulo} className="mt-5">
            <h3 className="font-[family-name:var(--font-display)] text-[18px] font-extrabold leading-tight">
              {g.titulo}
            </h3>
            <div className="mt-2 overflow-hidden rounded-3xl border border-[var(--border)]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[var(--surface)] text-xs uppercase tracking-wide text-[var(--dim)]">
                    <th scope="col" className="w-14 px-3 py-2">Nº</th>
                    <th scope="col" className="px-3 py-2">Peça</th>
                    <th scope="col" className="hidden px-3 py-2 sm:table-cell">Código</th>
                    <th scope="col" className="w-14 px-3 py-2 text-right">Qtd.</th>
                  </tr>
                </thead>
                <tbody>
                  {doGrupo.map((p, i) => (
                    <tr key={`${p.num}-${i}`} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2 font-bold">{p.num}</td>
                      <td className="px-3 py-2 leading-snug">
                        {p.nome}
                        {p.original ? (
                          <span className="block text-xs text-[var(--dim)]">{p.original}</span>
                        ) : null}
                        <span className="block text-xs text-[var(--dim)] sm:hidden">
                          Código: {p.codigo || "—"}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2 sm:table-cell">{p.codigo || "—"}</td>
                      <td className="px-3 py-2 text-right">{p.qtd}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
