// ---------------------------------------------------------------------------
// Categorias de armas da campanha mensal de competição — espelho no
// cliente, só para a prévia ao vivo no formulário do atirador. A
// classificação oficial é feita no servidor
// (server/src/categoriasArmas.ts); este arquivo repete a mesma regra
// pura para mostrar a categoria na tela antes de enviar. Se mudar a
// regra, mude nos dois lugares e nos testes dos dois lados.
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

export const CALIBRES_POR_TIPO: Record<TipoArma, string[]> = {
  pistola: [".22 LR", ".25 ACP", ".32 ACP", ".380 ACP", ".38 SPL", ".38 TPC", "9mm", ".40 S&W", ".45 ACP", ".357 Magnum", ".44 Magnum", "10mm"],
  revolver: [".22 LR", ".25 ACP", ".32 ACP", ".380 ACP", ".38 SPL", ".38 TPC", "9mm", ".40 S&W", ".45 ACP", ".357 Magnum", ".44 Magnum", "10mm"],
  carabina: [".22 LR", ".38 SPL", ".38 TPC", "9mm", ".40 S&W", ".45 ACP", ".357 Magnum", ".44 Magnum", "5.56", "7.62", ".30-06"],
  espingarda: ["12", "20", "28", ".410", "16"],
};

export const CALIBRE_OUTRO = "Outro";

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

const CHUMBOS_PERMITIDOS = ["12", "16", "20", "28", ".410"];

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

export function chaveCalibre(raw: string): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/^CAL\.?\s*/, "")
    .replace(/[^A-Z0-9]/g, "");
}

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

export function classificarArma(
  tipo: string,
  acao: string,
  calibre: string,
  ajustes: AjusteCalibre[] = [],
): string {
  const canonico = normalizarCalibre(calibre);
  if (!canonico) return CATEGORIA_SEM;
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
