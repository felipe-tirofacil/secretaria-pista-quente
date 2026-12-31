// Guia Policial (militar, civil e penal) — início em 13/12/2026, a pedido do
// Felipe. Primeira versão: calculadora de serviço extra (RAS/PROEIS e
// equivalentes, tabela do RJ conferida e valor editável para qualquer
// estado), guia prático de abordagem ao CAC e simulado de estudo para
// não errar a abordagem. Conteúdo jurídico com fonte oficial anotada;
// informativo, não substitui a norma nem a orientação da corporação.
import { useMemo, useState } from "react";
import modeloCrDigitalUrl from "./assets/modelo-cr-digital.jpg";
import modeloCrafDigitalUrl from "./assets/modelo-craf-digital.jpg";
import modeloCrCrafAntigosUrl from "./assets/modelo-cr-craf-antigos.jpg";
import modeloGuiaPfTelaUrl from "./assets/modelo-guia-pf-tela.jpg";
import modeloGuiaTrafegoUrl from "./assets/modelo-guia-trafego.jpg";
import modeloCrafSinarmUrl from "./assets/modelo-craf-sinarm.jpg";
import modeloGuiaTransitoPosseUrl from "./assets/modelo-guia-transito-posse.jpg";
import modeloPorteDefesaPessoalUrl from "./assets/modelo-porte-defesa-pessoal.jpg";
import {
  AlertTriangle,
  Files,
  FileText,
  BadgeCheck,
  Calculator,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  HeartPulse,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";

const inputCls =
  "w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--brand-orange)]";
const labelCls = "text-xs font-medium";
const cardCls =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5";
const btnCls =
  "rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60";

function brl(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Padrao visual do Clube de Tiro (foto do Felipe, 13/12/2026): painel
// claro com o menu de ferramentas em cartoes azul-marinho, circulo
// laranja com o icone, titulo branco centralizado e seta; so uma
// ferramenta abre por vez, abaixo do painel.
type FerramentaPolicial = "bnmp" | "desaparecidos" | "processos" | "cpf" | "delegacia" | "telefones" | "extra" | "cac" | "escala" | "relatorios" | "estudo" | "financas" | "direitos";

// Tabela RAS PMERJ, nível D (soldado/cabo), valores públicos vigentes em
// 2026. Outros níveis/estados: o policial edita o valor do turno.
const RAS_RJ_NIVEL_D: Record<number, number> = {
  6: 191.53,
  8: 255.37,
  12: 383.05,
  24: 766.11,
};

type Turno = { id: number; data: string; horas: number; valor: number; tipo: string };

// O tipo de servico extra acompanha a corporacao (Felipe, 13/12/2026):
// RAS e PROEIS sao da PM; o federal nao tem RAS, tem sobreaviso,
// compensacao de jornada e diaria de viagem.
const TIPOS_POR_CORPORACAO: Record<string, string[]> = {
  PM: ["RAS", "PROEIS", "Serviço extra"],
  PC: ["Serviço extra", "Plantão extra", "Sobreaviso"],
  PP: ["Serviço extra", "Plantão extra", "Sobreaviso"],
  PF: ["Sobreaviso", "Compensação de jornada", "Diária de viagem"],
};

function lerTurnos(): Turno[] {
  try {
    const raw = localStorage.getItem("spq-policial-turnos");
    return raw ? (JSON.parse(raw) as Turno[]) : [];
  } catch {
    return [];
  }
}

function CalculadoraExtra() {
  const [estado, setEstado] = useState(
    () => localStorage.getItem("spq-policial-estado") || "RJ",
  );
  const [corporacao, setCorporacao] = useState(
    () => localStorage.getItem("spq-policial-corporacao") || "PM",
  );
  const [turnos, setTurnos] = useState<Turno[]>(lerTurnos);
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10));
  const [horas, setHoras] = useState(12);
  const [tipo, setTipo] = useState(
    () => TIPOS_POR_CORPORACAO[corporacao]?.[0] ?? "Serviço extra",
  );
  const tipos = TIPOS_POR_CORPORACAO[corporacao] ?? ["Serviço extra"];
  const [valorManual, setValorManual] = useState("");

  const valorSugerido =
    estado === "RJ" && corporacao === "PM"
      ? RAS_RJ_NIVEL_D[horas]
      : estado === "SP" && corporacao === "PM" && horas === 8
        ? 307.36
        : undefined;
  const valorTurno = valorManual
    ? Number(valorManual.replace(",", ".")) || 0
    : valorSugerido ?? 0;

  const mesAtual = data.slice(0, 7);
  const doMes = useMemo(
    () => turnos.filter((t) => t.data.startsWith(mesAtual)),
    [turnos, mesAtual],
  );
  const totalHoras = doMes.reduce((s, t) => s + t.horas, 0);
  const totalValor = doMes.reduce((s, t) => s + t.valor, 0);
  const teto = 120;

  function salvar(lista: Turno[]) {
    setTurnos(lista);
    localStorage.setItem("spq-policial-turnos", JSON.stringify(lista));
  }
  function adicionar() {
    if (!data || valorTurno <= 0) return;
    salvar(
      [...turnos, { id: Date.now(), data, horas, valor: valorTurno, tipo }].sort(
        (a, b) => a.data.localeCompare(b.data),
      ),
    );
  }

  return (
    <div aria-label="Calculadora de serviço extra">
      <p className="text-sm text-[var(--dim)]">
        Lance os turnos do mês e veja quanto entra, quantas horas já fez e
        quanto falta para o teto. No Rio, a tabela do nível D (soldado e
        cabo) já vem preenchida; outro nível ou outro estado, digite o valor
        do seu turno uma vez.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0 sm:grid-cols-4">
        <div>
          <label htmlFor="pol-estado" className={labelCls}>Estado</label>
          <input
            id="pol-estado" maxLength={2} value={estado}
            onChange={(e) => { const v = e.target.value.toUpperCase(); setEstado(v); localStorage.setItem("spq-policial-estado", v); }}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="pol-corp" className={labelCls}>Corporação</label>
          <select
            id="pol-corp" value={corporacao}
            onChange={(e) => { setCorporacao(e.target.value); localStorage.setItem("spq-policial-corporacao", e.target.value); setTipo(TIPOS_POR_CORPORACAO[e.target.value]?.[0] ?? "Serviço extra"); }}
            className={inputCls}
          >
            <option value="PM">Polícia Militar</option>
            <option value="PC">Polícia Civil</option>
            <option value="PP">Polícia Penal</option>
            <option value="PF">Polícia Federal</option>
          </select>
        </div>
        <div>
          <label htmlFor="pol-data" className={labelCls}>Data do turno</label>
          <input id="pol-data" type="date" value={data} onChange={(e) => setData(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="pol-tipo" className={labelCls}>Tipo</label>
          <select id="pol-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={inputCls}>
            {tipos.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pol-horas" className={labelCls}>Duração</label>
          <select id="pol-horas" value={horas} onChange={(e) => setHoras(Number(e.target.value))} className={inputCls}>
            <option value={6}>6 horas</option>
            <option value={8}>8 horas</option>
            <option value={12}>12 horas</option>
            <option value={24}>24 horas</option>
          </select>
        </div>
        <div>
          <label htmlFor="pol-valor" className={labelCls}>
            Valor do turno {valorSugerido ? `(tabela ${estado}: ${brl(valorSugerido)})` : ""}
          </label>
          <input
            id="pol-valor" inputMode="decimal" value={valorManual}
            onChange={(e) => setValorManual(e.target.value)}
            placeholder={valorSugerido ? String(valorSugerido).replace(".", ",") : "Ex.: 383,05"}
            className={inputCls}
          />
        </div>
        <div className="flex items-end">
          <button type="button" onClick={adicionar} disabled={valorTurno <= 0} className={btnCls}>
            <Plus aria-hidden="true" className="mr-1 inline h-4 w-4" />
            Lançar turno
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-xs text-[var(--dim)]">Turnos no mês</p>
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">{doMes.length}</p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-xs text-[var(--dim)]">Horas no mês</p>
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">{totalHoras}h</p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-xs text-[var(--dim)]">Vai entrar</p>
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">{brl(totalValor)}</p>
        </div>
      </div>
      {totalHoras > teto ? (
        <p className="mt-3 flex gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
          Você passou de {teto} horas no mês. No RAS do Rio, turno além do
          teto não é pago — confira a regra da sua corporação.
        </p>
      ) : (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Faltam {teto - totalHoras} horas para o teto de {teto} horas do mês
          (regra do RAS/RJ; confira a da sua corporação) e respeite o descanso
          mínimo entre serviços.
        </p>
      )}

      {doMes.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {doMes.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>
                {t.data.split("-").reverse().join("/")} · {t.tipo} · {t.horas}h
              </span>
              <span className="flex items-center gap-2">
                <strong>{brl(t.valor)}</strong>
                <button
                  type="button" aria-label="Apagar turno"
                  onClick={() => salvar(turnos.filter((x) => x.id !== t.id))}
                  className="rounded-full p-1.5 text-[var(--dim)] hover:bg-[var(--surface-muted)]"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
        Tabelas preenchidas: RAS/RJ nível D (soldado e cabo) e DEJEM/SP
        para praças, turno de 8 horas, R$ 307,36 em 2026 (8 UFESP, Lei
        Complementar SP 1.227/2013; oficiais, 9,6 UFESP, R$ 368,83; teto
        de 10 diárias no mês). Outro estado, corporação ou nível: digite o
        valor do seu turno uma vez e ele fica lançado. Reajuste muda a
        tabela: confira sempre o valor no contracheque e na norma da
        corporação.
      </p>
    </div>
  );
}

const GUIA_CAC: { titulo: string; itens: string[] }[] = [
  {
    titulo: "Quem é o CAC e o que cada documento prova",
    itens: [
      "CAC é o cidadão registrado como colecionador, atirador desportivo ou caçador excepcional.",
      "CR (Certificado de Registro) é da atividade: prova que ele pode exercer aquela categoria.",
      "CRAF é de cada arma: prova o cadastro daquela arma no nome dele.",
      "Guia de tráfego (GTE) é do deslocamento: autoriza transportar as armas do acervo naquele trajeto, finalidade e prazo.",
    ],
  },
  {
    titulo: "Documentos no deslocamento com arma",
    itens: [
      "Documento oficial com foto.",
      "CR válido, na categoria da atividade.",
      "CRAF de cada arma transportada, conferindo número de série e calibre.",
      "Guia de tráfego válida para aquele trajeto, finalidade e período.",
      "Caçador excepcional também apresenta os documentos ambientais da atividade.",
      "Todos os documentos emitidos pelo Exército tinham QR Code. Os documentos atuais da Polícia Federal não possuem QR Code. Por isso o CR e o CRAF digitais podem ter ou não ter QR Code: com QR Code é documento do tempo do Exército, sem QR Code é documento atual da PF. Ausência de QR Code não é sinal de falsidade. Fonte: IN DG/PF 311/2025.",
      "A guia de tráfego da Polícia Federal é igual à do Exército, mas sem QR Code. Fonte: IN DG/PF 311/2025, arts. 36 a 44.",
      "Guia de tráfego do Exército não vale mais: todas já venceram. Guia válida hoje é a emitida pela Polícia Federal, pelo Sinarm-CAC. Fonte: IN DG/PF 311/2025.",
    ],
  },
  {
    titulo: "Transporte regular — o que você deve encontrar",
    itens: [
      "Arma desmuniciada: sem munição na câmara ou no tambor.",
      "Carregador desacoplado e desmuniciado.",
      "Munição em recipiente próprio, separada da arma.",
      "Arma acondicionada em case, sem demonstrar pronto uso e sem exibição ostensiva, dentro do trajeto e do período da guia.",
      "Não existe exigência de porta-malas: quem vai ao clube de moto transporta a case na mochila, e isso é regular.",
    ],
  },
  {
    titulo: "O que a guia de tráfego NÃO autoriza",
    itens: [
      "Guia de tráfego não é porte: não autoriza arma pronta para uso, à cintura ou ao alcance para defesa.",
      "Porte de defesa pessoal é documento separado, expedido pela Polícia Federal.",
      "Posse é manter a arma em casa ou no local de trabalho, não transportar para uso na rua.",
      "Acabou o antigo porte de trânsito com arma curta municiada: hoje o transporte do CAC é desmuniciado.",
    ],
  },
  {
    titulo: "Documento vencido, prorrogação e protocolo",
    itens: [
      "CR em folha A4 e CRAF em papel-moeda, modelos antigos, continuam válidos desde que não estejam vencidos.",
      "CRAF de CAC concedido antes de 21/07/2023 e válido em 20/07/2026 teve a renovação prorrogada por calendário pelo mês de aniversário do dono, de agosto de 2026 a agosto de 2027: até a data-limite do mês dele, o CRAF continua regular, mesmo com a data impressa vencida. Fonte: IN DG/PF 330/2026, que alterou a IN DG/PF 311/2025 (art. 81-A e Anexo I).",
      "CR ou CRAF vencido com protocolo de renovação apresentado no prazo continua valendo até sair o documento novo: confira o protocolo junto do documento. Fonte: IN DG/PF 311/2025, arts. 23 e 24; orientação da PF no Ofício Circular 15/2026 (RJ).",
      "A guia de tráfego não entra nisso: GTE vencida não autoriza transportar, e protocolo de renovação não substitui a guia. Para deslocar, precisa de guia válida e CR válido para emiti-la. Fonte: Decreto 11.615/2023, art. 33; IN DG/PF 311/2025, arts. 36 a 44.",
    ],
  },
  {
    titulo: "Sinais de irregularidade de verdade",
    itens: [
      "Sem documento válido, ou arma fora do CRAF apresentado.",
      "Arma municiada ou em pronto uso durante o transporte.",
      "Fora do trajeto ou do prazo da guia, sem justificativa compatível.",
      "Numeração adulterada, suprimida ou divergente do documento.",
      "Munição incompatível com as armas do acervo transportado.",
    ],
  },
  {
    titulo: "Conduta que protege o CAC e você",
    itens: [
      "Confira validade e correspondência entre arma, CRAF, CR e guia antes de qualquer medida.",
      "Registre o que foi apresentado; documento e arma regulares não se retêm.",
      "Na dúvida sobre validade ou regra nova, consulte a unidade ou a Polícia Federal antes de autuar.",
      "Desde 01/07/2025 a fiscalização do CAC é da Polícia Federal, pelo Sinarm-CAC: documento pode vir digital, com ou sem QR Code.",
    ],
  },
];

function GuiaAbordagemCac() {
  return (
    <div aria-label="Guia prático de abordagem ao CAC">
      <p className="text-sm text-[var(--dim)]">
        Para conferir na rua, em segundos, se está tudo regular — sem
        prejudicar o CAC regular nem criar problema para você.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {GUIA_CAC.map((bloco) => (
          <div key={bloco.titulo} className="rounded-xl border border-[var(--border)] p-3">
            <p className="text-sm font-bold">{bloco.titulo}</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[var(--dim)]">
              {bloco.itens.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
        Fontes: Lei 10.826/2003 (Estatuto do Desarmamento), Decreto
        11.615/2023, art. 33, e IN DG/PF 311/2025, arts. 36 a 44. Guia
        informativo da Tiro Fácil; não substitui a norma vigente nem a
        orientação da sua corporação.
      </p>
    </div>
  );
}

const GUIA_IAT: { titulo: string; itens: string[] }[] = [
  {
    titulo: "Quem é o IAT credenciado",
    itens: [
      "Instrutor de Armamento e Tiro credenciado pela Polícia Federal: profissional selecionado em processo rigoroso da PF, com edital por estado e 4 dias de provas — teórica, prática de tiro, oral, comandos de linha de tiro e desmontagem e montagem de armas.",
      "É ele quem aplica o teste e emite o laudo de capacitação técnica exigido para compra, registro, renovação, transferência, porte e CR de CAC. Sem o laudo dele, ninguém comprova capacitação técnica perante o Estado.",
      "O credenciamento sai em portaria publicada pela PF, e ele comunica à PF, com antecedência, local, data, horário e candidatos de cada teste. É um profissional fiscalizado pela Polícia Federal no exercício da função.",
    ],
  },
  {
    titulo: "Documentos que ele apresenta",
    itens: [
      "Documento oficial com foto.",
      "Portaria ou certificado de credenciamento de IAT.",
      "CRAF de cada arma que transporta para o teste.",
      "Guia de trânsito própria de cada arma do teste, expedida pela unidade da PF, do local de guarda até o estande informado, com validade de seis meses.",
    ],
  },
  {
    titulo: "Transporte das armas do teste",
    itens: [
      "Armas do teste vão desmuniciadas e embaladas, em case, sem demonstrar pronto uso, acompanhadas das guias de trânsito.",
      "Também para o IAT não existe exigência de porta-malas: o que vale é case sem pronto uso.",
      "Ele providencia arma e munição do teste: transportar várias armas e munição compatível, a caminho do estande, é o trabalho dele.",
      "Fora do trajeto guarda–estande ou com guia vencida, vale a mesma análise de irregularidade do CAC.",
    ],
  },
  {
    titulo: "E o porte do IAT?",
    itens: [
      "Os instrutores de armamento e tiro credenciados na Polícia Federal podem possuir porte federal: na abordagem, devem ser apresentados o porte junto com a identidade dele.",
      "A depender do estado, caso esse IAT não tenha porte, aplica-se a mesma situação do CAC sem guia: arma pronta para uso sem porte é irregularidade.",
      "Confira o documento de porte como faria com qualquer cidadão: validade e correspondência com a arma.",
    ],
  },
  {
    titulo: "Conduta que protege os dois lados",
    itens: [
      "Confira portaria de credenciamento, CRAF e guia de cada arma antes de qualquer medida.",
      "IAT a caminho do estande, com documentos válidos e armas desmuniciadas, está trabalhando regular.",
      "Na dúvida sobre credenciamento ou porte, consulte a unidade da Polícia Federal da circunscrição antes de autuar.",
      "Para conferir se ele é credenciado: na guia Instrutor, aqui na Tiro Fácil, pesquise pelo estado e pelo nome dele. A lista é atualizada a partir da fonte oficial da Polícia Federal.",
      "Se houver qualquer divergência na pesquisa, confirme direto no site da Polícia Federal, buscando o nome dele na lista de instrutores credenciados.",
    ],
  },
];

function GuiaAbordagemIat() {
  return (
    <div aria-label="Guia prático de abordagem ao IAT credenciado">
      <p className="text-sm text-[var(--dim)]">
        Muitos policiais nunca ouviram falar do IAT. É o instrutor
        credenciado pela Polícia Federal que aplica o laudo de tiro — e ele
        transporta as armas do teste para o estande.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {GUIA_IAT.map((bloco) => (
          <div key={bloco.titulo} className="rounded-xl border border-[var(--border)] p-3">
            <p className="text-sm font-bold">{bloco.titulo}</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[var(--dim)]">
              {bloco.itens.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
        Fontes: Lei 10.826/2003, art. 11-A, Decreto 11.615/2023 e IN DG/PF
        111/2017, arts. 2º e 3º. Guia informativo da Tiro Fácil; não
        substitui a norma vigente nem a orientação da sua corporação.
      </p>
    </div>
  );
}

// Modelos visuais dos documentos (pedido do Felipe, 14/12/2026): cartoes
// ilustrativos com dados ficticios e marca MODELO, para o policial
// reconhecer o documento na rua e saber o que conferir. Nao sao copias
// de documentos reais.
type ModeloDoc = {
  titulo: string;
  subtitulo: string;
  campos: [string, string][];
  conferir: string[];
  foto?: string;
  fotoAlt?: string;
  descricao?: string;
};

const MODELOS_DOCS: ModeloDoc[] = [
  {
    titulo: "CR — Certificado de Registro (CAC)",
    subtitulo: "Da atividade: colecionador, atirador desportivo ou caçador",
    foto: modeloCrDigitalUrl,
    fotoAlt: "Documento de CR digital, frente e verso, com dados pessoais apagados",
    descricao: "Documento de CR digital, frente e verso, assinado eletronicamente, bem parecido com o CRAF digital. Repare que está sem QR Code: documento do Exército tinha QR Code, documento atual da PF não tem. CR e CRAF digitais podem ter ou não ter QR Code. Dados pessoais apagados na foto.",
    campos: [
      ["Nome", "FULANO DE TAL (exemplo)"],
      ["Categoria", "Atirador Desportivo"],
      ["Nº do CR", "000000"],
      ["Validade", "00/00/0000"],
    ],
    conferir: [
      "Nome bate com a identidade",
      "Categoria compatível com a atividade alegada",
      "CR em folha A4, modelo antigo, vale se não estiver vencido",
      "Vencido com protocolo de renovação no prazo: continua valendo até sair o novo (IN DG/PF 311/2025, arts. 23 e 24)",
      "O CR digital e o CRAF digital são bem parecidos, como na foto",
    ],
  },
  {
    titulo: "CRAF — arma do acervo CAC (SIGMA/Sinarm-CAC)",
    subtitulo: "De cada arma do acervo",
    foto: modeloCrafDigitalUrl,
    fotoAlt: "CRAF digital assinado eletronicamente, com dados pessoais apagados",
    descricao: "CRAF digital assinado eletronicamente, bem parecido com o CR digital. Frente com validade e titular; verso com os dados da arma. Documento do Exército tinha QR Code, documento atual da PF não tem: CR e CRAF digitais podem ter ou não ter QR Code. Dados pessoais apagados na foto.",
    campos: [
      ["Proprietário", "FULANO DE TAL (exemplo)"],
      ["Arma", "Pistola — marca/modelo"],
      ["Calibre", "9mm"],
      ["Nº de série", "ABC000000"],
      ["Validade", "00/00/0000"],
    ],
    conferir: [
      "Número de série igual ao da arma",
      "Calibre e modelo correspondem",
      "Proprietário é quem transporta",
      "CRAF em papel-moeda, modelo antigo, vale se não estiver vencido",
      "CRAF antigo de CAC: renovação prorrogada pelo mês de aniversário (IN DG/PF 330/2026); vencido com protocolo no prazo continua valendo até sair o novo",
    ],
  },
  {
    titulo: "Guia de tráfego — GT/GTE (CAC)",
    subtitulo: "Do deslocamento com as armas do acervo",
    foto: modeloGuiaTrafegoUrl,
    fotoAlt: "Guia de Tráfego Especial, modelo atual sem QR Code",
    descricao: "Guia de Tráfego Especial no modelo atual: o modelo é o mesmo do Exército, mas a guia da PF vem sem QR Code, como na foto. Guia antiga do Exército, com QR Code, não vale mais: todas venceram.",
    campos: [
      ["Titular", "FULANO DE TAL (exemplo)"],
      ["Origem → destino", "Local de guarda → clube/estande"],
      ["Finalidade", "Treino / competição"],
      ["Período", "00/00/0000 a 00/00/0000"],
      ["Armas", "Relacionadas na guia"],
    ],
    conferir: [
      "Trajeto compatível com onde ele está",
      "Dentro do período da guia",
      "Armas transportadas são as da guia",
      "Guia vencida não vale e protocolo de renovação não substitui a guia",
      "Documento do Exército tinha QR Code; documento atual da PF não tem. CR e CRAF digitais podem ter ou não ter QR Code",
      "Guia da PF é igual à do Exército, mas sem QR Code; guia do Exército não vale mais, todas venceram",
    ],
  },
  {
    titulo: "CRAF SINARM — posse (arma em casa)",
    subtitulo: "Arma de posse: fica em casa ou no local de trabalho",
    foto: modeloCrafSinarmUrl,
    fotoAlt: "CRAF SINARM em cartão da Polícia Federal, com dados apagados",
    descricao: "CRAF SINARM em cartão, modelo da Polícia Federal para arma de posse. Dados apagados na foto.",
    campos: [
      ["Proprietário", "FULANO DE TAL (exemplo)"],
      ["Arma", "Revólver — marca/modelo"],
      ["Calibre", ".38 SPL"],
      ["Nº de série", "XYZ000000"],
      ["Endereço de guarda", "Residência do proprietário"],
    ],
    conferir: [
      "Posse não autoriza sair com a arma",
      "Só sai com guia específica de 1 dia, para curso em estande com instrutor credenciado na PF",
      "Fora disso, arma de posse na rua é irregularidade",
    ],
  },
  {
    titulo: "Guia de trânsito — arma de posse (curso no estande)",
    subtitulo: "Saída autorizada da arma de posse, por 1 dia",
    foto: modeloGuiaTransitoPosseUrl,
    fotoAlt: "Guia de trânsito de arma de fogo da Polícia Federal",
    descricao: "Guia de trânsito da Polícia Federal para a arma de posse sair de casa: guia específica de 1 dia, para curso em estande com instrutor credenciado na PF, arma desmuniciada e sem pronto uso, apresentada com a identidade e o CRAF.",
    campos: [
      ["Titular", "FULANO DE TAL (exemplo)"],
      ["Arma", "Relacionada na guia"],
      ["Motivo", "Curso / treinamento em estande"],
      ["Período", "1 dia, na data da guia"],
      ["Origem → destino", "Residência → estande de tiro"],
    ],
    conferir: [
      "Data da guia é o dia da abordagem",
      "Destino é o estande do curso, trajeto compatível",
      "Arma desmuniciada, em case, sem pronto uso",
      "Apresentada com identidade e CRAF SINARM",
    ],
  },
  {
    titulo: "Modelos antigos — CR em A4 e CRAF em papel-moeda",
    subtitulo: "Continuam válidos se não estiverem vencidos",
    foto: modeloCrCrafAntigosUrl,
    fotoAlt: "CR em folha A4, guia antiga e CRAF em papel-moeda, com dados apagados",
    descricao: "Modelos antigos do tempo do Exército: CR em folha A4 e CRAF em papel-moeda continuam válidos desde que não estejam vencidos. A guia antiga do Exército, não: todas já venceram. Dados apagados na foto.",
    campos: [
      ["CR", "Folha A4, com atividades autorizadas"],
      ["CRAF", "Papel-moeda, cartão do acervo"],
      ["Guia antiga", "Exército — não vale mais"],
    ],
    conferir: [
      "Validade do CR e do CRAF",
      "Vencido com protocolo de renovação no prazo continua valendo até sair o novo",
      "Guia válida é só a da PF, sem QR Code",
    ],
  },
  {
    titulo: "Porte de arma — Cat. Defesa Pessoal (IAT)",
    subtitulo: "Documento de porte federal, apresentado com a identidade",
    foto: modeloPorteDefesaPessoalUrl,
    fotoAlt: "Porte Federal de Arma, categoria Defesa Pessoal, com dados apagados",
    descricao: "Porte Federal de Arma, categoria Defesa Pessoal, como o do IAT credenciado na PF. Dados apagados na foto.",
    campos: [
      ["Titular", "FULANO DE TAL (exemplo)"],
      ["Categoria", "Defesa Pessoal"],
      ["Arma", "Pistola — marca/modelo"],
      ["Nº de série", "DEF000000"],
      ["Validade", "00/00/0000"],
    ],
    conferir: [
      "Apresentado junto com a identidade",
      "Arma de porte é a do documento",
      "Dentro da validade e da abrangência",
    ],
  },
];

function ModelosDocumentos() {
  return (
    <div aria-label="Modelos dos documentos">
      <div className="rounded-xl border-2 border-[var(--brand-orange)] bg-[var(--surface)] px-3 py-2.5">
        <p className="text-sm font-bold">
          Modelos ilustrativos da Tiro Fácil, com dados fictícios. Fontes:
          Lei 10.826/2003, Decreto 11.615/2023 e IN DG/PF 311/2025. Não
          substitui a norma vigente nem a orientação da sua corporação.
        </p>
      </div>
      <p className="mt-3 text-sm text-[var(--dim)]">
        Para reconhecer na rua: como é cada documento, com dados fictícios, e
        o que conferir em cada um. Documento real pode vir impresso ou
        digital, com ou sem QR Code.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {MODELOS_DOCS.map((doc) => (
          <div key={doc.titulo} className="overflow-hidden rounded-xl border border-[var(--border)]">
            <div className="relative bg-[#0b2239] px-3 py-2.5 text-white">
              <p className="font-[family-name:var(--font-display)] text-sm font-extrabold leading-snug">
                {doc.titulo}
              </p>
              <p className="text-[11px] text-white/75">{doc.subtitulo}</p>
              <span
                aria-hidden="true"
                className="absolute right-2 top-2 rotate-6 rounded border border-[var(--brand-orange)] px-1.5 py-0.5 text-[10px] font-extrabold tracking-widest text-[var(--brand-orange)]"
              >
                MODELO
              </span>
            </div>
            {doc.foto && (
              <img
                src={doc.foto}
                alt={doc.fotoAlt ?? doc.titulo}
                className="w-full border-b border-[var(--border)]"
                loading="lazy"
              />
            )}
            {doc.descricao && (
              <p className="border-b border-[var(--border)] px-3 py-2.5 text-sm text-[var(--dim)]">
                {doc.descricao}
              </p>
            )}
            <dl className="space-y-1 px-3 py-2.5 text-sm">
              {doc.campos.map(([rotulo, valor]) => (
                <div key={rotulo} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-[var(--dim)]">{rotulo}</dt>
                  <dd className="text-right font-medium">{valor}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-[var(--border)] px-3 py-2.5">
              <p className="text-xs font-bold">Confira:</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[var(--dim)]">
                {doc.conferir.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type Questao = {
  pergunta: string;
  opcoes: string[];
  certa: number;
  explicacao: string;
  // Toda resposta mostra a lei/decreto (Felipe, 13/12/2026).
  fonte: string;
};

const QUESTOES: Questao[] = [
  {
    pergunta:
      "CAC abordado à noite, voltando do clube, com CR, CRAF e guia de tráfego válidos, arma desmuniciada em case fechada, sem demonstrar pronto uso, e munição em recipiente separado. Conduta correta?",
    opcoes: [
      "Apreender a arma por estar fora do horário comercial",
      "Liberar após conferir documentos e correspondência da arma",
      "Conduzir para averiguação mesmo com tudo regular",
      "Reter a guia de tráfego até o dia seguinte",
    ],
    certa: 1,
    explicacao:
      "Transporte regular dentro do trajeto e do prazo da guia, desmuniciado e com documentos válidos, não é infração. Horário não invalida a guia. Decreto 11.615/2023, art. 33.",
    fonte: "Decreto 11.615/2023, art. 33; IN DG/PF 311/2025, arts. 36 a 44",  },
  {
    pergunta: "A guia de tráfego do CAC autoriza o quê?",
    opcoes: [
      "Portar a arma pronta para uso para defesa do acervo",
      "Transportar a arma desmuniciada no trajeto e prazo autorizados",
      "Manter a arma em casa sem CRAF",
      "Comprar arma de uso restrito sem registro",
    ],
    certa: 1,
    explicacao:
      "Guia de tráfego comprova o porte de trânsito: transporte desmuniciado, acondicionado sem pronto uso, só no percurso autorizado. Não é porte de defesa. IN DG/PF 311/2025, art. 36.",
    fonte: "Decreto 11.615/2023, art. 33; IN DG/PF 311/2025, art. 36",  },
  {
    pergunta:
      "Na abordagem, o CAC apresenta CR válido e guia válida, mas a arma transportada não é a do CRAF apresentado. O que isso indica?",
    opcoes: [
      "Nada, basta o CR estar válido",
      "Irregularidade: cada arma transportada precisa do seu CRAF correspondente",
      "Basta ele prometer apresentar o CRAF depois",
      "A guia cobre qualquer arma do mesmo calibre",
    ],
    certa: 1,
    explicacao:
      "CRAF é de cada arma. Arma fora do documento apresentado é sinal de irregularidade e pede as medidas cabíveis.",
    fonte: "Lei 10.826/2003, art. 5º; Decreto 11.615/2023 (CRAF de cada arma do acervo)",  },
  {
    pergunta:
      "CAC com documentos válidos, mas com a pistola municiada e carregador acoplado dentro do carro, alegando defesa do acervo. Como tratar?",
    opcoes: [
      "Regular, é o porte de trânsito antigo",
      "Regular se ele tiver CR há mais de 5 anos",
      "Irregular: hoje o transporte do CAC é desmuniciado, sem pronto uso",
      "Regular apenas durante o dia",
    ],
    certa: 2,
    explicacao:
      "O antigo porte de trânsito com arma curta municiada acabou. Hoje a arma vai desmuniciada, carregador desacoplado e munição separada.",
    fonte: "Decreto 11.615/2023, art. 33; IN DG/PF 311/2025, arts. 36 a 44",  },
  {
    pergunta: "Quem fiscaliza o CAC e emite a guia de tráfego desde 01/07/2025?",
    opcoes: [
      "Somente o Exército, pelo SisFPC",
      "A Polícia Federal, pelo Sinarm-CAC",
      "A Polícia Militar de cada estado",
      "O clube de tiro filiado",
    ],
    certa: 1,
    explicacao:
      "A gestão passou à Polícia Federal em 01/07/2025, com a IN DG/PF 311/2025; a guia é solicitada e expedida pelo Sinarm-CAC.",
    fonte: "IN DG/PF 311/2025 (fiscalização do CAC pela Polícia Federal desde 01/07/2025)",  },
  {
    pergunta:
      "Documento do CAC apresentado só na tela do celular, sem QR Code. Isso, sozinho, torna o transporte irregular?",
    opcoes: [
      "Sim, só vale documento impresso",
      "Sim, sem QR Code é falso",
      "Não: documento digital pode ser válido, confira os dados e a validade",
      "Só vale se o clube confirmar por telefone",
    ],
    certa: 2,
    explicacao:
      "Documentos do CAC podem ser apresentados em formato digital, com ou sem QR Code. Confira validade e correspondência; na dúvida, consulte antes de autuar.",
    fonte: "IN DG/PF 311/2025 (documentos do CAC em formato digital, Sinarm-CAC)",  },
  {
    pergunta: "Qual destes é sinal de irregularidade de verdade numa abordagem a CAC?",
    opcoes: [
      "Arma desmuniciada em case fechada, na mochila de quem vai de moto ao clube",
      "Munição em caixa separada da arma",
      "Numeração da arma divergente da do CRAF",
      "Retorno do clube em trajeto compatível com a guia",
    ],
    certa: 2,
    explicacao:
      "Divergência de numeração entre arma e CRAF é irregularidade. Case fechada sem pronto uso, munição separada e trajeto compatível são o transporte regular. Não há exigência de porta-malas: de moto, a case pode ir na mochila.",
    fonte: "Lei 10.826/2003, arts. 14 e 16; Decreto 11.615/2023, art. 33",  },
  {
    pergunta: "Posse de arma de fogo autoriza o cidadão a quê?",
    opcoes: [
      "Transportar a arma municiada no carro",
      "Manter a arma em casa ou no local de trabalho de que é titular/responsável",
      "Portar a arma de forma discreta na rua",
      "Emprestar a arma para outro CAC",
    ],
    certa: 1,
    explicacao:
      "Posse é manter sob guarda na residência ou local de trabalho. Porte, para trazer consigo fora desses locais, é documento separado da PF.",
    fonte: "Lei 10.826/2003, arts. 5º e 6º; Decreto 11.615/2023",  },
  {
    pergunta:
      "Abordado a caminho do estande, um homem apresenta portaria de IAT credenciado na PF, CRAF e guia de trânsito de cada arma, tudo válido, armas desmuniciadas e embaladas. Quem é ele e qual a conduta?",
    opcoes: [
      "Um CAC comum; apreender as armas por serem muitas",
      "Instrutor credenciado levando as armas do teste; conferir e liberar",
      "Um armeiro; reter as armas até o clube confirmar",
      "Sem documento de porte, conduzir por transporte de armas",
    ],
    certa: 1,
    explicacao:
      "O IAT credenciado providencia arma e munição do teste e transporta com guia própria de cada arma, desmuniciadas e embaladas. IN DG/PF 111/2017, art. 3º.",
    fonte: "Lei 10.826/2003, art. 11-A; IN DG/PF 111/2017, arts. 2º e 3º",  },
  {
    pergunta:
      "No Rio de Janeiro, IAT credenciado abordado com arma pronta para uso apresenta documento de porte válido. E se apresentasse só a portaria de credenciamento?",
    opcoes: [
      "Nos dois casos está regular, credenciamento é porte",
      "Com porte válido, regular; só a portaria não é porte",
      "Nos dois casos é irregular, IAT nunca tem porte",
      "Só a portaria basta no Rio, o porte é dispensável",
    ],
    certa: 1,
    explicacao:
      "Os instrutores de armamento e tiro credenciados na Polícia Federal podem possuir porte federal: na abordagem, devem ser apresentados o porte junto com a identidade dele. Sem porte, a depender do estado, vale a mesma situação do CAC sem guia.",
    fonte: "Lei 10.826/2003, arts. 6º e 11-A; IN DG/PF 111/2017",  },
];



const QUESTOES_ARMAS: Questao[] = [
  { pergunta: "Homem dispara para o alto numa rua movimentada, sem atingir ninguém e sem intenção de cometer outro crime. A conduta é:",
    opcoes: ["Contravenção de perturbação do sossego, apenas", "Crime de disparo de arma de fogo em via pública", "Atípica, porque ninguém foi atingido"],
    certa: 1,
    explicacao: "Disparar em lugar habitado, adjacências ou via pública, sem finalidade de outro crime, é crime próprio. Não precisa acertar ninguém: o risco à coletividade é o que a lei pune.",
    fonte: "Lei 10.826/2003, art. 15 — questão própria" },
  { pergunta: "Arma de uso permitido encontrada em casa com a numeração raspada. O enquadramento é:",
    opcoes: ["Posse irregular simples, igual à de arma sem registro", "Mesmas penas do porte/posse de arma de uso restrito", "Mera infração administrativa"],
    certa: 1,
    explicacao: "Possuir arma com numeração, marca ou sinal de identificação raspado, suprimido ou adulterado incorre nas penas do art. 16, o da arma de uso restrito, ainda que o calibre seja permitido.",
    fonte: "Lei 10.826/2003, art. 16, § 1º, IV — questão própria" },
  { pergunta: "Recarregar munição em casa, sem autorização, para uso próprio:",
    opcoes: ["É livre, porque é para uso próprio", "É crime, nas penas do art. 16 do Estatuto do Desarmamento", "Só é crime se vender a munição recarregada"],
    certa: 1,
    explicacao: "Produzir ou recarregar munição sem autorização legal incorre nas penas do art. 16. Uso próprio não autoriza: a recarga depende de autorização e de local adequado.",
    fonte: "Lei 10.826/2003, art. 16, § 1º, VI — questão própria" },
  { pergunta: "Jovem de 22 anos, sem vínculo com força de segurança, quer comprar arma de fogo para defesa pessoal. Pela lei:",
    opcoes: ["Pode, desde que passe no exame psicológico", "Não pode: é vedado ao menor de 25 anos adquirir arma de fogo, salvo exceções legais", "Pode, com autorização dos pais"],
    certa: 1,
    explicacao: "A idade mínima para adquirir arma é 25 anos. As exceções são para integrantes das instituições listadas na lei, como Forças Armadas e polícias.",
    fonte: "Lei 10.826/2003, art. 28 — questão própria" },
  { pergunta: "Vender armas de forma clandestina, a partir da própria residência, sem autorização:",
    opcoes: ["É posse irregular, porque acontece em casa", "É comércio ilegal de arma de fogo", "Só é crime se houver loja aberta ao público"],
    certa: 1,
    explicacao: "O comércio ilegal equipara à atividade comercial ou industrial a venda feita em residência ou depósito. Não precisa de loja: o que conta é vender sem autorização.",
    fonte: "Lei 10.826/2003, art. 17 e parágrafo único — questão própria" },
  { pergunta: "Dono de arma registrada deixa a pistola carregada na gaveta acessível ao filho de 15 anos, que a pega sem ele ver. A conduta do dono é:",
    opcoes: ["Atípica, porque a arma é registrada", "Crime de omissão de cautela", "Só infração administrativa, sem crime"],
    certa: 1,
    explicacao: "Deixar de observar as cautelas para impedir que menor de 18 anos se apodere de arma sob sua posse ou propriedade é crime próprio, ainda que a arma seja registrada e ninguém se machuque.",
    fonte: "Lei 10.826/2003, art. 13 — questão própria" },
  { pergunta: "Homem mantém em casa, sem registro, pistola de uso permitido. O enquadramento é:",
    opcoes: ["Posse irregular de arma de fogo de uso permitido", "Porte ilegal de arma de fogo de uso permitido", "Mera infração administrativa"],
    certa: 0, explicacao: "Arma de uso permitido dentro da residência, em desacordo com a lei, é posse irregular. Porte é a conduta fora de casa, na rua, sem autorização.",
    fonte: "Lei 10.826/2003, art. 12 — questão própria" },
  { pergunta: "Homem é abordado na rua com pistola de uso permitido na cintura, sem porte nem autorização. O enquadramento é:",
    opcoes: ["Posse irregular, porque a arma é de uso permitido", "Porte ilegal de arma de fogo de uso permitido", "Contravenção de via pública"],
    certa: 1, explicacao: "Portar arma de uso permitido fora de casa, sem autorização e em desacordo com a lei, é porte ilegal, com reclusão de 2 a 4 anos e multa. Registro de posse não autoriza andar armado na rua.",
    fonte: "Lei 10.826/2003, art. 14 — questão própria" },
  { pergunta: "Possuir ou portar arma de fogo de uso restrito, sem autorização, é crime com pena de:",
    opcoes: ["Detenção de 1 a 3 anos", "Reclusão de 3 a 6 anos e multa", "Somente multa"],
    certa: 1, explicacao: "Posse ou porte ilegal de arma de uso restrito é o crime mais grave dos três básicos do Estatuto: reclusão de 3 a 6 anos e multa, tanto faz estar em casa ou na rua.",
    fonte: "Lei 10.826/2003, art. 16 — questão própria" },  { pergunta: "Importar arma de fogo sem autorização da autoridade competente, favorecendo sua entrada no país, é crime de tráfico internacional com pena de:",
    opcoes: ["Reclusão de 2 a 4 anos", "Reclusão de 8 a 16 anos, e multa", "Detenção de 1 a 3 anos"],
    certa: 1,
    explicacao: "O tráfico internacional de arma de fogo, acessório ou munição tem pena de reclusão de 8 a 16 anos e multa. Se o material for de uso proibido ou restrito, a pena ainda aumenta da metade.",
    fonte: "Lei 10.826/2003, arts. 18 e 19 — questão própria" },
  { pergunta: "Loja vende réplica de pistola que se confunde com arma de fogo de verdade. Pela lei:",
    opcoes: ["É permitido, porque réplica não atira", "São vedadas a fabricação, a venda, a comercialização e a importação de réplicas e simulacros que se possam confundir com arma de fogo", "Só é vedado vender para menor de 18 anos"],
    certa: 1,
    explicacao: "A vedação alcança brinquedos, réplicas e simulacros que se possam confundir com arma de fogo. A exceção é para instrução, adestramento ou coleção de usuário autorizado, nas condições do Comando do Exército.",
    fonte: "Lei 10.826/2003, art. 26 — questão própria" },
  { pergunta: "Para adquirir arma de fogo de uso permitido, além de declarar a efetiva necessidade, o interessado deve comprovar:",
    opcoes: ["Apenas residência fixa", "Idoneidade, ocupação lícita e residência certa, capacidade técnica e aptidão psicológica", "Somente renda mínima e curso superior"],
    certa: 1,
    explicacao: "São os três requisitos da lei: idoneidade com certidões de antecedentes, ocupação lícita e residência certa, e capacidade técnica e aptidão psicológica para o manuseio, atestadas na forma do regulamento.",
    fonte: "Lei 10.826/2003, art. 4º — questão própria" },
  { pergunta: "A autorização para o porte de arma de fogo de uso permitido, em todo o território nacional, é de competência:",
    opcoes: ["Da Polícia Militar de cada estado", "Da Polícia Federal, e só é concedida após autorização do Sinarm", "Do clube de tiro onde o interessado é filiado"],
    certa: 1,
    explicacao: "O porte de uso permitido é autorizado pela Polícia Federal, depois da autorização do Sinarm, e pode ter eficácia temporária e territorial limitada, conforme o regulamento.",
    fonte: "Lei 10.826/2003, art. 10 — questão própria" },
  { pergunta: "Um cidadão quer vender sua arma registrada diretamente a outro cidadão. Pela lei, essa comercialização entre pessoas físicas:",
    opcoes: ["É livre, bastando um recibo assinado", "Só se efetiva mediante autorização do Sinarm", "É proibida em qualquer caso, mesmo com autorização"],
    certa: 1,
    explicacao: "A venda entre pessoas físicas não é livre nem proibida de forma absoluta: ela somente se efetiva mediante autorização do Sinarm, com a transferência registrada.",
    fonte: "Lei 10.826/2003, art. 4º, § 5º — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, a regra geral sobre o porte de arma de fogo no Brasil é:",
    opcoes: ["O porte é proibido em todo o território nacional, salvo os casos previstos em legislação própria e as hipóteses listadas na lei", "O porte é livre para quem tem a arma registrada", "O porte depende só de autorização do clube de tiro"],
    certa: 0,
    explicacao: "Registro é posse, não porte. A lei proíbe o porte em todo o território nacional e abre exceções para categorias listadas, como integrantes das Forças Armadas e dos órgãos de segurança pública, além dos casos de legislação própria e da autorização prevista na própria lei.",
    fonte: "Lei 10.826/2003, art. 6º, caput — questão própria" },
  { pergunta: "Arma de fogo apreendida, depois do laudo pericial juntado aos autos e sem mais interessar à persecução penal, deve ser encaminhada pelo juiz:",
    opcoes: ["À delegacia, para uso da guarnição", "Ao Comando do Exército, em até 48 horas, para destruição ou doação aos órgãos de segurança pública ou às Forças Armadas", "Ao proprietário, mesmo sem registro"],
    certa: 1,
    explicacao: "Encerrado o interesse para a persecução penal, o juiz encaminha a arma ao Comando do Exército no prazo de até 48 horas, para destruição ou doação na forma do regulamento. Não é arma para reaproveitar por conta própria na unidade.",
    fonte: "Lei 10.826/2003, art. 25, caput — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, as armas de fogo de uso restrito são registradas:",
    opcoes: ["Na delegacia do bairro do proprietário", "No Comando do Exército, na forma do regulamento da lei", "No clube de tiro onde o dono é filiado"],
    certa: 1,
    explicacao: "O registro de arma de fogo é obrigatório no órgão competente, e o das armas de uso restrito é feito no Comando do Exército. Arma de uso permitido do cidadão segue o registro federal, expedido pela Polícia Federal.",
    fonte: "Lei 10.826/2003, art. 3º, caput e parágrafo único — questão própria" },
  { pergunta: "Sobre a compra de munição por quem tem arma registrada, a Lei 10.826/2003 diz que ela:",
    opcoes: ["Pode ser de qualquer calibre, desde que a loja emita nota", "Só pode ser feita no calibre correspondente à arma registrada e na quantidade estabelecida no regulamento", "É livre para quem apresenta documento de identidade"],
    certa: 1,
    explicacao: "Munição só no calibre da arma registrada e dentro da quantidade do regulamento. Comprar calibre diferente do da arma registrada não é permitido pela lei, mesmo com a arma regular.",
    fonte: "Lei 10.826/2003, art. 4º, § 2º — questão própria" },
  { pergunta: "Quem possui arma de fogo em situação irregular e quer se livrar dela, pela Lei 10.826/2003, pode:",
    opcoes: ["Entregá-la espontaneamente, mediante recibo, presumindo-se a boa-fé, com indenização na forma do regulamento e extinção da punibilidade da eventual posse irregular", "Vendê-la a um conhecido sem comunicar ninguém", "Jogá-la em local público para não ser identificado"],
    certa: 0,
    explicacao: "A entrega espontânea, mediante recibo, presume a boa-fé, gera indenização na forma do regulamento e extingue a punibilidade da eventual posse irregular daquela arma. É o caminho legal, nunca vender ou descartar por conta própria.",
    fonte: "Lei 10.826/2003, art. 32 — questão própria" },
  { pergunta: "O Certificado de Registro de Arma de Fogo, pela Lei 10.826/2003, autoriza o proprietário a manter a arma:",
    opcoes: ["Em qualquer lugar, como se fosse porte", "Exclusivamente no interior da residência ou domicílio, ou dependência desses, ou ainda no local de trabalho, se for titular ou responsável legal pelo estabelecimento", "Somente no clube de tiro"],
    certa: 1,
    explicacao: "Registro é posse, não porte: o certificado, válido em todo o território nacional e expedido pela Polícia Federal após autorização do Sinarm, só autoriza manter a arma em casa ou, sendo titular ou responsável legal, no local de trabalho.",
    fonte: "Lei 10.826/2003, art. 5º, caput e § 1º — questão própria" },
  { pergunta: "As armas de fogo utilizadas pelos vigilantes de empresa de segurança privada, pela Lei 10.826/2003:",
    opcoes: ["São de propriedade de cada vigilante, que pode levá-las para casa", "Pertencem à empresa, só podem ser usadas em serviço, e o registro e o porte são expedidos em nome dela", "Não precisam de registro nem de porte"],
    certa: 1,
    explicacao: "Na segurança privada a arma é da empresa, não do vigilante: uso só em serviço, com registro e porte em nome da empresa. Vigilante fora de serviço com a arma da empresa está fora da autorização legal.",
    fonte: "Lei 10.826/2003, art. 7º — questão própria" },
  { pergunta: "O registro e a concessão de porte de trânsito de arma de fogo para colecionadores, atiradores e caçadores competem:",
    opcoes: ["À Polícia Federal, pelo Sinarm", "Ao Comando do Exército, nos termos do regulamento da lei", "À delegacia do município do interessado"],
    certa: 1,
    explicacao: "Para o CAC, registro e porte de trânsito são do Comando do Exército. Já o porte de arma de uso permitido do cidadão comum é competência da Polícia Federal, após autorização do Sinarm.",
    fonte: "Lei 10.826/2003, arts. 9º e 10 — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, os integrantes das Forças Armadas e dos órgãos de segurança pública do art. 144 da Constituição:",
    opcoes: ["Só podem portar arma fornecida pela corporação e em serviço", "Têm direito de portar arma de fogo de propriedade particular ou fornecida pela corporação, mesmo fora de serviço, com validade em âmbito nacional, nos termos do regulamento", "Precisam de porte comum da Polícia Federal como qualquer cidadão"],
    certa: 1,
    explicacao: "O porte funcional dessas categorias alcança arma particular ou da corporação, mesmo fora de serviço, com validade nacional para os incisos previstos. Isso não dispensa registro da arma nem as regras da própria corporação.",
    fonte: "Lei 10.826/2003, art. 6º, I e II, e § 1º — questão própria" },
  { pergunta: "Nos crimes de porte ilegal, disparo, posse ou porte de uso restrito, comércio ilegal e tráfico internacional de arma de fogo, a pena é aumentada da metade quando:",
    opcoes: ["O agente é primário", "O crime é praticado por integrante dos órgãos e empresas de segurança previstos na lei ou o agente é reincidente específico em crimes dessa natureza", "A arma estava descarregada"],
    certa: 1,
    explicacao: "Quem tem porte funcional e comete esses crimes responde com aumento de metade, assim como o reincidente específico. A condição de agente de segurança agrava, não protege.",
    fonte: "Lei 10.826/2003, art. 20 — questão própria" },
  { pergunta: "Empresa de segurança privada tem arma furtada e o diretor responsável não registra ocorrência nem comunica a Polícia Federal nas primeiras 24 horas. Pela Lei 10.826/2003, ele:",
    opcoes: ["Comete apenas infração administrativa da empresa", "Incorre nas mesmas penas da omissão de cautela, detenção de 1 a 2 anos e multa", "Não responde, porque a arma era da empresa e não dele"],
    certa: 1,
    explicacao: "Proprietário ou diretor de empresa de segurança e transporte de valores que deixa de registrar ocorrência e de comunicar à Polícia Federal perda, furto, roubo ou extravio de arma nas primeiras 24 horas responde como na omissão de cautela.",
    fonte: "Lei 10.826/2003, art. 13, parágrafo único — questão própria" },
  { pergunta: "Cidadão comum quer autorização de porte de arma de uso permitido. Pela Lei 10.826/2003, ele deve, entre outros requisitos:",
    opcoes: ["Demonstrar efetiva necessidade por exercício de atividade profissional de risco ou ameaça à integridade física, atender às exigências de aquisição e apresentar documentação de propriedade e registro da arma", "Apenas declarar que gosta de armas e apresentar documento de identidade", "Ser maior de 18 anos e ter residência certa"],
    certa: 0,
    explicacao: "Porte de cidadão comum é excepcional: exige efetiva necessidade por atividade de risco ou ameaça à integridade física, os requisitos do art. 4º e a documentação de propriedade e registro da arma. A competência é da Polícia Federal, após autorização do Sinarm.",
    fonte: "Lei 10.826/2003, art. 10, § 1º — questão própria" },
  { pergunta: "Morador de área rural, maior de 25 anos, que depende de arma de fogo para prover a subsistência alimentar da família, pode obter da Polícia Federal:",
    opcoes: ["Porte de qualquer arma de uso restrito", "Porte na categoria caçador para subsistência, de uma arma de uso permitido, de tiro simples, de alma lisa e calibre igual ou inferior a 16, comprovada a efetiva necessidade", "Dispensa de registro para qualquer espingarda"],
    certa: 1,
    explicacao: "O porte de caçador para subsistência é estreito: uma só arma de uso permitido, tiro simples, alma lisa, calibre até 16, com residência rural, bons antecedentes e efetiva necessidade comprovada.",
    fonte: "Lei 10.826/2003, art. 6º, § 5º — questão própria" },
  { pergunta: "Policial militar é condenado por porte ilegal de arma de fogo de uso permitido. Pela Lei 10.826/2003, a pena:",
    opcoes: ["É a mesma de qualquer cidadão, sem aumento", "É aumentada da metade, porque o crime foi praticado por integrante de órgão de segurança pública", "É reduzida da metade em razão da função"],
    certa: 1,
    explicacao: "Nos crimes dos arts. 14, 15, 16, 17 e 18, a pena aumenta da metade quando o autor é integrante dos órgãos e empresas dos arts. 6º, 7º e 8º, como o policial militar, ou quando é reincidente específico em crimes dessa natureza.",
    fonte: "Lei 10.826/2003, art. 20 — questão própria" },
  { pergunta: "No comércio ilegal e no tráfico internacional de arma de fogo, se a arma, o acessório ou a munição forem de uso proibido ou restrito, a pena:",
    opcoes: ["Não muda", "É aumentada de um terço", "É aumentada da metade"],
    certa: 2,
    explicacao: "Comércio ilegal e tráfico internacional já são crimes graves; com arma, acessório ou munição de uso proibido ou restrito, a pena ainda aumenta da metade.",
    fonte: "Lei 10.826/2003, art. 19 — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, para o cumprimento do disposto nela, o Ministério da Justiça:",
    opcoes: ["Poderá celebrar convênios com os Estados e o Distrito Federal", "Não pode atuar com os Estados, porque a matéria é só federal", "Deve delegar todo o registro de armas aos municípios"],
    certa: 0,
    explicacao: "A lei prevê expressamente convênios do Ministério da Justiça com Estados e Distrito Federal para o seu cumprimento, sem retirar as competências do Sinarm e do Comando do Exército previstas nos demais artigos.",
    fonte: "Lei 10.826/2003, art. 22 — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, a classificação legal, técnica e geral das armas de fogo e demais produtos controlados, de uso proibido, restrito, permitido ou obsoleto e de valor histórico, será disciplinada:",
    opcoes: ["Por portaria de cada secretaria estadual de segurança", "Em ato do chefe do Poder Executivo Federal, mediante proposta do Comando do Exército", "Por resolução do Conselho Nacional de Trânsito"],
    certa: 1,
    explicacao: "Quem define, no ato federal, o que é uso permitido, restrito ou proibido é o chefe do Poder Executivo Federal, a partir de proposta do Comando do Exército. É por isso que calibre sozinho não classifica a arma: vale o ato de classificação.",
    fonte: "Lei 10.826/2003, art. 23 — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, sobre a munição comercializada no País:",
    opcoes: ["Pode ser vendida solta, sem embalagem identificada", "Só precisa de embalagem quando for de uso restrito", "Todas as munições comercializadas deverão estar acondicionadas em embalagens com sistema de código de barras gravado na caixa, para identificar fabricante e adquirente, entre outras informações do regulamento"],
    certa: 2,
    explicacao: "O código de barras na caixa é exigência legal para toda munição comercializada no País, justamente para rastrear fabricante e adquirente. Munição fora dessa embalagem identificada é sinal de irregularidade na abordagem.",
    fonte: "Lei 10.826/2003, art. 23, § 1º — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, excetuadas as atribuições do Sinarm, compete ao Comando do Exército:",
    opcoes: ["Autorizar e fiscalizar a produção, a exportação, a importação, o desembaraço alfandegário e o comércio de armas de fogo e demais produtos controlados, inclusive o registro e o porte de trânsito de colecionadores, atiradores e caçadores", "Conceder o porte de arma de uso permitido ao cidadão comum", "Registrar todas as armas de posse do cidadão"],
    certa: 0,
    explicacao: "Produção, comércio e produtos controlados são fiscalização do Comando do Exército, assim como o registro e o porte de trânsito do CAC. O porte de uso permitido do cidadão e o registro da posse seguem as regras do Sinarm e da Polícia Federal previstas na lei.",
    fonte: "Lei 10.826/2003, art. 24 — questão própria" },
  { pergunta: "Arma de fogo apreendida, com laudo pericial juntado aos autos e sem mais interesse para a persecução penal. Pela Lei 10.826/2003, ela:",
    opcoes: ["Fica guardada na delegacia por tempo indeterminado", "É devolvida a quem a portava, se ele pedir", "Será encaminhada pelo juiz competente ao Comando do Exército, no prazo de até 48 horas, para destruição ou doação aos órgãos de segurança pública ou às Forças Armadas, na forma do regulamento"],
    certa: 2,
    explicacao: "Encerrado o interesse para a persecução penal e com o laudo nos autos, o destino é o Comando do Exército em até 48 horas, para destruição ou doação. Registrar a apreensão e o laudo no relatório é o que permite esse encaminhamento.",
    fonte: "Lei 10.826/2003, art. 25 — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, autorizar excepcionalmente a aquisição de arma de fogo de uso restrito cabe:",
    opcoes: ["À Polícia Federal, em qualquer caso", "Ao Comando do Exército, não se aplicando a regra às aquisições dos Comandos Militares", "Ao delegado de polícia do domicílio do interessado"],
    certa: 1,
    explicacao: "Uso restrito é matéria do Comando do Exército, inclusive a autorização excepcional de aquisição. A exceção do parágrafo único é para as aquisições dos próprios Comandos Militares.",
    fonte: "Lei 10.826/2003, art. 27 — questão própria" },
  { pergunta: "Quem possui arma de fogo adquirida regularmente e não quer mais ficar com ela, pela Lei 10.826/2003:",
    opcoes: ["Pode entregá-la à Polícia Federal a qualquer tempo, mediante recibo e indenização, nos termos do regulamento", "Deve vendê-la a qualquer interessado, sem comunicação", "Pode jogá-la fora, sem registro"],
    certa: 0,
    explicacao: "Arma regular pode ser entregue à Polícia Federal a qualquer tempo, com recibo e indenização na forma do regulamento. Venda entre pessoas físicas e descarte sem registro não seguem esse caminho.",
    fonte: "Lei 10.826/2003, art. 31 — questão própria" },
  { pergunta: "Empresa de ônibus permite deliberadamente o transporte de arma sem a devida autorização. Pela Lei 10.826/2003, ela está sujeita a:",
    opcoes: ["Apenas advertência verbal", "Multa de R$ 100.000,00 a R$ 300.000,00, conforme especificar o regulamento", "Multa de até R$ 1.000,00"],
    certa: 1,
    explicacao: "A mesma faixa de multa vale para a transportadora que faz, promove, facilita ou permite transporte de arma ou munição sem autorização ou sem observar as normas de segurança, e para a empresa de armamentos que faz publicidade estimulando o uso indiscriminado, fora de publicação especializada.",
    fonte: "Lei 10.826/2003, art. 33 — questão própria" },
  { pergunta: "Show em local fechado com aglomeração superior a 1000 pessoas. Pela Lei 10.826/2003, os promotores do evento:",
    opcoes: ["Não têm nenhuma obrigação quanto a pessoas armadas", "Adotarão, sob pena de responsabilidade, as providências necessárias para evitar o ingresso de pessoas armadas, ressalvados os eventos garantidos pelo inciso VI do art. 5º da Constituição", "Devem armar a equipe de segurança do evento"],
    certa: 1,
    explicacao: "Evento fechado com mais de 1000 pessoas exige providência do promotor para evitar ingresso de pessoa armada, sob pena de responsabilidade. A ressalva é o evento garantido pelo inciso VI do art. 5º da Constituição, o de reunião pacífica.",
    fonte: "Lei 10.826/2003, art. 34 — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, sobre o Banco Nacional de Perfis Balísticos:",
    opcoes: ["Os dados são públicos e podem ser vendidos a empresas interessadas", "Os dados têm caráter sigiloso, é vedada a comercialização total ou parcial da base, e quem permitir ou promover uso diverso do previsto na lei ou em decisão judicial responde civil, penal e administrativamente", "Ele guarda apenas o nome dos proprietários de armas registradas"],
    certa: 1,
    explicacao: "O banco guarda registros balísticos de elementos de munição ligados a crimes, para subsidiar apurações, com gestão da unidade oficial de perícia criminal. Sigilo e vedação de comercialização protegem essa base.",
    fonte: "Lei 10.826/2003, art. 34-A, §§ 2º a 5º — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, o Sinarm, instituído no âmbito da Polícia Federal, tem entre suas competências:",
    opcoes: ["Identificar características e propriedade das armas de fogo mediante cadastro, cadastrar armas produzidas, importadas e vendidas no País e as autorizações de porte expedidas pela Polícia Federal", "Aplicar penas de prisão a quem portar arma sem autorização", "Substituir o registro das Forças Armadas e Auxiliares, alcançando também as armas dos registros próprios delas"],
    certa: 0,
    explicacao: "O Sinarm é cadastro nacional: características e propriedade, armas produzidas, importadas e vendidas, portes, transferências, extravios, apreensões e armeiros. As armas das Forças Armadas e Auxiliares, nos registros próprios delas, ficam fora dessas disposições.",
    fonte: "Lei 10.826/2003, arts. 1º e 2º — questão própria" },
  { pergunta: "Arma de fogo utilizada em entidade desportiva legalmente constituída. Pela Lei 10.826/2003:",
    opcoes: ["Pode ser guardada de qualquer forma, sem regra de armazenagem", "Deve obedecer às condições de uso e de armazenagem estabelecidas pelo órgão competente, respondendo o possuidor ou o autorizado a portar a arma pela sua guarda, na forma do regulamento", "Passa a ser propriedade do clube, sem responsável pela guarda"],
    certa: 1,
    explicacao: "Entidade desportiva não é terra sem lei: uso e armazenagem seguem as condições do órgão competente e quem possui ou está autorizado a portar responde pela guarda da arma.",
    fonte: "Lei 10.826/2003, art. 8º — questão própria" },
  { pergunta: "Pela Lei 10.826/2003, as taxas instituídas para serviços de registro e porte de arma de fogo têm os valores arrecadados destinados:",
    opcoes: ["Ao custeio e à manutenção das atividades do Sinarm, da Polícia Federal e do Comando do Exército, no âmbito de suas respectivas responsabilidades", "Aos clubes de tiro onde o proprietário treina", "Ao município de residência do proprietário da arma"],
    certa: 0,
    explicacao: "A taxa paga o serviço de registro, renovação, segunda via e porte. O arrecadado custeia Sinarm, Polícia Federal e Comando do Exército, cada um na sua responsabilidade.",
    fonte: "Lei 10.826/2003, art. 11, caput e § 1º — questão própria" },
  { pergunta: "Sobre o credenciamento de profissionais para comprovação de aptidão psicológica e capacidade técnica para manuseio de arma de fogo, a Lei 10.826/2003 prevê que:",
    opcoes: ["Qualquer profissional pode atestar, sem credenciamento", "O Ministério da Justiça disciplinará a forma e as condições do credenciamento pela Polícia Federal, e cobrar valores acima dos limites legais implica descredenciamento do profissional", "O credenciamento é feito pelo clube de tiro escolhido pelo candidato"],
    certa: 1,
    explicacao: "Psicólogo e instrutor de armamento e tiro atuam credenciados pela Polícia Federal, nas condições disciplinadas pelo Ministério da Justiça. Cobrar acima do limite legal gera descredenciamento.",
    fonte: "Lei 10.826/2003, art. 11-A, caput e § 3º — questão própria" },

];

const QUESTOES_ESTUDO: Questao[] = [
  { pergunta: "Condutor abordado sem o CRLV, mas com o documento digital no aplicativo Carteira Digital de Trânsito. Conduta correta?",
    opcoes: ["Autuar por não portar documento de porte obrigatório", "Aceitar o documento digital, que tem o mesmo valor do impresso", "Reter o veículo até apresentar o papel"],
    certa: 1,
    explicacao: "O CRLV digital tem a mesma validade jurídica do documento impresso. Conferido no aplicativo oficial, não cabe autuação por falta de porte.",
    fonte: "CTB, art. 159, § 5º, e art. 232" },
  { pergunta: "Condutor recusa o teste do etilômetro na fiscalização. O que cabe?",
    opcoes: ["Nada, porque ninguém é obrigado a produzir prova contra si", "Autuação pela recusa, com as mesmas penalidades de dirigir sob influência de álcool", "Prisão em flagrante automática"],
    certa: 1,
    explicacao: "A recusa ao teste é infração própria, com multa multiplicada e suspensão do direito de dirigir. Crime de embriaguez exige sinais ou medição, não só a recusa.",
    fonte: "CTB, arts. 165, 165-A e 306" },
  { pergunta: "Busca pessoal em abordado: quando é permitida?",
    opcoes: ["Sempre, em qualquer abordagem de rotina", "Quando houver fundada suspeita de arma proibida ou de objetos ligados a crime", "Somente com ordem escrita do juiz"],
    certa: 1,
    explicacao: "A busca pessoal independe de mandado, mas exige fundada suspeita, que deve ser registrada no relatório. Abordagem de rotina, sem fato concreto, não autoriza a busca.",
    fonte: "CPP, arts. 240, § 2º, e 244" },
  { pergunta: "Situação que autoriza prisão em flagrante:",
    opcoes: ["Pessoa apontada por vizinho como autora de furto de uma semana atrás", "Pessoa encontrada, logo depois do crime, com objetos que fazem presumir ser ela a autora", "Pessoa com mandado civil de prisão por dívida de alimentos, sem ordem judicial no local"],
    certa: 1,
    explicacao: "É o flagrante presumido: logo depois, com instrumentos, armas ou objetos que façam presumir a autoria. Fato antigo sem perseguição não é flagrante.",
    fonte: "CPP, art. 302" },
  { pergunta: "Uso da força na abordagem deve observar, ao mesmo tempo:",
    opcoes: ["Legalidade, necessidade e proporcionalidade", "Rapidez e exemplaridade para quem assiste", "Apenas a ordem do superior presente"],
    certa: 0,
    explicacao: "Força só é legítima quando prevista em lei, necessária para o objetivo e proporcional à resistência. Excesso responde administrativa, civil e penalmente.",
    fonte: "Lei 13.060/2014 e CF, art. 5º" },
  { pergunta: "Veículo com placa que, no Sinesp, mostra cor e modelo diferentes do carro abordado. Leitura correta?",
    opcoes: ["Erro comum do sistema, liberar sem conferir", "Sinal de possível placa clonada: conferir chassi, motor e documento", "Autuar o condutor por placa falsa na hora"],
    certa: 1,
    explicacao: "Divergência de cor, modelo ou final do chassi é o sinal clássico de clonagem. A conferência física decide; a autuação vem depois da constatação.",
    fonte: "CTB, arts. 114 e 230, I; consulta Sinesp Cidadão" },
  { pergunta: "Relatório de ocorrência bem feito é aquele que:",
    opcoes: ["Traz a opinião do policial sobre o caráter do abordado", "Descreve fato, hora, local, envolvidos e providência, sem opinião", "Resume tudo em duas linhas para não dar trabalho"],
    certa: 1,
    explicacao: "Relatório é registro de fato, não de impressão. Fato, hora, local, envolvidos e providência sustentam a ocorrência depois, inclusive em juízo.",
    fonte: "CPP, art. 6º, e modelos de relatório da guia" },
  { pergunta: "CAC com guia de tráfego vencida transportando a arma desmuniciada em case. Situação:",
    opcoes: ["Regular, porque a arma está desmuniciada", "Irregular: guia vencida não autoriza transportar, e protocolo não substitui a guia", "Regular se ele mostrar o protocolo de renovação do CR"],
    certa: 1,
    explicacao: "O transporte fora do local de guarda exige guia válida. Vencida, não autoriza, ainda que a arma esteja desmuniciada e em case.",
    fonte: "Decreto 11.615/2023, art. 33; IN DG/PF 311/2025, arts. 36 a 44" },
  { pergunta: "Mandado de prisão em aberto localizado no BNMP durante a abordagem. Conduta:",
    opcoes: ["Cumprir a prisão e conduzir, registrando a consulta", "Ignorar, porque o portal é só para consulta do cidadão", "Soltar se a pessoa disser que já pagou a dívida"],
    certa: 0,
    explicacao: "O BNMP é a base oficial do CNJ de mandados e medidas penais. Confirmada a identidade, cumpre-se a ordem judicial e registra-se a consulta.",
    fonte: "CPP, arts. 282 a 300; Portal BNMP do CNJ" },
  { pergunta: "Direitos da pessoa conduzida em flagrante incluem:",
    opcoes: ["Saber o motivo da prisão e comunicar família e advogado", "Ficar sem contato até o fim do inquérito", "Assinar o auto sem ler para agilizar"],
    certa: 0,
    explicacao: "A prisão deve ser comunicada ao juiz e à família, e o conduzido tem direito a advogado e ao silêncio. Registrar essas garantias protege a ocorrência.",
    fonte: "CF, art. 5º, LXII e LXIII; CPP, art. 306" },
];


const QUESTOES_RJ: Questao[] = [
  { pergunta: "Na PMERJ, o Estatuto dos Policiais Militares do Estado do Rio de Janeiro é a:",
    opcoes: ["Lei Estadual nº 443/1981", "Lei Estadual nº 279/1979", "Lei Complementar nº 893/2001"],
    certa: 0,
    explicacao: "O Estatuto da PMERJ é a Lei nº 443/1981, que trata de deveres, ética, direitos e prerrogativas. A Lei nº 279/1979 é a de remuneração, e a LC nº 893/2001 é o regulamento disciplinar de São Paulo.",
    fonte: "Lei Estadual RJ nº 443/1981" },
  { pergunta: "A remuneração dos policiais militares do Rio de Janeiro é regulada principalmente pela:",
    opcoes: ["Lei Estadual nº 443/1981", "Lei Estadual nº 279/1979", "Lei Federal nº 13.954/2019, sozinha"],
    certa: 1,
    explicacao: "Soldo, gratificações e auxílio-invalidez do militar estadual fluminense estão na Lei nº 279/1979. A Lei nº 443/1981 é o Estatuto.",
    fonte: "Lei Estadual RJ nº 279/1979" },
  { pergunta: "Na PMERJ, as promoções por prova interna das praças incluem:",
    opcoes: ["Curso de Formação de Cabos e Curso de Formação de Sargentos", "Apenas promoção por tempo, sem prova", "Concurso público externo para cabo"],
    certa: 0,
    explicacao: "Além da promoção por tempo, há seleção interna para o Curso de Formação de Cabos, para o de Sargentos e o aperfeiçoamento de sargentos, que habilita à graduação seguinte.",
    fonte: "Estatuto da PMERJ, Lei nº 443/1981" },
  { pergunta: "A última graduação alcançada pela praça na PMERJ é:",
    opcoes: ["Primeiro-sargento", "Subtenente", "Segundo-tenente"],
    certa: 1,
    explicacao: "A carreira das praças vai até subtenente. Segundo-tenente já é posto de oficial.",
    fonte: "Estatuto da PMERJ, Lei nº 443/1981" },
  { pergunta: "É dever ético do policial militar, pelo Estatuto fluminense:",
    opcoes: ["Cumprir ordens, ainda que manifestamente ilegais", "Dedicar-se integralmente ao serviço e tratar com urbanidade o público", "Usar a farda para obter vantagem pessoal fora do serviço"],
    certa: 1,
    explicacao: "O Estatuto impõe dedicação ao serviço, urbanidade e conduta compatível com a função. Ordem manifestamente ilegal não deve ser cumprida, e a farda não pode gerar vantagem pessoal.",
    fonte: "Lei Estadual RJ nº 443/1981, art. 27" },
  { pergunta: "RAS, PROEIS e Segurança Presente, para o PM do Rio, são:",
    opcoes: ["Promoções por merecimento", "Serviços extras remunerados por verba indenizatória", "Cursos de formação obrigatórios"],
    certa: 1,
    explicacao: "São programas de serviço extra remunerado, pagos como verba indenizatória por turno, fora da escala ordinária. Não são promoção nem curso.",
    fonte: "Programas RAS, PROEIS e Segurança Presente do Estado do RJ" },
  { pergunta: "A missão constitucional da Polícia Militar é:",
    opcoes: ["Polícia ostensiva e preservação da ordem pública", "Investigação de crimes e presidência do inquérito", "Policiamento de fronteiras e alfândega"],
    certa: 0,
    explicacao: "À PM cabe o policiamento ostensivo e a preservação da ordem pública. Investigação e inquérito são da Polícia Civil; fronteira é da Polícia Federal.",
    fonte: "CF, art. 144, § 5º — questão própria" },
  { pergunta: "As polícias militares são subordinadas:",
    opcoes: ["Ao Ministério da Defesa, diretamente", "Aos governadores dos estados", "Ao comandante do Exército da região"],
    certa: 1,
    explicacao: "PM e Corpo de Bombeiros são forças auxiliares e reserva do Exército, mas subordinados aos governadores. É o governador quem comanda a segurança do estado.",
    fonte: "CF, art. 144, § 6º — questão própria" },
  { pergunta: "No Rio de Janeiro, o teto de turnos adicionais remunerados (RAS e programas equivalentes) é de:",
    opcoes: ["60 horas por mês", "120 horas por mês", "Sem teto, depende só da vontade do policial"],
    certa: 1,
    explicacao: "O policial não pode ultrapassar 120 horas efetivas de turnos adicionais por mês; turno além do teto não é indenizado. O limite protege o descanso e a escala ordinária.",
    fonte: "Regras do RAS/PROEIS no RJ, teto de 120 horas mensais — questão própria" },
  { pergunta: "No Regulamento Disciplinar da PMERJ, as transgressões são classificadas, conforme a gravidade, em:",
    opcoes: ["Leves, médias e graves", "Simples e qualificadas", "Administrativas e penais"],
    certa: 0,
    explicacao: "O RDPM fluminense classifica a transgressão em leve, média ou grave, e é essa classificação que orienta a punição cabível.",
    fonte: "Decreto Estadual RJ nº 6.579/1983, art. 20 — questão própria" },
  { pergunta: "No Estatuto da PMERJ, posto e graduação são, respectivamente:",
    opcoes: ["Grau hierárquico da praça e grau hierárquico do oficial", "Grau hierárquico do oficial e grau hierárquico da praça", "A mesma coisa, só muda o nome"],
    certa: 1, explicacao: "Posto é o grau do oficial, conferido por ato do governador e confirmado em carta patente. Graduação é o grau da praça, conferida pelo comandante-geral.",
    fonte: "Lei Estadual RJ nº 443/1981, art. 14, §§ 1º e 2º — questão própria" },
  { pergunta: "No Regulamento Disciplinar da PMERJ, punição que cerceia a liberdade pode durar, no máximo:",
    opcoes: ["10 dias", "30 dias", "90 dias"],
    certa: 1, explicacao: "Detenção e prisão disciplinares não podem ultrapassar 30 dias. Passou disso, a punição foge do regulamento.",
    fonte: "Decreto Estadual RJ nº 6.579/1983, art. 23, parágrafo único — questão própria" },
  { pergunta: "A repreensão, no Regulamento Disciplinar da PMERJ, é a punição que:",
    opcoes: ["É só verbal e não consta em documento nenhum", "É publicada em boletim e não priva o punido da liberdade", "Confina o punido em local próprio"],
    certa: 1, explicacao: "A advertência é verbal. A repreensão já sai publicada em boletim, mas sem prender: quem confina é a prisão disciplinar, e quem cerceia sem confinar é a detenção.",
    fonte: "Decreto Estadual RJ nº 6.579/1983, art. 25 — questão própria" },  { pergunta: "Pelo Estatuto da PMERJ, as promoções são efetuadas pelos critérios de:",
    opcoes: ["Apenas antiguidade", "Antiguidade, merecimento, tempo de serviço, bravura e post-mortem", "Apenas prova escrita e tempo de serviço"],
    certa: 1,
    explicacao: "O Estatuto lista cinco critérios de promoção: antiguidade, merecimento, tempo de serviço, bravura e post-mortem. A prova interna é o caminho de acesso em certos casos, mas não é o critério legal da promoção em si.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 58 — questão própria" },
  { pergunta: "No Estatuto da PMERJ, os círculos hierárquicos são:",
    opcoes: ["Âmbitos de convivência entre policiais-militares da mesma categoria, para desenvolver o espírito de camaradagem", "Unidades operacionais de patrulhamento por área", "Conselhos que julgam transgressões disciplinares"],
    certa: 0,
    explicacao: "Círculo hierárquico é âmbito de convivência da mesma categoria, com estima e confiança, sem prejuízo do respeito mútuo. Não é unidade operacional nem órgão julgador.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 13 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a base institucional da Polícia Militar é:",
    opcoes: ["A hierarquia e a disciplina", "A antiguidade e o merecimento", "O comando e a fiscalização externa"],
    certa: 0,
    explicacao: "Hierarquia e disciplina são a base institucional da PMERJ, e a autoridade e a responsabilidade crescem com o grau hierárquico. Antiguidade e merecimento são critérios de promoção, não a base da instituição.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 12 — questão própria" },
  { pergunta: "São manifestações essenciais do valor policial-militar, pelo Estatuto da PMERJ:",
    opcoes: ["O patriotismo, o civismo, a fé na missão da Polícia Militar e o espírito de corpo", "A busca de promoção rápida e o prestígio pessoal", "A obediência apenas às ordens de que se concorda"],
    certa: 0,
    explicacao: "O Estatuto lista, entre outras, patriotismo, civismo e culto das tradições históricas, fé na elevada missão da Polícia Militar, espírito de corpo, amor à profissão e aprimoramento técnico-profissional.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 26 — questão própria" },
  { pergunta: "Ao ingressar na PMERJ, por inclusão, matrícula ou nomeação, o cidadão presta:",
    opcoes: ["Compromisso de honra de aceitação consciente das obrigações e dos deveres policiais-militares", "Apenas um termo de posse de cargo civil", "Juramento somente quando chega ao posto de oficial"],
    certa: 0,
    explicacao: "Todo cidadão, após ingressar na Polícia Militar, presta compromisso de honra, afirmando a aceitação consciente das obrigações e dos deveres policiais-militares e a firme disposição de bem cumpri-los.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 31 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, compreendem essencialmente os deveres policiais-militares:",
    opcoes: ["A busca de promoção e o prestígio do posto", "A probidade e a lealdade em todas as circunstâncias, a disciplina e o respeito à hierarquia", "A obediência somente às ordens de superior do mesmo quadro"],
    certa: 1,
    explicacao: "O Estatuto lista, entre os deveres essenciais, a dedicação integral ao serviço, o culto aos símbolos nacionais, a probidade e a lealdade, a disciplina e o respeito à hierarquia, o rigoroso cumprimento das obrigações e ordens e tratar o subordinado com dignidade e urbanidade.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 30 — questão própria" },
  { pergunta: "No concurso de crime militar e de transgressão disciplinar, pelo Estatuto da PMERJ, aplica-se:",
    opcoes: ["Somente a pena relativa ao crime", "A pena do crime somada à punição disciplinar", "Somente a punição disciplinar, se ela for mais leve"],
    certa: 0,
    explicacao: "A violação das obrigações ou dos deveres constitui crime ou transgressão disciplinar, conforme a legislação. Havendo concurso dos dois pelo mesmo fato, o Estatuto manda aplicar somente a pena relativa ao crime.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 40, caput e § 2º — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, o policial-militar que se tornar incompatível com o cargo ou demonstrar incapacidade para as funções a ele inerentes:",
    opcoes: ["Será afastado do cargo, podendo o afastamento imediato ser determinado pelo Governador, pelo Secretário de Segurança Pública, pelo Comandante-Geral ou por comandantes, chefes e diretores, conforme a legislação da Corporação", "Só pode ser afastado por decisão judicial transitada em julgado", "Continua na função até a aposentadoria, sem qualquer afastamento"],
    certa: 0,
    explicacao: "O Estatuto prevê o afastamento do cargo nessa situação e lista quem pode determinar o afastamento imediato ou o impedimento do exercício da função. Afastado, o policial fica privado do exercício de qualquer função policial-militar até a solução final do processo ou das providências legais.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 42 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, são proibidas:",
    opcoes: ["Quaisquer manifestações coletivas, tanto sobre atos de superiores quanto as de caráter reivindicatório", "Apenas manifestações sobre atos de superiores feitas por oficiais", "Somente manifestações reivindicatórias feitas fora do quartel"],
    certa: 0,
    explicacao: "A proibição é de manifestação coletiva sobre atos de superiores e de caráter reivindicatório. O caminho previsto para o policial que se julga prejudicado é individual: recorrer ou interpor pedido de reconsideração, queixa ou representação.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 43 — questão própria" },
  { pergunta: "Policial-militar da PMERJ se julga prejudicado por ato administrativo de superior hierárquico. Pelo Estatuto, ele pode:",
    opcoes: ["Recorrer ou interpor pedido de reconsideração, queixa ou representação, segundo a legislação vigente na Corporação", "Organizar manifestação coletiva da tropa contra o ato", "Descumprir o ato até que ele seja revogado"],
    certa: 0,
    explicacao: "O Estatuto garante recorrer ou interpor pedido de reconsideração, queixa ou representação, que não podem ser feitos coletivamente. O direito de recorrer na esfera administrativa prescreve em 15 dias corridos para quota compulsória ou quadro de acesso e em 120 dias corridos nos demais casos.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 50 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, as férias do policial-militar são:",
    opcoes: ["Afastamentos totais do serviço, anual e obrigatoriamente concedidos para descanso, a partir do último mês do ano a que se referem e durante todo o ano seguinte", "Um favor do comandante, que pode negar sem justificativa", "Concedidas só depois de dez anos de serviço"],
    certa: 0,
    explicacao: "Férias são afastamento total do serviço, anual e obrigatório, para descanso. A duração é fixada pelo Poder Executivo Estadual e a concessão é regulamentada pelo Comandante-Geral; licença para tratamento de saúde ou punição anterior não prejudica a concessão.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 61 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, o afastamento total do serviço por motivo de núpcias ou de luto é de:",
    opcoes: ["3 dias", "8 dias", "15 dias"],
    certa: 1,
    explicacao: "Núpcias e luto dão 8 dias de afastamento total do serviço. O mesmo artigo prevê instalação de até 10 dias e trânsito de até 15 dias, e esses afastamentos contam como tempo de efetivo serviço.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), arts. 62 e 63 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a licença do policial-militar pode ser:",
    opcoes: ["Especial, para tratar de interesse particular, para tratamento de saúde de pessoa da família ou para tratamento de saúde própria", "Apenas para tratamento de saúde própria", "Somente especial, depois de 30 anos de serviço"],
    certa: 0,
    explicacao: "Licença é a autorização para afastamento total do serviço, em caráter temporário, e o Estatuto lista essas quatro modalidades: especial, interesse particular, saúde de pessoa da família e saúde própria.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 64 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a licença especial do policial-militar:",
    opcoes: ["É de 6 meses a cada decênio de efetivo serviço, podendo ser parcelada em 2 ou 3 meses quando solicitado e julgado conveniente pelo Comandante-Geral", "É de 30 dias por ano, igual às férias", "Só existe para oficial superior"],
    certa: 0,
    explicacao: "A licença especial é relativa a cada decênio de efetivo serviço, dura 6 meses e pode ser parcelada em 2 ou 3 meses. O período não interrompe a contagem do tempo de efetivo serviço e o período não gozado é computado em dobro só para a passagem à inatividade.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 65 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a licença para tratar de interesse particular:",
    opcoes: ["Pode ser pedida com mais de 5 anos de efetivo serviço, só pode ser requerida a cada 10 anos da primeira concessão e é concedida com prejuízo da remuneração e da contagem do tempo de efetivo serviço", "É remunerada e conta tempo normalmente", "Pode ser pedida no primeiro ano de serviço, sem limite de repetições"],
    certa: 0,
    explicacao: "Interesse particular exige mais de 5 anos de efetivo serviço, só volta a ser requerida 10 anos depois da primeira concessão e vem com prejuízo da remuneração e da contagem do tempo, ressalvada a contagem para a quota compulsória.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 66, com redação da Lei 7.714/2017 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, à policial-militar gestante é concedida, mediante inspeção médica:",
    opcoes: ["Licença para tratamento de saúde própria por 4 meses, sem prejuízo dos vencimentos, em regra a partir do início do oitavo mês de gestação", "Licença especial de 6 meses, com prejuízo da remuneração", "Afastamento de 30 dias, igual às férias"],
    certa: 0,
    explicacao: "A licença da gestante é para tratamento de saúde própria, dura 4 meses sem prejuízo dos vencimentos e, salvo prescrição médica em contrário, começa no início do oitavo mês de gestação.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 67 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a licença especial ou a licença para tratar de interesse particular pode ser interrompida:",
    opcoes: ["Nunca, depois de concedida", "Em caso de mobilização e estado de guerra, de decretação de estado de emergência ou de sítio e de emergente necessidade da segurança pública, entre outras hipóteses previstas", "Somente por vontade do Comandante da unidade, sem motivo previsto"],
    certa: 1,
    explicacao: "Licença não é intocável: a lei prevê interrupção em mobilização e guerra, emergência ou sítio, emergente necessidade da segurança pública, cumprimento de sentença ou de punição disciplinar e denúncia ou pronúncia em processo criminal, entre outras hipóteses.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 68 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, agregação é a situação em que o policial-militar da ativa:",
    opcoes: ["Passa definitivamente para a reserva remunerada", "Deixa de ocupar vaga na escala hierárquica do seu Quadro, nela permanecendo sem número", "É promovido por merecimento fora do quadro de acesso"],
    certa: 1,
    explicacao: "Agregado continua policial-militar da ativa, mas sem ocupar vaga nem número na escala hierárquica do Quadro, nas hipóteses previstas em lei, como aguardar transferência ex-officio para a reserva remunerada.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 78 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, reversão é o ato pelo qual o policial-militar agregado:",
    opcoes: ["Passa para a reserva remunerada a pedido", "Retorna ao respectivo Quadro tão logo cesse o motivo que determinou a sua agregação, voltando a ocupar o lugar que lhe competir na escala numérica, na primeira vaga que ocorrer", "É excluído do serviço ativo a bem da disciplina"],
    certa: 1,
    explicacao: "Cessou o motivo da agregação, o policial-militar reverte ao Quadro e volta à escala numérica na primeira vaga. A reversão é feita por ato do Governador, para oficiais, ou do Comandante-Geral, para praças.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), arts. 84 e 85 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, o policial-militar na situação de excedente:",
    opcoes: ["Fica fora do serviço ativo e não concorre à promoção", "Perde a antiguidade enquanto aguarda vaga", "É considerado em efetivo serviço para todos os efeitos e concorre, respeitados os requisitos legais, a qualquer cargo policial-militar e à promoção"],
    certa: 2,
    explicacao: "Excedente é situação transitória de quem aguarda vaga no Quadro com efetivo completo, como o promovido por bravura sem vaga. Ele continua em efetivo serviço para todos os efeitos e concorre a cargo e promoção em igualdade de condições.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 86 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, é considerado ausente o policial-militar que, por mais de 24 horas consecutivas:",
    opcoes: ["Deixar de comparecer à sua Organização Policial-Militar sem comunicar qualquer motivo de impedimento, ou se ausentar sem licença do local onde serve ou deve permanecer", "Estiver em licença para tratamento de saúde própria", "Estiver agregado aguardando transferência para a reserva"],
    certa: 0,
    explicacao: "Ausência é falta sem comunicação ou afastamento sem licença por mais de 24 horas consecutivas. Decorrido esse prazo, observam-se as formalidades da legislação específica, e o desertor é definido pela legislação penal militar.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), arts. 81 e 82 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, é considerado desaparecido o policial-militar da ativa que:",
    opcoes: ["Faltar a um serviço e não atender o telefone no mesmo dia", "No desempenho de qualquer serviço, em viagem, em operações policiais-militares ou em calamidade pública, tiver paradeiro ignorado por mais de 8 dias, sem indício de deserção", "For transferido de Quadro e ainda não tiver se apresentado"],
    certa: 1,
    explicacao: "Desaparecido exige paradeiro ignorado por mais de 8 dias em serviço, viagem, operação ou calamidade pública, e só se considera essa situação quando não houver indício de deserção.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 83 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, o policial-militar desaparecido que permanecer nessa situação por mais de 30 dias:",
    opcoes: ["É automaticamente excluído a bem da disciplina", "Passa para a reserva remunerada", "Será oficialmente considerado extraviado"],
    certa: 2,
    explicacao: "Passados mais de 30 dias de desaparecimento, a situação muda oficialmente para extraviado. O extravio é também uma das causas de desligamento ou exclusão do serviço ativo previstas no Estatuto.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), arts. 84 e 85 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a exclusão do serviço ativo e o desligamento da organização a que o policial-militar está vinculado decorrem, entre outros motivos, de:",
    opcoes: ["Transferência para a reserva remunerada, reforma, demissão, perda de posto e patente, licenciamento, exclusão a bem da disciplina, deserção, falecimento e extravio", "Apenas de punição disciplinar grave", "Somente de pedido do próprio policial-militar"],
    certa: 0,
    explicacao: "O Estatuto lista nove motivos de exclusão do serviço ativo, da reserva remunerada ao extravio. A exclusão é processada depois do ato do Governador, quando oficial, ou do Comandante Geral, quando praça.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 91 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a passagem à inatividade mediante transferência para a reserva remunerada se efetua:",
    opcoes: ["Somente a pedido do policial-militar", "A pedido ou ex-officio", "Automaticamente ao completar 10 anos de serviço"],
    certa: 1,
    explicacao: "São duas as formas previstas: a pedido, por requerimento de quem preenche os requisitos, e ex-officio, nos casos que a lei enumera. Não há passagem automática com 10 anos.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 93 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a transferência do policial-militar para a reserva remunerada pode ser suspensa apenas:",
    opcoes: ["Na vigência do estado de defesa ou de sítio, bem como em caso de mobilização", "Em qualquer período de falta de efetivo na unidade", "Durante férias ou licença do comandante"],
    certa: 0,
    explicacao: "A suspensão é exceção fechada: estado de defesa, estado de sítio ou mobilização. Falta de efetivo, por si só, não está na lista do Estatuto.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 94 — questão própria" },
  { pergunta: "Policial-militar da PMERJ responde a sindicância e pede transferência para a reserva remunerada. Pelo Estatuto, ela:",
    opcoes: ["É sempre proibida até o fim da sindicância", "Poderá ser concedida a pedido e a título precário, após apreciação e deliberação da Comissão de Promoção, condicionada a sua efetivação ao trânsito em julgado do procedimento", "É automática, sem análise de nenhuma comissão"],
    certa: 1,
    explicacao: "Respondendo a sindicância, inquérito ou processo penal ou administrativo, a transferência a pedido pode sair a título precário, com deliberação da Comissão de Promoção e efetivação só depois do trânsito em julgado.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 95, § 3º — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, um dos casos de transferência ex-officio para a reserva remunerada é:",
    opcoes: ["Completar 50 anos de idade", "Completar 60 anos de idade", "Completar 10 anos de serviço"],
    certa: 1,
    explicacao: "O primeiro caso listado para a transferência ex-officio é completar 60 anos de idade. Os demais casos envolvem permanência no posto, quota compulsória e outras hipóteses do artigo.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 96, I — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a quota compulsória é destinada a assegurar:",
    opcoes: ["A renovação, o equilíbrio, a regularidade de acesso e a adequação dos efetivos da Corporação", "A promoção automática de todos os oficiais mais antigos", "O preenchimento de cargos civis por oficiais da reserva"],
    certa: 0,
    explicacao: "A quota compulsória existe para renovar os quadros e manter equilíbrio, regularidade de acesso e adequação dos efetivos. Ela se liga às vagas de promoção, não a promoção automática nem a cargo civil.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 97 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, as quotas compulsórias só serão aplicadas quando:",
    opcoes: ["O Comandante Geral quiser reduzir o efetivo", "Houver, no posto imediatamente abaixo, oficiais que satisfaçam as condições de acesso", "Todos os oficiais do posto pedirem a inclusão"],
    certa: 1,
    explicacao: "Sem oficial no posto imediatamente abaixo em condições de acesso, a quota compulsória não é aplicada. A regra amarra a quota à existência de quem possa ocupar a vaga de promoção.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 98, § 4º — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, na indicação para a quota compulsória, inicialmente são apreciados os requerimentos dos oficiais da ativa que:",
    opcoes: ["Contem, no mínimo, 20 anos de efetivo serviço prestado à Corporação e peçam a inclusão, com atendimento, por prioridade em cada posto, aos mais idosos", "Contem 5 anos de serviço e sejam os mais novos do posto", "Peçam a inclusão sem qualquer tempo mínimo de serviço"],
    certa: 0,
    explicacao: "A quota compulsória começa pelos voluntários: oficial da ativa com pelo menos 20 anos de efetivo serviço que pede a inclusão. Entre eles, a prioridade em cada posto é dos mais idosos.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 99, I — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a lista dos oficiais destinados a integrarem a quota compulsória é organizada:",
    opcoes: ["Até 31 de dezembro de cada ano, sem notificação aos indicados", "Até 31 de janeiro de cada ano, pelo órgão competente da Polícia Militar, e os indicados são notificados imediatamente, podendo apresentar recurso no prazo previsto no Estatuto", "Somente quando o oficial pedir, sem prazo anual"],
    certa: 1,
    explicacao: "A lista anual sai até 31 de janeiro. Quem é indicado é notificado imediatamente e pode recorrer no prazo do art. 49, § 1º, item 1. Oficial agregado por extravio ou deserção não é relacionado.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 100, caput e §§ 1º e 2º — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a passagem do policial-militar à situação de inatividade, mediante reforma, se efetua:",
    opcoes: ["A pedido do policial-militar, a qualquer tempo", "Ex-officio", "Somente por decisão do Tribunal de Justiça"],
    certa: 1,
    explicacao: "Reforma não é pedido do militar: a passagem à inatividade por reforma se efetua ex-officio, nas hipóteses previstas no Estatuto.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 101 — questão própria" },
  { pergunta: "Pelo Estatuto da PMERJ, a reforma será aplicada, entre outras hipóteses, ao policial-militar que:",
    opcoes: ["Completar 30 anos de serviço, automaticamente", "Atingir 62 anos de idade ou for julgado incapaz definitivamente para o serviço ativo da Polícia Militar", "Pedir transferência para a reserva remunerada"],
    certa: 1,
    explicacao: "Entre as hipóteses de reforma estão atingir 62 anos de idade e ser julgado incapaz definitivamente para o serviço ativo. Reserva remunerada é outra situação, diferente da reforma.",
    fonte: "Lei estadual RJ 443/1981 (Estatuto da PMERJ), art. 102, I e II — questão própria" },

];

const QUESTOES_SP: Questao[] = [
  { pergunta: "O Regulamento Disciplinar da Polícia Militar do Estado de São Paulo é a:",
    opcoes: ["Lei Complementar nº 893/2001", "Lei Estadual nº 443/1981", "Lei Complementar nº 529/2014"],
    certa: 0,
    explicacao: "O RDPM paulista é a LC nº 893/2001. A Lei nº 443/1981 é o Estatuto da PMERJ, e a LC nº 529/2014 fixa o efetivo da PM de Mato Grosso.",
    fonte: "Lei Complementar SP nº 893/2001" },
  { pergunta: "Nos concursos internos da PM de São Paulo para cabo e sargento, a prova objetiva divulgada tem, em regra:",
    opcoes: ["20 questões", "60 questões", "120 questões"],
    certa: 1,
    explicacao: "Os cadernos públicos dos concursos internos paulistas para cabo e sargento trazem 60 questões objetivas, com português, matemática e conhecimentos profissionais.",
    fonte: "Cadernos oficiais dos concursos internos da PMESP" },
  { pergunta: "São valores fundamentais determinantes da moral policial-militar, pelo RDPM de São Paulo:",
    opcoes: ["Patriotismo, civismo e fé na missão da corporação", "Sigilo absoluto e obediência sem questionamento", "Competitividade entre unidades"],
    certa: 0,
    explicacao: "O RDPM lista valores como patriotismo, civismo, fé na missão, espírito de corpo e amor à profissão como base da moral policial-militar.",
    fonte: "Lei Complementar SP nº 893/2001, art. 7º" },
  { pergunta: "A DEJEM, em São Paulo, é:",
    opcoes: ["Diária Especial por Jornada Extraordinária de Trabalho Policial Militar", "Delegacia especializada de jovens", "Curso de formação de cabos"],
    certa: 0,
    explicacao: "A DEJEM remunera a jornada extraordinária do policial militar paulista, em diárias de 8 horas calculadas em UFESP, com teto mensal.",
    fonte: "Lei Complementar SP nº 1.227/2013" },
  { pergunta: "Transgressão disciplinar, no RDPM paulista, é:",
    opcoes: ["Crime militar previsto no Código Penal Militar", "Violação de dever ou proibição prevista no regulamento, punida administrativamente", "Falta abonada pelo comandante"],
    certa: 1,
    explicacao: "Transgressão é infração administrativa ao regulamento disciplinar. Crime militar é outra esfera, a penal militar, e pode coexistir com a punição disciplinar.",
    fonte: "Lei Complementar SP nº 893/2001" },
  { pergunta: "No concurso interno paulista, além de português e matemática, caem conhecimentos de:",
    opcoes: ["Legislação policial-militar e conhecimentos profissionais", "Apenas educação física", "Somente história do Brasil"],
    certa: 0,
    explicacao: "O padrão das provas internas da PMESP mistura língua portuguesa, matemática e a parte profissional: regulamento disciplinar, legislação e procedimentos da corporação.",
    fonte: "Editais e cadernos dos concursos internos da PMESP" },
  { pergunta: "A DEJEM corresponde a jornada de 8 horas, limitada a:",
    opcoes: ["5 diárias por mês", "10 diárias por mês", "20 diárias por mês"],
    certa: 1,
    explicacao: "A diária especial é de 8 horas contínuas fora da jornada normal, com teto de 10 diárias mensais para qualquer posto ou graduação.",
    fonte: "Lei Complementar SP nº 1.227/2013, art. 1º, § 1º — questão própria" },
  { pergunta: "A sanção disciplinar mais branda do RDPM paulista, aplicada verbalmente e só a falta leve, é:",
    opcoes: ["Repreensão", "Advertência", "Permanência disciplinar"],
    certa: 1,
    explicacao: "A advertência é verbal, pode ser particular ou ostensiva e não consta dos assentamentos. A repreensão já é escrita e averbada.",
    fonte: "Lei Complementar SP nº 893/2001, arts. 14 e 15 — questão própria" },
  { pergunta: "No RDPM de São Paulo, as transgressões disciplinares são classificadas, pela gravidade, em:",
    opcoes: ["Leves, médias e graves", "Simples e qualificadas", "Administrativas e penais"],
    certa: 0,
    explicacao: "A classificação em leve, média e grave orienta a sanção cabível, da advertência verbal às sanções que encerram a carreira.",
    fonte: "Lei Complementar SP nº 893/2001, art. 13 — questão própria" },
  { pergunta: "Qual destas é sanção disciplinar prevista no RDPM de São Paulo?",
    opcoes: ["Multa descontada em folha", "Proibição do uso do uniforme", "Trabalho comunitário"],
    certa: 1,
    explicacao: "A lista de sanções do RDPM paulista vai da advertência à expulsão e inclui a proibição do uso do uniforme. Multa em folha e trabalho comunitário não estão nessa lista.",
    fonte: "Lei Complementar SP nº 893/2001, art. 14 — questão própria" },
  { pergunta: "A permanência disciplinar, no RDPM de São Paulo, é a sanção em que o transgressor:",
    opcoes: ["Fica confinado em compartimento fechado da unidade", "Fica na organização policial-militar, sem estar circunscrito a determinado compartimento", "É afastado da corporação sem vencimentos"],
    certa: 1, explicacao: "Na permanência, o militar fica na OPM, mas sem ficar preso a um compartimento específico. É mais branda que a detenção e mais grave que a repreensão.",
    fonte: "Lei Complementar SP nº 893/2001, art. 17 — questão própria" },
  { pergunta: "Pelo RDPM de São Paulo, a hierarquia policial-militar culmina:",
    opcoes: ["No comandante-geral da Polícia Militar", "No governador do estado, chefe supremo da Polícia Militar", "No secretário da Segurança Pública"],
    certa: 1, explicacao: "A ordenação da autoridade por postos e graduações culmina no governador, chefe supremo da corporação. É a mesma subordinação que a Constituição prevê para as polícias militares.",
    fonte: "Lei Complementar SP nº 893/2001, art. 3º — questão própria" },
  { pergunta: "A inatividade dos componentes da Polícia Militar de São Paulo, como reserva e reforma, é regulada principalmente pelo:",
    opcoes: ["Decreto-Lei nº 260/1970", "Lei Complementar nº 893/2001, sozinha", "Estatuto da PMERJ, Lei nº 443/1981"],
    certa: 0, explicacao: "O Decreto-Lei nº 260/1970 trata da inatividade paulista: agregação, transferência para a reserva, reforma, exoneração, demissão e expulsão. A LC nº 893/2001 é o regulamento disciplinar.",
    fonte: "Decreto-Lei SP nº 260/1970, art. 1º — questão própria" },  { pergunta: "A repreensão, no RDPM de São Paulo, é a sanção que:",
    opcoes: ["É aplicada verbalmente e não consta dos assentamentos", "É feita por escrito, publicada de forma reservada ou ostensiva e averbada nos assentamentos individuais", "Retém o militar na unidade sem participar de serviço"],
    certa: 1,
    explicacao: "Advertência é a verbal e sem registro. A repreensão é escrita, com publicação reservada ou ostensiva, e sempre averbada nos assentamentos individuais.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 16 — questão própria" },
  { pergunta: "No RDPM de São Paulo, falta grave é punível, em regra, com:",
    opcoes: ["Advertência ou repreensão, apenas", "Permanência de até 10 dias ou detenção de até 8 dias, desde que não caiba demissão ou expulsão", "Expulsão automática em qualquer caso"],
    certa: 1,
    explicacao: "A sanção é proporcional à gravidade: falta grave admite permanência de até 10 dias ou detenção de até 8 dias, e na reincidência específica os limites sobem, sem prejuízo de demissão ou expulsão quando cabíveis.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 42, III — questão própria" },
  { pergunta: "Pelo RDPM de São Paulo, as bases da organização da Polícia Militar são:",
    opcoes: ["A hierarquia e a disciplina", "A antiguidade e a avaliação de desempenho", "O comando único e a autonomia das unidades"],
    certa: 0,
    explicacao: "O primeiro artigo do RDPM paulista diz que a hierarquia e a disciplina são as bases da organização da Polícia Militar. É o fundamento de todo o regulamento disciplinar.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 1º — questão própria" },
  { pergunta: "No RDPM de São Paulo, além de advertência, repreensão, permanência, detenção, reforma, demissão e expulsão, a lista de sanções inclui:",
    opcoes: ["Multa descontada em folha", "Proibição do uso do uniforme", "Transferência compulsória para outra cidade"],
    certa: 1,
    explicacao: "A lista do RDPM vai de advertência e repreensão a permanência disciplinar, detenção, reforma administrativa disciplinar, demissão, expulsão e proibição do uso do uniforme. Multa e transferência compulsória não estão na lista.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 14 — questão própria" },
  { pergunta: "No RDPM de São Paulo, a ação disciplinar da Administração prescreve, em regra, em:",
    opcoes: ["2 anos, contados da ciência do fato", "5 anos, contados da data do cometimento da transgressão disciplinar", "10 anos, contados do fim do processo"],
    certa: 1,
    explicacao: "O prazo geral é de 5 anos da data da transgressão. Se a transgressão também for crime, a punibilidade segue os prazos da legislação penal, salvo se eles forem menores que 5 anos.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 85 — questão própria" },
  { pergunta: "No RDPM de São Paulo, são recursos disciplinares:",
    opcoes: ["Apelação e agravo", "Pedido de reconsideração de ato e recurso hierárquico", "Representação e queixa coletiva"],
    certa: 1,
    explicacao: "O RDPM prevê dois recursos disciplinares: o pedido de reconsideração de ato, dirigido a quem praticou ou aprovou o ato, e o recurso hierárquico, dirigido à autoridade imediatamente superior.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 56, parágrafo único — questão própria" },
  { pergunta: "No RDPM de São Paulo, o pedido de reconsideração de ato deve ser apresentado:",
    opcoes: ["Em até 30 dias, sem efeito suspensivo", "Em até 10 dias, só depois de cumprida a sanção", "Em até 5 dias da ciência do ato, e tem efeito suspensivo"],
    certa: 2,
    explicacao: "O pedido vai diretamente à autoridade recorrida, uma única vez, no prazo máximo de 5 dias contados da ciência do ato, e tem efeito suspensivo. A autoridade decide em até 10 dias, com despacho fundamentado e publicado.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 57, §§ 1º a 3º — questão própria" },
  { pergunta: "No RDPM de São Paulo, estão sujeitos ao Regulamento Disciplinar:",
    opcoes: ["Somente os militares do serviço ativo", "Os militares do Estado do serviço ativo, da reserva remunerada, os reformados e os agregados, nos termos da legislação vigente", "Apenas praças, nunca oficiais"],
    certa: 1,
    explicacao: "O RDPM alcança também reserva remunerada, reformados e agregados. Não se aplica aos militares ocupantes de cargos públicos ou eletivos nem aos magistrados da Justiça Militar.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 2º — questão própria" },
  { pergunta: "No RDPM de São Paulo, em igualdade de posto ou graduação, a antiguidade é definida, em primeiro lugar, pela:",
    opcoes: ["Maior idade", "Data da última promoção", "Data de nomeação ou admissão"],
    certa: 1,
    explicacao: "A ordem do RDPM é: data da última promoção, prevalência sucessiva dos graus hierárquicos anteriores, classificação no curso de formação ou habilitação, data de nomeação ou admissão e, por último, maior idade.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 4º — questão própria" },
  { pergunta: "No RDPM de São Paulo, diante de ordem legal que pareça obscura, o subordinado deve:",
    opcoes: ["Descumprir a ordem até ela ser repetida por escrito", "Executar do seu jeito, sem perguntar", "Solicitar os esclarecimentos necessários ao seu total entendimento, ao recebê-la"],
    certa: 2,
    explicacao: "Ordens legais devem ser prontamente executadas, com inteira responsabilidade da autoridade que as determinar. Se a ordem parecer obscura, cabe ao subordinado pedir esclarecimentos ao recebê-la, e quem exorbitar no cumprimento responde pelo abuso ou excesso.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 10 — questão própria" },
  { pergunta: "No RDPM de São Paulo, na aplicação das sanções disciplinares serão sempre considerados:",
    opcoes: ["Apenas a gravidade da falta", "A natureza, a gravidade, os motivos determinantes, os danos causados, a personalidade e os antecedentes do agente, a intensidade do dolo ou o grau da culpa", "Somente os antecedentes do agente"],
    certa: 1,
    explicacao: "O julgamento disciplinar paulista não olha só a falta: considera natureza, gravidade, motivos, danos, personalidade, antecedentes e a intensidade do dolo ou o grau da culpa. É o que permite dosar a sanção ao caso concreto.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 33 — questão própria" },
  { pergunta: "No RDPM de São Paulo, não haverá aplicação de sanção disciplinar quando for reconhecida causa de justificação, como:",
    opcoes: ["Motivo de força maior ou caso fortuito plenamente comprovados, benefício do serviço ou da ordem pública, legítima defesa ou obediência a ordem superior não manifestamente ilegal", "Alegação de desconhecimento do Regulamento", "Pedido de desculpas ao superior"],
    certa: 0,
    explicacao: "São causas de justificação a força maior ou caso fortuito comprovados, o benefício do serviço, da preservação da ordem pública ou do interesse público, a legítima defesa própria ou de outrem e a obediência a ordem superior que não seja manifestamente ilegal.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 34 — questão própria" },
  { pergunta: "No RDPM de São Paulo, a publicação do ato de aplicação da sanção disciplinar:",
    opcoes: ["É só um aviso interno, sem efeito jurídico", "É a divulgação oficial do ato e dá início aos seus efeitos", "Só vale depois de 30 dias"],
    certa: 1,
    explicacao: "A publicação é a divulgação oficial do ato administrativo referente à aplicação da sanção ou à sua justificação, e é ela que dá início aos efeitos do ato. Sem publicação, a sanção não produz efeito.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 39 — questão própria" },
  { pergunta: "No RDPM de São Paulo, a permanência disciplinar pode ser convertida em prestação de serviço extraordinário:",
    opcoes: ["Automaticamente, sem pedido do punido", "A pedido do transgressor, em até 3 dias da publicação da sanção, a juízo motivado da autoridade que puniu, e o pedido afasta o pedido de reconsideração de ato", "Somente por ordem do Governador"],
    certa: 1,
    explicacao: "A conversão é a pedido do transgressor, no prazo de 3 dias da publicação, sem prejuízo da hierarquia e da disciplina. Um dia de serviço extraordinário equivale a um dia de permanência, e pedir a conversão elide a reconsideração de ato.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 18 — questão própria" },
  { pergunta: "No RDPM de São Paulo, a detenção disciplinar:",
    opcoes: ["Pode ser aplicada por qualquer falta leve", "Retém o militar na OPM sem participar de serviço, instrução ou atividade, e só pode ser aplicada na reincidência em transgressão disciplinar de natureza grave", "É cumprida em casa, em regime de folga"],
    certa: 1,
    explicacao: "Detenção não é sanção comum: ela retém o militar na OPM fora de qualquer serviço ou instrução, com perda das vantagens do posto ou graduação nos dias detidos, e só cabe na reincidência em falta grave.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 20 — questão própria" },
  { pergunta: "No RDPM de São Paulo, a reforma administrativa disciplinar pode ser aplicada, mediante processo regular:",
    opcoes: ["A qualquer militar por falta leve, sem processo", "Ao oficial julgado incompatível ou indigno para o oficialato e à praça que se tornar incompatível com a função ou nociva à disciplina, com remuneração proporcional ao tempo de serviço", "Somente ao Governador do Estado"],
    certa: 1,
    explicacao: "Reforma administrativa disciplinar exige processo regular e alcança oficial incompatível ou indigno e praça incompatível com a função ou nociva à disciplina. Quem é reformado assim recebe remuneração proporcional ao tempo de serviço policial-militar.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 22 — questão própria" },
  { pergunta: "No RDPM de São Paulo, a expulsão é aplicada, mediante processo regular:",
    opcoes: ["Ao oficial por qualquer transgressão grave", "À praça que atentar contra a segurança das instituições nacionais ou praticar atos desonrosos ou ofensivos ao decoro profissional", "Ao inativo que usar uniforme em solenidade militar"],
    certa: 1,
    explicacao: "Expulsão é sanção da praça, sempre mediante processo regular, por atentado contra a segurança das instituições nacionais ou ato desonroso ou ofensivo ao decoro profissional. Para o oficial, as sanções exclusórias seguem outras hipóteses.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 24 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o recolhimento disciplinar de transgressor à prisão, sem nota de punição publicada em boletim:",
    opcoes: ["Pode durar até 30 dias, sem fundamentação", "Pode ocorrer havendo indício de autoria de infração penal necessário às investigações ou para preservar a ordem e a disciplina, com decisão fundamentada, comunicação ao Juiz Corregedor e prazo máximo de 5 dias", "É proibido em qualquer hipótese"],
    certa: 1,
    explicacao: "Recolhimento disciplinar é medida excepcional e curta: decisão sempre fundamentada, comunicação ao Juiz Corregedor da polícia judiciária militar e permanência máxima de 5 dias nessa situação.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 26 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o comportamento da praça é classificado como excelente quando:",
    opcoes: ["No período de 10 anos, não lhe tenha sido aplicada qualquer sanção disciplinar", "No período de 2 anos, lhe tenham sido aplicadas até 2 permanências disciplinares", "Ao ser admitida na Polícia Militar"],
    certa: 0,
    explicacao: "Excelente exige 10 anos sem nenhuma sanção disciplinar. Ao ser admitida, a praça começa no comportamento bom, e a classificação também passa por ótimo, regular e mau, conforme as sanções e os prazos do regulamento.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), arts. 54 e 55 — questão própria" },
  { pergunta: "No RDPM de São Paulo, são recompensas policiais-militares:",
    opcoes: ["Dispensa do serviço e licença especial", "Elogio e cancelamento de sanções", "Advertência e repreensão"],
    certa: 1,
    explicacao: "Recompensa é reconhecimento de bons serviços: elogio e cancelamento de sanções. A dispensa do serviço não é recompensa e só cabe por motivo de força maior, a juízo do Comandante da Unidade, até 6 dias por ano.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), arts. 67 a 69 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o cancelamento de sanções disciplinares:",
    opcoes: ["É ato do Comandante Geral, a pedido do interessado, depois de 10 anos de efetivo serviço sem qualquer outra sanção, contados da última pena imposta, e não tem efeito retroativo", "Apaga a sanção desde a data em que ela foi aplicada e obriga a revisar todos os atos dela decorrentes", "É automático depois de 2 anos sem punição"],
    certa: 0,
    explicacao: "Cancelar é retirar os registros das penas dos assentamentos individuais. Exige pedido, bons serviços comprovados e 10 anos de efetivo serviço sem outra sanção desde a última pena, sem efeito retroativo nem revisão dos atos decorrentes.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 70 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o processo regular é:",
    opcoes: ["Sempre o Conselho de Justificação, para oficiais e praças", "Conselho de Justificação para oficiais, Conselho de Disciplina para praças com 10 ou mais anos de serviço e Processo Administrativo Disciplinar para praças com menos de 10 anos", "Processo Administrativo Disciplinar para oficiais e Conselho de Justificação para praças"],
    certa: 1,
    explicacao: "O tipo de processo regular acompanha posto e tempo de serviço: oficial vai ao Conselho de Justificação; praça com 10 anos ou mais, ao Conselho de Disciplina; praça com menos de 10 anos, ao Processo Administrativo Disciplinar.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 71 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o militar submetido a processo regular, havendo possibilidade de prejuízo para a hierarquia, a disciplina ou a apuração do fato:",
    opcoes: ["Deve ser expulso de imediato, antes do julgamento", "Continua obrigatoriamente na mesma função e com o mesmo uniforme", "Será designado para o exercício de outras funções enquanto durar o processo, podendo a autoridade instauradora proibir-lhe o uso do uniforme como medida cautelar"],
    certa: 2,
    explicacao: "Afastar de função e proibir o uniforme são medidas cautelares durante o processo regular, para proteger hierarquia, disciplina e apuração. Não são punição antecipada: a sanção só vem ao final, se for o caso.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 72 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o Conselho de Justificação destina-se a:",
    opcoes: ["Aplicar advertência a praças", "Apurar, na forma da legislação específica, a incapacidade do oficial para permanecer no serviço ativo da Polícia Militar, e também se aplica ao oficial inativo presumivelmente incapaz de permanecer na inatividade", "Julgar crimes militares de oficiais e praças"],
    certa: 1,
    explicacao: "O Conselho de Justificação é o processo regular do oficial e discute a permanência dele no serviço ativo ou, sendo inativo, na inatividade. Crime militar é matéria da Justiça Militar, não do Conselho.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 73 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o Conselho de Disciplina destina-se a:",
    opcoes: ["Declarar a incapacidade moral da praça para permanecer no serviço ativo da Polícia Militar, sendo instaurado por portaria do Comandante da Unidade do acusado ou por ato de autoridade superior, inclusive durante o cumprimento de sanção disciplinar", "Aplicar sanções leves a oficiais", "Conceder recompensas a praças"],
    certa: 0,
    explicacao: "O Conselho de Disciplina é o processo regular da praça com 10 ou mais anos de serviço e o que está em jogo é a permanência dela na Corporação. A instauração pode ocorrer mesmo enquanto ela cumpre sanção disciplinar.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 76 — questão própria" },
  { pergunta: "No RDPM de São Paulo, diante de acusação contra praça, a autoridade que poderia instaurar o Conselho de Disciplina:",
    opcoes: ["É obrigada a instaurar o Conselho em qualquer caso", "Pode, com base na natureza da falta ou na inconsistência dos fatos apontados, considerar desde logo insuficiente a acusação e deixar de instaurar o Conselho, sem prejuízo de novas diligências", "Só pode deixar de instaurar com autorização do acusado"],
    certa: 1,
    explicacao: "Natureza da falta ou inconsistência dos fatos podem levar a autoridade a considerar a acusação insuficiente e não instaurar o Conselho, sem fechar a porta para novas diligências.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 77 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o Conselho de Disciplina é composto por:",
    opcoes: ["3 oficiais da ativa, sendo presidente o mais antigo, no mínimo um capitão, interrogante o que lhe seguir em antiguidade ou precedência funcional, e relator e escrivão o mais moderno", "3 praças da mesma unidade do acusado", "1 oficial e 2 praças"],
    certa: 0,
    explicacao: "São três oficiais da ativa com funções pela antiguidade: presidente no mínimo capitão, interrogante em seguida e o mais moderno como relator e escrivão. O presidente pode nomear subtenente ou sargento como escrivão, sem que ele integre o Conselho.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 78 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o Conselho de Disciplina:",
    opcoes: ["Só pode ser instaurado depois de sentença criminal transitada em julgado", "Pode ser instaurado independentemente da existência ou da instauração de inquérito policial comum ou militar, de processo criminal ou de sentença criminal transitada em julgado", "Depende de autorização do Ministério Público"],
    certa: 1,
    explicacao: "A esfera disciplinar não espera a penal: o Conselho pode começar sem inquérito, sem processo criminal e sem sentença definitiva. Se surgirem indícios de crime, o presidente remete cópia dos autos à autoridade competente.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 79 — questão própria" },
  { pergunta: "No RDPM de São Paulo, se surgirem, depois da portaria do Conselho de Disciplina, elementos de autoria e materialidade de infração disciplinar conexa, em continuidade ou em concurso:",
    opcoes: ["A portaria poderá ser aditada, abrindo-se novos prazos para a defesa", "O processo é arquivado e nada mais pode ser apurado", "A nova infração entra sem qualquer prazo novo para a defesa"],
    certa: 0,
    explicacao: "Fato conexo descoberto depois não fica de fora nem entra de surpresa: a portaria pode ser aditada e novos prazos de defesa são abertos. Havendo concurso ou continuidade, todos os atos censuráveis formam o libelo acusatório.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 80, §§ 2º e 3º — questão própria" },
  { pergunta: "No RDPM de São Paulo, a decisão da autoridade instauradora no Conselho de Disciplina:",
    opcoes: ["É verbal e sem fundamentação", "Será devidamente fundamentada e aposta nos autos, após a apreciação do Conselho, de toda a prova produzida, das razões de defesa e do relatório, no prazo de 15 dias do recebimento", "Cabe ao próprio acusado, em 45 dias"],
    certa: 1,
    explicacao: "Quem instaurou decide de forma fundamentada em 15 dias, depois de apreciar o Conselho, a prova, a defesa e o relatório. Os 45 dias são o prazo do Comandante Geral para a decisão final, no artigo seguinte.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 81 — questão própria" },
  { pergunta: "No RDPM de São Paulo, na decisão do Conselho de Disciplina, a autoridade instauradora:",
    opcoes: ["Considerará a acusação procedente, procedente em parte ou improcedente, propondo ao Comandante Geral, conforme o caso, as sanções administrativas cabíveis, com publicação em boletim", "Aplicará ela mesma a expulsão, sem propor nada ao Comandante Geral", "Decidirá sem publicar a decisão"],
    certa: 0,
    explicacao: "A autoridade instauradora julga a acusação procedente, procedente em parte ou improcedente e propõe ao Comandante Geral as sanções cabíveis. A decisão é publicada em boletim; a decisão final é do Comandante Geral.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 82 — questão própria" },
  { pergunta: "No RDPM de São Paulo, recebidos os autos do Conselho de Disciplina, o Comandante Geral:",
    opcoes: ["Tem 15 dias para decidir, com recurso sempre cabível", "Dentro de 45 dias, fundamentando seu despacho, emitirá a decisão final, da qual não caberá recurso, salvo a hipótese do § 3º do art. 138 da Constituição do Estado", "Não decide, apenas arquiva os autos"],
    certa: 1,
    explicacao: "O prazo de 45 dias é do Comandante Geral para a decisão final fundamentada. Dela não cabe recurso, exceto a hipótese prevista no § 3º do art. 138 da Constituição estadual. Os 15 dias são da autoridade instauradora.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 83 — questão própria" },
  { pergunta: "No RDPM de São Paulo, o Processo Administrativo Disciplinar:",
    opcoes: ["Não tem rito próprio e segue o do Conselho de Justificação", "Seguirá rito próprio, ao qual se aplicam dispositivos do Conselho de Disciplina indicados no Regulamento, e recebido o processo o Comandante Geral emitirá a decisão final", "É decidido pelo comandante da unidade, sem decisão do Comandante Geral"],
    certa: 1,
    explicacao: "O PAD tem rito próprio, aproveitando regras do Conselho de Disciplina previstas no art. 84. Recebido o processo, a decisão final é do Comandante Geral, sem recurso, salvo a hipótese do § 3º do art. 138 da Constituição do Estado.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 84 e parágrafo único — questão própria" },
  { pergunta: "No RDPM de São Paulo, a ação disciplinar da Administração prescreve em:",
    opcoes: ["2 anos, contados da data do cometimento da transgressão disciplinar", "5 anos, contados da data do cometimento da transgressão disciplinar", "10 anos, contados da descoberta da transgressão"],
    certa: 1,
    explicacao: "O prazo geral é de 5 anos da data do fato. Se a transgressão também é crime, a punibilidade prescreve nos prazos da legislação penal, salvo se essa prescrição ocorrer em prazo inferior a 5 anos.",
    fonte: "Lei Complementar SP 893/2001 (RDPM), art. 85, caput e § 1º — questão própria" },

];



const QUESTOES_POR_FAIXA: Record<string, Questao[]> = {
  praca: [
    { pergunta: "Na prova interna para cabo, o foco profissional costuma ser:",
      opcoes: ["Comando de batalhão e gestão estratégica", "Procedimentos de patrulha, abordagem e legislação básica da corporação", "Apenas história militar"],
      certa: 1,
      explicacao: "A seleção para cabo cobra o serviço da rua: patrulhamento, abordagem, documentos e a legislação que rege a praça. Gestão estratégica é tema de oficial superior.",
      fonte: "Editais de concursos internos para cabo" },
    { pergunta: "Soldado que quer ser cabo deve priorizar no estudo:",
      opcoes: ["Português, matemática e conhecimentos profissionais do edital", "Somente educação física", "Direito tributário"],
      certa: 0,
      explicacao: "O padrão das provas internas mistura língua portuguesa e matemática com a parte profissional. É essa combinação que decide a classificação.",
      fonte: "Cadernos oficiais dos concursos internos" },
    { pergunta: "Hierarquia e disciplina, na corporação militar, significam:",
      opcoes: ["Obediência cega a qualquer ordem", "Ordenação da autoridade por posto e graduação, com cumprimento das normas e ordens legais", "Igualdade de comando entre todos"],
      certa: 1,
      explicacao: "Hierarquia ordena a autoridade; disciplina é o cumprimento das normas e das ordens legais. Ordem manifestamente ilegal não se cumpre.",
      fonte: "CF, art. 142; estatutos das polícias militares" },
  ],
  sargento: [
    { pergunta: "Na prova para sargento, além do serviço da rua, ganha peso:",
      opcoes: ["Comando de guarnição, instrução da tropa e fiscalização do serviço", "Apenas digitação", "Contabilidade pública avançada"],
      certa: 0,
      explicacao: "O sargento comanda guarnição, instrui e fiscaliza. A prova cobra essa função de comando imediato e a legislação disciplinar.",
      fonte: "Editais de concursos internos para sargento" },
    { pergunta: "Sargento que constata transgressão de subordinado deve:",
      opcoes: ["Ignorar para manter o clima da guarnição", "Comunicar e registrar pelos canais previstos, sem aplicar punição fora da sua competência", "Punir na hora com detenção"],
      certa: 1,
      explicacao: "Quem constata comunica e registra; a punição cabe à autoridade competente, com contraditório e ampla defesa.",
      fonte: "Regulamentos disciplinares das polícias militares" },
    { pergunta: "Instrução da tropa pelo sargento tem como finalidade principal:",
      opcoes: ["Preencher o horário do quartel", "Manter a guarnição pronta, padronizada e segura no procedimento", "Substituir o curso de formação"],
      certa: 1,
      explicacao: "Instrução contínua padroniza procedimento e reduz erro na rua. Não substitui formação, mantém a prontidão.",
      fonte: "Doutrina de instrução das polícias militares" },
  ],
  oficial: [
    { pergunta: "Na seleção de oficiais, o peso maior costuma estar em:",
      opcoes: ["Gestão, planejamento, legislação e comando de unidade", "Apenas ordem unida", "Somente tiro esportivo"],
      certa: 0,
      explicacao: "Oficial planeja, comanda e responde pela unidade. A prova cobra gestão, direito e conhecimento profissional de comando.",
      fonte: "Editais de cursos de formação e aperfeiçoamento de oficiais" },
    { pergunta: "Responsabilidade do comandante pela tropa inclui:",
      opcoes: ["Só o que ele ordenou por escrito", "Instrução, fiscalização e correção das condutas sob seu comando", "Nenhuma, cada um responde só por si"],
      certa: 1,
      explicacao: "Comando implica instruir, fiscalizar e corrigir. Omissão diante de irregularidade conhecida também gera responsabilidade.",
      fonte: "Estatutos e regulamentos disciplinares militares" },
    { pergunta: "Planejamento de operação policial deve começar por:",
      opcoes: ["Escolha do armamento mais pesado", "Missão, análise de risco, efetivo, meios e regras de engajamento", "Divulgação prévia na imprensa"],
      certa: 1,
      explicacao: "Operação se planeja pela missão e pelo risco, com efetivo, meios e regras claras de uso da força antes da execução.",
      fonte: "Doutrina de planejamento operacional policial" },
  ],
  civil: [
    { pergunta: "Na carreira civil, a progressão costuma depender de:",
      opcoes: ["Tempo, avaliação de desempenho e cursos, conforme a lei da carreira", "Sorteio anual", "Indicação política"],
      certa: 0,
      explicacao: "Polícia Civil, Penal e Federal progridem por classe e padrão, com interstício, avaliação e capacitação definidos em lei própria.",
      fonte: "Leis de carreira das polícias Civil, Penal e Federal" },
    { pergunta: "Para o estudo de progressão na carreira civil, o foco é:",
      opcoes: ["Legislação da carreira, direito aplicado e procedimentos da função", "Ordem unida e continência", "História militar"],
      certa: 0,
      explicacao: "Não há prova de graduação como na PM: o estudo é da lei da carreira e do direito aplicado ao cargo.",
      fonte: "Leis de carreira e editais de capacitação" },
    { pergunta: "Avaliação de desempenho na carreira civil serve para:",
      opcoes: ["Punir sem processo", "Medir o trabalho e fundamentar a progressão, com critérios objetivos", "Substituir o concurso público"],
      certa: 1,
      explicacao: "A avaliação mede desempenho com critérios previstos e fundamenta a progressão. Não é punição nem substitui concurso.",
      fonte: "Leis de carreira das polícias Civil, Penal e Federal" },
  ],
};

function faixaDoPosto(corporacao: string, posto: string): string {
  if (corporacao !== "PM") return "civil";
  if (["Soldado", "Cabo"].includes(posto)) return "praca";
  if (["Terceiro-sargento", "Segundo-sargento", "Primeiro-sargento", "Subtenente"].includes(posto)) return "sargento";
  return "oficial";
}


const QUESTOES_DH: Questao[] = [
  { pergunta: "Abordado algemado e já dominado continua sendo atingido com golpes para 'aprender a respeitar'. A conduta é:",
    opcoes: ["Legítima, porque ele resistiu antes", "Ilegal: cessada a resistência, cessa a justificativa da força", "Permitida se não deixar marca"],
    certa: 1,
    explicacao: "A força só se justifica enquanto necessária para vencer a resistência. Dominado o abordado, golpe vira punição, e punição não é função da abordagem.",
    fonte: "Lei 13.060/2014; CF, art. 5º, III e XLIX" },
  { pergunta: "Uso de algemas é permitido quando houver:",
    opcoes: ["Qualquer prisão, por padrão", "Resistência, receio de fuga ou perigo à integridade de alguém", "Pedido do conduzido"],
    certa: 1,
    explicacao: "Algemas são exceção justificada: resistência, fuga ou perigo, com a justificativa registrada por escrito. Uso padronizado sem motivo é abuso.",
    fonte: "Súmula Vinculante 11 do STF; CPP, art. 292" },
  { pergunta: "Pessoa em surto, desarmada, gritando na rua e sem agredir ninguém. A primeira medida adequada é:",
    opcoes: ["Imobilização imediata com força máxima", "Distância segura, verbalização calma e acionamento de apoio de saúde", "Disparo de advertência para o alto"],
    certa: 1,
    explicacao: "Crise de saúde mental pede contenção verbal, distância e apoio especializado. Força só entra se surgir risco concreto a alguém.",
    fonte: "Lei 13.060/2014; protocolos de uso diferenciado da força" },
  { pergunta: "Abordagem motivada apenas pela cor da pele ou pela roupa da pessoa, sem nenhum fato concreto, é:",
    opcoes: ["Prevenção legítima", "Discriminação e abuso de autoridade", "Permitida em área de risco"],
    certa: 1,
    explicacao: "Abordagem exige fato concreto ligado à conduta. Perfil por cor, roupa ou bairro, sem fato, é discriminação e invalida o que dela decorrer.",
    fonte: "CF, art. 5º, caput e XLI; Lei 13.869/2019" },
  { pergunta: "Vítima de violência doméstica pede ajuda e o agressor fugiu. Cabe à guarnição:",
    opcoes: ["Mandar a vítima procurar a delegacia no dia seguinte", "Proteger a vítima, registrar o fato e orientar sobre medida protetiva", "Mediar um acordo entre o casal no local"],
    certa: 1,
    explicacao: "A lei manda proteção imediata, registro e encaminhamento. Acordo mediado no local expõe a vítima e não substitui a medida protetiva.",
    fonte: "Lei 11.340/2006, arts. 10 a 12" },
  { pergunta: "Adolescente apreendido em ato infracional deve ser:",
    opcoes: ["Levado à delegacia comum e algemado com adultos", "Encaminhado à autoridade competente, com comunicação à família e sem exposição", "Liberado sempre, porque menor não responde por nada"],
    certa: 1,
    explicacao: "Adolescente responde por ato infracional com procedimento próprio, comunicação à família e proteção da imagem. Não se mistura com preso adulto.",
    fonte: "Lei 8.069/1990, arts. 171 a 190" },
  { pergunta: "Filmagem da abordagem por cidadão, de distância segura e sem interferir:",
    opcoes: ["Deve ser proibida e o celular apreendido", "É permitida; a atuação policial é pública e fiscalizável", "Só é permitida com autorização do comandante"],
    certa: 1,
    explicacao: "Registrar atuação pública é direito do cidadão. Apreender o aparelho por isso é abuso, salvo se ele for prova de crime específico.",
    fonte: "CF, art. 5º, IX e XIV; Lei 13.869/2019" },
  { pergunta: "Arma de fogo só deve ser empregada, em regra, quando houver:",
    opcoes: ["Fuga de suspeito desarmado", "Risco iminente de morte ou lesão grave", "Desacato verbal à guarnição"],
    certa: 1,
    explicacao: "Tiro é último recurso, contra ameaça iminente à vida. Fuga sem risco e desacato se resolvem com perseguição, contenção e registro.",
    fonte: "Lei 13.060/2014; princípios básicos da ONU sobre uso da força" },
  { pergunta: "Pessoa conduzida que se queixa de dor e apresenta lesão visível deve:",
    opcoes: ["Ser apresentada direto, sem atendimento, para não atrasar", "Receber atendimento médico e ter a lesão registrada", "Assinar termo abrindo mão do atendimento"],
    certa: 1,
    explicacao: "Integridade do conduzido é dever de quem conduz. Atendimento e registro da lesão protegem a pessoa e a guarnição.",
    fonte: "CF, art. 5º, XLIX; CPP, art. 306" },
  { pergunta: "Confissão obtida mediante sofrimento físico ou mental imposto ao conduzido:",
    opcoes: ["Vale, se ele assinar depois", "É prova ilícita e a conduta pode configurar tortura", "Vale apenas para crimes graves"],
    certa: 1,
    explicacao: "Ninguém pode ser submetido a tortura nem a tratamento desumano ou degradante, e prova obtida por meio ilícito é inadmissível. Confissão assim não sustenta a ocorrência e expõe quem a impôs.",
    fonte: "CF, art. 5º, III e LVI; Lei 9.455/1997 — questão própria" },
  { pergunta: "Pessoa com deficiência chega para registrar ocorrência no batalhão. O atendimento deve ser:",
    opcoes: ["Na ordem comum da fila, sem exceção", "Prioritário, com recursos que garantam atendimento em igualdade de condições", "Somente com acompanhante maior de idade"],
    certa: 1,
    explicacao: "A pessoa com deficiência tem direito a atendimento prioritário em instituições e serviços de atendimento ao público, com recursos humanos e tecnológicos para igualdade de condições.",
    fonte: "Lei 13.146/2015, art. 9º — questão própria" },
  { pergunta: "Pela Constituição, a prática do racismo é crime:",
    opcoes: ["Afiançável e prescritível, como os demais", "Inafiançável e imprescritível, sujeito a reclusão", "Punido só com multa"],
    certa: 1,
    explicacao: "A Constituição trata o racismo com o máximo rigor: crime inafiançável e imprescritível, sujeito à pena de reclusão nos termos da lei.",
    fonte: "CF, art. 5º, XLII — questão própria" },
  { pergunta: "Agressor com medida protetiva de afastamento volta à casa da vítima e descumpre a decisão judicial. Isso é:",
    opcoes: ["Só descumprimento civil, sem crime", "Crime de descumprimento de medida protetiva de urgência", "Crime apenas se agredir de novo"],
    certa: 1,
    explicacao: "Descumprir a decisão que defere medida protetiva é crime próprio, mesmo sem nova agressão. Em flagrante, só o juiz concede fiança.",
    fonte: "Lei 11.340/2006, art. 24-A — questão própria" },
  { pergunta: "Pela Constituição, não haverá penas:",
    opcoes: ["De multa nem de prestação social alternativa", "De morte, salvo guerra declarada, de caráter perpétuo, de trabalhos forçados, de banimento nem cruéis", "De privação de liberdade"],
    certa: 1, explicacao: "A Constituição veda pena de morte, salvo em guerra declarada, perpétua, de trabalhos forçados, de banimento e penas cruéis. Multa, prestação social e prisão continuam permitidas.",
    fonte: "CF, art. 5º, XLVII — questão própria" },
  { pergunta: "Recebido o pedido de medida protetiva de urgência da vítima de violência doméstica, o juiz deve decidir em:",
    opcoes: ["48 horas", "7 dias", "30 dias"],
    certa: 0, explicacao: "O prazo do juiz para conhecer do pedido e decidir sobre as medidas protetivas é de 48 horas. É por isso que o registro e o encaminhamento da guarnição não podem esperar o dia seguinte.",
    fonte: "Lei 11.340/2006, art. 18 — questão própria" },  { pergunta: "Agressor ameaça e agride o filho da ex-companheira para atingi-la e fazê-la sofrer. Essa conduta, incluída na Lei Maria da Penha em 2026, é a violência:",
    opcoes: ["Patrimonial", "Vicária", "Moral"],
    certa: 1,
    explicacao: "A violência vicária é a praticada contra descendentes, familiares ou pessoas da rede de apoio da mulher com a finalidade de atingi-la. Foi incluída entre as formas de violência doméstica e familiar pela Lei 15.384/2026.",
    fonte: "Lei 11.340/2006, art. 7º, com a Lei 15.384/2026 — questão própria" },
  { pergunta: "Pela Constituição, ninguém será submetido a:",
    opcoes: ["Abordagem policial em via pública", "Tortura nem a tratamento desumano ou degradante", "Identificação civil quando a lei a exigir"],
    certa: 1,
    explicacao: "É garantia fundamental expressa: ninguém será submetido a tortura nem a tratamento desumano ou degradante. Abordagem e identificação previstas em lei não violam essa garantia.",
    fonte: "Constituição Federal, art. 5º, III — questão própria" },
  { pergunta: "Os direitos da criança, do adolescente e do jovem devem ser assegurados pela família, pela sociedade e pelo Estado:",
    opcoes: ["Quando houver recursos disponíveis", "Com absoluta prioridade", "Apenas após os 16 anos de idade"],
    certa: 1,
    explicacao: "A Constituição manda assegurar esses direitos com absoluta prioridade, colocando criança, adolescente e jovem a salvo de negligência, discriminação, exploração, violência, crueldade e opressão.",
    fonte: "Constituição Federal, art. 227 — questão própria" },
  { pergunta: "Adolescente só pode ser privado de liberdade:",
    opcoes: ["Por ordem verbal do comandante da guarnição", "Em flagrante de ato infracional ou por ordem escrita e fundamentada da autoridade judiciária competente", "Sempre que for conduzido para averiguação"],
    certa: 1,
    explicacao: "Fora do flagrante de ato infracional, só ordem judicial escrita e fundamentada autoriza privar o adolescente de liberdade. Ele ainda tem direito à identificação dos responsáveis pela apreensão e de ser informado dos seus direitos.",
    fonte: "ECA (Lei 8.069/1990), art. 106 — questão própria" },
  { pergunta: "Se o crime de tortura é cometido por agente público, a pena:",
    opcoes: ["Não muda, porque a função não importa", "Aumenta de um sexto até um terço, e a condenação acarreta perda do cargo, função ou emprego público", "É reduzida, por ser ato de serviço"],
    certa: 1,
    explicacao: "A tortura cometida por agente público tem aumento de um sexto até um terço. A condenação ainda acarreta a perda do cargo, função ou emprego público e a interdição para o exercício pelo dobro do prazo da pena aplicada.",
    fonte: "Lei 9.455/1997, art. 1º, §§ 4º, I, e 5º — questão própria" },
  { pergunta: "Pela Constituição, a prática da tortura, o tráfico ilícito de entorpecentes, o terrorismo e os crimes hediondos são:",
    opcoes: ["Afiancáveis, com graça permitida", "Inafiançáveis e insuscetíveis de graça ou anistia", "Punidos só com multa, se o réu for primário"],
    certa: 1,
    explicacao: "A Constituição manda a lei considerar esses crimes inafiançáveis e insuscetíveis de graça ou anistia, respondendo por eles mandantes, executores e quem, podendo evitá-los, se omitir.",
    fonte: "Constituição Federal, art. 5º, XLIII — questão própria" },
  { pergunta: "Vender ou entregar bebida alcoólica, ainda que de graça, a adolescente de 16 anos é:",
    opcoes: ["Infração administrativa apenas, com multa ao estabelecimento", "Permitido, se houver autorização dos pais", "Crime, com detenção de 2 a 4 anos e multa, se o fato não constituir crime mais grave"],
    certa: 2,
    explicacao: "Vender, fornecer, servir, ministrar ou entregar bebida alcoólica a criança ou adolescente, ainda que gratuitamente, é crime do ECA, com detenção de 2 a 4 anos e multa. Autorização dos pais não afasta o crime.",
    fonte: "ECA (Lei 8.069/1990), art. 243 — questão própria" },
  { pergunta: "Suspeito desarmado foge a pé, sem representar risco imediato a ninguém. Sobre o uso de arma de fogo contra ele, a lei diz que:",
    opcoes: ["É legítimo, para impedir a fuga", "Não é legítimo contra pessoa em fuga desarmada ou que não represente risco imediato de morte ou lesão", "É legítimo se o disparo for nas pernas"],
    certa: 1,
    explicacao: "A lei dos instrumentos de menor potencial ofensivo proíbe o uso de arma de fogo contra pessoa em fuga desarmada ou sem risco imediato, e contra veículo que desrespeite bloqueio, salvo risco de morte ou lesão. Fuga, sozinha, não autoriza tiro, nem nas pernas.",
    fonte: "Lei 13.060/2014, art. 2º, parágrafo único — questão própria" },
  { pergunta: "Guarnição quer entrar em casa sem consentimento do morador, de noite, sem flagrante, desastre ou socorro, só com ordem judicial. Pela Constituição:",
    opcoes: ["Pode entrar, porque a ordem judicial vale a qualquer hora", "Não pode: por determinação judicial, a entrada sem consentimento só é permitida durante o dia", "Pode entrar se houver dois policiais presentes"],
    certa: 1,
    explicacao: "A casa é asilo inviolável: ninguém nela penetra sem consentimento do morador, salvo flagrante delito, desastre, prestação de socorro ou, durante o dia, por determinação judicial. De noite, ordem judicial sozinha não autoriza a entrada.",
    fonte: "Constituição Federal, art. 5º, XI — questão própria" },
  { pergunta: "Ao ser preso, a pessoa tem direito constitucional de:",
    opcoes: ["Ser informada de seus direitos, entre eles o de permanecer calada, com assistência da família e de advogado", "Ficar incomunicável até o fim do inquérito", "Só falar com advogado depois da audiência de custódia"],
    certa: 0,
    explicacao: "O preso será informado de seus direitos, entre os quais o de permanecer calado, sendo-lhe assegurada a assistência da família e de advogado. A prisão e o local onde ele se encontra também devem ser comunicados imediatamente ao juiz e à família ou pessoa indicada.",
    fonte: "Constituição Federal, art. 5º, LXII e LXIII — questão própria" },
  { pergunta: "Pela Constituição, aos presos é assegurado:",
    opcoes: ["Apenas o direito de receber visita", "O respeito à integridade física e moral", "Nenhum direito durante a custódia"],
    certa: 1,
    explicacao: "A Constituição assegura aos presos o respeito à integridade física e moral. Custódia não autoriza agressão, humilhação ou tratamento degradante, e a guarnição responde pelo que fizer com quem está sob sua guarda.",
    fonte: "Constituição Federal, art. 5º, XLIX — questão própria" },
  { pergunta: "Verificada a ilegalidade de uma prisão, a Constituição determina que ela:",
    opcoes: ["Seja mantida até o fim do inquérito", "Seja imediatamente relaxada pela autoridade judiciária", "Seja convertida automaticamente em prisão preventiva"],
    certa: 1,
    explicacao: "Prisão ilegal é imediatamente relaxada pelo juiz. Por isso o relatório precisa deixar claros o flagrante, a ordem judicial ou a transgressão militar que fundamenta a prisão: sem fundamento, a prisão cai e quem prendeu responde.",
    fonte: "Constituição Federal, art. 5º, LXV — questão própria" },
  { pergunta: "Pela Constituição, são invioláveis:",
    opcoes: ["A intimidade, a vida privada, a honra e a imagem das pessoas, com direito a indenização pelo dano material ou moral da violação", "Apenas a imagem de autoridade pública", "Somente a vida privada de quem não foi abordado"],
    certa: 0,
    explicacao: "Expor abordado, vítima ou conduzido à humilhação, divulgar imagem sem necessidade ou vazar dado pessoal viola intimidade, honra e imagem e gera dever de indenizar, além de responsabilidade do agente.",
    fonte: "Constituição Federal, art. 5º, X — questão própria" },
  { pergunta: "Pela Constituição, ninguém será privado da liberdade ou de seus bens:",
    opcoes: ["Sem ordem verbal do superior", "Sem o devido processo legal", "Antes de confessar o fato"],
    certa: 1,
    explicacao: "Liberdade e bens só se restringem pelo devido processo legal. É a garantia que impede punição, apreensão ou prisão fora das hipóteses e dos procedimentos previstos em lei.",
    fonte: "Constituição Federal, art. 5º, LIV — questão própria" },
  { pergunta: "Prova obtida por meio ilícito, pela Constituição:",
    opcoes: ["Vale se confirmar a culpa", "É inadmissível no processo", "Vale apenas no inquérito policial"],
    certa: 1,
    explicacao: "Prova ilícita não entra no processo, mesmo que mostre o fato. Busca ilegal, confissão forçada ou interceptação sem autorização contaminam a prova e podem derrubar a ocorrência inteira.",
    fonte: "Constituição Federal, art. 5º, LVI — questão própria" },
  { pergunta: "Pela Constituição, é inviolável o sigilo da correspondência e das comunicações telegráficas, de dados e das comunicações telefônicas, salvo, neste último caso:",
    opcoes: ["Por ordem do superior hierárquico da guarnição", "Por ordem judicial, nas hipóteses e na forma que a lei estabelecer para fins de investigação criminal ou instrução processual penal", "Quando a pessoa abordada parecer suspeita"],
    certa: 1,
    explicacao: "Interceptação telefônica só com ordem judicial e nas hipóteses da lei, para investigação criminal ou instrução processual penal. Sem isso, a prova é ilícita e o agente responde pelo abuso.",
    fonte: "Constituição Federal, art. 5º, XII — questão própria" },
  { pergunta: "Pela Constituição, todos podem reunir-se pacificamente, sem armas, em locais abertos ao público, desde que:",
    opcoes: ["Tenham autorização prévia da Polícia Militar", "Não frustrem outra reunião anteriormente convocada para o mesmo local, sendo apenas exigido prévio aviso à autoridade competente", "Sejam no máximo 50 pessoas"],
    certa: 1,
    explicacao: "Reunião pacífica e sem armas não depende de autorização: exige só prévio aviso à autoridade competente e não pode frustrar outra reunião já convocada para o mesmo local. A atuação policial protege o direito e contém o excesso, não impede a reunião lícita.",
    fonte: "Constituição Federal, art. 5º, XVI — questão própria" },
  { pergunta: "Pela Constituição, sobre a liberdade de associação, é correto afirmar que:",
    opcoes: ["Toda associação depende de autorização do Estado para ser criada", "É plena a liberdade de associação para fins lícitos, vedada a de caráter paramilitar, e ninguém pode ser compelido a associar-se ou a permanecer associado", "Associação pode ser dissolvida por ordem da autoridade policial"],
    certa: 1,
    explicacao: "Associação para fim lícito é livre e a criação independe de autorização, sem interferência estatal no funcionamento. Só decisão judicial dissolve compulsoriamente, com trânsito em julgado, ou suspende as atividades.",
    fonte: "Constituição Federal, art. 5º, XVII a XX — questão própria" },
  { pergunta: "Pela Constituição, o direito de propriedade:",
    opcoes: ["É garantido, mas a propriedade deve atender à sua função social", "É absoluto e não admite nenhuma limitação", "Só existe para imóvel rural trabalhado pela família"],
    certa: 0,
    explicacao: "A Constituição garante a propriedade e, ao mesmo tempo, exige que ela atenda à sua função social. Desapropriação por necessidade ou utilidade pública, ou por interesse social, exige justa e prévia indenização em dinheiro, ressalvados os casos previstos na própria Constituição.",
    fonte: "Constituição Federal, art. 5º, XXII a XXIV — questão própria" },
  { pergunta: "Em enchente com iminente perigo público, a autoridade competente usa o barco de um morador para resgatar famílias e o barco volta danificado. Pela Constituição:",
    opcoes: ["O morador não tem direito a nada, porque o uso foi em emergência", "O uso só seria válido com desapropriação prévia do barco", "O uso é permitido, assegurada ao proprietário indenização ulterior pelo dano"],
    certa: 2,
    explicacao: "No iminente perigo público, a autoridade competente pode usar propriedade particular sem desapropriar. Se houver dano, o proprietário tem direito a indenização depois, e é importante registrar no relatório o uso, o dono e o estado do bem.",
    fonte: "Constituição Federal, art. 5º, XXV — questão própria" },
  { pergunta: "Pela Constituição, a pequena propriedade rural, assim definida em lei e trabalhada pela família:",
    opcoes: ["Pode ser penhorada livremente para qualquer débito", "Não será objeto de penhora para pagamento de débitos decorrentes de sua atividade produtiva, cabendo à lei dispor sobre os meios de financiar o seu desenvolvimento", "Só pode ser vendida para o Estado"],
    certa: 1,
    explicacao: "A proteção é específica: pequena propriedade rural trabalhada pela família não responde com penhora pelos débitos da própria atividade produtiva. Não é imunidade geral para qualquer dívida, e a lei deve cuidar do financiamento do seu desenvolvimento.",
    fonte: "Constituição Federal, art. 5º, XXVI — questão própria" },
  { pergunta: "Pela Constituição, sobre os direitos do autor de uma obra:",
    opcoes: ["Aos autores pertence o direito exclusivo de utilização, publicação ou reprodução de suas obras, transmissível aos herdeiros pelo tempo que a lei fixar", "Qualquer pessoa pode reproduzir a obra, desde que cite o autor", "O direito do autor acaba com a primeira publicação"],
    certa: 0,
    explicacao: "Utilizar, publicar ou reproduzir a obra é direito exclusivo do autor, e esse direito passa aos herdeiros pelo prazo que a lei fixar. Citar a fonte não substitui a autorização quando ela é exigida.",
    fonte: "Constituição Federal, art. 5º, XXVII — questão própria" },
  { pergunta: "Pela Constituição, são assegurados, nos termos da lei:",
    opcoes: ["A proteção às participações individuais em obras coletivas e à reprodução da imagem e voz humanas, inclusive nas atividades desportivas, e o direito de fiscalização do aproveitamento econômico das obras pelos criadores, intérpretes e suas representações sindicais e associativas", "O uso livre da imagem de qualquer pessoa em propaganda", "A reprodução de obra coletiva sem pagar quem participou dela"],
    certa: 0,
    explicacao: "Participação em obra coletiva, imagem e voz humanas têm proteção constitucional, e criador e intérprete podem fiscalizar o aproveitamento econômico da obra. Usar imagem de pessoa em divulgação exige observar essa proteção e a lei.",
    fonte: "Constituição Federal, art. 5º, XXVIII — questão própria" },
  { pergunta: "Pela Constituição, sobre inventos industriais, marcas e nomes de empresas:",
    opcoes: ["Qualquer pessoa pode usar marca alheia livremente", "A lei assegurará aos autores de inventos industriais privilégio temporário para sua utilização, bem como proteção às criações industriais, à propriedade das marcas, aos nomes de empresas e a outros signos distintivos, tendo em vista o interesse social e o desenvolvimento tecnológico e econômico do País", "Inventos industriais não têm proteção legal"],
    certa: 1,
    explicacao: "O privilégio do inventor é temporário e a proteção de marca, nome de empresa e outros signos distintivos é assegurada pela lei, sempre olhando o interesse social e o desenvolvimento tecnológico e econômico do País.",
    fonte: "Constituição Federal, art. 5º, XXIX — questão própria" },
  { pergunta: "Pela Constituição, sobre a herança:",
    opcoes: ["É garantido o direito de herança", "Herança só existe se houver testamento", "O Estado fica com todos os bens de quem morre sem testamento, mesmo havendo filhos"],
    certa: 0,
    explicacao: "O direito de herança é garantia constitucional expressa. Testamento é uma das formas de dispor dos bens, mas a sucessão também ocorre na forma da lei quando não há testamento.",
    fonte: "Constituição Federal, art. 5º, XXX — questão própria" },
  { pergunta: "Estrangeiro morre deixando bens no Brasil, cônjuge e filhos brasileiros. Pela Constituição, a sucessão desses bens:",
    opcoes: ["É sempre regulada pela lei do país de origem do estrangeiro", "Será regulada pela lei brasileira em benefício do cônjuge ou dos filhos brasileiros, sempre que não lhes seja mais favorável a lei pessoal do falecido", "Faz os bens passarem automaticamente ao Estado brasileiro"],
    certa: 1,
    explicacao: "A regra protege cônjuge e filhos brasileiros: aplica-se a lei brasileira, salvo se a lei pessoal do falecido for mais favorável a eles.",
    fonte: "Constituição Federal, art. 5º, XXXI — questão própria" },
  { pergunta: "Pela Constituição, quanto ao consumidor:",
    opcoes: ["O Estado promoverá, na forma da lei, a defesa do consumidor", "A defesa do consumidor é assunto só das empresas", "Consumidor não tem proteção constitucional"],
    certa: 0,
    explicacao: "A defesa do consumidor é dever do Estado na forma da lei, e é dessa previsão que nasce a legislação de proteção ao consumidor aplicada também no atendimento ao público.",
    fonte: "Constituição Federal, art. 5º, XXXII — questão própria" },
  { pergunta: "Pela Constituição, quanto a informações de órgãos públicos:",
    opcoes: ["Ninguém tem direito a informação de órgão público", "Todos têm direito a receber dos órgãos públicos informações de seu interesse particular, ou de interesse coletivo ou geral, prestadas no prazo da lei, sob pena de responsabilidade, ressalvadas as de sigilo imprescindível à segurança da sociedade e do Estado", "Informação pública só é entregue mediante pagamento de taxa alta"],
    certa: 1,
    explicacao: "O direito de informação alcança o interesse particular e o coletivo ou geral, com prazo legal e responsabilidade pela recusa indevida. A exceção é o sigilo imprescindível à segurança da sociedade e do Estado.",
    fonte: "Constituição Federal, art. 5º, XXXIII — questão própria" },
  { pergunta: "Pela Constituição, são assegurados a todos, independentemente do pagamento de taxas:",
    opcoes: ["O direito de petição aos Poderes Públicos em defesa de direitos ou contra ilegalidade ou abuso de poder, e a obtenção de certidões em repartições públicas, para defesa de direitos e esclarecimento de situações de interesse pessoal", "Apenas o direito de petição, sempre com taxa", "Somente certidões para quem comprovar renda"],
    certa: 0,
    explicacao: "Petição contra ilegalidade ou abuso de poder e certidão para defesa de direitos e esclarecimento pessoal são gratuitas por garantia constitucional. Cobrar taxa por esses dois pedidos fere o inciso.",
    fonte: "Constituição Federal, art. 5º, XXXIV — questão própria" },
  { pergunta: "Pela Constituição, sobre lesão ou ameaça a direito:",
    opcoes: ["A lei pode excluir da apreciação do Poder Judiciário qualquer lesão a direito", "A lei não excluirá da apreciação do Poder Judiciário lesão ou ameaça a direito", "Só lesão já consumada pode ir ao Poder Judiciário, ameaça nunca"],
    certa: 1,
    explicacao: "É a garantia de acesso ao Judiciário: lesão e também ameaça a direito podem ser levadas ao juiz, e lei nenhuma pode fechar essa porta. Por isso ato administrativo ilegal pode ser questionado em juízo.",
    fonte: "Constituição Federal, art. 5º, XXXV — questão própria" },
  { pergunta: "Pela Constituição, a lei nova:",
    opcoes: ["Pode prejudicar direito adquirido, ato jurídico perfeito e coisa julgada", "Não prejudicará o direito adquirido, o ato jurídico perfeito e a coisa julgada", "Só protege a coisa julgada, nunca o direito adquirido"],
    certa: 1,
    explicacao: "É a proteção da segurança jurídica: direito adquirido, ato jurídico perfeito e coisa julgada não são atingidos por lei posterior. Mudança de regra vale para o futuro, sem desfazer o que já se consolidou.",
    fonte: "Constituição Federal, art. 5º, XXXVI — questão própria" },
  { pergunta: "Pela Constituição, quanto a juízo ou tribunal de exceção:",
    opcoes: ["É permitido criar tribunal só para julgar um caso determinado", "Não haverá juízo ou tribunal de exceção", "Tribunal de exceção só é proibido em tempo de paz"],
    certa: 1,
    explicacao: "Ninguém é julgado por órgão criado para o seu caso. O julgamento cabe ao juiz natural, previsto antes do fato, e não a juízo ou tribunal de exceção.",
    fonte: "Constituição Federal, art. 5º, XXXVII — questão própria" },
  { pergunta: "Pela Constituição, a instituição do júri é reconhecida, assegurados, entre outros:",
    opcoes: ["O sigilo das votações, a soberania dos veredictos e a competência para o julgamento dos crimes dolosos contra a vida", "O julgamento de todos os crimes, dolosos ou culposos", "A publicidade do voto de cada jurado"],
    certa: 0,
    explicacao: "O júri julga os crimes dolosos contra a vida, com plenitude de defesa, sigilo das votações e soberania dos veredictos. Voto de jurado não é público.",
    fonte: "Constituição Federal, art. 5º, XXXVIII — questão própria" },
  { pergunta: "Pela Constituição, sobre crime e pena:",
    opcoes: ["Pode haver crime definido por lei posterior ao fato, se a conduta for grave", "Não há crime sem lei anterior que o defina, nem pena sem prévia cominação legal", "A pena pode ser criada pelo juiz no caso concreto, sem lei prévia"],
    certa: 1,
    explicacao: "É o princípio da legalidade penal: a conduta só é crime se lei anterior a define, e a pena só existe se já cominada em lei. Ninguém é surpreendido por crime ou pena criados depois do fato.",
    fonte: "Constituição Federal, art. 5º, XXXIX — questão própria" },

];

const QUESTOES_RELATORIO: Questao[] = [
  { pergunta: "No relatório, o correto é escrever:",
    opcoes: ["'O elemento era claramente culpado'", "'Às 21h40, na Rua X, foi abordado Fulano, com quem foi encontrado...'", "'A guarnição fez o que tinha que fazer'"],
    certa: 1,
    explicacao: "Relatório registra fato com hora, local, pessoa e achado. Opinião sobre culpa e frase vaga não sustentam a ocorrência depois.",
    fonte: "CPP, art. 6º; técnica de redação de ocorrência" },
  { pergunta: "Objeto apreendido deve constar no relatório com:",
    opcoes: ["Apenas 'material apreendido'", "Descrição, quantidade, local onde estava e destino dado", "Somente o valor estimado"],
    certa: 1,
    explicacao: "Descrição completa e destino do objeto mantêm a cadeia de custódia e evitam dúvida sobre o que foi realmente apreendido.",
    fonte: "CPP, arts. 6º, II, e 158-A a 158-F" },
  { pergunta: "Testemunha presente na ocorrência deve ser:",
    opcoes: ["Ignorada para não atrasar", "Identificada no relatório, com contato quando possível", "Citada só pelo apelido"],
    certa: 1,
    explicacao: "Testemunha identificada sustenta o fato depois. Sem nome e contato, ela some e a ocorrência fica só na palavra da guarnição.",
    fonte: "CPP, art. 6º, III" },
  { pergunta: "Uso de força durante a abordagem, no relatório:",
    opcoes: ["Não se menciona, para evitar problema", "Descreve-se o que foi usado, por quê e o resultado, incluindo atendimento médico", "Escreve-se apenas 'resistiu'"],
    certa: 1,
    explicacao: "Força registrada com motivo e resultado é o que separa atuação legítima de abuso na leitura de quem julga depois.",
    fonte: "Lei 13.060/2014; Lei 13.869/2019" },
  { pergunta: "Horário no relatório deve ser:",
    opcoes: ["Aproximado, 'por volta da noite'", "Preciso, com hora do fato, da abordagem e da apresentação", "Só a data"],
    certa: 1,
    explicacao: "Hora precisa amarra a sequência dos fatos e confere com câmera, rádio e registro da delegacia. Hora vaga gera contradição.",
    fonte: "Técnica de redação de ocorrência; CPP, art. 6º" },
  { pergunta: "Declaração do conduzido no relatório deve vir:",
    opcoes: ["Resumida com as palavras do policial, como se fosse dele", "Registrada como declaração dele, separada do que a guarnição viu", "Omitida sempre"],
    certa: 1,
    explicacao: "Separar o que foi visto do que foi dito mantém a credibilidade do documento. Misturar os dois contamina os dois.",
    fonte: "CPP, arts. 6º, V, e 185" },
  { pergunta: "Local da ocorrência deve ser descrito com:",
    opcoes: ["'Na área do batalhão'", "Rua, número ou referência, bairro e ponto exato do fato", "Apenas a cidade"],
    certa: 1,
    explicacao: "Local exato permite conferir câmera, testemunha e competência. Referência genérica enfraquece a ocorrência inteira.",
    fonte: "CPP, art. 6º, I" },
  { pergunta: "Ao final do relatório, a providência adotada deve constar como:",
    opcoes: ["'Providências de praxe'", "Destino de cada pessoa e objeto: delegacia, hospital, liberação e motivo", "Nada, quem decide é o delegado"],
    certa: 1,
    explicacao: "O relatório fecha o ciclo: quem foi para onde e por quê. 'Providências de praxe' não informa nada a quem lê depois.",
    fonte: "CPP, art. 6º; técnica de redação de ocorrência" },
  { pergunta: "Erro percebido depois de assinar o relatório deve ser:",
    opcoes: ["Rasurado no papel", "Corrigido por aditamento, sem apagar o original", "Ignorado se for pequeno"],
    certa: 1,
    explicacao: "Documento oficial não se rasura. Corrige-se por aditamento datado e assinado, preservando o que foi escrito antes.",
    fonte: "Princípios do ato administrativo; CPP, art. 6º" },
  { pergunta: "Vestígio coletado na ocorrência deve ser:",
    opcoes: ["Guardado solto no bolso da farda até a delegacia", "Acondicionado em recipiente lacrado e identificado, registrando quem coletou e o destino", "Entregue à vítima para guardar"],
    certa: 1,
    explicacao: "A cadeia de custódia exige acondicionamento em recipiente selado com lacre e identificação. É isso que prova, depois, que o vestígio examinado é o mesmo coletado no local.",
    fonte: "CPP, arts. 158-A a 158-D — questão própria" },
  { pergunta: "Foto e vídeo feitos pela guarnição na ocorrência devem ser:",
    opcoes: ["Editados para destacar o principal antes de juntar", "Preservados no original, registrando quem fez, quando e o destino do arquivo", "Apagados do aparelho depois de mostrar ao comandante"],
    certa: 1,
    explicacao: "Arquivo editado perde valor de prova. O original preservado, com autor, hora e destino registrados, mantém a cadeia de custódia do vestígio digital.",
    fonte: "CPP, arts. 158-A a 158-F — questão própria" },
  { pergunta: "Substância apreendida com aparência de droga: no relatório, o correto é:",
    opcoes: ["Afirmar a natureza e o peso exato pelo olhar", "Descrever invólucros, quantidade aparente e onde estava, sem afirmar natureza nem peso antes da perícia", "Omitir a apreensão até sair o laudo"],
    certa: 1,
    explicacao: "Quem afirma natureza e peso é a perícia. O relatório descreve o que foi visto e apreendido; concluir além disso cria contradição com o laudo depois.",
    fonte: "CPP, arts. 6º, II, e 158-A a 158-F — questão própria" },
  { pergunta: "Adolescente apreendido por ato infracional: na divulgação da ocorrência, é vedado:",
    opcoes: ["Registrar o fato no relatório interno", "Identificar o adolescente por nome, foto, apelido ou iniciais", "Comunicar a família"],
    certa: 1,
    explicacao: "É vedada a divulgação de ato policial que diga respeito a adolescente a quem se atribua ato infracional, e nenhuma notícia pode identificá-lo, nem pelas iniciais.",
    fonte: "Lei 8.069/1990, art. 143 — questão própria" },
  { pergunta: "Infração que deixou vestígios e o conduzido confessou tudo. Sobre o exame de corpo de delito, o correto é:",
    opcoes: ["A confissão dispensa o exame", "O exame é indispensável e a confissão não o supre", "O exame só é necessário se ele voltar atrás"],
    certa: 1, explicacao: "Quando a infração deixa vestígios, o exame de corpo de delito, direto ou indireto, é indispensável. Confissão, sozinha, não substitui a perícia.",
    fonte: "CPP, art. 158 — questão própria" },
  { pergunta: "Na cadeia de custódia, a primeira etapa do rastreamento do vestígio é:",
    opcoes: ["O descarte", "O reconhecimento, distinguir o elemento como de potencial interesse para a prova pericial", "O armazenamento na central de custódia"],
    certa: 1, explicacao: "A cadeia começa no reconhecimento do vestígio e segue por isolamento, fixação, coleta, acondicionamento, transporte, recebimento, processamento e armazenamento, até o descarte. Registrar cada passo é o que mantém a prova de pé.",
    fonte: "CPP, art. 158-B, I — questão própria" },  { pergunta: "Na cadeia de custódia, o acondicionamento do vestígio coletado deve ser:",
    opcoes: ["Junto com os demais vestígios, num mesmo saco", "Individualizado, conforme as características do material, com anotação de data, hora e nome de quem coletou e acondicionou", "Feito só quando o vestígio chegar ao laboratório"],
    certa: 1,
    explicacao: "Cada vestígio é embalado de forma individualizada, de acordo com suas características físicas, químicas e biológicas, anotando data, hora e nome de quem fez a coleta e o acondicionamento. O recipiente é selado com lacre numerado.",
    fonte: "CPP, arts. 158-B, V, e 158-D — questão própria" },
  { pergunta: "Apresentado o preso em flagrante à autoridade competente, a ordem legal das oitivas no auto é:",
    opcoes: ["Conduzido, testemunhas e condutor", "Condutor, testemunhas que o acompanharem e interrogatório do acusado", "Testemunhas, acusado e, por último, o condutor"],
    certa: 1,
    explicacao: "A autoridade ouve primeiro o condutor, colhe sua assinatura e lhe entrega cópia do termo e recibo de entrega do preso. Depois ouve as testemunhas e interroga o acusado, lavrando ao final o auto.",
    fonte: "CPP, art. 304 — questão própria" },
  { pergunta: "A nota de culpa, entregue ao preso mediante recibo em até 24 horas da prisão, deve conter:",
    opcoes: ["A sentença prevista para o crime", "O motivo da prisão, o nome do condutor e os das testemunhas", "Apenas o número do inquérito"],
    certa: 1,
    explicacao: "A nota de culpa é assinada pela autoridade e informa o motivo da prisão, o nome do condutor e os das testemunhas. No mesmo prazo de 24 horas, o auto vai ao juiz competente.",
    fonte: "CPP, art. 306, §§ 1º e 2º — questão própria" },
  { pergunta: "Na cadeia de custódia, vestígio é:",
    opcoes: ["Só a arma ou o objeto apreendido com o conduzido", "Todo objeto ou material bruto, visível ou latente, constatado ou recolhido, que se relaciona à infração penal", "Apenas o material que o perito decide examinar"],
    certa: 1,
    explicacao: "A definição é ampla: qualquer objeto ou material bruto, visível ou latente, constatado ou recolhido, ligado à infração penal. Quem reconhece um elemento de potencial interesse pericial fica responsável por preservá-lo.",
    fonte: "CPP, art. 158-A, §§ 2º e 3º — questão própria" },
  { pergunta: "Na falta de perito oficial, o exame de corpo de delito e as outras perícias são realizados por:",
    opcoes: ["Um único policial da guarnição, sem exigência de formação", "Duas pessoas idôneas, com diploma de curso superior, preferencialmente na área específica do exame", "Qualquer testemunha presente no local"],
    certa: 1,
    explicacao: "A regra é perito oficial com diploma de curso superior. Na falta dele, são duas pessoas idôneas com curso superior, de preferência na área do exame e com habilitação técnica relacionada à natureza dele.",
    fonte: "CPP, art. 159, caput e § 1º — questão própria" },
  { pergunta: "O laudo pericial deve ser elaborado no prazo máximo de:",
    opcoes: ["10 dias, prorrogável em casos excepcionais a requerimento dos peritos", "30 dias, sem prorrogação", "24 horas, sempre"],
    certa: 0,
    explicacao: "Os peritos descrevem minuciosamente o que examinaram e respondem aos quesitos no laudo, elaborado em até 10 dias. Só em casos excepcionais o prazo é prorrogado, a requerimento dos próprios peritos.",
    fonte: "CPP, art. 160, parágrafo único — questão própria" },
  { pergunta: "Os vestígios da infração desapareceram e o exame de corpo de delito ficou impossível. Nesse caso:",
    opcoes: ["A confissão do acusado supre o exame", "A prova testemunhal pode suprir a falta do exame", "O fato não pode mais ser apurado"],
    certa: 1,
    explicacao: "Quando a infração deixa vestígios, o exame de corpo de delito é indispensável e a confissão não o supre. Só se os vestígios desaparecerem é que a prova testemunhal pode suprir a falta do exame, e é por isso que preservar o local e registrar tudo no relatório importa tanto.",
    fonte: "CPP, arts. 158 e 167 — questão própria" },
  { pergunta: "Sobre o laudo pericial, o juiz:",
    opcoes: ["É obrigado a seguir a conclusão dos peritos", "Não fica adstrito ao laudo, podendo aceitá-lo ou rejeitá-lo, no todo ou em parte", "Só pode rejeitar o laudo se houver outro laudo contrário"],
    certa: 1,
    explicacao: "O laudo é prova técnica importante, mas não vincula o juiz, que pode aceitá-lo ou rejeitá-lo no todo ou em parte, fundamentando a decisão. Relatório bem feito e vestígio bem preservado são o que dão força ao laudo.",
    fonte: "CPP, art. 182 — questão própria" },
  { pergunta: "Chegando ao local de um crime que deixou vestígios, antes da chegada dos peritos, a providência correta é:",
    opcoes: ["Mexer nos objetos para fotografar melhor e depois recolocar no lugar", "Preservar o local para que não se altere o estado das coisas até a chegada dos peritos, registrando no relatório o que foi feito", "Limpar o local para liberar a via o quanto antes"],
    certa: 1,
    explicacao: "Para o exame do local da infração, a autoridade providencia imediatamente para que não se altere o estado das coisas até a chegada dos peritos. Se algo for alterado, os peritos registram as alterações no laudo e discutem as consequências, por isso o relatório deve dizer exatamente o que a guarnição tocou e por quê.",
    fonte: "CPP, art. 169 — questão própria" },
  { pergunta: "No reconhecimento de pessoa, o procedimento correto do CPP é:",
    opcoes: ["Mostrar só o suspeito à vítima e perguntar se foi ele", "A pessoa que vai reconhecer descreve antes quem deve ser reconhecido, e o suspeito é colocado, se possível, ao lado de outras pessoas semelhantes, lavrando-se auto pormenorizado", "Mandar foto do suspeito pelo celular da vítima, sem registrar nada"],
    certa: 1,
    explicacao: "O CPP manda a descrição prévia, a colocação do suspeito ao lado de pessoas semelhantes, se possível, e auto pormenorizado assinado pela autoridade, por quem reconheceu e por duas testemunhas presenciais. Reconhecimento mal feito pode ser invalidado e derrubar a prova.",
    fonte: "CPP, art. 226 — questão própria" },
  { pergunta: "A busca pessoal, pelo CPP, independe de mandado quando:",
    opcoes: ["A guarnição quiser revistar qualquer pessoa na rua", "Houver prisão, fundada suspeita de posse de arma proibida ou de objetos ou papéis que constituam corpo de delito, ou a medida for determinada no curso de busca domiciliar", "A pessoa estiver em local conhecido por ocorrências"],
    certa: 1,
    explicacao: "Sem mandado, a busca pessoal exige prisão, fundada suspeita concreta de arma proibida ou corpo de delito, ou determinação no curso de busca domiciliar. No relatório, descreva os elementos objetivos da suspeita, nunca só intuição ou aparência da pessoa.",
    fonte: "CPP, art. 244 — questão própria" },
  { pergunta: "O mandado de busca e apreensão, pelo CPP, deve:",
    opcoes: ["Ser verbal, bastando a ordem do superior", "Indicar precisamente a casa ou o compartimento, mencionar o motivo e os fins da diligência e ser subscrito pelo escrivão e assinado pela autoridade que o fizer expedir", "Valer para qualquer endereço do investigado"],
    certa: 1,
    explicacao: "Mandado de busca tem endereço certo, motivo e fins declarados, assinatura do escrivão e da autoridade. Conferir esses dados antes de cumprir e registrar no relatório o que foi encontrado e apreendido protege a diligência de nulidade.",
    fonte: "CPP, art. 243 — questão própria" },
  { pergunta: "Ao tomar conhecimento de infração penal, a primeira providência da autoridade policial no local é:",
    opcoes: ["Liberar o local para o trânsito voltar ao normal", "Dirigir-se ao local e providenciar para que não se alterem o estado e a conservação das coisas até a chegada dos peritos criminais", "Recolher todos os objetos antes de qualquer registro"],
    certa: 1,
    explicacao: "Preservar o local até a perícia protege vestígios e a cadeia de custódia. Objeto com relação ao fato só se apreende depois de liberado pelos peritos, e tudo isso deve constar do relatório.",
    fonte: "CPP, art. 6º, I e II — questão própria" },
  { pergunta: "A busca domiciliar, pelo CPP, procede-se quando fundadas razões a autorizarem, para, entre outros fins:",
    opcoes: ["Qualquer averiguação de rotina no bairro", "Prender criminosos, apreender coisas obtidas por meios criminosos, armas e munições e descobrir objetos necessários à prova da infração ou à defesa do réu", "Conferir documentos de todos os moradores da rua"],
    certa: 1,
    explicacao: "Busca domiciliar exige fundadas razões e finalidade prevista em lei, como prender, apreender arma, instrumento ou objeto necessário à prova. Sem isso, a diligência é ilegal e a prova cai.",
    fonte: "CPP, art. 240, § 1º — questão própria" },
  { pergunta: "O cumprimento de mandado de busca domiciliar, pelo CPP, deve ser:",
    opcoes: ["À noite, para surpreender o morador, sem mostrar o mandado", "De dia, salvo consentimento do morador para a noite, mostrando e lendo o mandado ao morador ou a quem o represente antes de entrar e intimando-o a abrir a porta", "Sem leitura do mandado, bastando a presença da guarnição"],
    certa: 1,
    explicacao: "Busca domiciliar é de dia; à noite, só com consentimento do morador. Antes de entrar, mostra-se e lê-se o mandado e intima-se a abrir a porta. Registrar horário, leitura e quem acompanhou protege a diligência.",
    fonte: "CPP, art. 245 — questão própria" },
  { pergunta: "Na busca pessoal em mulher, pelo CPP, a regra é que ela seja feita:",
    opcoes: ["Por qualquer policial da guarnição, sem cuidado especial", "Por outra mulher, se isso não importar retardamento ou prejuízo da diligência", "Somente na delegacia, nunca na rua"],
    certa: 1,
    explicacao: "Busca em mulher deve ser feita por outra mulher, salvo se isso retardar ou prejudicar a diligência. Registrar no relatório quem fez a busca e por quê protege a ocorrência e a pessoa abordada.",
    fonte: "CPP, art. 249 — questão própria" },
  { pergunta: "No interrogatório, o acusado que exerce o direito de permanecer em silêncio:",
    opcoes: ["Confessa tacitamente o crime", "Não tem o silêncio importando confissão, nem podendo ele ser interpretado em prejuízo da defesa", "Perde o direito de apresentar sua versão depois"],
    certa: 1,
    explicacao: "Silêncio é direito constitucional e processual: não é confissão e não pode ser usado contra a defesa. No relatório, registre que o direito foi informado e se a pessoa quis ou não falar, sem pressionar por declaração.",
    fonte: "CPP, art. 186 e parágrafo único — questão própria" },
  { pergunta: "Ao tomar conhecimento de infração penal, entre as providências da autoridade policial está:",
    opcoes: ["Ordenar a identificação do indiciado pelo processo datiloscópico, se possível, e fazer juntar aos autos sua folha de antecedentes", "Divulgar foto e nome do indiciado para a imprensa antes de qualquer apuração", "Arquivar o caso se o indiciado não tiver antecedentes"],
    certa: 0,
    explicacao: "Identificação datiloscópica e folha de antecedentes fazem parte das providências iniciais do art. 6º do CPP, junto com preservar o local, apreender objetos, colher provas e ouvir ofendido e indiciado.",
    fonte: "CPP, art. 6º, VIII — questão própria" },
  { pergunta: "Pelo CPP, o inquérito policial deve terminar no prazo de:",
    opcoes: ["30 dias em qualquer caso", "10 dias, se o indiciado estiver preso em flagrante ou preventivamente, ou 30 dias, quando estiver solto, mediante fiança ou sem ela", "5 dias, se o indiciado estiver preso, e 15 dias, se estiver solto"],
    certa: 1,
    explicacao: "Preso, o prazo é de 10 dias; solto, de 30 dias. Ao final, a autoridade faz minucioso relatório do que foi apurado e envia os autos ao juiz competente, podendo indicar testemunhas ainda não ouvidas e onde encontrá-las.",
    fonte: "CPP, art. 10 — questão própria" },
  { pergunta: "Durante o inquérito, o ofendido pede à autoridade policial que ouça uma testemunha que presenciou o fato. Pelo CPP:",
    opcoes: ["O pedido é proibido, porque no inquérito ninguém pode pedir diligência", "A autoridade é obrigada a realizar qualquer diligência pedida", "O ofendido, seu representante legal e o indiciado podem requerer qualquer diligência, que será realizada ou não, a juízo da autoridade"],
    certa: 2,
    explicacao: "Pedir diligência é direito do ofendido, do representante legal e do indiciado, mas quem decide se ela será feita é a autoridade policial. Registrar o pedido e a decisão protege a apuração e quem conduziu a ocorrência.",
    fonte: "CPP, art. 14 — questão própria" },
  { pergunta: "Pelo CPP, o Ministério Público só pode requerer a devolução do inquérito à autoridade policial:",
    opcoes: ["Para qualquer nova diligência que entender conveniente", "Para novas diligências imprescindíveis ao oferecimento da denúncia", "Para arquivar o inquérito na delegacia"],
    certa: 1,
    explicacao: "A devolução do inquérito não é para diligência qualquer: só para a imprescindível ao oferecimento da denúncia. Registrar no relatório o que já foi apurado e o que falta ajuda a mostrar o que é realmente imprescindível.",
    fonte: "CPP, art. 16 — questão própria" },
  { pergunta: "A autoridade policial conclui que não há prova suficiente e quer encerrar o caso por conta própria. Pelo CPP:",
    opcoes: ["Pode mandar arquivar os autos do inquérito", "Pode arquivar, desde que avise o Ministério Público depois", "Não poderá mandar arquivar autos de inquérito"],
    certa: 2,
    explicacao: "Arquivar inquérito não é ato da autoridade policial. Concluída a apuração, os autos seguem para o juízo e para o Ministério Público, a quem cabe avaliar denúncia ou arquivamento na forma da lei.",
    fonte: "CPP, art. 17 — questão própria" },
  { pergunta: "Inquérito arquivado por falta de base para a denúncia e, meses depois, surge notícia de outras provas. Pelo CPP:",
    opcoes: ["A autoridade policial poderá proceder a novas pesquisas, se de outras provas tiver notícia", "Nada mais pode ser feito, porque o arquivamento encerra o caso para sempre", "Só o juiz pode fazer novas pesquisas"],
    certa: 0,
    explicacao: "O arquivamento por falta de base não impede novas pesquisas quando aparecem outras provas. No relatório da nova diligência, vale citar o inquérito arquivado e qual é a prova nova que motivou a retomada.",
    fonte: "CPP, art. 18 — questão própria" },
  { pergunta: "Nos crimes em que não couber ação pública, concluído o inquérito, pelo CPP os autos:",
    opcoes: ["São arquivados na delegacia", "Serão remetidos ao juízo competente, onde aguardarão a iniciativa do ofendido ou de seu representante legal, ou serão entregues ao requerente, se ele pedir, mediante traslado", "Vão direto para o Ministério Público oferecer denúncia"],
    certa: 1,
    explicacao: "Sem ação pública, quem decide seguir é o ofendido ou seu representante. Por isso os autos vão ao juízo competente para aguardar essa iniciativa, ou são entregues ao requerente mediante traslado, se ele pedir.",
    fonte: "CPP, art. 19 — questão própria" },
  { pergunta: "Pelo CPP, sobre o sigilo do inquérito policial:",
    opcoes: ["O inquérito é sempre público, sem exceção", "A autoridade assegurará no inquérito o sigilo necessário à elucidação do fato ou exigido pelo interesse da sociedade, e nos atestados de antecedentes não poderá mencionar anotações referentes à instauração de inquérito contra o requerente", "Sigilo só existe depois da denúncia"],
    certa: 1,
    explicacao: "O sigilo do inquérito protege a elucidação do fato e o interesse da sociedade, e a simples instauração de inquérito não pode aparecer em atestado de antecedentes do requerente. No relatório, separar o que é fato apurado do que ainda é investigação ajuda a respeitar esse sigilo.",
    fonte: "CPP, art. 20 — questão própria" },
  { pergunta: "Em comarca com mais de uma circunscrição policial, autoridade que conduz inquérito precisa de diligência em outra circunscrição. Pelo CPP, ela:",
    opcoes: ["Precisa sempre de precatória", "Pode ordenar diligências em circunscrição de outra autoridade, independentemente de precatórias ou requisições, e providenciar sobre fato que ocorra em sua presença na outra circunscrição até que compareça a autoridade competente", "Deve encerrar o inquérito por falta de competência"],
    certa: 1,
    explicacao: "No Distrito Federal e nas comarcas com mais de uma circunscrição, a diligência em outra circunscrição não depende de precatória. Registrar no relatório onde a diligência foi feita e por ordem de quem evita dúvida sobre a providência.",
    fonte: "CPP, art. 22 — questão própria" },
  { pergunta: "Ao remeter os autos do inquérito ao juiz competente, pelo CPP a autoridade policial:",
    opcoes: ["Não comunica ninguém", "Oficiará ao Instituto de Identificação e Estatística, ou repartição congênere, mencionando o juízo a que os autos foram distribuídos e os dados relativos à infração penal e à pessoa do indiciado", "Comunica apenas a imprensa"],
    certa: 1,
    explicacao: "A remessa ao juiz vem acompanhada de ofício ao instituto de identificação, com o juízo da distribuição e os dados da infração e do indiciado. Conferir esses dados no relatório evita divergência entre os autos e o cadastro.",
    fonte: "CPP, art. 23 — questão própria" },
  { pergunta: "Pelo CPP, nos crimes de ação pública, a ação penal:",
    opcoes: ["É promovida por denúncia do Ministério Público, dependendo, quando a lei exigir, de requisição do Ministro da Justiça ou de representação do ofendido ou de quem tiver qualidade para representá-lo", "É promovida pela autoridade policial, por portaria", "Depende sempre de queixa do ofendido"],
    certa: 0,
    explicacao: "Ação pública é do Ministério Público, por denúncia. Em alguns crimes a lei exige antes a representação do ofendido ou a requisição do Ministro da Justiça, e registrar essa representação no procedimento é o que destrava a denúncia.",
    fonte: "CPP, art. 24 — questão própria" },
  { pergunta: "Ofendido representou e o Ministério Público já ofereceu a denúncia. Depois disso, pelo CPP, a representação:",
    opcoes: ["Pode ser retirada a qualquer tempo, encerrando o processo", "É irretratável depois de oferecida a denúncia", "Só vale se o ofendido confirmar de novo em juízo"],
    certa: 1,
    explicacao: "Antes da denúncia a representação pode ser retratada; oferecida a denúncia, ela se torna irretratável e o processo segue. Por isso a data da representação e a do oferecimento da denúncia importam no registro.",
    fonte: "CPP, art. 25 — questão própria" },
  { pergunta: "Pelo CPP, qualquer pessoa do povo que souber de crime de ação pública:",
    opcoes: ["Não pode fazer nada, porque só a vítima provoca o Ministério Público", "Poderá provocar a iniciativa do Ministério Público, fornecendo-lhe, por escrito, informações sobre o fato e a autoria e indicando o tempo, o lugar e os elementos de convicção", "Deve oferecer ela mesma a denúncia ao juiz"],
    certa: 1,
    explicacao: "Qualquer pessoa pode levar o fato ao Ministério Público por escrito, com fato, autoria, tempo, lugar e elementos de convicção. Quem oferece a denúncia continua sendo o Ministério Público.",
    fonte: "CPP, art. 27 — questão própria" },
  { pergunta: "Crime de ação pública e o Ministério Público não intentou a ação no prazo legal. Pelo CPP:",
    opcoes: ["Ninguém mais pode agir e o caso acaba", "Será admitida ação privada, cabendo ao Ministério Público aditar a queixa, repudiá-la e oferecer denúncia substitutiva, intervir no processo e, na negligência do querelante, retomar a ação como parte principal", "A autoridade policial passa a oferecer a denúncia"],
    certa: 1,
    explicacao: "É a ação privada subsidiária da pública: a inércia do Ministério Público no prazo abre espaço para a queixa do ofendido, sem tirar o Ministério Público do processo. No relatório, datas e prazos bem registrados mostram essa passagem.",
    fonte: "CPP, art. 29 — questão própria" },
  { pergunta: "Nos crimes de ação privada, pelo CPP, cabe intentar a ação:",
    opcoes: ["Ao ofendido ou a quem tenha qualidade para representá-lo", "Somente ao Ministério Público, por denúncia", "A qualquer pessoa do povo, mesmo sem relação com o fato"],
    certa: 0,
    explicacao: "Ação privada é do ofendido, ou de quem tem qualidade para representá-lo, por meio de queixa. Morre o ofendido ou ele é declarado ausente por decisão judicial, o direito passa ao cônjuge, ascendente, descendente ou irmão.",
    fonte: "CPP, arts. 30 e 31 — questão própria" },
  { pergunta: "Nos crimes de ação privada, ofendido pobre que comprovar a sua pobreza pode, pelo CPP:",
    opcoes: ["Pedir ao juiz que nomeie advogado para promover a ação penal", "Exigir que a autoridade policial ofereça a queixa por ele", "Dispensar advogado e juiz no processo"],
    certa: 0,
    explicacao: "Comprovada a pobreza, o juiz nomeia advogado para promover a ação penal privada. Considera-se pobre quem não pode prover as despesas do processo sem privar-se dos recursos indispensáveis ao sustento próprio ou da família.",
    fonte: "CPP, art. 32, caput e § 1º — questão própria" },
  { pergunta: "Ofendido menor de 18 anos, sem representante legal, em crime de ação privada. Pelo CPP, o direito de queixa:",
    opcoes: ["Fica extinto, porque menor não pode agir", "Poderá ser exercido por curador especial, nomeado pelo juiz competente para o processo penal, de ofício ou a requerimento do Ministério Público", "Passa automaticamente à autoridade policial"],
    certa: 1,
    explicacao: "Sem representante legal, ou com interesses colidindo com os do menor, o juiz nomeia curador especial para exercer o direito de queixa, de ofício ou a pedido do Ministério Público.",
    fonte: "CPP, art. 33 — questão própria" },

];


const QUESTOES_TRANSITO: Questao[] = [
  { pergunta: "Condutor sem CNH, mas com a Carteira Digital de Trânsito no celular, mostrando a habilitação válida. Conduta:",
    opcoes: ["Autuar por não portar documento", "Aceitar: a CNH digital tem o mesmo valor da impressa", "Reter o veículo"],
    certa: 1, explicacao: "A CNH digital é documento oficial com validade jurídica igual à do papel. Conferida no aplicativo, não cabe autuação por falta de porte.",
    fonte: "CTB, art. 159, § 5º" },
  { pergunta: "Veículo com licenciamento vencido em circulação comete infração:",
    opcoes: ["Leve, sem remoção", "Gravíssima, com remoção do veículo", "Média, só multa"],
    certa: 1, explicacao: "Conduzir veículo não licenciado é infração gravíssima, com multa, remoção e recolhimento do CRLV.",
    fonte: "CTB, art. 230, V" },
  { pergunta: "Ultrapassagem pela contramão em faixa contínua amarela é infração:",
    opcoes: ["Grave", "Gravíssima, com multa multiplicada por cinco", "Média"],
    certa: 1, explicacao: "Ultrapassar pela contramão onde há sinalização de proibição é gravíssima com multa multiplicada, pelo risco de colisão frontal.",
    fonte: "CTB, art. 203, V" },
  { pergunta: "Celular ao volante, segurando o aparelho para ler mensagem, é infração:",
    opcoes: ["Média", "Grave", "Gravíssima"],
    certa: 2, explicacao: "Dirigir manuseando o celular é infração gravíssima. O uso permitido é o de viva-voz, sem segurar o aparelho.",
    fonte: "CTB, art. 252, parágrafo único" },
  { pergunta: "Criança de 8 anos e 1,40 m no banco traseiro deve usar:",
    opcoes: ["Nada, já pode ir solta", "Cinto de segurança, sem cadeirinha obrigatória nessa faixa", "Banco da frente com cinto"],
    certa: 1, explicacao: "Até 10 anos ou 1,45 m, a criança vai no banco traseiro com o dispositivo adequado à idade; aos 8 anos e 1,40 m, o cinto traseiro é o exigido, sem cadeirinha.",
    fonte: "CTB, art. 64; Resolução CONTRAN nº 819/2021" },
  { pergunta: "Motociclista sem capacete comete infração:",
    opcoes: ["Grave, só multa", "Gravíssima, com suspensão do direito de dirigir e recolhimento da CNH", "Média"],
    certa: 1, explicacao: "Conduzir moto sem capacete é gravíssima, com suspensão e recolhimento da habilitação, pelo risco direto à vida.",
    fonte: "CTB, art. 244, I" },
  { pergunta: "Em cruzamento sem sinalização, a preferência é de quem:",
    opcoes: ["Chegou primeiro, sempre", "Vem pela direita do outro condutor", "Está em veículo maior"],
    certa: 1, explicacao: "Sem sinalização, vale a regra da direita. Chegar primeiro não cria preferência onde a norma manda ceder a quem vem pela direita.",
    fonte: "CTB, art. 29, III" },
  { pergunta: "De dia, em rodovia de pista simples fora do perímetro urbano, carro sem luz de rodagem diurna deve circular:",
    opcoes: ["Com farol baixo aceso", "Com farol apagado, porque é dia", "Com pisca-alerta ligado"],
    certa: 0, explicacao: "Sem luz de rodagem diurna, o farol baixo é obrigatório de dia na pista simples fora da cidade. Com essa luz, ela cumpre a regra nesse trecho; em túnel, chuva ou neblina, o farol baixo continua obrigatório.",
    fonte: "CTB, art. 40, I, b, e § 2º — questão própria" },
  { pergunta: "Transitar a mais de 50% acima da velocidade máxima da via é infração:",
    opcoes: ["Grave, só multa", "Gravíssima, com multa multiplicada por três e suspensão do direito de dirigir", "Média, com advertência"],
    certa: 1, explicacao: "Acima de 50% do limite, a infração é gravíssima com multa três vezes e suspensão. Até 20% é média; entre 20% e 50%, grave.",
    fonte: "CTB, art. 218, III — questão própria" },
  { pergunta: "Avançar o sinal vermelho do semáforo, sem sinalização permitindo a conversão, é infração:",
    opcoes: ["Média", "Grave", "Gravíssima"],
    certa: 2, explicacao: "Avançar o vermelho é gravíssima. A exceção é só onde há sinalização permitindo a livre conversão à direita.",
    fonte: "CTB, arts. 208 e 44-A — questão própria" },
  { pergunta: "Estacionar em vaga reservada a pessoa com deficiência ou idoso, sem a credencial, é infração:",
    opcoes: ["Leve, sem remoção", "Gravíssima, com remoção do veículo", "Média, só multa"],
    certa: 1, explicacao: "A vaga reservada exige credencial que comprove a condição. Sem ela, a infração é gravíssima e o veículo é removido.",
    fonte: "CTB, art. 181, XX — questão própria" },
  { pergunta: "Condutor ou passageiro sem cinto de segurança comete infração:",
    opcoes: ["Leve, só advertência", "Grave, com multa e retenção do veículo até a colocação do cinto", "Gravíssima, com suspensão do direito de dirigir"],
    certa: 1, explicacao: "Deixar de usar o cinto é infração grave. Além da multa, o veículo fica retido até o infrator colocar o cinto.",
    fonte: "CTB, art. 167 — questão própria" },
  { pergunta: "Dirigir veículo sem possuir Carteira Nacional de Habilitação é infração:",
    opcoes: ["Média", "Grave", "Gravíssima"],
    certa: 2, explicacao: "Dirigir sem CNH, permissão ou autorização para ciclomotor é infração gravíssima, com multa multiplicada. Não confunda com esquecer o documento em casa tendo habilitação válida.",
    fonte: "CTB, art. 162, I — questão própria" },  { pergunta: "Dirigir sob a influência de álcool é infração:",
    opcoes: ["Grave, com multa simples", "Gravíssima, com multa dez vezes e suspensão do direito de dirigir por 12 meses", "Média, com retenção do veículo apenas"],
    certa: 1,
    explicacao: "É a infração da Lei Seca: gravíssima, multa multiplicada por dez e suspensão por 12 meses, além do recolhimento da habilitação e da retenção do veículo. Na reincidência em 12 meses, a multa dobra.",
    fonte: "CTB (Lei 9.503/1997), art. 165 — questão própria" },
  { pergunta: "Transitar a velocidade mais de 20% até 50% acima da máxima permitida é infração:",
    opcoes: ["Média", "Grave", "Gravíssima, com suspensão"],
    certa: 1,
    explicacao: "As faixas do excesso de velocidade são: até 20% acima, média; mais de 20% até 50%, grave; acima de 50%, gravíssima com multa três vezes e suspensão.",
    fonte: "CTB (Lei 9.503/1997), art. 218, II — questão própria" },
  { pergunta: "Dirigir com a CNH vencida há mais de 30 dias é infração:",
    opcoes: ["Leve, só com advertência", "Gravíssima, com multa e retenção do veículo até apresentação de condutor habilitado", "Não é infração enquanto não renovar"],
    certa: 1,
    explicacao: "Até 30 dias do vencimento ainda se dirige; passado esse prazo, a infração é gravíssima, com multa e retenção do veículo até apresentar condutor habilitado.",
    fonte: "CTB (Lei 9.503/1997), art. 162, V — questão própria" },
  { pergunta: "Dirigir sem atenção ou sem os cuidados indispensáveis à segurança é infração:",
    opcoes: ["Leve, com multa", "Grave, com suspensão", "Gravíssima, com multa dez vezes"],
    certa: 0,
    explicacao: "É a infração genérica de falta de atenção: leve, com multa. Condutas mais específicas, como celular ao volante ou manobra perigosa, têm enquadramento próprio e mais grave.",
    fonte: "CTB (Lei 9.503/1997), art. 169 — questão própria" },
  { pergunta: "Exibir manobra perigosa em via pública, com arrancada brusca e derrapagem, é infração:",
    opcoes: ["Média, só com multa", "Gravíssima, com multa dez vezes, suspensão do direito de dirigir e apreensão do veículo", "Leve, porque não houve acidente"],
    certa: 1,
    explicacao: "Demonstrar ou exibir manobra perigosa, arrancada brusca, derrapagem ou frenagem com arrastamento de pneus é gravíssima, com multa multiplicada por dez, suspensão e apreensão do veículo, além do recolhimento da habilitação.",
    fonte: "CTB (Lei 9.503/1997), art. 175 — questão própria" },
  { pergunta: "Recusar-se ao teste do etilômetro ou a outro procedimento que certifique influência de álcool é infração:",
    opcoes: ["Leve, só com multa", "Grave, sem suspensão", "Gravíssima, com multa dez vezes e suspensão do direito de dirigir por 12 meses"],
    certa: 2,
    explicacao: "A recusa é infração autônoma, com a mesma gravidade de dirigir sob influência: gravíssima, multa multiplicada por dez, suspensão por 12 meses, recolhimento do documento de habilitação e retenção do veículo. Na reincidência em 12 meses, a multa é em dobro.",
    fonte: "CTB (Lei 9.503/1997), art. 165-A — questão própria" },
  { pergunta: "Transitar com o veículo pela calçada para fugir do congestionamento é infração:",
    opcoes: ["Gravíssima, com multa três vezes", "Média, só com multa", "Leve, se não houver pedestre na calçada"],
    certa: 0,
    explicacao: "Calçada, passeio, ciclovia, canteiro central, acostamento e jardim público não são pista de rolamento. Transitar por esses locais é infração gravíssima, com multa multiplicada por três, haja ou não pedestre no momento.",
    fonte: "CTB (Lei 9.503/1997), art. 193 — questão própria" },
  { pergunta: "Ultrapassar veículo em movimento que integra cortejo, desfile ou formação militar, sem autorização da autoridade de trânsito, é infração:",
    opcoes: ["Gravíssima, com suspensão", "Leve, com multa", "Grave, com apreensão do veículo"],
    certa: 1,
    explicacao: "Apesar de parecer falta grave, o CTB classifica essa ultrapassagem como infração leve, com multa. Com autorização da autoridade de trânsito ou de seus agentes, a conduta deixa de ser infração.",
    fonte: "CTB (Lei 9.503/1997), art. 205 — questão própria" },
  { pergunta: "Transitar pela contramão em via com sinalização de sentido único de circulação é infração:",
    opcoes: ["Grave, com multa", "Gravíssima, com multa", "Média, com multa"],
    certa: 1,
    explicacao: "Na via de sentido único, a contramão é gravíssima. Já em via de duplo sentido, transitar pela contramão, fora a ultrapassagem pelo tempo necessário, é infração grave.",
    fonte: "CTB (Lei 9.503/1997), art. 186, I e II — questão própria" },
  { pergunta: "Mudar de faixa de circulação sem indicar a manobra com antecedência, por seta ou gesto regulamentar de braço, é infração:",
    opcoes: ["Leve, com multa", "Média, com multa", "Grave, com multa"],
    certa: 2,
    explicacao: "O CTB exige indicar com antecedência o início da marcha, a manobra de parar, a mudança de direção e a mudança de faixa. Deixar de indicar qualquer dessas manobras é infração grave.",
    fonte: "CTB (Lei 9.503/1997), art. 196 — questão própria" },
  { pergunta: "Ultrapassar pela direita, fora a exceção do veículo da frente na faixa apropriada sinalizando que vai entrar à esquerda, é infração:",
    opcoes: ["Leve, com multa", "Média, com multa", "Gravíssima, com multa"],
    certa: 1,
    explicacao: "Ultrapassagem é pela esquerda. Pela direita, só quando o veículo da frente estiver na faixa apropriada e der sinal de que vai entrar à esquerda; fora isso, é infração média.",
    fonte: "CTB (Lei 9.503/1997), art. 199 — questão própria" },
  { pergunta: "Ultrapassar pela direita veículo de transporte coletivo ou de escolares parado para embarque ou desembarque de passageiros, sem refúgio de segurança para o pedestre, é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 2,
    explicacao: "Ônibus e escolar parados para embarque e desembarque exigem cuidado redobrado com o pedestre que atravessa. Ultrapassar pela direita nessa situação, salvo havendo refúgio de segurança, é infração gravíssima.",
    fonte: "CTB (Lei 9.503/1997), art. 200 — questão própria" },
  { pergunta: "Deixar de guardar distância de segurança lateral e frontal do veículo da frente e dos demais, considerando velocidade, clima e condições do local, é infração:",
    opcoes: ["Leve, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 1,
    explicacao: "Colar no veículo da frente tira o tempo de reação e é infração grave. A distância segura muda com a velocidade e com pista molhada, neblina ou veículo pesado.",
    fonte: "CTB (Lei 9.503/1997), art. 192 — questão própria" },
  { pergunta: "Desobedecer às ordens da autoridade competente de trânsito ou de seus agentes é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Leve, sem multa"],
    certa: 0,
    explicacao: "Ordem do agente de trânsito prevalece sobre a sinalização e deve ser obedecida. Desobedecer é infração média, além das consequências de eventual resistência ou desobediência penal conforme o caso concreto.",
    fonte: "CTB (Lei 9.503/1997), art. 195 — questão própria" },
  { pergunta: "Executar conversão à direita ou à esquerda em local proibido pela sinalização é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 1,
    explicacao: "Conversão onde a sinalização proíbe corta o fluxo e surpreende quem vem em sentido contrário: infração grave. Diferente é avançar o sinal vermelho, que é gravíssima.",
    fonte: "CTB (Lei 9.503/1997), art. 207 — questão própria" },
  { pergunta: "Transpor, sem autorização, bloqueio viário policial é infração:",
    opcoes: ["Grave, com multa", "Gravíssima, com multa, apreensão do veículo e suspensão do direito de dirigir", "Média, com multa"],
    certa: 1,
    explicacao: "Furar bloqueio policial é gravíssima e ainda traz apreensão do veículo e suspensão do direito de dirigir, com remoção do veículo e recolhimento da habilitação. Não confunda com transpor bloqueio viário comum, que é grave.",
    fonte: "CTB (Lei 9.503/1997), art. 210 — questão própria" },
  { pergunta: "Deixar de parar o veículo antes de transpor linha férrea é infração:",
    opcoes: ["Leve, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 2,
    explicacao: "Antes da linha férrea a parada é obrigatória, mesmo sem trem à vista: deixar de parar é infração gravíssima. O trem não desvia nem freia em curta distância.",
    fonte: "CTB (Lei 9.503/1997), art. 212 — questão própria" },
  { pergunta: "Deixar de dar passagem a ambulância em serviço de urgência, devidamente identificada por alarme sonoro e iluminação intermitente, é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 2,
    explicacao: "Veículo de socorro, polícia, fiscalização de trânsito e ambulância em urgência têm prioridade: não dar passagem é infração gravíssima. O mesmo vale para veículo precedido de batedores.",
    fonte: "CTB (Lei 9.503/1997), art. 189 — questão própria" },
  { pergunta: "Deixar de dar passagem pela esquerda, quando solicitado por quem vem atrás querendo ultrapassar, é infração:",
    opcoes: ["Leve, com multa", "Média, com multa", "Gravíssima, com multa e suspensão do direito de dirigir"],
    certa: 1,
    explicacao: "A faixa da esquerda é para ultrapassagem e veículos mais rápidos: segurar o fluxo e não dar passagem quando solicitado é infração média, mesmo circulando no limite de velocidade da via.",
    fonte: "CTB (Lei 9.503/1997), art. 198 — questão própria" },
  { pergunta: "Ao passar ou ultrapassar bicicleta, o condutor deve guardar distância lateral mínima de:",
    opcoes: ["Um metro e cinquenta centímetros, sob pena de infração média com multa", "Cinquenta centímetros, sem infração prevista", "Três metros, sob pena de infração gravíssima"],
    certa: 0,
    explicacao: "A distância lateral mínima ao passar ou ultrapassar bicicleta é de um metro e cinquenta centímetros. Não guardar essa distância é infração média, com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 201 — questão própria" },
  { pergunta: "Ultrapassar outro veículo pelo acostamento, ou em interseções e passagens de nível, é infração:",
    opcoes: ["Grave, com multa simples", "Gravíssima, com multa multiplicada por cinco vezes", "Média, com multa"],
    certa: 1,
    explicacao: "Ultrapassar pelo acostamento é diferente de só transitar por ele: aqui a infração é gravíssima com multa de cinco vezes, o mesmo tratamento da ultrapassagem em interseção e passagem de nível.",
    fonte: "CTB (Lei 9.503/1997), art. 202 — questão própria" },
  { pergunta: "Ultrapassar pela contramão onde houver linha dupla contínua ou simples contínua amarela é infração:",
    opcoes: ["Gravíssima, com multa multiplicada por cinco vezes, aplicada em dobro em caso de reincidência em até 12 meses", "Grave, com multa simples", "Gravíssima, mas sem multa, só com retenção do veículo"],
    certa: 0,
    explicacao: "A ultrapassagem pela contramão em linha contínua amarela, curva sem visibilidade, faixa de pedestre, ponte, viaduto, túnel ou fila parada é gravíssima com multa de cinco vezes, e dobra na reincidência em até 12 meses.",
    fonte: "CTB (Lei 9.503/1997), art. 203 — questão própria" },
  { pergunta: "Deixar de parar o veículo no acostamento à direita para aguardar a oportunidade de cruzar a pista ou entrar à esquerda, onde não houver local apropriado para retorno, é infração:",
    opcoes: ["Leve, com multa", "Grave, com multa", "Gravíssima, com multa multiplicada por cinco vezes"],
    certa: 1,
    explicacao: "Sem local apropriado de retorno, a manobra de cruzar a pista ou entrar à esquerda exige parar antes no acostamento à direita. Não fazer isso é infração grave com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 204 — questão própria" },
  { pergunta: "Ultrapassar veículo em movimento que integre cortejo, préstito, desfile ou formação militar, sem autorização da autoridade de trânsito ou de seus agentes, é infração:",
    opcoes: ["Leve, com multa", "Grave, com multa", "Gravíssima, com suspensão do direito de dirigir"],
    certa: 0,
    explicacao: "Ultrapassar cortejo, préstito, desfile ou formação militar em movimento só com autorização da autoridade de trânsito ou de seus agentes. Sem autorização, a infração é leve com multa, diferente de interceptar a marcha do agrupamento.",
    fonte: "CTB (Lei 9.503/1997), art. 205 — questão própria" },
  { pergunta: "Executar operação de retorno em curva, ponte ou túnel, ou passando por cima de calçada e canteiro, é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 2,
    explicacao: "Retorno em local proibido pela sinalização, em curva, aclive, declive, ponte, viaduto ou túnel, sobre calçada, canteiro ou faixa, entrando na contramão da via transversal ou com prejuízo da circulação e da segurança é infração gravíssima com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 206 — questão própria" },
  { pergunta: "Transpor, sem autorização, bloqueio viário com sinalização, ou deixar de entrar nas áreas destinadas à pesagem de veículos, é infração:",
    opcoes: ["Leve, com multa", "Grave, com multa", "Gravíssima, com suspensão do direito de dirigir"],
    certa: 1,
    explicacao: "Furar bloqueio viário comum ou fugir da balança é infração grave com multa. Não confundir com bloqueio viário policial, que é gravíssima com suspensão.",
    fonte: "CTB (Lei 9.503/1997), art. 209 — questão própria" },
  { pergunta: "Ultrapassar veículos em fila, parados por sinal luminoso, cancela ou bloqueio viário parcial, é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Leve, sem multa"],
    certa: 1,
    explicacao: "Passar à frente da fila parada por sinal, cancela, bloqueio parcial ou outro obstáculo é infração grave com multa. A exceção do artigo é para veículos não motorizados.",
    fonte: "CTB (Lei 9.503/1997), art. 211 — questão própria" },
  { pergunta: "Deixar de parar o veículo quando a marcha é interceptada por passeata, e deixar de parar quando interceptada por cortejo de veículos, são, respectivamente, infrações:",
    opcoes: ["Gravíssima e grave, ambas com multa", "Grave e gravíssima, ambas com multa", "As duas leves, com multa"],
    certa: 0,
    explicacao: "Agrupamento de pessoas, como préstito, passeata ou desfile, gera infração gravíssima. Agrupamento de veículos, como cortejo ou formação militar, gera infração grave. Nos dois casos, a penalidade é multa.",
    fonte: "CTB (Lei 9.503/1997), art. 213 — questão própria" },
  { pergunta: "Deixar de dar preferência de passagem a pedestre que se encontre na faixa a ele destinada, ou a criança, idoso, gestante ou pessoa com deficiência, é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 2,
    explicacao: "Pedestre na faixa, que não concluiu a travessia mesmo com sinal verde para o veículo, e pedestre com deficiência, criança, idoso ou gestante têm preferência reforçada: não dar passagem é infração gravíssima. Nos demais casos do mesmo artigo, a infração é grave.",
    fonte: "CTB (Lei 9.503/1997), art. 214, I a III — questão própria" },
  { pergunta: "Deixar de dar preferência de passagem, em interseção não sinalizada, a veículo que vier da direita, ou nas interseções com sinalização de Dê a Preferência, é infração:",
    opcoes: ["Leve, com multa", "Grave, com multa", "Gravíssima, com suspensão do direito de dirigir"],
    certa: 1,
    explicacao: "Em cruzamento sem sinalização, a preferência é de quem circula por rodovia ou rotatória e, nos demais casos, de quem vem da direita. Desrespeitar essa preferência, ou a placa de Dê a Preferência, é infração grave com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 215 — questão própria" },
  { pergunta: "Entrar ou sair de áreas lindeiras sem estar adequadamente posicionado para ingresso na via e sem as precauções com a segurança de pedestres e de outros veículos é infração:",
    opcoes: ["Leve, com multa", "Média, com multa", "Gravíssima, com suspensão do direito de dirigir"],
    certa: 1,
    explicacao: "Quem sai de garagem, posto ou área lindeira tem de se posicionar e cuidar de pedestres e outros veículos. Fazer isso sem posicionamento e sem precaução é infração média, com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 216 — questão própria" },
  { pergunta: "Entrar ou sair de fila de veículos estacionados sem dar preferência de passagem a pedestres e a outros veículos é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Leve, sem multa"],
    certa: 0,
    explicacao: "Ao sair da fila de estacionados, a preferência é do pedestre e de quem já circula. Entrar ou sair sem dar essa preferência é infração média, com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 217 — questão própria" },
  { pergunta: "Transitar com o veículo em velocidade inferior à metade da velocidade máxima estabelecida para a via, retardando ou obstruindo o trânsito, fora da faixa da direita e sem que as condições de tráfego e meteorológicas o impeçam, é infração:",
    opcoes: ["Leve, com multa", "Média, com multa", "Grave, com suspensão do direito de dirigir"],
    certa: 1,
    explicacao: "Andar devagar demais também atrapalha: abaixo da metade da máxima, retardando ou obstruindo o trânsito, é infração média. A regra ressalva a faixa da direita e as condições de tráfego e do tempo.",
    fonte: "CTB (Lei 9.503/1997), art. 219 — questão própria" },
  { pergunta: "Deixar de reduzir a velocidade do veículo de forma compatível com a segurança do trânsito ao se aproximar de passeatas, aglomerações, cortejos, préstitos e desfiles, ou nas proximidades de escolas e hospitais, é infração:",
    opcoes: ["Média, com multa", "Grave, com multa", "Gravíssima, com multa"],
    certa: 2,
    explicacao: "Estar abaixo do limite da placa não basta: perto de aglomeração, escola ou hospital, a velocidade tem de ser compatível com a segurança. Nesses casos, a infração é gravíssima, com multa.",
    fonte: "CTB (Lei 9.503/1997), art. 220, I e XIV — questão própria" },

];

const QUESTOES_PENAL: Questao[] = [
  { pergunta: "Furto simples, sem violência, de bem de pequeno valor, é crime de:",
    opcoes: ["Roubo", "Furto, com pena de reclusão de 1 a 6 anos e multa", "Apropriação indébita sempre"],
    certa: 1, explicacao: "Subtrair coisa alheia sem violência é furto. Com violência ou grave ameaça, vira roubo, crime bem mais grave.",
    fonte: "Código Penal, arts. 155 e 157" },
  { pergunta: "Desacato a funcionário público no exercício da função é:",
    opcoes: ["Mera infração administrativa", "Crime, com detenção de 6 meses a 2 anos ou multa", "Crime apenas se houver agressão física"],
    certa: 1, explicacao: "Desacatar funcionário público no exercício da função é crime próprio, independente de agressão física.",
    fonte: "Código Penal, art. 331" },
  { pergunta: "Resistência à prisão legal, com violência contra o policial, configura:",
    opcoes: ["Exercício regular de direito", "Crime de resistência, sem prejuízo da pena pela violência praticada", "Apenas transgressão disciplinar do conduzido"],
    certa: 1, explicacao: "Opor-se com violência à execução de ato legal é crime de resistência, e a lesão causada responde à parte.",
    fonte: "Código Penal, art. 329" },
  { pergunta: "O inquérito policial é presidido por:",
    opcoes: ["Policial militar mais antigo do local", "Delegado de polícia", "Promotor de justiça, sempre"],
    certa: 1, explicacao: "A polícia judiciária é presidida pelo delegado. A PM preserva o local, conduz e registra, e a investigação formal é da Civil ou Federal.",
    fonte: "CF, art. 144, § 4º; CPP, art. 4º" },
  { pergunta: "Preso em flagrante deve ser apresentado à autoridade policial e ter a prisão comunicada:",
    opcoes: ["Em até 24 horas, ao juiz, ao Ministério Público e à família ou pessoa indicada", "Em até 7 dias", "Só quando terminar o inquérito"],
    certa: 0, explicacao: "O auto de prisão em flagrante é remetido ao juiz em 24 horas, com comunicação à família e ao Ministério Público.",
    fonte: "CPP, art. 306" },
  { pergunta: "Local de crime deve ser:",
    opcoes: ["Liberado rápido para não travar a rua", "Preservado até a chegada da perícia, sem alterar vestígios", "Limpo pela guarnição antes da foto"],
    certa: 1, explicacao: "Vestígio alterado não se recompõe. Preservar o local é o que permite à perícia provar o fato depois.",
    fonte: "CPP, art. 6º, I" },
  { pergunta: "Legítima defesa exige, ao mesmo tempo:",
    opcoes: ["Agressão injusta atual ou iminente e uso moderado dos meios necessários para repeli-la", "Apenas medo genérico de ser agredido um dia", "Autorização prévia do comandante"],
    certa: 0, explicacao: "Sem agressão injusta atual ou iminente não há legítima defesa, e o excesso nos meios responde pelo excesso. Medo de agressão futura não autoriza reagir antes.",
    fonte: "Código Penal, arts. 23, II, e 25 — questão própria" },
  { pergunta: "Comprar celular sabendo que ele é produto de furto, para uso próprio, configura:",
    opcoes: ["Nada, porque foi para uso próprio", "Receptação", "Furto, igual ao de quem subtraiu"],
    certa: 1, explicacao: "Adquirir coisa que sabe ser produto de crime é receptação, ainda que para uso próprio e ainda que o autor do furto seja desconhecido.",
    fonte: "Código Penal, art. 180 e § 4º — questão própria" },
  { pergunta: "Ameaçar alguém de mal injusto e grave, em regra, só se processa:",
    opcoes: ["De ofício, sempre", "Mediante representação da vítima, salvo ameaça contra mulher por razões da condição do sexo feminino", "Mediante queixa-crime, sempre"],
    certa: 1, explicacao: "A ameaça depende de representação da vítima. A exceção é a cometida contra mulher por razões da condição do sexo feminino, em que a pena é em dobro e não se exige representação.",
    fonte: "Código Penal, art. 147, §§ 1º e 2º — questão própria" },
  { pergunta: "Desobedecer a ordem legal de funcionário público, sem violência, configura:",
    opcoes: ["Resistência", "Desobediência", "Desacato"],
    certa: 1, explicacao: "Sem violência, descumprir ordem legal é desobediência. Com violência contra quem executa o ato legal, vira resistência; desacato é ofender o funcionário na função.",
    fonte: "Código Penal, art. 330 — questão própria" },
  { pergunta: "Quem pode prender pessoa encontrada em flagrante delito?",
    opcoes: ["Somente a polícia", "Qualquer do povo pode, e as autoridades policiais e seus agentes devem prender", "Somente o delegado de polícia"],
    certa: 1, explicacao: "Para qualquer do povo, prender em flagrante é faculdade. Para a autoridade policial e seus agentes, é dever: encontrado o flagrante, a prisão tem que acontecer.",
    fonte: "CPP, art. 301 — questão própria" },
  { pergunta: "Não há crime quando o fato é praticado em estado de necessidade, legítima defesa, estrito cumprimento de dever legal ou exercício regular de direito. Mesmo assim, o agente responde:",
    opcoes: ["Nunca, em nenhuma hipótese", "Pelo excesso doloso ou culposo, se passar dos limites da excludente", "Só administrativamente"],
    certa: 1, explicacao: "As excludentes afastam o crime dentro dos limites delas. Quem excede, com dolo ou culpa, responde pelo excesso.",
    fonte: "Código Penal, art. 23 e parágrafo único — questão própria" },  { pergunta: "Recebido o auto de prisão em flagrante, a audiência de custódia deve ser promovida pelo juiz em até:",
    opcoes: ["24 horas após a realização da prisão", "72 horas após a prisão", "5 dias, no primeiro dia útil"],
    certa: 0,
    explicacao: "O prazo máximo é de 24 horas após a prisão, com presença do acusado, da defesa e do Ministério Público. Na audiência o juiz relaxa a prisão ilegal, converte em preventiva ou concede liberdade provisória.",
    fonte: "CPP, art. 310 — questão própria" },
  { pergunta: "Agente tenta matar a vítima disparando arma que, sem ele saber, estava totalmente inapta a atirar, de forma absoluta. O caso é de:",
    opcoes: ["Tentativa punível de homicídio", "Crime impossível: não se pune a tentativa por ineficácia absoluta do meio", "Crime consumado, pela intenção do agente"],
    certa: 1,
    explicacao: "Quando o meio é absolutamente ineficaz, ou o objeto absolutamente impróprio, a consumação é impossível e a tentativa não é punida. Se a ineficácia fosse só relativa, haveria tentativa punível.",
    fonte: "Código Penal, art. 17 — questão própria" },
  { pergunta: "Na tentativa, iniciada a execução e não consumado o crime por circunstâncias alheias à vontade do agente, a pena é:",
    opcoes: ["A mesma do crime consumado, sempre", "A do crime consumado, diminuída de um a dois terços, salvo disposição em contrário", "Metade da pena, em qualquer caso"],
    certa: 1,
    explicacao: "Salvo disposição em contrário, a tentativa é punida com a pena do crime consumado diminuída de um a dois terços. Quanto mais perto da consumação, menor a redução.",
    fonte: "Código Penal, art. 14, II e parágrafo único — questão própria" },
  { pergunta: "O crime é doloso quando o agente:",
    opcoes: ["Causa o resultado por imprudência, negligência ou imperícia", "Quis o resultado ou assumiu o risco de produzi-lo", "Age sem saber que a conduta é proibida"],
    certa: 1,
    explicacao: "Dolo é querer o resultado ou assumir o risco de produzi-lo. Imprudência, negligência e imperícia são as formas da culpa, e crime culposo só é punido quando a lei prevê expressamente.",
    fonte: "Código Penal, art. 18, I e II — questão própria" },
  { pergunta: "Matar alguém, sem qualificadora nem causa de diminuição, é homicídio simples, com pena de:",
    opcoes: ["Detenção de 1 a 3 anos", "Reclusão de 6 a 20 anos", "Reclusão de 12 a 30 anos"],
    certa: 1,
    explicacao: "O homicídio simples tem reclusão de 6 a 20 anos. De 12 a 30 anos é o homicídio qualificado, e detenção de 1 a 3 anos é o homicídio culposo.",
    fonte: "Código Penal, art. 121, caput — questão própria" },
  { pergunta: "Homem aborda a vítima na rua, anuncia o assalto com grave ameaça e leva o celular dela. O crime é:",
    opcoes: ["Furto, porque não houve lesão na vítima", "Roubo, porque houve subtração mediante grave ameaça", "Extorsão, porque a vítima entregou o bem"],
    certa: 1,
    explicacao: "Subtrair coisa móvel alheia mediante grave ameaça ou violência, ou reduzindo a vítima à impossibilidade de resistência, é roubo. Furto é a subtração sem violência nem grave ameaça, e na extorsão a vítima é constrangida a fazer, tolerar ou deixar de fazer algo.",
    fonte: "Código Penal, art. 157, caput — questão própria" },
  { pergunta: "Ofender a integridade corporal ou a saúde de outrem, sem resultado que qualifique a lesão, é lesão corporal leve, com pena de:",
    opcoes: ["Reclusão de 1 a 5 anos", "Detenção de 3 meses a 1 ano", "Detenção de 2 a 8 anos"],
    certa: 1,
    explicacao: "A figura básica do art. 129 tem detenção de 3 meses a 1 ano. Reclusão de 1 a 5 anos é a lesão grave, e de 2 a 8 anos, a gravíssima, conforme o resultado produzido na vítima.",
    fonte: "Código Penal, art. 129, caput — questão própria" },
  { pergunta: "Considera-se em flagrante delito quem:",
    opcoes: ["É suspeito de crime cometido na semana anterior", "É perseguido, logo após a infração, em situação que faça presumir ser o autor", "Confessa o crime dias depois, na delegacia"],
    certa: 1,
    explicacao: "O CPP lista quatro hipóteses: está cometendo a infração, acaba de cometê-la, é perseguido logo após em situação que faça presumir a autoria, ou é encontrado logo depois com instrumentos, armas ou objetos que façam presumir ser o autor. Suspeita antiga e confissão posterior não são flagrante.",
    fonte: "CPP, art. 302 — questão própria" },
  { pergunta: "Furto simples cometido durante o repouso noturno tem a pena:",
    opcoes: ["Aumentada de um terço", "Diminuída de um terço", "Igual à do furto simples comum, sem qualquer aumento"],
    certa: 0,
    explicacao: "Se o furto é praticado durante o repouso noturno, a pena do furto simples é aumentada de um terço. É causa de aumento, não qualificadora, e a jurisprudência não a aplica ao furto qualificado.",
    fonte: "Código Penal, art. 155, § 1º — questão própria" },
  { pergunta: "Réu que confessa espontaneamente a autoria do crime perante a autoridade tem, na dosimetria da pena:",
    opcoes: ["Uma agravante obrigatória", "Uma circunstância que sempre atenua a pena", "Nenhum efeito, porque confissão não conta para a pena"],
    certa: 1,
    explicacao: "A confissão espontânea perante a autoridade é circunstância que sempre atenua a pena, ao lado de outras como ser menor de 21 anos na data do fato ou maior de 70 na data da sentença. Atenuante, porém, não leva a pena abaixo do mínimo legal.",
    fonte: "Código Penal, art. 65, III, d — questão própria" },
  { pergunta: "Homicídio cometido por motivo fútil é:",
    opcoes: ["Homicídio simples, de 6 a 20 anos", "Homicídio qualificado, com pena de 12 a 30 anos de reclusão", "Causa de diminuição de pena"],
    certa: 1,
    explicacao: "Motivo fútil é qualificadora do homicídio, ao lado de paga ou motivo torpe, veneno, fogo, asfixia, tortura, emboscada e outros meios que dificultem a defesa. Qualificado, a pena sobe para 12 a 30 anos.",
    fonte: "Código Penal, art. 121, § 2º, II — questão própria" },
  { pergunta: "Roubo cometido com o concurso de duas ou mais pessoas tem a pena:",
    opcoes: ["Aumentada de um terço até a metade", "Diminuída de um terço", "Igual à do roubo simples, sem aumento"],
    certa: 0,
    explicacao: "O concurso de duas ou mais pessoas é causa de aumento do roubo, de um terço até a metade, assim como a restrição de liberdade da vítima. Com emprego de arma de fogo, o aumento é de dois terços.",
    fonte: "Código Penal, art. 157, § 2º, II — questão própria" },
  { pergunta: "Homem quebra o vidro do carro estacionado para subtrair a bolsa que estava no banco. Sem violência contra pessoa, o crime é:",
    opcoes: ["Furto simples", "Furto qualificado pela destruição ou rompimento de obstáculo à subtração da coisa", "Roubo"],
    certa: 1,
    explicacao: "A força foi contra a coisa, não contra a pessoa: é furto, e qualificado pelo rompimento do obstáculo. Roubo exige violência ou grave ameaça contra a pessoa.",
    fonte: "Código Penal, art. 155, § 4º, I — questão própria" },
  { pergunta: "Destruir, inutilizar ou deteriorar coisa alheia, sem violência contra pessoa, configura em regra:",
    opcoes: ["Crime de dano", "Furto", "Apropriação indébita"],
    certa: 0,
    explicacao: "Dano é atingir a coisa alheia destruindo, inutilizando ou deteriorando, sem subtrair. Se o bem é patrimônio público ou há violência, o dano é qualificado.",
    fonte: "Código Penal, art. 163 — questão própria" },
  { pergunta: "Obter vantagem ilícita induzindo ou mantendo alguém em erro, mediante artifício ou outro meio fraudulento, em prejuízo alheio, é:",
    opcoes: ["Furto mediante fraude", "Estelionato", "Extorsão"],
    certa: 1,
    explicacao: "No estelionato a própria vítima, enganada, entrega o bem ou faz a transferência. Na extorsão há violência ou grave ameaça; no furto mediante fraude, a fraude serve para subtrair sem a vítima perceber.",
    fonte: "Código Penal, art. 171 — questão própria" },
  { pergunta: "Homem recebe o celular do vizinho emprestado para uma viagem e, na volta, vende o aparelho e fica com o dinheiro, sem nunca ter subtraído nada. O crime é:",
    opcoes: ["Furto", "Apropriação indébita", "Estelionato"],
    certa: 1,
    explicacao: "Ele já tinha a posse lícita da coisa e passou a agir como dono: apropriação indébita, reclusão de 1 a 4 anos e multa. Furto exige subtrair de quem detém; aqui a entrega foi voluntária.",
    fonte: "Código Penal, art. 168 — questão própria" },
  { pergunta: "Funcionário público se apropria de dinheiro público de que tem a posse em razão do cargo, para uso próprio. O crime é:",
    opcoes: ["Apropriação indébita", "Furto qualificado", "Peculato"],
    certa: 2,
    explicacao: "Quando quem se apropria é funcionário público e a posse vem do cargo, o crime é peculato, reclusão de 2 a 12 anos e multa, bem mais grave que a apropriação indébita comum. Desviar o bem em proveito próprio ou alheio também é peculato.",
    fonte: "Código Penal, art. 312 — questão própria" },
  { pergunta: "Homem mata a ex-companheira em contexto de violência doméstica e familiar. Hoje, o enquadramento é:",
    opcoes: ["Homicídio simples, com pena de 6 a 20 anos", "Feminicídio, crime autônomo com pena de reclusão de 20 a 40 anos", "Lesão corporal seguida de morte"],
    certa: 1,
    explicacao: "Desde a Lei 14.994/2024, matar mulher por razões da condição do sexo feminino, como na violência doméstica e familiar ou por menosprezo ou discriminação à condição de mulher, é feminicídio, crime autônomo com a pena de 20 a 40 anos de reclusão.",
    fonte: "Código Penal, art. 121-A (Lei 14.994/2024) — questão própria" },
  { pergunta: "Mulher espalha na vizinhança, sabendo que é mentira, que o vizinho furtou a bicicleta de uma criança. O crime é:",
    opcoes: ["Difamação", "Injúria", "Calúnia"],
    certa: 2,
    explicacao: "Imputar falsamente a alguém fato definido como crime é calúnia, com detenção de 6 meses a 2 anos e multa. Quem propala ou divulga a imputação sabendo que ela é falsa responde na mesma pena.",
    fonte: "Código Penal, art. 138 — questão própria" },
  { pergunta: "Homem entra, contra a vontade do morador, no quintal da casa dele e permanece lá se recusando a sair, sem violência. O crime é:",
    opcoes: ["Violação de domicílio, com detenção de 1 a 3 meses ou multa", "Furto tentado", "Nenhum, porque quintal não é casa"],
    certa: 0,
    explicacao: "Entrar ou permanecer em casa alheia ou em suas dependências, contra a vontade expressa ou tácita de quem de direito, é violação de domicílio. Se for durante a noite, em lugar ermo, com violência ou arma, ou por duas ou mais pessoas, a pena sobe para detenção de 6 meses a 2 anos.",
    fonte: "Código Penal, art. 150 — questão própria" },
  { pergunta: "Homem, com grave ameaça, obriga o vizinho a apagar um vídeo que a lei permitia gravar. O crime é:",
    opcoes: ["Ameaça simples", "Constrangimento ilegal, com detenção de 3 meses a 1 ano ou multa", "Desacato"],
    certa: 1,
    explicacao: "Constranger alguém, mediante violência ou grave ameaça, ou depois de reduzir sua capacidade de resistência, a não fazer o que a lei permite ou a fazer o que ela não manda é constrangimento ilegal. Se houver violência, as penas correspondentes se somam.",
    fonte: "Código Penal, art. 146 — questão própria" },
  { pergunta: "Homem tranca a companheira em casa por dois dias, impedindo que ela saia, sem pedir resgate. O crime é:",
    opcoes: ["Sequestro e cárcere privado, com reclusão de 1 a 3 anos, e a pena sobe para 2 a 5 anos porque a vítima é companheira do agente", "Extorsão mediante sequestro", "Violação de domicílio"],
    certa: 0,
    explicacao: "Privar alguém da liberdade mediante sequestro ou cárcere privado, sem finalidade de resgate, é o crime do art. 148. A pena é de 2 a 5 anos quando a vítima é ascendente, descendente, cônjuge ou companheiro do agente ou maior de 60 anos, entre outras hipóteses. Com pedido de resgate, o enquadramento muda para extorsão mediante sequestro.",
    fonte: "Código Penal, art. 148 — questão própria" },
  { pergunta: "Empregado de fazenda é submetido a jornada exaustiva e condições degradantes, sem poder sair por dívida com o empregador. O crime é:",
    opcoes: ["Redução a condição análoga à de escravo, com reclusão de 2 a 8 anos e multa, além da pena correspondente à violência", "Constrangimento ilegal simples", "Apenas infração trabalhista, sem crime"],
    certa: 0,
    explicacao: "Trabalhos forçados, jornada exaustiva, condições degradantes ou restrição de locomoção por dívida com o empregador ou preposto configuram redução a condição análoga à de escravo. Na ocorrência, registrar jornada, alojamento, dívida e impedimento de sair ajuda a provar o tipo.",
    fonte: "Código Penal, art. 149 — questão própria" },
  { pergunta: "Vizinho abre e lê carta fechada endereçada a outra pessoa, sem autorização. O crime é:",
    opcoes: ["Violação de domicílio", "Violação de correspondência, com detenção de 1 a 6 meses ou multa", "Divulgação de segredo profissional"],
    certa: 1,
    explicacao: "Devassar indevidamente o conteúdo de correspondência fechada dirigida a outrem é violação de correspondência. A Constituição também protege o sigilo da correspondência, e a pena aumenta se houver dano para outrem.",
    fonte: "Código Penal, art. 151 — questão própria" },
  { pergunta: "Pessoa que recebeu carta confidencial divulga o conteúdo, sem justa causa, podendo causar dano a terceiro. O crime é:",
    opcoes: ["Difamação", "Violação de correspondência", "Divulgação de segredo, com detenção de 1 a 6 meses ou multa"],
    certa: 2,
    explicacao: "Quem é destinatário ou detentor de documento particular ou correspondência confidencial e divulga o conteúdo sem justa causa, com possibilidade de dano a outrem, comete divulgação de segredo. É diferente de abrir correspondência alheia fechada, que é o art. 151.",
    fonte: "Código Penal, art. 153 — questão própria" },
  { pergunta: "Profissional revela, sem justa causa, segredo que conheceu em razão da profissão, podendo causar dano a outra pessoa. O crime é:",
    opcoes: ["Divulgação de segredo", "Violação do segredo profissional, com detenção de 3 meses a 1 ano ou multa, e só se procede mediante representação", "Violação de correspondência"],
    certa: 1,
    explicacao: "Segredo conhecido em razão de função, ministério, ofício ou profissão, revelado sem justa causa com possibilidade de dano, é violação do segredo profissional. A ação depende de representação.",
    fonte: "Código Penal, art. 154 — questão própria" },
  { pergunta: "Pessoa invade o celular de outra, sem autorização, para obter dados e informações. O crime é:",
    opcoes: ["Invasão de dispositivo informático, com reclusão de 1 a 4 anos e multa", "Furto simples", "Apenas infração administrativa"],
    certa: 0,
    explicacao: "Invadir dispositivo informático de uso alheio, conectado ou não à rede, para obter, adulterar ou destruir dados sem autorização, ou instalar vulnerabilidades para vantagem ilícita, é o art. 154-A. Se houver prejuízo econômico, a pena aumenta.",
    fonte: "Código Penal, art. 154-A — questão própria" },
  { pergunta: "Pessoa faz ligação clandestina e desvia energia elétrica da rede para a própria casa, sem pagar. Pelo Código Penal:",
    opcoes: ["Não é furto, porque energia não é coisa móvel", "É furto, porque a energia elétrica, ou qualquer outra que tenha valor econômico, é equiparada à coisa móvel", "É apenas infração administrativa da concessionária"],
    certa: 1,
    explicacao: "O Código Penal equipara à coisa móvel a energia elétrica e qualquer outra com valor econômico. Desviar energia para si é subtrair coisa alheia, e o registro da ligação clandestina e do consumo desviado ajuda a provar o fato.",
    fonte: "Código Penal, art. 155, § 3º — questão própria" },
  { pergunta: "Sócio subtrai, para si, bem comum da sociedade que estava legitimamente com o outro sócio. O crime é:",
    opcoes: ["Furto de coisa comum, que só se procede mediante representação", "Roubo, mesmo sem violência ou grave ameaça", "Nenhum crime, porque sócio pode pegar bem da sociedade quando quiser"],
    certa: 0,
    explicacao: "Condômino, co-herdeiro ou sócio que subtrai a coisa comum de quem legitimamente a detém comete furto de coisa comum, e o procedimento depende de representação. Não é punível a subtração de coisa comum fungível de valor que não exceda a quota do agente.",
    fonte: "Código Penal, art. 156 — questão própria" },
  { pergunta: "Pessoa subtrai a bolsa da vítima sem violência, mas logo depois emprega violência contra ela para assegurar a detenção da bolsa e fugir. O crime é:",
    opcoes: ["Furto simples, porque a subtração foi sem violência", "Roubo, porque incorre na mesma pena quem, logo depois de subtraída a coisa, emprega violência ou grave ameaça para assegurar a impunidade ou a detenção da coisa", "Apenas lesão corporal, sem crime contra o patrimônio"],
    certa: 1,
    explicacao: "É o roubo impróprio: a violência ou grave ameaça vem logo depois da subtração, para garantir a impunidade ou ficar com a coisa. No relatório, registrar a ordem dos fatos, subtração primeiro e violência em seguida, é o que mostra esse enquadramento.",
    fonte: "Código Penal, art. 157, § 1º — questão própria" },
  { pergunta: "Pessoa ameaça gravemente a vítima para obrigá-la a transferir dinheiro para a conta do agressor. Pelo Código Penal, a conduta é, em regra:",
    opcoes: ["Furto, porque houve subtração sem violência", "Extorsão, porque constrange alguém, mediante violência ou grave ameaça e com intuito de obter indevida vantagem econômica, a fazer alguma coisa", "Apenas ameaça, sem crime contra o patrimônio"],
    certa: 1,
    explicacao: "Na extorsão, a vantagem depende de uma conduta da vítima constrangida, como transferir o dinheiro, assinar ou entregar a senha. No roubo, o agente subtrai a coisa; aqui, ele obriga a vítima a agir.",
    fonte: "Código Penal, art. 158, caput — questão própria" },
  { pergunta: "Pessoa sequestra a vítima para exigir da família o pagamento de resgate como condição da libertação. O crime é:",
    opcoes: ["Sequestro e cárcere privado comum, sem finalidade patrimonial", "Extorsão mediante sequestro, porque sequestra pessoa com o fim de obter qualquer vantagem, como condição ou preço do resgate", "Furto qualificado pelo concurso de pessoas"],
    certa: 1,
    explicacao: "O que marca a extorsão mediante sequestro é a privação da liberdade como preço ou condição do resgate. Registrar exigência, valores, contatos e tempo de cativeiro ajuda a mostrar essa finalidade.",
    fonte: "Código Penal, art. 159, caput — questão própria" },
  { pergunta: "Pessoa exige, como garantia de dívida e abusando da situação do devedor, documento que pode dar causa a procedimento criminal contra ele. Pelo Código Penal, a conduta é:",
    opcoes: ["Extorsão indireta", "Furto qualificado", "Apropriação indébita"],
    certa: 0,
    explicacao: "Na extorsão indireta, a garantia da dívida é um documento capaz de gerar procedimento criminal contra a vítima ou terceiro, exigido ou recebido com abuso da situação dela. Não há subtração nem posse anterior lícita da coisa.",
    fonte: "Código Penal, art. 160 — questão própria" },
  { pergunta: "Pessoa desloca o marco que indica a linha divisória do terreno vizinho para apropriar-se de parte do imóvel alheio. O crime é:",
    opcoes: ["Dano", "Alteração de limites", "Furto de coisa comum"],
    certa: 1,
    explicacao: "Suprimir ou deslocar tapume, marco ou outro sinal de linha divisória para apropriar-se, no todo ou em parte, de coisa imóvel alheia é alteração de limites, no capítulo da usurpação.",
    fonte: "Código Penal, art. 161, caput — questão própria" },

];

function SimuladoBlocos({ questoes, intro }: { questoes: Questao[]; intro: string }) {
  const POR_BLOCO = 4;
  const blocos: Questao[][] = [];
  for (let i = 0; i < questoes.length; i += POR_BLOCO) blocos.push(questoes.slice(i, i + POR_BLOCO));
  const [bloco, setBloco] = useState(0);
  const [atual, setAtual] = useState(0);
  const [respostas, setRespostas] = useState<Record<number, number>>({});
  const [fim, setFim] = useState(false);
  const inicio = bloco * POR_BLOCO;
  const q = questoes[inicio + atual];
  const escolhida = respostas[inicio + atual];
  const acertos = questoes.filter((x, i) => respostas[i] === x.certa).length;
  const respondidas = Object.keys(respostas).length;
  function proxima() {
    if (atual + 1 < blocos[bloco].length) setAtual(atual + 1);
    else if (bloco + 1 < blocos.length) { setBloco(bloco + 1); setAtual(0); }
    else setFim(true);
  }
  function refazer() { setBloco(0); setAtual(0); setRespostas({}); setFim(false); }
  if (fim) return (
    <div aria-label="Resultado do simulado">
      <p className="text-sm text-[var(--dim)]">{intro}</p>
      <div className="mt-3 rounded-2xl bg-[#0b2239] p-5 text-center text-white">
        <p className="text-sm font-bold uppercase tracking-wide text-white/70">Resultado</p>
        <p className="mt-1 font-[family-name:var(--font-display)] text-4xl font-extrabold">
          {acertos} de {questoes.length}
        </p>
        <p className="mt-1 text-sm text-white/80">
          {acertos === questoes.length ? "Fechou o simulado. É esse o padrão."
            : "Refaça os blocos e confira os comentários das que errou."}
        </p>
      </div>
      <button type="button" onClick={refazer} className={`${btnCls} mt-4`}>Refazer o simulado</button>
    </div>
  );
  return (
    <div aria-label="Simulado comentado">
      <p className="text-sm text-[var(--dim)]">{intro}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {blocos.map((b, i) => {
          const feitas = b.filter((_, j) => respostas[i * POR_BLOCO + j] !== undefined).length;
          return (
            <button key={i} type="button"
              onClick={() => { setBloco(i); setAtual(0); }}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                i === bloco ? "bg-[#0b2239] text-white" : "bg-[var(--surface-muted)]"}`}>
              Bloco {i + 1} · {feitas}/{b.length}
            </button>
          );
        })}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]">
        <div className="h-full rounded-full bg-[var(--brand-orange)] transition-all"
          style={{ width: `${questoes.length ? (respondidas / questoes.length) * 100 : 0}%` }} />
      </div>
      <p className="mt-2 text-xs font-bold text-[var(--dim)]">
        Bloco {bloco + 1} de {blocos.length} · Pergunta {atual + 1} de {blocos[bloco].length}
        {respondidas > 0 && <> · {acertos} certas até aqui</>}
      </p>
      <div className="mt-3 rounded-xl border border-[var(--border)] p-4">
        <p className="font-bold">{inicio + atual + 1}. {q.pergunta}</p>
        <div className="mt-3 grid gap-2">
          {q.opcoes.map((opcao, j) => {
            const marcada = escolhida === j;
            const certa = escolhida !== undefined && j === q.certa;
            return (
              <button key={opcao} type="button" disabled={escolhida !== undefined}
                onClick={() => setRespostas((r) => ({ ...r, [inicio + atual]: j }))}
                className={`rounded-xl border px-3 py-3 text-left text-sm ${
                  certa ? "border-green-600 bg-green-50 font-bold text-green-900 dark:bg-green-950 dark:text-green-100"
                  : marcada ? "border-red-500 bg-red-50 font-bold text-red-900 dark:bg-red-950 dark:text-red-100"
                  : "border-[var(--border)] bg-[var(--surface)]"}`}>
                {opcao}
              </button>
            );
          })}
        </div>
        {escolhida !== undefined && (
          <>
            <p className="mt-3 flex gap-2 text-sm text-[var(--dim)]">
              <BadgeCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--brand-orange)]" />
              <span>{q.explicacao}
                <span className="mt-1 block font-bold text-[var(--text)]">Fonte: {q.fonte}.</span>
              </span>
            </p>
            <button type="button" onClick={proxima} className={`${btnCls} mt-4 w-full`}>
              {atual + 1 < blocos[bloco].length ? "Próxima pergunta"
                : bloco + 1 < blocos.length ? "Próximo bloco" : "Ver o resultado"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function SimuladoAbordagem({ questoes = QUESTOES, intro }: { questoes?: Questao[]; intro?: string } = {}) {
  const [respostas, setRespostas] = useState<Record<number, number>>({});
  const respondidas = Object.keys(respostas).length;
  const acertos = questoes.filter((q, i) => respostas[i] === q.certa).length;
  return (
    <div aria-label="Simulado de abordagem ao CAC">
      <p className="text-sm text-[var(--dim)]">
        {intro ?? "Situações reais de rua, com gabarito explicado e fonte. Estudo para conferir antes de autuar."}
        {respondidas > 0 && (
          <>
            {" "}
            <strong>
              {acertos} de {respondidas} certas.
            </strong>
          </>
        )}
      </p>
      <div className="mt-3 space-y-4">
        {questoes.map((q, i) => {
          const escolhida = respostas[i];
          return (
            <div key={q.pergunta} className="rounded-xl border border-[var(--border)] p-3">
              <p className="text-sm font-bold">
                {i + 1}. {q.pergunta}
              </p>
              <div className="mt-2 grid gap-2">
                {q.opcoes.map((opcao, j) => {
                  const marcada = escolhida === j;
                  const certa = escolhida !== undefined && j === q.certa;
                  return (
                    <button
                      key={opcao}
                      type="button"
                      onClick={() => setRespostas((r) => ({ ...r, [i]: j }))}
                      className={`rounded-xl border px-3 py-2.5 text-left text-sm ${
                        certa
                          ? "border-green-600 bg-green-50 font-bold text-green-900 dark:bg-green-950 dark:text-green-100"
                          : marcada
                            ? "border-red-500 bg-red-50 font-bold text-red-900 dark:bg-red-950 dark:text-red-100"
                            : "border-[var(--border)] bg-[var(--surface)]"
                      }`}
                    >
                      {opcao}
                    </button>
                  );
                })}
              </div>
              {escolhida !== undefined && (
                <p className="mt-2 flex gap-2 text-sm text-[var(--dim)]">
                  <BadgeCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--brand-orange)]" />
                  <span>
                    {q.explicacao}
                    <span className="mt-1 block font-bold text-[var(--text)]">
                      Fonte: {q.fonte}.
                    </span>
                  </span>
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}


// Escala de servico (Felipe, 14/12/2026): padrao de plantao, proximo
// servico, folgas e anotacao de troca, guardado no aparelho.
type ServicoDia = {
  id: number; data: string; tipo: string; hora: string; local: string; valor: string; duracao?: string;
};

function corTipo(tipo: string): string {
  const cores: Record<string, string> = {
    "PROEIS": "#ef4444", "Segurança Presente": "#f59e0b", "RAS": "#ec4899",
    "Serviço extra": "#3b82f6", "Plantão extra": "#8b5cf6",
    "Sobreaviso": "#14b8a6", "Troca de serviço": "#64748b",
  };
  return cores[tipo] ?? "#0b2239";
}

function EscalaServico() {
  const [padrao, setPadrao] = useState(
    () => localStorage.getItem("spq-policial-escala-padrao") || "24x72",
  );
  const [inicio, setInicio] = useState(
    () => localStorage.getItem("spq-policial-escala-inicio") || "",
  );
  const [hora, setHora] = useState(
    () => localStorage.getItem("spq-policial-escala-hora") || "07:00",
  );
  const [troca, setTroca] = useState(
    () => localStorage.getItem("spq-policial-escala-troca") || "",
  );
  const [servicos, setServicos] = useState<ServicoDia[]>(() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-servicos") || "[]"); }
    catch { return []; }
  });
  const hoje = new Date();
  const [mesRef, setMesRef] = useState(
    `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`,
  );
  const [diaSel, setDiaSel] = useState(hoje.toISOString().slice(0, 10));
  const [form, setForm] = useState({ tipo: "RAS", hora: "18:00", local: "", valor: "", duracao: "8" });
  const [lembrete, setLembrete] = useState(
    () => localStorage.getItem("spq-policial-lembrete") || "12",
  );
  const [praca, setPraca] = useState(
    () => localStorage.getItem("spq-policial-praca") || "",
  );
  const [trabalho, descanso] = padrao.split("x").map(Number);
  const ciclo = (trabalho || 24) + (descanso || 72);

  function ehPlantao(dia: Date): boolean {
    if (!inicio) return false;
    const base = new Date(`${inicio}T00:00:00`).getTime();
    const diffH = (dia.getTime() - base) / 3600_000;
    const pos = ((diffH % ciclo) + ciclo) % ciclo;
    return pos < (trabalho || 24);
  }
  const proximos: { inicio: Date; fim: Date }[] = [];
  if (inicio) {
    let t = new Date(`${inicio}T${hora || "07:00"}:00`).getTime();
    const agora = Date.now();
    while (t + (trabalho || 24) * 3600_000 < agora) t += ciclo * 3600_000;
    for (let i = 0; i < 6; i++) {
      proximos.push({ inicio: new Date(t), fim: new Date(t + (trabalho || 24) * 3600_000) });
      t += ciclo * 3600_000;
    }
  }
  const fmt = (d: Date) =>
    d.toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const [ano, mes] = mesRef.split("-").map(Number);
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const primeiroDiaSemana = new Date(ano, mes - 1, 1).getDay();
  const nomeMes = new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  function mudarMes(delta: number) {
    const d = new Date(ano, mes - 1 + delta, 1);
    setMesRef(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const servicosDoMes = servicos.filter((x) => x.data.startsWith(mesRef));
  const totalMes = servicosDoMes.reduce((soma, x) => soma + (Number(x.valor.replace(",", ".")) || 0), 0);
  const doDia = servicos.filter((x) => x.data === diaSel);

  function salvarServicos(lista: ServicoDia[]) {
    setServicos(lista);
    localStorage.setItem("spq-policial-servicos", JSON.stringify(lista));
  }
  function adicionarServico() {
    salvarServicos([...servicos, { id: Date.now(), data: diaSel, ...form }]
      .sort((a, b) => a.data.localeCompare(b.data)));
    setForm({ ...form, local: "", valor: "" });
  }
  function compartilharMes() {
    const linhas = [`Minha escala de ${nomeMes} (${padrao})`];
    for (let d = 1; d <= diasNoMes; d++) {
      const dia = new Date(ano, mes - 1, d);
      const iso = `${mesRef}-${String(d).padStart(2, "0")}`;
      const extras = servicos.filter((x) => x.data === iso)
        .map((x) => ` + ${x.tipo} ${x.hora}`).join("");
      linhas.push(`${String(d).padStart(2, "0")} ${dia.toLocaleDateString("pt-BR", { weekday: "short" })}: ${ehPlantao(dia) ? "PLANTÃO" : "folga"}${extras}`);
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(linhas.join("\n"))}`, "_blank");
  }
  function baixarAgenda() {
    const fmtIcs = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const eventos: string[] = [];
    let t = new Date(`${inicio}T${hora || "07:00"}:00`).getTime();
    const agora = Date.now();
    while (t + (trabalho || 24) * 3600_000 < agora) t += ciclo * 3600_000;
    const limite = agora + 90 * 24 * 3600_000;
    let n = 0;
    while (t < limite) {
      eventos.push([
        "BEGIN:VEVENT",
        `UID:plantao-${t}@tirofacil.com.br`,
        `DTSTAMP:${fmtIcs(new Date())}`,
        `DTSTART:${fmtIcs(new Date(t))}`,
        `DTEND:${fmtIcs(new Date(t + (trabalho || 24) * 3600_000))}`,
        `SUMMARY:Plantão ${padrao} — Tiro Fácil`,
        "BEGIN:VALARM", "ACTION:DISPLAY",
        `TRIGGER:-PT${lembrete}H`,
        "DESCRIPTION:Seu plantão está chegando",
        "END:VALARM", "END:VEVENT",
      ].join("\r\n"));
      t += ciclo * 3600_000; n++;
      if (n > 200) break;
    }
    for (const x of servicos) {
      const ini = new Date(`${x.data}T${x.hora || "07:00"}:00`);
      eventos.push([
        "BEGIN:VEVENT",
        `UID:servico-${x.id}@tirofacil.com.br`,
        `DTSTAMP:${fmtIcs(new Date())}`,
        `DTSTART:${fmtIcs(ini)}`,
        `DTEND:${fmtIcs(new Date(ini.getTime() + 3600_000))}`,
        `SUMMARY:${x.tipo}${x.local ? ` — ${x.local}` : ""} — Tiro Fácil`,
        "BEGIN:VALARM", "ACTION:DISPLAY",
        `TRIGGER:-PT${lembrete}H`,
        `DESCRIPTION:${x.tipo} chegando`,
        "END:VALARM", "END:VEVENT",
      ].join("\r\n"));
    }
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tiro Facil//Escala//PT-BR",
      ...eventos, "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url; a.download = "minha-escala-tiro-facil.ics"; a.click();
    URL.revokeObjectURL(url);
  }
  const [diasPagamento, setDiasPagamento] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-dias-pagamento") || "{}"); }
    catch { return {}; }
  });
  function salvarDiaPagamento(tipo: string, dia: string) {
    const novo = { ...diasPagamento, [tipo]: dia };
    setDiasPagamento(novo);
    localStorage.setItem("spq-policial-dias-pagamento", JSON.stringify(novo));
  }
  const anosPraca = praca
    ? Math.floor((Date.now() - new Date(`${praca}T00:00:00`).getTime()) / (365.25 * 24 * 3600_000))
    : null;

  return (
    <div aria-label="Escala de serviço">
      <p className="text-sm text-[var(--dim)]">
        Informe seu padrão de plantão e um dia de plantão seu: o calendário
        pinta plantão e folga, você lança serviço extra, troca e valor por
        dia, e vê quanto entra no mês. Fica guardado neste aparelho.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0 sm:grid-cols-3">
        <div>
          <label htmlFor="esc-padrao" className={labelCls}>Padrão de escala</label>
          <select id="esc-padrao" value={padrao} className={inputCls}
            onChange={(e) => { setPadrao(e.target.value); localStorage.setItem("spq-policial-escala-padrao", e.target.value); }}>
            <option value="12x36">12x36</option>
            <option value="12x60">12x60</option>
            <option value="24x48">24x48</option>
            <option value="24x72">24x72</option>
            <option value="24x96">24x96</option>
          </select>
        </div>
        <div>
          <label htmlFor="esc-inicio" className={labelCls}>Dia de um plantão seu</label>
          <input id="esc-inicio" type="date" value={inicio} className={inputCls}
            onChange={(e) => { setInicio(e.target.value); localStorage.setItem("spq-policial-escala-inicio", e.target.value); }} />
        </div>
        <div>
          <label htmlFor="esc-hora" className={labelCls}>Hora de entrada</label>
          <input id="esc-hora" type="time" value={hora} className={inputCls}
            onChange={(e) => { setHora(e.target.value); localStorage.setItem("spq-policial-escala-hora", e.target.value); }} />
        </div>
      </div>

      {proximos.length > 0 && (
        <div className="mt-4 rounded-2xl bg-gradient-to-br from-[#0b2239] to-[#16406e] p-4 text-white shadow-md">
          <p className="text-xs font-bold uppercase tracking-wide text-orange-300">Próximo plantão</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-extrabold capitalize">
            {fmt(proximos[0].inicio)}
          </p>
          <p className="text-sm text-white/85">
            até {fmt(proximos[0].fim)} · depois, folga de {descanso}h ·
            lembrete {lembrete}h antes
          </p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0b2239] px-3 py-1.5 text-white">
          <span className="h-2.5 w-2.5 rounded-sm bg-white/70" /> Plantão
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--dim)]" /> Folga
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1.5 text-orange-800 dark:bg-orange-950 dark:text-orange-200">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-orange)]" /> Serviço lançado
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <button type="button" onClick={() => mudarMes(-1)} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-bold" aria-label="Mês anterior">←</button>
        <p className="font-[family-name:var(--font-display)] text-base font-extrabold capitalize">{nomeMes}</p>
        <button type="button" onClick={() => mudarMes(1)} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-bold" aria-label="Mês seguinte">→</button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[var(--dim)]">
        {["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: primeiroDiaSemana }).map((_, i) => <span key={`v${i}`} />)}
        {Array.from({ length: diasNoMes }, (_, i) => i + 1).map((d) => {
          const dia = new Date(ano, mes - 1, d);
          const iso = `${mesRef}-${String(d).padStart(2, "0")}`;
          const plantao = ehPlantao(dia);
          const temExtra = servicos.some((x) => x.data === iso);
          const hojeIso = iso === hoje.toISOString().slice(0, 10);
          return (
            <button key={d} type="button" onClick={() => setDiaSel(iso)}
              className={`relative flex min-h-14 flex-col items-center justify-center rounded-xl text-base font-extrabold transition ${
                plantao
                  ? "bg-gradient-to-br from-[#0b2239] to-[#16406e] text-white shadow-sm"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              } ${diaSel === iso ? "ring-[3px] ring-[var(--brand-orange)]" : ""} ${hojeIso ? "outline outline-2 outline-dashed outline-[var(--brand-orange)]" : ""}`}>
              {d}
              <span className={`text-[8px] font-bold uppercase ${plantao ? "text-orange-300" : "text-[var(--dim)]"}`}>
                {hojeIso ? "hoje" : plantao ? "plantão" : "folga"}
              </span>
              {temExtra && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-[var(--brand-orange)] ring-2 ring-white" aria-label="tem serviço lançado" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-xs text-[var(--dim)]">
        Toque num dia para lançar ou ver o serviço dele.
      </p>

      <div className="mt-4 rounded-2xl border-2 border-[var(--brand-orange)] p-4">
        <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
          Dia {diaSel.split("-").reverse().join("/")}
          {inicio ? (ehPlantao(new Date(`${diaSel}T00:00:00`)) ? " — plantão" : " — folga") : ""}
        </p>
        {doDia.map((x) => (
          <p key={x.id} className="mt-2 flex items-center justify-between gap-2 text-sm">
            <span>{x.tipo} · {x.hora}{x.local ? ` · ${x.local}` : ""}{x.valor ? ` · ${brl(Number(x.valor.replace(",", ".")) || 0)}` : ""}</span>
            <button type="button" aria-label="Apagar serviço"
              onClick={() => salvarServicos(servicos.filter((y) => y.id !== x.id))}
              className="rounded-full p-1.5 text-[var(--dim)] hover:bg-[var(--surface-muted)]">
              <Trash2 aria-hidden="true" className="h-4 w-4" />
            </button>
          </p>
        ))}
        <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0 sm:grid-cols-4">
          <div>
            <label htmlFor="srv-tipo" className={labelCls}>Tipo de serviço</label>
            <select id="srv-tipo" value={form.tipo} className={inputCls}
              onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
              <option>RAS</option><option>PROEIS</option><option>Segurança Presente</option><option>Serviço extra</option>
              <option>Plantão extra</option><option>Sobreaviso</option><option>Troca de serviço</option>
            </select>
          </div>
          <div>
            <label htmlFor="srv-hora" className={labelCls}>Hora</label>
            <input id="srv-hora" type="time" value={form.hora} className={inputCls}
              onChange={(e) => setForm({ ...form, hora: e.target.value })} />
          </div>
          <div>
            <label htmlFor="srv-duracao" className={labelCls}>Duração</label>
            <select id="srv-duracao" value={form.duracao} className={inputCls}
              onChange={(e) => setForm({ ...form, duracao: e.target.value })}>
              <option value="6">6 horas</option><option value="8">8 horas</option>
              <option value="12">12 horas</option><option value="24">24 horas</option>
            </select>
          </div>
          <div>
            <label htmlFor="srv-local" className={labelCls}>Local</label>
            <input id="srv-local" value={form.local} className={inputCls} placeholder="Unidade, bairro"
              onChange={(e) => setForm({ ...form, local: e.target.value })} />
          </div>
          <div>
            <label htmlFor="srv-valor" className={labelCls}>Valor (R$)</label>
            <input id="srv-valor" inputMode="decimal" value={form.valor} className={inputCls} placeholder="Ex.: 383,05"
              onChange={(e) => setForm({ ...form, valor: e.target.value })} />
          </div>
        </div>
        <button type="button" onClick={adicionarServico} className={`${btnCls} mt-3`}>
          <Plus aria-hidden="true" className="mr-1 inline h-4 w-4" />Lançar neste dia
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-xs text-[var(--dim)]">Serviços no mês</p>
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">{servicosDoMes.length}</p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-xs text-[var(--dim)]">Vai entrar no mês</p>
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">{brl(totalMes)}</p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-xs text-[var(--dim)]">Plantões no mês</p>
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">
            {Array.from({ length: diasNoMes }, (_, i) => new Date(ano, mes - 1, i + 1)).filter(ehPlantao).length}
          </p>
        </div>
      </div>

      {servicosDoMes.length > 0 && (
        <div className="mt-4">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
            Resumo de <span className="capitalize">{nomeMes}</span>
          </p>
          <div className="mt-2 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
            {Object.entries(
              servicosDoMes.reduce<Record<string, { n: number; soma: number }>>((acc, x) => {
                const a = acc[x.tipo] ?? { n: 0, soma: 0 };
                a.n++; a.soma += Number(x.valor.replace(",", ".")) || 0;
                acc[x.tipo] = a; return acc;
              }, {}),
            ).map(([tipo, a]) => (
              <div key={tipo} className="flex items-center gap-3 py-3">
                <span className="h-9 w-9 shrink-0 rounded-[10px]" style={{ background: corTipo(tipo) }} />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{tipo}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {a.n} {a.n === 1 ? "lançamento" : "lançamentos"}
                  </span>
                </span>
                <strong>{brl(a.soma)}</strong>
              </div>
            ))}
            <div className="flex items-center justify-between py-3">
              <span className="font-[family-name:var(--font-display)] font-extrabold">Total</span>
              <strong className="font-[family-name:var(--font-display)] text-lg">{brl(totalMes)}</strong>
            </div>
          </div>
          <p className="mt-4 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
            Lançamentos · {servicosDoMes.length} lançados
          </p>
          <div className="mt-2 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
            {[...servicosDoMes].sort((a, b) => a.data.localeCompare(b.data)).map((x) => {
              const futuro = x.data > hoje.toISOString().slice(0, 10);
              const fim = new Date(new Date(`${x.data}T${x.hora || "07:00"}:00`).getTime() + (Number(x.duracao) || 8) * 3600_000);
              return (
                <div key={x.id} className="flex items-center gap-3 py-3">
                  <span className="h-9 w-9 shrink-0 rounded-[10px]" style={{ background: corTipo(x.tipo) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold capitalize">
                      {new Date(`${x.data}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}
                    </span>
                    <span className="block truncate text-xs text-[var(--dim)]">
                      {x.tipo} · {x.duracao || 8}h · {x.hora} - {String(fim.getHours()).padStart(2, "0")}:{String(fim.getMinutes()).padStart(2, "0")}
                      {x.local ? ` · ${x.local}` : ""}
                    </span>
                  </span>
                  <span className="text-right">
                    <strong className={futuro ? "text-orange-500" : "text-emerald-500"}>
                      {brl(Number(x.valor.replace(",", ".")) || 0)}
                    </strong>
                    {futuro && <span className="block text-xs text-orange-500">previsto</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {servicosDoMes.length > 0 && (
        <div className="mt-4 rounded-2xl border border-[var(--border)] p-4">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
            Quando cai o dinheiro
          </p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Informe o dia do mês em que cada serviço costuma pagar: a
            plataforma mostra a próxima data e quanto entra em cada uma.
          </p>
          <div className="mt-3 space-y-3">
            {Object.entries(
              servicosDoMes.reduce<Record<string, number>>((acc, x) => {
                acc[x.tipo] = (acc[x.tipo] ?? 0) + (Number(x.valor.replace(",", ".")) || 0);
                return acc;
              }, {}),
            ).map(([tipo, soma]) => {
              const dia = Number(diasPagamento[tipo]) || 0;
              let proxima = "";
              if (dia >= 1 && dia <= 31) {
                const d = new Date(hoje.getFullYear(), hoje.getMonth(), dia);
                if (d.getTime() < hoje.getTime()) d.setMonth(d.getMonth() + 1);
                proxima = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
              }
              return (
                <div key={tipo} className="flex items-center gap-3">
                  <span className="h-9 w-9 shrink-0 rounded-[10px]" style={{ background: corTipo(tipo) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{tipo} · {brl(soma)}</span>
                    <span className="block text-xs text-[var(--dim)]">
                      {proxima ? `Próximo pagamento: ${proxima}` : "Informe o dia que costuma cair"}
                    </span>
                  </span>
                  <label className="flex items-center gap-1 text-xs font-bold">
                    dia
                    <input type="number" min={1} max={31} inputMode="numeric"
                      value={diasPagamento[tipo] ?? ""}
                      onChange={(e) => salvarDiaPagamento(tipo, e.target.value)}
                      className="w-16 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-sm"
                      aria-label={`Dia do pagamento de ${tipo}`} />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <div>
          <label htmlFor="esc-lembrete" className={labelCls}>Lembrar do plantão</label>
          <select id="esc-lembrete" value={lembrete} className={inputCls}
            onChange={(e) => { setLembrete(e.target.value); localStorage.setItem("spq-policial-lembrete", e.target.value); }}>
            <option value="2">2 horas antes</option>
            <option value="12">12 horas antes</option>
            <option value="24">1 dia antes</option>
          </select>
        </div>
        <div>
          <label htmlFor="esc-praca" className={labelCls}>Data de praça</label>
          <input id="esc-praca" type="date" value={praca} className={inputCls}
            onChange={(e) => { setPraca(e.target.value); localStorage.setItem("spq-policial-praca", e.target.value); }} />
        </div>
      </div>
      {anosPraca !== null && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          {anosPraca} anos de serviço pela data de praça. Estimativa apenas:
          reserva e promoção oficiais são as da sua corporação (no Rio, a DGP).
        </p>
      )}
      <div className="mt-4">
        <label htmlFor="esc-troca" className={labelCls}>Troca de serviço combinada</label>
        <textarea id="esc-troca" value={troca} rows={3} className={inputCls}
          placeholder="Ex.: troquei o plantão de sábado com o Sd. Fulano, pago no dia 20."
          onChange={(e) => { setTroca(e.target.value); localStorage.setItem("spq-policial-escala-troca", e.target.value); }} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={compartilharMes} className={btnCls}>
          Enviar minha escala do mês no WhatsApp
        </button>
        <button type="button" onClick={baixarAgenda} disabled={!inicio}
          className="rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-50">
          Colocar na agenda do celular
        </button>
      </div>
      <p className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-bold leading-relaxed text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        Mudou a escala ou lançou serviço novo? É só clicar em “Colocar na
        agenda do celular” de novo e abrir o arquivo: a escala nova entra
        atualizada na agenda do celular.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        O botão baixa um arquivo com os plantões dos próximos 3 meses, os
        serviços lançados e o lembrete que você escolheu. Funciona no
        iPhone, no Android e no Google Agenda.
      </p>
    </div>
  );
}

// Cartao Relatorio e Depoimentos (dica da Alexia, aprovada por Felipe em
// 15/12/2026): relatorio de servico preenchivel e depoimentos prestados,
// tudo guardado so neste aparelho, como Financas e Contatos, por ser dado
// sensivel de ocorrencia. Modelos nao substituem o sistema oficial.
type RegistroSalvo = { id: number; titulo: string; data: string; texto: string };
type DepoimentoPrestado = {
  id: number; data: string; local: string; orgao: string; numero: string;
  ouviu: string; resumo: string; proximo: string;
};

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const raw = localStorage.getItem(chave);
    return raw ? { ...padrao, ...JSON.parse(raw) } : padrao;
  } catch { return padrao; }
}
function lerLista<T>(chave: string): T[] {
  try {
    const dados = JSON.parse(localStorage.getItem(chave) || "[]");
    return Array.isArray(dados) ? dados : [];
  } catch { return []; }
}
function dataBr(iso: string): string {
  if (!iso) return "[data]";
  const [a, m, d] = iso.split("-");
  return d && m && a ? `${d}/${m}/${a}` : iso;
}
function v(valor: string, rotulo: string): string {
  return valor.trim() || `[${rotulo}]`;
}

const MODELOS_SERVICO = [
  { id: "geral", titulo: "Ocorrência geral" },
  { id: "cac", titulo: "Abordagem ao CAC" },
  { id: "prisao", titulo: "Prisão, apreensão e condução" },
  { id: "objeto", titulo: "Apreensão de objeto/arma" },
] as const;
type ModeloServico = (typeof MODELOS_SERVICO)[number]["id"];

const RELATORIO_VAZIO = {
  modelo: "geral" as ModeloServico, data: "", hora: "", unidade: "",
  guarnicao: "", natureza: "", local: "", conhecimento: "acionamento via COPOM/190",
  fato: "", envolvidos: "", objetos: "", providencias: "", destino: "",
  policial: "",
};
const TERMO_VAZIO = {
  data: "", local: "", nome: "", idade: "", estadoCivil: "", residencia: "",
  profissao: "", trabalho: "", relacao: "", relato: "", ciencia: "",
};
const PRESTADO_VAZIO = {
  data: "", local: "", orgao: "", numero: "", ouviu: "", resumo: "", proximo: "",
};

function textoRelatorio(f: typeof RELATORIO_VAZIO): string {
  const abertura = `No dia ${dataBr(f.data)}, às ${v(f.hora, "hora")}, a guarnição ${v(f.unidade, "unidade/viatura")}, composta por ${v(f.guarnicao, "policiais da guarnição")}, em ${v(f.conhecimento, "como tomou conhecimento")}, no local ${v(f.local, "local")}`;
  const fecho = f.policial.trim() ? `\n\n${f.policial.trim()}` : "\n\n[Nome, posto/graduação e matrícula do policial].";
  if (f.modelo === "cac") {
    return `Relatório de serviço — abordagem ao CAC.\n\n${abertura}, abordou ${v(f.envolvidos, "nome e documento do abordado")}. ${v(f.fato, "documentos apresentados e o que foi conferido: identidade, CR, CRAF de cada arma, guia de tráfego, trajeto, validade e transporte desmuniciado em case, sem pronto uso")}. Arma(s) conferida(s): ${v(f.objetos, "arma, calibre e nº de série")}. Providências adotadas: ${v(f.providencias, "liberação no local ou providência adotada")}. Destino: ${v(f.destino, "liberado no local/delegacia")}.${fecho}`;
  }
  if (f.modelo === "prisao") {
    return `Relatório de serviço — prisão/apreensão e condução.\n\nTrata-se de ocorrência de ${v(f.natureza, "natureza da ocorrência")}. ${abertura}, constatou que ${v(f.fato, "fato constatado, com clareza e sem opinião pessoal")}. Envolvido(s): ${v(f.envolvidos, "nome, documento e qualificação dos envolvidos")}. Objetos apreendidos: ${v(f.objetos, "objetos apreendidos, ou nenhum")}. Diante dos fatos, foram adotadas as seguintes providências: ${v(f.providencias, "prisão/apreensão, busca, algemamento se houve e motivo, e demais providências")}. O(s) envolvido(s) e os objetos apreendidos foram conduzidos a ${v(f.destino, "delegacia/destino")}, para as medidas cabíveis.${fecho}`;
  }
  if (f.modelo === "objeto") {
    return `Relatório de serviço — apreensão de objeto/arma.\n\nTrata-se de ocorrência de ${v(f.natureza, "natureza da ocorrência")}. ${abertura}, constatou que ${v(f.fato, "como o objeto/arma foi encontrado e em que condições estava")}. Envolvido(s): ${v(f.envolvidos, "nome, documento e qualificação dos envolvidos")}. Foi apreendido: ${v(f.objetos, "descrição completa do objeto/arma, calibre, nº de série, munições e lacre, se houver")}. Providências adotadas: ${v(f.providencias, "apreensão, preservação e demais providências")}. O material apreendido foi encaminhado a ${v(f.destino, "delegacia/destino")}, para as medidas cabíveis.${fecho}`;
  }
  return `Relatório de serviço.\n\nTrata-se de ocorrência de ${v(f.natureza, "natureza da ocorrência")}. ${abertura}, constatou que ${v(f.fato, "fato constatado, com clareza e sem opinião pessoal")}. Envolvido(s): ${v(f.envolvidos, "envolvidos")}. Objetos apreendidos: ${v(f.objetos, "objetos apreendidos, ou nenhum")}. Diante disso, foram adotadas as seguintes providências: ${v(f.providencias, "providências adotadas")}. Os envolvidos e os objetos apreendidos foram encaminhados a ${v(f.destino, "delegacia, hospital, liberação ou outro destino")}, para as medidas cabíveis.${fecho}`;
}

function textoTermo(f: typeof TERMO_VAZIO): string {
  return `Termo de depoimento.\n\nAos ${dataBr(f.data)}, em ${v(f.local, "unidade/delegacia")}, compareceu ${v(f.nome, "nome completo")}, ${v(f.idade, "idade")}, ${v(f.estadoCivil, "estado civil")}, residente em ${v(f.residencia, "endereço")}, ${v(f.profissao, "profissão")}, local de trabalho ${v(f.trabalho, "local de trabalho")}, relação com as partes: ${v(f.relacao, "relação com as partes, ou nenhuma")}, o qual, sob palavra de honra, prometeu dizer a verdade do que soubesse e lhe fosse perguntado. Declarou que ${v(f.relato, "relato do que sabe")}, esclarecendo que tomou conhecimento dos fatos porque ${v(f.ciencia, "razões da ciência")}. Nada mais havendo, encerra-se o presente termo.`;
}

function RelatorioDepoimentos() {
  const [subaba, setSubaba] = useState<"relatorio" | "depoimentos">("relatorio");
  const [rel, setRel] = useState(() => lerLocal("spq-policial-relatorio-rascunho", RELATORIO_VAZIO));
  const [termo, setTermo] = useState(() => lerLocal("spq-policial-termo-rascunho", TERMO_VAZIO));
  const [prestado, setPrestado] = useState(PRESTADO_VAZIO);
  const [salvos, setSalvos] = useState<RegistroSalvo[]>(() => lerLista("spq-policial-relatorios-salvos"));
  const [historico, setHistorico] = useState<DepoimentoPrestado[]>(() => lerLista("spq-policial-depoimentos-prestados"));
  const [copiado, setCopiado] = useState("");
  const [aviso, setAviso] = useState("");

  function mudarRel(campo: keyof typeof RELATORIO_VAZIO, valor: string) {
    const novo = { ...rel, [campo]: valor };
    setRel(novo);
    localStorage.setItem("spq-policial-relatorio-rascunho", JSON.stringify(novo));
  }
  function mudarTermo(campo: keyof typeof TERMO_VAZIO, valor: string) {
    const novo = { ...termo, [campo]: valor };
    setTermo(novo);
    localStorage.setItem("spq-policial-termo-rascunho", JSON.stringify(novo));
  }
  async function copiar(chave: string, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(chave);
      setAviso("Texto copiado. Cole onde precisar e confira antes de enviar.");
    } catch {
      setAviso("Não consegui copiar automaticamente neste aparelho. Selecione o texto da prévia e copie manualmente.");
    }
  }
  function salvarRegistro(titulo: string, data: string, texto: string) {
    const novo = [{ id: Date.now(), titulo, data, texto }, ...salvos];
    setSalvos(novo);
    localStorage.setItem("spq-policial-relatorios-salvos", JSON.stringify(novo));
    setAviso("Salvo neste aparelho.");
  }
  function apagarRegistro(id: number) {
    const novo = salvos.filter((r) => r.id !== id);
    setSalvos(novo);
    localStorage.setItem("spq-policial-relatorios-salvos", JSON.stringify(novo));
  }
  function registrarPrestado() {
    const novo = [{ id: Date.now(), ...prestado }, ...historico];
    setHistorico(novo);
    localStorage.setItem("spq-policial-depoimentos-prestados", JSON.stringify(novo));
    setPrestado(PRESTADO_VAZIO);
    setAviso("Depoimento registrado no histórico deste aparelho.");
  }
  function apagarPrestado(id: number) {
    const novo = historico.filter((r) => r.id !== id);
    setHistorico(novo);
    localStorage.setItem("spq-policial-depoimentos-prestados", JSON.stringify(novo));
  }

  const campoRel = (
    campo: keyof typeof RELATORIO_VAZIO, rotulo: string,
    opcoes?: { tipo?: string; placeholder?: string; linhas?: number; largo?: boolean },
  ) => (
    <div key={campo} className={opcoes?.linhas || opcoes?.largo ? "col-span-2" : ""}>
      <label htmlFor={`rel-${campo}`} className={labelCls}>{rotulo}</label>
      {opcoes?.linhas ? (
        <textarea id={`rel-${campo}`} rows={opcoes.linhas} value={rel[campo] as string}
          className={inputCls} placeholder={opcoes.placeholder}
          onChange={(e) => mudarRel(campo, e.target.value)} />
      ) : (
        <input id={`rel-${campo}`} type={opcoes?.tipo || "text"} value={rel[campo] as string}
          className={inputCls} placeholder={opcoes?.placeholder}
          onChange={(e) => mudarRel(campo, e.target.value)} />
      )}
    </div>
  );
  const campoTermo = (
    campo: keyof typeof TERMO_VAZIO, rotulo: string,
    opcoes?: { tipo?: string; placeholder?: string; linhas?: number; largo?: boolean },
  ) => (
    <div key={campo} className={opcoes?.linhas || opcoes?.largo ? "col-span-2" : ""}>
      <label htmlFor={`termo-${campo}`} className={labelCls}>{rotulo}</label>
      {opcoes?.linhas ? (
        <textarea id={`termo-${campo}`} rows={opcoes.linhas} value={termo[campo]}
          className={inputCls} placeholder={opcoes.placeholder}
          onChange={(e) => mudarTermo(campo, e.target.value)} />
      ) : (
        <input id={`termo-${campo}`} type={opcoes?.tipo || "text"} value={termo[campo]}
          className={inputCls} placeholder={opcoes?.placeholder}
          onChange={(e) => mudarTermo(campo, e.target.value)} />
      )}
    </div>
  );
  const campoPrestado = (
    campo: keyof typeof PRESTADO_VAZIO, rotulo: string,
    opcoes?: { tipo?: string; placeholder?: string; linhas?: number; largo?: boolean },
  ) => (
    <div key={campo} className={opcoes?.linhas || opcoes?.largo ? "col-span-2" : ""}>
      <label htmlFor={`prest-${campo}`} className={labelCls}>{rotulo}</label>
      {opcoes?.linhas ? (
        <textarea id={`prest-${campo}`} rows={opcoes.linhas} value={prestado[campo]}
          className={inputCls} placeholder={opcoes.placeholder}
          onChange={(e) => setPrestado({ ...prestado, [campo]: e.target.value })} />
      ) : (
        <input id={`prest-${campo}`} type={opcoes?.tipo || "text"} value={prestado[campo]}
          className={inputCls} placeholder={opcoes?.placeholder}
          onChange={(e) => setPrestado({ ...prestado, [campo]: e.target.value })} />
      )}
    </div>
  );

  const relTexto = textoRelatorio(rel);
  const termoTexto = textoTermo(termo);
  const tituloModelo = MODELOS_SERVICO.find((m) => m.id === rel.modelo)?.titulo || "Relatório de serviço";
  const waHref = (texto: string) =>
    `https://wa.me/?text=${encodeURIComponent(`${texto}\n\n— Mensagem emitida por tirofacil.com.br`)}`;
  const secao = (numero: string, titulo: string) => (
    <p className="mt-5 flex items-center gap-2 font-[family-name:var(--font-display)] text-sm font-extrabold">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b2239] text-xs font-extrabold text-white">
        {numero}
      </span>
      {titulo}
      <span className="h-px flex-1 bg-[var(--border)]" />
    </p>
  );
  const botoesTexto = (
    chave: string, texto: string, rotuloSalvar: string,
    aoSalvar: () => void, aoLimpar: () => void,
  ) => (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <a href={waHref(texto)} target="_blank" rel="noopener noreferrer"
        className="col-span-2 rounded-xl bg-[#128c4a] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-extrabold text-white">
        Enviar no WhatsApp
      </a>
      <button type="button" className={btnCls} onClick={() => copiar(chave, texto)}>
        {copiado === chave ? "Copiado" : "Copiar texto"}
      </button>
      <button type="button"
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold"
        onClick={aoSalvar}>
        {rotuloSalvar}
      </button>
      <button type="button"
        className="col-span-2 py-1 text-center text-sm font-bold text-[var(--dim)]"
        onClick={aoLimpar}>
        Limpar campos
      </button>
    </div>
  );

  return (
    <div aria-label="Relatório e Depoimentos">
      <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
        Relatório e Depoimentos
      </p>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Preencha, confira o texto pronto e envie. Tudo fica só neste aparelho.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-1" role="group" aria-label="Relatório ou depoimentos">
        {([
          ["relatorio", "Relatório de serviço"],
          ["depoimentos", "Depoimentos prestados"],
        ] as const).map(([id, titulo]) => (
          <button key={id} type="button" aria-pressed={subaba === id}
            onClick={() => setSubaba(id)}
            className={`rounded-xl px-2 py-2.5 text-center font-[family-name:var(--font-display)] text-sm font-extrabold ${
              subaba === id ? "bg-[#0b2239] text-white" : "text-[var(--dim)]"
            }`}>
            {titulo}
          </button>
        ))}
      </div>
      {aviso && (
        <p className="mt-3 rounded-xl bg-[#0b2239] p-3 text-sm font-bold text-white">{aviso}</p>
      )}

      {subaba === "relatorio" && (
        <div className="mt-2">
          {secao("1", "Modelo de relatório")}
          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label="Modelo de relatório">
            {MODELOS_SERVICO.map((m) => (
              <button key={m.id} type="button" aria-pressed={rel.modelo === m.id}
                onClick={() => mudarRel("modelo", m.id)}
                className={`rounded-xl px-2 py-2.5 text-center text-[13px] font-bold leading-tight ${
                  rel.modelo === m.id
                    ? "bg-[var(--brand-orange)] text-[#0b2239]"
                    : "border border-[var(--border)] bg-[var(--surface)]"
                }`}>
                {m.titulo}
              </button>
            ))}
          </div>
          {secao("2", "Dados da ocorrência")}
          <div className="mt-2 grid grid-cols-2 gap-2 [&>*]:min-w-0">
            {campoRel("data", "Data", { tipo: "date" })}
            {campoRel("hora", "Hora", { tipo: "time" })}
            {campoRel("unidade", "Unidade / viatura", { placeholder: "Ex.: viatura 54-1234, 1ª Cia" })}
            {campoRel("guarnicao", "Guarnição", { largo: true, placeholder: "Nomes/postos da guarnição" })}
            {campoRel("natureza", "Natureza da ocorrência", { largo: true, placeholder: "Ex.: furto, abordagem, apreensão" })}
            {campoRel("local", "Local", { largo: true, placeholder: "Endereço ou referência do local" })}
            <div>
              <label htmlFor="rel-conhecimento" className={labelCls}>Como tomou conhecimento</label>
              <select id="rel-conhecimento" value={rel.conhecimento} className={inputCls}
                onChange={(e) => mudarRel("conhecimento", e.target.value)}>
                <option value="acionamento via COPOM/190">Acionamento via COPOM/190</option>
                <option value="patrulhamento de rotina">Patrulhamento de rotina</option>
                <option value="abordagem de rotina">Abordagem de rotina</option>
                <option value="denúncia recebida">Denúncia recebida</option>
                <option value="solicitação direta no local">Solicitação direta no local</option>
                <option value="cumprimento de mandado/ordem de serviço">Mandado / ordem de serviço</option>
              </select>
            </div>
            {campoRel("destino", "Destino", { placeholder: "Delegacia, hospital, liberação..." })}
          </div>
          {secao("3", "Fato e providências")}
          <div className="mt-2 grid grid-cols-2 gap-2 [&>*]:min-w-0">
            {campoRel("fato", "Fato constatado", { linhas: 4, placeholder: "Descreva claro e objetivo, sem opinião pessoal misturada ao fato" })}
            {campoRel("envolvidos", "Envolvidos", { linhas: 2, placeholder: "Nome, documento e qualificação" })}
            {campoRel("objetos", "Objetos apreendidos / arma conferida", { linhas: 2, placeholder: "Descrição completa, ou nenhum" })}
            {campoRel("providencias", "Providências adotadas", { linhas: 3, placeholder: "O que a guarnição fez diante dos fatos" })}
            {campoRel("policial", "Assinatura", { largo: true, placeholder: "Nome, posto/graduação e matrícula" })}
          </div>
          {secao("4", `Texto pronto — ${tituloModelo}`)}
          <p className="mt-2 whitespace-pre-wrap rounded-xl border border-[var(--border)] border-l-4 border-l-[var(--brand-orange)] bg-[var(--bg)] p-3 text-sm leading-relaxed">
            {relTexto}
          </p>
          {botoesTexto("relatorio", relTexto, "Salvar neste aparelho",
            () => salvarRegistro(tituloModelo, rel.data, relTexto),
            () => {
              setRel({ ...RELATORIO_VAZIO, modelo: rel.modelo });
              localStorage.removeItem("spq-policial-relatorio-rascunho");
              setCopiado("");
            })}
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Estrutura no padrão dos manuais oficiais: começar pela natureza,
            descrever claro e objetivo, responder por quê, como e qual foi a
            solução. Fontes: Cartilha Operacional de Lavratura de TCO da
            PMDF, 1ª edição/2019, capítulo de relatório de ocorrência;
            Manual de Lavratura do TCO da PMMT, atualizado em 2024; Lei nº
            9.099/1995, art. 69, para infração de menor potencial ofensivo.
          </p>
        </div>
      )}

      {subaba === "depoimentos" && (
        <div className="mt-2">
          <p className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-bold leading-relaxed text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            Depoimento é oral: esta aba é para apontamentos e para registrar
            depois o que foi prestado.
          </p>
          {secao("1", "Preparar o termo — qualificação")}
          <div className="mt-2 grid grid-cols-2 gap-2 [&>*]:min-w-0">
            {campoTermo("data", "Data", { tipo: "date" })}
            {campoTermo("local", "Unidade / delegacia", { placeholder: "Onde o termo é lavrado" })}
            {campoTermo("nome", "Nome completo", { largo: true })}
            {campoTermo("idade", "Idade", { placeholder: "Ex.: 34 anos" })}
            {campoTermo("estadoCivil", "Estado civil")}
            {campoTermo("profissao", "Profissão")}
            {campoTermo("residencia", "Residência", { largo: true, placeholder: "Endereço de residência" })}
            {campoTermo("trabalho", "Local de trabalho")}
            {campoTermo("relacao", "Relação com as partes", { largo: true, placeholder: "Parentesco, amizade, ou nenhuma" })}
          </div>
          {secao("2", "Relato")}
          <div className="mt-2 grid grid-cols-2 gap-2 [&>*]:min-w-0">
            {campoTermo("relato", "Relato do que sabe", { linhas: 4 })}
            {campoTermo("ciencia", "Razões da ciência", { linhas: 2, placeholder: "Como tomou conhecimento dos fatos" })}
          </div>
          {secao("3", "Texto pronto — termo de depoimento")}
          <p className="mt-2 whitespace-pre-wrap rounded-xl border border-[var(--border)] border-l-4 border-l-[var(--brand-orange)] bg-[var(--bg)] p-3 text-sm leading-relaxed">
            {termoTexto}
          </p>
          {botoesTexto("termo", termoTexto, "Salvar apontamento",
            () => salvarRegistro("Termo de depoimento", termo.data, termoTexto),
            () => {
              setTermo(TERMO_VAZIO);
              localStorage.removeItem("spq-policial-termo-rascunho");
              setCopiado("");
            })}

          {secao("4", "Registrar depoimento já prestado")}
          <div className="mt-2 grid grid-cols-2 gap-2 [&>*]:min-w-0">
            {campoPrestado("data", "Data", { tipo: "date" })}
            {campoPrestado("local", "Local", { placeholder: "Cidade/local do depoimento" })}
            {campoPrestado("orgao", "Delegacia / fórum")}
            {campoPrestado("numero", "Nº do BO / processo")}
            {campoPrestado("ouviu", "Quem ouviu", { placeholder: "Delegado, juiz, escrivão..." })}
            {campoPrestado("proximo", "Próximo passo", { placeholder: "Ex.: aguardar intimação" })}
            {campoPrestado("resumo", "Resumo do que foi dito", { linhas: 3 })}
          </div>
          <button type="button" className={`${btnCls} mt-3 w-full py-3`}
            disabled={!prestado.data && !prestado.resumo && !prestado.numero}
            onClick={registrarPrestado}>
            Registrar no histórico
          </button>
          {historico.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="font-[family-name:var(--font-display)] text-sm font-extrabold">
                Histórico de depoimentos prestados
              </p>
              {historico.map((h) => (
                <div key={h.id} className="rounded-xl border border-[var(--border)] p-3 text-sm leading-relaxed">
                  <p className="font-bold">
                    {dataBr(h.data)}{h.orgao ? ` — ${h.orgao}` : ""}{h.numero ? ` — ${h.numero}` : ""}
                  </p>
                  {h.local && <p className="text-[var(--dim)]">Local: {h.local}</p>}
                  {h.ouviu && <p className="text-[var(--dim)]">Ouviu: {h.ouviu}</p>}
                  {h.resumo && <p className="mt-1">{h.resumo}</p>}
                  {h.proximo && <p className="mt-1 text-[var(--dim)]">Próximo passo: {h.proximo}</p>}
                  <button type="button" aria-label="Apagar depoimento do histórico"
                    onClick={() => apagarPrestado(h.id)}
                    className="mt-2 text-sm font-bold text-[var(--dim)]">
                    Apagar
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Fontes: Código de Processo Penal, arts. 203, 204, 215 e 216,
            depoimento da testemunha; art. 201, declarações do ofendido.
          </p>
        </div>
      )}

      {salvos.length > 0 && (
        <div className="mt-6 space-y-2">
          <p className="font-[family-name:var(--font-display)] text-sm font-extrabold">
            Salvos neste aparelho
          </p>
          {salvos.map((r) => (
            <div key={r.id} className="rounded-xl border border-[var(--border)] p-3">
              <p className="text-sm font-bold">
                {r.titulo}{r.data ? ` — ${dataBr(r.data)}` : ""}
              </p>
              <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--dim)]">
                {r.texto}
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                <a href={waHref(r.texto)} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-bold text-[#128c4a]">
                  Enviar no WhatsApp
                </a>
                <button type="button" className="text-sm font-bold"
                  onClick={() => copiar(`salvo-${r.id}`, r.texto)}>
                  {copiado === `salvo-${r.id}` ? "Copiado" : "Copiar"}
                </button>
                <button type="button" className="text-sm font-bold text-[var(--dim)]"
                  onClick={() => apagarRegistro(r.id)}>
                  Apagar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-bold leading-relaxed text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        Modelo de apoio: ajuste sempre ao fato real e ao padrão da sua
        corporação. Não substitui o sistema oficial da corporação nem da
        delegacia.
      </p>
    </div>
  );
}


const TRILHA_ESTUDO: { titulo: string; itens: string[] }[] = [
  { titulo: "1. Legislação de armas e abordagem", itens: [
    "Lei 10.826/2003: posse, porte, registro e crimes",
    "Decreto 11.615/2023 e IN DG/PF 311/2025: CAC, CR, CRAF e guia",
    "Abordagem ao CAC e ao IAT credenciado, com os modelos dos documentos",
    "Refazer o simulado da abordagem até fechar sem erro",
  ]},
  { titulo: "2. Código de Trânsito na fiscalização", itens: [
    "Documentos do condutor e do veículo, licenciamento e CNH",
    "Infrações mais autuadas e o enquadramento certo de cada uma",
    "Alcoolemia, recusa ao teste e as medidas administrativas",
    "Veículo com restrição, placa clonada e consulta no Sinesp",
  ]},
  { titulo: "3. Penal e processo penal da rua", itens: [
    "Flagrante: hipóteses, condução e direitos do conduzido",
    "Busca pessoal e veicular: fundamento e registro",
    "Crimes mais comuns na abordagem e a tipificação básica",
    "Mandado de prisão: conferência no BNMP e cumprimento",
  ]},
  { titulo: "4. Direitos humanos e uso da força", itens: [
    "Uso diferenciado da força: legalidade, necessidade e proporcionalidade",
    "Abordagem sem discriminação e registro do que foi feito",
    "Atendimento a vítima e preservação do local",
  ]},
  { titulo: "5. Redação de relatório e ocorrência", itens: [
    "Estrutura do relatório: fato, hora, local, envolvidos e providência",
    "Usar os modelos prontos e ajustar ao fato real",
    "Linguagem clara, sem opinião, com fonte quando citar norma",
  ]},
];

const POSTOS_POR_CORPORACAO: Record<string, string[]> = {
  PM: ["Soldado", "Cabo", "Terceiro-sargento", "Segundo-sargento", "Primeiro-sargento",
    "Subtenente", "Segundo-tenente", "Primeiro-tenente", "Capitão", "Major",
    "Tenente-coronel", "Coronel"],
  PC: ["Agente de polícia", "Escrivão", "Inspetor", "Oficial de polícia",
    "Perito criminal", "Delegado"],
  PP: ["Policial penal", "Policial penal classe especial", "Supervisor", "Diretor de unidade"],
  PF: ["Agente de polícia federal", "Escrivão de polícia federal",
    "Papiloscopista policial federal", "Perito criminal federal", "Delegado de polícia federal"],
};

function EstudoPromocao() {
  const [estado, setEstado] = useState(
    () => localStorage.getItem("spq-policial-estado") || "RJ");
  const [corporacao, setCorporacao] = useState(
    () => localStorage.getItem("spq-policial-corporacao") || "PM");
  const [posto, setPosto] = useState(
    () => localStorage.getItem("spq-policial-posto") || "");
  const [temaAberto, setTemaAberto] = useState<number | null>(null);
  const [completoAberto, setCompletoAberto] = useState(false);
  const [semente, setSemente] = useState(1);
  const [feitos, setFeitos] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-estudo") || "[]"); }
    catch { return []; }
  });
  const praca = localStorage.getItem("spq-policial-praca") || "";
  const anos = praca
    ? Math.floor((Date.now() - new Date(`${praca}T00:00:00`).getTime()) / (365.25 * 24 * 3600_000))
    : null;
  const faixa = faixaDoPosto(corporacao, posto);
  const trilhaEstado = {
    titulo: `1. Prova do ${estado === "SP" ? "São Paulo" : "Rio de Janeiro"}${posto ? ` — ${posto}` : ""}`,
    itens: estado === "SP"
      ? ["Regulamento Disciplinar da PMESP, LC nº 893/2001",
         "Padrão do concurso interno: 60 questões, português, matemática e conhecimentos profissionais",
         "DEJEM e jornada extraordinária, LC nº 1.227/2013",
         ...(faixa === "praca" ? ["Procedimentos de patrulha e abordagem para a prova de cabo"]
           : faixa === "sargento" ? ["Comando de guarnição e instrução da tropa para a prova de sargento"]
           : faixa === "oficial" ? ["Gestão, planejamento e comando de unidade"]
           : ["Lei da carreira, progressão por classe e avaliação de desempenho"])]
      : ["Estatuto da PMERJ, Lei nº 443/1981: deveres, ética e direitos",
         "Remuneração do militar estadual, Lei nº 279/1979",
         "Provas internas: Curso de Formação de Cabos, de Sargentos e aperfeiçoamento",
         ...(faixa === "praca" ? ["Procedimentos de patrulha e abordagem para a prova de cabo"]
           : faixa === "sargento" ? ["Comando de guarnição e instrução da tropa para a prova de sargento"]
           : faixa === "oficial" ? ["Gestão, planejamento e comando de unidade"]
           : ["Lei da carreira, progressão por classe e avaliação de desempenho"])],
  };
  const trilha = [trilhaEstado, ...TRILHA_ESTUDO.map((t, i) => ({
    ...t, titulo: t.titulo.replace(/^\d+\./, `${i + 2}.`),
  }))];
  const total = trilha.reduce((soma, t) => soma + t.itens.length, 0);
  const questoesPorTema: Questao[][] = [
    [...(estado === "SP" ? QUESTOES_SP : QUESTOES_RJ), ...QUESTOES_POR_FAIXA[faixa]],
    [...QUESTOES.slice(0, 6), QUESTOES_ESTUDO[7], ...QUESTOES_ARMAS],
    [QUESTOES_ESTUDO[0], QUESTOES_ESTUDO[1], QUESTOES_ESTUDO[5], ...QUESTOES_TRANSITO],
    [QUESTOES_ESTUDO[2], QUESTOES_ESTUDO[3], QUESTOES_ESTUDO[8], QUESTOES_ESTUDO[9], ...QUESTOES_PENAL],
    [QUESTOES_ESTUDO[4], ...QUESTOES_DH],
    [QUESTOES_ESTUDO[6], ...QUESTOES_RELATORIO],
  ];
  const questoesCompletas = (() => {
    let seed = semente * 9973;
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const todas = questoesPorTema.flatMap((qs) => {
      const copia = [...qs];
      for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
      }
      return copia.slice(0, 10);
    });
    for (let i = todas.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [todas[i], todas[j]] = [todas[j], todas[i]];
    }
    return todas;
  })();
  function alternar(chave: string) {
    const novo = feitos.includes(chave)
      ? feitos.filter((x) => x !== chave) : [...feitos, chave];
    setFeitos(novo);
    localStorage.setItem("spq-policial-estudo", JSON.stringify(novo));
  }
  return (
    <div aria-label="Estudo para promoção">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Trilha curta do que cai e do que você usa na rua. Promoção depende da
        corporação, do estado, do posto atual, do tempo de serviço e de
        curso ou prova interna: aqui você acompanha o estudo, e a regra
        oficial continua sendo a da sua corporação.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <div>
          <label htmlFor="est-estado" className={labelCls}>Estado da prova</label>
          <select id="est-estado" value={estado} className={inputCls}
            onChange={(e) => { setEstado(e.target.value); localStorage.setItem("spq-policial-estado", e.target.value); }}>
            <option value="RJ">Rio de Janeiro</option>
            <option value="SP">São Paulo</option>
          </select>
        </div>
        <div>
          <label htmlFor="est-corp" className={labelCls}>Corporação</label>
          <select id="est-corp" value={corporacao} className={inputCls}
            onChange={(e) => { setCorporacao(e.target.value); localStorage.setItem("spq-policial-corporacao", e.target.value); setPosto(""); localStorage.removeItem("spq-policial-posto"); }}>
            <option value="PM">Polícia Militar</option>
            <option value="PC">Polícia Civil</option>
            <option value="PP">Polícia Penal</option>
            <option value="PF">Polícia Federal</option>
          </select>
        </div>
        <div>
          <label htmlFor="est-posto" className={labelCls}>Posto ou cargo atual</label>
          <select id="est-posto" value={posto} className={inputCls}
            onChange={(e) => { setPosto(e.target.value); localStorage.setItem("spq-policial-posto", e.target.value); }}>
            <option value="">Selecione</option>
            {(POSTOS_POR_CORPORACAO[corporacao] ?? []).map((nome) => (
              <option key={nome} value={nome}>{nome}</option>
            ))}
          </select>
        </div>
      </div>
      <p className="mt-3 rounded-xl bg-[var(--surface-muted)] p-3 text-sm">
        {anos !== null
          ? `${anos} anos de serviço pela data de praça informada na escala${posto ? `, hoje ${posto}` : ""}. Confira o interstício e o curso exigidos na sua corporação.`
          : "Informe a data de praça na Escala de serviço para ver seu tempo de serviço aqui."}
      </p>
      <div className="mt-4">
        <div className="flex items-center justify-between text-sm font-bold">
          <span>Seu progresso</span><span>{feitos.length} de {total}</span>
        </div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div className="h-full rounded-full bg-[var(--brand-orange)] transition-all"
            style={{ width: `${total ? (feitos.length / total) * 100 : 0}%` }} />
        </div>
      </div>
      {trilha.map((trilha, trilhaIndice) => (
        <div key={trilha.titulo} className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-[family-name:var(--font-display)] text-base font-extrabold">{trilha.titulo}</p>
            <button type="button"
              onClick={() => setTemaAberto(temaAberto === trilhaIndice ? null : trilhaIndice)}
              className="rounded-full bg-[#0b2239] px-3 py-1.5 text-xs font-bold text-white">
              {temaAberto === trilhaIndice ? "Fechar questões" : `Fazer questões deste tema (${questoesPorTema[trilhaIndice]?.length ?? 0})`}
            </button>
          </div>
          {temaAberto === trilhaIndice && (
            <div className="mt-3 rounded-2xl border border-[var(--border)] p-4">
              <SimuladoBlocos key={`${estado}-${corporacao}-${faixa}-${trilhaIndice}`}
                questoes={questoesPorTema[trilhaIndice] ?? []}
                intro={`Questões do tema, no estilo das provas oficiais publicadas, comentadas e com fonte. Meta do tema: 50 questões.`} />
            </div>
          )}
          <ul className="mt-2 space-y-2">
            {trilha.itens.map((item) => {
              const chave = `${trilha.titulo}|${item}`;
              const feito = feitos.includes(chave);
              return (
                <li key={chave}>
                  <button type="button" onClick={() => alternar(chave)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm ${
                      feito ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950" : "border-[var(--border)]"}`}>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white ${feito ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}>
                      {feito ? "✓" : ""}
                    </span>
                    <span className={feito ? "line-through opacity-70" : ""}>{item}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="mt-6 rounded-2xl bg-[#0b2239] p-5 text-white">
        <p className="font-[family-name:var(--font-display)] text-lg font-extrabold">
          Simulado completo da prova
        </p>
        <p className="mt-1 text-sm leading-relaxed text-white/80">
          Todos os temas misturados, como na prova de verdade: até 10
          questões de cada tema, sorteadas do banco. Cada novo simulado
          sorteia outra combinação.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setCompletoAberto(!completoAberto)}
            className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white">
            {completoAberto ? "Fechar simulado completo" : "Fazer simulado completo"}
          </button>
          {completoAberto && (
            <button type="button" onClick={() => setSemente(semente + 1)}
              className="rounded-xl bg-white/15 px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white">
              Sortear outro simulado
            </button>
          )}
        </div>
      </div>
      {completoAberto && (
        <div className="mt-4 rounded-2xl border border-[var(--border)] p-4">
          <SimuladoBlocos key={`${estado}-${corporacao}-${faixa}-${semente}`}
            questoes={questoesCompletas}
            intro={`Simulado completo do ${estado === "SP" ? "São Paulo" : "Rio de Janeiro"}${posto ? ` para ${posto}` : ""}, com todos os temas misturados. Gabarito explicado e fonte em cada resposta.`} />
        </div>
      )}
    </div>
  );
}


type Lancamento = { id: number; tipo: "entrada" | "saida"; descricao: string; valor: string; data: string };

export function ControleFinanceiro() {
  const [lancamentos, setLancamentos] = useState<Lancamento[]>(() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-financas") || "[]"); }
    catch { return []; }
  });
  const [form, setForm] = useState({ tipo: "saida" as "entrada" | "saida", descricao: "", valor: "",
    data: new Date().toISOString().slice(0, 10) });
  const [mesAtual, setMesAtual] = useState(new Date().toISOString().slice(0, 7));
  const [modo, setModo] = useState<"mes" | "ano" | "periodo">("mes");
  const [periodo, setPeriodo] = useState({ de: `${new Date().getFullYear()}-01-01`, ate: new Date().toISOString().slice(0, 10) });
  const doMes = modo === "mes"
    ? lancamentos.filter((l) => l.data.startsWith(mesAtual))
    : modo === "ano"
      ? lancamentos.filter((l) => l.data.startsWith(mesAtual.slice(0, 4)))
      : lancamentos.filter((l) => l.data >= periodo.de && l.data <= periodo.ate);
  const meses = [...new Set(lancamentos.map((l) => l.data.slice(0, 7)))].sort().reverse();
  const entradasManuais = doMes.filter((l) => l.tipo === "entrada")
    .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
  const entradas = entradasManuais;
  const saidas = doMes.filter((l) => l.tipo === "saida")
    .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
  const servicos: ServicoDia[] = (() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-servicos") || "[]"); }
    catch { return []; }
  })();
  const servicosPeriodo = servicos.filter((x) =>
    modo === "mes" ? x.data.startsWith(mesAtual)
    : modo === "ano" ? x.data.startsWith(mesAtual.slice(0, 4))
    : x.data >= periodo.de && x.data <= periodo.ate);
  const previstoServicos = servicosPeriodo
    .reduce((soma, x) => soma + (Number(x.valor.replace(",", ".")) || 0), 0);
  function salvar(novo: Lancamento[]) {
    setLancamentos(novo);
    localStorage.setItem("spq-policial-financas", JSON.stringify(novo));
  }
  return (
    <div aria-label="Controle financeiro">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Entradas e saídas de cada mês, guardadas neste aparelho. O previsto
        dos serviços extras vem sozinho da sua escala.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Período">
        {([["mes", "Por mês"], ["ano", "Por ano"], ["periodo", "Período específico"]] as const).map(([valor, rotulo]) => (
          <button key={valor} type="button" onClick={() => setModo(valor)}
            className={`min-h-11 rounded-xl px-2 py-2.5 text-[13px] font-bold leading-tight ${
              modo === valor ? "bg-[#0b2239] text-white" : "border border-[var(--border)] bg-[var(--surface)]"
            }`}>
            {rotulo}
          </button>
        ))}
      </div>
      {modo !== "periodo" ? (
        <div className="mt-3 max-w-56">
          <label htmlFor="fin-mes" className={labelCls}>{modo === "ano" ? "Ano" : "Mês"}</label>
          <input id="fin-mes" type="month" value={mesAtual} className={inputCls}
            onChange={(e) => setMesAtual(e.target.value)} />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0">
          <div>
            <label htmlFor="fin-de" className={labelCls}>De</label>
            <input id="fin-de" type="date" value={periodo.de} className={inputCls}
              onChange={(e) => setPeriodo({ ...periodo, de: e.target.value })} />
          </div>
          <div>
            <label htmlFor="fin-ate" className={labelCls}>Até</label>
            <input id="fin-ate" type="date" value={periodo.ate} className={inputCls}
              onChange={(e) => setPeriodo({ ...periodo, ate: e.target.value })} />
          </div>
        </div>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-emerald-50 p-3 dark:bg-emerald-950">
          <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">Entradas</p>
          <p className="mt-1 font-[family-name:var(--font-display)] font-extrabold">{brl(entradas + previstoServicos)}</p>
        </div>
        <div className="rounded-2xl bg-red-50 p-3 dark:bg-red-950">
          <p className="text-xs font-bold uppercase text-red-700 dark:text-red-300">Saídas</p>
          <p className="mt-1 font-[family-name:var(--font-display)] font-extrabold">{brl(saidas)}</p>
        </div>
        <div className="rounded-2xl bg-[#0b2239] p-3 text-white">
          <p className="text-xs font-bold uppercase text-white/70">Saldo</p>
          <p className="mt-1 font-[family-name:var(--font-display)] font-extrabold">{brl(entradas + previstoServicos - saidas)}</p>
        </div>
      </div>
      {previstoServicos > 0 && (
        <p className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Entradas da escala neste período: {brl(previstoServicos)}, já
          somadas acima. Entrada manual também pode lançar abaixo.
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <div>
          <label htmlFor="fin-tipo" className={labelCls}>Tipo</label>
          <select id="fin-tipo" value={form.tipo} className={inputCls}
            onChange={(e) => setForm({ ...form, tipo: e.target.value as "entrada" | "saida" })}>
            <option value="entrada">Entrada</option>
            <option value="saida">Saída</option>
          </select>
        </div>
        <div>
          <label htmlFor="fin-valor" className={labelCls}>Valor (R$)</label>
          <input id="fin-valor" inputMode="decimal" value={form.valor} className={inputCls}
            placeholder="Ex.: 350,00" onChange={(e) => setForm({ ...form, valor: e.target.value })} />
        </div>
        <div>
          <label htmlFor="fin-desc" className={labelCls}>Descrição</label>
          <input id="fin-desc" value={form.descricao} className={inputCls}
            placeholder="Ex.: RAS, mercado, parcela"
            onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
        </div>
        <div>
          <label htmlFor="fin-data" className={labelCls}>Data</label>
          <input id="fin-data" type="date" value={form.data} className={inputCls}
            onChange={(e) => setForm({ ...form, data: e.target.value })} />
        </div>
      </div>
      <button type="button" className={`${btnCls} mt-3`} disabled={!form.descricao || !form.valor}
        onClick={() => {
          salvar([{ id: Date.now(), ...form }, ...lancamentos]);
          setForm({ ...form, descricao: "", valor: "" });
        }}>
        Lançar
      </button>
      {(meses.length > 0 || modo === "ano") && (
        <div className="mt-5">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
            Resumo do ano de {mesAtual.slice(0, 4)}
          </p>
          {(() => {
            const ano = mesAtual.slice(0, 4);
            const doAno = lancamentos.filter((l) => l.data.startsWith(ano));
            const entAno = doAno.filter((l) => l.tipo === "entrada")
              .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
            const saiAno = doAno.filter((l) => l.tipo === "saida")
              .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
            const porMes = Array.from({ length: 12 }, (_, i) => {
              const chave = `${ano}-${String(i + 1).padStart(2, "0")}`;
              return doAno.filter((l) => l.data.startsWith(chave) && l.tipo === "entrada")
                .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
            });
            const maior = Math.max(...porMes, 1);
            return (
              <>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-emerald-50 p-3 dark:bg-emerald-950">
                    <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">Entrou no ano</p>
                    <p className="mt-1 font-[family-name:var(--font-display)] font-extrabold">{brl(entAno)}</p>
                  </div>
                  <div className="rounded-2xl bg-red-50 p-3 dark:bg-red-950">
                    <p className="text-xs font-bold uppercase text-red-700 dark:text-red-300">Saiu no ano</p>
                    <p className="mt-1 font-[family-name:var(--font-display)] font-extrabold">{brl(saiAno)}</p>
                  </div>
                  <div className="rounded-2xl bg-[#0b2239] p-3 text-white">
                    <p className="text-xs font-bold uppercase text-white/70">Saldo do ano</p>
                    <p className="mt-1 font-[family-name:var(--font-display)] font-extrabold">{brl(entAno - saiAno)}</p>
                  </div>
                </div>
                <div className="mt-4 flex h-28 items-end gap-1" aria-label="Entradas por mês do ano">
                  {porMes.map((valor, i) => (
                    <button key={i} type="button"
                      onClick={() => setMesAtual(`${ano}-${String(i + 1).padStart(2, "0")}`)}
                      className="flex flex-1 flex-col items-center gap-1">
                      <span className="w-full rounded-t-md bg-emerald-500"
                        style={{ height: `${Math.max(4, (valor / maior) * 80)}px` }} />
                      <span className="text-[10px] font-bold uppercase text-[var(--dim)]">
                        {["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][i]}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-[var(--dim)]">
                  Barras verdes: quanto entrou em cada mês. Toque num mês para abrir.
                </p>
              </>
            );
          })()}
          <p className="mt-5 font-[family-name:var(--font-display)] text-base font-extrabold">
            Quanto entrou em cada mês
          </p>
          <div className="mt-2 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
            {meses.map((mes) => {
              const lista = lancamentos.filter((l) => l.data.startsWith(mes));
              const ent = lista.filter((l) => l.tipo === "entrada")
                .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
              const sai = lista.filter((l) => l.tipo === "saida")
                .reduce((soma, l) => soma + (Number(l.valor.replace(",", ".")) || 0), 0);
              return (
                <button key={mes} type="button" onClick={() => setMesAtual(mes)}
                  className="flex w-full items-center gap-3 py-3 text-left">
                  <span className="min-w-0 flex-1 font-bold capitalize">
                    {new Date(`${mes}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                  </span>
                  <span className="text-sm text-emerald-500">+ {brl(ent)}</span>
                  <span className="text-sm text-red-500">− {brl(sai)}</span>
                  <strong>{brl(ent - sai)}</strong>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {doMes.length > 0 && (
        <div className="mt-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
          {doMes.map((l) => (
            <div key={l.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{l.descricao}</span>
                <span className="block text-xs text-[var(--dim)]">
                  {new Date(`${l.data}T12:00:00`).toLocaleDateString("pt-BR")}
                </span>
              </span>
              <strong className={l.tipo === "entrada" ? "text-emerald-500" : "text-red-500"}>
                {l.tipo === "entrada" ? "+" : "−"} {brl(Number(l.valor.replace(",", ".")) || 0)}
              </strong>
              <button type="button" aria-label="Apagar lançamento"
                onClick={() => salvar(lancamentos.filter((x) => x.id !== l.id))}
                className="text-sm font-bold text-[var(--dim)]">✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AbordagemCompleta() {
  const [parte, setParte] = useState<"guia" | "modelos" | "simulado">("guia");
  const partes = [
    { id: "guia" as const, titulo: "Guia CAC e IAT" },
    { id: "modelos" as const, titulo: "Modelos dos documentos" },
    { id: "simulado" as const, titulo: "Simulado" },
  ];
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Partes da abordagem">
        {partes.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={parte === item.id}
            onClick={() => setParte(item.id)}
            className={`rounded-full px-3.5 py-2 text-[13px] font-extrabold ${
              parte === item.id
                ? "bg-[#0b2239] text-white ring-2 ring-[var(--brand-orange)]"
                : "border border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            {item.titulo}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {parte === "guia" && (
          <>
            <div className="-mx-2 rounded-2xl bg-[#e8f1fb] px-3 py-4 dark:bg-[#12283f]">
              <p className="mb-3 font-[family-name:var(--font-display)] text-base font-extrabold text-[#0b2239] dark:text-white">
                Abordagem ao CAC
              </p>
              <GuiaAbordagemCac />
            </div>
            <div className="-mx-2 mt-4 rounded-2xl border-2 border-[var(--brand-orange)] px-3 py-4">
              <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
                Conferir um IAT na hora
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                Na guia Instrutor da Tiro Fácil dá para pesquisar o instrutor
                credenciado pelo estado e pelo nome, na lista atualizada a
                partir da fonte oficial da Polícia Federal. Havendo
                divergência, confirme no site da Polícia Federal buscando o
                nome dele.
              </p>
            </div>
            <div className="-mx-2 mt-4 rounded-2xl bg-[#fdf0e2] px-3 py-4 dark:bg-[#3a2812]">
              <p className="mb-3 font-[family-name:var(--font-display)] text-base font-extrabold text-[#0b2239] dark:text-white">
                Abordagem ao IAT credenciado
              </p>
              <GuiaAbordagemIat />
            </div>
          </>
        )}
        {parte === "modelos" && <ModelosDocumentos />}
        {parte === "simulado" && <SimuladoAbordagem />}
      </div>
    </div>
  );
}

function EnviarDelegaciaWhatsApp() {
  const [numero, setNumero] = useState("");
  const digitos = numero.replace(/\D/g, "");
  const completo = digitos.length >= 10 ? (digitos.startsWith("55") ? digitos : `55${digitos}`) : "";
  const msg = () =>
    `https://wa.me/${completo}?text=${encodeURIComponent("Para registrar boletim de ocorrência pela internet:\n\nDelegacia Virtual nacional: https://delegaciavirtual.sinesp.gov.br\n\nDelegacia Online do Rio de Janeiro: https://delegaciaonline.pcivil.rj.gov.br\n\n— Mensagem emitida por tirofacil.com.br")}`;
  return (
    <div className="mt-4">
      <label htmlFor="delegacia-whats" className={labelCls}>WhatsApp do cidadão</label>
      <input id="delegacia-whats" inputMode="tel" value={numero} className={inputCls}
        placeholder="Ex.: 22 99999-9999" onChange={(e) => setNumero(e.target.value)} />
      <div className="mt-2 flex flex-wrap gap-2">
        <a target="_blank" rel="noreferrer" aria-disabled={!completo}
          href={completo ? msg() : undefined}
          className={`inline-flex min-h-11 items-center rounded-xl px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white ${completo ? "bg-emerald-600" : "bg-gray-400"}`}>
          Enviar os dois endereços
        </a>
      </div>
      <p className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-bold leading-relaxed text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        Atenção: a mensagem sai do seu próprio WhatsApp, então a pessoa fica
        com o seu número. Depois de enviar, se não quiser manter contato,
        bloqueie o número dela na conversa.
      </p>
    </div>
  );
}


export function ContatosUnidade() {
  const [contatos, setContatos] = useState<{ id: number; nome: string; numero: string }[]>(() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-contatos") || "[]"); }
    catch { return []; }
  });
  const [form, setForm] = useState({ nome: "", numero: "" });
  function salvar(novo: typeof contatos) {
    setContatos(novo);
    localStorage.setItem("spq-policial-contatos", JSON.stringify(novo));
  }
  return (
    <div>
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Batalhão, delegacia da área, hospital de referência e quem mais você
        precisar. Guardado neste aparelho, toque para ligar.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <div>
          <label htmlFor="contato-nome" className={labelCls}>Nome</label>
          <input id="contato-nome" value={form.nome} className={inputCls}
            placeholder="Ex.: Batalhão" onChange={(e) => setForm({ ...form, nome: e.target.value })} />
        </div>
        <div>
          <label htmlFor="contato-numero" className={labelCls}>Número</label>
          <input id="contato-numero" inputMode="tel" value={form.numero} className={inputCls}
            placeholder="Ex.: 22 99999-9999" onChange={(e) => setForm({ ...form, numero: e.target.value })} />
        </div>
      </div>
      <button type="button" className={`${btnCls} mt-3`} disabled={!form.nome || !form.numero}
        onClick={() => { salvar([...contatos, { id: Date.now(), ...form }]); setForm({ nome: "", numero: "" }); }}>
        Adicionar contato
      </button>
      {contatos.length > 0 && (
        <div className="mt-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
          {contatos.map((c) => (
            <div key={c.id} className="flex items-center gap-3 py-3">
              <a href={`tel:${c.numero.replace(/\D/g, "")}`} className="min-w-0 flex-1">
                <span className="block truncate font-bold">{c.nome}</span>
                <span className="block text-xs text-[var(--dim)]">{c.numero}</span>
              </a>
              <button type="button" aria-label="Apagar contato"
                onClick={() => salvar(contatos.filter((x) => x.id !== c.id))}
                className="text-sm font-bold text-[var(--dim)]">✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CalendarioPagamento() {
  const [dias, setDias] = useState<{ salario: string; ras: string; decimo: string }>(() => {
    try { return JSON.parse(localStorage.getItem("spq-policial-pagamento") || "{}"); }
    catch { return { salario: "", ras: "", decimo: "" }; }
  });
  function salvar(novo: typeof dias) {
    setDias(novo);
    localStorage.setItem("spq-policial-pagamento", JSON.stringify(novo));
  }
  const hoje = new Date();
  function proxima(dia: string) {
    const d = Number(dia);
    if (!d) return null;
    const candidata = new Date(hoje.getFullYear(), hoje.getMonth(), d);
    if (candidata < new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()))
      candidata.setMonth(candidata.getMonth() + 1);
    return candidata;
  }
  const itens = [
    ["salario", "Salário — dia do mês", dias.salario],
    ["ras", "Serviço extra / RAS — dia do mês", dias.ras],
  ] as const;
  return (
    <div>
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Informe uma vez o dia de cada pagamento e veja a próxima data. O 13º
        costuma cair em duas parcelas, novembro e dezembro, conforme a
        corporação.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0">
        {itens.map(([chave, rotulo, valor]) => (
          <div key={chave}>
            <label htmlFor={`pag-${chave}`} className={labelCls}>{rotulo}</label>
            <input id={`pag-${chave}`} inputMode="numeric" value={valor || ""} className={inputCls}
              placeholder="Ex.: 5"
              onChange={(e) => salvar({ ...dias, [chave]: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {itens.map(([chave, rotulo, valor]) => {
          const data = proxima(valor || "");
          return data ? (
            <p key={chave} className="rounded-xl bg-[#0b2239] p-3 text-sm font-bold text-white">
              {rotulo.split(" — ")[0]}: {data.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })}
            </p>
          ) : null;
        })}
      </div>
    </div>
  );
}

export function PrimeirosSocorros() {
  return (
    <div>
      <p className="font-[family-name:var(--font-display)] text-base font-extrabold">Primeiros socorros e torniquete</p>
      <div className="mt-3 space-y-3 text-sm leading-relaxed">
            <p><strong>Sangramento forte em braço ou perna:</strong> pressione o local com pano limpo. Não parou, aplique o torniquete 5 a 7 cm acima do ferimento, aperte até parar de sangrar, anote a hora e não afrouxe. Ligue 192.</p>
            <p><strong>Parada cardíaca:</strong> pessoa inconsciente e sem respirar, ligue 192 e comprima o centro do peito forte e rápido, cerca de 100 a 120 vezes por minuto, até o socorro chegar ou o desfibrilador ser usado.</p>
            <p><strong>Engasgo:</strong> pessoa consciente tossindo, incentive a tossir. Sem conseguir respirar, 5 tapas nas costas entre as omoplatas e 5 compressões abdominais, alternando.</p>
            <p><strong>Não mova</strong> vítima de acidente com suspeita de coluna, salvo risco imediato de fogo ou explosão. Mantenha a via aérea livre e aguarde o socorro.</p>
            <p className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-bold leading-relaxed text-amber-900 dark:bg-amber-950 dark:text-amber-100">Resumo de consulta rápida. Não substitui treinamento de atendimento pré-hospitalar nem orientação médica.</p>
          </div>
    </div>
  );
}

export function PolicialView() {
  const [ativa, setAtiva] = useState<FerramentaPolicial | null>(null);
  const itens: { id: FerramentaPolicial; titulo: string; descricao?: string; Icon: LucideIcon }[] = [
    { id: "escala", titulo: "Escala de Serviço - Agenda Fácil", Icon: ClipboardCheck },
    { id: "extra", titulo: "Calculadora RAS e Equivalentes", Icon: Calculator },
    { id: "cac", titulo: "Abordagem CAC - Documentos Corretos", Icon: ShieldCheck },
    { id: "relatorios", titulo: "Relatório e Depoimentos", Icon: FileText },
    { id: "estudo", titulo: "Minha Promoção - Estudando Simulados", Icon: GraduationCap },
    { id: "direitos", titulo: "Direitos na folga e no serviço", Icon: ShieldCheck },
  ];
  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[22px] font-extrabold leading-tight">
        Policial
      </h2>
      <section className={`${cardCls} mt-6`} aria-label="Painel do Policial — menu de ferramentas">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
            <ShieldCheck aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
              Painel do Policial
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
              Escolha uma ferramenta abaixo — só ela abre; as outras ficam
              aqui no menu
            </span>
          </span>
        </div>
        <div className="-mx-4 mt-4 grid grid-cols-3 gap-2 sm:-mx-5 sm:gap-3" role="group" aria-label="Consultas oficiais">
          {([
            { id: "bnmp" as FerramentaPolicial, titulo: "Mandados BNMP", Icone: Search },
            { id: "desaparecidos" as FerramentaPolicial, titulo: "Desaparecidos", Icone: Users },
            { id: "processos" as FerramentaPolicial, titulo: "Processos", Icone: Files },
            { id: "cpf" as FerramentaPolicial, titulo: "CPF na Receita", Icone: BadgeCheck },
            { id: "delegacia" as FerramentaPolicial, titulo: "Delegacia Virtual", Icone: ShieldCheck },
            { id: "telefones" as FerramentaPolicial, titulo: "Telefones úteis", Icone: ClipboardCheck },
          ]).map(({ id, titulo, Icone }) => (
            <button key={id} type="button" aria-expanded={ativa === id}
              onClick={() => setAtiva(ativa === id ? null : id)}
              className={`flex min-h-[132px] flex-col items-center justify-center gap-3 rounded-[24px] px-2 py-5 text-center text-white shadow-[0_1px_2px_rgba(11,34,57,0.2),0_18px_38px_-20px_rgba(11,34,57,0.6)] transition-colors ${
                ativa === id ? "bg-[#123252] ring-2 ring-[var(--brand-orange)]" : "bg-[#0b2239] hover:bg-[#123252]"
              }`}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-orange)] text-[#0b2239]">
                <Icone aria-hidden="true" className="h-6 w-6" strokeWidth={2.25} />
              </span>
              <span className={`w-full break-words text-center font-[family-name:var(--font-display)] font-extrabold leading-snug ${titulo.length > 12 ? "text-[11px]" : "text-[14px]"}`}>
                {titulo}
              </span>
            </button>
          ))}
        </div>
        {ativa === "bnmp" && (
        <section className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" aria-label="Portal BNMP">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
            Portal BNMP — mandado de prisão
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Banco Nacional de Medidas Penais e Prisões, do Conselho Nacional
            de Justiça: consulta pública e gratuita de mandado de prisão em
            aberto, pelo nome ou CPF, para o Brasil inteiro.
          </p>
          <a
            href="https://portalbnmp.cnj.jus.br"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white"
          >
            Abrir o Portal BNMP
          </a>
        </section>
      )}
        {ativa === "desaparecidos" && (
        <section className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" aria-label="Pessoas desaparecidas">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
            Pessoas desaparecidas — painel público
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Cadastro Nacional de Pessoas Desaparecidas, do Ministério da
            Justiça: painel público com foto e dados básicos de quem está
            desaparecido no Brasil, com filtro por nome, idade e local.
            Informação sobre um caso vai para o 197 ou 181, ou pelo contato
            do próprio cartaz.
          </p>
          <a href="https://cnpd.mj.gov.br/painel-publico" target="_blank" rel="noreferrer"
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white">
            Abrir o painel de desaparecidos
          </a>
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Busca e localização de desaparecido é prioridade urgente do poder
            público, e o registro é feito pela Polícia Civil a partir do
            boletim de ocorrência. Fonte: Lei nº 13.812/2019.
          </p>
        </section>
      )}
        {ativa === "processos" && (
        <section className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" aria-label="Consulta de processo judicial">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">
            Consulta de processo judicial
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Processo que não está em segredo de justiça é público: dá para
            consultar andamento pelo número completo, no portal Jus.br, do
            CNJ, com login gov.br, ou direto no site do tribunal onde ele
            corre.
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed">
            <li>Separe o número completo, com 20 dígitos.</li>
            <li>Os dígitos do meio dizem o ramo e o tribunal: 8 é Justiça estadual, 4 é Federal, 5 é Trabalho.</li>
            <li>Abra o Jus.br ou a consulta pública do tribunal e digite o número.</li>
            <li>Processo em segredo de justiça não aparece: só as partes e os advogados veem.</li>
          </ol>
          <a href="https://www.jus.br" target="_blank" rel="noreferrer"
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white">
            Abrir o Jus.br
          </a>
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Fonte: Resolução CNJ nº 65/2008, numeração única, e Resolução CNJ
            nº 121/2010, divulgação de dados processuais.
          </p>
        </section>
      )}

        {ativa === "cpf" && (
          <section className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" aria-label="CPF na Receita">
            <p className="font-[family-name:var(--font-display)] text-base font-extrabold">Situação do CPF na Receita</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              Consulta pública e gratuita da situação cadastral do CPF na
              Receita Federal: regular, pendente de regularização, suspenso
              ou cancelado. Pede CPF e data de nascimento.
            </p>
            <a href="https://servicos.receita.fazenda.gov.br/Servicos/CPF/ConsultaSituacao/ConsultaPublica.asp"
              target="_blank" rel="noreferrer"
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white">
              Abrir a consulta da Receita
            </a>
          </section>
        )}
        {ativa === "delegacia" && (
          <section className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" aria-label="Delegacia Virtual">
            <p className="font-[family-name:var(--font-display)] text-base font-extrabold">Delegacia Virtual</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              Registro de boletim de ocorrência pela internet, para orientar o
              cidadão sem precisar ir à delegacia nos casos aceitos: perda de
              documento, furto, extravio e outros, conforme o estado.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href="https://delegaciavirtual.sinesp.gov.br" target="_blank" rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white">
                Delegacia Virtual nacional
              </a>
              <a href="https://delegaciaonline.pcivil.rj.gov.br" target="_blank" rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold">
                Delegacia Online do Rio
              </a>
            </div>
            <EnviarDelegaciaWhatsApp />

          </section>
        )}
        {ativa === "telefones" && (
          <section className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4" aria-label="Telefones úteis">
            <p className="font-[family-name:var(--font-display)] text-base font-extrabold">Telefones úteis</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">Toque para ligar.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                ["190", "Polícia Militar"], ["192", "SAMU"], ["193", "Bombeiros"],
                ["197", "Polícia Civil"], ["181", "Disque-Denúncia"], ["199", "Defesa Civil"],
                ["191", "Polícia Rodoviária"], ["180", "Central da Mulher"],
              ].map(([numero, nome]) => (
                <a key={numero} href={`tel:${numero}`}
                  className="flex min-h-14 flex-col items-center justify-center rounded-xl bg-[#0b2239] px-2 py-2 text-center text-white">
                  <span className="font-[family-name:var(--font-display)] text-lg font-extrabold">{numero}</span>
                  <span className="text-xs text-white/80">{nome}</span>
                </a>
              ))}
            </div>
          </section>
        )}
        <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Ferramentas do policial">
          {itens.map((item) => {
            const active = ativa === item.id;
            const ItemIcon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-expanded={active}
                aria-label={item.titulo}
                onClick={() => setAtiva(active ? null : item.id)}
                className={`flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[14px] px-3 py-2 text-center text-white shadow-[0_1px_2px_rgba(11,34,57,0.2),0_18px_38px_-20px_rgba(11,34,57,0.6)] transition-colors ${
                  active
                    ? "bg-[#123252] ring-2 ring-[var(--brand-orange)]"
                    : "bg-[#0b2239] hover:bg-[#123252]"
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-orange)] text-[#0b2239]">
                  <ItemIcon aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
                </span>
                <span className="font-[family-name:var(--font-display)] text-[13px] font-extrabold leading-snug">
                  {item.titulo}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 text-white/70 transition-transform ${active ? "rotate-180" : ""}`}
                />
              </button>
            );
          })}
        </div>
        {ativa === null && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Nenhuma ferramenta aberta — toque em uma acima para usar. As
            notícias ficam na Tiro Fácil News.
          </p>
        )}
      </section>

      {ativa !== null && (
        <button
          type="button"
          onClick={() => setAtiva(null)}
          className="mt-5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold"
        >
          ← Voltar ao Painel do Policial
        </button>
      )}
      {ativa === "extra" && (
        <section className={`${cardCls} mt-6`} aria-label="Serviço extra">
          <CalculadoraExtra />
        </section>
      )}
      {ativa === "escala" && (
        <section className={`${cardCls} mt-6`} aria-label="Escala de serviço">
          <EscalaServico />
        </section>
      )}
      {ativa === "relatorios" && (
        <section className={`${cardCls} mt-6`} aria-label="Relatório e Depoimentos">
          <RelatorioDepoimentos />
        </section>
      )}
      {ativa === "estudo" && (
        <section className={`${cardCls} mt-6`} aria-label="Estudo para promoção">
          <EstudoPromocao />
        </section>
      )}

      {ativa === "direitos" && (
        <section className={`${cardCls} mt-6`} aria-label="Direitos na folga e no serviço">
          <p className="font-[family-name:var(--font-display)] text-base font-extrabold">Direitos na folga e no serviço</p>
          <div className="mt-3 space-y-3 text-sm leading-relaxed">
            <p><strong>Porte fora de serviço:</strong> policial tem porte de arma de fogo previsto em lei, inclusive fora de serviço, nos termos do Estatuto do Desarmamento e da norma da corporação. Leve identidade funcional e documento da arma.</p>
            <p><strong>Abordagem de policial de folga:</strong> identifique-se com a funcional, mantenha as mãos visíveis e siga a orientação da guarnição. A conferência é direito de quem aborda e proteção de quem é abordado.</p>
            <p><strong>Dever de agir:</strong> mesmo de folga, o policial deve agir diante de crime em andamento quando for possível e seguro, e comunicar a ocorrência à corporação.</p>
            <p><strong>Jornada e folga:</strong> escala, folga compensatória e serviço extra seguem a lei e o regulamento de cada corporação e estado. Anote plantões e trocas na Escala de serviço para conferir depois.</p>
            <p className="text-xs text-[var(--dim)]">Fonte: Lei nº 10.826/2003, art. 6º, e regulamentos das corporações. Resumo informativo, não substitui a norma nem orientação jurídica.</p>
          </div>
        </section>
      )}
      {ativa === "cac" && (
        <section className={`${cardCls} mt-6`} aria-label="Abordagem ao CAC e ao IAT">
          <AbordagemCompleta />
        </section>
      )}
    </div>
  );
}
