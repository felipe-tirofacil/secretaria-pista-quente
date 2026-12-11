// Listas de credenciados da Polícia Federal — guia Instrutor.
// Fontes oficiais da PF (documentos públicos): IATs em PDF por estado,
// psicólogos em página HTML por estado, armeiros licenciados em PDF por
// estado. Dados embutidos na Secretaria, extraídos em 2026-12-11 — nada
// de busca ao vivo na PF. CPF nunca republicado (o arquivo de armeiros
// do RS traz CPF; a coluna foi descartada na extração).
// Decisão do Felipe (2026-12-11): mostrar tudo, pois os documentos
// são públicos.
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Brain,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Search,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { MAPA_BRASIL } from "./mapaBrasil";
import { CREDENCIADOS_IAT } from "./credenciadosIat";
import { CREDENCIADOS_PSI } from "./credenciadosPsi";
import { CREDENCIADOS_ARMEIROS } from "./credenciadosArmeiros";

export type TipoCredenciado = "iat" | "psi" | "arm";

export type RegistroIat = {
  nome: string;
  telefone: string;
  email: string;
  portaria: string;
  validade: string;
  cidades: string[];
  endereco: string;
};

export type RegistroArmeiro = {
  nome: string;
  telefone: string;
  email: string;
  portaria: string;
  validade: string;
  cidades: string[];
  endereco: string;
  armeria: string;
};

export type RegistroPsi = {
  nome: string;
  crp: string;
  clinica: string;
  endereco: string;
  cidade: string;
  cidades: string[];
  telefones: string[];
  email: string;
  validade: string;
  enderecos?: {
    clinica: string;
    endereco: string;
    cidade: string;
    telefones: string[];
  }[];
};

type EstadoCredenciados = {
  uf: string;
  nome: string;
  fonte: string;
  dataFonte: string;
  registros: (RegistroIat | RegistroPsi | RegistroArmeiro)[];
};

type CredenciadosData = {
  atualizadoEm: string;
  estados: EstadoCredenciados[];
};

const DADOS: Record<TipoCredenciado, CredenciadosData> = {
  iat: CREDENCIADOS_IAT as unknown as CredenciadosData,
  psi: CREDENCIADOS_PSI as unknown as CredenciadosData,
  arm: CREDENCIADOS_ARMEIROS as unknown as CredenciadosData,
};

const TITULOS: Record<TipoCredenciado, { titulo: string; subtitulo: string }> = {
  iat: {
    titulo: "Instrutores credenciados",
    subtitulo:
      "Instrutores de Armamento e Tiro credenciados pela Polícia Federal, por estado.",
  },
  psi: {
    titulo: "Psicólogos credenciados",
    subtitulo:
      "Psicólogos credenciados pela Polícia Federal para o laudo psicológico, por estado.",
  },
  arm: {
    titulo: "Armeiros licenciados",
    subtitulo:
      "Armeiros licenciados pela Polícia Federal, por estado — quem pode fazer a manutenção da sua arma.",
  },
};

function normalizar(s: string) {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function telLink(tel: string) {
  const digitos = tel.replace(/\D/g, "");
  return digitos ? `tel:+55${digitos}` : undefined;
}

const POR_PAGINA = 100;

export function CredenciadosView({
  tipo,
  onVoltar,
}: {
  tipo: TipoCredenciado;
  onVoltar: () => void;
}) {
  const [uf, setUf] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [mostrando, setMostrando] = useState(POR_PAGINA);

  const dados = DADOS[tipo];
  const meta = TITULOS[tipo];
  const Icone =
    tipo === "iat" ? Users : tipo === "psi" ? Brain : Wrench;
  const estado = uf ? dados.estados.find((e) => e.uf === uf) : undefined;
  // Contagem dos três tipos por estado — o número no mapa e nos botões
  // mostra instrutores / psicólogos / armeiros (ex.: RJ — 89/101/0).
  const totalIat = DADOS.iat.estados.reduce((n, e) => n + e.registros.length, 0);
  const totalPsi = DADOS.psi.estados.reduce((n, e) => n + e.registros.length, 0);
  const totalArm = DADOS.arm.estados.reduce((n, e) => n + e.registros.length, 0);
  const contagem = (ufEstado: string) => ({
    iat: DADOS.iat.estados.find((e) => e.uf === ufEstado)?.registros.length ?? 0,
    psi: DADOS.psi.estados.find((e) => e.uf === ufEstado)?.registros.length ?? 0,
    arm: DADOS.arm.estados.find((e) => e.uf === ufEstado)?.registros.length ?? 0,
  });

  const filtrados = useMemo(() => {
    if (!estado) return [];
    const q = normalizar(busca.trim());
    if (!q) return estado.registros;
    return estado.registros.filter((r) => {
      const rIat = r as RegistroIat;
      const rPsi = r as RegistroPsi;
      const rArm = r as RegistroArmeiro;
      const texto = [
        r.nome,
        rIat.telefone ?? "",
        rIat.email ?? "",
        rPsi.email ?? "",
        rIat.portaria ?? "",
        rArm.portaria ?? "",
        rPsi.crp ?? "",
        rPsi.clinica ?? "",
        rPsi.endereco ?? "",
        rArm.endereco ?? "",
        rArm.armeria ?? "",
        ...(rIat.cidades ?? []),
        ...(rPsi.cidades ?? []),
        ...(rArm.cidades ?? []),
        rPsi.cidade ?? "",
      ].join(" ");
      return normalizar(texto).includes(q);
    });
  }, [estado, busca]);

  const selecionar = (novoUf: string) => {
    setUf(novoUf);
    setBusca("");
    setMostrando(POR_PAGINA);
  };

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <button
        type="button"
        onClick={onVoltar}
        className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Voltar ao guia
      </button>
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        {meta.titulo}
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
        {meta.subtitulo}
      </p>
      <p className="mt-2 text-sm text-[var(--dim)]">
        Fonte: Polícia Federal — listas públicas por estado. Toque num estado
        no mapa para ver a lista.
      </p>

      {/* Mapa do Brasil clicável por estado */}
      <div className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
        <svg
          viewBox="0 0 400 400"
          role="group"
          aria-label="Mapa do Brasil — toque num estado para ver a lista"
          className="mx-auto w-full max-w-md"
        >
          {MAPA_BRASIL.map((e) => {
            const { iat: nIat, psi: nPsi, arm: nArm } = contagem(e.uf);
            const ativo = uf === e.uf;
            return (
              <g key={e.uf}>
                <path
                  d={e.d}
                  fill={ativo ? "var(--brand-orange)" : "var(--bg)"}
                  stroke="var(--border)"
                  strokeWidth={1}
                  onClick={() => selecionar(e.uf)}
                  style={{ cursor: "pointer" }}
                >
                  <title>{`${e.nome} — ${nIat} instrutores, ${nPsi} psicólogos, ${nArm} armeiros`}</title>
                </path>
                <text
                  x={e.cx}
                  y={e.cy - 4}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={9}
                  fontWeight={700}
                  fill={ativo ? "#fff" : "var(--text)"}
                  pointerEvents="none"
                >
                  {e.uf}
                </text>
                <text
                  x={e.cx}
                  y={e.cy + 6}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={7}
                  fontWeight={700}
                  fill={ativo ? "#fff" : "var(--dim)"}
                  pointerEvents="none"
                >
                  {nIat}/{nPsi}/{nArm}
                </text>
              </g>
            );
          })}
        </svg>
        {/* Estados como botões — os menores ficam difíceis de tocar no mapa */}
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {MAPA_BRASIL.map((e) => {
            const { iat: nIat, psi: nPsi, arm: nArm } = contagem(e.uf);
            const ativo = uf === e.uf;
            return (
              <button
                key={e.uf}
                type="button"
                onClick={() => selecionar(e.uf)}
                aria-pressed={ativo}
                aria-label={`${e.nome} — ${nIat} instrutores, ${nPsi} psicólogos, ${nArm} armeiros`}
                className={`rounded-full border px-2.5 py-1.5 text-xs font-bold ${
                  ativo
                    ? "border-[var(--brand-orange)] bg-[var(--brand-orange)] text-white"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                }`}
              >
                {e.uf} · {nIat}/{nPsi}/{nArm}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-xs text-[var(--dim)]">
          Número em cada estado: instrutores / psicólogos / armeiros.
        </p>
        <p className="mt-1 text-center text-xs text-[var(--dim)]">
          {totalIat.toLocaleString("pt-BR")} instrutores,{" "}
          {totalPsi.toLocaleString("pt-BR")} psicólogos e{" "}
          {totalArm.toLocaleString("pt-BR")} armeiros no Brasil — atualizado
          em {dados.atualizadoEm}
        </p>
      </div>

      {/* Lista do estado selecionado */}
      {estado && (
        <div className="mt-5">
          <h3 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            {estado.nome} — {estado.registros.length}{" "}
            {estado.registros.length === 1 ? "registro" : "registros"}
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Neste estado: {contagem(estado.uf).iat} instrutores,{" "}
            {contagem(estado.uf).psi} psicólogos e{" "}
            {contagem(estado.uf).arm} armeiros credenciados.
          </p>
          {estado.dataFonte && (
            <p className="mt-1 text-sm text-[var(--dim)]">
              Lista da PF atualizada em {estado.dataFonte}.
            </p>
          )}
          <div className="relative mt-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--dim)]"
            />
            <label htmlFor="cred-busca" className="sr-only">
              Buscar por nome ou cidade
            </label>
            <input
              id="cred-busca"
              type="search"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setMostrando(POR_PAGINA);
              }}
              placeholder="Buscar por nome ou cidade…"
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-3.5 pl-12 pr-12 text-base shadow-sm outline-none placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--brand-orange)]/60"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca("")}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dim)]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            )}
          </div>

          {filtrados.length === 0 ? (
            <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center">
              <p className="text-base font-semibold">
                {estado.registros.length === 0
                  ? "A PF não publicou lista para este estado."
                  : "Nenhum registro bate com essa busca."}
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Confira a lista original no site da Polícia Federal.
              </p>
            </div>
          ) : (
            <>
              <p className="mt-3 text-sm text-[var(--dim)]" role="status">
                Mostrando {Math.min(mostrando, filtrados.length)} de{" "}
                {filtrados.length.toLocaleString("pt-BR")}{" "}
                {filtrados.length === 1 ? "registro" : "registros"}
                {busca.trim() ? " para essa busca" : ""}.
              </p>
              <ul className="mt-3 flex flex-col gap-3">
                {filtrados.slice(0, mostrando).map((r, i) => {
                  const rIat = r as RegistroIat;
                  const rPsi = r as RegistroPsi;
                  const rArm = r as RegistroArmeiro;
                  // Psicólogo com vários endereços: mostra cada um
                  // (clínica, endereço, cidade e telefones daquele local).
                  const enderecosPsi =
                    tipo === "psi" && rPsi.enderecos && rPsi.enderecos.length > 0
                      ? rPsi.enderecos
                      : tipo === "psi"
                        ? [
                            {
                              clinica: rPsi.clinica || "",
                              endereco: rPsi.endereco || "",
                              cidade: rPsi.cidade || "",
                              telefones: rPsi.telefones ?? [],
                            },
                          ]
                        : [];
                  const telefones: string[] =
                    tipo === "psi"
                      ? []
                      : rIat.telefone
                        ? [rIat.telefone]
                        : [];
                  const cidades = [
                    ...(rIat.cidades ?? []),
                    ...(rPsi.cidades ?? []),
                    ...(rArm.cidades ?? []),
                  ].filter((c, idx, arr) => c && arr.indexOf(c) === idx);
                  const email = rIat.email || rPsi.email || "";
                  return (
                    <li
                      key={`${r.nome}-${i}`}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                    >
                      <p className="font-[family-name:var(--font-display)] text-base font-bold leading-snug">
                        {r.nome}
                      </p>
                      {cidades.length > 0 && (
                        <p className="mt-1 flex flex-wrap items-center gap-1 text-sm text-[var(--dim)]">
                          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
                          {cidades.join(" · ")}
                        </p>
                      )}
                      {tipo === "iat" && rIat.portaria && (
                        <p className="mt-1 text-sm">
                          Portaria {rIat.portaria}
                          {rIat.validade ? ` — válida até ${rIat.validade}` : ""}
                        </p>
                      )}
                      {tipo === "arm" && (
                        <>
                          {rArm.armeria && (
                            <p className="mt-1 text-sm font-semibold">{rArm.armeria}</p>
                          )}
                          {rArm.portaria ? (
                            <p className="mt-1 text-sm">
                              Portaria {rArm.portaria}
                              {rArm.validade ? ` — válida até ${rArm.validade}` : ""}
                            </p>
                          ) : (
                            rArm.validade && (
                              <p className="mt-1 text-sm">Validade: {rArm.validade}</p>
                            )
                          )}
                          {rArm.endereco && (
                            <p className="mt-1 text-sm text-[var(--dim)]">{rArm.endereco}</p>
                          )}
                        </>
                      )}
                      {tipo === "psi" && (
                        <>
                          {rPsi.crp && <p className="mt-1 text-sm">CRP {rPsi.crp}</p>}
                          {enderecosPsi.map((end, j) => (
                            <div key={j} className={j > 0 ? "mt-2 border-t border-[var(--border)] pt-2" : ""}>
                              {end.clinica && (
                                <p className="mt-1 text-sm">{end.clinica}</p>
                              )}
                              {end.endereco && (
                                <p className="mt-1 text-sm text-[var(--dim)]">
                                  {end.endereco}
                                  {end.cidade ? ` — ${end.cidade}` : ""}
                                </p>
                              )}
                              {end.telefones.map((t) => (
                                <a
                                  key={t}
                                  href={telLink(t)}
                                  className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)]"
                                >
                                  <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
                                  {t}
                                </a>
                              ))}
                            </div>
                          ))}
                          {rPsi.validade && (
                            <p className="mt-1 text-sm">Validade: {rPsi.validade}</p>
                          )}
                        </>
                      )}
                      {tipo === "iat" && rIat.endereco && (
                        <p className="mt-1 text-sm text-[var(--dim)]">{rIat.endereco}</p>
                      )}
                      {tipo === "iat" && rIat.validade && !rIat.portaria && (
                        <p className="mt-1 text-sm">Validade: {rIat.validade}</p>
                      )}
                      <div className="mt-2 flex flex-col gap-1">
                        {telefones.map((t) => (
                          <a
                            key={t}
                            href={telLink(t)}
                            className="flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)]"
                          >
                            <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
                            {t}
                          </a>
                        ))}
                        {email && (
                          <a
                            href={`mailto:${email}`}
                            className="flex items-center gap-1.5 break-all text-sm font-semibold text-[var(--accent)]"
                          >
                            <Mail aria-hidden="true" className="h-4 w-4 shrink-0" />
                            {email}
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {filtrados.length > mostrando && (
                <button
                  type="button"
                  onClick={() => setMostrando((m) => m + POR_PAGINA)}
                  className="mt-4 min-h-12 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold"
                >
                  Mostrar mais
                </button>
              )}
            </>
          )}

          {estado.fonte && (
            <a
              href={estado.fonte}
              target="_blank"
              rel="noreferrer"
              className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold"
            >
              <ExternalLink aria-hidden="true" className="h-4 w-4" />
              Ver lista original na PF
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function CredenciadosBotoes({
  onAbrir,
}: {
  onAbrir: (tipo: TipoCredenciado) => void;
}) {
  // Botões de credenciados lado a lado no topo da Guia (pedido do Felipe,
  // 2026-12-11): sempre 3 colunas, inclusive no celular, e com visual
  // próprio — cartão azul-marinho cheio, ícone em círculo laranja em cima e
  // título branco centralizado — diferente dos demais cartões da Guia, que
  // são brancos, horizontais e com ícone à esquerda. O 3º botão, "Armeiros
  // licenciados", entrou em 2026-12-11 junto com a lista de armeiros da PF.
  const botoes: { tipo: TipoCredenciado; titulo: string; Icone: typeof Users }[] = [
    { tipo: "iat", titulo: "Instrutores credenciados", Icone: Users },
    { tipo: "psi", titulo: "Psicólogos credenciados", Icone: Brain },
    { tipo: "arm", titulo: "Armeiros licenciados", Icone: Wrench },
  ];
  return (
    <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
      {botoes.map(({ tipo, titulo, Icone: IconeBotao }) => (
        <button
          key={tipo}
          type="button"
          onClick={() => onAbrir(tipo)}
          className="flex min-h-[132px] flex-col items-center justify-center gap-3 rounded-[24px] bg-[#0b2239] px-2 py-5 text-center text-white shadow-[0_1px_2px_rgba(11,34,57,0.2),0_18px_38px_-20px_rgba(11,34,57,0.6)] transition-colors hover:bg-[#123252] active:bg-[#123252]"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-orange)] text-[#0b2239]">
            <IconeBotao aria-hidden="true" className="h-6 w-6" strokeWidth={2.25} />
          </span>
          <span className="font-[family-name:var(--font-display)] text-[14px] font-extrabold leading-snug">
            {titulo}
          </span>
        </button>
      ))}
    </div>
  );
}
