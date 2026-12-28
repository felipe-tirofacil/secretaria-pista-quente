// Leitura do CR e da guia de trânsito do atleta (28/12/2026), mesmo
// método do CRAF: coordenadas do PDF, OCR com caixas na foto/PDF
// escaneado e OCR de reserva quando faltam campos essenciais. Tudo é
// conferido numa tela editável antes de guardar.
import {
  Celula, RotuloCampo, celulasDoPdf, dataIsoDoc, extrairPorCelulas, ocrCelulas,
} from "./crafLeitura";

export type TipoDocumentoAtleta = "cr" | "guia_transito";

export type DadosDocumento = {
  numero: string;
  titular: string;
  dataExpedicao: string;
  validade: string;
  armaDescricao: string;
  numeroSerie: string;
  origem: string;
  destino: string;
  finalidade: string;
};

export const DADOS_DOCUMENTO_VAZIOS: DadosDocumento = {
  numero: "", titular: "", dataExpedicao: "", validade: "",
  armaDescricao: "", numeroSerie: "", origem: "", destino: "", finalidade: "",
};

export type LeituraDocumento = {
  dados: DadosDocumento;
  incertos: (keyof DadosDocumento)[];
  fonte: "pdf" | "ocr";
  texto: string;
};

const ROTULOS_CR: RotuloCampo[] = [
  { campo: "validade", rotulos: ["VALIDADE", "VALIDADE DO CR", "VALIDO ATE", "DATA DE VALIDADE", "VENCIMENTO"] },
  { campo: "dataExpedicao", rotulos: ["DATA DE EXPEDICAO", "EXPEDICAO", "DATA DE EMISSAO", "EMISSAO", "EXPEDIDO EM"] },
  { campo: "numero", rotulos: ["NO DO CR", "NUMERO DO CR", "NO CR", "CR NO", "REGISTRO NO", "NO REGISTRO", "NO DO REGISTRO", "NUMERO DO REGISTRO", "REGISTRO", "CERTIFICADO NO"] },
  { campo: "titular", rotulos: ["NOME", "TITULAR", "NOME DO TITULAR", "REGISTRADO", "PROPRIETARIO"] },
];

const ROTULOS_GT: RotuloCampo[] = [
  { campo: "validade", rotulos: ["VALIDADE", "VALIDO ATE", "DATA LIMITE", "VALIDADE DA GUIA", "VENCIMENTO", "DATA DE VALIDADE"] },
  { campo: "dataExpedicao", rotulos: ["DATA DE EXPEDICAO", "EXPEDICAO", "DATA DE EMISSAO", "EMISSAO", "EXPEDIDA EM", "DATA"] },
  { campo: "numero", rotulos: ["NO DA GUIA", "NUMERO DA GUIA", "NO GUIA", "GUIA NO", "NO DO DOCUMENTO", "NUMERO"] },
  { campo: "titular", rotulos: ["NOME", "TITULAR", "NOME DO TITULAR", "PROPRIETARIO", "TRANSPORTADOR"] },
  { campo: "armaDescricao", rotulos: ["ARMA", "ESPECIE", "TIPO", "MARCA MODELO", "MARCA", "MODELO", "DESCRICAO DA ARMA", "ARMA DE FOGO"] },
  { campo: "numeroSerie", rotulos: ["NO SERIE", "NO DE SERIE", "NUMERO DE SERIE", "SERIE", "SERIAL"] },
  { campo: "origem", rotulos: ["ORIGEM", "LOCAL DE ORIGEM", "SAIDA", "DE"] },
  { campo: "destino", rotulos: ["DESTINO", "LOCAL DE DESTINO", "PARA", "ENDERECO DE DESTINO"] },
  { campo: "finalidade", rotulos: ["FINALIDADE", "MOTIVO", "FIM"] },
];

const limpar = (s: string) => s.replace(/\s+/g, " ").trim();

function montar(valores: Record<string, string>, texto: string, fonte: "pdf" | "ocr", tipo: TipoDocumentoAtleta): LeituraDocumento {
  const dados: DadosDocumento = { ...DADOS_DOCUMENTO_VAZIOS };
  for (const campo of Object.keys(DADOS_DOCUMENTO_VAZIOS) as (keyof DadosDocumento)[]) {
    const v = valores[campo];
    if (!v) continue;
    if (campo === "validade" || campo === "dataExpedicao") dados[campo] = dataIsoDoc(v) || dados[campo];
    else dados[campo] = limpar(v).slice(0, 220);
  }
  const obrigatorios: (keyof DadosDocumento)[] = tipo === "cr"
    ? ["numero", "titular", "validade"]
    : ["numero", "validade", "destino"];
  const incertos = new Set<keyof DadosDocumento>();
  for (const campo of obrigatorios) if (!dados[campo]) incertos.add(campo);
  if (fonte === "ocr")
    for (const campo of ["numero", "numeroSerie", "validade", "dataExpedicao"] as const)
      if (dados[campo]) incertos.add(campo);
  return { dados, incertos: [...incertos], fonte, texto };
}

export function interpretarCelulasDocumento(celulas: Celula[], tipo: TipoDocumentoAtleta, fonte: "pdf" | "ocr"): LeituraDocumento {
  const texto = celulas.map((c) => c.texto).join("\n");
  return montar(extrairPorCelulas(celulas, tipo === "cr" ? ROTULOS_CR : ROTULOS_GT), texto, fonte, tipo);
}

const essenciaisFaltando = (l: LeituraDocumento, tipo: TipoDocumentoAtleta) =>
  tipo === "cr" ? (!l.dados.numero || !l.dados.validade) : (!l.dados.validade || (!l.dados.numero && !l.dados.destino));

export async function lerDocumento(
  arquivos: File[], tipo: TipoDocumentoAtleta, progresso?: (msg: string) => void,
): Promise<LeituraDocumento> {
  const pdf = arquivos.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
  if (pdf) {
    progresso?.(tipo === "cr" ? "Lendo o PDF do CR…" : "Lendo o PDF da guia de trânsito…");
    const { celulas, texto, renderizar } = await celulasDoPdf(pdf);
    const leitura = interpretarCelulasDocumento(celulas, tipo, "pdf");
    if (!essenciaisFaltando(leitura, tipo)) return leitura;
    const paginas = await renderizar();
    if (paginas.length) {
      progresso?.("Conferindo pela imagem para completar os campos…");
      const ocr = await ocrCelulas(paginas, progresso);
      const leituraOcr = interpretarCelulasDocumento(ocr.celulas, tipo, "ocr");
      return montar(
        { ...leituraOcr.dados, ...Object.fromEntries(Object.entries(leitura.dados).filter(([, v]) => v)) },
        `${texto}\n${ocr.texto}`, "ocr", tipo,
      );
    }
    return leitura;
  }
  const ocr = await ocrCelulas(arquivos, progresso);
  return interpretarCelulasDocumento(ocr.celulas, tipo, "ocr");
}
