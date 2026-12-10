import { describe, expect, test } from "bun:test";
import {
  PROCESSOS_ESPERA_PADRAO_MINUTOS,
  cifrarCredencial,
  decifrarCredencial,
  decifrarCredencialSeguro,
  faltaSegundosParaProximaConsulta,
  portalUrlForTipo,
  validateProcessoInput,
} from "./processos";

// A cifra usa SESSION_SECRET; o teste fixa um segredo so para ele.
process.env.SESSION_SECRET = "segredo-de-teste-processos";

describe("guia Processos — portais oficiais da PF", () => {
  test("cada sistema abre o endereco oficial da PF", () => {
    expect(portalUrlForTipo("portal")).toBe("https://portal.pf.gov.br/portal-web-externo/#");
    expect(portalUrlForTipo("cac")).toBe("http://servicos.pf.gov.br/sisgcorp-cliente-web-externo/#/");
    expect(portalUrlForTipo("defesa")).toBe(
      "http://servicos.dpf.gov.br/sinarm-internet/faces/publico/controlarRequerimento/controlarRequerimento.seam",
    );
    // Tipo desconhecido cai no Sinarm-CAC, nunca num endereco inventado.
    expect(portalUrlForTipo("qualquer-coisa")).toBe(portalUrlForTipo("cac"));
  });
});

describe("guia Processos — temporizador entre consultas", () => {
  test("sem consulta anterior, pode consultar na hora", () => {
    expect(faltaSegundosParaProximaConsulta(null, 30)).toBe(0);
  });
  test("30 min apos a ultima consulta, o temporizador zera", () => {
    const agora = Date.now();
    const ultima = agora - 30 * 60_000;
    expect(faltaSegundosParaProximaConsulta(ultima, 30, agora)).toBe(0);
  });
  test("10 min depois da consulta, faltam 20 min", () => {
    const agora = Date.now();
    const ultima = agora - 10 * 60_000;
    expect(faltaSegundosParaProximaConsulta(ultima, 30, agora)).toBe(20 * 60);
  });
  test("o padrao e 30 minutos", () => {
    expect(PROCESSOS_ESPERA_PADRAO_MINUTOS).toBe(30);
  });
});

describe("guia Processos — CPF e senha cifrados", () => {
  test("cifra e decifra a senha, e o cifrado nao contem a senha", () => {
    const enc = cifrarCredencial("SenhaGov123!");
    expect(enc).not.toContain("SenhaGov123!");
    expect(decifrarCredencial(enc)).toBe("SenhaGov123!");
  });
  test("duas cifras da mesma senha sao diferentes (IV aleatorio)", () => {
    expect(cifrarCredencial("abc123")).not.toBe(cifrarCredencial("abc123"));
  });
  test("CPF tambem e cifrado e volta igual", () => {
    const enc = cifrarCredencial("123.456.789-00");
    expect(enc).not.toContain("123.456.789-00");
    expect(decifrarCredencial(enc)).toBe("123.456.789-00");
  });
  test("valor corrompido nao quebra a lista — decifra seguro devolve vazio", () => {
    expect(decifrarCredencialSeguro("lixo")).toBe("");
    expect(decifrarCredencialSeguro("")).toBe("");
  });
});

describe("guia Processos — validacao com consentimento", () => {
  test("senha sem consentimento registrado e recusada", () => {
    const r = validateProcessoInput({ nome: "Maria Silva", senhaGov: "abc123" });
    expect(r.ok).toBe(false);
  });
  test("senha com consentimento registrado e aceita", () => {
    const r = validateProcessoInput({
      nome: "Maria Silva",
      cpf: "123.456.789-00",
      senhaGov: "abc123",
      consentimento: "Autorizado pelo cliente no WhatsApp em 10/12/2026",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.senhaGov).toBe("abc123");
      expect(r.data.cpf).toBe("123.456.789-00");
    }
  });
  test("senha nova aceita quando o cliente ja tem consentimento registrado", () => {
    const r = validateProcessoInput(
      { nome: "Maria Silva", senhaGov: "novaSenha" },
      { consentimentoExistente: "Autorizado pelo cliente no WhatsApp em 10/12/2026" },
    );
    expect(r.ok).toBe(true);
  });
  test("sem nome, nao cria o cliente", () => {
    expect(validateProcessoInput({ nome: " " }).ok).toBe(false);
  });
  test("sem senha, nao precisa de consentimento", () => {
    const r = validateProcessoInput({ nome: "João Souza", cpf: "111.222.333-44" });
    expect(r.ok).toBe(true);
  });
});
