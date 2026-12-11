// Campanha mensal de competição — testes do fluxo completo (sem rede):
// regras puras (CR, validação, rankings), criação pelo instrutor,
// inscrição pública pelo link, bloqueio de CR duplicado na semana,
// prazo de encerramento, aprovação e ranking com só aprovados.
import { describe, expect, test, beforeAll } from "bun:test";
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

function formInscricao(semanaId: number, over: Record<string, string> = {}) {
  const form = new FormData();
  form.append("semanaId", String(semanaId));
  form.append("nome", over.nome ?? "Carlos Mendes");
  form.append("cr", over.cr ?? "123456");
  form.append("armaModelo", over.armaModelo ?? "Pistola IWI Masada");
  form.append("calibre", over.calibre ?? "9mm");
  form.append("tipoArma", over.tipoArma ?? "pistola");
  form.append("acaoArma", over.acaoArma ?? "");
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

  test("inscreve na semana aberta e aparece pendente no painel", async () => {
    // Semana 2: data 12/12, encerramento 13/12 — aberta em 11/12.
    const s2 = semanas.find((s) => s.numero === 2)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id),
    });
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as any;
    expect(body.ok).toBe(true);

    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = lista.campanhas.find((c: any) => c.nome === "Campanha inscrição").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    expect(detalhe.inscricoes).toHaveLength(1);
    expect(detalhe.inscricoes[0].status).toBe("pendente");
    expect(detalhe.inscricoes[0].nome).toBe("Carlos Mendes");
    expect(detalhe.inscricoes[0].fotoUrl).toContain("/api/uploads/campanhas/");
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

  test("sem foto do alvo não envia; arquivo que não é foto não envia", async () => {
    const s3 = semanas.find((s) => s.numero === 3)!;
    const semFoto = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s3.id, { cr: "999001", semFoto: "1" }),
    });
    expect((await semFoto!.json() as any).ok).toBe(false);
    const form = formInscricao(s3.id, { cr: "999002" });
    form.delete("foto");
    form.append("foto", new File(["texto"], "alvo.txt", { type: "text/plain" }));
    const txt = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: form,
    });
    expect((await txt!.json() as any).message).toContain("precisa ser uma imagem");
  });

  test("semana com prazo encerrado não aceita envio", async () => {
    // Semana 1: encerramento 06/12 — já passou em 11/12.
    const s1 = semanas.find((s) => s.numero === 1)!;
    const res = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s1.id, { cr: "777001" }),
    });
    expect(res?.status).toBe(400);
    expect((await res!.json() as any).message).toContain("prazo de envio desta prova já acabou");
  });

  test("rejeitada libera o CR para enviar de novo; aprovada entra no ranking", async () => {
    const lista = (await (await callApi("/api/clube/campanhas"))!.json()) as any;
    const id = lista.campanhas.find((c: any) => c.nome === "Campanha inscrição").id;
    const detalhe = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const s2 = semanas.find((s) => s.numero === 2)!;
    const inscS2 = detalhe.inscricoes.find((i: any) => i.semanaId === s2.id)!;

    const rej = await callApi(`/api/clube/campanhas/${id}/inscricoes/${inscS2.id}/decidir`, {
      method: "POST",
      body: JSON.stringify({ status: "rejeitada" }),
    });
    expect((await rej!.json() as any).ok).toBe(true);

    const novo = await callPublic(`/api/public/campanha/${token}/inscrever`, {
      method: "POST",
      body: formInscricao(s2.id, { nome: "Carlos Mendes", pontos: "98" }),
    });
    expect((await novo!.json() as any).ok).toBe(true);

    const detalhe2 = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const nova = detalhe2.inscricoes.find((i: any) => i.semanaId === s2.id && i.status === "pendente")!;
    const apr = await callApi(`/api/clube/campanhas/${id}/inscricoes/${nova.id}/decidir`, {
      method: "POST",
      body: JSON.stringify({ status: "aprovada" }),
    });
    expect((await apr!.json() as any).ok).toBe(true);

    const detalhe3 = (await (await callApi(`/api/clube/campanhas/${id}`))!.json()) as any;
    const aprovadas = detalhe3.inscricoes.filter((i: any) => i.status === "aprovada");
    expect(aprovadas).toHaveLength(1);
    const mensal = rankingMensal(
      detalhe3.inscricoes.map((i: any) => ({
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
