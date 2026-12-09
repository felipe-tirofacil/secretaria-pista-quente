// Secretaria Pista Quente 🔥 — área do assinante Tiro Fácil.
// Re-implementação standalone (React + REST). Sem agendamento automático
// no Tiro Digital em lugar nenhum: a Secretaria prepara; o instrutor lança.
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck, BookOpen, Camera, Check, ChevronDown, Copy, Download,
  FileText, GraduationCap, LayoutTemplate, LogOut, Megaphone, Palette,
  Search, Send, Target, Users, Video, Award, ClipboardList, MessageCircle,
  ExternalLink, AlertTriangle, FileCheck, ChevronRight, X,
} from "lucide-react";
import { PieChart, Pie, Cell } from "recharts";
import { api } from "./api";

const NAVY = "#0b2239";
const AMBER = "#f59e0b";
const RENEW_MENSAL = "https://pay.kiwify.com.br/HiX3tAT";
const RENEW_ANUAL = "https://pay.kiwify.com.br/elo0mth";
const CARTILHA_URL =
  "https://www.gov.br/pf/pt-br/assuntos/armas/cartilha-de-armamento-e-tiro.pdf/view";
const SINTESE_URL =
  "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/orientacao-para-credenciamento/sintese-de-temas-para-avaliacao-de-capacidade-tecnica-30-12-2020.pdf";
const SUPORTE_EMAIL = "iatfelipecruz@gmail.com";

const ARMAS_OFICIAIS = [
  "Pistola Israelense IWI MASSADA",
  "Revólver TAURUS RT66",
  "Carabina / Fuzil CBC PUMA 24 Polegadas",
  "Espingarda CAL.12",
];

function slugify(raw: string) {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function waLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function useLocal<T>(key: string, initial: T): [T, (v: T) => void] {
  const [val, setVal] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  const save = (v: T) => {
    setVal(v);
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch { /* sem armazenamento */ }
  };
  return [val, save];
}

function downloadText(filename: string, text: string, mime = "text/plain") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function downloadDataUrl(filename: string, dataUrl: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number, x = 0, y = 0) {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// GUIA — conteúdo verificado (IN 111, DPA-BASE, IN 311/2025, art. 18)
// ---------------------------------------------------------------------------
type QA = { q: string; a: string };
type GuiaCat = { id: string; titulo: string; icone: string; itens: QA[] };

const GUIA: GuiaCat[] = [
  {
    id: "provas", titulo: "Provas da IN 111", icone: "🎯",
    itens: [
      {
        q: "Prova de registro — arma curta de alma raiada (modelo 2.1.1)",
        a: "Pistola ou revólver de alma raiada. 20 tiros no total: 10 tiros a 5 metros e 10 tiros a 7 metros. Aprovação: mínimo de 30 pontos em cada distância (de 50 pontos possíveis por distância). Alvo humanoide (silhueta).",
      },
      {
        q: "Prova de registro — arma curta de alma lisa (modelo 2.1.2)",
        a: "Arma curta de alma lisa. 4 tiros a 10 metros. O avaliado precisa demonstrar domínio seguro da arma e agrupamento no alvo. É a prova mais curta do registro — atenção redobrada ao manuseio, porque qualquer falha de segurança reprova.",
      },
      {
        q: "Prova de porte — pistola de alma raiada (modelo 2.2.1)",
        a: "Duas avaliações. 1ª: alvo humanoide, 20 tiros. 2ª: alvo colorido, 24 disparos em 6 séries de 4 tiros, com 8 segundos por série. Aprovação na 2ª avaliação: mínimo de 72 pontos de 120 possíveis. Treine o tempo: 8 segundos por série é o gargalo da maioria.",
      },
      {
        q: "Prova de porte — revólver de alma lisa (modelo 2.2.2)",
        a: "3 alvos, 4 tiros por alvo. Só contam os alvos 01 e 03. Qualquer perfuração no alvo 02 reprova o avaliado — é o alvo de 'não atire' (refém/inocente). Oriente o aluno: mirar só nos alvos 01 e 03, sem pressa no 02.",
      },
      {
        q: "Prova de registro e porte — arma longa",
        a: "Arma longa de alma raiada e de alma lisa têm modelos próprios na IN 111, com distâncias maiores que as de arma curta. Confira o modelo exato da arma do avaliado antes de montar a pista: o avaliado só pode fazer a prova com a arma da categoria registrada na ficha.",
      },
      {
        q: "Prova teórica — como é a avaliação escrita?",
        a: "20 questões objetivas. Divisão: 6 questões de legislação, 6 de balística, 3 de normas de segurança e 5 de funcionamento de armas e munições (6/6/3/5). Aprovação: mínimo de 60% de acertos (12 de 20). Alternativas de A a E, enunciados longos e parecidos — treine leitura atenta.",
      },
    ],
  },
  {
    id: "balistica", titulo: "Balística", icone: "💥",
    itens: [
      { q: "Balística interna, externa e terminal — o que é cada uma?", a: "Interna: o que acontece dentro da arma, da ignição do propelente até o projétil sair do cano. Externa: a trajetória do projétil no ar até o alvo (gravidade, vento, queda). Terminal: o comportamento do projétil ao atingir o alvo (penetração, expansão, transferência de energia)." },
      { q: "O que é alma raiada e alma lisa?", a: "Alma raiada: o interior do cano tem raias (sulcos em espiral) que giram o projétil e dão estabilidade — pistolas, revólveres e fuzis. Alma lisa: cano sem raias — espingardas calibre 12, que disparam chumbo ou balote." },
      { q: "Calibre .380 ACP, 9mm, .38 SPL e .357 Magnum — diferenças práticas", a: ".380 ACP (9x17mm): pistola compacta, recuo leve. 9x19mm: padrão de pistolas de serviço, equilíbrio entre recuo e energia. .38 SPL: revólver, recuo moderado. .357 Magnum: mesmo diâmetro do .38 SPL, estojo mais longo e muito mais energia — um revólver .357 aceita .38 SPL, mas o contrário não." },
      { q: "O que o avaliador observa no tiro do aluno?", a: "Empunhadura, postura, visada (alça e massa de mira alinhadas), controle do gatilho (pressão progressiva, sem 'puxar'), respiração e, principalmente, segurança: dedo fora do gatilho até mirar, arma sempre apontada para direção segura, conferência de câmara." },
    ],
  },
  {
    id: "leis", titulo: "Leis", icone: "⚖️",
    itens: [
      { q: "Lei nº 10.826/2003 — Estatuto do Desarmamento", a: "Lei que rege posse, porte, registro e comércio de armas de fogo no Brasil. É a base de toda a prova teórica: registro no SINARM, requisitos para posse e porte, crimes e penas. Todo IAT precisa dominar seus artigos principais." },
      { q: "Quem pode ter posse e quem pode ter porte?", a: "Posse: manter a arma em casa ou no local de trabalho (com requisitos: idoneidade, ocupação lícita, residência certa, capacidade técnica e aptidão psicológica). Porte: andar com a arma fora desses locais — requisitos mais rígidos e demonstração de efetiva necessidade, além da prova prática de porte (modelos 2.2.x)." },
      { q: "O que é o SINARM e o SIGMA?", a: "SINARM (Polícia Federal): sistema de registro de armas de uso permitido de civis. SIGMA (Exército): sistema de armas de uso restrito, CACs e produtos controlados. O laudo do IAT alimenta o processo no SINARM, via comunicação à PF." },
    ],
  },
  {
    id: "decretos", titulo: "Decretos", icone: "📜",
    itens: [
      { q: "Decreto nº 11.615/2023 — o que muda na prática?", a: "Regulamenta a Lei 10.826/2003 após as mudanças de 2023: restringe portes, limita quantidades de armas e munições por categoria, regula clubes de tiro e a habitualidade do CAC. É o decreto mais cobrado nas provas atuais — leia o texto vigente antes da prova." },
      { q: "Limites de armas e munições por categoria", a: "Os limites variam por categoria (defesa pessoal, CAC, etc.) e foram apertados pelo Decreto 11.615/2023. Confira sempre a tabela vigente no decreto e nas instruções normativas da PF — os números mudam por portaria e caem em prova." },
    ],
  },
  {
    id: "portarias", titulo: "Portarias e instruções normativas", icone: "📋",
    itens: [
      { q: "IN 111/DG-PF — a norma-mãe do IAT", a: "Instrução Normativa que disciplina o credenciamento de instrutores de armamento e tiro, as provas de capacidade técnica (registro e porte) e o descredenciamento. Art. 5º: provas de credenciamento ao menos uma vez por semestre. Art. 6º: documentos exigidos. Art. 18: hipóteses de descredenciamento." },
      { q: "DPA-BASE — Portaria DG/PF nº 19.109/2026", a: "Declaração de Prática de Atividade de Tiro na modalidade base. Prazos: agendamento até 3 dias antes da atividade; laudo até 5 dias depois; treino registrado até 30 dias. O IAT que trabalha com DPA precisa respeitar esses três prazos — atraso invalida o registro." },
      { q: "IN 311/2025 — habitualidade do CAC", a: "A habitualidade (frequência mínima em clube) passou a ser contada em treinos: 8 treinos para atirador desportivo nível 1, 12 para nível 2 e 20 para nível 3 (8/12/20). O laudo de tiro do IAT é uma das formas de comprovar a prática." },
      { q: "Art. 6º da IN 111 — documentos para o credenciamento", a: "Requerimento, documento de identidade, CPF, comprovante de residência, certidões criminais (Justiça Federal e Estadual), comprovação de idoneidade, certificado do curso de formação de instrutor (mínimo 80 horas) e demais documentos do edital de cada estado." },
    ],
  },
  {
    id: "circulares", titulo: "Circulares", icone: "✉️",
    itens: [
      { q: "O que são as circulares da PF?", a: "Comunicados oficiais da Polícia Federal (Diretoria Executiva / CONAT) que orientam instrutores, despachantes e clubes sobre procedimentos, prazos e mudanças de entendimento. Quando sai uma circular nova, ela aparece na aba Circ. desta Secretaria — envie as que você receber pela aba Circ. para revisão." },
      { q: "Como contribuir com uma circular nova?", a: "Na aba Circ., anexe o PDF e toque em 'Enviar para revisão'. A equipe confere a autenticidade e o conteúdo antes de entrar na base — nada entra automaticamente." },
    ],
  },
  {
    id: "normas", titulo: "Normas e prazos", icone: "⏰",
    itens: [
      { q: "Descredenciamento — art. 18 da IN 111", a: "13 hipóteses de descredenciamento do IAT, entre elas: condenação criminal, falta de idoneidade, descumprimento das normas da PF, fraude em laudo e reincidência em infração. Suspensão preventiva: até 60 dias, prorrogável por igual período. Recurso: 10 dias. Retorno ao credenciamento: somente após 4 anos do descredenciamento." },
      { q: "Validade do credenciamento de IAT", a: "4 anos. Ao fim do período, é preciso renovar o credenciamento com nova avaliação, conforme o edital do estado. Programe-se: não deixe para a última janela de prova." },
      { q: "Prazos da DPA-BASE (Portaria 19.109/2026)", a: "Agendar até 3 dias antes da atividade; emitir o laudo até 5 dias depois; o treino vale por até 30 dias. Anote os três prazos na ficha de cada aluno." },
      { q: "Comunicação à PF do laudo realizado", a: "Após o laudo, o instrutor comunica a PF (via Tiro Digital ou SisGCorp, conforme o fluxo do estado), gerando o arquivo TXT de importação. O laudo só vale no processo do aluno depois dessa comunicação." },
    ],
  },
  {
    id: "historia", titulo: "História das armas", icone: "🏛️",
    itens: [
      { q: "Colt 1911", a: "Pistola semiautomática .45 ACP criada por John Browning e adotada pelo Exército dos EUA em 1911. Serviu em duas guerras mundiais e segue em produção até hoje — o desenho de Browning é a base de quase todas as pistolas modernas." },
      { q: "AK-47", a: "Fuzil de assalto soviético de Mikhail Kalashnikov (1947), calibre 7,62x39mm. O mais produzido da história: simples, robusto, funciona com pouca manutenção. Símbolo de conflitos no mundo inteiro." },
      { q: "AR-15 / M16", a: "Criado por Eugene Stoner na ArmaLite (1957) e adotado pelos EUA como M16 no Vietnã. Calibre 5,56x45mm, leve, modular — a plataforma AR é hoje a mais vendida nos EUA e base de fuzis esportivos e policiais no Brasil." },
      { q: "Glock 17", a: "Pistola austríaca de 1982, primeira de grande sucesso com armação de polímero. 17 tiros de 9mm, mecanismo striker-fired, sem trava manual externa. Revolucionou o mercado e virou padrão de polícias no mundo todo, inclusive no Brasil." },
      { q: "Beretta 92", a: "Pistola italiana 9mm adotada pelo Exército dos EUA como M9 (1985). No Brasil, inspirou a Taurus PT 92, fabricada sob licença com ferramental Beretta." },
      { q: "Luger P08", a: "Pistola alemã de Georg Luger (1908), 9mm, com o inconfundível mecanismo de articulação (toggle-lock). Arma-símbolo da Primeira e da Segunda Guerra, cobiçada por colecionadores." },
      { q: "Mauser 98", a: "Fuzil de ferrolho alemão de 1898, ação considerada a melhor já feita — copiada por quase todos os fuzis de ferrolho depois dele. Base de fuzis de caça e de precisão até hoje." },
      { q: "Winchester 1873", a: "'A arma que conquistou o Oeste'. Rifle de alavanca calibre .44-40, de 1873, ícone do faroeste americano e do cinema. A alavanca sob o guarda-mato virou marca registrada." },
      { q: "Thompson", a: "Submetralhadora .45 ACP de 1921, a 'Tommy Gun' — famosa na Lei Seca americana e na Segunda Guerra. Carregador de tambor de 50 tiros virou imagem clássica do cinema de gângster." },
      { q: "Uzi", a: "Submetralhadora israelense de Uziel Gal (1954), 9mm, compacta e de carregador no punho. Virou arma de proteção de autoridades no mundo inteiro." },
      { q: "Heckler & Koch MP5", a: "Submetralhadora alemã 9mm (1966), com ferrolho de roletes e precisão incomum. Padrão de unidades de operações especiais e de escoltas no Brasil e no mundo." },
      { q: "Browning Hi-Power", a: "Último projeto de John Browning (1935), pistola 9mm de 13 tiros — o primeiro carregador de alta capacidade. Serviu em dezenas de exércitos." },
      { q: "CZ 75", a: "Pistola tcheca de 1975, 9mm, ação dupla, famosa pela ergonomia e precisão. Uma das pistolas mais copiadas do mundo." },
      { q: "Desert Eagle", a: "Pistola israelense-americana de 1983, calibres .357, .44 e .50 AE — uma das pistolas semiautomáticas mais potentes do mundo e ícone do cinema." },
      { q: "Taurus — PT 92, RT 66 e RT 410", a: "Taurus (São Leopoldo/RS): a PT 92 é a versão brasileira da Beretta 92, fabricada com o ferramental comprado da Beretta. O RT 66 é o revólver .357 Magnum de cano longo, usado em laudos de tiro. O RT 410 é o revólver calibre .410/.36, de defesa e lazer." },
      { q: "Rossi", a: "Fabricante brasileira (fundada em 1889, em São Leopoldo/RS), famosa pelos revólveres e rifles de alavanca (como o Rossi 92, cópia do Winchester 1892). Hoje parte do grupo Taurus." },
      { q: "CBC / Magtech", a: "Companhia Brasileira de Cartuchos (Ribeirão Pires/SP, 1926): maior fabricante de munições da América Latina. A marca Magtech é a linha internacional da CBC. A carabina Puma é a CBC de alavanca calibre .38 SPL." },
      { q: "IMBEL — FAL e IA2", a: "Indústria de Material Bélico do Brasil: o FAL 7,62mm foi o fuzil padrão do Exército por décadas (sob licença da belga FN). O IA2 (5,56mm e 7,62mm) é o fuzil nacional que o substitui." },
      { q: "Boito", a: "Fabricante brasileira de espingardas (Veranópolis/RS), conhecida pelas espingardas de cano duplo e de repetição, de caça e defesa — a 'Boito' é presença comum nos clubes brasileiros." },
      { q: "A origem do calibre 12", a: "O 'calibre' das espingardas vem do número de esferas de chumbo de mesmo diâmetro que somam uma libra: 12 esferas de chumbo de 18,5mm pesam uma libra — daí 'calibre 12'. É o calibre de espingarda mais usado no mundo, de caça a defesa e tiro esportivo." },
      { q: "Smith & Wesson", a: "Fundada em 1852 nos EUA: criou o primeiro revólver de cartucho metálico de sucesso, o revólver .38 Special e o .44 Magnum (o 'mais potente do mundo' na época, imortalizado no cinema). Nome clássico dos revólveres." },
    ],
  },
];

// ---------------------------------------------------------------------------
// CREDENCIAMENTO — 2026 por estado + regra semestral (art. 5º IN 111)
// Datas de 2027 NÃO confirmadas: só o RJ anunciou janela (21–25/06/2027).
// ---------------------------------------------------------------------------
type EstadoCred = { uf: string; estado: string; status: string; detalhe: string; tom: "ok" | "alerta" | "neutro" };
const CRED_ESTADOS: EstadoCred[] = [
  { uf: "SP", estado: "São Paulo", status: "Prova realizada em 2026", detalhe: "Próxima janela possível pelo art. 5º da IN 111 (ao menos uma prova por semestre): 1º semestre de 2027 — aguardar edital da PF/SP.", tom: "ok" },
  { uf: "CE", estado: "Ceará", status: "Prova realizada em 2026", detalhe: "Próxima janela possível pelo art. 5º: 1º semestre de 2027 — aguardar edital da PF/CE.", tom: "ok" },
  { uf: "BA", estado: "Bahia", status: "Prova realizada em 2026", detalhe: "Próxima janela possível pelo art. 5º: 1º semestre de 2027 — aguardar edital da PF/BA.", tom: "ok" },
  { uf: "MA", estado: "Maranhão", status: "Prova cancelada em 2026", detalhe: "A prova do MA foi cancelada. Quem se inscreveu deve acompanhar a PF/MA para a nova data — não há data remarcada confirmada.", tom: "alerta" },
  { uf: "PB", estado: "Paraíba", status: "Prova realizada em 2026", detalhe: "Próxima janela possível pelo art. 5º: 1º semestre de 2027 — aguardar edital da PF/PB.", tom: "ok" },
  { uf: "PI", estado: "Piauí", status: "Prova realizada em 2026", detalhe: "Próxima janela possível pelo art. 5º: 1º semestre de 2027 — aguardar edital da PF/PI.", tom: "ok" },
  { uf: "RJ", estado: "Rio de Janeiro", status: "Próxima prova: 2027 — NÃO CONFIRMADA", detalhe: "Anunciada para 21 a 25 de junho de 2027, mas o edital ainda NÃO foi publicado (esperado para o começo de 2027). Não marque nada como certo até sair o edital.", tom: "alerta" },
];

// ---------------------------------------------------------------------------
// ESTUDOS — plano de 8 semanas
// ---------------------------------------------------------------------------
const PLANO_8_SEMANAS: { semana: number; titulo: string; tarefas: string[] }[] = [
  { semana: 1, titulo: "Base legal — Lei 10.826/2003", tarefas: ["Ler a Lei 10.826/2003 na íntegra", "Resumir posse x porte e requisitos", "Fazer 20 questões de legislação"] },
  { semana: 2, titulo: "Decreto 11.615/2023 e IN 111", tarefas: ["Ler o Decreto 11.615/2023", "Ler a IN 111/DG-PF (arts. 5º, 6º e 18)", "Anotar limites de armas e munições vigentes"] },
  { semana: 3, titulo: "Balística — fundamentos", tarefas: ["Estudar balística interna, externa e terminal", "Revisar calibres .380, 9mm, .38 SPL e .357 Magnum", "Fazer 20 questões de balística"] },
  { semana: 4, titulo: "Funcionamento de armas e munições", tarefas: ["Estudar pistolas, revólveres, carabinas e espingardas", "Revisar partes e funcionamento de cada tipo", "Fazer 20 questões de funcionamento"] },
  { semana: 5, titulo: "Normas de segurança e DPA-BASE", tarefas: ["Revisar as 4 regras de segurança", "Estudar a Portaria DG/PF 19.109/2026 (prazos 3/5/30 dias)", "Estudar a IN 311/2025 — habitualidade 8/12/20"] },
  { semana: 6, titulo: "Provas práticas — modelos 2.1 e 2.2", tarefas: ["Decorar os modelos 2.1.1, 2.1.2, 2.2.1 e 2.2.2", "Treinar na pista os tempos (8s por série no 2.2.1)", "Simular a prova de porte com aluno"] },
  { semana: 7, titulo: "Simulado completo + revisão de erros", tarefas: ["Fazer um simulado de 20 questões cronometrado", "Revisar todos os erros com a fonte oficial", "Refazer o bloco de questões erradas"] },
  { semana: 8, titulo: "Documentos e reta final", tarefas: ["Separar os documentos do art. 6º da IN 111", "Conferir certidões criminais e comprovantes", "Revisão geral + simulado final"] },
];
const TOTAL_TAREFAS = PLANO_8_SEMANAS.reduce((n, s) => n + s.tarefas.length, 0);

// ---------------------------------------------------------------------------
// Componentes base
// ---------------------------------------------------------------------------
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>{children}</div>;
}
function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-bold text-[#0b2239]">{children}</h2>;
}
function Btn({ children, onClick, variant = "primary", disabled = false, className = "" }: {
  children: React.ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "amber" | "danger"; disabled?: boolean; className?: string;
}) {
  const styles = {
    primary: "bg-[#0b2239] text-white",
    amber: "bg-amber-500 text-[#0b2239]",
    ghost: "bg-white text-[#0b2239] border border-slate-300",
    danger: "bg-red-600 text-white",
  }[variant];
  return (
    <button disabled={disabled} onClick={onClick}
      className={`rounded-xl px-4 py-3 text-sm font-bold active:scale-[0.98] disabled:opacity-50 ${styles} ${className}`}>
      {children}
    </button>
  );
}
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}
const inputCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-[#0b2239] focus:ring-2 focus:ring-[#0b2239]/20";

function CopyBtn({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { /* fallback */ } setOk(true); setTimeout(() => setOk(false), 2000); }}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0b2239]">
      {ok ? <Check size={14} /> : <Copy size={14} />} {ok ? "Copiado!" : label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// GUIA
// ---------------------------------------------------------------------------
function GuiaTab() {
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<string | null>("provas");
  const [qaAberto, setQaAberto] = useState<string | null>(null);
  const termo = busca.trim().toLowerCase();
  const cats = useMemo(() => {
    if (!termo) return GUIA;
    return GUIA.map((c) => ({
      ...c,
      itens: c.itens.filter((i) => (i.q + " " + i.a).toLowerCase().includes(termo)),
    })).filter((c) => c.itens.length > 0);
  }, [termo]);
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no guia… (ex.: 2.2.1, DPA, Glock)"
          className={`${inputCls} pl-10`} />
      </div>
      {cats.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Nada encontrado para “{busca}”.</p>}
      {cats.map((c) => {
        const open = aberta === c.id;
        return (
          <Card key={c.id} className="overflow-hidden p-0">
            <button onClick={() => setAberta(open ? null : c.id)}
              className="flex w-full items-center gap-3 p-4 text-left active:bg-slate-50">
              <span className="text-2xl">{c.icone}</span>
              <span className="flex-1 text-base font-bold text-[#0b2239]">{c.titulo}</span>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">{c.itens.length}</span>
              <ChevronDown size={18} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div className="border-t border-slate-100 px-4 py-2">
                {c.itens.map((item, i) => {
                  const key = `${c.id}-${i}`;
                  const qOpen = qaAberto === key;
                  return (
                    <div key={key} className="border-b border-slate-100 py-2 last:border-0">
                      <button onClick={() => setQaAberto(qOpen ? null : key)}
                        className="flex w-full items-start gap-2 text-left">
                        <ChevronRight size={16} className={`mt-0.5 shrink-0 text-amber-500 transition-transform ${qOpen ? "rotate-90" : ""}`} />
                        <span className="text-sm font-semibold text-slate-800">{item.q}</span>
                      </button>
                      {qOpen && <p className="ml-6 mt-1 text-sm leading-relaxed text-slate-600">{item.a}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        );
      })}
      <p className="px-1 text-center text-xs text-slate-400">
        Conteúdo com base na IN 111/DG-PF, Lei 10.826/2003, Decreto 11.615/2023, IN 311/2025 e Portaria DG/PF 19.109/2026. Confira sempre o texto vigente antes da prova.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CREDENCIAMENTO
// ---------------------------------------------------------------------------
function CredTab() {
  return (
    <div className="space-y-3">
      <Card className="border-amber-300 bg-amber-50">
        <div className="flex gap-2">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
          <p className="text-sm leading-relaxed text-amber-900">
            <strong>RJ 2027 não está confirmado.</strong> A prova foi anunciada para 21 a 25 de junho de 2027,
            mas o edital ainda não foi publicado (esperado para o começo de 2027). Nada de data, local ou
            taxa é certo até sair o edital.
          </p>
        </div>
      </Card>
      {CRED_ESTADOS.map((e) => (
        <Card key={e.uf}>
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0b2239] text-sm font-black text-white">{e.uf}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0b2239]">{e.estado}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${e.tom === "alerta" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{e.status}</span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{e.detalhe}</p>
            </div>
          </div>
        </Card>
      ))}
      <Card>
        <H2>Regra semestral — art. 5º da IN 111</H2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          A IN 111 prevê provas de credenciamento ao menos uma vez por semestre em cada estado.
          Por isso, estados que fizeram prova em 2026 tendem a abrir nova janela no 1º semestre de 2027 —
          mas a data exata só existe quando o edital é publicado. Não divulgue data sem edital.
        </p>
      </Card>
      <Card>
        <H2>As 4 verificações da CONAT</H2>
        <ol className="mt-2 space-y-2 text-sm text-slate-700">
          <li className="flex gap-2"><span className="font-black text-amber-500">1.</span> Prova escrita — até 100 questões, 120 minutos, mínimo 70%, desconto de 1 acerto a cada 4 erros (padrão do Edital RJ nº 001/2025).</li>
          <li className="flex gap-2"><span className="font-black text-amber-500">2.</span> Prova prática de tiro — 40 disparos a 7 m (revólver 16, mínimo 56/80; pistola 24, mínimo 72/120).</li>
          <li className="flex gap-2"><span className="font-black text-amber-500">3.</span> Prova oral — 1 minuto por questão + sequência de comandos sorteada em 3 minutos, mínimo 7,0.</li>
          <li className="flex gap-2"><span className="font-black text-amber-500">4.</span> Desmontagem e montagem — revólver, pistola e espingarda pump 12 GA, mínimo 7,0.</li>
        </ol>
        <p className="mt-2 text-xs text-slate-400">O formato exato de cada etapa varia por edital estadual — confira o edital do seu estado.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ESTUDOS
// ---------------------------------------------------------------------------
function EstudosTab() {
  const [feitas, setFeitas] = useLocal<Record<string, boolean>>("spq-estudos-checklist", {});
  const feitasCount = Object.values(feitas).filter(Boolean).length;
  const pct = Math.round((feitasCount / TOTAL_TAREFAS) * 100);
  const toggle = (key: string) => setFeitas({ ...feitas, [key]: !feitas[key] });
  return (
    <div className="space-y-3">
      <Card>
        <H2>Como virar IAT — o caminho</H2>
        <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-slate-700">
          <li>• <strong>Edital:</strong> acompanhar a publicação do edital da PF no seu estado.</li>
          <li>• <strong>Curso de formação:</strong> mínimo de 80 horas, em instituição reconhecida.</li>
          <li>• <strong>Documentos (art. 6º da IN 111):</strong> identidade, CPF, comprovante de residência, certidões criminais e demais documentos do edital.</li>
          <li>• <strong>Investigação social:</strong> análise de idoneidade pela PF.</li>
          <li>• <strong>As 4 verificações da CONAT:</strong> prova escrita, prova prática de tiro, prova oral e desmontagem/montagem.</li>
          <li>• <strong>Validade:</strong> credenciamento válido por 4 anos.</li>
        </ul>
      </Card>
      <Card>
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0">
            <PieChart width={80} height={80}>
              <Pie data={[{ v: feitasCount }, { v: TOTAL_TAREFAS - feitasCount }]} dataKey="v" innerRadius={26} outerRadius={38} startAngle={90} endAngle={-270} stroke="none">
                <Cell fill={AMBER} />
                <Cell fill="#e2e8f0" />
              </Pie>
            </PieChart>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-black text-[#0b2239]">{pct}%</span>
          </div>
          <div>
            <p className="font-bold text-[#0b2239]">Plano de 8 semanas</p>
            <p className="text-sm text-slate-600">{feitasCount} de {TOTAL_TAREFAS} tarefas concluídas</p>
            <p className="text-xs text-slate-400">Seu progresso fica salvo neste aparelho.</p>
          </div>
        </div>
      </Card>
      {PLANO_8_SEMANAS.map((s) => (
        <Card key={s.semana}>
          <p className="text-xs font-black uppercase tracking-wide text-amber-600">Semana {s.semana}</p>
          <p className="font-bold text-[#0b2239]">{s.titulo}</p>
          <div className="mt-2 space-y-2">
            {s.tarefas.map((t, i) => {
              const key = `s${s.semana}-t${i}`;
              const done = !!feitas[key];
              return (
                <button key={key} onClick={() => toggle(key)} className="flex w-full items-start gap-2 text-left">
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${done ? "border-amber-500 bg-amber-500 text-white" : "border-slate-300 bg-white"}`}>
                    {done && <Check size={14} />}
                  </span>
                  <span className={`text-sm ${done ? "text-slate-400 line-through" : "text-slate-700"}`}>{t}</span>
                </button>
              );
            })}
          </div>
        </Card>
      ))}
      <Card>
        <H2>Material oficial — estude da fonte</H2>
        <div className="mt-2 space-y-2">
          <a href={CARTILHA_URL} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm font-semibold text-[#0b2239]">
            <FileText size={18} className="text-amber-500" /> Cartilha de Armamento e Tiro — PF (PDF) <ExternalLink size={14} className="ml-auto text-slate-400" />
          </a>
          <a href={SINTESE_URL} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm font-semibold text-[#0b2239]">
            <FileText size={18} className="text-amber-500" /> Síntese de Temas — CONAT/PF, 111 páginas (PDF) <ExternalLink size={14} className="ml-auto text-slate-400" />
          </a>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          Conteúdo da prova escrita (Síntese CONAT): legislação (6 questões), balística (6), normas de segurança (3) e funcionamento de armas e munições (5).
        </p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CURSOS
// ---------------------------------------------------------------------------
type Aluno = { nome: string; whatsapp: string };
type Plano = { id: string; aluno: string; whatsapp: string; nivel: string; versao: number; data: string; texto: string };

const PLANOS_TREINO: Record<string, string> = {
  Iniciante: "SEMANA 1 — Segurança e empunhadura (seco, sem munição)\nSEMANA 2 — Visada e respiração, 20 tiros a 5m\nSEMANA 3 — Controle de gatilho, 30 tiros a 5m e 7m\nSEMANA 4 — Simulado do modelo 2.1.1 (10+10 tiros)",
  Intermediário: "SEMANA 1 — Fundamentos: 40 tiros a 5m e 7m\nSEMANA 2 — Transição de alvos e recarga, 50 tiros\nSEMANA 3 — Séries de 4 tiros com tempo (8s), 60 tiros\nSEMANA 4 — Simulado completo 2.2.1 (humanoide + colorido)",
  Avançado: "SEMANA 1 — Precisão a 10m e 15m, 60 tiros\nSEMANA 2 — Tiro sob tempo e estresse, 80 tiros\nSEMANA 3 — Falhas e recarga tática, 80 tiros\nSEMANA 4 — Simulado de porte + avaliação de instrução",
};

const MODELOS_DOCS: { id: string; titulo: string; texto: string }[] = [
  {
    id: "inscricao", titulo: "Ficha de inscrição",
    texto: "FICHA DE INSCRIÇÃO — CURSO DE TIRO\n\nNome completo: _________________________\nCPF: _________________________\nWhatsApp: _________________________\nE-mail: _________________________\nCurso: _________________________\nData: ____/____/________\n\nDeclaro que as informações acima são verdadeiras.\n\nAssinatura: _________________________",
  },
  {
    id: "termo", titulo: "Termo de responsabilidade",
    texto: "TERMO DE RESPONSABILIDADE — CURSO DE TIRO\n\nEu, _________________________, CPF _________________________, declaro que participo do curso por livre e espontânea vontade, que seguirei todas as normas de segurança do instrutor e do clube, e que estou ciente dos riscos inerentes à prática de tiro.\n\nData: ____/____/________\nAssinatura: _________________________",
  },
  {
    id: "contrato", titulo: "Contrato de prestação de serviço",
    texto: "CONTRATO DE PRESTAÇÃO DE SERVIÇO — CURSO DE TIRO\n\nContratante: _________________________\nContratado (instrutor): _________________________\nCurso: _________________________ | Data: ____/____/________\nValor: R$ __________ | Forma de pagamento: __________\n\nO contratado se compromete a ministrar o curso conforme o plano apresentado. O contratante se compromete a seguir as normas de segurança.\n\nAssinaturas: _________________________ / _________________________",
  },
  {
    id: "autorizacao", titulo: "Autorização de uso de imagem",
    texto: "AUTORIZAÇÃO DE USO DE IMAGEM\n\nEu, _________________________, CPF _________________________, autorizo o uso da minha imagem (fotos e vídeos) feitos durante o curso, para divulgação do trabalho do instrutor, sem fins comerciais diretos e sem prazo determinado.\n\nData: ____/____/________\nAssinatura: _________________________",
  },
];

const POSTS_MARKETING = [
  "🎯 Laudo de tiro esta semana no Clube de Tiro! Garanta sua vaga e chegue preparado. Chame no WhatsApp.",
  "🔥 Você sabia? Para renovar seu CR você precisa do laudo de capacidade técnica. Agende o seu — é rápido e sem burocracia.",
  "📚 Estudando para a prova de IAT? O simulado da Tiro Fácil tem 250 questões no padrão da PF. Link na bio.",
  "✅ Laudo psicológico APTO + laudo de tiro no mesmo dia? Fale comigo e monte seu pacote.",
];

function CertificadosCard() {
  const [nome, setNome] = useState("");
  const [data, setData] = useState("");
  const [horas, setHoras] = useState("8");
  const [curso, setCurso] = useState("Curso de Tiro — Formação Básica");
  const [fundo, setFundo] = useState("#0b2239");
  const [logo, setLogo] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const baixar = async () => {
    if (!nome.trim()) { setMsg("Informe o nome do aluno."); return; }
    const W = 1600, H = 1131;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = fundo; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 6; ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2; ctx.strokeRect(60, 60, W - 120, H - 120);
    if (logo) {
      try { const img = await loadImage(logo); ctx.drawImage(img, W / 2 - 90, 110, 180, 180); } catch { /* sem logo */ }
    }
    ctx.fillStyle = "#f59e0b"; ctx.font = "bold 44px system-ui"; ctx.textAlign = "center";
    ctx.fillText("CERTIFICADO", W / 2, logo ? 360 : 260);
    ctx.fillStyle = "#ffffff"; ctx.font = "28px system-ui";
    ctx.fillText("Certificamos que", W / 2, logo ? 420 : 320);
    ctx.font = "bold 64px system-ui";
    const linhas = wrapText(ctx, nome.trim().toUpperCase(), W - 300);
    linhas.forEach((l, i) => ctx.fillText(l, W / 2, (logo ? 500 : 400) + i * 76));
    const baseY = (logo ? 500 : 400) + linhas.length * 76;
    ctx.font = "30px system-ui";
    wrapText(ctx, `concluiu o curso ${curso}, com carga horária de ${horas} horas.`, W - 260).forEach((l, i) => ctx.fillText(l, W / 2, baseY + 30 + i * 42));
    ctx.font = "28px system-ui";
    ctx.fillText(`Data: ${data || new Date().toLocaleDateString("pt-BR")} — Tiro Fácil`, W / 2, H - 130);
    downloadDataUrl(`certificado-${slugify(nome)}.png`, cv.toDataURL("image/png"));
    setMsg("Certificado baixado em PNG.");
  };

  return (
    <Card>
      <div className="flex items-center gap-2"><Award size={20} className="text-amber-500" /><H2>Certificados</H2></div>
      <p className="mt-1 text-sm text-slate-500">Gere o certificado em PNG com nome, data e carga horária. Opcional: logo do instrutor ou do clube.</p>
      <div className="mt-3 space-y-3">
        <Field label="Nome do aluno"><input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" /></Field>
        <Field label="Curso"><input className={inputCls} value={curso} onChange={(e) => setCurso(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data"><input className={inputCls} type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
          <Field label="Carga horária (h)"><input className={inputCls} type="number" min={1} value={horas} onChange={(e) => setHoras(e.target.value)} /></Field>
        </div>
        <Field label="Cor de fundo">
          <div className="flex gap-2">
            {["#0b2239", "#14532d", "#7c2d12"].map((c) => (
              <button key={c} onClick={() => setFundo(c)} className={`h-10 flex-1 rounded-xl border-4 ${fundo === c ? "border-amber-500" : "border-transparent"}`} style={{ background: c }} aria-label={`Fundo ${c}`} />
            ))}
          </div>
        </Field>
        <Field label="Logo do instrutor / clube (opcional)">
          <input type="file" accept="image/*" className={inputCls}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setLogo(await fileToDataUrl(f)); }} />
        </Field>
        {logo && <img src={logo} alt="Logo" className="h-16 rounded-lg border border-slate-200 object-contain" />}
        <Btn onClick={baixar} className="w-full"><span className="inline-flex items-center gap-2"><Download size={16} /> Baixar certificado (PNG)</span></Btn>
        {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      </div>
    </Card>
  );
}

function CursosTab({ irParaArte }: { irParaArte: () => void }) {
  const [turma, setTurma] = useLocal<Aluno[]>("spq-turma", []);
  const [nomeAluno, setNomeAluno] = useState("");
  const [zapAluno, setZapAluno] = useState("");
  const [planos, setPlanos] = useLocal<Plano[]>("spq-planos-treino", []);
  const [pAluno, setPAluno] = useState("");
  const [pZap, setPZap] = useState("");
  const [pNivel, setPNivel] = useState("Iniciante");
  const [docAberto, setDocAberto] = useState<string | null>(null);

  const addAluno = () => {
    if (!nomeAluno.trim() || !zapAluno.trim()) return;
    setTurma([...turma, { nome: nomeAluno.trim(), whatsapp: zapAluno.trim() }]);
    setNomeAluno(""); setZapAluno("");
  };
  const criarPlano = () => {
    if (!pAluno.trim() || !pZap.trim()) return;
    const versao = planos.filter((p) => p.aluno.toLowerCase() === pAluno.trim().toLowerCase()).length + 1;
    const novo: Plano = {
      id: `${Date.now()}`, aluno: pAluno.trim(), whatsapp: pZap.trim(), nivel: pNivel, versao,
      data: new Date().toLocaleDateString("pt-BR"), texto: PLANOS_TREINO[pNivel],
    };
    setPlanos([novo, ...planos]);
    setPAluno(""); setPZap("");
  };

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2"><Users size={20} className="text-amber-500" /><H2>Agenda e Turmas</H2></div>
        <p className="mt-1 text-sm text-slate-500">Cadastre o aluno com nome e WhatsApp (com DDD) e envie o lembrete pronto.</p>
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome do aluno"><input className={inputCls} value={nomeAluno} onChange={(e) => setNomeAluno(e.target.value)} placeholder="Nome" /></Field>
            <Field label="WhatsApp (DDD)"><input className={inputCls} value={zapAluno} onChange={(e) => setZapAluno(e.target.value)} placeholder="(22) 99999-9999" /></Field>
          </div>
          <Btn onClick={addAluno} className="w-full">Adicionar à turma</Btn>
          {turma.map((a, i) => (
            <div key={i} className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#0b2239]">{a.nome}</p>
                <p className="text-xs text-slate-500">{a.whatsapp}</p>
              </div>
              <a className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                href={waLink(a.whatsapp, `Olá, ${a.nome}! Passando para lembrar do nosso curso/treino de tiro. Qualquer dúvida, estou à disposição!`)} target="_blank" rel="noreferrer">
                <MessageCircle size={14} /> Lembrete
              </a>
              <button onClick={() => setTurma(turma.filter((_, j) => j !== i))} className="text-slate-400" aria-label="Remover"><X size={16} /></button>
            </div>
          ))}
        </div>
      </Card>

      <CertificadosCard />

      <Card>
        <div className="flex items-center gap-2"><FileText size={20} className="text-amber-500" /><H2>Modelos prontos</H2></div>
        <p className="mt-1 text-sm text-slate-500">Copie ou baixe o documento e adapte com os seus dados.</p>
        <div className="mt-3 space-y-2">
          {MODELOS_DOCS.map((d) => (
            <div key={d.id} className="rounded-xl border border-slate-200">
              <button onClick={() => setDocAberto(docAberto === d.id ? null : d.id)} className="flex w-full items-center gap-2 p-3 text-left">
                <FileCheck size={18} className="text-amber-500" />
                <span className="flex-1 text-sm font-bold text-[#0b2239]">{d.titulo}</span>
                <ChevronDown size={16} className={`text-slate-400 transition-transform ${docAberto === d.id ? "rotate-180" : ""}`} />
              </button>
              {docAberto === d.id && (
                <div className="border-t border-slate-100 p-3">
                  <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{d.texto}</pre>
                  <div className="mt-3 flex gap-2">
                    <CopyBtn text={d.texto} />
                    <button onClick={() => downloadText(`${slugify(d.titulo)}.txt`, d.texto)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0b2239]">
                      <Download size={14} /> Baixar .txt
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2"><ClipboardList size={20} className="text-amber-500" /><H2>Plano de treino</H2></div>
        <p className="mt-1 text-sm text-slate-500">Escolha o nível, cadastre o aluno e envie o plano por WhatsApp. Cada novo plano do mesmo aluno vira uma versão com data.</p>
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome do aluno"><input className={inputCls} value={pAluno} onChange={(e) => setPAluno(e.target.value)} placeholder="Nome" /></Field>
            <Field label="WhatsApp (DDD)"><input className={inputCls} value={pZap} onChange={(e) => setPZap(e.target.value)} placeholder="(22) 99999-9999" /></Field>
          </div>
          <Field label="Nível">
            <select className={inputCls} value={pNivel} onChange={(e) => setPNivel(e.target.value)}>
              {Object.keys(PLANOS_TREINO).map((n) => <option key={n}>{n}</option>)}
            </select>
          </Field>
          <Btn onClick={criarPlano} className="w-full">Criar plano de treino</Btn>
          {planos.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-center gap-2">
                <p className="flex-1 text-sm font-bold text-[#0b2239]">{p.aluno} — {p.nivel} <span className="text-xs font-normal text-slate-500">(v{p.versao} · {p.data})</span></p>
                <a className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                  href={waLink(p.whatsapp, `Olá, ${p.aluno}! Segue seu plano de treino (${p.nivel} — versão ${p.versao}, ${p.data}):\n\n${p.texto}`)} target="_blank" rel="noreferrer">
                  <Send size={14} /> Enviar
                </a>
              </div>
              <pre className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{p.texto}</pre>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2"><Megaphone size={20} className="text-amber-500" /><H2>Marketing</H2></div>
        <p className="mt-1 text-sm text-slate-500">Posts prontos para copiar e publicar. Para montar a arte da chamada, use a aba Arte.</p>
        <div className="mt-3 space-y-2">
          {POSTS_MARKETING.map((p, i) => (
            <div key={i} className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm leading-relaxed text-slate-700">{p}</p>
              <div className="mt-2"><CopyBtn text={p} label="Copiar post" /></div>
            </div>
          ))}
        </div>
        <Btn variant="amber" onClick={irParaArte} className="mt-3 w-full">
          <span className="inline-flex items-center gap-2"><Palette size={16} /> Criar arte da chamada</span>
        </Btn>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PÁGINA — cadastro do instrutor (modelo premium)
// ---------------------------------------------------------------------------
const TERMOS_PAGINA = [
  "A Tiro Fácil cria e mantém a minha página personalizada de agendamentos.",
  "O valor é R$ 17,77/mês ou R$ 177,70/ano; atraso suspende a página e o acesso.",
  "A Tiro Fácil não opera a minha conta, a minha agenda nem os dados dos meus alunos.",
  "Autorizo o uso das fotos enviadas (perfil, capa e armas) na minha página.",
  "A comissão de 20% sobre os produtos do simulado é paga pela Kiwify.",
  "Posso cancelar a qualquer momento; a página sai do ar ao fim do período pago.",
];

function PaginaTab() {
  const qc = useQueryClient();
  const pageQ = useQuery({ queryKey: ["page"], queryFn: async () => { const r = await api.getMyPage(); return r?.page ?? null; } });
  const page = pageQ.data as any;
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [portaria, setPortaria] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("RJ");
  const [clubes, setClubes] = useState("");
  const [armasSel, setArmasSel] = useState<string[]>([]);
  const [termos, setTermos] = useState<boolean[]>(TERMOS_PAGINA.map(() => false));
  const [msg, setMsg] = useState("");
  const [salvo, setSalvo] = useState(false);
  const [criando, setCriando] = useState(false);
  const [fotoMsg, setFotoMsg] = useState("");
  const loadedRef = useRef(false);

  useEffect(() => {
    if (page && !loadedRef.current) {
      loadedRef.current = true;
      setNome(page.nome ?? "");
      setWhatsapp(page.whatsapp ?? "");
      setInstagram(page.instagram ?? "");
      setPortaria(page.portaria ?? "");
      setCidade(page.cidade ?? "");
      setUf(page.uf ?? "RJ");
      setClubes((page.clubes ?? []).join(", "));
      setArmasSel((page.armas ?? []).map((a: any) => a.nome));
      if (page.slug) setSalvo(true);
    }
  }, [page]);

  const slug = slugify(nome);
  const termosOk = termos.every(Boolean);
  const fotosOk = !!(page?.fotoPerfilUrl && page?.fotoCapaUrl);

  const salvar = useMutation({
    mutationFn: async () => api.saveInstructorPage({
      nome, slug, whatsapp, instagram, portaria, cidade, uf,
      clubes: clubes.split(",").map((c) => c.trim()).filter(Boolean),
      armas: armasSel.map((n) => ({ nome: n, fotoBlobKey: (page?.armas ?? []).find((a: any) => a.nome === n)?.fotoBlobKey ?? "" })),
      termoAceito: true,
    }),
    onSuccess: async (r: any) => {
      if (r?.ok) { setMsg(`Cadastro salvo. ${r.link ? `Link da página: ${r.link}` : ""} Status: em preparação.`); setSalvo(true); await qc.invalidateQueries({ queryKey: ["page"] }); }
      else setMsg(r?.message ?? "Não foi possível salvar.");
    },
    onError: () => setMsg("Erro ao salvar. Tente de novo."),
  });

  const criar = useMutation({
    mutationFn: async () => api.requestPageCreation(),
    onSuccess: async (r: any) => {
      setCriando(false);
      if (r?.ok) { setMsg(`Página pronta! ${r.createdPageUrl ?? ""}`); await qc.invalidateQueries({ queryKey: ["page"] }); }
      else setMsg(r?.message ?? "Não foi possível criar a página.");
    },
    onError: () => { setCriando(false); setMsg("Erro ao criar a página. Tente de novo."); },
  });

  const uploadFoto = async (file: File, kind: "perfil" | "capa" | "arma", armaNome?: string) => {
    const r: any = await api.uploadPagePhoto({ file, kind, armaNome });
    if (r?.ok) { setFotoMsg("Foto enviada."); await qc.invalidateQueries({ queryKey: ["page"] }); }
    else setFotoMsg(r?.message ?? "Não foi possível enviar a foto.");
  };

  const toggleArma = (n: string) => setArmasSel(armasSel.includes(n) ? armasSel.filter((a) => a !== n) : [...armasSel, n]);

  return (
    <div className="space-y-3">
      <Card className="bg-[#0b2239] text-white">
        <p className="text-xs font-black uppercase tracking-widest text-amber-400">Modelo premium</p>
        <p className="mt-1 text-lg font-bold leading-snug">Sua página de agendamentos</p>
        <p className="mt-1 text-sm text-slate-300">
          Hero azul-marinho, selo “LAUDOS: Clube de Tiro [clube]” e caixas brancas para as fotos das armas —
          o mesmo modelo da página premium do Felipe.
        </p>
        {page?.link && (
          <p className="mt-2 rounded-lg bg-white/10 p-2 text-sm break-all">
            Link: <a className="font-bold text-amber-400 underline" href={page.link} target="_blank" rel="noreferrer">{page.link}</a>
            {page?.status ? <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-[#0b2239]">{page.status === "publicada" ? "publicada" : "em preparação"}</span> : null}
          </p>
        )}
      </Card>

      <Card>
        <H2>Seus dados</H2>
        <div className="mt-3 space-y-3">
          <Field label="Nome completo"><input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Joice Silva" /></Field>
          <Field label="Nome do link" hint={slug ? `Prévia: tirofacil.com.br/${slug}` : "Digite o nome para ver a prévia do link."}>
            <input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" />
          </Field>
          {slug && <p className="rounded-lg bg-slate-100 p-2 text-sm font-semibold text-[#0b2239]">tirofacil.com.br/{slug}</p>}
          <Field label="WhatsApp (com DDD)"><input className={inputCls} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="(22) 98838-8160" /></Field>
          <Field label="Instagram"><input className={inputCls} value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@seu.instagram" /></Field>
          <Field label="Portaria de credenciamento"><input className={inputCls} value={portaria} onChange={(e) => setPortaria(e.target.value)} placeholder="Ex.: Port. 164/2026 DREX/SR/PF/RJ" /></Field>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><Field label="Cidade"><input className={inputCls} value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="São Pedro da Aldeia" /></Field></div>
            <Field label="UF"><input className={inputCls} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} maxLength={2} /></Field>
          </div>
          <Field label="Clubes onde atende" hint="Separe por vírgula. Ex.: Clube de Tiro 7.62, CT Evolution">
            <input className={inputCls} value={clubes} onChange={(e) => setClubes(e.target.value)} placeholder="Clube de Tiro 7.62" />
          </Field>
        </div>
      </Card>

      <Card>
        <H2>Armas do laudo</H2>
        <p className="mt-1 text-sm text-slate-500">Use exatamente os nomes oficiais. A foto de cada arma é opcional.</p>
        <div className="mt-3 space-y-2">
          {ARMAS_OFICIAIS.map((a) => (
            <button key={a} onClick={() => toggleArma(a)} className={`flex w-full items-center gap-2 rounded-xl border p-3 text-left ${armasSel.includes(a) ? "border-amber-500 bg-amber-50" : "border-slate-200"}`}>
              <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${armasSel.includes(a) ? "border-amber-500 bg-amber-500 text-white" : "border-slate-300"}`}>{armasSel.includes(a) && <Check size={14} />}</span>
              <span className="text-sm font-semibold text-slate-800">{a}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <H2>Fotos — perfil e capa obrigatórias</H2>
        <p className="mt-1 text-sm text-slate-500">
          Salve o cadastro primeiro e depois envie as fotos. Perfil reconhecível, com boa luz; capa é o fundo do topo da página.
          {!fotosOk && salvo ? " Falta foto de perfil e/ou capa." : ""}
        </p>
        <div className="mt-3 space-y-3">
          <Field label="Foto de perfil (obrigatória)">
            <input type="file" accept="image/*" className={inputCls} disabled={!salvo}
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) await uploadFoto(f, "perfil"); }} />
            {page?.fotoPerfilUrl && <img src={page.fotoPerfilUrl} alt="Perfil" className="mt-2 h-20 w-20 rounded-full object-cover" />}
          </Field>
          <Field label="Foto de capa (obrigatória)">
            <input type="file" accept="image/*" className={inputCls} disabled={!salvo}
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) await uploadFoto(f, "capa"); }} />
            {page?.fotoCapaUrl && <img src={page.fotoCapaUrl} alt="Capa" className="mt-2 h-20 w-full rounded-xl object-cover" />}
          </Field>
          {armasSel.map((a) => (
            <Field key={a} label={`Foto — ${a} (opcional)`}>
              <input type="file" accept="image/*" className={inputCls} disabled={!salvo}
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) await uploadFoto(f, "arma", a); }} />
            </Field>
          ))}
          {!salvo && <p className="text-xs text-slate-400">Os campos de foto liberam depois de salvar o cadastro.</p>}
          {fotoMsg && <p className="text-sm text-emerald-700">{fotoMsg}</p>}
        </div>
      </Card>

      <Card>
        <H2>Termo de uso da página personalizada</H2>
        <div className="mt-3 space-y-2">
          {TERMOS_PAGINA.map((t, i) => (
            <button key={i} onClick={() => setTermos(termos.map((v, j) => (j === i ? !v : v)))} className="flex w-full items-start gap-2 text-left">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${termos[i] ? "border-amber-500 bg-amber-500 text-white" : "border-slate-300"}`}>{termos[i] && <Check size={14} />}</span>
              <span className="text-sm text-slate-700">{i + 1}. {t}</span>
            </button>
          ))}
        </div>
        <Btn className="mt-4 w-full" disabled={!nome.trim() || !termosOk || salvar.isPending} onClick={() => { setMsg(""); salvar.mutate(); }}>
          {salvar.isPending ? "Salvando…" : "Salvar cadastro da página"}
        </Btn>
        {!termosOk && <p className="mt-2 text-xs text-slate-400">Marque os 6 itens do termo para salvar.</p>}
        {msg && <p className="mt-2 text-sm leading-relaxed text-emerald-700">{msg}</p>}
      </Card>

      {salvo && (
        <Card>
          <H2>Criar minha página</H2>
          <p className="mt-1 text-sm text-slate-500">
            Status atual: <strong>{page?.creationStatus === "pronta" ? "pronta" : page?.creationStatus === "criando" ? "criando…" : "em preparação"}</strong>
            {page?.creationNote ? ` — ${page.creationNote}` : ""}
          </p>
          {page?.createdPageUrl && (
            <a href={page.createdPageUrl} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">
              <ExternalLink size={16} /> Abrir minha página pronta
            </a>
          )}
          <Btn variant="amber" className="mt-3 w-full" disabled={criando || criar.isPending}
            onClick={() => { setCriando(true); setMsg(""); criar.mutate(); }}>
            {criando || criar.isPending ? "Criando sua página…" : "Criar minha página agora"}
          </Btn>
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SIMULADO — prateleira de produtos + afiliados
// ---------------------------------------------------------------------------
const PRODUTOS = [
  { id: "essencial", nome: "Simulado Essencial", desc: "250 questões no padrão da PF, com explicações.", preco: 49.97, checkout: "https://pay.kiwify.com.br/GXoQADC" },
  { id: "avancado", nome: "Simulado Avançado", desc: "Mais 250 questões, nível mais difícil.", preco: 49.97, checkout: "https://pay.kiwify.com.br/kbCeZsX" },
  { id: "video", nome: "Vídeo “No Dia da Prova”", desc: "Passo a passo do que fazer no dia da prova.", preco: 49.97, checkout: "https://pay.kiwify.com.br/VX1sM6k" },
  { id: "combo", nome: "Combo completo", desc: "Essencial + Avançado + vídeo. Economia de R$ 61,94.", preco: 87.97, checkout: "https://pay.kiwify.com.br/AsA5kxZ" },
];
const PASSOS_AFILIADO = [
  "Abra o checkout do produto na Kiwify (link acima).",
  "Na página do produto, procure o botão de afiliado / 'Quero me afiliar'.",
  "Confirme a afiliação — a comissão é de 20% por venda.",
  "Copie o seu link de afiliado gerado pela Kiwify.",
  "Cole o link no campo abaixo e salve — ele passa a aparecer na sua página.",
];
const MSG_SIMULADO = (produto: string, link: string) =>
  `Olá! Depois do laudo, vale treinar a prova teórica: o ${produto} da Tiro Fácil tem questões no padrão da PF. Dá uma olhada: ${link || "(cole aqui o seu link de afiliado)"}`;

function SimulTab() {
  const qc = useQueryClient();
  const pageQ = useQuery({ queryKey: ["page"], queryFn: async () => { const r = await api.getMyPage(); return r?.page ?? null; } });
  const page = pageQ.data as any;
  const links: Record<string, string> = page?.affiliateLinks ?? {};
  const [aberto, setAberto] = useState<string | null>(null);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [okMsg, setOkMsg] = useState("");

  const salvarLink = useMutation({
    mutationFn: async (args: { product: string; link: string }) => api.saveProductAffiliateLink(args),
    onSuccess: async () => { setOkMsg("Link de afiliado salvo."); await qc.invalidateQueries({ queryKey: ["page"] }); },
  });

  return (
    <div className="space-y-3">
      <Card className="bg-[#0b2239] text-white">
        <p className="text-lg font-bold">Simulados da Tiro Fácil</p>
        <p className="mt-1 text-sm text-slate-300">
          Ofereça aos seus alunos e ganhe <strong className="text-amber-400">20% de comissão</strong> por venda, paga pela Kiwify.
          O aluno compra pelo seu link de afiliado — você não se envolve na prova dele.
        </p>
      </Card>
      {PRODUTOS.map((p) => {
        const comissao = (p.preco * 0.2).toFixed(2).replace(".", ",");
        const preco = p.preco.toFixed(2).replace(".", ",");
        const linkSalvo = links[p.id] ?? "";
        const val = edit[p.id] ?? linkSalvo;
        const open = aberto === p.id;
        return (
          <Card key={p.id}>
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600"><Target size={22} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-[#0b2239]">{p.nome}</p>
                <p className="text-sm text-slate-600">{p.desc}</p>
                <p className="mt-1 text-sm"><strong className="text-[#0b2239]">R$ {preco}</strong> <span className="text-emerald-700">· sua comissão: R$ {comissao} por venda</span></p>
              </div>
            </div>
            <button onClick={() => setAberto(open ? null : p.id)} className="mt-3 flex w-full items-center gap-1 text-sm font-bold text-[#0b2239]">
              <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} /> Como me afiliar a este produto
            </button>
            {open && (
              <ol className="mt-2 space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                {PASSOS_AFILIADO.map((s, i) => <li key={i}>{i + 1}. {s}</li>)}
                <li><a className="font-bold text-[#0b2239] underline" href={p.checkout} target="_blank" rel="noreferrer">Abrir o checkout do produto na Kiwify</a></li>
              </ol>
            )}
            <div className="mt-3 space-y-2">
              <Field label="Seu link de afiliado deste produto">
                <input className={inputCls} value={val} onChange={(e) => setEdit({ ...edit, [p.id]: e.target.value })} placeholder="Cole aqui o link de afiliado da Kiwify" />
              </Field>
              <Btn className="w-full" disabled={salvarLink.isPending || !val.trim()} onClick={() => salvarLink.mutate({ product: p.id, link: val.trim() })}>
                Salvar link de afiliado
              </Btn>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Mensagem pronta — enviar ao aluno depois do agendamento</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{MSG_SIMULADO(p.nome, linkSalvo)}</p>
                <div className="mt-2"><CopyBtn text={MSG_SIMULADO(p.nome, linkSalvo)} label="Copiar mensagem" /></div>
              </div>
            </div>
          </Card>
        );
      })}
      {okMsg && <p className="text-center text-sm text-emerald-700">{okMsg}</p>}
      <p className="px-1 text-center text-xs text-slate-400">Envie o simulado pelo link tirofacil.com.br/simulado, onde o aluno escolhe o produto — ou pelo seu link de afiliado direto.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ARTE — chamada de laudo (story 1080x1920) e chamada de curso
// ---------------------------------------------------------------------------
const DIAS_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function proximasDatas(dias: number[]): string {
  // dias: 0=Dom..6=Sáb (JS). Retorna "Qui 10/12 e Sex 11/12" para os próximos 7 dias.
  const hoje = new Date();
  const partes: string[] = [];
  for (let d = 0; d < 7; d++) {
    const dt = new Date(hoje);
    dt.setDate(hoje.getDate() + d);
    if (dias.includes(dt.getDay())) {
      partes.push(`${DIAS_SEMANA[(dt.getDay() + 6) % 7]} ${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`);
    }
  }
  return partes.join("  •  ");
}

async function desenharMontagemLaudo(opts: {
  foto: string | null; nome: string; clube: string; cidade: string; whatsapp: string;
  dias: number[]; todosDias: boolean; hora: string; modelo: 1 | 2;
}): Promise<string> {
  const W = 1080, H = 1920;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, H);
  if (opts.foto) {
    try {
      const img = await loadImage(opts.foto);
      if (opts.modelo === 1) drawCover(ctx, img, W, H);
      else drawCover(ctx, img, W, 1180);
    } catch { /* sem foto */ }
  }
  // selo Tiro Fácil (área segura, topo)
  ctx.save();
  ctx.beginPath(); ctx.arc(150, 150, 78, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.beginPath(); ctx.arc(150, 150, 70, 0, Math.PI * 2); ctx.fillStyle = NAVY; ctx.fill();
  ctx.fillStyle = "#f59e0b"; ctx.font = "black 44px system-ui"; ctx.textAlign = "center";
  ctx.fillText("🔥", 150, 166);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 30px system-ui"; ctx.textAlign = "left";
  ctx.fillText("TIRO FÁCIL", 250, 160);
  ctx.restore();
  const datas = opts.todosDias ? "Todos os dias" : proximasDatas(opts.dias);
  if (opts.modelo === 1) {
    const grad = ctx.createLinearGradient(0, 1050, 0, H);
    grad.addColorStop(0, "rgba(11,34,57,0)"); grad.addColorStop(1, "rgba(11,34,57,0.96)");
    ctx.fillStyle = grad; ctx.fillRect(0, 1050, W, H - 1050);
    ctx.fillStyle = "#f59e0b"; ctx.font = "black 92px system-ui"; ctx.textAlign = "center";
    ctx.fillText("LAUDO DE TIRO", W / 2, 1300);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 64px system-ui";
    const linhas = wrapText(ctx, opts.nome || "Seu nome", W - 120);
    linhas.forEach((l, i) => ctx.fillText(l, W / 2, 1400 + i * 74));
    const y0 = 1400 + linhas.length * 74;
    ctx.font = "bold 44px system-ui"; ctx.fillStyle = "#f59e0b";
    ctx.fillText(`LAUDOS: Clube de Tiro ${opts.clube || "[clube]"}`, W / 2, y0 + 30);
    ctx.fillStyle = "#ffffff"; ctx.font = "40px system-ui";
    ctx.fillText(opts.cidade || "Sua cidade", W / 2, y0 + 100);
    ctx.fillText(datas, W / 2, y0 + 170);
    if (opts.hora.trim()) ctx.fillText(`Horário: ${opts.hora.trim()}`, W / 2, y0 + 240);
    ctx.font = "bold 44px system-ui"; ctx.fillStyle = "#f59e0b";
    ctx.fillText(`WhatsApp: ${opts.whatsapp || "(00) 00000-0000"}`, W / 2, y0 + (opts.hora.trim() ? 320 : 240));
  } else {
    ctx.fillStyle = NAVY; ctx.fillRect(0, 1180, W, H - 1180);
    ctx.fillStyle = "#f59e0b"; ctx.font = "black 88px system-ui"; ctx.textAlign = "center";
    ctx.fillText("LAUDO DE TIRO", W / 2, 1330);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 58px system-ui";
    const linhas = wrapText(ctx, opts.nome || "Seu nome", W - 120);
    linhas.forEach((l, i) => ctx.fillText(l, W / 2, 1420 + i * 68));
    const y0 = 1420 + linhas.length * 68;
    ctx.font = "bold 40px system-ui"; ctx.fillStyle = "#f59e0b";
    ctx.fillText(`LAUDOS: Clube de Tiro ${opts.clube || "[clube]"}`, W / 2, y0 + 24);
    ctx.fillStyle = "#ffffff"; ctx.font = "38px system-ui";
    ctx.fillText(opts.cidade || "Sua cidade", W / 2, y0 + 88);
    ctx.fillText(datas, W / 2, y0 + 152);
    if (opts.hora.trim()) ctx.fillText(`Horário: ${opts.hora.trim()}`, W / 2, y0 + 216);
    ctx.font = "bold 42px system-ui"; ctx.fillStyle = "#f59e0b";
    ctx.fillText(`WhatsApp: ${opts.whatsapp || "(00) 00000-0000"}`, W / 2, y0 + (opts.hora.trim() ? 292 : 216));
  }
  return cv.toDataURL("image/png");
}

function ArteTab() {
  const pageQ = useQuery({ queryKey: ["page"], queryFn: async () => { const r = await api.getMyPage(); return r?.page ?? null; } });
  const page = pageQ.data as any;
  const [foto, setFoto] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [clube, setClube] = useState("");
  const [cidade, setCidade] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [todosDias, setTodosDias] = useState(false);
  const [dias, setDias] = useState<number[]>([4, 5]); // Qui + Sex (padrão)
  const [hora, setHora] = useState("");
  const [modelo, setModelo] = useState<1 | 2>(1);
  const [previa, setPrevia] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const loadedRef = useRef(false);
  useEffect(() => {
    if (page && !loadedRef.current) {
      loadedRef.current = true;
      setNome(page.nome ?? "");
      setCidade(page.cidade ?? "");
      setWhatsapp(page.whatsapp ?? "");
      if (page.clubes?.[0]) setClube(page.clubes[0]);
    }
  }, [page]);

  const toggleDia = (d: number) => setDias(dias.includes(d) ? dias.filter((x) => x !== d) : [...dias, d]);
  const gerar = async (baixar: boolean) => {
    setGerando(true);
    try {
      const url = await desenharMontagemLaudo({ foto, nome, clube, cidade, whatsapp, dias, todosDias, hora, modelo });
      setPrevia(url);
      if (baixar) downloadDataUrl(`chamada-laudo-modelo-${modelo}.png`, url);
    } finally { setGerando(false); }
  };

  // Chamada de curso
  const [cFoto, setCFoto] = useState<string | null>(null);
  const [cNome, setCNome] = useState("");
  const [cDia, setCDia] = useState("");
  const [cHora, setCHora] = useState("");
  const [cLocal, setCLocal] = useState("");
  const [cInstrutor, setCInstrutor] = useState("");
  const [cArmas, setCArmas] = useState("");
  const [cMunicao, setCMunicao] = useState("");
  const [cPreco, setCPreco] = useState("");
  const [cZap, setCZap] = useState("");
  const [cPrevia, setCPrevia] = useState<string | null>(null);

  const gerarCurso = async (baixar: boolean) => {
    const W = 1080, H = 1920;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = NAVY; ctx.fillRect(0, 0, W, H);
    if (cFoto) { try { const img = await loadImage(cFoto); drawCover(ctx, img, W, 1000); } catch { /* sem foto */ } }
    const grad = ctx.createLinearGradient(0, 700, 0, 1100);
    grad.addColorStop(0, "rgba(11,34,57,0)"); grad.addColorStop(1, NAVY);
    ctx.fillStyle = grad; ctx.fillRect(0, 700, W, 400);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f59e0b"; ctx.font = "black 84px system-ui";
    const linhas = wrapText(ctx, (cNome || "Curso de Tiro").toUpperCase(), W - 100);
    linhas.forEach((l, i) => ctx.fillText(l, W / 2, 1180 + i * 92));
    let y = 1180 + linhas.length * 92 + 30;
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 46px system-ui";
    const info = [
      cDia ? `📅 ${cDia}` : "",
      cHora ? `🕙 ${cHora}` : "",
      cLocal ? `📍 ${cLocal}` : "",
      cInstrutor ? `👨‍🏫 ${cInstrutor}` : "",
      cArmas ? `🔫 ${cArmas}` : "",
      cMunicao ? `🎯 ${cMunicao} munições` : "",
      cPreco ? `💰 R$ ${cPreco}` : "",
    ].filter(Boolean);
    info.forEach((l) => { ctx.fillText(l, W / 2, y); y += 64; });
    ctx.fillStyle = "#f59e0b"; ctx.font = "bold 48px system-ui";
    ctx.fillText(`Inscrições: ${cZap || "(00) 00000-0000"}`, W / 2, y + 30);
    const url = cv.toDataURL("image/png");
    setCPrevia(url);
    if (baixar) downloadDataUrl("chamada-curso.png", url);
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2"><Camera size={20} className="text-amber-500" /><H2>Chamada de laudo</H2></div>
          <p className="mt-1 text-sm text-slate-500">Story 1080×1920 com a sua foto em tela cheia e o selo Tiro Fácil.</p>
          <div className="mt-3 space-y-3">
            <Field label="Foto (tela cheia)">
              <input type="file" accept="image/*" className={inputCls}
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFoto(await fileToDataUrl(f)); }} />
            </Field>
            <Field label="Nome"><input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
            <Field label="Clube"><input className={inputCls} value={clube} onChange={(e) => setClube(e.target.value)} placeholder="7.62" /></Field>
            <Field label="Cidade"><input className={inputCls} value={cidade} onChange={(e) => setCidade(e.target.value)} /></Field>
            <Field label="WhatsApp"><input className={inputCls} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} /></Field>
            <Field label="Dias da semana">
              <div className="space-y-2">
                <button onClick={() => setTodosDias(!todosDias)} className={`flex w-full items-center gap-2 rounded-xl border p-2.5 text-sm font-bold ${todosDias ? "border-amber-500 bg-amber-50" : "border-slate-200"}`}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${todosDias ? "border-amber-500 bg-amber-500 text-white" : "border-slate-300"}`}>{todosDias && <Check size={14} />}</span>
                  Todos os dias
                </button>
                {!todosDias && (
                  <div className="grid grid-cols-7 gap-1">
                    {DIAS_SEMANA.map((d, i) => {
                      const jsDay = (i + 1) % 7; // Seg=1 ... Dom=0
                      const sel = dias.includes(jsDay);
                      return (
                        <button key={d} onClick={() => toggleDia(jsDay)}
                          className={`rounded-lg py-2 text-[11px] font-bold ${sel ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                          {d}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </Field>
            <Field label="Horário (opcional — deixe em branco para não mostrar)">
              <input className={inputCls} value={hora} onChange={(e) => setHora(e.target.value)} placeholder="Ex.: 10:30 (ou vazio)" />
            </Field>
            <p className="text-xs text-slate-400">Datas da semana: {todosDias ? "Todos os dias" : proximasDatas(dias) || "escolha ao menos um dia"}</p>
            <div className="flex gap-2">
              <Btn variant="primary" disabled={gerando} onClick={() => gerar(false)} className="flex-1">{gerando ? "Gerando…" : "Ver prévia"}</Btn>
              <Btn variant="amber" disabled={gerando} onClick={() => gerar(true)} className="flex-1">
                <span className="inline-flex items-center gap-1"><Download size={15} /> Baixar PNG</span>
              </Btn>
            </div>
            {previa && <img src={previa} alt="Prévia da chamada de laudo" className="w-full rounded-xl border border-slate-200" />}
            {/* Modelos da chamada de laudo — abaixo só deste card. */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Modelo:</span>
              {([1, 2] as const).map((m) => (
                <button key={m} onClick={() => { setModelo(m); setPrevia(null); }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${modelo === m ? "bg-[#0b2239] text-white" : "border border-slate-300 bg-white text-[#0b2239]"}`}>
                  Modelo {m}
                </button>
              ))}
              <span className="text-xs text-slate-400">{modelo === 1 ? "Foto em tela cheia" : "Foto no topo, painel azul-marinho embaixo"}</span>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2"><Video size={20} className="text-amber-500" /><H2>Chamada de curso</H2></div>
          <p className="mt-1 text-sm text-slate-500">Story 1080×1920 para divulgar um curso ou turma.</p>
          <div className="mt-3 space-y-3">
            <Field label="Foto de fundo">
              <input type="file" accept="image/*" className={inputCls}
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCFoto(await fileToDataUrl(f)); }} />
            </Field>
            <Field label="Nome do curso"><input className={inputCls} value={cNome} onChange={(e) => setCNome(e.target.value)} placeholder="Ex.: Curso Básico de Tiro" /></Field>
            <Field label="Dia"><input className={inputCls} value={cDia} onChange={(e) => setCDia(e.target.value)} placeholder="Ex.: Sábado, 20/12" /></Field>
            <Field label="Horário"><input className={inputCls} value={cHora} onChange={(e) => setCHora(e.target.value)} placeholder="Ex.: 09:00" /></Field>
            <Field label="Local"><input className={inputCls} value={cLocal} onChange={(e) => setCLocal(e.target.value)} placeholder="Ex.: Clube de Tiro 7.62" /></Field>
            <Field label="Instrutor"><input className={inputCls} value={cInstrutor} onChange={(e) => setCInstrutor(e.target.value)} /></Field>
            <Field label="Armas"><input className={inputCls} value={cArmas} onChange={(e) => setCArmas(e.target.value)} placeholder="Ex.: Pistola 9mm e revólver .38" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Munições (qtd.)"><input className={inputCls} value={cMunicao} onChange={(e) => setCMunicao(e.target.value)} placeholder="Ex.: 50" /></Field>
              <Field label="Preço (R$)"><input className={inputCls} value={cPreco} onChange={(e) => setCPreco(e.target.value)} placeholder="Ex.: 297,00" /></Field>
            </div>
            <Field label="WhatsApp p/ inscrições"><input className={inputCls} value={cZap} onChange={(e) => setCZap(e.target.value)} /></Field>
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => gerarCurso(false)} className="flex-1">Ver prévia</Btn>
              <Btn variant="amber" onClick={() => gerarCurso(true)} className="flex-1">
                <span className="inline-flex items-center gap-1"><Download size={15} /> Baixar PNG</span>
              </Btn>
            </div>
            {cPrevia && <img src={cPrevia} alt="Prévia da chamada de curso" className="w-full rounded-xl border border-slate-200" />}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CIRCULARES
// ---------------------------------------------------------------------------
function CircTab() {
  const qc = useQueryClient();
  const listQ = useQuery({ queryKey: ["circulars"], queryFn: async () => { const r = await api.listCirculars(); return r?.circulars ?? []; } });
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const enviar = useMutation({
    mutationFn: async () => { if (!file) throw new Error("sem arquivo"); return api.submitCircular(file); },
    onSuccess: async (r: any) => {
      setMsg(r?.message ?? "Enviado.");
      setFile(null);
      await qc.invalidateQueries({ queryKey: ["circulars"] });
    },
    onError: () => setMsg("Erro ao enviar. Confira se o arquivo é um PDF de até 10 MB."),
  });
  const items = (listQ.data ?? []) as any[];
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2"><Send size={20} className="text-amber-500" /><H2>Contribuir com circulares e normas</H2></div>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Recebeu uma circular ou norma nova da PF? Anexe o PDF e envie para revisão.
          A equipe confere a autenticidade antes de entrar na base — <strong>nada entra automaticamente</strong>.
        </p>
        <div className="mt-3 space-y-3">
          <Field label="PDF da circular ou norma">
            <input type="file" accept="application/pdf" className={inputCls}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file && <p className="mt-1 text-sm text-slate-600">{file.name} — {(file.size / 1024).toFixed(0)} KB</p>}
          </Field>
          <Btn className="w-full" disabled={!file || enviar.isPending} onClick={() => { setMsg(""); enviar.mutate(); }}>
            {enviar.isPending ? "Enviando…" : "Enviar para revisão"}
          </Btn>
          {msg && <p className="text-sm text-emerald-700">{msg}</p>}
        </div>
      </Card>
      <Card>
        <H2>Aguardando revisão</H2>
        {listQ.isLoading && <p className="mt-2 text-sm text-slate-500">Carregando…</p>}
        {!listQ.isLoading && items.length === 0 && (
          <p className="mt-2 text-sm text-slate-500">Nenhuma circular enviada ainda. A sua pode ser a primeira.</p>
        )}
        <div className="mt-2 space-y-2">
          {items.map((c: any) => (
            <div key={c.id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-3">
              <FileText size={18} className="shrink-0 text-amber-500" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#0b2239]">{c.filename}</p>
                <p className="text-xs text-slate-500">{c.createdAt ? new Date(c.createdAt).toLocaleDateString("pt-BR") : ""} · {(c.sizeBytes / 1024).toFixed(0)} KB</p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-800">Aguardando revisão</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// LOGIN + PRIMEIRO ACESSO
// ---------------------------------------------------------------------------
function LoginScreen({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState("");
  const [msgTipo, setMsgTipo] = useState<"erro" | "ok">("erro");
  const [bloqueada, setBloqueada] = useState(false);
  const [modo, setModo] = useState<"login" | "primeiro" | "senha" | "manual">("login");
  const [token, setToken] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [manualMsg, setManualMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("token");
    const e = q.get("email");
    if (t && e) { setToken(t); setEmail(e); setModo("senha"); }
  }, []);

  const entrar = async () => {
    setBusy(true); setMsg("");
    try {
      const r: any = await api.login({ email, password: senha });
      if (r?.ok) { onLoggedIn(); return; }
      setMsg(r?.message ?? "Não foi possível entrar.");
      setMsgTipo("erro");
      if (r?.status === "aguardando_primeiro_acesso") setModo("primeiro");
      if (["atrasada", "cancelada", "reembolsada", "chargeback"].includes(r?.status)) setBloqueada(true);
    } catch { setMsg("Erro de conexão. Tente de novo."); setMsgTipo("erro"); }
    finally { setBusy(false); }
  };

  const pedirLink = async () => {
    setBusy(true);
    try {
      const r: any = await api.requestFirstAccess({ email });
      setMsg(r?.message ?? "Link enviado, se houver assinatura com este e-mail."); setMsgTipo("ok");
    } catch { setMsg("Erro ao pedir o link. Tente de novo."); setMsgTipo("erro"); }
    finally { setBusy(false); }
  };

  const criarSenha = async () => {
    setBusy(true);
    try {
      const r: any = await api.setPassword({ email, token, password: novaSenha });
      if (r?.ok) { setMsg("Senha criada. Agora é só entrar."); setMsgTipo("ok"); setModo("login"); }
      else { setMsg(r?.message ?? "Não foi possível criar a senha."); setMsgTipo("erro"); }
    } catch { setMsg("Erro ao criar a senha."); setMsgTipo("erro"); }
    finally { setBusy(false); }
  };

  const pedirManual = async () => {
    setBusy(true);
    try {
      const r: any = await api.requestManualActivation({ email, message: manualMsg });
      setMsg(r?.message ?? "Pedido registrado."); setMsgTipo("ok");
    } catch { setMsg("Erro ao registrar o pedido."); setMsgTipo("erro"); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0b2239] text-3xl">🔥</div>
        <h1 className="mt-3 text-2xl font-black text-[#0b2239]">Secretaria Pista Quente</h1>
        <p className="text-sm text-slate-500">Área do assinante Tiro Fácil</p>
      </div>

      <Card>
        {modo === "login" && (
          <div className="space-y-3">
            <Field label="E-mail"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="O mesmo e-mail da compra" autoComplete="email" /></Field>
            <Field label="Senha"><input className={inputCls} type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" autoComplete="current-password" onKeyDown={(e) => { if (e.key === "Enter") entrar(); }} /></Field>
            <Btn className="w-full" disabled={busy || !email.trim() || !senha} onClick={entrar}>{busy ? "Entrando…" : "Entrar"}</Btn>
            <div className="flex justify-between text-xs">
              <button className="font-bold text-[#0b2239] underline" onClick={() => setModo("primeiro")}>Primeiro acesso</button>
              <button className="font-bold text-[#0b2239] underline" onClick={() => setModo("manual")}>Assinei e não consigo entrar</button>
            </div>
          </div>
        )}

        {modo === "primeiro" && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-600">Primeiro acesso: informe o e-mail da compra na Kiwify e enviamos o link para criar a sua senha.</p>
            <Field label="E-mail da compra"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" /></Field>
            <Btn className="w-full" disabled={busy || !email.trim()} onClick={pedirLink}>Enviar link de primeiro acesso</Btn>
            <button className="w-full text-center text-xs font-bold text-[#0b2239] underline" onClick={() => setModo("login")}>Voltar ao login</button>
          </div>
        )}

        {modo === "senha" && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-600">Crie a sua senha de acesso (mínimo de 8 caracteres).</p>
            <Field label="E-mail"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Nova senha"><input className={inputCls} type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} placeholder="Mínimo de 8 caracteres" /></Field>
            <Btn className="w-full" disabled={busy || novaSenha.length < 8} onClick={criarSenha}>Criar senha e entrar</Btn>
            <button className="w-full text-center text-xs font-bold text-[#0b2239] underline" onClick={() => setModo("login")}>Voltar ao login</button>
          </div>
        )}

        {modo === "manual" && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-600">Se você assinou e o acesso não chegou, peça a ativação manual. A equipe confere a assinatura na Kiwify e libera o seu acesso.</p>
            <Field label="E-mail da compra"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Mensagem (opcional)"><textarea className={inputCls} rows={3} value={manualMsg} onChange={(e) => setManualMsg(e.target.value)} placeholder="Ex.: assinei ontem, plano mensal" /></Field>
            <Btn className="w-full" disabled={busy || !email.trim()} onClick={pedirManual}>Pedir ativação manual</Btn>
            <button className="w-full text-center text-xs font-bold text-[#0b2239] underline" onClick={() => setModo("login")}>Voltar ao login</button>
          </div>
        )}

        {msg && (
          <p className={`mt-3 rounded-xl p-3 text-sm leading-relaxed ${msgTipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg}</p>
        )}

        {bloqueada && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-bold text-amber-900">Assinatura não está ativa.</p>
            <p className="mt-1 text-sm text-amber-900">Renove para voltar a entrar:</p>
            <div className="mt-2 flex gap-2">
              <a href={RENEW_MENSAL} target="_blank" rel="noreferrer" className="flex-1 rounded-xl bg-[#0b2239] px-3 py-2.5 text-center text-sm font-bold text-white">Mensal — R$ 17,77</a>
              <a href={RENEW_ANUAL} target="_blank" rel="noreferrer" className="flex-1 rounded-xl bg-amber-500 px-3 py-2.5 text-center text-sm font-bold text-[#0b2239]">Anual — R$ 177,70</a>
            </div>
          </div>
        )}
      </Card>

      <p className="mt-4 text-center text-xs text-slate-400">
        Ainda não é assinante? Assine a Tiro Fácil e tenha a Secretaria + sua página de agendamentos.
        Suporte: {SUPORTE_EMAIL}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// APP
// ---------------------------------------------------------------------------
type TabId = "guia" | "cred" | "estudos" | "cursos" | "pagina" | "simul" | "arte" | "circ";
const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: "guia", label: "Guia", icon: <BookOpen size={20} /> },
  { id: "cred", label: "Cred.", icon: <BadgeCheck size={20} /> },
  { id: "estudos", label: "Estudos", icon: <GraduationCap size={20} /> },
  { id: "cursos", label: "Cursos", icon: <Video size={20} /> },
  { id: "pagina", label: "Página", icon: <LayoutTemplate size={20} /> },
  { id: "simul", label: "Simul.", icon: <Target size={20} /> },
  { id: "arte", label: "Arte", icon: <Palette size={20} /> },
  { id: "circ", label: "Circ.", icon: <FileText size={20} /> },
];
const TAB_TITLES: Record<TabId, string> = {
  guia: "Guia do IAT", cred: "Credenciamento", estudos: "Estudos — virar IAT",
  cursos: "Cursos", pagina: "Minha página", simul: "Simulado", arte: "Arte", circ: "Circulares",
};

export function App() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabId>("guia");
  const [authed, setAuthed] = useState<boolean | null>(null);
  const meQ = useQuery({
    queryKey: ["me"], queryFn: async () => { const r = await api.getMySubscription(); return r; },
    retry: false,
  });
  useEffect(() => {
    if (meQ.data) setAuthed(!!meQ.data?.ok);
    if (meQ.isError) setAuthed(false);
  }, [meQ.data, meQ.isError]);

  const sair = async () => {
    await api.logout();
    setAuthed(false);
    await qc.invalidateQueries();
  };

  if (authed === null) {
    return <div className="flex min-h-dvh items-center justify-center bg-[#0b2239] text-white"><p className="text-lg font-bold">🔥 Carregando…</p></div>;
  }
  if (!authed) return <LoginScreen onLoggedIn={() => { setAuthed(true); qc.invalidateQueries(); }} />;

  const me = meQ.data as any;
  return (
    <div className="min-h-dvh bg-slate-100 pb-24">
      <header className="sticky top-0 z-20 bg-[#0b2239] text-white shadow">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <span className="text-xl">🔥</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-black leading-tight">Secretaria Pista Quente</p>
            <p className="truncate text-xs text-slate-300">{TAB_TITLES[tab]}{me?.email ? ` · ${me.email}` : ""}</p>
          </div>
          {me?.status === "cancelada" && me?.accessUntil && (
            <span className="shrink-0 rounded-full bg-amber-500 px-2 py-1 text-[10px] font-bold text-[#0b2239]">
              Acesso até {new Date(me.accessUntil).toLocaleDateString("pt-BR")}
            </span>
          )}
          <button onClick={sair} className="shrink-0 rounded-lg bg-white/10 p-2" aria-label="Sair"><LogOut size={18} /></button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-3 py-4">
        {tab === "guia" && <GuiaTab />}
        {tab === "cred" && <CredTab />}
        {tab === "estudos" && <EstudosTab />}
        {tab === "cursos" && <CursosTab irParaArte={() => setTab("arte")} />}
        {tab === "pagina" && <PaginaTab />}
        {tab === "simul" && <SimulTab />}
        {tab === "arte" && <ArteTab />}
        {tab === "circ" && <CircTab />}
      </main>

      <nav className="tab-bar fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white shadow-[0_-2px_12px_rgba(0,0,0,0.06)]">
        <div className="mx-auto grid max-w-3xl grid-cols-8">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex flex-col items-center gap-0.5 py-2 ${active ? "text-[#0b2239]" : "text-slate-400"}`}>
                <span className={`flex h-7 items-center justify-center ${active ? "text-amber-500" : ""}`}>{t.icon}</span>
                <span className={`whitespace-nowrap text-[10px] leading-none ${active ? "font-black" : "font-semibold"}`}>{t.label}</span>
                {active && <span className="mt-0.5 h-1 w-6 rounded-full bg-amber-500" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
