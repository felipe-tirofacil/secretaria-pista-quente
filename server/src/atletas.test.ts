import { describe, expect, test } from "bun:test";
import { TOLERANCIA_TRAVA_MS, avaliarTrava, conferirPin, deviceIdValido, hashPin, pinValido, sessaoPodeTrocarAparelho } from "./atletaSeguranca";
import { gruposContasDuplicadas, normalizarWhatsappAtleta } from "./atletaIdentidade";
import { alertaDocumento, isCategoria, podeProtocolarDocumento, normalizarDadosArmaCraf, ordenarResultados, divisaoInscricaoCompeticao, resumoFinanceiroCompeticoes, parseNumero, parseTempoMs, resultadoInterclubeFinalizavel, validarDadosArmaCraf, validarInterclubes } from "./atletas";

describe("aplicativo do atleta", () => {
  test("categorias aprovadas incluem espingarda", () => {
    expect(["pistola", "revolver", "carabina-fuzil", "espingarda"].every(isCategoria)).toBe(true);
    expect(isCategoria("fuzil")).toBe(false);
  });
  test("alertas 30, 15, 7 e vencido", () => {
    const hoje = new Date(2026, 11, 27);
    expect(alertaDocumento("2027-01-26", hoje).nivel).toBe("30");
    expect(alertaDocumento("2027-01-11", hoje).nivel).toBe("15");
    expect(alertaDocumento("2027-01-03", hoje).nivel).toBe("7");
    expect(alertaDocumento("2026-12-26", hoje).nivel).toBe("vencido");
  });
  test("Já protocolei só no prazo de vencimento: CR/CRAF 60, GT 37, vencido", () => {
    const hoje = new Date(2026, 11, 30);
    // CR/CRAF: faltando 60 aparece, 61 some; vencido aparece.
    expect(podeProtocolarDocumento("cr", "2027-02-28", hoje)).toBe(true);
    expect(podeProtocolarDocumento("cr", "2027-03-01", hoje)).toBe(false);
    expect(podeProtocolarDocumento("craf", "2027-02-28", hoje)).toBe(true);
    expect(podeProtocolarDocumento("craf", "2027-03-01", hoje)).toBe(false);
    // GT: faltando 37 aparece, 38 some; vencido aparece.
    expect(podeProtocolarDocumento("guia_transito", "2027-02-05", hoje)).toBe(true);
    expect(podeProtocolarDocumento("guia_transito", "2027-02-06", hoje)).toBe(false);
    expect(podeProtocolarDocumento("cr", "2026-12-29", hoje)).toBe(true);
    expect(podeProtocolarDocumento("guia_transito", "2026-12-29", hoje)).toBe(true);
    expect(podeProtocolarDocumento("cr", "", hoje)).toBe(false);
  });
  test("número vazio não vira zero no resultado", () => {
    expect(parseNumero("")).toBeNull();
    expect(parseNumero("  ")).toBeNull();
    expect(parseNumero("0")).toBe(0);
    expect(parseNumero("95,5")).toBe(95.5);
  });
  test("ranking final e tempo", () => {
    expect(parseTempoMs("1:23,45")).toBe(83450);
    const rows = ordenarResultados([
      { nome: "B", pontuacaoFinal: 90, tempoMs: 50000 },
      { nome: "A", pontuacaoFinal: 90, tempoMs: 40000 },
      { nome: "C", pontuacaoFinal: null, tempoMs: 1 },
    ]);
    expect(rows.map((r) => r.nome)).toEqual(["A", "B"]);
  });
  test("entre clubes exige grupo, vídeo das regras, IAT e Portaria", () => {
    expect(validarInterclubes({ grupoInterclube: "estadual-1", regrasVideoUrl: "https://youtube.com/watch?v=x", iatResponsavelNome: "Felipe Cruz", iatResponsavelPortaria: "164/2026" })).toBeNull();
    expect(validarInterclubes({ grupoInterclube: "estadual-1", temRegrasVideoUpload: true, iatResponsavelNome: "Felipe Cruz", iatResponsavelPortaria: "" })).toContain("Portaria");
    expect(validarInterclubes({ grupoInterclube: "estadual-1", iatResponsavelNome: "Felipe Cruz", iatResponsavelPortaria: "164/2026" })).toContain("vídeo das regras");
    expect(validarInterclubes({ grupoInterclube: "estadual-1", regrasVideoUrl: "https://x.test/v", iatResponsavelNome: "", iatResponsavelPortaria: "164/2026" })).toContain("IAT");
  });
  test("ranking conjunto só finalizados com foto do alvo", () => {
    expect(resultadoInterclubeFinalizavel({ temFotoAlvo: false })).toContain("foto do alvo");
    expect(resultadoInterclubeFinalizavel({ temFotoAlvo: true })).toBeNull();
    const rows = ordenarResultados([
      { nome: "Sem foto", pontuacaoFinal: 100, tempoMs: 1, finalizado: false },
      { nome: "Finalizado", pontuacaoFinal: 90, tempoMs: 2, finalizado: true },
    ], true);
    expect(rows.map((r) => r.nome)).toEqual(["Finalizado"]);
  });
});

describe("CRAF cadastra a arma", () => {
  test("normaliza e valida campos conferidos", () => {
    const d = normalizarDadosArmaCraf({ categoria: "pistola", marca: " Taurus ", modelo: "PT92", calibre: "9mm", numeroSerie: "ABC123", validadeCraf: "2031-10-08" });
    expect(d.especificacao).toBe("Taurus PT92");
    expect(validarDadosArmaCraf(d)).toBeNull();
    expect(validarDadosArmaCraf({ ...d, validadeCraf: "" })).toContain("validade");
    expect(validarDadosArmaCraf({ ...d, categoria: "fuzil" })).toContain("categoria");
  });
});

describe("trava PIN + Face ID do atleta", () => {
  const base = new Date("2026-12-28T03:00:00-03:00");
  const estado = (extra: Partial<Parameters<typeof avaliarTrava>[0]> = {}) => ({
    enabled: true, locked: false, backgroundAt: base, lastSeenAt: base,
    unlockedUntil: new Date(base.getTime() + TOLERANCIA_TRAVA_MS), ...extra,
  });
  test("dentro de 15 minutos reabre direto, passou bloqueia", () => {
    expect(avaliarTrava(estado(), new Date(base.getTime() + 14 * 60_000 + 59_000)).locked).toBe(false);
    expect(avaliarTrava(estado(), new Date(base.getTime() + TOLERANCIA_TRAVA_MS)).locked).toBe(false);
    expect(avaliarTrava(estado(), new Date(base.getTime() + TOLERANCIA_TRAVA_MS + 1)).locked).toBe(true);
  });
  test("fechar sem aviso usa último sinal de vida visível", () => {
    const semSegundoPlano = estado({ backgroundAt: null, unlockedUntil: null });
    expect(avaliarTrava(semSegundoPlano, new Date(base.getTime() + 10 * 60_000)).locked).toBe(false);
    expect(avaliarTrava(semSegundoPlano, new Date(base.getTime() + 16 * 60_000)).locked).toBe(true);
  });
  test("manual bloqueia na hora e desativada nunca bloqueia", () => {
    expect(avaliarTrava(estado({ locked: true }), base).locked).toBe(true);
    expect(avaliarTrava(estado({ enabled: false, locked: true }), new Date(base.getTime() + 60 * 60_000)).locked).toBe(false);
  });
  test("PIN guardado com hash e conferido", () => {
    const stored = hashPin("1234");
    expect(stored).not.toContain("1234");
    expect(conferirPin("1234", stored)).toBe(true);
    expect(conferirPin("9999", stored)).toBe(false);
    expect(pinValido("123")).toBe(false);
    expect(deviceIdValido("aparelho-1234567890")).toBe("aparelho-1234567890");
    expect(deviceIdValido("curto")).toBe("");
  });
  test("sessão só troca de identificador sem trava ativada", () => {
    expect(sessaoPodeTrocarAparelho(null, null)).toBe(true);
    expect(sessaoPodeTrocarAparelho({ enabled: 0 }, null)).toBe(true);
    expect(sessaoPodeTrocarAparelho({ enabled: 1 }, null)).toBe(false);
    expect(sessaoPodeTrocarAparelho(null, { enabled: 1 })).toBe(false);
  });
});

describe("conta única do atleta multi-clubes", () => {
  test("WhatsApp normalizado com e sem +55 é a mesma identidade", () => {
    expect(normalizarWhatsappAtleta("+55 (22) 99999-0000")).toBe("22999990000");
    expect(normalizarWhatsappAtleta("(22) 99999-0000")).toBe("22999990000");
    expect(normalizarWhatsappAtleta("5522999990000")).toBe("22999990000");
  });
  test("agrupa duplicadas por e-mail ou WhatsApp, inclusive transitividade", () => {
    const grupos = gruposContasDuplicadas([
      { id: 1, email: "Atleta@Teste.local", whatsapp: "22999990000" },
      { id: 2, email: "outro@teste.local", whatsapp: "+55 22 99999-0000" },
      { id: 3, email: "outro@teste.local", whatsapp: "22888880000" },
      { id: 4, email: "sozinho@teste.local", whatsapp: "22777770000" },
    ]);
    expect(grupos).toEqual([[1, 2, 3]]);
  });
});

describe("tabela fixa de inscrição das competições", () => {
  test("valores aprovados dividem clube e Tiro Fácil", () => {
    expect(divisaoInscricaoCompeticao(0)).toEqual({ valorCentavos: 0, parteTiroFacilCentavos: 1000, parteClubeCentavos: 0 });
    expect(divisaoInscricaoCompeticao(3000)).toEqual({ valorCentavos: 3000, parteTiroFacilCentavos: 1000, parteClubeCentavos: 2000 });
    expect(divisaoInscricaoCompeticao(4000)?.parteTiroFacilCentavos).toBe(1300);
    expect(divisaoInscricaoCompeticao(5000)?.parteTiroFacilCentavos).toBe(1500);
    expect(divisaoInscricaoCompeticao(6000)?.parteTiroFacilCentavos).toBe(1700);
    expect(divisaoInscricaoCompeticao(7000)?.parteTiroFacilCentavos).toBe(2000);
    expect(divisaoInscricaoCompeticao(8000)?.parteTiroFacilCentavos).toBe(2300);
    expect(divisaoInscricaoCompeticao(9000)?.parteTiroFacilCentavos).toBe(2500);
    expect(divisaoInscricaoCompeticao(10000)).toEqual({ valorCentavos: 10000, parteTiroFacilCentavos: 2500, parteClubeCentavos: 7500 });
  });
  test("valor fora da tabela é recusado", () => {
    expect(divisaoInscricaoCompeticao(3500)).toBeNull();
    expect(divisaoInscricaoCompeticao(-3000)).toBeNull();
    expect(divisaoInscricaoCompeticao("abc")).toBeNull();
  });
  test("saldo devido soma só pendentes e estornado sai dos totais", () => {
    const base = { id: 1, competitionId: 1, competicaoNome: "Prova", registrationId: 1, athleteId: null, nome: "A", categoria: "pistola", categoriaLabel: "Pistola", competencia: "2026-12", createdAt: null, settledAt: null, cancelledAt: null };
    const resumo = resumoFinanceiroCompeticoes([
      { ...base, valorCentavos: 5000, parteClubeCentavos: 3500, parteTiroFacilCentavos: 1500, status: "pendente" },
      { ...base, id: 2, registrationId: 2, valorCentavos: 3000, parteClubeCentavos: 2000, parteTiroFacilCentavos: 1000, status: "estornado" },
      { ...base, id: 3, registrationId: 3, valorCentavos: 10000, parteClubeCentavos: 7500, parteTiroFacilCentavos: 2500, status: "pago" },
    ] as any);
    expect(resumo.saldoDevidoCentavos).toBe(1500);
    expect(resumo.inscricoesPagas).toBe(2);
    expect(resumo.totalParteClubeCentavos).toBe(11000);
    expect(resumo.totalParteTiroFacilCentavos).toBe(4000);
  });
});
