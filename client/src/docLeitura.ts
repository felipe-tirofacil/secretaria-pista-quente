// Leitura do CR e da guia de trânsito do atleta (28/12/2026), mesmo
// método do CRAF: coordenadas do PDF, OCR com caixas na foto/PDF
// escaneado e OCR de reserva quando faltam campos essenciais. Na GT,
// validade é o fim do período (nunca a expedição/emissão) e os
// endereços de origem/destino são lidos por seção, com logradouro,
// número, complemento, bairro, cidade, UF e CEP. Tudo é conferido
// numa tela editável antes de guardar.
import {
  Celula, RotuloCampo, agruparCelulas, celulasDoPdf, dataIsoDoc,
  extrairPorCelulas, ocrCelulas,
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
  origemLogradouro: string;
  origemNumero: string;
  origemComplemento: string;
  origemBairro: string;
  origemCidade: string;
  origemUf: string;
  origemCep: string;
  destinoLogradouro: string;
  destinoNumero: string;
  destinoComplemento: string;
  destinoBairro: string;
  destinoCidade: string;
  destinoUf: string;
  destinoCep: string;
  finalidade: string;
};

export const DADOS_DOCUMENTO_VAZIOS: DadosDocumento = {
  numero: "", titular: "", dataExpedicao: "", validade: "",
  armaDescricao: "", numeroSerie: "", origem: "", destino: "",
  origemLogradouro: "", origemNumero: "", origemComplemento: "",
  origemBairro: "", origemCidade: "", origemUf: "", origemCep: "",
  destinoLogradouro: "", destinoNumero: "", destinoComplemento: "",
  destinoBairro: "", destinoCidade: "", destinoUf: "", destinoCep: "",
  finalidade: "",
};

export type LeituraDocumento = {
  dados: DadosDocumento;
  incertos: (keyof DadosDocumento)[];
  fonte: "pdf" | "ocr";
  texto: string;
};

const ROTULOS_CR: RotuloCampo[] = [
  { campo: "validade", rotulos: ["VALIDADE", "VALIDADE DO CR", "VALIDO ATE", "DATA DE VALIDADE", "VENCIMENTO", "DATA DE VENCIMENTO"] },
  { campo: "dataExpedicao", rotulos: ["DATA DE EXPEDICAO", "EXPEDICAO", "DATA DE EMISSAO", "EMISSAO", "EXPEDIDO EM"] },
  { campo: "numero", rotulos: ["NO DO CR", "NUMERO DO CR", "NO CR", "CR NO", "REGISTRO NO", "NO REGISTRO", "NO DO REGISTRO", "NUMERO DO REGISTRO", "REGISTRO", "CERTIFICADO NO"] },
  { campo: "titular", rotulos: ["NOME", "TITULAR", "NOME DO TITULAR", "REGISTRADO", "PROPRIETARIO"] },
];

// Na GT o período pode vir como "PERÍODO: 02/12/2026 a 31/05/2027",
// "VALIDADE: 180 dias" ou "VÁLIDA ATÉ ...". Rótulos de validade vêm
// antes e nunca caem no rótulo genérico de emissão.
const ROTULOS_GT: RotuloCampo[] = [
  { campo: "validade", rotulos: ["PERIODO DE VALIDADE", "VALIDADE DA GUIA", "DATA DE VALIDADE", "VALIDADE", "VALIDO ATE", "VALIDA ATE", "VENCIMENTO", "DATA DE VENCIMENTO", "DATA LIMITE", "TERMINO", "PERIODO", "VIGENCIA"] },
  { campo: "dataExpedicao", rotulos: ["DATA DE EXPEDICAO", "DATA DA EXPEDICAO", "EXPEDICAO", "DATA DE EMISSAO", "DATA DA EMISSAO", "EMISSAO", "EXPEDIDA EM", "EMITIDA EM", "DATA DE EMISSAO DA GUIA"] },
  { campo: "numero", rotulos: ["NO DA GUIA", "NUMERO DA GUIA", "NO GUIA", "GUIA NO", "NO DA GTE", "NUMERO DA GTE", "NO DO DOCUMENTO", "NUMERO"] },
  { campo: "titular", rotulos: ["NOME DO TITULAR", "TITULAR", "PROPRIETARIO", "TRANSPORTADOR", "NOME"] },
  { campo: "armaDescricao", rotulos: ["DESCRICAO DA ARMA", "ARMA DE FOGO", "MARCA MODELO", "ESPECIE", "ARMA", "TIPO", "MARCA", "MODELO"] },
  { campo: "numeroSerie", rotulos: ["NO DE SERIE", "NUMERO DE SERIE", "NO SERIE", "SERIE", "SERIAL"] },
  { campo: "finalidade", rotulos: ["FINALIDADE", "MOTIVO DO TRANSITO", "MOTIVO", "FIM"] },
];

const limpar = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s:;|_-]+|[\s:;|_-]+$/g, "").trim();
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const norm = (s: string) => semAcento(s).toUpperCase()
  .replace(/1/g, "I").replace(/0/g, "O").replace(/5/g, "S")
  .replace(/N[9°º]/g, "NO").replace(/º/g, "O")
  .replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Todas as datas de um trecho, em ISO. No período da GT, a validade é
// a última/maior data; a primeira é início/emissão.
function datasDoTrecho(raw: string): string[] {
  const achadas: string[] = [];
  for (const m of raw.matchAll(/\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}|\d{4}-\d{2}-\d{2}/g)) {
    const iso = dataIsoDoc(m[0]);
    if (iso && !achadas.includes(iso)) achadas.push(iso);
  }
  return achadas;
}

function somarPrazo(iso: string, qtd: number, unidade: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  if (/ANO/.test(unidade)) d.setUTCFullYear(d.getUTCFullYear() + qtd);
  else if (/MES/.test(unidade)) d.setUTCMonth(d.getUTCMonth() + qtd);
  else d.setUTCDate(d.getUTCDate() + qtd);
  return d.toISOString().slice(0, 10);
}

// Validade da GT: fim do período quando há duas datas; "180 dias" /
// "6 meses" a partir da expedição; nunca igual à expedição se houver
// outra data posterior no documento associada ao período/validade.
function resolverValidadeGt(rawValidade: string, expedicao: string, texto: string): string {
  const datas = datasDoTrecho(rawValidade);
  if (datas.length) {
    const fim = [...datas].sort().at(-1) ?? "";
    if (fim && fim !== expedicao) return fim;
    // Só veio a data de início/emissão: procura o fim do período no
    // texto (trechos com PERÍODO/VALIDADE/VIGÊNCIA/ATÉ).
    const posterior = datasDoTrecho(texto).filter((d) => d > expedicao).sort().at(-1);
    const trechoPeriodo = /(PER[IÍ]ODO|VALIDADE|VIG[ÊE]NCIA|V[ÁA]LID[AO] AT[ÉE])[^0-9]{0,40}\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}\s*(?:A|AT[ÉE]|-)\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4})/i
      .exec(texto);
    if (trechoPeriodo) return dataIsoDoc(trechoPeriodo[2]);
    if (posterior && /(PER[IÍ]ODO|VALIDADE|VIG[ÊE]NCIA)/i.test(texto)) return posterior;
    return fim;
  }
  const prazo = /(\d{1,3})\s*(DIAS?|MESES|MES|ANOS?)/i.exec(rawValidade)
    ?? /(VALIDADE|VIG[ÊE]NCIA|PER[IÍ]ODO)[^\d]{0,30}(\d{1,3})\s*(DIAS?|MESES|MES|ANOS?)/i.exec(texto)?.slice(1) as unknown as RegExpExecArray | undefined;
  if (prazo && expedicao) {
    const qtd = Number(prazo[1]);
    const unidade = norm(prazo[2] ?? "");
    if (qtd > 0) return somarPrazo(expedicao, qtd, unidade);
  }
  const trechoPeriodo = /(PER[IÍ]ODO|VALIDADE|VIG[ÊE]NCIA|V[ÁA]LID[AO] AT[ÉE])[^0-9]{0,40}(?:\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}\s*(?:A|AT[ÉE]|-)\s*)?(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4})/i
    .exec(texto);
  if (trechoPeriodo) return dataIsoDoc(trechoPeriodo[2]);
  return "";
}

type PartesEndereco = {
  logradouro: string; numero: string; complemento: string;
  bairro: string; cidade: string; uf: string; cep: string;
};
const ENDERECO_VAZIO: PartesEndereco = {
  logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", cep: "",
};

export function montarEndereco(p: PartesEndereco): string {
  const rua = [p.logradouro, p.numero && `nº ${p.numero}`].filter(Boolean).join(", ");
  const cidadeUf = [p.cidade, p.uf].filter(Boolean).join("/");
  return [rua, p.complemento, p.bairro, cidadeUf, p.cep && `CEP ${p.cep}`]
    .filter(Boolean).join(" - ");
}

const ROTULOS_ENDERECO: RotuloCampo[] = [
  { campo: "cep", rotulos: ["CEP"] },
  { campo: "logradouro", rotulos: ["LOGRADOURO", "ENDERECO"] },
  { campo: "numero", rotulos: ["NUMERO", "NO", "N"] },
  { campo: "complemento", rotulos: ["COMPLEMENTO", "COMPL"] },
  { campo: "bairro", rotulos: ["BAIRRO"] },
  { campo: "cidade", rotulos: ["MUNICIPIO", "CIDADE"] },
  { campo: "uf", rotulos: ["UF", "ESTADO"] },
  { campo: "tipoLogradouro", rotulos: ["TIPO"] },
];

// Texto corrido de uma seção de endereço: "CEP: 28900-000 Tipo: Rua
// Logradouro: X Nº: 123 Complemento: Y Bairro: Z UF: RJ Município: W"
// (layout PF) ou endereço livre numa linha só.
function enderecoDoTexto(texto: string): PartesEndereco {
  const p: PartesEndereco = { ...ENDERECO_VAZIO };
  const pegar = (re: RegExp) => limpar(re.exec(texto)?.[1] ?? "");
  p.cep = pegar(/CEP[:\s]*([0-9]{5}-?[0-9]{3})/i);
  const tipo = pegar(/\bTipo[:\s]+([A-Za-zÀ-ÿ]+)/i);
  p.logradouro = pegar(/Logradouro[:\s]+(.+?)(?=\s+(?:N[º°o.]?|N[uú]mero|Complemento|Bairro|UF|Munic[ií]pio|Cidade|CEP)\b|$)/i);
  if (p.logradouro && tipo && !norm(p.logradouro).startsWith(norm(tipo)))
    p.logradouro = `${tipo} ${p.logradouro}`;
  p.numero = pegar(/(?:N[º°o.]?|N[uú]mero)[:\s]+([0-9]+[A-Za-z]?|S\/N)/i);
  p.complemento = pegar(/Complemento[:\s]+(.+?)(?=\s+(?:Bairro|UF|Munic[ií]pio|Cidade|CEP)\b|$)/i);
  p.bairro = pegar(/Bairro[:\s]+(.+?)(?=\s+(?:UF|Munic[ií]pio|Cidade|CEP)\b|$)/i);
  p.uf = pegar(/\bUF[:\s]+([A-Za-z]{2})\b/i).toUpperCase();
  p.cidade = pegar(/(?:Munic[ií]pio|Cidade)[:\s]+(.+?)(?=\s+(?:CEP|UF|Finalidade|Produtos|Arma)\b|$)/i);
  if (!p.cidade) {
    const cidadeUf = /[-,]\s*([A-Za-zÀ-ÿ' ]{2,40})\/([A-Za-z]{2})\b/.exec(texto);
    if (cidadeUf) { p.cidade = limpar(cidadeUf[1]); p.uf = p.uf || cidadeUf[2].toUpperCase(); }
  }
  return p;
}

// Seção de endereço pelas coordenadas: células abaixo do título
// ENDEREÇO DE ORIGEM/DESTINO até o próximo título de seção.
function enderecoDaSecao(celulas: Celula[], lado: "origem" | "destino"): PartesEndereco {
  const agrupadas = agruparCelulas(celulas);
  const tituloRe = lado === "origem"
    ? /^(ENDERECO DE ORIGEM|LOCAL DE ORIGEM|ORIGEM)\b/
    : /^(ENDERECO DE DESTINO|LOCAL DE DESTINO|DESTINO)\b/;
  const fimRe = /^(ENDERECO DE (ORIGEM|DESTINO)|LOCAL DE (ORIGEM|DESTINO)|ORIGEM|DESTINO|FINALIDADE|MOTIVO|PRODUTOS CONTROLADOS|DADOS DA ARMA|ARMA|OBSERVACOES|AUTORIZACAO)\b/;
  const titulo = agrupadas.find((c) => tituloRe.test(norm(c.texto)));
  if (!titulo) return { ...ENDERECO_VAZIO };
  const restoTitulo = limpar(titulo.texto.replace(/^[^:]*:\s*/, ""));
  // Origem e destino podem estar lado a lado (grade): limita a seção
  // à coluna do título quando há outro título na mesma linha.
  const vizinho = agrupadas
    .filter((c) => c !== titulo && c.pagina === titulo.pagina &&
      Math.abs(c.y - titulo.y) <= Math.max(c.altura, titulo.altura) && c.x > titulo.x &&
      fimRe.test(norm(c.texto)))
    .sort((a, b) => a.x - b.x)[0];
  const abaixo = agrupadas
    .filter((c) => c !== titulo && c.pagina === titulo.pagina && c.y < titulo.y - 2 &&
      c.x >= titulo.x - 15 && (!vizinho || c.x < vizinho.x - 5))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const daSecao: Celula[] = [];
  for (const c of abaixo) {
    if (fimRe.test(norm(c.texto)) && daSecao.length) break;
    if (titulo.y - c.y > 260) break;
    daSecao.push(c);
  }
  const valores = extrairPorCelulas(daSecao, ROTULOS_ENDERECO);
  const textoSecao = [restoTitulo !== titulo.texto ? restoTitulo : "", ...daSecao.map((c) => c.texto)]
    .filter(Boolean).join(" ");
  const doTexto = enderecoDoTexto(textoSecao);
  const cepLimpo = (s?: string) => /[0-9]{5}-?[0-9]{3}/.exec(s ?? "")?.[0] ?? "";
  const p: PartesEndereco = {
    logradouro: limpar(doTexto.logradouro || valores.logradouro || ""),
    numero: limpar((valores.numero || doTexto.numero || "").split(/\s+/)[0] ?? ""),
    complemento: limpar(doTexto.complemento || valores.complemento || ""),
    bairro: limpar(doTexto.bairro || valores.bairro || ""),
    cidade: limpar(doTexto.cidade || valores.cidade || ""),
    uf: (/\b[A-Za-z]{2}\b/.exec(valores.uf || doTexto.uf || "")?.[0] ?? "").toUpperCase(),
    cep: cepLimpo(doTexto.cep) || cepLimpo(valores.cep),
  };
  if (valores.tipoLogradouro && p.logradouro && !norm(p.logradouro).startsWith(norm(valores.tipoLogradouro)))
    p.logradouro = `${limpar(valores.tipoLogradouro)} ${p.logradouro}`;
  // Endereço livre sem sub-rótulos: guarda o texto da seção como
  // logradouro para não perder nada (editável na conferência).
  if (!p.logradouro && !p.cep && textoSecao && !/^(CEP|TIPO|LOGRADOURO)\b/.test(norm(textoSecao)))
    p.logradouro = limpar(textoSecao).slice(0, 220);
  return p;
}

function aplicarEndereco(dados: DadosDocumento, lado: "origem" | "destino", p: PartesEndereco) {
  dados[`${lado}Logradouro`] = p.logradouro;
  dados[`${lado}Numero`] = p.numero;
  dados[`${lado}Complemento`] = p.complemento;
  dados[`${lado}Bairro`] = p.bairro;
  dados[`${lado}Cidade`] = p.cidade;
  dados[`${lado}Uf`] = p.uf;
  dados[`${lado}Cep`] = p.cep;
  const completo = montarEndereco(p);
  if (completo) dados[lado] = completo;
}

function montar(
  valores: Record<string, string>, texto: string,
  fonte: "pdf" | "ocr", tipo: TipoDocumentoAtleta, celulas?: Celula[],
): LeituraDocumento {
  const dados: DadosDocumento = { ...DADOS_DOCUMENTO_VAZIOS };
  for (const campo of Object.keys(DADOS_DOCUMENTO_VAZIOS) as (keyof DadosDocumento)[]) {
    const v = valores[campo];
    if (!v) continue;
    if (campo === "validade" || campo === "dataExpedicao") continue; // abaixo
    dados[campo] = limpar(v).slice(0, campo === "origem" || campo === "destino" ? 500 : 220);
  }
  dados.dataExpedicao = datasDoTrecho(valores.dataExpedicao ?? "")[0]
    ?? dataIsoDoc(valores.dataExpedicao ?? "");
  if (tipo === "guia_transito") {
    dados.validade = resolverValidadeGt(valores.validade ?? "", dados.dataExpedicao, texto);
    if (celulas?.length) {
      aplicarEndereco(dados, "origem", enderecoDaSecao(celulas, "origem"));
      aplicarEndereco(dados, "destino", enderecoDaSecao(celulas, "destino"));
    }
    // Endereço livre já lido como origem/destino: completa as partes.
    for (const lado of ["origem", "destino"] as const) {
      if (dados[lado] && !dados[`${lado}Cep`]) {
        const p = enderecoDoTexto(dados[lado]);
        if (p.cep || p.bairro || p.cidade) aplicarEndereco(dados, lado, {
          logradouro: dados[`${lado}Logradouro`] || p.logradouro,
          numero: dados[`${lado}Numero`] || p.numero,
          complemento: dados[`${lado}Complemento`] || p.complemento,
          bairro: dados[`${lado}Bairro`] || p.bairro,
          cidade: dados[`${lado}Cidade`] || p.cidade,
          uf: dados[`${lado}Uf`] || p.uf,
          cep: dados[`${lado}Cep`] || p.cep,
        });
      }
    }
  } else {
    dados.validade = datasDoTrecho(valores.validade ?? "").sort().at(-1)
      ?? dataIsoDoc(valores.validade ?? "");
  }
  const obrigatorios: (keyof DadosDocumento)[] = tipo === "cr"
    ? ["numero", "titular", "validade"]
    : ["numero", "validade", "destino"];
  const incertos = new Set<keyof DadosDocumento>();
  for (const campo of obrigatorios) if (!dados[campo]) incertos.add(campo);
  if (tipo === "guia_transito") {
    // Validade igual à expedição é o erro relatado: marca Confira.
    if (dados.validade && dados.dataExpedicao && dados.validade <= dados.dataExpedicao)
      incertos.add("validade");
    if (dados.destino && !dados.destinoCep && !dados.destinoBairro && !dados.destinoCidade)
      incertos.add("destino");
    if (dados.origem && !dados.origemCep && !dados.origemBairro && !dados.origemCidade)
      incertos.add("origem");
  }
  if (fonte === "ocr")
    for (const campo of ["numero", "numeroSerie", "validade", "dataExpedicao", "origem", "destino"] as const)
      if (dados[campo]) incertos.add(campo);
  return { dados, incertos: [...incertos], fonte, texto };
}

export function interpretarCelulasDocumento(celulas: Celula[], tipo: TipoDocumentoAtleta, fonte: "pdf" | "ocr"): LeituraDocumento {
  const texto = agruparCelulas(celulas).map((c) => c.texto).join("\n");
  return montar(
    extrairPorCelulas(celulas, tipo === "cr" ? ROTULOS_CR : ROTULOS_GT),
    texto, fonte, tipo, celulas,
  );
}

const essenciaisFaltando = (l: LeituraDocumento, tipo: TipoDocumentoAtleta) => {
  if (tipo === "cr") return !l.dados.numero || !l.dados.validade;
  const validadeSuspeita = !l.dados.validade ||
    (!!l.dados.dataExpedicao && l.dados.validade <= l.dados.dataExpedicao);
  const enderecoIncompleto = !l.dados.destino ||
    (!l.dados.destinoCep && !l.dados.destinoLogradouro);
  return validadeSuspeita || enderecoIncompleto || (!l.dados.numero && !l.dados.destino);
};

// Mescla PDF + OCR: campo vazio completa; na GT, validade do OCR
// vence se a do PDF for a expedição, e endereço mais completo vence.
function mesclar(pdf: LeituraDocumento, ocr: LeituraDocumento, tipo: TipoDocumentoAtleta): LeituraDocumento {
  const valores: Record<string, string> = { ...ocr.dados };
  for (const [campo, v] of Object.entries(pdf.dados)) {
    if (!v) continue;
    const atual = valores[campo] ?? "";
    if (!atual) { valores[campo] = v; continue; }
    if (tipo === "guia_transito" && (campo === "origem" || campo === "destino")) {
      if (v.length > atual.length) valores[campo] = v;
      continue;
    }
    if (tipo === "guia_transito" && campo === "validade") {
      const expedicao = pdf.dados.dataExpedicao || ocr.dados.dataExpedicao;
      valores[campo] = expedicao && v <= expedicao && atual > expedicao ? atual : v;
      continue;
    }
    valores[campo] = v;
  }
  return montar(valores, `${pdf.texto}\n${ocr.texto}`, "ocr", tipo);
}

export async function lerDocumento(
  arquivos: File[], tipo: TipoDocumentoAtleta, progresso?: (msg: string) => void,
): Promise<LeituraDocumento> {
  const pdf = arquivos.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
  if (pdf) {
    progresso?.(tipo === "cr" ? "Lendo o PDF do CR…" : "Lendo o PDF da guia de trânsito…");
    const { celulas, renderizar } = await celulasDoPdf(pdf);
    const leitura = interpretarCelulasDocumento(celulas, tipo, "pdf");
    if (!essenciaisFaltando(leitura, tipo)) return leitura;
    const paginas = await renderizar();
    if (paginas.length) {
      progresso?.("Conferindo pela imagem para completar validade e endereço…");
      const ocr = await ocrCelulas(paginas, progresso);
      const leituraOcr = interpretarCelulasDocumento(ocr.celulas, tipo, "ocr");
      return mesclar(leitura, leituraOcr, tipo);
    }
    return leitura;
  }
  const ocr = await ocrCelulas(arquivos, progresso);
  return interpretarCelulasDocumento(ocr.celulas, tipo, "ocr");
}
