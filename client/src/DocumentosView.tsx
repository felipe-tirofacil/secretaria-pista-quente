// Documentos do instrutor (pedido do Felipe, 13/12/2026): guia no grupo
// Instrutor onde o assinante anexa o CRAF das armas, as guias de
// trânsito, o certificado de instrutor e a portaria de publicação.
// Tudo fica guardado na conta dele, ao alcance a qualquer momento.
// A guia de trânsito avisa o vencimento com 37 dias de antecedência.
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Eye,
  FileText,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { api } from "./api";

type Documento = {
  id: number;
  tipo: string;
  tipoLabel: string;
  titulo: string;
  arquivoNome: string;
  contentType: string;
  validade: string;
  diasParaVencer: number | null;
  alerta: "vencido" | "vencendo" | null;
  criadoEm: string;
};

function formatarValidade(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function textoAlerta(d: Documento): string | null {
  if (d.alerta === "vencido")
    return `Vencida em ${formatarValidade(d.validade)} — providencie a renovação.`;
  if (d.alerta === "vencendo" && d.diasParaVencer !== null)
    return d.diasParaVencer === 0
      ? `Vence hoje, ${formatarValidade(d.validade)}.`
      : `Vence em ${d.diasParaVencer} ${d.diasParaVencer === 1 ? "dia" : "dias"}, em ${formatarValidade(d.validade)}.`;
  return null;
}

export function DocumentosView() {
  const queryClient = useQueryClient();
  const [formAberto, setFormAberto] = useState(false);
  const [tipo, setTipo] = useState("craf");
  const [titulo, setTitulo] = useState("");
  const [arma, setArma] = useState("");
  const [validade, setValidade] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState("");
  const inputArquivo = useRef<HTMLInputElement>(null);

  const list = useQuery({
    queryKey: ["documentos"],
    queryFn: () => api.listDocumentos(),
  });
  const tipos: { id: string; label: string }[] = list.data?.tipos ?? [];
  const documentos: Documento[] = list.data?.documentos ?? [];
  const alertas = documentos.filter((d) => d.alerta);

  const invalidar = () =>
    queryClient.invalidateQueries({ queryKey: ["documentos"] });

  const enviar = useMutation({
    mutationFn: async () => {
      if (!arquivo) throw new Error("Anexe o arquivo do documento (PDF ou foto).");
      if (tipo === "guia_transito" && !validade)
        throw new Error("Informe a validade da guia de trânsito para o aviso de vencimento funcionar.");
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(String(reader.result).split(",")[1] ?? "");
        reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
        reader.readAsDataURL(arquivo);
      });
      const prefixo =
        tipo === "guia_transito"
          ? "GT"
          : tipo === "craf" || tipo === "craf_sinarm"
            ? "CRAF"
            : "";
      const tituloFinal = prefixo
        ? `${prefixo} ${arma.trim()}`.trim()
        : titulo.trim();
      const res = await api.addDocumento({
        tipo,
        titulo: tituloFinal,
        validade,
        arquivoNome: arquivo.name,
        dataBase64,
      });
      if (!res?.ok) throw new Error(res?.message ?? "Não foi possível guardar o documento.");
      return res;
    },
    onSuccess: () => {
      invalidar();
      setFormAberto(false);
      setTitulo("");
      setArma("");
      setValidade("");
      setArquivo(null);
      setErro("");
    },
    onError: (e) => setErro(e instanceof Error ? e.message : "Não foi possível guardar o documento."),
  });

  const excluir = useMutation({
    mutationFn: (id: number) => api.deleteDocumento(id),
    onSuccess: invalidar,
  });

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Documentos
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
        A Tiro Fácil organiza todos os seus documentos na palma da sua
        mão. E com aviso programado para 37 dias antes de vencer qualquer
        documento que você tenha colocado a validade.
      </p>

      {alertas.length > 0 && (
        <div
          role="alert"
          className="mt-4 rounded-[20px] border border-amber-300 bg-amber-50 px-5 py-4 dark:border-amber-800 dark:bg-amber-950/40"
        >
          <p className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-bold text-amber-900 dark:text-amber-200">
            <AlertTriangle aria-hidden="true" className="h-5 w-5" />
            {alertas.length === 1
              ? "Um documento precisa da sua atenção"
              : `${alertas.length} documentos precisam da sua atenção`}
          </p>
          <ul className="mt-2 space-y-1 text-sm leading-relaxed text-amber-900 dark:text-amber-200">
            {alertas.map((d) => (
              <li key={d.id}>
                <strong>{d.titulo}</strong> ({d.tipoLabel}): {textoAlerta(d)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!formAberto ? (
        <button
          type="button"
          onClick={() => setFormAberto(true)}
          className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] sm:w-auto sm:px-6"
        >
          <Plus aria-hidden="true" className="h-5 w-5" />
          Anexar documento
        </button>
      ) : (
        <div className="mt-5 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="font-[family-name:var(--font-display)] text-base font-bold">
            Anexar documento
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-bold">Tipo de documento</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
              >
                {tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            {["craf", "craf_sinarm", "guia_transito"].includes(tipo) ? (
              <label className="block">
                <span className="text-sm font-bold">Nome da arma</span>
                <input
                  type="text"
                  value={arma}
                  onChange={(e) => setArma(e.target.value)}
                  placeholder="Ex.: Pistola PT92"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] outline-none placeholder:text-[var(--dim)] focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                />
                <span className="mt-1 block text-xs text-[var(--dim)]">
                  {arma.trim()
                    ? `Vai aparecer como "${tipo === "guia_transito" ? "GT" : "CRAF"} ${arma.trim()}".`
                    : `Vai aparecer como "${tipo === "guia_transito" ? "GT" : "CRAF"} + nome da arma".`}
                </span>
              </label>
            ) : (
              <label className="block">
                <span className="text-sm font-bold">Nome para reconhecer</span>
                <input
                  type="text"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder={
                    tipo === "porte_instrucional"
                      ? "Ex.: Porte instrucional"
                      : tipo === "porte_defesa"
                        ? "Ex.: Porte de defesa pessoal"
                        : tipo === "certificado_instrutor"
                          ? "Ex.: Certificado de instrutor"
                          : tipo === "portaria"
                            ? "Ex.: Portaria de publicação"
                            : "Ex.: Documento"
                  }
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] outline-none placeholder:text-[var(--dim)] focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                />
              </label>
            )}
            <label className="block">
              <span className="text-sm font-bold">
                Validade {tipo === "guia_transito" ? "(obrigatória)" : "(se tiver)"}
              </span>
              <input
                type="date"
                value={validade}
                onChange={(e) => setValidade(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
              />
              {tipo === "guia_transito" && (
                <span className="mt-1 block text-xs text-[var(--dim)]">
                  Você será avisado aqui 37 dias antes de vencer.
                </span>
              )}
            </label>
            <div>
              <span className="text-sm font-bold">Arquivo (PDF ou foto)</span>
              <input
                ref={inputArquivo}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => inputArquivo.current?.click()}
                className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-left text-[15px]"
              >
                <Paperclip aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--dim)]" />
                <span className="min-w-0 truncate">
                  {arquivo ? arquivo.name : "Toque para escolher o arquivo"}
                </span>
              </button>
            </div>
          </div>
          {erro && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-600">
              {erro}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => enviar.mutate()}
              disabled={enviar.isPending}
              className="min-h-11 flex-1 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] disabled:opacity-60 sm:flex-none sm:px-6"
            >
              {enviar.isPending ? "Guardando…" : "Guardar documento"}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormAberto(false);
                setErro("");
              }}
              className="min-h-11 rounded-xl border border-[var(--border)] px-4 py-2.5 font-[family-name:var(--font-display)] text-base font-bold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {list.isPending && (
        <p className="mt-6 text-sm text-[var(--dim)]">Carregando documentos…</p>
      )}
      {list.data && documentos.length === 0 && (
        <p className="mt-6 text-sm leading-relaxed text-[var(--dim)]">
          Nenhum documento guardado ainda. Toque em "Anexar documento" para
          guardar o primeiro — ele fica aqui, só na sua conta.
        </p>
      )}

      {documentos.length > 0 && (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {documentos.map((d) => (
            <li
              key={d.id}
              className={`rounded-[20px] border bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05)] ${
                d.alerta
                  ? "border-amber-300 dark:border-amber-800"
                  : "border-[var(--border)]"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0b2239] text-white">
                  <FileText aria-hidden="true" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-[family-name:var(--font-display)] text-base font-bold">
                    {d.titulo}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">
                    {d.tipoLabel}
                  </p>
                </div>
              </div>
              {d.validade && (
                <p
                  className={`mt-3 flex items-center gap-1.5 text-sm ${
                    d.alerta
                      ? "font-bold text-amber-700 dark:text-amber-300"
                      : "text-[var(--dim)]"
                  }`}
                >
                  <CalendarClock aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {textoAlerta(d) ?? `Validade: ${formatarValidade(d.validade)}`}
                </p>
              )}
              <div className="mt-4 flex items-center gap-2">
                <a
                  href={`/api/documentos/${d.id}/arquivo`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white"
                >
                  <Eye aria-hidden="true" className="h-4 w-4" />
                  Abrir documento
                </a>
                <button
                  type="button"
                  aria-label={`Excluir ${d.titulo}`}
                  onClick={() => {
                    if (window.confirm(`Excluir "${d.titulo}" dos seus documentos?`))
                      excluir.mutate(d.id);
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-300 text-red-700 dark:border-red-800 dark:text-red-400"
                >
                  <Trash2 aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs leading-relaxed text-[var(--dim)]">
        Seus documentos ficam guardados só na sua conta e só você, logado,
        consegue abrir. Ninguém mais tem acesso a eles pela Secretaria.
      </p>
    </div>
  );
}

// Aviso de documento vencendo no topo da área do assinante, no mesmo
// estilo do aviso de verificação em duas etapas (pedido do Felipe,
// 13/12/2026). O X fecha só por hoje: vencimento não pode sumir para
// sempre, então amanhã o aviso volta enquanto houver documento em
// alerta (vencendo em 37 dias ou menos, ou já vencido).
const ALERTA_FECHADO_KEY = "spq_docs_alerta_fechado_em";

export function DocumentosAlertaCard({
  onVerDocumentos,
}: {
  onVerDocumentos: () => void;
}) {
  const [fechadoHoje, setFechadoHoje] = useState(() => {
    try {
      return localStorage.getItem(ALERTA_FECHADO_KEY) === new Date().toDateString();
    } catch {
      return false;
    }
  });
  const list = useQuery({
    queryKey: ["documentos"],
    queryFn: () => api.listDocumentos(),
    staleTime: 5 * 60 * 1000,
  });
  const emAlerta: Documento[] = (list.data?.documentos ?? []).filter(
    (d: Documento) => d.alerta,
  );
  if (fechadoHoje || emAlerta.length === 0) return null;
  const vencidos = emAlerta.filter((d) => d.alerta === "vencido").length;
  return (
    <div className="relative mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-800 dark:bg-amber-950/40">
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(ALERTA_FECHADO_KEY, new Date().toDateString());
          } catch {
            // sem localStorage, fecha só nesta tela
          }
          setFechadoHoje(true);
        }}
        aria-label="Fechar o aviso de documento vencendo por hoje"
        title="Fechar por hoje"
        className="absolute right-2 top-2 rounded-full p-1.5 text-amber-800 transition-colors hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/50"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
      <p className="flex items-center gap-2 pr-6 font-[family-name:var(--font-display)] text-sm font-bold text-amber-900 dark:text-amber-100">
        <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
        {vencidos > 0
          ? "Documento vencido"
          : "Documento vencendo"}
      </p>
      <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-amber-900 dark:text-amber-100">
        {emAlerta.slice(0, 3).map((d) => (
          <li key={d.id}>
            <strong>{d.titulo}</strong> — {textoAlerta(d)}
          </li>
        ))}
        {emAlerta.length > 3 && (
          <li>E mais {emAlerta.length - 3} documento(s) em alerta.</li>
        )}
      </ul>
      <button
        type="button"
        onClick={onVerDocumentos}
        className="mt-3 rounded-xl bg-[#0b2239] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
      >
        Ver meus documentos
      </button>
    </div>
  );
}
