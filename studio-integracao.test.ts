// Integração MAGO Studio: contrato da dashboard (studio.html) × backend,
// aluno novo (código, login, página, rota pública), cortesia de guia na
// trava existente e preservação dos alunos atuais. Tudo com DATA_DIR
// temporário e senhas de teste criadas aqui: nenhum dado real é usado.
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scryptSync, randomBytes } from "node:crypto";
import { handleStudio, type StudioContext } from "./studio-backend.ts";

function hashTeste(senha: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(senha, salt, 64).toString("hex")}`;
}

function novoCtx(extra: Partial<StudioContext> = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), "mago-studio-integracao-"));
  const ctx: StudioContext = {
    dataDir,
    root: import.meta.dir,
    usuarioSessao: () => "felipecruz",
    hashSenha: hashTeste,
    ...extra,
  };
  return { ctx, dataDir, limpar: () => rmSync(dataDir, { recursive: true, force: true }) };
}

async function chamar(ctx: StudioContext, metodo: string, caminho: string, corpo?: unknown) {
  const res = await handleStudio(
    new Request(`https://mago.tirofacil.com.br${caminho}`, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    }),
    ctx,
  );
  const texto = await res.text();
  let dados: Record<string, any> = {};
  try { dados = JSON.parse(texto); } catch { dados = { texto }; }
  return { status: res.status, dados };
}

describe("contrato studio.html × studio-backend", () => {
  test("todas as chamadas da dashboard funcionam nos formatos esperados", async () => {
    const pushes: string[] = [];
    const { ctx, limpar } = novoCtx({
      enviarPushAluno: async (usuario) => { pushes.push(usuario); return { enviados: 1, aparelhos: 1 }; },
    });
    try {
      const resumo = await chamar(ctx, "GET", "/api/studio/resumo");
      expect(resumo.status).toBe(200);
      expect(resumo.dados.totais.alunosAtivos).toBe(10);
      expect(Array.isArray(resumo.dados.alertas)).toBe(true);

      const alunos = await chamar(ctx, "GET", "/api/studio/alunos");
      expect(alunos.dados.alunos).toHaveLength(11);
      const vitoria = alunos.dados.alunos.find((a: any) => a.login === "vitoriagomes");
      expect(vitoria.arquivado).toBe(false);
      expect(vitoria.frequenciaSemanal).toBe(3);
      expect(vitoria.pagina).toBe("/vitoriagomes/");

      // Criar aluno com os campos do formulário da dashboard.
      const criado = await chamar(ctx, "POST", "/api/studio/alunos", {
        nome: "Teste Integração Silva", nomeExibicao: "Teste Silva",
        whatsapp: "22 99999-1111", email: "teste@exemplo.com",
        nascimento: "1995-05-10", altura: "1,70 m", peso: "80 kg",
        objetivo: "Hipertrofia", nivel: "Iniciante", frequenciaSemanal: "4",
        vencimento: "2027-12-31", login: "testeintegracao",
        restricoes: "Joelho", observacoes: "Nota interna",
      });
      expect(criado.status).toBe(201);
      expect(criado.dados.aluno.codigo).toHaveLength(8);
      expect(criado.dados.aluno.observacoesInternas).toBe("Nota interna");
      expect(criado.dados.aluno.frequenciaSemana).toBe(4);
      const login = "testeintegracao";

      const editado = await chamar(ctx, "PUT", `/api/studio/alunos/${login}`, {
        nome: "Teste Integração Silva", objetivo: "Emagrecimento",
        frequenciaSemanal: "5", vencimento: "2027-11-30", login,
        observacoes: "Nota editada",
      });
      expect(editado.status).toBe(200);
      expect(editado.dados.aluno.acesso.vencimento).toBe("2027-11-30");

      // Treinos no formato da tela: meses com treinos[], mesLiberado.
      const treinosSalvos = await chamar(ctx, "PUT", `/api/studio/alunos/${login}/treinos`, {
        meses: [
          { numero: 1, titulo: "Mês 1", nota: "", treinos: [
            { letra: "A", titulo: "Peito e tríceps", tipo: "musculacao",
              cardio: { tipo: "Esteira", minutos: "15 a 20" },
              exercicios: [{ nome: "Supino reto", subtitulo: "", series: "4", repeticoes: "8 a 10", carga: "", descanso: "90 segundos", tecnica: "", observacoes: "", gifUrl: "/assets/supino.webp" }] },
          ] },
          { numero: 2, titulo: "Mês 2", nota: "Futuro", treinos: [
            { letra: "A", titulo: "Segredo do mês 2", tipo: "musculacao", cardio: {}, exercicios: [{ nome: "Exercício futuro", series: "3" }] },
          ] },
        ],
        mesLiberado: 1, organizacaoSemana: "A na segunda", regras: "Regra um", cuidados: "Cuidado um",
      });
      expect(treinosSalvos.status).toBe(200);
      expect(treinosSalvos.dados.mesLiberado).toBe(1);
      expect(treinosSalvos.dados.meses[0].treinos[0].exercicios[0].series).toBe(4);
      expect(treinosSalvos.dados.meses[0].treinos[0].cardio.minutos).toBe("15 a 20");
      expect(treinosSalvos.dados.organizacaoSemana).toBe("A na segunda");

      // Seed dos atuais também aparece numerado na dashboard.
      const treinosVitoria = await chamar(ctx, "GET", "/api/studio/alunos/vitoriagomes/treinos");
      expect(treinosVitoria.dados.meses[0].numero).toBe(1);
      expect(treinosVitoria.dados.meses[0].treinos.length).toBeGreaterThan(0);
      expect(treinosVitoria.dados.mesLiberado).toBe(1);

      // Exercícios = biblioteca, com explicacao.
      const exercicio = await chamar(ctx, "POST", "/api/studio/exercicios", {
        nome: "Remada teste", grupo: "Costas", gifUrl: "/assets/remada.webp",
        videoUrl: "", pegada: "neutra", fidelidade: "fiel", explicacao: "Puxe com as costas", favorito: true,
      });
      expect(exercicio.status).toBe(201);
      expect(exercicio.dados.exercicio.explicacao).toBe("Puxe com as costas");
      const listaEx = await chamar(ctx, "GET", "/api/studio/exercicios");
      expect(listaEx.dados.exercicios.some((e: any) => e.nome === "Remada teste")).toBe(true);
      const exEditado = await chamar(ctx, "PUT", `/api/studio/exercicios/${exercicio.dados.exercicio.id}`, {
        ...exercicio.dados.exercicio, gifUrl: "/assets/remada-nova.webp",
      });
      expect(exEditado.dados.exercicio.gifUrl).toBe("/assets/remada-nova.webp");
      expect((await chamar(ctx, "DELETE", `/api/studio/exercicios/${exercicio.dados.exercicio.id}`)).status).toBe(200);

      // Cardápio com suplementos e macros por refeição.
      const cardapio = await chamar(ctx, "PUT", `/api/studio/alunos/${login}/cardapio`, {
        objetivo: "Ganhar massa",
        refeicoes: [{ horario: "07:30", descricao: "Ovos e pão", kcal: "450", proteina: "30", carboidrato: "40", gordura: "15" }],
        suplementos: [{ nome: "Creatina", dose: "5 g", quando: "Todo dia" }],
      });
      expect(cardapio.status).toBe(200);
      expect(cardapio.dados.cardapio.refeicoes[0].kcal).toBe(450);
      expect(cardapio.dados.cardapio.suplementos[0].nome).toBe("Creatina");
      const cardapioLido = await chamar(ctx, "GET", `/api/studio/alunos/${login}/cardapio`);
      expect(cardapioLido.dados.cardapio.suplementos).toHaveLength(1);

      // Aparência: tema em cor, frase, voltar ao padrão.
      const aparencia = await chamar(ctx, "PUT", `/api/studio/alunos/${login}/aparencia`, {
        capaFotos: ["/assets/capa1.jpg", "", ""], frase: "Força total",
        tema: "#14120e", papelParede: "masculino", papelParedeUrl: "", logoSobreCapa: true,
      });
      expect(aparencia.status).toBe(200);
      expect(aparencia.dados.aparencia.tema).toBe("#14120e");
      expect(aparencia.dados.aparencia.temaNome).toBe("preto-dourado");
      expect(aparencia.dados.aparencia.frase).toBe("Força total");
      const padrao = await chamar(ctx, "PUT", `/api/studio/alunos/${login}/aparencia`, {
        capaFotos: [], frase: "", tema: "#1565d8", papelParede: "feminino",
        papelParedeUrl: "", voltarAoPadrao: true, logoSobreCapa: true,
      });
      expect(padrao.dados.aparencia.temaNome).toBe("padrao");

      // Agenda + avaliações + bloqueios em um PUT só.
      const agenda = await chamar(ctx, "PUT", `/api/studio/alunos/${login}/agenda`, {
        agenda: [{ id: "ag1", data: "2027-01-05", hora: "10:00", tipo: "Treino presencial", observacoes: "", status: "agendado" }],
        avaliacoes: [{ id: "av1", data: "2027-01-02", peso: "80,5", cintura: "90", quadril: "", peito: "", braco: "", coxa: "", gordura: "20", observacoes: "" }],
        bloqueios: [{ id: "bl1", data: "2027-01-06", motivo: "Folga" }],
      });
      expect(agenda.status).toBe(200);
      expect(agenda.dados.agenda[0].id).toBe("ag1");
      expect(agenda.dados.avaliacoes[0].peso).toBe(80.5);
      expect(agenda.dados.bloqueios[0].motivo).toBe("Folga");
      const agendaLida = await chamar(ctx, "GET", `/api/studio/alunos/${login}/agenda`);
      expect(agendaLida.dados.avaliacoes).toHaveLength(1);

      // Financeiro: plano "treino" da tela e mensalidades.
      const financeiro = await chamar(ctx, "PUT", `/api/studio/alunos/${login}/financeiro`, {
        plano: { tipo: "treino", valor: "150,00", inicio: "2027-01-01", vencimento: "2027-02-01" },
        mensalidades: [{ id: "m1", competencia: "janeiro de 2027", valor: "150,00", vencimento: "2027-01-10", status: "pendente", pagoEm: "" }],
      });
      expect(financeiro.status).toBe(200);
      expect(financeiro.dados.financeiro.plano.tipo).toBe("treino");
      expect(financeiro.dados.financeiro.plano.valor).toBe(150);
      expect(financeiro.dados.financeiro.mensalidades[0].competencia).toBe("janeiro de 2027");
      const financeiroLido = await chamar(ctx, "GET", `/api/studio/alunos/${login}/financeiro`);
      expect(financeiroLido.dados.financeiro.mensalidades).toHaveLength(1);

      // Acesso: GET, bloquear/liberar e senha nova.
      const acesso = await chamar(ctx, "GET", `/api/studio/alunos/${login}/acesso`);
      expect(acesso.dados.acesso.login).toBe(login);
      expect(acesso.dados.acesso.codigoPendente).toBe(true);
      expect((await chamar(ctx, "PUT", `/api/studio/alunos/${login}/acesso`, { bloqueado: true })).status).toBe(200);
      expect((await chamar(ctx, "GET", `/api/studio/alunos/${login}/acesso`)).dados.acesso.bloqueado).toBe(true);
      await chamar(ctx, "PUT", `/api/studio/alunos/${login}/acesso`, { bloqueado: false });
      expect((await chamar(ctx, "PUT", `/api/studio/alunos/${login}/acesso`, { novaSenha: "senha-teste-123" })).status).toBe(200);
      expect((await chamar(ctx, "GET", `/api/studio/alunos/${login}/acesso`)).dados.acesso.temSenha).toBe(true);

      // Notificações, guias, cortesia, relatório, marca e exportar.
      const notif = await chamar(ctx, "POST", "/api/studio/notificacoes/enviar", {
        titulo: "Aviso", mensagem: "Mensagem de teste", todos: false, login,
      });
      expect(notif.status).toBe(200);
      expect(notif.dados.enviados).toBe(1);
      expect(pushes).toContain(login);

      const guias = await chamar(ctx, "GET", "/api/studio/guias");
      expect(guias.dados.guias).toHaveLength(11);
      expect(guias.dados.guias[0].titulo).toBeTruthy();
      const cortesia = await chamar(ctx, "POST", "/api/studio/guias/cortesia", {
        login, guia: "shakes-proteicos",
      });
      expect(cortesia.status).toBe(201);
      expect(cortesia.dados.codigo).toHaveLength(8);
      expect(cortesia.dados.link).toContain("/shakes-proteicos/");

      const relatorio = await chamar(ctx, "GET", `/api/studio/relatorio/${login}`);
      expect(relatorio.status).toBe(200);
      expect(relatorio.dados.relatorio.mesAtual).toBe("Mês 1");
      expect(Array.isArray(relatorio.dados.relatorio.frequencia)).toBe(true);

      const marca = await chamar(ctx, "PUT", "/api/studio/marca", {
        nome: "TEAM MAGO", personal: "Felipe Cruz", slogan: "Sem fofismo",
        cor: "#1565d8", logoUrl: "/assets/icon-192.png", whatsapp: "22 98838-8160",
        instagram: "@felipecruzoficial", pix: "pix@exemplo.com", descricao: "Treinador",
        frasesStory: ["Treino feito, dia vencido."],
      });
      expect(marca.dados.marca.cor).toBe("#1565d8");
      expect(marca.dados.marca.pix).toBe("pix@exemplo.com");
      expect(marca.dados.marca.frasesStory).toHaveLength(1);
      const marcaLida = await chamar(ctx, "GET", "/api/studio/marca");
      expect(marcaLida.dados.marca.personal).toBe("Felipe Cruz");

      const exportado = await chamar(ctx, "GET", "/api/studio/exportar");
      expect(exportado.status).toBe(200);
      expect(exportado.dados.segredosIncluidos).toBe(false);
      expect(JSON.stringify(exportado.dados)).not.toContain("senhaHash");
      expect(JSON.stringify(exportado.dados)).not.toContain("codigoHash");

      // Importar frequência, duplicar, limpar testes, arquivar/reativar.
      const importada = await chamar(ctx, "POST", `/api/studio/alunos/${login}/importar-frequencia`, {
        datas: ["2026-12-01", "2026-12-03"], importada: true,
      });
      expect(importada.dados.importados).toBe(2);

      const destino = await chamar(ctx, "POST", "/api/studio/alunos", { nome: "Destino Cópia" });
      const duplicado = await chamar(ctx, "POST", `/api/studio/alunos/${login}/duplicar`, {
        destinoLogin: destino.dados.login, treino: true, cardapio: true,
      });
      expect(duplicado.status).toBe(200);
      expect(duplicado.dados.aluno.meses.length).toBeGreaterThan(0);
      expect(duplicado.dados.aluno.cardapio.refeicoes).toHaveLength(1);

      expect((await chamar(ctx, "POST", `/api/studio/alunos/${login}/limpar-testes`, {})).status).toBe(200);
      expect((await chamar(ctx, "POST", `/api/studio/alunos/${login}/arquivar`, {})).dados.aluno.status).toBe("arquivado");
      expect((await chamar(ctx, "POST", `/api/studio/alunos/${login}/reativar`, {})).dados.aluno.status).toBe("ativo");
    } finally { limpar(); }
  });

  test("rota pública do aluno: só o próprio ou admin, sem mês bloqueado nem hash", async () => {
    const admin = novoCtx();
    try {
      const criado = await chamar(admin.ctx, "POST", "/api/studio/alunos", {
        nome: "Pública Teste", email: "publica@exemplo.com", objetivo: "Força",
      });
      const login = criado.dados.login;
      await chamar(admin.ctx, "PUT", `/api/studio/alunos/${login}/treinos`, {
        meses: [
          { numero: 1, titulo: "Mês 1", treinos: [{ letra: "A", titulo: "Atual", tipo: "musculacao", exercicios: [{ nome: "Agachamento", series: "4" }] }] },
          { numero: 2, titulo: "Mês 2", treinos: [{ letra: "A", titulo: "Futuro", tipo: "musculacao", exercicios: [{ nome: "Exercício secreto", series: "3" }] }] },
        ],
        mesLiberado: 1,
      });

      const proprio = { ...admin.ctx, usuarioSessao: () => login };
      const publico = await chamar(proprio, "GET", `/api/studio/aluno/${login}/publico`);
      expect(publico.status).toBe(200);
      expect(publico.dados.aluno.nome).toContain("Pública");
      expect(publico.dados.aluno.treinos[0].exercicios[0].nome).toBe("Agachamento");
      expect(publico.dados.aluno.meses).toHaveLength(2);
      expect(publico.dados.aluno.meses[1].liberado).toBe(false);
      expect(JSON.stringify(publico.dados)).not.toContain("Exercício secreto");
      expect(JSON.stringify(publico.dados)).not.toContain("codigoHash");
      expect(JSON.stringify(publico.dados)).not.toContain("observacoesInternas");
      expect(publico.dados.aluno.marca).toBeTruthy();
      expect(publico.dados.aluno.cardapio).toBeTruthy();
      expect(publico.dados.aluno.aparencia).toBeTruthy();

      const outro = { ...admin.ctx, usuarioSessao: () => "vitoriagomes" };
      expect((await chamar(outro, "GET", `/api/studio/aluno/${login}/publico`)).status).toBe(403);
      const visitante = { ...admin.ctx, usuarioSessao: () => null };
      expect((await chamar(visitante, "GET", `/api/studio/aluno/${login}/publico`)).status).toBe(401);
      expect((await chamar(admin.ctx, "GET", `/api/studio/aluno/${login}/publico`)).status).toBe(200);
      expect((await chamar(proprio, "GET", `/api/studio/aluno/publico?login=${login}`)).status).toBe(200);

      // Bloqueado não lê nem a própria página pública.
      await chamar(admin.ctx, "PUT", `/api/studio/alunos/${login}/acesso`, { bloqueado: true });
      expect((await chamar(proprio, "GET", `/api/studio/aluno/${login}/publico`)).status).toBe(403);
      expect((await chamar(admin.ctx, "GET", `/api/studio/aluno/${login}/publico`)).status).toBe(200);
    } finally { admin.limpar(); }
  });
});

describe("servidor completo (subprocesso, DATA_DIR temporário)", () => {
  test("painel novo/antigo, aluno novo, cortesia e preservação dos atuais", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "mago-studio-servidor-"));
    const porta = 20000 + Math.floor(Math.random() * 20000);
    const base = `http://127.0.0.1:${porta}`;
    // Admin e uma aluna atual com senhas de teste neste DATA_DIR isolado.
    writeFileSync(join(dataDir, "mago-users.json"), JSON.stringify({
      felipecruz: { senhaHash: hashTeste("admin-teste-123"), setupUsado: true },
      vitoriagomes: { senhaHash: hashTeste("vitoria-teste-123"), setupUsado: true },
    }));
    const proc = Bun.spawn(["bun", "server.ts"], {
      cwd: import.meta.dir,
      env: { ...process.env, PORT: String(porta), DATA_DIR: dataDir },
      stdout: "pipe", stderr: "pipe",
    });
    const cookieDe = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0];
    async function req(caminho: string, opcoes: RequestInit = {}) {
      return fetch(`${base}${caminho}`, { redirect: "manual", ...opcoes });
    }
    async function postJson(caminho: string, corpo: unknown, cookie = "") {
      const res = await req(caminho, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify(corpo),
      });
      return { res, dados: await res.json().catch(() => ({})) as Record<string, any> };
    }
    try {
      // Espera subir.
      let health: Record<string, any> = {};
      for (let i = 0; i < 50; i++) {
        try {
          const r = await req("/healthz");
          if (r.ok) { health = await r.json(); break; }
        } catch {}
        await Bun.sleep(200);
      }
      expect(health.versao).toBe("mago-notif-ativadas-uma-vez-20261230");

      // Seed na subida: studio.json com os 11 alunos.
      const studio = JSON.parse(readFileSync(join(dataDir, "studio.json"), "utf8"));
      expect(studio.alunos).toHaveLength(12); // 11 reais + aluno demo

      // Sem login: painel redireciona, Studio é 401, página não vaza.
      const painelSemLogin = await req("/painel/");
      expect(painelSemLogin.status).toBe(302);
      expect(painelSemLogin.headers.get("location")).toBe("/");
      expect((await req("/api/studio/resumo")).status).toBe(401);
      expect((await req("/api/studio/alunos")).status).toBe(401);
      const paginaSemLogin = await req("/vitoriagomes/");
      expect(paginaSemLogin.status).toBe(302);

      // Login admin de teste e painéis.
      const loginAdmin = await postJson("/api/login", { usuario: "felipecruz", senha: "admin-teste-123" });
      expect(loginAdmin.dados.ok).toBe(true);
      const cookieAdmin = cookieDe(loginAdmin.res);
      const painelNovo = await (await req("/painel/", { headers: { Cookie: cookieAdmin } })).text();
      expect(painelNovo).toContain("MAGO Studio — Dashboard do Personal");
      const painelAntigo = await (await req("/painel/antigo/", { headers: { Cookie: cookieAdmin } })).text();
      expect(painelAntigo).toContain("MAGO — Painel de treinos");

      // Aluno novo criado na dashboard.
      const criado = await postJson("/api/studio/alunos", {
        nome: "Novo Aluno Teste", email: "novo@exemplo.com", objetivo: "Força",
        frequenciaSemanal: "3", vencimento: "2027-12-31",
      }, cookieAdmin);
      expect(criado.res.status).toBe(201);
      const loginNovo: string = criado.dados.login;
      const codigo: string = criado.dados.codigoPrimeiroAcesso;
      expect(loginNovo).toBe("novoaluno");

      const treinos = await fetch(`${base}/api/studio/alunos/${loginNovo}/treinos`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({
          meses: [{ numero: 1, titulo: "Mês 1", treinos: [
            { letra: "A", titulo: "Corpo inteiro", tipo: "musculacao",
              exercicios: [{ nome: "Agachamento", series: "4", repeticoes: "8" }] },
          ] }],
          mesLiberado: 1,
        }),
      });
      expect(treinos.status).toBe(200);

      // Código errado não cria senha; código certo cria e já entra.
      const codigoErrado = await postJson("/api/definir-senha", {
        usuario: loginNovo, codigo: "ERRADO99", senha: "senha-novo-123",
      });
      expect(codigoErrado.res.status).toBe(401);
      const primeiroAcesso = await postJson("/api/definir-senha", {
        usuario: loginNovo, codigo, senha: "senha-novo-123",
      });
      expect(primeiroAcesso.dados.ok).toBe(true);
      expect(primeiroAcesso.dados.destino).toBe(`/${loginNovo}/`);
      const cookieNovo = cookieDe(primeiroAcesso.res);

      const paginaNova = await (await req(`/${loginNovo}/`, { headers: { Cookie: cookieNovo } })).text();
      expect(paginaNova).toContain("studio-aluno-igual-reais-20261230");
      const publico = await req(`/api/studio/aluno/${loginNovo}/publico`, { headers: { Cookie: cookieNovo } });
      expect(publico.status).toBe(200);
      const publicoDados = await publico.json() as Record<string, any>;
      expect(publicoDados.aluno.treinos[0].exercicios[0].nome).toBe("Agachamento");
      expect((await req(`/api/studio/aluno/${loginNovo}/publico`)).status).toBe(401);

      // Rotas existentes do aluno funcionam para o aluno novo.
      expect((await req("/api/treinos", { headers: { Cookie: cookieNovo } })).status).toBe(200);
      expect((await req("/api/aluno/notificacoes", { headers: { Cookie: cookieNovo } })).status).toBe(200);
      const iniciar = await postJson("/api/treinos", { acao: "iniciar", treino: "A" }, cookieNovo);
      expect(iniciar.dados.ok).toBe(true);

      // Login normal com a senha criada.
      const loginNormal = await postJson("/api/login", { usuario: loginNovo, senha: "senha-novo-123" });
      expect(loginNormal.dados.ok).toBe(true);

      // Aluna atual: página de sempre, nunca o template novo.
      const loginVitoria = await postJson("/api/login", { usuario: "vitoriagomes", senha: "vitoria-teste-123" });
      expect(loginVitoria.dados.ok).toBe(true);
      const cookieVitoria = cookieDe(loginVitoria.res);
      const paginaVitoria = await (await req("/vitoriagomes/", { headers: { Cookie: cookieVitoria } })).text();
      expect(paginaVitoria).toContain("Treino da Vitória");
      expect(paginaVitoria).not.toContain("studio-aluno-igual-reais-20261230");
      expect((await req("/api/treinos", { headers: { Cookie: cookieVitoria } })).status).toBe(200);
      // Outra aluna não lê a página pública do aluno novo.
      expect((await req(`/api/studio/aluno/${loginNovo}/publico`, { headers: { Cookie: cookieVitoria } })).status).toBe(403);
      expect((await req(`/${loginNovo}/`, { headers: { Cookie: cookieVitoria } })).status).toBe(302);

      // Cortesia do Studio abre o guia na trava e-mail+código existente.
      const cortesia = await postJson("/api/studio/guias/cortesia", {
        login: loginNovo, guia: "shakes-proteicos",
      }, cookieAdmin);
      expect(cortesia.res.status).toBe(201);
      const codigoCortesia: string = cortesia.dados.codigo;
      const entradaErrada = await postJson("/api/guias/acesso", {
        slug: "shakes-proteicos", email: "novo@exemplo.com", codigo: "ERRADO99",
      });
      expect(entradaErrada.res.status).toBe(403);
      const entradaGuia = await postJson("/api/guias/acesso", {
        slug: "shakes-proteicos", email: "novo@exemplo.com", codigo: codigoCortesia,
      });
      expect(entradaGuia.dados.ok).toBe(true);
      const cookieGuia = cookieDe(entradaGuia.res);
      const guiaAberto = await (await req("/shakes-proteicos/", { headers: { Cookie: cookieGuia } })).text();
      expect(guiaAberto).toContain("Shakes Proteicos e Hipercalóricos — MAGO");
      expect(guiaAberto).not.toContain("Já comprou?");
      // Sem cookie continua na tela de entrada; cortesia da Thamyres intacta
      // (código errado para o e-mail dela continua recusado).
      const guiaFechado = await (await req("/shakes-proteicos/")).text();
      expect(guiaFechado).toContain("Já comprou?");
      const thamyresErrada = await postJson("/api/guias/acesso", {
        slug: "shakes-proteicos", email: "thamyres.motta@mago.tirofacil.com.br", codigo: "ERRADO99",
      });
      expect(thamyresErrada.res.status).toBe(403);

      // Bloquear na dashboard corta login e página do aluno novo.
      const bloquear = await fetch(`${base}/api/studio/alunos/${loginNovo}/acesso`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ bloqueado: true }),
      });
      expect(bloquear.status).toBe(200);
      const loginBloqueado = await postJson("/api/login", { usuario: loginNovo, senha: "senha-novo-123" });
      expect(loginBloqueado.res.status).toBe(403);
      const paginaBloqueada = await req(`/${loginNovo}/`, { headers: { Cookie: cookieNovo } });
      expect(paginaBloqueada.status).toBe(403);
      const desbloquear = await fetch(`${base}/api/studio/alunos/${loginNovo}/acesso`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ bloqueado: false }),
      });
      expect(desbloquear.status).toBe(200);
      expect((await postJson("/api/login", { usuario: loginNovo, senha: "senha-novo-123" })).dados.ok).toBe(true);
    } finally {
      proc.kill();
      await proc.exited.catch(() => {});
      rmSync(dataDir, { recursive: true, force: true });
    }
  }, 30000);
});
