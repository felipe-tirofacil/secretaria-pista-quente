// Leitura do CR e da guia de trânsito do atleta (28/12/2026), mesmo
// método do CRAF: coordenadas do PDF, OCR com caixas na foto/PDF
// escaneado e OCR de reserva quando faltam campos essenciais. Na GT,
// validade é o fim do período (nunca a expedição/emissão) e os
// endereços completos de origem/destino são lidos das seções reais
// numeradas (2. LOCAL DE ORIGEM / 3. LOCAL DE DESTINO), antes da
// tabela da seção 5. Tudo é conferido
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
  { campo: "numero", rotulos: ["NO DO CR", "NUMERO DO CR", "NO CR", "CR NO", "REGISTRO NO", "NO REGISTRO", "NO DO REGISTRO", "NUMERO DO REGISTRO", "REGISTRO", "CERTIFICADO NO", "NUMERO", "NO"] },
  { campo: "titular", rotulos: ["NOME", "TITULAR", "NOME DO TITULAR", "REGISTRADO", "PROPRIETARIO"] },
];

// Na GT o período pode vir como "PERÍODO: 02/12/2026 a 31/05/2027",
// "VALIDADE: 180 dias" ou "VÁLIDA ATÉ ...". Rótulos de validade vêm
// antes e nunca caem no rótulo genérico de emissão.
const ROTULOS_GT: RotuloCampo[] = [
  { campo: "dataExpedicao", rotulos: ["DATA DE EXPEDICAO", "DATA DE EMISSAO", "EXPEDICAO", "EMISSAO"] },
  { campo: "numero", rotulos: ["NUMERO DA GUIA", "NO DA GUIA", "N DA GUIA", "GUIA NUMERO", "NUMERO DO DOCUMENTO"] },
  { campo: "titular", rotulos: ["TITULAR", "PROPRIETARIO"] },
  { campo: "validade", rotulos: ["PERIODO DE VALIDADE", "VALIDADE DA GUIA", "DATA DE VALIDADE", "VALIDADE", "VALIDO ATE", "VALIDA ATE", "VENCIMENTO", "DATA DE VENCIMENTO", "DATA LIMITE", "TERMINO", "PERIODO", "VIGENCIA"] },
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
    const trechoPeriodo = /(PER[IÍ]ODO|VALIDADE|VIG[ÊE]NCIA|V[ÁA]LID[AO] AT[ÉE])[^0-9]{0,40}\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}\s*(?:A|À|AT[ÉE]|-)\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4})/i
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
  const trechoPeriodo = /(PER[IÍ]ODO|VALIDADE|VIG[ÊE]NCIA|V[ÁA]LID[AO] AT[ÉE])[^0-9]{0,40}(?:\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}\s*(?:A|À|AT[ÉE]|-)\s*)?(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4})/i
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

// Seções reais da GT/GTE são numeradas: 1. IDENTIFICAÇÃO,
// 2. LOCAL DE ORIGEM, 3. LOCAL DE DESTINO, 4. FINALIDADE e
// 5. PRODUTOS CONTROLADOS A SEREM TRANSPORTADOS (tabela espécie /
// marca / modelo / calibre / nº série / quantidade). A leitura é por
// seção: endereço nunca vem da tabela e série nunca é "*Quantidade".
const semNumeroSecao = (s: string) => semAcento(s).toUpperCase()
  .replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^\d+\s+/, "");
const ehSecao = (texto: string, re: RegExp) => re.test(semNumeroSecao(texto));
const RE_ORIGEM = /^(LOCAL DE ORIGEM|ENDERECO DE ORIGEM|ORIGEM)\b/;
const RE_DESTINO = /^(LOCAL DE DESTINO|ENDERECO DE DESTINO|DESTINO)\b/;
const RE_FINALIDADE = /^(FINALIDADE|MOTIVO DO TRANSITO)\b/;
const RE_PRODUTOS = /^PRODUTOS CONTROLADOS\b/;
const RE_SECAO_GT = /^(IDENTIFICACAO|LOCAL DE (ORIGEM|DESTINO)|ENDERECO DE (ORIGEM|DESTINO)|ORIGEM|DESTINO|FINALIDADE|PRODUTOS CONTROLADOS|OBSERVACOES|AUTORIZACAO)\b/;

function celulasDaSecao(celulas: Celula[], inicio: RegExp): Celula[] {
  const agrupadas = agruparCelulas(celulas);
  const titulo = agrupadas.find((c) => ehSecao(c.texto, inicio));
  if (!titulo) return [];
  const vizinho = agrupadas
    .filter((c) => c !== titulo && c.pagina === titulo.pagina &&
      Math.abs(c.y - titulo.y) <= Math.max(c.altura, titulo.altura) && c.x > titulo.x &&
      ehSecao(c.texto, RE_SECAO_GT))
    .sort((a, b) => a.x - b.x)[0];
  const saida: Celula[] = [];
  for (const c of agrupadas) {
    if (c === titulo || c.pagina !== titulo.pagina) continue;
    const mesmaLinha = Math.abs(c.y - titulo.y) <= Math.max(c.altura, titulo.altura) * 0.7;
    if (mesmaLinha && c.x > titulo.x && (!vizinho || c.x < vizinho.x)) { saida.push(c); continue; }
    if (c.y >= titulo.y - 2) continue;
    if (titulo.y - c.y > 320) break;
    if (ehSecao(c.texto, RE_SECAO_GT)) break;
    if (vizinho && c.x >= vizinho.x - 5) continue;
    if (c.x < titulo.x - 15) continue;
    saida.push(c);
  }
  return saida.sort((a, b) => b.y - a.y || a.x - b.x);
}

const textoDasCelulas = (celulas: Celula[]) =>
  celulas.map((c) => c.texto).join(" ").replace(/\s+/g, " ").trim();

function limparEnderecoCompleto(raw: string): string {
  let e = limpar(raw)
    .replace(/\bXXX\b/g, " ")
    .replace(/\s*\/\s*(?=\/|$)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;\/-]+|[\s,;\/-]+$/g, "")
    .trim();
  e = e.replace(/,\s*,/g, ",").replace(/\s+,/g, ",");
  return e.length >= 4 ? e : "";
}

// Endereço completo da seção: "Endereço e CEP: ..." até País/Cidade/
// Telefone (layout GTE) ou sub-rótulos CEP/Tipo/Logradouro (layout PF).
// No destino, nome/razão social entra junto quando existe.
function enderecoDaSecao(celulas: Celula[], lado: "origem" | "destino"):
  { completo: string; partes: PartesEndereco } {
  const daSecao = celulasDaSecao(celulas, lado === "origem" ? RE_ORIGEM : RE_DESTINO);
  const textoSecao = textoDasCelulas(daSecao);
  if (!textoSecao) return { completo: "", partes: { ...ENDERECO_VAZIO } };
  const nome = lado === "destino"
    ? limparEnderecoCompleto(/Nome\s*\/?\s*Raz[aã]o Social[:\s]+(.+?)(?=\s+Endere[cç]o\b|$)/i.exec(textoSecao)?.[1] ?? "")
    : "";
  const direto = /Endere[cç]o(?:\s+e\s+CEP)?[:\s]+(.+?)(?=\s+(?:Pa[ií]s\s*\/|Telefone[:\s]|Finalidade\b|Produtos Controlados\b)|$)/i
    .exec(textoSecao)?.[1] ?? "";
  const partes = enderecoDoTexto(textoSecao);
  let completo = limparEnderecoCompleto(direto);
  if (!completo && (partes.logradouro || partes.cep)) completo = montarEndereco(partes);
  if (!completo && !/^(CEP|TIPO|LOGRADOURO|NOME)\b/.test(norm(textoSecao)))
    completo = limparEnderecoCompleto(
      textoSecao.replace(/Pa[ií]s\s*\/\s*Cidade\s*\/\s*UF\s*\/\s*Aeroporto-Porto[:\s]+[^\d]*(?=\s+Telefone|$)/i, "")
        .replace(/Telefone[:\s]+[\d()\-\s]+$/i, ""));
  if (nome && completo && !norm(completo).startsWith(norm(nome)))
    completo = `${nome} — ${completo}`;
  else if (nome && !completo) completo = nome;
  // Destino genérico da GTE (XXX): vale para estandes registrados.
  if (!completo && lado === "destino" && /\bXXX\b/.test(textoSecao))
    completo = "Estandes de tiro registrados (destino da guia)";
  const partesFinais = partes.logradouro || partes.cep ? partes : enderecoDoTexto(completo);
  return { completo: completo.slice(0, 500), partes: partesFinais };
}

// Tabela da seção 5: linha do produto (arma), ignorando munição.
// Série é o token alfanumérico antes da quantidade — nunca o cabeçalho
// "*Quantidade" nem outra coluna.
function produtoDaGuia(celulas: Celula[]): { armaDescricao: string; numeroSerie: string } {
  const daSecao = celulasDaSecao(celulas, RE_PRODUTOS);
  const linhas: { y: number; texto: string }[] = [];
  for (const c of daSecao) {
    const linha = linhas.find((l) => Math.abs(l.y - c.y) <= Math.max(c.altura, 8) * 0.7);
    if (linha) linha.texto = `${linha.texto} ${c.texto}`;
    else linhas.push({ y: c.y, texto: c.texto });
  }
  for (const { texto } of linhas) {
    const n = norm(texto);
    if (/ESPECIE|MARCA|MODELO|CALIBRE|QUANTIDADE/.test(n) && !/\d{5,}/.test(texto)) continue;
    if (/MUNICAO|MUNICOES/.test(n)) continue;
    if (/QUANTIDADES DE MUNICAO|DOCUMENTO EMITIDO|AUTENTICIDADE/.test(n)) break;
    const tokens = limpar(texto).split(/\s+/).filter(Boolean);
    if (tokens.length < 3) continue;
    // Remove código PCE inicial e quantidade final.
    const semCodigo = /^\d{5,6}$/.test(tokens[0]) ? tokens.slice(1) : tokens;
    const semQtd = /^\d{1,3}$/.test(semCodigo.at(-1) ?? "") ? semCodigo.slice(0, -1) : semCodigo;
    const serie = [...semQtd].reverse().find((t) =>
      /^[A-Za-z0-9][A-Za-z0-9.\-]{4,}$/.test(t) && /[A-Za-z]/.test(t) && /\d/.test(t) &&
      !/^(QUANTIDADE|SERIE|ESPECIE|MARCA|MODELO|CALIBRE)$/i.test(t));
    if (!serie) continue;
    const descricao = limpar(semQtd.filter((t) => t !== serie).join(" "))
      .replace(/\b(ESPECIE|MARCA|MODELO|CALIBRE|NO SERIE|SERIE|QUANTIDADE)\b/gi, " ")
      .replace(/\s+/g, " ").trim();
    if (descricao) return { armaDescricao: descricao.slice(0, 160), numeroSerie: serie.toUpperCase() };
  }
  return { armaDescricao: "", numeroSerie: "" };
}

function finalidadeDaGuia(celulas: Celula[]): string {
  const texto = textoDasCelulas(celulasDaSecao(celulas, RE_FINALIDADE));
  const frase = limpar(texto.split(/(?<=[.!])\s+/)[0] ?? texto);
  return frase.slice(0, 220);
}

function aplicarEndereco(dados: DadosDocumento, lado: "origem" | "destino", p: PartesEndereco, completo = "") {
  dados[`${lado}Logradouro`] = p.logradouro;
  dados[`${lado}Numero`] = p.numero;
  dados[`${lado}Complemento`] = p.complemento;
  dados[`${lado}Bairro`] = p.bairro;
  dados[`${lado}Cidade`] = p.cidade;
  dados[`${lado}Uf`] = p.uf;
  dados[`${lado}Cep`] = p.cep;
  const montado = completo || montarEndereco(p);
  if (montado) dados[lado] = montado;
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
      for (const lado of ["origem", "destino"] as const) {
        const e = enderecoDaSecao(celulas, lado);
        aplicarEndereco(dados, lado, e.partes, e.completo);
      }
      const produto = produtoDaGuia(celulas);
      if (produto.numeroSerie) dados.numeroSerie = produto.numeroSerie;
      if (produto.armaDescricao) dados.armaDescricao = produto.armaDescricao;
      const finalidade = finalidadeDaGuia(celulas);
      if (finalidade) dados.finalidade = finalidade;
      if (!dados.numeroSerie || !dados.armaDescricao) {
        // Layout antigo sem seção 5: rótulo direto, recusando cabeçalho
        // da tabela ("*Quantidade", "Espécie"...) como valor.
        const direto = extrairPorCelulas(celulas, [
          { campo: "numeroSerie", rotulos: ["NO DE SERIE", "NUMERO DE SERIE", "NO SERIE", "SERIE"] },
          { campo: "armaDescricao", rotulos: ["DESCRICAO DA ARMA", "ARMA DE FOGO", "ARMA"] },
        ]);
        const serieOk = /^[A-Za-z0-9][A-Za-z0-9.\-]{4,}$/.test(direto.numeroSerie ?? "") &&
          /\d/.test(direto.numeroSerie ?? "");
        if (!dados.numeroSerie && serieOk) dados.numeroSerie = direto.numeroSerie.toUpperCase();
        if (!dados.armaDescricao && direto.armaDescricao &&
          !/QUANTIDADE|ESPECIE|MARCA|MODELO|CALIBRE/i.test(direto.armaDescricao))
          dados.armaDescricao = direto.armaDescricao;
      }
    }
    // Número/titular/expedição da GTE (detalhes opcionais).
    if (!dados.numero)
      dados.numero = limpar(/\b(?:GTE|GT|GUIA(?: DE TR[ÁA]FEGO(?: ESPECIAL)?)?)\s*N[º°o.]?[:\s]+([A-Za-z0-9.\-\/]+)/i.exec(texto)?.[1] ?? "");
    if (!dados.titular) {
      const identificacao = texto.split(/2\.\s*LOCAL DE ORIGEM/i)[0];
      dados.titular = limpar(/\bNome[:\s]+(.+?)(?=\s+(?:Telefone|CR|CPF)\b|$)/i.exec(identificacao)?.[1] ?? "").slice(0, 160);
    }
    if (!dados.dataExpedicao)
      dados.dataExpedicao = dataIsoDoc(/\bRM:[^\n]*?\bde\s+(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4})/i.exec(texto)?.[1] ?? "");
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
  if (tipo === "cr") {
    // CR antigo: número limpo (sem o resto da linha da validade);
    // se vier truncado, reserva pela linha do "Nº:".
    dados.numero = limpar(dados.numero.split(/VALIDADE/i)[0]).split(/\s+/)[0] ?? "";
    if (!/^\d{4,}$/.test(dados.numero)) {
      const m = /N[º°o#]?\s*[:.]\s*(\d{4,})/i.exec(texto)
        ?? /\b(\d{5,})\b/.exec(texto.split(/NOME|CPF/i)[0]);
      if (m) dados.numero = m[1];
    }
  }
  if (tipo === "cr" && !dados.dataExpedicao) {
    // CR antigo: expedição por extenso no rodapé ("Cidade - UF, 01 de
    // junho de 2020"), fora das datas de portaria/amparo.
    const meses: Record<string, string> = { janeiro: "01", fevereiro: "02", marco: "03", abril: "04", maio: "05", junho: "06", julho: "07", agosto: "08", setembro: "09", outubro: "10", novembro: "11", dezembro: "12" };
    const achados = [...texto.matchAll(/(\d{1,2})\s+de\s+(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+de\s+(\d{4})/gi)]
      .filter((m) => !/portaria|colog|amparo/i.test(texto.slice(Math.max(0, (m.index ?? 0) - 35), m.index ?? 0)));
    const comCidade = achados.filter((m) => /-\s*[A-Z]{2}\s*,?\s*$/i.test(texto.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0).trimEnd() + " ") ||
      /-\s*[A-Z]{2}[,\s]/i.test(texto.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0)));
    const m = (comCidade.length ? comCidade : achados).at(-1);
    if (m) dados.dataExpedicao = `${m[3]}-${meses[semAcento(m[2]).toLowerCase()]}-${m[1].padStart(2, "0")}`;
  }
  const obrigatorios: (keyof DadosDocumento)[] = tipo === "cr"
    ? ["numero", "titular", "validade"]
    : ["validade", "origem", "destino"];
  const incertos = new Set<keyof DadosDocumento>();
  for (const campo of obrigatorios) if (!dados[campo]) incertos.add(campo);
  if (tipo === "guia_transito") {
    // Validade igual à expedição é o erro relatado: marca Confira.
    if (dados.validade && dados.dataExpedicao && dados.validade <= dados.dataExpedicao)
      incertos.add("validade");
    if (dados.destino && /PRODUTOS CONTROLADOS|ESPECIE MARCA|QUANTIDADE/i.test(dados.destino))
      incertos.add("destino");
    if (dados.origem && /PRODUTOS CONTROLADOS|ESPECIE MARCA|QUANTIDADE/i.test(dados.origem))
      incertos.add("origem");
  }
  if (fonte === "ocr")
    for (const campo of ["numero", "titular", "numeroSerie", "validade", "dataExpedicao", "origem", "destino"] as const)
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
  if (tipo === "cr") return !l.dados.numero || !l.dados.titular || !l.dados.validade || !l.dados.dataExpedicao;
  const validadeSuspeita = !l.dados.validade ||
    (!!l.dados.dataExpedicao && l.dados.validade <= l.dados.dataExpedicao);
  const enderecoIncompleto = !l.dados.origem || !l.dados.destino ||
    /PRODUTOS CONTROLADOS|ESPECIE MARCA|QUANTIDADE/i.test(`${l.dados.origem} ${l.dados.destino}`);
  return validadeSuspeita || enderecoIncompleto || !l.dados.numeroSerie;
};

// Mescla PDF + OCR: campo vazio completa; na GT, validade do OCR
// vence se a do PDF for a expedição, e endereço mais completo vence.
function mesclar(pdf: LeituraDocumento, ocr: LeituraDocumento, tipo: TipoDocumentoAtleta): LeituraDocumento {
  const valores: Record<string, string> = { ...ocr.dados };
  for (const [campo, v] of Object.entries(pdf.dados)) {
    if (!v) continue;
    const atual = valores[campo] ?? "";
    if (!atual) { valores[campo] = v; continue; }
    if ((campo === "numero" || campo === "titular") && atual.length > v.length) continue;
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
