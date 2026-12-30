// Fluxo completo da competição do clube (28/12/2026): atleta se
// inscreve pelo aplicativo com arma cedida, clube inscreve novos
// competidores na hora, faz check-in, lança resultado, ranking e
// histórico conferem; duplicado, resultado vazio/cancelado e prova
// encerrada são recusados.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-competicoes-test-"));
const { getDb } = await import("./db");
const { createSession, SESSION_COOKIE } = await import("./auth");
const { handleApi } = await import("./routes");
import * as schema from "./schema";

const CLUBE = "clube-competicao@exemplo.com";
let cookieClube = "";
let cookieAtleta = "";
let compId = 0;
let inviteToken = "";

async function call(path: string, cookie: string, body?: unknown) {
  const res = await handleApi(new Request(`http://localhost${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), new URL(`http://localhost${path}`));
  return { status: res.status, data: await res.json() as any, setCookie: res.headers.get("set-cookie") ?? "" };
}

beforeAll(async () => {
  const now = new Date();
  const [sub] = await getDb().insert(schema.subscribers).values({
    email: CLUBE, nome: "Clube Teste", status: "ativa" as const, senhaHash: "hash-falso",
    plano: "", kiwifySubscriptionId: "", createdAt: now, updatedAt: now,
  }).returning();
  cookieClube = `${SESSION_COOKIE}=${(await createSession(sub)).token}`;
});

describe("competição do clube — fluxo completo", () => {
  test("clube cria e publica; atleta entra pelo link e se inscreve com arma do clube", async () => {
    const criada = await call("/api/clube/competicoes", cookieClube, {
      nome: "Prova Teste Fluxo", data: "2027-01-10", hora: "10:30", local: "Clube Teste",
      categorias: ["pistola", "revolver"], publicar: true, vagas: 4,
    });
    expect(criada.status).toBe(200);
    compId = criada.data.competicao.id;

    const link = await call("/api/clube/atletas/link", cookieClube);
    inviteToken = link.data.inviteToken;
    expect(inviteToken.length).toBeGreaterThan(20);

    const cadastro = await call("/api/atleta/cadastro", "", {
      inviteToken, nome: "Felipe Teste", whatsapp: "(22) 98888-0001",
      email: "felipe-teste@exemplo.com", password: "senha-teste-123", deviceId: "aparelho-teste-123456",
    });
    expect(cadastro.status).toBe(200);
    cookieAtleta = cadastro.setCookie.split(";")[0];

    // Arma cedida sem modelo/calibre não fecha a inscrição.
    const semArma = await call(`/api/atleta/competicoes/${compId}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola",
    });
    expect(semArma.status).toBe(400);
    expect(semArma.data.message).toContain("modelo da arma cedida");
    const semCalibre = await call(`/api/atleta/competicoes/${compId}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola", armaModelo: "Taurus PT92",
    });
    expect(semCalibre.status).toBe(400);
    expect(semCalibre.data.message).toContain("calibre da arma cedida");

    const inscricao = await call(`/api/atleta/competicoes/${compId}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(inscricao.status).toBe(200);
    const minha = inscricao.data.registrations.find((r: any) => r.competitionId === compId);
    expect(minha.armaModelo).toBe("Taurus PT92");
    expect(minha.armaCalibre).toBe("9mm");
    expect(minha.armaDescricao).toBe("Taurus PT92 · 9mm");
    expect(minha.whatsapp).toContain("98888");
    expect(minha.createdAt).toBeTruthy();

    const duplicada = await call(`/api/atleta/competicoes/${compId}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(duplicada.status).toBe(409);
  });

  test("clube insere competidores novos, recusa duplicado e arma própria sem especificação", async () => {
    const ana = await call(`/api/clube/competicoes/${compId}/inscrever-na-hora`, cookieClube, {
      nome: "Ana Teste", whatsapp: "(22) 97777-0002", categoria: "pistola",
      origemArma: "propria", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(ana.status).toBe(200);
    const bruno = await call(`/api/clube/competicoes/${compId}/inscrever-na-hora`, cookieClube, {
      nome: "Bruno Teste", whatsapp: "(22) 96666-0003", categoria: "revolver", origemArma: "clube",
    });
    expect(bruno.status).toBe(400);
    const brunoOk = await call(`/api/clube/competicoes/${compId}/inscrever-na-hora`, cookieClube, {
      nome: "Bruno Teste", whatsapp: "(22) 96666-0003", categoria: "revolver", origemArma: "clube",
      armaModelo: "Taurus RT66", armaCalibre: ".357 Magnum",
    });
    expect(brunoOk.status).toBe(200);

    const duplicado = await call(`/api/clube/competicoes/${compId}/inscrever-na-hora`, cookieClube, {
      nome: "Ana Teste", categoria: "pistola", origemArma: "clube", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(duplicado.status).toBe(409);
    const semSpec = await call(`/api/clube/competicoes/${compId}/inscrever-na-hora`, cookieClube, {
      nome: "Caio Teste", categoria: "pistola", origemArma: "propria", armaModelo: "", armaCalibre: "",
    });
    expect(semSpec.status).toBe(400);
  });

  test("check-in, resultado, ranking e histórico", async () => {
    const lista = await call("/api/clube/competicoes", cookieClube);
    const comp = lista.data.competicoes.find((c: any) => c.id === compId);
    expect(comp.inscricoes).toHaveLength(3);
    const felipe = comp.inscricoes.find((r: any) => r.nome === "Felipe Teste");
    const ana = comp.inscricoes.find((r: any) => r.nome === "Ana Teste");
    const bruno = comp.inscricoes.find((r: any) => r.nome === "Bruno Teste");
    expect(ana.status).toBe("checkin");
    expect(ana.checkinAt).toBeTruthy();

    expect((await call(`/api/clube/competicoes/inscricoes/${felipe.id}/checkin`, cookieClube, {})).status).toBe(200);
    // Pontos em branco não podem virar zero silencioso.
    expect((await call(`/api/clube/competicoes/inscricoes/${felipe.id}/resultado`, cookieClube,
      { tempo: "1:10,00", pontuacao: "", penalidade: 0 })).status).toBe(400);
    expect((await call(`/api/clube/competicoes/inscricoes/${felipe.id}/resultado`, cookieClube,
      { tempo: "1:10,00", pontuacao: 95, penalidade: 5 })).status).toBe(200);
    expect((await call(`/api/clube/competicoes/inscricoes/${ana.id}/resultado`, cookieClube,
      { tempo: "0:58,50", pontuacao: 100, penalidade: 0 })).status).toBe(200);
    expect((await call(`/api/clube/competicoes/inscricoes/${bruno.id}/resultado`, cookieClube,
      { tempo: "1:30,00", pontuacao: 80, penalidade: 10 })).status).toBe(200);

    const depois = await call("/api/clube/competicoes", cookieClube);
    const ranking = depois.data.competicoes.find((c: any) => c.id === compId).ranking;
    expect(ranking.filter((r: any) => r.categoria === "pistola").map((r: any) => r.nome))
      .toEqual(["Ana Teste", "Felipe Teste"]);
    expect(ranking.find((r: any) => r.nome === "Felipe Teste").pontuacaoFinal).toBe(90);
    expect(ranking.find((r: any) => r.nome === "Felipe Teste").armaDescricao).toBe("Taurus PT92 · 9mm");
    expect(ranking.find((r: any) => r.nome === "Ana Teste").armaDescricao).toBe("Taurus PT92 · 9mm");

    const me = await call("/api/atleta/me", cookieAtleta);
    const historico = me.data.registrations.find((r: any) => r.competitionId === compId);
    expect(historico.competicaoNome).toBe("Prova Teste Fluxo");
    expect(historico.pontuacaoFinal).toBe(90);
    expect(historico.colocacao).toBe(2);
    expect(historico.totalCategoria).toBe(2);
    expect(historico.checkinAt).toBeTruthy();

    // Cancelado não recebe resultado nem volta pelo check-in.
    expect((await call(`/api/clube/competicoes/inscricoes/${bruno.id}/cancelar`, cookieClube, {})).status).toBe(200);
    expect((await call(`/api/clube/competicoes/inscricoes/${bruno.id}/resultado`, cookieClube,
      { tempo: "1:00,00", pontuacao: 99, penalidade: 0 })).status).toBe(409);
    expect((await call(`/api/clube/competicoes/inscricoes/${bruno.id}/checkin`, cookieClube, {})).status).toBe(409);
  });

  test("inscrição antiga com arma cedida completa modelo e calibre no check-in", async () => {
    const [legada] = await getDb().insert(schema.clubCompetitionRegistrations).values({
      competitionId: compId, subscriberEmail: CLUBE, nome: "Legado Teste", categoria: "pistola",
      origemArma: "clube", armaEspecificacao: "Arma cedida pelo clube",
    }).returning();
    const semCompletar = await call(`/api/clube/competicoes/inscricoes/${legada.id}/checkin`, cookieClube, {});
    expect(semCompletar.status).toBe(400);
    const completando = await call(`/api/clube/competicoes/inscricoes/${legada.id}/checkin`, cookieClube,
      { armaModelo: "IWI Masada", armaCalibre: "9mm" });
    expect(completando.status).toBe(200);
    const lista = await call("/api/clube/competicoes", cookieClube);
    const reg = lista.data.competicoes.find((c: any) => c.id === compId).inscricoes.find((r: any) => r.id === legada.id);
    expect(reg.armaDescricao).toBe("IWI Masada · 9mm");
    expect(reg.status).toBe("checkin");
  });

  test("tabela fixa gera saldo devido e cancelar estorna", async () => {
    const fora = await call("/api/clube/competicoes", cookieClube, {
      nome: "Prova Fora Tabela", categorias: ["pistola"], publicar: true, valorCentavos: 3500,
    });
    expect(fora.status).toBe(400);
    const criada = await call("/api/clube/competicoes", cookieClube, {
      nome: "Prova Paga Tabela", data: "2027-02-10", hora: "10:30", local: "Clube Teste",
      categorias: ["pistola"], publicar: true, valorCentavos: 9000, vagas: 10,
    });
    expect(criada.status).toBe(200);
    expect(criada.data.competicao.parteClubeCentavos).toBe(6500);
    expect(criada.data.competicao.parteTiroFacilCentavos).toBe(2500);
    const pagaId = criada.data.competicao.id;
    // Sem Pix cadastrado, prova paga não inscreve pelo aplicativo.
    expect((await call(`/api/atleta/competicoes/${pagaId}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    })).status).toBe(409);
    expect((await call("/api/clube/competicoes/pix", cookieClube, {
      chave: "clube@exemplo.com", nome: "Clube Teste", cidade: "Sao Pedro da Aldeia",
    })).status).toBe(200);
    const reserva = await call(`/api/atleta/competicoes/${pagaId}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(reserva.status).toBe(200);
    const minha = reserva.data.registrations.find((r: any) => r.competitionId === pagaId);
    expect(minha.pagamentoStatus).toBe("aguardando_pagamento");
    expect(minha.pix.payload).toContain("540590.00");
    expect(reserva.data.competitions.find((c: any) => c.id === pagaId).parteTiroFacilCentavos).toBeUndefined();
    // Comprovante privado: PDF mínimo, clube aprova e só aí gera dívida.
    const pdf = Buffer.from("%PDF-1.4 comprovante-teste").toString("base64");
    const envio = await call(`/api/atleta/competicoes/inscricoes/${minha.id}/comprovante`, cookieAtleta, { dataBase64: pdf, nome: "comprovante.pdf" });
    expect(envio.status).toBe(200);
    expect(envio.data.registrations.find((r: any) => r.id === minha.id).pagamentoStatus).toBe("aguardando_confirmacao");
    expect((await call(`/api/clube/competicoes/inscricoes/${minha.id}/aprovar-pagamento`, cookieClube, {})).status).toBe(200);
    expect((await call(`/api/clube/competicoes/${pagaId}/inscrever-na-hora`, cookieClube, {
      nome: "Walkin Pago", categoria: "pistola", origemArma: "propria", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    })).status).toBe(200);
    let lista = await call("/api/clube/competicoes", cookieClube);
    expect(lista.data.financeiro.saldoDevidoCentavos).toBe(6000); // 2x R$25 da prova paga + R$10 da inscrição gratuita anterior
    expect(lista.data.financeiro.inscricoesPagas).toBe(4);
    expect(lista.data.financeiro.totalParteClubeCentavos).toBe(13000);
    const walkin = lista.data.competicoes.find((c: any) => c.id === pagaId).inscricoes.find((r: any) => r.nome === "Walkin Pago");
    expect((await call(`/api/clube/competicoes/inscricoes/${walkin.id}/cancelar`, cookieClube, {})).status).toBe(200);
    lista = await call("/api/clube/competicoes", cookieClube);
    expect(lista.data.financeiro.saldoDevidoCentavos).toBe(3500);
    expect(lista.data.financeiro.lancamentos.find((l: any) => l.registrationId === walkin.id).status).toBe("estornado");
  });

  test("falta avisada vira crédito e abate a próxima inscrição", async () => {
    const lista = await call("/api/clube/competicoes", cookieClube);
    const paga = lista.data.competicoes.find((c: any) => c.nome === "Prova Paga Tabela");
    const minha = paga.inscricoes.find((r: any) => r.athleteId);
    // Sem aviso, conceder crédito é recusado.
    expect((await call(`/api/clube/competicoes/inscricoes/${minha.id}/conceder-credito`, cookieClube, {})).status).toBe(409);
    expect((await call(`/api/atleta/competicoes/inscricoes/${minha.id}/avisar-falta`, cookieAtleta, {})).status).toBe(200);
    expect((await call(`/api/clube/competicoes/inscricoes/${minha.id}/conceder-credito`, cookieClube, {})).status).toBe(200);
    const me = await call("/api/atleta/me", cookieAtleta);
    expect(me.data.clubs[0].creditoCentavos).toBe(9000);
    // Próxima prova de R$ 100: crédito abate R$ 90, Pix de R$ 10.
    const outra = await call("/api/clube/competicoes", cookieClube, {
      nome: "Prova Credito", data: "2027-03-10", hora: "10:30", categorias: ["pistola"], publicar: true, valorCentavos: 10000, vagas: 10,
    });
    const insc = await call(`/api/atleta/competicoes/${outra.data.competicao.id}/inscrever`, cookieAtleta, {
      origemArma: "clube", categoria: "pistola", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(insc.status).toBe(200);
    const reg = insc.data.registrations.find((r: any) => r.competitionId === outra.data.competicao.id);
    expect(reg.creditoUsadoCentavos).toBe(9000);
    expect(reg.valorPixCentavos).toBe(1000);
    expect(insc.data.clubs[0].creditoCentavos).toBe(0);
    // Negar o comprovante libera a vaga e devolve o crédito usado.
    const pdf = Buffer.from("%PDF-1.4 comprovante-dois").toString("base64");
    await call(`/api/atleta/competicoes/inscricoes/${reg.id}/comprovante`, cookieAtleta, { dataBase64: pdf, nome: "c.pdf" });
    expect((await call(`/api/clube/competicoes/inscricoes/${reg.id}/negar-pagamento`, cookieClube, {})).status).toBe(200);
    const me2 = await call("/api/atleta/me", cookieAtleta);
    expect(me2.data.clubs[0].creditoCentavos).toBe(9000);
  });

  test("prova encerrada não aceita inscrição na hora", async () => {
    expect((await call(`/api/clube/competicoes/${compId}/encerrar`, cookieClube, {})).status).toBe(200);
    const tarde = await call(`/api/clube/competicoes/${compId}/inscrever-na-hora`, cookieClube, {
      nome: "Duda Teste", categoria: "pistola", origemArma: "clube", armaModelo: "Taurus PT92", armaCalibre: "9mm",
    });
    expect(tarde.status).toBe(409);
  });
});
