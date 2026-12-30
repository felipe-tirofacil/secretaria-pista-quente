// Testes do MAGO Studio (bun test studio-backend.test.ts).
// Usam pasta temporária de dados: nunca tocam no DATA_DIR real nem nas
// páginas dos alunos. O seed lê treinos-painel.json e as pastas desta raiz.
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleStudio, type StudioContext } from "./studio-backend.ts";

function novoCtx(extra: Partial<StudioContext> = {}): { ctx: StudioContext; dataDir: string; limpar: () => void } {
  const dataDir = mkdtempSync(join(tmpdir(), "mago-studio-"));
  const ctx: StudioContext = {
    dataDir,
    root: import.meta.dir,
    usuarioSessao: () => "felipecruz",
    hashSenha: (senha) => `hash-de-teste:${senha.length}`,
    ...extra,
  };
  return { ctx, dataDir, limpar: () => rmSync(dataDir, { recursive: true, force: true }) };
}
async function chamar(ctx: StudioContext, metodo: string, caminho: string, corpo?: unknown) {
  const req = new Request(`https://mago.tirofacil.com.br${caminho}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const res = await handleStudio(req, ctx);
  return { status: res.status, dados: (await res.json()) as Record<string, any>, headers: res.headers };
}

describe("MAGO Studio backend", () => {
  test("seed importa os 11 alunos e é idempotente sem sobrescrever edição", async () => {
    const { ctx, limpar } = novoCtx();
    try {
      const primeiro = await chamar(ctx, "GET", "/api/studio/alunos");
      expect(primeiro.status).toBe(200);
      expect(primeiro.dados.alunos).toHaveLength(11);
      const logins = primeiro.dados.alunos.map((a: any) => a.login);
      expect(logins).toContain("vitoriagomes");
      expect(logins).toContain("leandrobarriga");
      const leonardo = primeiro.dados.alunos.find((a: any) => a.login === "leonardoteixeira");
      expect(leonardo.status).toBe("arquivado");

      const vitoria = primeiro.dados.alunos.find((a: any) => a.login === "vitoriagomes");
      const detalhe = await chamar(ctx, "GET", `/api/studio/alunos/${vitoria.id}`);
      expect(detalhe.dados.aluno.meses.length).toBeGreaterThan(1);
      expect(detalhe.dados.aluno.meses[0].liberado).toBe(true);
      expect(detalhe.dados.aluno.meses[0].divisoes[0].exercicios.length).toBeGreaterThan(0);

      await chamar(ctx, "PATCH", `/api/studio/alunos/${vitoria.id}`, { objetivo: "Objetivo editado no teste" });
      const seedDeNovo = await chamar(ctx, "POST", "/api/studio/seed", {});
      expect(seedDeNovo.dados.seed.alunosNovos).toBe(0);
      const depois = await chamar(ctx, "GET", "/api/studio/alunos");
      expect(depois.dados.alunos).toHaveLength(11);
      const conferida = await chamar(ctx, "GET", `/api/studio/alunos/${vitoria.id}`);
      expect(conferida.dados.aluno.objetivo).toBe("Objetivo editado no teste");
    } finally { limpar(); }
  });

  test("criar aluno gera login, página, código só como hash e mensagem de WhatsApp", async () => {
    const { ctx, dataDir, limpar } = novoCtx();
    try {
      const criado = await chamar(ctx, "POST", "/api/studio/alunos", {
        nome: "Maria Clara Souza", whatsapp: "22 99999-0000", email: "maria@exemplo.com",
        objetivo: "Emagrecimento", frequenciaSemana: 4,
      });
      expect(criado.status).toBe(201);
      expect(criado.dados.login).toBe("mariaclara");
      expect(criado.dados.pagina).toBe("/mariaclara/");
      expect(criado.dados.codigoPrimeiroAcesso).toHaveLength(8);
      expect(criado.dados.mensagemWhatsapp).toContain("https://mago.tirofacil.com.br/");
      expect(criado.dados.mensagemWhatsapp).toContain("Login: mariaclara");
      expect(criado.dados.whatsappUrl).toContain("wa.me/5522999990000");
      expect(JSON.stringify(criado.dados.aluno)).not.toContain("codigoHash");

      const gravado = readFileSync(join(dataDir, "studio.json"), "utf8");
      expect(gravado).not.toContain(criado.dados.codigoPrimeiroAcesso);
      expect(gravado).toContain("hash-de-teste:8");
    } finally { limpar(); }
  });

  test("treino: criar mês, divisão, exercício, liberar e duplicar", async () => {
    const { ctx, limpar } = novoCtx();
    try {
      const criado = await chamar(ctx, "POST", "/api/studio/alunos", { nome: "João Pedro Lima" });
      const alunoId = criado.dados.aluno.id;
      const mes = await chamar(ctx, "POST", `/api/studio/alunos/${alunoId}/treinos/meses`, { titulo: "Mês 1 de 6", numero: 1 });
      expect(mes.status).toBe(201);
      expect(mes.dados.mes.liberado).toBe(false);
      const divisao = await chamar(ctx, "POST", `/api/studio/alunos/${alunoId}/treinos/meses/${mes.dados.mes.id}/divisoes`, {
        letra: "A", titulo: "Glúteo e posterior",
      });
      expect(divisao.status).toBe(201);
      const exercicio = await chamar(ctx, "POST",
        `/api/studio/alunos/${alunoId}/treinos/meses/${mes.dados.mes.id}/divisoes/${divisao.dados.divisao.id}/exercicios`,
        { nome: "Elevação de quadril", series: 4, repeticoes: "8 a 10", carga: "subindo", descansoSegundos: 90, tecnica: "pico de contração" });
      expect(exercicio.status).toBe(201);
      expect(exercicio.dados.exercicio.series).toBe(4);

      const liberado = await chamar(ctx, "POST", `/api/studio/alunos/${alunoId}/treinos/meses/${mes.dados.mes.id}/liberar`, { liberado: true });
      expect(liberado.dados.mes.liberado).toBe(true);
      const duplicado = await chamar(ctx, "POST", `/api/studio/alunos/${alunoId}/treinos/meses/${mes.dados.mes.id}/duplicar`, { titulo: "Mês 2 de 6" });
      expect(duplicado.dados.mes.liberado).toBe(false);
      expect(duplicado.dados.mes.divisoes[0].exercicios[0].nome).toBe("Elevação de quadril");
      expect(duplicado.dados.mes.divisoes[0].id).not.toBe(divisao.dados.divisao.id);
    } finally { limpar(); }
  });

  test("arquivar preserva cadastro e reativar devolve o acesso", async () => {
    const { ctx, limpar } = novoCtx();
    try {
      const criado = await chamar(ctx, "POST", "/api/studio/alunos", { nome: "Ana Beatriz Rocha" });
      const alunoId = criado.dados.aluno.id;
      const arquivado = await chamar(ctx, "POST", `/api/studio/alunos/${alunoId}/arquivar`, { motivo: "Pausou o plano" });
      expect(arquivado.dados.aluno.status).toBe("arquivado");
      expect(arquivado.dados.aluno.acesso.bloqueado).toBe(true);
      expect(arquivado.dados.aluno.nome).toBe("Ana Beatriz Rocha");

      const reativado = await chamar(ctx, "POST", `/api/studio/alunos/${alunoId}/reativar`, { vencimento: "2027-02-01" });
      expect(reativado.dados.aluno.status).toBe("ativo");
      expect(reativado.dados.aluno.acesso.bloqueado).toBe(false);
      expect(reativado.dados.aluno.acesso.vencimento).toBe("2027-02-01");
    } finally { limpar(); }
  });

  test("exportação baixa JSON sem hashes por padrão", async () => {
    const { ctx, limpar } = novoCtx();
    try {
      await chamar(ctx, "POST", "/api/studio/alunos", { nome: "Carlos Eduardo Melo" });
      const exportado = await chamar(ctx, "GET", "/api/studio/backup");
      expect(exportado.status).toBe(200);
      expect(exportado.headers.get("content-disposition")).toContain("mago-studio-backup-");
      expect(exportado.dados.segredosIncluidos).toBe(false);
      expect(JSON.stringify(exportado.dados)).not.toContain("hash-de-teste");
      expect(exportado.dados.dados.alunos.length).toBe(12);
    } finally { limpar(); }
  });

  test("só administrador entra; aluno e visitante são negados", async () => {
    const aluno = novoCtx({ usuarioSessao: () => "vitoriagomes" });
    const visitante = novoCtx({ usuarioSessao: undefined });
    try {
      expect((await chamar(aluno.ctx, "GET", "/api/studio/dashboard")).status).toBe(401);
      expect((await chamar(visitante.ctx, "GET", "/api/studio/dashboard")).status).toBe(401);
    } finally { aluno.limpar(); visitante.limpar(); }
  });

  test("biblioteca: comparativo só troca o GIF depois da aprovação", async () => {
    const { ctx, limpar } = novoCtx();
    try {
      const criado = await chamar(ctx, "POST", "/api/studio/biblioteca", {
        nome: "Abdução na polia", grupo: "Glúteo", pegada: "neutra", gifUrl: "/assets/antigo.webp", fidelidade: "aproximado",
      });
      const id = criado.dados.exercicio.id;
      const comparativo = await chamar(ctx, "POST", `/api/studio/biblioteca/${id}/comparativo`, {
        gifPropostoUrl: "/assets/novo.webp", pegada: "neutra", fidelidade: "fiel",
      });
      expect(comparativo.dados.atual).toBe("/assets/antigo.webp");
      const antes = await chamar(ctx, "GET", `/api/studio/biblioteca/${id}`);
      expect(antes.dados.exercicio.gifUrl).toBe("/assets/antigo.webp");
      const aprovado = await chamar(ctx, "POST", `/api/studio/biblioteca/${id}/comparativo/${comparativo.dados.comparativo.id}/aprovar`, {});
      expect(aprovado.dados.exercicio.gifUrl).toBe("/assets/novo.webp");
      expect(aprovado.dados.exercicio.fidelidade).toBe("fiel");
    } finally { limpar(); }
  });

  test("notificação para todos conta os enviados pelo push do servidor", async () => {
    const destinos: string[] = [];
    const { ctx, limpar } = novoCtx({
      enviarPushAluno: async (usuario) => { destinos.push(usuario); return { enviados: 1, aparelhos: 1 }; },
    });
    try {
      const enviado = await chamar(ctx, "POST", "/api/studio/notificacoes", {
        titulo: "🔔 Novidade no TEAM MAGO", corpo: "Confira o novo recurso.", todos: true,
      });
      expect(enviado.status).toBe(200);
      // 11 alunos do seed, menos o arquivado.
      expect(enviado.dados.alunosAlvo).toBe(10);
      expect(enviado.dados.enviados).toBe(10);
      expect(destinos).not.toContain("leonardoteixeira");
    } finally { limpar(); }
  });
});
