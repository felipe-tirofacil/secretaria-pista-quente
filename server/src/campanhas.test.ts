// Campanha mensal de competição — testes do fluxo completo (sem rede):
// regras puras (CR, validação, rankings), criação pelo instrutor,
// inscrição pública pelo link em dois passos (inscrição de casa +
// resultado com foto depois da prova, pelo link pessoal), bloqueio de
// CR duplicado na semana, prazo de encerramento, aprovação e ranking
// com só aprovados.
import { describe, expect, test, beforeAll, setSystemTime } from "bun:test";
import { eq } from "drizzle-orm";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Banco de teste isolado (DATA_DIR temporário, antes de importar o db).
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-campanhas-test-"));

const { getDb } = await import("./db");
const { createSession, SESSION_COOKIE } = await import("./auth");
const { handleApi, handlePublicCampanha } = await import("./routes");
const {
  normalizarCr,
  rankingMensal,
  rankingSemanal,
  textoRankingMensalCampanha,
  textoRankingSemanalCampanha,
  validarNovaCampanha,
} = await import("./campanhas");
const { classificarArma } = await import("./categoriasArmas");
import * as schema from "./schema";

// Relógio congelado na semana 2 da campanha do cenário (encerramento
// 2026-12-13): sem isso, os testes de "semana aberta" quebram sozinhos
// quando o calendário real passa do encerramento da semana 2.
setSystemTime(new Date("2026-12-11T12:00:00-03:00"));

const FELIPE = "campanhas-teste@exemplo.com";
const MES = "2026-12";

function campanhaValida() {
  return {
    nome: "Campanha de dezembro",
    mes: MES,
    clube: "Clube de Tiro 7.62",
    semanas: [
      { numero: 1, nome: "Semana 1", modalidade: "", data: "2026-12-05", encerramento: "2026-12-06" },
      { numero: 2, nome: "Semana 2", modalidade: "", data: "2026-12-12", encerramento: "2026-12-13" },
      { numero: 3, nome: "Semana 3", modalidade: "", data: "2026-12-19", encerramento: "2026-12-20" },
      { numero: 4, nome: "Semana 4", modalidade: "", data: "2026-12-26", encerramento: "2026-12-27" },
    ],
  };
}

let cookie = "";

beforeAll(async () => {
  const db = getDb();
  const now = new Date();
  const [sub] = await db
    .insert(schema.subscribers)
    .values({
      email: FELIPE,
      nome: "Felipe Cruz",
      status: "ativa" as const,
      senhaHash: "hash-falso",
      plano: "",
      kiwifySubscriptionId: "",
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  const { token } = await createSession(sub);
  cookie = `${SESSION_COOKIE}=${token}`;
});

function callApi(path: string, init?: RequestInit) {
  return handleApi(
    new Request(`http://localhost${path}`, {
      headers: { cookie, "Content-Type": "application/json" },
      ...init,
    }),
    new URL(`http://localhost${path}`),
  );
}

function callPublic(path: string, init?: RequestInit) {
  return handlePublicCampanha(
    new Request(`http://localhost${path}`, init),
    new URL(`http://localhost${path}`),
  );
}

// Foto de alvo válida (JPEG mínimo, só o marcador inicial).
function fotoAlvo(nome = "alvo.jpg") {
  return new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], nome, { type: "image/jpeg" });
}

// Passo 1 — inscrição (sem pontuação e sem foto: o resultado chega
// depois da prova, pelo link pessoal).
function formInscricao(semanaId: number, over: Record<string, string> = {}) {
  const form = new FormData();
  form.append("semanaId", String(semanaId));
  form.append("nome", over.nome ?? "Carlos Mendes");
  form.append("cr", over.cr ?? "123456");
  form.append("armaModelo", over.armaModelo ?? "Pistola IWI Masada");
  form.append("calibre", over.calibre ?? "9mm");
  form.append("tipoArma", over.tipoArma ?? "pistola");
  form.append("acaoArma", over.acaoArma ?? "");
  return form;
}

// Passo 2 — resultado pelo link pessoal (pontuação + foto do alvo).
function formResultado(over: Record<string, string> = {}) {
  const form = new FormData();
  form.append("pontos", over.pontos ?? "95");
  if (!over.semFoto) form.append("foto", fotoAlvo());
  return form;
}

describe("regras puras", () => {
  test("normalizarCr tira formatação e maiúsculas", () => {
    expect(normalizarCr("123.456")).toBe("123456");
    expect(normalizarCr(" ab-123 ")).toBe("AB123");
  });

  test("validarNovaCampanha exige 4 provas dentro do mês", () => {
    expect(validarNovaCampanha(campanhaValida())).toBe("");
    const tres = campanhaValida();
    tres.semanas = tres.semanas.slice(0, 3);
    expect(validarNovaCampanha(tres)).toContain("4 provas");
    const fora = campanhaValida();
    fora.semanas[0]!.data = "2027-01-02";
    expect(validarNovaCampanha(fora)).toContain("dentro do mês");
    const invertida = campanhaValida();
    invertida.semanas[1]!.encerramento = "2026-12-11";
    expect(validarNovaCampanha(invertida)).toContain("antes da data da prova");
  });

  test("rankingSemanal só conta aprovados, do maior para o menor, por categoria", () => {
    const r = rankingSemanal([
      { nome: "Ana", pontos: "80", status: "aprovada", categoria: "Revólver — Calibre Restrito" },
      { nome: "Bruno", pontos: "100", status: "pendente", categoria: "Pistola — Calibre Restrito" },
      { nome: "Carlos", pontos: "87,5", status: "aprovada", categoria: "Pistola — Calibre Restrito" },
      { nome: "Duda", pontos: "95", status: "aprovada", categoria: ".22" },
    ]);
    expect(r.map((g) => g.categoria)).toEqual([
      "Pistola — Calibre Restrito",
      "Revólver — Calibre Restrito",
      ".22",
    ]);
    expect(r[0]!.linhas).toEqual([{ nome: "Carlos", pontos: 87.5 }]);
    expect(r[1]!.linhas).toEqual([{ nome: "Ana", pontos: 80 }]);
    expect(r[2]!.linhas).toEqual([{ nome: "Duda", pontos: 95 }]);
  });

  test("rankingMensal soma as semanas por CR e conta provas, dentro da categoria", () => {
    const r = rankingMensal([
      { nome: "Ana", cr: "111", pontos: "90", status: "aprovada", semanaId: 1, categoria: "Pistola — Calibre Restrito" },
      { nome: "ana", cr: "111", pontos: "85", status: "aprovada", semanaId: 2, categoria: "Pistola — Calibre Restrito" },
      { nome: "Bruno", cr: "222", pontos: "95", status: "aprovada", semanaId: 1, categoria: ".22" },
      { nome: "Carlos", cr: "333", pontos: "100", status: "pendente", semanaId: 1, categoria: "Pistola — Calibre Restrito" },
    ]);
    expect(r).toEqual([
      {
        categoria: "Pistola — Calibre Restrito",
        linhas: [{ nome: "Ana", total: 175, provas: 2 }],
      },
      {
        categoria: ".22",
        linhas: [{ nome: "Bruno", total: 95, provas: 1 }],
      },
    ]);
  });

  test("classificarArma: 9mm na pistola é restrita; .38 TPC é permitido", () => {
    expect(classificarArma("pistola", "", "9mm")).toBe("Pistola — Calibre Restrito");
    expect(classificarArma("pistola", "", ".38 TPC")).toBe("Pistola — Calibre Permitido");
    expect(classificarArma("revolver", "", ".38 SPL")).toBe("Revólver — Calibre Permitido");
  });

  test("classificarArma: .357 no revólver é restrito e na carabina de repetição é permitido", () => {
    expect(classificarArma("revolver", "", ".357 Magnum")).toBe("Revólver — Calibre Restrito");
    expect(classificarArma("carabina", "repeticao", ".357 Magnum")).toBe(
      "Carabina/Fuzil — Calibre Permitido",
    );
  });

  test("classificarArma: semiautomática é restrita e .22 tem categoria própria", () => {
    expect(classificarArma("carabina", "semi", ".38 SPL")).toBe("Carabina/Fuzil — Calibre Restrito");
    expect(classificarArma("espingarda", "semi", "12")).toBe("Espingarda — Calibre Restrito");
    expect(classificarArma("espingarda", "repeticao", "12")).toBe("Espingarda — Calibre Permitido");
    expect(classificarArma("pistola", "", ".22 LR")).toBe(".22");
    expect(classificarArma("carabina", "semi", ".22 LR")).toBe(".22");
  });

  test("classificarArma: ajuste do instrutor vence a tabela padrão", () => {
    const ajustes = [{ calibre: ".44 Magnum", contexto: "longa_repeticao" as const, classe: "permitido" as const }];
    expect(classificarArma("carabina", "repeticao", ".44 Magnum", ajustes)).toBe(
      "Carabina/Fuzil — Calibre Permitido",
    );
    expect(classificarArma("carabina", "repeticao", ".44 Magnum")).toBe("Sem categoria");
  });

  test("textos do ranking trazem nome, pontos e rodapé", () => {
    const semanal = textoRankingSemanalCampanha({
      campanhaNome: "Campanha de dezembro",
      semanaNome: "Semana 1",
      data: "2026-12-05",
      clube: "Clube de Tiro 7.62",
      linhas: [{ nome: "Ana", pontos: 95 }],
    });
    expect(semanal).toContain("Ana — 95 pts");
    expect(semanal).toContain("— Mensagem emitida por tirofacil.com.br");
    expect(semanal).not.toContain("123456");
    const mensal = textoRankingMensalCampanha({
      campanhaNome: "Campanha de dezembro",
      mes: "2026-12",
      clube: "Clube de Tiro 7.62",
      linhas: [{ nome: "Ana", total: 175, provas: 2 }],
    });
    expect(mensal).toContain("Ana — 175 pts (2 provas)");
    expect(mensal).toContain("RANKING DO MÊS");
  });
});

describe("fluxo completo da campanha", () => {
  test("instrutor cria a campanha e vê o link; público vê as 4 semanas", async () => {
    const res = await callApi("/api/clube/campanhas", {
      method: "POST",
      body: JSON.stringify(campanhaValida()),
    });
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.id).toBeGreaterThan(0);
    expect(typeof body.token).toBe("string");
    expect(body.token.length).toBeGreaterThan(10);

    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    expect(lista.ok).toBe(true);
    expect(lista.campanhas).toHaveLength(1);
    expect(lista.campanhas[0].nome).toBe("Campanha de dezembro");

    const pub = (await (await callPublic(`/api/public/campanha/${body.token}`))!.json()) as any;
    expect(pub.status).toBe("ok");
    expect(pub.campanha.nome).toBe("Campanha de dezembro");
    expect(pub.semanas).toHaveLength(4);
    expect(pub.campanha).not.toHaveProperty("token");
    // Sem CPF em lugar nenhum da resposta pública.
    expect(JSON.stringify(pub)).not.toContain("cpf");
  });

  test("sem sessão o painel nega; token inválido é invalido", async () => {
    const res = await handleApi(
      new Request("http://localhost/api/clube/campanhas"),
      new URL("http://localhost/api/clube/campanhas"),
    );
    expect(res?.status).toBe(401);
    const pub = (await (await callPublic("/api/public/campanha/token-invalido"))!.json()) as any;
    expect(pub.status).toBe("invalido");
  });
});

describe("inscrição pública", () => {
  let token = "";
  let semanas: Array<{ id: number; numero: number; encerramento: string }> = [];

  beforeAll(async () => {
    const res = await callApi("/api/clube/campanhas", {
      method: "POST",
      body: JSON.stringify({ ...campanhaValida(), nome: "Campanha inscrição" }),
    });
    const body = (await res!.json()) as any;
    token = body.token;
    const pub = (await (await callPublic(`/api/public/campanha/${token}`))!.json()) as any;
    semanas = pub.semanas;
  });

  test("inscreve na semana aberta e aparece inscrito no painel, com link pessoal", async () => {
    // Semana 2: data 12/12, encerramento 13/12 — aberta em 11/12.
    const s2 = semanas.find((s) => s.numero === 2)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id),
    });
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as any;
    expect(body.ok).toBe(true);
    // Passo 1 devolve o link pessoal do resultado (token de 16 bytes).
    expect(typeof body.resultadoToken).toBe("string");
    expect(body.resultadoToken.length).toBe(32);

    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = lista.campanhas.find((c: any) => c.nome === "Campanha inscrição").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    expect(detalhe.inscricoes).toHaveLength(1);
    expect(detalhe.inscricoes[0].status).toBe("inscrito");
    expect(detalhe.inscricoes[0].nome).toBe("Carlos Mendes");
    expect(detalhe.inscricoes[0].pontos).toBe("");
    expect(detalhe.inscricoes[0].fotoUrl).toBe("");
    expect(detalhe.inscricoes[0].resultadoToken).toBe(body.resultadoToken);
    expect(JSON.stringify(detalhe)).not.toContain("cpf");
  });

  test("mesmo CR na mesma semana é bloqueado; em outra semana passa", async () => {
    const s2 = semanas.find((s) => s.numero === 2)!;
    const dup = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, { cr: "123.456", nome: "Carlos M." }),
    });
    expect(dup?.status).toBe(400);
    const dupBody = (await dup!.json()) as any;
    expect(dupBody.ok).toBe(false);
    expect(dupBody.message).toContain("já tem uma inscrição nesta prova");

    const s3 = semanas.find((s) => s.numero === 3)!;
    const outra = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s3.id),
    });
    expect((await outra!.json() as any).ok).toBe(true);
  });

  test("semana com prazo encerrado não aceita inscrição", async () => {
    // Semana 1: encerramento 06/12 — já passou em 11/12.
    const s1 = semanas.find((s) => s.numero === 1)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s1.id, { cr: "777001" }),
    });
    expect(res?.status).toBe(400);
    expect((await res!.json() as any).message).toContain("prazo de envio desta prova já acabou");
  });

  test("inscrito não pode ser aprovado; rejeitada permite reenvio do resultado e aprovada entra no ranking", async () => {
    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = lista.campanhas.find((c: any) => c.nome === "Campanha inscrição").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const s2 = semanas.find((s) => s.numero === 2)!;
    const inscS2 = detalhe.inscricoes.find((i: any) => i.semanaId === s2.id)!;
    expect(inscS2.status).toBe("inscrito");

    // Sem resultado não há o que aprovar.
    const aprovarSemResultado = await callApi(`/api/clube/campanhas/${id}/inscricoes/${inscS2.id}/decidir`, {
      method: "POST",
      body: JSON.stringify({ status: "aprovada" }),
    });
    const aprovarSemResultadoBody = (await aprovarSemResultado!.json()) as any;
    expect(aprovarSemResultadoBody.ok).toBe(false);
    expect(aprovarSemResultadoBody.message).toContain("ainda não tem resultado");

    // Passo 2: resultado com foto pelo link pessoal.
    const res1 = await callPublic(`/api/public/campanha/resultado/${inscS2.resultadoToken}`, {
      method: "POST",
      body: formResultado({ pontos: "98" }),
    });
    expect((await res1!.json() as any).ok).toBe(true);

    const detalhe2 = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const pendente = detalhe2.inscricoes.find((i: any) => i.semanaId === s2.id)!;
    expect(pendente.status).toBe("pendente");
    expect(pendente.pontos).toBe("98");
    expect(pendente.fotoUrl).toContain("/api/uploads/campanhas/");

    const rej = await callApi(`/api/clube/campanhas/${id}/inscricoes/${pendente.id}/decidir`, {
      method: "POST",
      body: JSON.stringify({ status: "rejeitada" }),
    });
    expect((await rej!.json() as any).ok).toBe(true);

    // Rejeitada: o mesmo link pessoal aceita o resultado de novo.
    const res2 = await callPublic(`/api/public/campanha/resultado/${inscS2.resultadoToken}`, {
      method: "POST",
      body: formResultado({ pontos: "98" }),
    });
    expect((await res2!.json() as any).ok).toBe(true);

    const detalhe3 = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const nova = detalhe3.inscricoes.find((i: any) => i.semanaId === s2.id && i.status === "pendente")!;
    const apr = await callApi(`/api/clube/campanhas/${id}/inscricoes/${nova.id}/decidir`, {
      method: "POST",
      body: JSON.stringify({ status: "aprovada" }),
    });
    expect((await apr!.json() as any).ok).toBe(true);

    const detalhe4 = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const aprovadas = detalhe4.inscricoes.filter((i: any) => i.status === "aprovada");
    expect(aprovadas).toHaveLength(1);
    const mensal = rankingMensal(
      detalhe4.inscricoes.map((i: any) => ({
        nome: i.nome,
        cr: i.cr,
        pontos: i.pontos,
        status: i.status,
        semanaId: i.semanaId,
        categoria: i.categoria,
      })),
    );
    expect(mensal).toEqual([
      {
        categoria: "Pistola — Calibre Restrito",
        linhas: [{ nome: "Carlos Mendes", total: 98, provas: 1 }],
      },
    ]);
  });
});

describe("categorias de armas no fluxo público", () => {
  let token = "";
  let semanas: Array<{ id: number; numero: number; encerramento: string }> = [];

  beforeAll(async () => {
    const res = await callApi("/api/clube/campanhas", {
      method: "POST",
      body: JSON.stringify({ ...campanhaValida(), nome: "Campanha categorias" }),
    });
    const body = (await res!.json()) as any;
    token = body.token;
    const pub = (await (await callPublic(`/api/public/campanha/${token}`))!.json()) as any;
    semanas = pub.semanas;
    expect(pub.tabelaCalibres).toEqual([]);
  });

  test("envio com revólver .357 grava a categoria Restrito no painel", async () => {
    const s2 = semanas.find((s) => s.numero === 2)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, {
        cr: "555001",
        armaModelo: "Revólver Taurus RT66",
        calibre: ".357 Magnum",
        tipoArma: "revolver",
      }),
    });
    expect((await res!.json() as any).ok).toBe(true);

    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = lista.campanhas.find((c: any) => c.nome === "Campanha categorias").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const insc = detalhe.inscricoes.find((i: any) => i.cr === "555001")!;
    expect(insc.categoria).toBe("Revólver — Calibre Restrito");
    expect(insc.tipoArma).toBe("revolver");
    expect(insc.calibre).toBe(".357 Magnum");
  });

  test(".22 LR na pistola vai para a categoria própria .22", async () => {
    const s3 = semanas.find((s) => s.numero === 3)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s3.id, {
        cr: "555002",
        armaModelo: "Pistola .22",
        calibre: ".22 LR",
        tipoArma: "pistola",
      }),
    });
    expect((await res!.json() as any).ok).toBe(true);

    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = lista.campanhas.find((c: any) => c.nome === "Campanha categorias").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const insc = detalhe.inscricoes.find((i: any) => i.cr === "555002")!;
    expect(insc.categoria).toBe(".22");
  });

  test("sem tipo da arma não envia; carabina sem ação não envia", async () => {
    const s2 = semanas.find((s) => s.numero === 2)!;
    const semTipo = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, { cr: "555003", tipoArma: "" }),
    });
    expect((await semTipo!.json() as any).message).toContain("tipo da arma");

    const semAcao = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, {
        cr: "555004",
        armaModelo: "Carabina CBC Puma",
        calibre: ".357 Magnum",
        tipoArma: "carabina",
        acaoArma: "",
      }),
    });
    expect((await semAcao!.json() as any).message).toContain("semiautomática ou de repetição");
  });

  test("ajuste do instrutor muda a categoria dos próximos envios", async () => {
    const salvo = await callApi("/api/clube/campanhas/calibres", {
      method: "POST",
      body: JSON.stringify({ calibre: ".44 Magnum", contexto: "longa_repeticao", classe: "permitido" }),
    });
    expect((await salvo!.json() as any).ok).toBe(true);

    const lista = (await (await callApi("/api/clube/campanhas/calibres"))!.json()) as any;
    expect(lista.calibres).toHaveLength(1);
    expect(lista.calibres[0].calibre).toBe(".44 Magnum");

    const s3 = semanas.find((s) => s.numero === 3)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s3.id, {
        cr: "555005",
        armaModelo: "Carabina .44 Magnum",
        calibre: ".44 Magnum",
        tipoArma: "carabina",
        acaoArma: "repeticao",
      }),
    });
    expect((await res!.json() as any).ok).toBe(true);

    const campanhas = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = campanhas.campanhas.find((c: any) => c.nome === "Campanha categorias").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const insc = detalhe.inscricoes.find((i: any) => i.cr === "555005")!;
    expect(insc.categoria).toBe("Carabina/Fuzil — Calibre Permitido");

    // Remover o ajuste volta a tabela padrão (sem categoria).
    const del = await handleApi(
      new Request(`http://localhost/api/clube/campanhas/calibres/${lista.calibres[0].id}`, {
        method: "DELETE",
        headers: { cookie },
      }),
      new URL(`http://localhost/api/clube/campanhas/calibres/${lista.calibres[0].id}`),
    );
    expect((await del!.json() as any).ok).toBe(true);
    const lista2 = (await (await callApi("/api/clube/campanhas/calibres"))!.json()) as any;
    expect(lista2.calibres).toHaveLength(0);
  });

  test("sem sessão a tabela de calibres nega; ajuste inválido é recusado", async () => {
    const res = await handleApi(
      new Request("http://localhost/api/clube/campanhas/calibres"),
      new URL("http://localhost/api/clube/campanhas/calibres"),
    );
    expect(res?.status).toBe(401);
    const invalido = await callApi("/api/clube/campanhas/calibres", {
      method: "POST",
      body: JSON.stringify({ calibre: "xyz", contexto: "curta", classe: "permitido" }),
    });
    expect((await invalido!.json() as any).ok).toBe(false);
  });
});

describe("resultado em dois passos (link pessoal)", () => {
  let token = "";
  let semanas: Array<{ id: number; numero: number; encerramento: string }> = [];
  let token777001 = "";

  beforeAll(async () => {
    const res = await callApi("/api/clube/campanhas", {
      method: "POST",
      body: JSON.stringify({ ...campanhaValida(), nome: "Campanha dois passos" }),
    });
    const body = (await res!.json()) as any;
    token = body.token;
    const pub = (await (await callPublic(`/api/public/campanha/${token}`))!.json()) as any;
    semanas = pub.semanas;
  });

  test("inscrever devolve o link pessoal e o GET do resultado mostra a prova sem o CR", async () => {
    const s2 = semanas.find((s) => s.numero === 2)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, { cr: "777001" }),
    });
    const body = (await res!.json()) as any;
    expect(body.ok).toBe(true);
    expect(typeof body.resultadoToken).toBe("string");
    expect(body.resultadoToken.length).toBe(32);
    token777001 = body.resultadoToken;

    const get = (await (await callPublic(`/api/public/campanha/resultado/${token777001}`))!.json()) as any;
    expect(get.status).toBe("ok");
    expect(get.nome).toBe("Carlos Mendes");
    expect(get.categoria).toBe("Pistola — Calibre Restrito");
    expect(get.semanaNome).toBe("Semana 2");
    // O link pessoal nunca devolve o CR.
    expect(JSON.stringify(get)).not.toContain("777001");
  });

  test("resultado sem foto, sem pontos ou com arquivo que não é foto é recusado", async () => {
    const semFoto = await callPublic(`/api/public/campanha/resultado/${token777001}`, {
      method: "POST",
      body: formResultado({ semFoto: "1" }),
    });
    expect((await semFoto!.json() as any).message).toContain("Tire uma foto");

    const semPontos = await callPublic(`/api/public/campanha/resultado/${token777001}`, {
      method: "POST",
      body: formResultado({ pontos: "" }),
    });
    expect((await semPontos!.json() as any).message).toContain("Informe a sua pontuação");

    const form = formResultado();
    form.delete("foto");
    form.append("foto", new File(["texto"], "alvo.txt", { type: "text/plain" }));
    const txt = await callPublic(`/api/public/campanha/resultado/${token777001}`, {
      method: "POST",
      body: form,
    });
    expect((await txt!.json() as any).message).toContain("precisa ser uma imagem");
  });

  test("resultado enviado vira pendente e o link não aceita segundo envio", async () => {
    const ok = await callPublic(`/api/public/campanha/resultado/${token777001}`, {
      method: "POST",
      body: formResultado({ pontos: "95" }),
    });
    expect((await ok!.json() as any).ok).toBe(true);

    const get = (await (await callPublic(`/api/public/campanha/resultado/${token777001}`))!.json()) as any;
    expect(get.status).toBe("ja_enviado");

    const deNovo = await callPublic(`/api/public/campanha/resultado/${token777001}`, {
      method: "POST",
      body: formResultado({ pontos: "99" }),
    });
    expect((await deNovo!.json() as any).message).toContain("já foi enviado");
  });

  test("buscar-inscricao devolve o link pessoal pelo CR; CR desconhecido ou resultado já enviado não devolvem", async () => {
    const s2 = semanas.find((s) => s.numero === 2)!;
    const insc = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, { cr: "777002" }),
    });
    const inscBody = (await insc!.json()) as any;
    expect(inscBody.ok).toBe(true);

    const achou = await callPublic(`/api/public/campanha/${token}/buscar-inscricao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ semanaId: s2.id, cr: "777002" }),
    });
    const achouBody = (await achou!.json()) as any;
    expect(achouBody.ok).toBe(true);
    expect(achouBody.resultadoToken).toBe(inscBody.resultadoToken);

    const naoAchou = await callPublic(`/api/public/campanha/${token}/buscar-inscricao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ semanaId: s2.id, cr: "000000" }),
    });
    expect((await naoAchou!.json() as any).message).toContain("Não encontramos");

    const jaEnviado = await callPublic(`/api/public/campanha/${token}/buscar-inscricao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ semanaId: s2.id, cr: "777001" }),
    });
    expect((await jaEnviado!.json() as any).message).toContain("já foi enviado");
  });

  test("token inválido de resultado é invalido no GET e recusado no POST", async () => {
    const get = (await (await callPublic("/api/public/campanha/resultado/token-invalido"))!.json()) as any;
    expect(get.status).toBe("invalido");
    const post = await callPublic("/api/public/campanha/resultado/token-invalido", {
      method: "POST",
      body: formResultado(),
    });
    expect((await post!.json() as any).message).toContain("não é válido");
  });

  test("resultado fora do prazo é recusado e o GET mostra encerrado", async () => {
    const s3 = semanas.find((s) => s.numero === 3)!;
    const insc = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s3.id, { cr: "777003" }),
    });
    const inscBody = (await insc!.json()) as any;
    expect(inscBody.ok).toBe(true);

    // Simula o prazo vencendo depois da inscrição.
    const db = getDb();
    await db
      .update(schema.campanhaSemanas)
      .set({ encerramento: "2026-12-10" })
      .where(eq(schema.campanhaSemanas.id, s3.id));

    const get = (await (await callPublic(`/api/public/campanha/resultado/${inscBody.resultadoToken}`))!.json()) as any;
    expect(get.status).toBe("encerrado");
    const post = await callPublic(`/api/public/campanha/resultado/${inscBody.resultadoToken}`, {
      method: "POST",
      body: formResultado(),
    });
    expect((await post!.json() as any).message).toContain("prazo de envio desta prova já acabou");
  });
});
