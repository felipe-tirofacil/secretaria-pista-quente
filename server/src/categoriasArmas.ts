// ---------------------------------------------------------------------------
// Categorias de armas da campanha mensal de competição (guia Clube de
// Tiro > Competições, pedido do Felipe, 11/12/2026): Pistola, Revólver,
// Carabina/Fuzil e Espingarda — cada uma em Calibre Permitido e Calibre
// Restrito — mais a categoria própria ".22". Total: 9 categorias. O
// atirador escolhe o tipo da arma, a ação (quando for arma longa) e o
// calibre; o sistema preenche a categoria sozinho. A classificação
// depende de tipo + ação + calibre, nunca só do calibre — o mesmo
// calibre muda de classe conforme a arma.
//
// Regra (validada pelo Felipe e conferida no Decreto 11.615/2023 e na
// Portaria Conjunta C Ex/DG-PF nº 2/2023, atualizada pela nº 3/2024):
// - ".22 LR" vai para a categoria própria ".22", qualquer que seja o
//   tipo da arma (inclusive carabina semiautomática).
// - Arma de porte (pistola/revólver): permitida até 407 J — até o
//   .38 TPC (375,97 J); 9mm (453,56 J) em diante é restrito. A 9mm é
//   RESTRITA — não caia na regra antiga que a tratava como permitida.
// - Carabina/fuzil semiautomático: tudo restrito, exceto .22 LR.
// - Carabina/fuzil de repetição: permitido até 1.620 J — ex.: a Puma
//   .357 é permitida na carabina de repetição, embora o mesmo .357
//   seja restrito no revólver (RT66).
// - Espingarda (alma lisa): repetição e tiro simples são permitidas
//   (calibre 12 ou menor); semiautomática é restrita.
//
// A tabela tem ajustes por assinante (tabela campanha_calibres): o
// instrutor pode adicionar ou corrigir um calibre, porque a
// classificação muda por decreto. O ajuste sempre vence a tabela
// padrão. Calibre fora da tabela (padrão ou ajustes) fica "Sem
// categoria" para o instrutor decidir — nunca é chutado.
// ---------------------------------------------------------------------------

export type TipoArma = "pistola" | "revolver" | "carabina" | "espingarda";
export type AcaoArma = "semi" | "repeticao" | "";
export type ClasseCalibre = "permitido" | "restrito";
export type ContextoCalibre = "curta" | "longa_repeticao" | "espingarda";

export type AjusteCalibre = {
  id?: number;
  calibre: string;
  contexto: ContextoCalibre;
  classe: ClasseCalibre;
};

export const CATEGORIA_SEM = "Sem categoria";

export const CATEGORIAS: string[] = [
  "Pistola — Calibre Permitido",
  "Pistola — Calibre Restrito",
  "Revólver — Calibre Permitido",
  "Revólver — Calibre Restrito",
  "Carabina/Fuzil — Calibre Permitido",
  "Carabina/Fuzil — Calibre Restrito",
  "Espingarda — Calibre Permitido",
  "Espingarda — Calibre Restrito",
  ".22",
];

export const ROTULO_TIPO: Record<TipoArma, string> = {
  pistola: "Pistola",
  revolver: "Revólver",
  carabina: "Carabina/Fuzil",
  espingarda: "Espingarda",
};

export const TIPOS_ARMA: TipoArma[] = ["pistola", "revolver", "carabina", "espingarda"];

// Calibres oferecidos no formulário do atirador, por tipo de arma.
export const CALIBRES_POR_TIPO: Record<TipoArma, string[]> = {
  pistola: [".22 LR", ".25 ACP", ".32 ACP", ".380 ACP", ".38 SPL", ".38 TPC", "9mm", ".40 S&W", ".45 ACP", ".357 Magnum", ".44 Magnum", "10mm"],
  revolver: [".22 LR", ".25 ACP", ".32 ACP", ".380 ACP", ".38 SPL", ".38 TPC", "9mm", ".40 S&W", ".45 ACP", ".357 Magnum", ".44 Magnum", "10mm"],
  carabina: [".22 LR", ".38 SPL", ".38 TPC", "9mm", ".40 S&W", ".45 ACP", ".357 Magnum", ".44 Magnum", "5.56", "7.62", ".30-06"],
  espingarda: ["12", "20", "28", ".410", "16"],
};

export const CALIBRE_OUTRO = "Outro";

// Tabela padrão — arma curta (Anexos A e B da Portaria Conjunta nº 2/2023).
// Energias oficiais: .380 ACP 245,32 J; .38 SPL 353,27 J; .38 TPC 375,97 J;
// 9mm 453,56 J; .45 ACP 545,71 J; .40 S&W 569,16 J. Limite: 407 J.
const CLASSE_CURTA: Record<string, ClasseCalibre> = {
  ".22 LR": "permitido",
  ".25 ACP": "permitido",
  ".32 ACP": "permitido",
  ".380 ACP": "permitido",
  ".38 SPL": "permitido",
  ".38 TPC": "permitido",
  "9mm": "restrito",
  ".40 S&W": "restrito",
  ".45 ACP": "restrito",
  ".357 Magnum": "restrito",
  ".44 Magnum": "restrito",
  "10mm": "restrito",
};

// Tabela padrão — arma longa raiada de repetição (Anexos C e D). Limite:
// 1.620 J. O mesmo calibre pode ser restrito na arma curta e permitido
// na carabina de repetição (ex.: 9mm, .40, .45, .357). Calibre fora da
// tabela (ex.: .44 Magnum na carabina) fica "Sem categoria" — o
// instrutor decide pelo ajuste, em vez de o sistema chutar.
const CLASSE_LONGA_REPETICAO: Record<string, ClasseCalibre> = {
  ".22 LR": "permitido",
  ".38 SPL": "permitido",
  ".38 TPC": "permitido",
  "9mm": "permitido",
  ".40 S&W": "permitido",
  ".45 ACP": "permitido",
  ".357 Magnum": "permitido",
  "5.56": "restrito",
  "7.62": "restrito",
  ".30-06": "restrito",
};

// Calibres (chumbos) de espingarda permitidos em repetição/tiro simples.
const CHUMBOS_PERMITIDOS = ["12", "16", "20", "28", ".410"];

// Apelidos do calibre digitado → rótulo canônico. A chave é o texto sem
// espaços, pontos, vírgulas e traços, em maiúsculas ("9 mm", "9mm" e
// "9x19" viram o mesmo).
const ALIASES: Record<string, string> = {
  "22": ".22 LR",
  "22LR": ".22 LR",
  "22LONGRIFLE": ".22 LR",
  "25": ".25 ACP",
  "25ACP": ".25 ACP",
  "635": ".25 ACP",
  "32": ".32 ACP",
  "32ACP": ".32 ACP",
  "765": ".32 ACP",
  "380": ".380 ACP",
  "380ACP": ".380 ACP",
  "9X17": ".380 ACP",
  "9MMCURTO": ".380 ACP",
  "38": ".38 SPL",
  "38SPL": ".38 SPL",
  "38SPECIAL": ".38 SPL",
  "38TPC": ".38 TPC",
  "9": "9mm",
  "9MM": "9mm",
  "9X19": "9mm",
  "9MMLUGER": "9mm",
  "9PARABELLUM": "9mm",
  "9X19MM": "9mm",
  "40": ".40 S&W",
  "40SW": ".40 S&W",
  "40SMITHWESSON": ".40 S&W",
  "45": ".45 ACP",
  "45ACP": ".45 ACP",
  "45AUTO": ".45 ACP",
  "357": ".357 Magnum",
  "357MAG": ".357 Magnum",
  "357MAGNUM": ".357 Magnum",
  "44": ".44 Magnum",
  "44MAG": ".44 Magnum",
  "44MAGNUM": ".44 Magnum",
  "10": "10mm",
  "10MM": "10mm",
  "10MMAUTO": "10mm",
  "4440": ".44-40",
  "12": "12",
  "12GA": "12",
  "16": "16",
  "16GA": "16",
  "20": "20",
  "20GA": "20",
  "28": "28",
  "28GA": "28",
  "410": ".410",
  "36": ".410",
  "556": "5.56",
  "556X45": "5.56",
  "223": "5.56",
  "223REM": "5.56",
  "762": "7.62",
  "762X51": "7.62",
  "762X39": "7.62",
  "308": "7.62",
  "308WIN": "7.62",
  "3006": ".30-06",
  "3006SPRINGFIELD": ".30-06",
};

// "9 mm" → "9MM"; ".38 SPL" → "38SPL"; "5,56" → "556".
export function chaveCalibre(raw: string): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/^CAL\.?\s*/, "")
    .replace(/[^A-Z0-9]/g, "");
}

// Rótulo canônico do calibre ("9 mm" → "9mm"; "357 mag" → ".357 Magnum").
// Devolve "" quando não reconhece — o calibre fica "Sem categoria".
export function normalizarCalibre(raw: string): string {
  return ALIASES[chaveCalibre(raw)] ?? "";
}

function acharAjuste(
  ajustes: AjusteCalibre[],
  calibreCanonico: string,
  contexto: ContextoCalibre,
): AjusteCalibre | undefined {
  return ajustes.find(
    (a) => a.contexto === contexto && normalizarCalibre(a.calibre) === calibreCanonico,
  );
}

export function rotuloCategoria(tipo: TipoArma, classe: ClasseCalibre): string {
  return `${ROTULO_TIPO[tipo]} — Calibre ${classe === "permitido" ? "Permitido" : "Restrito"}`;
}

export function tipoArmaValido(valor: string): valor is TipoArma {
  return (TIPOS_ARMA as string[]).includes(valor);
}

export function acaoArmaValida(valor: string): valor is AcaoArma {
  return valor === "semi" || valor === "repeticao" || valor === "";
}

// A categoria da arma, a partir de tipo + ação + calibre. O ajuste do
// instrutor (quando existir para esse calibre e contexto) vence a
// tabela padrão. Devolve "Sem categoria" quando não dá para
// classificar (calibre fora da tabela, ação não informada em arma
// longa) — nunca chuta uma classe.
export function classificarArma(
  tipo: string,
  acao: string,
  calibre: string,
  ajustes: AjusteCalibre[] = [],
): string {
  const canonico = normalizarCalibre(calibre);
  if (!canonico) return CATEGORIA_SEM;
  // .22 LR tem categoria própria, qualquer que seja o tipo da arma.
  if (canonico === ".22 LR") return ".22";

  if (tipo === "espingarda") {
    if (acao === "semi") return "Espingarda — Calibre Restrito";
    if (acao === "repeticao") {
      const ajuste = acharAjuste(ajustes, canonico, "espingarda");
      if (ajuste) return rotuloCategoria("espingarda", ajuste.classe);
      if (CHUMBOS_PERMITIDOS.includes(canonico)) return "Espingarda — Calibre Permitido";
      if (canonico === "10") return "Espingarda — Calibre Restrito";
      return CATEGORIA_SEM;
    }
    return CATEGORIA_SEM;
  }

  if (tipo === "carabina") {
    if (acao === "semi") return "Carabina/Fuzil — Calibre Restrito";
    if (acao === "repeticao") {
      const ajuste = acharAjuste(ajustes, canonico, "longa_repeticao");
      const classe = ajuste?.classe ?? CLASSE_LONGA_REPETICAO[canonico];
      if (!classe) return CATEGORIA_SEM;
      return rotuloCategoria("carabina", classe);
    }
    return CATEGORIA_SEM;
  }

  if (tipo === "pistola" || tipo === "revolver") {
    const ajuste = acharAjuste(ajustes, canonico, "curta");
    const classe = ajuste?.classe ?? CLASSE_CURTA[canonico];
    if (!classe) return CATEGORIA_SEM;
    return rotuloCategoria(tipo, classe);
  }

  return CATEGORIA_SEM;
}
