// Pix da inscrição de competição (30/12/2026): o atleta paga direto
// na chave Pix do clube. Aqui só montamos o BR Code (copia e cola /
// QR Code) com o valor exato; a conferência é do clube, pelo
// comprovante enviado no aplicativo.
function semAcento(v: string, max: number) {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ").trim().toUpperCase().slice(0, max);
}
function campo(id: string, valor: string) {
  return `${id}${String(valor.length).padStart(2, "0")}${valor}`;
}
export function crc16Pix(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
export function payloadPixInscricao(input: {
  chave: string; nome: string; cidade?: string; valorCentavos: number; txid: string;
}): string {
  const chave = input.chave.trim();
  const nome = semAcento(input.nome || "CLUBE DE TIRO", 25) || "CLUBE DE TIRO";
  const cidade = semAcento(input.cidade || "BRASIL", 15) || "BRASIL";
  const txid = input.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const valor = (input.valorCentavos / 100).toFixed(2);
  const conta = campo("00", "BR.GOV.BCB.PIX") + campo("01", chave);
  const semCrc =
    campo("00", "01") + campo("26", conta) + campo("52", "0000") +
    campo("53", "986") + campo("54", valor) + campo("58", "BR") +
    campo("59", nome) + campo("60", cidade) + campo("62", campo("05", txid)) + "6304";
  return semCrc + crc16Pix(semCrc);
}
export function validarPixClube(chave: unknown, nome: unknown): string | null {
  const c = String(chave ?? "").trim();
  if (c.length < 5 || c.length > 140 || /\s/.test(c))
    return "Informe a chave Pix do clube sem espaços (CPF, CNPJ, e-mail, telefone ou chave aleatória).";
  if (String(nome ?? "").trim().length < 3)
    return "Informe o nome do recebedor do Pix, igual ao que aparece no banco.";
  return null;
}
// Crédito usado reduz a parte nova da Tiro Fácil na mesma proporção:
// o dinheiro do crédito já gerou a parte dela quando foi pago.
export function parteTiroFacilComCredito(valorCentavos: number, parteTabelaCentavos: number, creditoUsadoCentavos: number) {
  // Gratuita: taxa mínima do aplicativo por inscrição (só Secretaria).
  if (valorCentavos <= 0) return parteTabelaCentavos;
  const pix = Math.max(0, valorCentavos - Math.max(0, creditoUsadoCentavos));
  return Math.round((parteTabelaCentavos * pix) / valorCentavos);
}
export const PRAZO_PAGAMENTO_MS = 24 * 60 * 60 * 1000;
