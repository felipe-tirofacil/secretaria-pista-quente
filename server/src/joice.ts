// Joice Ferreira Fisioterapia (14/12/2026): cadastro público da paciente
// + painel dela, servidos no domínio joiceferreirafisio.com.br pelo
// mesmo servidor da Secretaria. A paciente nunca vê marca Tiro Fácil.
// Cadastro concluído cai direto no painel (sem WhatsApp, sem pagamento).
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getSqlite } from "./db";

// Mesmas protecoes da Secretaria (14/12/2026, pedido do Felipe):
// cabecalhos de seguranca em toda resposta, nada em cache, painel e
// dados fora de indice de busca.
export const JOICE_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Cache-Control": "no-store",
};
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...JOICE_SECURITY_HEADERS },
  });
}
function clientIp(req: Request): string {
  const fwd = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  return fwd || req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "desconhecido";
}
// Trava de tentativas igual a Secretaria: 5 erros -> 15 min, dobra a
// cada novo bloqueio ate 60 min, expira sozinha. Guardado no banco.
function configGet(chave: string): any {
  const row = getSqlite().query("SELECT valor FROM joice_config WHERE chave=?").get(chave) as any;
  try { return row?.valor ? JSON.parse(row.valor) : null; } catch { return null; }
}
function configSet(chave: string, valor: unknown) {
  getSqlite().query("INSERT OR REPLACE INTO joice_config (chave, valor) VALUES (?,?)")
    .run(chave, JSON.stringify(valor));
}
function loginBloqueadoMin(ip: string): number {
  const st = configGet("login_tentativas:" + ip);
  if (st?.ate && st.ate > now()) return Math.max(1, Math.ceil((st.ate - now()) / 60000));
  return 0;
}
function registrarFalhaLogin(ip: string) {
  const chave = "login_tentativas:" + ip;
  const st = configGet(chave) ?? { falhas: 0, bloqueios: 0, ate: 0 };
  st.falhas = (st.falhas ?? 0) + 1;
  if (st.falhas >= 5) {
    const minutos = Math.min(15 * 2 ** (st.bloqueios ?? 0), 60);
    st.ate = now() + minutos * 60000;
    st.bloqueios = (st.bloqueios ?? 0) + 1;
    st.falhas = 0;
  }
  configSet(chave, st);
}
// Limite anti-spam do cadastro publico: 5 envios por hora e 20 por
// dia por IP (paciente de verdade cadastra uma vez).
function cadastroPermitido(ip: string): boolean {
  const chave = "cadastro_envios:" + ip;
  const lista: number[] = (configGet(chave) ?? []).filter((t: number) => t > now() - 864e5);
  const ultimaHora = lista.filter((t) => t > now() - 36e5).length;
  if (ultimaHora >= 5 || lista.length >= 20) { configSet(chave, lista); return false; }
  lista.push(now());
  configSet(chave, lista);
  return true;
}
const now = () => Date.now();
const s = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);

export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (const t of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < t; i++) sum += Number(d[i]) * (t + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(d[t])) return false;
  }
  return true;
}

// Rubrica/assinatura desenhada: só imagem base64 pura (jpeg/png/webp).
// Antes bastava comecar com "data:image/", o que permitia injetar
// atributo de evento e executar script no painel (auditoria 23/12/2026).
function rubricaValida(v: unknown): string | null {
  const img = typeof v === "string" ? v.trim() : "";
  if (!img || img.length > 400000) return null;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) ? img : null;
}
function dataRealValida(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
function horaValida(v: string): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(v);
  return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59;
}
function normalizarNome(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
function cpfJaCadastrado(db: any, cpf: string, excetoId = 0): boolean {
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11) return false;
  return (db.query("SELECT id, cpf FROM joice_pacientes").all() as any[])
    .some((x) => x.id !== excetoId && String(x.cpf || "").replace(/\D/g, "") === d);
}

// --- Login do painel (só a Joice) ---------------------------------------
async function senhaHash(): Promise<string> {
  const db = getSqlite();
  const row = db.query("SELECT valor FROM joice_config WHERE chave='senha_hash'").get() as any;
  if (row?.valor) return row.valor;
  const inicial = process.env.JOICE_PANEL_PASSWORD || "";
  if (!inicial) return ""; // sem senha inicial configurada: ninguem entra
  const hash = await Bun.password.hash(inicial, { algorithm: "bcrypt", cost: 10 });
  db.query("INSERT OR REPLACE INTO joice_config (chave, valor) VALUES ('senha_hash', ?)").run(hash);
  return hash;
}
function tokenHash(t: string) { return createHash("sha256").update(t).digest("hex"); }
function sessaoAtual(req: Request): any | null {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  return getSqlite().query(
    "SELECT * FROM joice_sessoes WHERE token_hash=? AND expira_em>?").get(tokenHash(token), now()) as any;
}
function autenticada(req: Request): boolean {
  const row = sessaoAtual(req);
  if (!row) return false;
  // Ultimo acesso do aparelho, atualizado no maximo a cada 5 minutos.
  try {
    if (!row.ultimo_acesso || now() - row.ultimo_acesso > 5 * 60 * 1000)
      getSqlite().query("UPDATE joice_sessoes SET ultimo_acesso=? WHERE id=?").run(now(), row.id);
  } catch { /* coluna nova ainda nao criada nesta requisicao */ }
  return true;
}
// Nome amigavel do aparelho a partir do navegador (16/12/2026):
// aparelhos conectados nos Ajustes, igual a Secretaria, para a
// profissional ver quem esta logado e renomear cada aparelho.
function descricaoAparelho(req: Request): string {
  const ua = req.headers.get("user-agent") ?? "";
  const aparelho = /iPhone/i.test(ua) ? "iPhone" : /iPad/i.test(ua) ? "iPad"
    : /Android/i.test(ua) ? "Celular Android" : /Windows/i.test(ua) ? "Computador Windows"
    : /Macintosh|Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Computador Linux" : "Aparelho";
  const navegador = /Edg\//i.test(ua) ? "Edge" : /OPR\//i.test(ua) ? "Opera"
    : /CriOS|Chrome\//i.test(ua) ? "Chrome" : /FxiOS|Firefox\//i.test(ua) ? "Firefox"
    : /Safari\//i.test(ua) ? "Safari" : "navegador";
  return `${aparelho} · ${navegador}`;
}


function pacienteAutenticada(req: Request): any | null {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const row = getSqlite().query(
    `SELECT p.*, a.ativo AS acesso_ativo, a.motivo AS acesso_motivo
     FROM joice_paciente_sessoes s JOIN joice_pacientes p ON p.id=s.paciente_id
     JOIN joice_paciente_acesso a ON a.paciente_id=p.id
     WHERE s.token_hash=? AND s.expira_em>?`).get(tokenHash(token), now()) as any;
  if (!row || !row.acesso_ativo) return null;
  return row;
}
// --- Controle financeiro (14/12/2026, parecido com o do Policial) ------
// Lancamentos manuais (entrada avulsa/pacote e saidas) ficam em tabela
// propria criada aqui, sem mexer no schema geral da Secretaria.
// Entrada de paciente paga NAO e lancamento: soma automatico a partir
// de valor/pago/pago_em do painel, para nunca contar duas vezes.
function garantirFinanceiro() {
  const db = getSqlite();
  // Aparelhos conectados (16/12/2026): cada login vira um aparelho
  // com nome editavel, descricao do navegador e ultimo acesso.
  const colsSessao = db.query("PRAGMA table_info(joice_sessoes)").all() as { name: string }[];
  for (const [col, tipo] of [["nome", "TEXT NOT NULL DEFAULT ''"], ["descricao", "TEXT NOT NULL DEFAULT ''"], ["ultimo_acesso", "INTEGER NOT NULL DEFAULT 0"]] as const)
    if (colsSessao.length && !colsSessao.some((c) => c.name === col))
      db.exec(`ALTER TABLE joice_sessoes ADD COLUMN ${col} ${tipo}`);
  db.exec(`CREATE TABLE IF NOT EXISTS joice_financeiro (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT '', descricao TEXT NOT NULL DEFAULT '',
    valor_centavos INTEGER NOT NULL, data TEXT NOT NULL, criado_em INTEGER NOT NULL)`);
  const cols = db.query("PRAGMA table_info(joice_pacientes)").all() as { name: string }[];
  if (cols.length && !cols.some((c) => c.name === "pago_em"))
    db.exec("ALTER TABLE joice_pacientes ADD COLUMN pago_em TEXT NOT NULL DEFAULT ''");
  // Foto de perfil da paciente (15/12/2026): ela troca na Area da
  // Paciente e a foto aparece na lista e na ficha do painel.
  if (cols.length && !cols.some((c) => c.name === "foto_perfil"))
    db.exec("ALTER TABLE joice_pacientes ADD COLUMN foto_perfil TEXT NOT NULL DEFAULT ''");
  // Sexo do paciente (16/12/2026): Feminino/Masculino, para os textos
  // concordarem (bem-vinda/bem-vindo, obrigada/obrigado). Vazio nos
  // cadastros antigos: a Joice completa ao editar a ficha.
  if (cols.length && !cols.some((c) => c.name === "sexo"))
    db.exec("ALTER TABLE joice_pacientes ADD COLUMN sexo TEXT NOT NULL DEFAULT ''");
  // Plano da paciente (14/12/2026): periodo + modalidade + forma de
  // pagamento escolhidos pela Joice no painel apos o cadastro.
  for (const col of ["plano", "modalidade", "forma_pagamento"])
    if (cols.length && !cols.some((c) => c.name === col))
      db.exec(`ALTER TABLE joice_pacientes ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  // Vencimento por dia do mes (14/12/2026): dia_vencimento guarda o
  // dia escolhido (ex.: todo dia 10); vencimento guarda a data do
  // proximo vencimento calculado. Historico de pagamentos fica em
  // tabela propria para a virada automatica nao apagar as Financas.
  if (cols.length && !cols.some((c) => c.name === "dia_vencimento"))
    db.exec("ALTER TABLE joice_pacientes ADD COLUMN dia_vencimento INTEGER NOT NULL DEFAULT 0");
  // Link pessoal para paciente cadastrada manualmente assinar o
  // contrato depois (14/12/2026): token guardado so como hash,
  // validade de 30 dias, gerar outro revoga o anterior.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_contrato_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL, expira_em INTEGER NOT NULL,
    revogado INTEGER NOT NULL DEFAULT 0, usado_em INTEGER,
    criado_em INTEGER NOT NULL)`);
  // Avaliacao fisioterapeutica por paciente (15/12/2026): ficha
  // clinica completa (anamnese, exame fisico, plano) com historico
  // de avaliacao inicial e reavaliacoes, salva no servidor.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_avaliacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    data TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'Avaliação inicial',
    dados TEXT NOT NULL DEFAULT '{}', criado_em INTEGER NOT NULL,
    atualizado_em INTEGER NOT NULL)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_joice_avaliacoes_paciente
    ON joice_avaliacoes (paciente_id, data, id)`);
  // Fotos posturais da evolucao (15/12/2026): registros novos ao
  // longo do tratamento, comparados com a foto da avaliacao inicial,
  // que fica fixa como inicio do tratamento.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_fotos_posturais (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    data TEXT NOT NULL, anterior TEXT NOT NULL DEFAULT '',
    lateral TEXT NOT NULL DEFAULT '', posterior TEXT NOT NULL DEFAULT '',
    lateral_direita TEXT NOT NULL DEFAULT '', lateral_esquerda TEXT NOT NULL DEFAULT '',
    pontos TEXT NOT NULL DEFAULT '{}',
    observacao TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL)`);
  const colsFotos = db.query("PRAGMA table_info(joice_fotos_posturais)").all() as { name: string }[];
  for (const col of ["lateral_direita", "lateral_esquerda", "pontos"])
    if (colsFotos.length && !colsFotos.some((c) => c.name === col))
      db.exec(`ALTER TABLE joice_fotos_posturais ADD COLUMN ${col} TEXT NOT NULL DEFAULT '${col === "pontos" ? "{}" : ""}'`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_joice_fotos_posturais_paciente
    ON joice_fotos_posturais (paciente_id, data, id)`);
  // Exercicios para casa (16/12/2026): cada exercicio tem titulo,
  // observacao de como fazer e video opcional anexado pela
  // profissional. O video fica em tabela propria (BLOB) e e servido
  // por link assinado com Range, sem pesar a pagina da paciente.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_exercicios_casa (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    evolucao_id INTEGER, titulo TEXT NOT NULL DEFAULT '',
    observacao TEXT NOT NULL DEFAULT '',
    video_nome TEXT NOT NULL DEFAULT '', video_tipo TEXT NOT NULL DEFAULT '',
    video_tamanho INTEGER NOT NULL DEFAULT 0, video_dados BLOB,
    youtube_id TEXT NOT NULL DEFAULT '',
    criado_em INTEGER NOT NULL)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_joice_exercicios_casa_paciente
    ON joice_exercicios_casa (paciente_id, id)`);
  // Link do YouTube (16/12/2026): guarda so o codigo do video,
  // nunca o endereco colado, para o player embutido ser sempre do
  // YouTube e nenhum outro site entrar no painel/Area da Paciente.
  const colsExCasa = db.query("PRAGMA table_info(joice_exercicios_casa)").all() as { name: string }[];
  if (colsExCasa.length && !colsExCasa.some((c) => c.name === "youtube_id"))
    db.exec("ALTER TABLE joice_exercicios_casa ADD COLUMN youtube_id TEXT NOT NULL DEFAULT ''");
  // Evolucao no modelo Pilates Classico (15/12/2026): campos da
  // ficha nova guardados em JSON na coluna dados, sem perder os
  // campos antigos (dor/observacoes/conduta/proximos/fotos).
  const colsEvo = db.query("PRAGMA table_info(joice_evolucao)").all() as { name: string }[];
  if (colsEvo.length && !colsEvo.some((c) => c.name === "dados"))
    db.exec("ALTER TABLE joice_evolucao ADD COLUMN dados TEXT NOT NULL DEFAULT '{}'");
  // Relatorio fisioterapeutico (15/12/2026): preenchido no painel,
  // historico no servidor, PDF no modelo timbrado para imprimir e
  // assinar manualmente.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_relatorios (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    finalidade TEXT NOT NULL DEFAULT '', texto TEXT NOT NULL DEFAULT '',
    cidade TEXT NOT NULL DEFAULT '', data TEXT NOT NULL,
    criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_joice_relatorios_paciente
    ON joice_relatorios (paciente_id, data, id)`);
  // Controle de Aulas (15/12/2026): ocorrencias manuais (falta
  // justificada, aviso de viagem, reposicao) e observacoes por
  // paciente/periodo; as aulas da agenda entram sozinhas na tela.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_controle_aulas (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    data TEXT NOT NULL, aula TEXT NOT NULL DEFAULT 'Pilates',
    ocorrencia TEXT NOT NULL, justificativa TEXT NOT NULL DEFAULT '',
    direito TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '',
    criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_joice_controle_aulas_paciente
    ON joice_controle_aulas (paciente_id, data, id)`);
  const colsCa = db.query("PRAGMA table_info(joice_controle_aulas)").all() as { name: string }[];
  if (colsCa.length && !colsCa.some((c) => c.name === "hora"))
    db.exec("ALTER TABLE joice_controle_aulas ADD COLUMN hora TEXT NOT NULL DEFAULT ''");
  db.exec(`CREATE TABLE IF NOT EXISTS joice_controle_obs (
    paciente_id INTEGER NOT NULL, periodo TEXT NOT NULL,
    texto TEXT NOT NULL DEFAULT '', atualizado_em INTEGER NOT NULL,
    PRIMARY KEY (paciente_id, periodo))`);
  // Area da Paciente (15/12/2026): login proprio por CPF+senha,
  // ativado/desativado pela profissional (falta de pagamento ou
  // contrato encerrado). Senha so como hash bcrypt, sessao so hash.
  db.exec(`CREATE TABLE IF NOT EXISTS joice_paciente_acesso (
    paciente_id INTEGER PRIMARY KEY, senha_hash TEXT NOT NULL DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1, motivo TEXT NOT NULL DEFAULT '',
    atualizado_em INTEGER NOT NULL)`);
  db.exec(`CREATE TABLE IF NOT EXISTS joice_paciente_sessoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL, expira_em INTEGER NOT NULL, criado_em INTEGER NOT NULL)`);
  db.exec(`CREATE TABLE IF NOT EXISTS joice_pagamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
    valor_centavos INTEGER NOT NULL, data TEXT NOT NULL, criado_em INTEGER NOT NULL)`);
  // Migracao: quem ja tinha data de vencimento ganha o dia dela; quem
  // ja estava paga ganha o registro no historico (uma vez so).
  db.exec(`UPDATE joice_pacientes SET dia_vencimento=CAST(substr(vencimento,9,2) AS INTEGER)
    WHERE dia_vencimento=0 AND vencimento LIKE '____-__-__'`);
  // Modalidade em cada atendimento (14/12/2026, duvida da Joice):
  // cor diferente na agenda e trava de capacidade por horario
  // (individual 1, dupla 2, trio 3). Atendimentos antigos herdam a
  // modalidade atual da paciente.
  const colsAgenda = db.query("PRAGMA table_info(joice_agenda)").all() as { name: string }[];
  if (colsAgenda.length && !colsAgenda.some((c) => c.name === "modalidade")) {
    db.exec("ALTER TABLE joice_agenda ADD COLUMN modalidade TEXT NOT NULL DEFAULT ''");
    db.exec(`UPDATE joice_agenda SET modalidade=COALESCE(
      (SELECT modalidade FROM joice_pacientes WHERE joice_pacientes.id=joice_agenda.paciente_id), '')
      WHERE modalidade=''`);
  }
  // Modalidades (16/12/2026): "Aula individual" virou so "Individual"
  // e entraram Quatro e Cinco. Registros antigos sao normalizados.
  if (cols.some((c) => c.name === "modalidade"))
    db.exec("UPDATE joice_pacientes SET modalidade='Individual' WHERE modalidade='Aula individual'");
  if (colsAgenda.length)
    db.exec("UPDATE joice_agenda SET modalidade='Individual' WHERE modalidade='Aula individual'");
  const pagas = db.query("SELECT id, valor, pago_em FROM joice_pacientes WHERE pago=1").all() as any[];
  for (const pac of pagas) {
    const existe = db.query("SELECT id FROM joice_pagamentos WHERE paciente_id=?").get(pac.id) as any;
    if (!existe && valorCentavos(pac.valor) > 0)
      db.query("INSERT INTO joice_pagamentos (paciente_id, valor_centavos, data, criado_em) VALUES (?,?,?,?)")
        .run(pac.id, valorCentavos(pac.valor), pac.pago_em || hojeBR(), now());
  }
}
// Ciclo de cobranca pelo plano: mensal cobra todo mes, trimestral a
// cada 3 meses, semestral a cada 6, sempre no dia escolhido.
function cicloMeses(plano: string): number {
  return plano === "Trimestral" ? 3 : plano === "Semestral" ? 6 : 1;
}
function dataNoDia(ano: number, mes: number, dia: number): string {
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const d = Math.min(Math.max(1, dia), ultimo);
  return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function somarMeses(data: string, meses: number, dia: number): string {
  const [a, m] = data.split("-").map(Number);
  const total = (a * 12 + (m - 1)) + meses;
  return dataNoDia(Math.floor(total / 12), total % 12, dia);
}
function proximaDataDia(dia: number, aPartirDe: string): string {
  const [a, m] = aPartirDe.split("-").map(Number);
  const nesteMes = dataNoDia(a, m - 1, dia);
  return nesteMes >= aPartirDe ? nesteMes : somarMeses(nesteMes, 1, dia);
}
// Virada automatica: chegou o dia do vencimento do ciclo seguinte,
// a paciente paga volta para pendente (novo a receber), mantendo o
// historico de pagamentos nas Financas.
function aplicarViradaVencimento() {
  const hoje = hojeBR();
  getSqlite().query(
    "UPDATE joice_pacientes SET pago=0 WHERE pago=1 AND vencimento!='' AND vencimento<=?")
    .run(hoje);
}
function corValida(v: unknown): string | null {
  const cor = s(v, 20).trim().toLowerCase();
  if (!cor) return "";
  return /^#[0-9a-f]{6}$/.test(cor) ? cor : null;
}
// Identidade da profissional (15/12/2026): nome, logo, cidade e
// timbrado ficam nos Ajustes para o mesmo sistema servir a qualquer
// fisioterapeuta. Sem nada salvo, vale o padrao atual da Joice.
function fotoPerfilValida(v: unknown): string | null {
  const img = s(v, 500000);
  if (!img) return "";
  if (img.length > 450000) return null;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) ? img : null;
}
function imagemPerfilValida(v: unknown): string | null {
  const img = s(v, 3000000);
  if (!img) return "";
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) ? img : null;
}
function perfilJoice(): { nome_profissional: string; cidade: string; logo: string; timbrado_relatorio: string; rubrica: string; crefito: string; mensagem_cobranca: string; mensagem_lembrete: string; mensagem_aniversario: string; cor_principal: string; cor_destaque: string; cor_barra: string; cor_fundo: string; cor_borda: string; bordas_ativas: boolean; whatsapp_profissional: string } {
  return {
    nome_profissional: String(configGet("perfil_nome") ?? "").trim() || "Joice Ferreira Silva",
    cidade: String(configGet("perfil_cidade") ?? "").trim() || "Divinópolis – MG",
    logo: imagemPerfilValida(configGet("perfil_logo")) ?? "",
    timbrado_relatorio: imagemPerfilValida(configGet("perfil_timbrado_relatorio")) ?? "",
    rubrica: rubricaValida(configGet("perfil_rubrica")) ?? "",
    crefito: String(configGet("perfil_crefito") ?? ""),
    mensagem_cobranca: String(configGet("perfil_msg_cobranca") ?? ""),
    mensagem_lembrete: String(configGet("perfil_msg_lembrete") ?? ""),
    mensagem_aniversario: String(configGet("perfil_msg_aniversario") ?? ""),
    cor_principal: corValida(configGet("perfil_cor_principal")) ?? "",
    cor_destaque: corValida(configGet("perfil_cor_destaque")) ?? "",
    cor_barra: corValida(configGet("perfil_cor_barra")) ?? "",
    cor_fundo: corValida(configGet("perfil_cor_fundo")) ?? "",
    cor_borda: corValida(configGet("perfil_cor_borda")) ?? "",
    bordas_ativas: configGet("perfil_bordas_ativas") !== "0",
    whatsapp_profissional: String(configGet("perfil_whatsapp") ?? "").replace(/\D/g, ""),
  };
}
function hojeBR(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}
function valorCentavos(v: unknown): number {
  if (typeof v === "number") return Math.round(v * 100);
  let txt = String(v ?? "").replace(/[^\d.,-]/g, "").trim();
  if (!txt) return 0;
  if (txt.includes(",")) txt = txt.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(txt)) txt = txt.replace(/\./g, "");
  const n = Number(txt);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
const FIN_CATEGORIAS: Record<string, string[]> = {
  entrada: ["Sessão avulsa", "Pacote", "Outro"],
  saida: ["Aluguel", "Material", "Transporte", "Outro"],
};
function validarLancamento(b: any): { erro?: string; dados?: any } {
  const tipo = s(b.tipo, 10);
  if (tipo !== "entrada" && tipo !== "saida") return { erro: "Informe se é entrada ou saída." };
  const categoria = s(b.categoria, 60) || "Outro";
  if (!FIN_CATEGORIAS[tipo].includes(categoria)) return { erro: "Categoria inválida para este tipo." };
  const centavos = valorCentavos(b.valor);
  if (centavos <= 0) return { erro: "Informe um valor maior que zero." };
  const data = s(b.data, 20) || hojeBR();
  if (!dataRealValida(data))
    return { erro: "Informe uma data válida." };
  return { dados: { tipo, categoria, descricao: s(b.descricao, 200), valor_centavos: centavos, data } };
}

function diaVencimentoDe(b: any, atual: any): number {
  let dia = Number(b.dia_vencimento) || 0;
  if (!dia && /^\d{4}-\d{2}-\d{2}$/.test(s(b.vencimento, 20))) dia = Number(s(b.vencimento, 20).slice(8, 10));
  if (!dia && atual?.dia_vencimento) dia = Number(atual.dia_vencimento);
  return dia >= 1 && dia <= 31 ? dia : 0;
}
const PLANOS = ["Mensal", "Trimestral", "Semestral"];
const MODALIDADES = ["Individual", "Dupla", "Trio", "Quatro", "Cinco"];
function normalizarModalidade(v: unknown): string {
  const m = s(v, 30);
  return m === "Aula individual" ? "Individual" : m;
}
const FORMAS_PAGAMENTO = ["Pix", "Dinheiro"];
function validarPlano(b: any, atual: any = {}): { erro?: string; plano: string; modalidade: string; forma: string } {
  const plano = b.plano === undefined ? (atual.plano ?? "") : s(b.plano, 30);
  const modalidade = normalizarModalidade(b.modalidade === undefined ? (atual.modalidade ?? "") : b.modalidade);
  const forma = b.forma_pagamento === undefined ? (atual.forma_pagamento ?? "") : s(b.forma_pagamento, 20);
  if (plano && !PLANOS.includes(plano)) return { erro: "Plano inválido. Escolha Mensal, Trimestral ou Semestral.", plano, modalidade, forma };
  if (modalidade && !MODALIDADES.includes(modalidade)) return { erro: "Modalidade inválida. Escolha Individual, Dupla, Trio, Quatro ou Cinco.", plano, modalidade, forma };
  if (forma && !FORMAS_PAGAMENTO.includes(forma)) return { erro: "Forma de pagamento inválida. Escolha Pix ou Dinheiro.", plano, modalidade, forma };
  return { plano, modalidade, forma };
}
// Capacidade do horario pela modalidade: Individual nao aceita outra
// paciente, Dupla ate 2, Trio ate 3, Quatro ate 4 e Cinco ate 5. Sem
// modalidade conhecida, vale 1 (comportamento antigo: horario ocupado).
function capacidadeModalidade(modalidade: string): number {
  const capacidades: Record<string, number> = {
    Individual: 1, Dupla: 2, Trio: 3, Quatro: 4, Cinco: 5,
  };
  return capacidades[normalizarModalidade(modalidade)] ?? 1;
}
// Campos da ficha de avaliacao: texto livre da profissional, cada um
// com teto proprio. So estes campos sao aceitos e guardados. A ficha
// nova (15/12/2026, foto de referencia) soma os campos dos cartoes;
// os campos da ficha anterior continuam aceitos para nenhuma
// avaliacao antiga perder informacao ao ser editada.
const AVALIACAO_CAMPOS = [
  // Ficha nova: objetivo, acompanhamento medico, indicacao, historico
  // cirurgico, condicoes de saude, queixa e dor, postural, fisica e
  // funcional, testes, observacoes e conduta/planejamento.
  "objetivo_principal", "objetivos_especificos",
  "diagnostico_medico", "diagnostico_qual", "medico_responsavel",
  "especialidade", "medicamentos_uso", "medicamentos_quais",
  "indicacao_como_chegou", "indicacao_de",
  "historico_cirurgico", "cirurgias_quais", "cirurgias_quando",
  "condicoes_saude", "condicoes_outras",
  "queixa", "dor_local", "dor_tipo", "dor_inicio", "dor_piora",
  "dor_alivia", "limitacao_diaria",
  "postural_anterior_obs", "postural_lateral_obs", "postural_posterior_obs",
  "postural_lateral_direita_obs", "postural_lateral_esquerda_obs",
  "postural_anterior_foto", "postural_lateral_foto", "postural_posterior_foto",
  "postural_lateral_direita_foto", "postural_lateral_esquerda_foto",
  "postural_anterior_pontos", "postural_lateral_direita_pontos",
  "postural_lateral_esquerda_pontos", "postural_posterior_pontos",
  "avaliacao_fisica", "testes_lista", "observacoes",
  "objetivos_terapeuticos", "frequencia_semanal", "planejamento_inicial",
  "reavaliacao", "assinatura_fisio",
  // Ficha anterior (preservados).
  "historia", "diagnostico", "antecedentes", "medicamentos", "exames",
  "inspecao", "palpacao", "adm", "forca", "testes", "funcionalidade",
  "objetivos", "plano", "condutas", "orientacoes", "prognostico",
] as const;
// Opcoes fechadas da ficha nova: select, sim/nao e caixinhas marcadas
// so guardam valor conhecido; o resto vira vazio.
const AVALIACAO_OPCOES: Record<string, string[]> = {
  diagnostico_medico: ["Sim", "Não", "Em investigação"],
  medicamentos_uso: ["Sim", "Não"],
  historico_cirurgico: ["Sim", "Não"],
  limitacao_diaria: ["Sim", "Não"],
  dor_tipo: ["Constante", "Intermitente"],
  indicacao_como_chegou: ["Indicação", "Instagram / rede social",
    "Google / internet", "Passou pelo local", "Já era paciente", "Outros"],
  frequencia_semanal: ["1x por semana", "2x por semana", "3x por semana",
    "4x por semana", "5x por semana", "Quinzenal", "Mensal", "A definir"],
};
const AVALIACAO_LISTAS: Record<string, string[]> = {
  indicacao_de: ["Médico", "Outro profissional da saúde",
    "Amigo(a) / familiar", "Internet / rede social", "Outros"],
  condicoes_saude: ["Hipertensão arterial", "Diabetes",
    "Alterações na coluna", "Osteoporose / Osteopenia",
    "Problemas cardíacos", "Alterações hormonais", "Outras"],
  avaliacao_fisica: ["Mobilidade articular", "Flexibilidade muscular",
    "Força muscular", "Equilíbrio e coordenação", "Estabilidade do core",
    "Padrão respiratório", "Controle motor", "Amplitude de movimento"],
};
const AVALIACAO_TIPOS = ["Avaliação inicial", "Reavaliação", "Avaliação complementar"];
function validarAvaliacao(b: any, parcial = false): { erro?: string; data?: string; tipo?: string; dados?: any } {
  const data = s(b.data, 20) || hojeBR();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data + "T12:00:00")))
    return { erro: "Informe uma data válida para a avaliação." };
  const tipo = s(b.tipo, 40) || "Avaliação inicial";
  if (!AVALIACAO_TIPOS.includes(tipo)) return { erro: "Tipo de avaliação inválido." };
  const dados: Record<string, unknown> = {};
  for (const campo of AVALIACAO_CAMPOS)
    dados[campo] = s(b[campo], campo.endsWith("_foto") || campo === "assinatura_fisio" ? 1200000 : campo === "testes_lista" || campo.endsWith("_pontos") ? 12000 : 4000);
  if (!parcial && !dados.objetivo_principal)
    return { erro: "Informe o objetivo principal do tratamento." };
  if (!parcial && !dados.queixa) return { erro: "Informe a queixa principal da paciente." };
  for (const [campo, opcoes] of Object.entries(AVALIACAO_OPCOES))
    if (dados[campo] && !opcoes.includes(String(dados[campo]))) dados[campo] = "";
  // Caixinhas marcadas: lista JSON so com opcoes conhecidas.
  for (const [campo, opcoes] of Object.entries(AVALIACAO_LISTAS)) {
    let lista: unknown = [];
    try { lista = JSON.parse(String(dados[campo] || "[]")); } catch { lista = []; }
    dados[campo] = JSON.stringify(Array.isArray(lista)
      ? [...new Set(lista.map(String).filter((x) => opcoes.includes(x)))] : []);
  }
  // Tabela de testes: lista JSON de {teste, resultado}, sem linha vazia.
  {
    let lista: unknown = [];
    try { lista = JSON.parse(String(dados.testes_lista || "[]")); } catch { lista = []; }
    dados.testes_lista = JSON.stringify((Array.isArray(lista) ? lista : [])
      .slice(0, 60)
      .map((x: any) => ({ teste: s(x?.teste, 300), resultado: s(x?.resultado, 1000) }))
      .filter((x) => x.teste || x.resultado));
  }
  for (const campo of ["reavaliacao", "cirurgias_quando", "dor_inicio"])
    if (dados[campo] && !/^\d{4}-\d{2}-\d{2}$/.test(String(dados[campo])))
      return { erro: "Data inválida na ficha de avaliação." };
  // Fotos posturais: so imagem embutida (jpeg/png/webp), com teto.
  for (const campo of ["postural_anterior_foto", "postural_lateral_foto", "postural_posterior_foto", "postural_lateral_direita_foto", "postural_lateral_esquerda_foto", "assinatura_fisio"]) {
    const foto = String(dados[campo] || "");
    dados[campo] = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) ? foto : "";
  }
  for (const campo of ["postural_anterior_pontos", "postural_lateral_direita_pontos", "postural_lateral_esquerda_pontos", "postural_posterior_pontos"]) {
    let lista: unknown = [];
    try { lista = JSON.parse(String(dados[campo] || "[]")); } catch { lista = []; }
    dados[campo] = JSON.stringify((Array.isArray(lista) ? lista : []).slice(0, 24)
      .map((x: any) => [Math.max(0, Math.min(100, Number(x?.[0]) || 0)), Math.max(0, Math.min(100, Number(x?.[1]) || 0))]));
  }
  if (!dados.postural_lateral_direita_foto && dados.postural_lateral_foto) dados.postural_lateral_direita_foto = dados.postural_lateral_foto;
  if (!dados.postural_lateral_direita_obs && dados.postural_lateral_obs) dados.postural_lateral_direita_obs = dados.postural_lateral_obs;
  dados.postural_lateral_foto = dados.postural_lateral_direita_foto;
  dados.postural_lateral_obs = dados.postural_lateral_direita_obs;
  dados.dor = b.dor === null || b.dor === undefined || b.dor === ""
    ? null : Math.max(0, Math.min(10, Number(b.dor)));
  if (dados.dor !== null && Number.isNaN(dados.dor as number)) dados.dor = null;
  return { data, tipo, dados };
}
function avaliacaoJson(r: any): any {
  let dados: any = {};
  try { dados = JSON.parse(r.dados || "{}"); } catch { dados = {}; }
  return { id: r.id, paciente_id: r.paciente_id, data: r.data, tipo: r.tipo,
    criado_em: r.criado_em, atualizado_em: r.atualizado_em, ...dados };
}
function modalidadeValida(v: unknown): string {
  const m = normalizarModalidade(v);
  return MODALIDADES.includes(m) ? m : "";
}
// Devolve a mensagem de trava se o novo atendimento estourar a
// capacidade do horario, nomeando quem ja esta nele; senao, null.
function travaCapacidade(db: any, data: string, ini: number, fim: number,
  modalidadeNova: string, pacienteId: number | null, excluirId = 0): string | null {
  const doDia = db.query(
    "SELECT * FROM joice_agenda WHERE data=? AND status!='cancelado' AND id!=?")
    .all(data, excluirId) as any[];
  const choque = doDia.filter((a) => ini < minutos(a.hora) + a.duracao && minutos(a.hora) < fim);
  if (!choque.length) return null;
  const quem = choque.map((a) => `${a.nome} (${normalizarModalidade(a.modalidade) || "Individual"})`).join(", ");
  if (pacienteId && choque.some((a) => a.paciente_id === pacienteId))
    return `Essa paciente já está agendada nesse horário: ${quem}.`;
  const capacidade = Math.min(capacidadeModalidade(modalidadeNova),
    ...choque.map((a) => capacidadeModalidade(a.modalidade || "")));
  if (choque.length + 1 <= capacidade) return null;
  const hora = choque[0].hora;
  if (capacidade === 1)
    return `Horário das ${hora} é Individual e não aceita outra paciente. Já está: ${quem}.`;
  return `Horário das ${hora} já está cheio (capacidade de ${capacidade} pacientes). Já estão: ${quem}.`;
}


// --- Exercicios para casa com video (16/12/2026) ----------------------
// Link do video assinado e com validade: a tag <video> nao manda o
// token de login, entao o endereco carrega uma assinatura curta que
// so vale para aquele exercicio, aquela paciente e por 7 dias.
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const VIDEO_TIPOS: Record<string, string> = {
  "video/mp4": "video/mp4", "video/quicktime": "video/quicktime",
  "video/webm": "video/webm", "video/x-m4v": "video/mp4",
};
function segredoVideo(): string {
  let seg = configGet("video_secret");
  if (!seg || typeof seg !== "string") {
    seg = randomBytes(32).toString("hex");
    configSet("video_secret", seg);
  }
  return seg;
}
function assinarVideo(exercicioId: number, pacienteId: number): string {
  const exp = now() + 7 * 864e5;
  const base = `${exercicioId}.${pacienteId}.${exp}`;
  const sig = createHmac("sha256", segredoVideo()).update(base).digest("hex").slice(0, 40);
  return `${exp}.${sig}`;
}
function youtubeIdDoLink(link: string): string {
  const texto = String(link ?? "").trim();
  if (!texto) return "";
  if (/^[A-Za-z0-9_-]{11}$/.test(texto)) return texto;
  let u: URL;
  try { u = new URL(texto); } catch { return ""; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  let id = "";
  if (host === "youtu.be") id = u.pathname.split("/").filter(Boolean)[0] ?? "";
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v") ?? "";
    else {
      const partes = u.pathname.split("/").filter(Boolean);
      if (["shorts", "embed", "live", "v"].includes(partes[0] ?? "")) id = partes[1] ?? "";
    }
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
}
function videoUrl(ex: any): string {
  if (!ex.video_tamanho) return "";
  return `/api/joice/exercicio-video/${ex.id}?t=${assinarVideo(ex.id, ex.paciente_id)}`;
}
function exercicioCasaJson(ex: any): any {
  return { id: ex.id, paciente_id: ex.paciente_id, evolucao_id: ex.evolucao_id,
    titulo: ex.titulo, observacao: ex.observacao, video_nome: ex.video_nome,
    video_tipo: ex.video_tipo, video_tamanho: ex.video_tamanho,
    video_url: videoUrl(ex), youtube_id: ex.youtube_id || "",
    youtube_embed_url: ex.youtube_id
      ? `https://www.youtube-nocookie.com/embed/${ex.youtube_id}?rel=0` : "",
    criado_em: ex.criado_em };
}
function listarExerciciosCasa(pacienteId: number): any[] {
  return (getSqlite().query(
    `SELECT id,paciente_id,evolucao_id,titulo,observacao,video_nome,video_tipo,video_tamanho,youtube_id,criado_em
     FROM joice_exercicios_casa WHERE paciente_id=? ORDER BY id`).all(pacienteId) as any[])
    .map(exercicioCasaJson);
}

// Sexo aceito: so Feminino ou Masculino; qualquer outra coisa vira ''.
function sexoValido(v: unknown): string {
  const t = String(v ?? "").trim().toLowerCase();
  if (t.startsWith("f")) return "Feminino";
  if (t.startsWith("m")) return "Masculino";
  return "";
}

export async function handleJoiceApi(req: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith("/api/joice/")) return null;
  const db = getSqlite();
  try {
    garantirFinanceiro();
    aplicarViradaVencimento();
    // Aparencia publica: so as cores escolhidas, para o formulario
    // da paciente abrir nas cores dela. Nenhum dado pessoal.
    if (path === "/api/joice/aparencia" && req.method === "GET") {
      const perfil = perfilJoice();
      return json({ ok: true, nome_profissional: perfil.nome_profissional, cidade: perfil.cidade, logo: perfil.logo, cor_principal: perfil.cor_principal, cor_destaque: perfil.cor_destaque, cor_barra: perfil.cor_barra, cor_fundo: perfil.cor_fundo, cor_borda: perfil.cor_borda, bordas_ativas: perfil.bordas_ativas, crefito: perfil.crefito, whatsapp_profissional: perfil.whatsapp_profissional });
    }
    // Cadastro público
    if (path === "/api/joice/cadastro" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      if (s(b.site, 100)) return json({ ok: true }); // campo isca: robo preenche, pessoa nao ve
      if (!cadastroPermitido(clientIp(req)))
        return json({ ok: false, message: "Muitos envios seguidos. Aguarde um pouco e tente de novo." }, 429);
      const nome = s(b.nome, 160), cpf = s(b.cpf, 20), whatsapp = s(b.whatsapp, 30);
      if (nome.split(/\s+/).length < 2) return json({ ok: false, message: "Informe o nome completo." }, 400);
      if (!cpfValido(cpf)) return json({ ok: false, message: "CPF inválido. Confira os números." }, 400);
      if (whatsapp.replace(/\D/g, "").length < 10) return json({ ok: false, message: "Informe o WhatsApp com DDD." }, 400);
      if (!b.aceite) return json({ ok: false, message: "É preciso aceitar o termo de contrato." }, 400);
      const sexo = sexoValido(b.sexo);
      if (!sexo) return json({ ok: false, message: "Informe o sexo (Feminino ou Masculino)." }, 400);
      if (cpfJaCadastrado(db, cpf))
        return json({ ok: false, message: "Este CPF já tem cadastro. Se você já é paciente, fale com a profissional pelo WhatsApp em vez de cadastrar de novo." }, 409);
      const nascimento = s(b.nascimento, 20);
      if (nascimento && (!dataRealValida(nascimento) || nascimento > hojeBR()))
        return json({ ok: false, message: "Data de nascimento inválida." }, 400);
      const assinatura = s(b.assinatura, 160);
      if (normalizarNome(assinatura) !== normalizarNome(nome))
        return json({ ok: false, message: `A assinatura deve ser o seu nome completo, igual ao cadastro: ${nome}.` }, 400);
      const rubrica = rubricaValida(b.rubrica);
      if (!rubrica) return json({ ok: false, message: "Faça a rubrica na tela para concluir." }, 400);
      const r = db.query(`INSERT INTO joice_pacientes
        (nome,cpf,whatsapp,email,endereco,nascimento,sexo,queixa,observacoes,contrato,assinatura,rubrica,assinado_em,valor,vencimento,pago,criado_em)
        VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,0,?)`).run(
        nome, cpf, whatsapp, s(b.email, 160), s(b.endereco, 400), s(b.nascimento, 20), sexo,
        s(b.queixa, 600), s(b.observacoes, 1000), assinatura, rubrica, now(), "", "", now());
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    // Login
    if (path === "/api/joice/login" && req.method === "POST") {
      const ip = clientIp(req);
      const bloqueado = loginBloqueadoMin(ip);
      if (bloqueado)
        return json({ ok: false, message: `Muitas tentativas incorretas. Por segurança, o login foi bloqueado por ${bloqueado} minuto${bloqueado > 1 ? "s" : ""}. Tente de novo depois — o bloqueio expira sozinho.` }, 429);
      const b: any = await req.json().catch(() => ({}));
      const hashPainel = await senhaHash();
      const ok = !!hashPainel && await Bun.password.verify(s(b.senha, 200), hashPainel).catch(() => false);
      if (!ok) { registrarFalhaLogin(ip); return json({ ok: false, message: "Senha incorreta." }, 401); }
      db.query("DELETE FROM joice_config WHERE chave=?").run("login_tentativas:" + ip);
      db.query("DELETE FROM joice_sessoes WHERE expira_em<=?").run(now());
      const token = randomBytes(32).toString("hex");
      const desc = descricaoAparelho(req);
      db.query("INSERT INTO joice_sessoes (token_hash, expira_em, criado_em, nome, descricao, ultimo_acesso) VALUES (?,?,?,?,?,?)")
        .run(tokenHash(token), now() + 7 * 864e5, now(), desc, desc, now());
      return json({ ok: true, token });
    }
    const mComp = /^\/api\/joice\/compartilhado\/([a-f0-9]{32,})$/.exec(path);
    if (mComp && req.method === "GET") {
      const comp = (db.query("SELECT * FROM joice_compartilhamentos WHERE token=? AND revogado=0").get(tokenHash(mComp[1])) as any)
        || (db.query("SELECT * FROM joice_compartilhamentos WHERE token=? AND revogado=0").get(mComp[1]) as any);
      if (!comp || (comp.expira_em && comp.expira_em < now()))
        return json({ ok: false, message: `Este link não está mais válido. Peça um novo para ${perfilJoice().nome_profissional.split(" ").slice(0, 2).join(" ")}.` }, 404);
      const pac = db.query("SELECT nome FROM joice_pacientes WHERE id=?").get(comp.paciente_id) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const regs = (db.query("SELECT * FROM joice_evolucao WHERE paciente_id=? AND visivel=1 ORDER BY data, id")
        .all(comp.paciente_id) as any[]).map((e) => ({
          data: e.data, dor: e.dor, observacoes: e.observacoes, conduta: e.conduta,
          proximos: e.proximos, fotos: e.fotos_visiveis ? JSON.parse(e.fotos || "[]") : [],
        }));
      return json({ ok: true, nome: pac.nome, evolucao: regs });
    }
    // Contrato para assinar: paciente cadastrada manualmente recebe
    // link pessoal, confere os dados ja preenchidos, aceita o termo,
    // assina e rubrica. Cai na MESMA paciente, sem duplicar e sem
    // mexer em agenda, plano, valor ou vencimento.
    const mContrato = /^\/api\/joice\/contrato\/([a-f0-9]{32,})$/.exec(path);
    if (mContrato && (req.method === "GET" || req.method === "POST")) {
      const link = db.query(
        "SELECT * FROM joice_contrato_links WHERE token_hash=? AND revogado=0 AND usado_em IS NULL")
        .get(tokenHash(mContrato[1])) as any;
      if (!link || link.expira_em < now())
        return json({ ok: false, message: `Este link não está mais válido. Peça um novo para ${perfilJoice().nome_profissional.split(" ").slice(0, 2).join(" ")}.` }, 404);
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(link.paciente_id) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      if (pac.contrato)
        return json({ ok: false, message: "Este contrato já foi assinado. Obrigada!" }, 409);
      if (req.method === "GET") {
        return json({ ok: true, expira_em: link.expira_em, paciente: {
          nome: pac.nome, cpf: pac.cpf, whatsapp: pac.whatsapp, email: pac.email,
          endereco: pac.endereco, nascimento: pac.nascimento, sexo: pac.sexo || "",
          queixa: pac.queixa, observacoes: pac.observacoes } });
      }
      const b: any = await req.json().catch(() => ({}));
      if (s(b.site, 100)) return json({ ok: true });
      const nome = s(b.nome, 160) || pac.nome;
      const cpf = s(b.cpf, 20) || pac.cpf;
      const whatsapp = s(b.whatsapp, 30) || pac.whatsapp;
      if (nome.split(/\s+/).length < 2) return json({ ok: false, message: "Informe o nome completo." }, 400);
      if (!cpfValido(cpf)) return json({ ok: false, message: "CPF inválido. Confira os números." }, 400);
      if (whatsapp.replace(/\D/g, "").length < 10) return json({ ok: false, message: "Informe o WhatsApp com DDD." }, 400);
      if (!b.aceite) return json({ ok: false, message: "É preciso aceitar o termo de contrato." }, 400);
      if (cpfJaCadastrado(db, cpf, pac.id))
        return json({ ok: false, message: "Este CPF já está em outro cadastro. Fale com a profissional." }, 409);
      const assinatura = s(b.assinatura, 160);
      if (normalizarNome(assinatura) !== normalizarNome(nome))
        return json({ ok: false, message: `A assinatura deve ser o seu nome completo, igual ao cadastro: ${nome}.` }, 400);
      const rubrica = rubricaValida(b.rubrica);
      if (!rubrica) return json({ ok: false, message: "Faça a rubrica na tela para concluir." }, 400);
      // So dados pessoais conferidos/corrigidos + assinatura. Agenda,
      // plano, modalidade, valor, vencimento e pago ficam intactos.
      const updContrato = db.query(`UPDATE joice_pacientes SET nome=?,cpf=?,whatsapp=?,email=?,endereco=?,
        nascimento=?,sexo=?,queixa=?,observacoes=?,contrato=1,assinatura=?,rubrica=?,assinado_em=?
        WHERE id=? AND contrato=0`).run(
        nome, cpf, whatsapp, s(b.email, 160) || pac.email, s(b.endereco, 400) || pac.endereco,
        s(b.nascimento, 20) || pac.nascimento, sexoValido(b.sexo) || pac.sexo || "", s(b.queixa, 600) || pac.queixa,
        b.observacoes === undefined ? pac.observacoes : s(b.observacoes, 1000),
        assinatura, rubrica, now(), pac.id);
      if (!updContrato.changes)
        return json({ ok: false, message: "Este contrato já foi assinado. Obrigada!" }, 409);
      db.query("UPDATE joice_contrato_links SET usado_em=? WHERE id=?").run(now(), link.id);
      db.query("UPDATE joice_contrato_links SET revogado=1 WHERE paciente_id=? AND id!=?")
        .run(pac.id, link.id);
      return json({ ok: true, id: pac.id });
    }

    // --- Area da Paciente: login proprio (CPF + senha) --------------
    if (path === "/api/joice/paciente/login" && req.method === "POST") {
      const ip = clientIp(req);
      const bloqueado = loginBloqueadoMin("pac:" + ip);
      if (bloqueado) return json({ ok: false, message: `Muitas tentativas. Aguarde ${bloqueado} minuto(s).` }, 429);
      const b: any = await req.json().catch(() => ({}));
      const cpf = s(b.cpf, 20).replace(/\D/g, "");
      const pac = (db.query("SELECT * FROM joice_pacientes").all() as any[])
        .find((x) => String(x.cpf || "").replace(/\D/g, "") === cpf && cpf.length === 11);
      const acesso = pac ? db.query("SELECT * FROM joice_paciente_acesso WHERE paciente_id=?").get(pac.id) as any : null;
      const ok = !!(acesso?.senha_hash && await Bun.password.verify(s(b.senha, 200), acesso.senha_hash).catch(() => false));
      if (!ok) { registrarFalhaLogin("pac:" + ip); return json({ ok: false, message: "CPF ou senha incorretos. Se ainda não tem acesso, peça para a profissional ativar o seu login." }, 401); }
      if (!acesso.ativo)
        return json({ ok: false, desativado: true, motivo: acesso.motivo || "",
          message: acesso.motivo === "contrato_encerrado"
            ? "Seu acesso foi desativado porque o contrato foi encerrado. Fale com a profissional se precisar."
            : "Seu acesso está desativado por falta de pagamento. Regularize com a profissional para voltar a entrar." }, 403);
      db.query("DELETE FROM joice_config WHERE chave=?").run("login_tentativas:pac:" + ip);
      db.query("DELETE FROM joice_paciente_sessoes WHERE expira_em<=?").run(now());
      const token = randomBytes(32).toString("hex");
      db.query("INSERT INTO joice_paciente_sessoes (paciente_id, token_hash, expira_em, criado_em) VALUES (?,?,?,?)")
        .run(pac.id, tokenHash(token), now() + 30 * 864e5, now());
      return json({ ok: true, token, nome: pac.nome });
    }
    if (path.startsWith("/api/joice/paciente/")) {
      const pac = pacienteAutenticada(req);
      if (!pac) return json({ ok: false, message: "Entre com seu CPF e senha. Se o acesso foi desativado, fale com a profissional." }, 401);
      if (path === "/api/joice/paciente/me" && req.method === "GET") {
        const perfil = perfilJoice();
        const agenda = db.query("SELECT id,data,hora,duracao,tipo,status,justificada,reposicao,modalidade FROM joice_agenda WHERE paciente_id=? ORDER BY data,hora").all(pac.id);
        const evolucao = (db.query("SELECT * FROM joice_evolucao WHERE paciente_id=? AND visivel=1 ORDER BY data,id").all(pac.id) as any[])
          .map((e) => { let d: any = {}; try { d = JSON.parse(e.dados || "{}"); } catch {}
            return { data: e.data, dor: e.dor, observacoes: e.observacoes, conduta: e.conduta,
              proximos: e.proximos, orientacoes: d.orientacoes_casa || e.proximos || "",
              fotos: e.fotos_visiveis ? JSON.parse(e.fotos || "[]") : [] }; });
        const avaliacoes = (db.query("SELECT data,tipo,dados FROM joice_avaliacoes WHERE paciente_id=? ORDER BY data,id").all(pac.id) as any[])
          .map((a) => { let d: any = {}; try { d = JSON.parse(a.dados || "{}"); } catch {}
            return { data: a.data, tipo: a.tipo, dor: d.dor_intensidade ?? d.dor ?? null,
              fotos: { anterior: d.postural_anterior_foto || "", lateral: d.postural_lateral_foto || "", lateral_direita: d.postural_lateral_direita_foto || d.postural_lateral_foto || "", lateral_esquerda: d.postural_lateral_esquerda_foto || "", posterior: d.postural_posterior_foto || "" },
              pontos: { anterior: d.postural_anterior_pontos || "[]", lateral_direita: d.postural_lateral_direita_pontos || "[]", lateral_esquerda: d.postural_lateral_esquerda_pontos || "[]", posterior: d.postural_posterior_pontos || "[]" } }; });
        const fotosPosturais = db.query("SELECT data,anterior,lateral,lateral_direita,lateral_esquerda,posterior,pontos,observacao FROM joice_fotos_posturais WHERE paciente_id=? ORDER BY data,id").all(pac.id);
        const pagamentos = db.query("SELECT valor_centavos,data FROM joice_pagamentos WHERE paciente_id=? ORDER BY data DESC,id DESC").all(pac.id);
        const ocorrencias = db.query("SELECT data,aula,ocorrencia,justificativa,direito,status FROM joice_controle_aulas WHERE paciente_id=? ORDER BY data,id").all(pac.id);
        const exercicios_casa = listarExerciciosCasa(pac.id);
        return json({ ok: true,
          profissional: { nome: perfil.nome_profissional, crefito: perfil.crefito, logo: perfil.logo,
            cor_principal: perfil.cor_principal, cor_destaque: perfil.cor_destaque, cor_fundo: perfil.cor_fundo, whatsapp: perfil.whatsapp_profissional },
          paciente: { nome: pac.nome, sexo: pac.sexo || "", plano: pac.plano || "", modalidade: pac.modalidade || "",
            valor: pac.valor || "", vencimento: pac.vencimento || "", dia_vencimento: pac.dia_vencimento || 0,
            pago: !!pac.pago, forma_pagamento: pac.forma_pagamento || "", contrato: !!pac.contrato,
            foto_perfil: pac.foto_perfil || "",
            assinado_em: pac.assinado_em || null },
          agenda, evolucao, avaliacoes, fotos_posturais: fotosPosturais, pagamentos, ocorrencias, exercicios_casa });
      }
      if (path === "/api/joice/paciente/foto" && req.method === "POST") {
        const b: any = await req.json().catch(() => ({}));
        const foto = fotoPerfilValida(b.foto);
        if (foto === null) return json({ ok: false, message: "Foto inválida. Escolha uma imagem JPG, PNG ou WebP." }, 400);
        db.query("UPDATE joice_pacientes SET foto_perfil=? WHERE id=?").run(foto, pac.id);
        return json({ ok: true, foto_perfil: foto });
      }
      const mAgPac = /^\/api\/joice\/paciente\/agenda\/(\d+)$/.exec(path);
      if (mAgPac && req.method === "POST") {
        const b: any = await req.json().catch(() => ({}));
        const ag = db.query("SELECT * FROM joice_agenda WHERE id=? AND paciente_id=?").get(Number(mAgPac[1]), pac.id) as any;
        if (!ag) return json({ ok: false, message: "Aula não encontrada." }, 404);
        if (!["agendado", "confirmado"].includes(ag.status))
          return json({ ok: false, message: "Esta aula não está mais aguardando confirmação." }, 400);
        const agoraBR = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
        if (`${ag.data} ${ag.hora}` < agoraBR.slice(0, 16))
          return json({ ok: false, message: "Esta aula já passou." }, 400);
        if (b.acao === "confirmar")
          db.query("UPDATE joice_agenda SET status='confirmado' WHERE id=?").run(ag.id);
        else if (b.acao === "avisar_falta") {
          try { db.query("ALTER TABLE joice_agenda ADD COLUMN motivo_falta TEXT DEFAULT ''").run(); } catch {}
          db.query("UPDATE joice_agenda SET status='falta', motivo_falta=? WHERE id=?")
            .run(s(b.motivo, 500), ag.id);
        }
        else return json({ ok: false, message: "Ação inválida." }, 400);
        return json({ ok: true });
      }
      if (path === "/api/joice/paciente/contrato.pdf" && req.method === "GET") {
        if (!pac.contrato) return json({ ok: false, message: "Contrato ainda não assinado." }, 400);
        const pdf = await contratoPdf(pac);
        return new Response(pdf, { headers: { "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Contrato.pdf"`, ...JOICE_SECURITY_HEADERS } });
      }
      return json({ ok: false, message: "Não encontrado." }, 404);
    }
    // Video do exercicio para casa: link assinado (painel e Area da
    // Paciente), com Range para tocar progressivamente no celular.
    const mVideoCasa = /^\/api\/joice\/exercicio-video\/(\d+)$/.exec(path);
    if (mVideoCasa && req.method === "GET") {
      const ex = db.query("SELECT * FROM joice_exercicios_casa WHERE id=?")
        .get(Number(mVideoCasa[1])) as any;
      const [expStr, sig] = (url.searchParams.get("t") || "").split(".");
      const exp = Number(expStr);
      const esperado = createHmac("sha256", segredoVideo())
        .update(`${mVideoCasa[1]}.${ex?.paciente_id}.${exp}`).digest("hex").slice(0, 40);
      const sigOk = !!sig && sig.length === esperado.length &&
        timingSafeEqual(Buffer.from(sig), Buffer.from(esperado));
      const acessoVideo = ex ? db.query("SELECT ativo FROM joice_paciente_acesso WHERE paciente_id=?").get(ex.paciente_id) as any : null;
      if (!ex || !ex.video_dados || !exp || exp < now() || !sigOk || (acessoVideo && !acessoVideo.ativo))
        return json({ ok: false, message: "Vídeo não encontrado ou link vencido. Atualize a página." }, 404);
      const dados = Buffer.from(ex.video_dados as Uint8Array);
      const headers: Record<string, string> = {
        "Content-Type": ex.video_tipo || "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Disposition": `inline; filename="exercicio-${ex.id}"`,
        ...JOICE_SECURITY_HEADERS, "Cache-Control": "private, max-age=3600",
      };
      const range = req.headers.get("range");
      const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
      if (m) {
        const inicio = m[1] ? Number(m[1]) : 0;
        const fim = m[2] ? Math.min(Number(m[2]), dados.length - 1) : dados.length - 1;
        if (inicio < dados.length && inicio <= fim) {
          headers["Content-Range"] = `bytes ${inicio}-${fim}/${dados.length}`;
          headers["Content-Length"] = String(fim - inicio + 1);
          return new Response(dados.subarray(inicio, fim + 1), { status: 206, headers });
        }
      }
      headers["Content-Length"] = String(dados.length);
      return new Response(dados, { headers });
    }
    if (!autenticada(req)) return json({ ok: false, message: "Entre com a senha do painel." }, 401);

    if (path === "/api/joice/senha" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      if (s(b.nova, 200).length < 6) return json({ ok: false, message: "A nova senha precisa de pelo menos 6 caracteres." }, 400);
      const hash = await Bun.password.hash(s(b.nova, 200), { algorithm: "bcrypt", cost: 10 });
      db.query("INSERT OR REPLACE INTO joice_config (chave, valor) VALUES ('senha_hash', ?)").run(hash);
      const atual = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
      db.query("DELETE FROM joice_sessoes WHERE token_hash!=?").run(tokenHash(atual));
      return json({ ok: true });
    }
    // Aparelhos conectados: lista, renomear e desconectar.
    if (path === "/api/joice/aparelhos" && req.method === "GET") {
      db.query("DELETE FROM joice_sessoes WHERE expira_em<=?").run(now());
      const atual = sessaoAtual(req);
      const rows = db.query(
        "SELECT id, nome, descricao, criado_em, ultimo_acesso, expira_em FROM joice_sessoes ORDER BY ultimo_acesso DESC, criado_em DESC").all() as any[];
      return json({ ok: true, aparelhos: rows.map((r) => ({ ...r, atual: !!atual && r.id === atual.id })) });
    }
    const mAparelho = /^\/api\/joice\/aparelhos\/(\d+)$/.exec(path);
    if (mAparelho && req.method === "PUT") {
      const b: any = await req.json().catch(() => ({}));
      const nome = s(b.nome, 60).trim();
      if (!nome) return json({ ok: false, message: "Escreva um nome para o aparelho." }, 400);
      const r = db.query("UPDATE joice_sessoes SET nome=? WHERE id=?").run(nome, Number(mAparelho[1]));
      if (!r.changes) return json({ ok: false, message: "Aparelho não encontrado." }, 404);
      return json({ ok: true });
    }
    if (mAparelho && req.method === "DELETE") {
      const atual = sessaoAtual(req);
      if (atual && Number(mAparelho[1]) === atual.id)
        return json({ ok: false, message: "Este é o aparelho que você está usando agora. Para sair dele, toque em Sair." }, 400);
      const r = db.query("DELETE FROM joice_sessoes WHERE id=?").run(Number(mAparelho[1]));
      if (!r.changes) return json({ ok: false, message: "Aparelho não encontrado." }, 404);
      return json({ ok: true });
    }
    if (path === "/api/joice/configuracoes" && req.method === "GET") {
      return json({ ok: true, ...perfilJoice() });
    }
    if (path === "/api/joice/configuracoes" && req.method === "PUT") {
      const b: any = await req.json().catch(() => ({}));
      if (b.rubrica !== undefined) {
        const rubBruta = typeof b.rubrica === "string" ? b.rubrica.trim() : "";
        const rub = rubBruta ? rubricaValida(rubBruta) : "";
        if (rub === null)
          return json({ ok: false, message: "Rubrica inválida. Desenhe de novo." }, 400);
        configSet("perfil_rubrica", rub);
      }
      if (b.crefito !== undefined) configSet("perfil_crefito", s(b.crefito, 60));
      if (b.whatsapp_profissional !== undefined) {
        const w = String(b.whatsapp_profissional ?? "").replace(/\D/g, "");
        if (w && (w.length < 10 || w.length > 13))
          return json({ ok: false, message: "WhatsApp da profissional inválido. Informe DDD + número." }, 400);
        configSet("perfil_whatsapp", w);
      }
      if (b.nome_profissional !== undefined) {
        const nome = s(b.nome_profissional, 160).trim();
        if (nome.split(/\s+/).length < 2) return json({ ok: false, message: "Informe o nome completo da profissional." }, 400);
        configSet("perfil_nome", nome);
      }
      if (b.cidade !== undefined) configSet("perfil_cidade", s(b.cidade, 120).trim());
      for (const [campo, chave] of [["logo", "perfil_logo"], ["timbrado_relatorio", "perfil_timbrado_relatorio"]] as const) {
        if (b[campo] !== undefined) {
          const img = imagemPerfilValida(b[campo]);
          if (img === null) return json({ ok: false, message: "Imagem inválida. Escolha um arquivo JPG, PNG ou WebP." }, 400);
          configSet(chave, img);
        }
      }
      if (b.mensagem_cobranca !== undefined) configSet("perfil_msg_cobranca", s(b.mensagem_cobranca, 1000).trim());
      if (b.mensagem_lembrete !== undefined) configSet("perfil_msg_lembrete", s(b.mensagem_lembrete, 1000).trim());
      if (b.mensagem_aniversario !== undefined) configSet("perfil_msg_aniversario", s(b.mensagem_aniversario, 1000).trim());
      for (const [campo, chave] of [["cor_principal", "perfil_cor_principal"], ["cor_destaque", "perfil_cor_destaque"], ["cor_barra", "perfil_cor_barra"], ["cor_fundo", "perfil_cor_fundo"], ["cor_borda", "perfil_cor_borda"]] as const) {
        if (b[campo] !== undefined) {
          const cor = corValida(b[campo]);
          if (cor === null) return json({ ok: false, message: "Cor inválida. Escolha de novo na paleta." }, 400);
          configSet(chave, cor);
        }
      }
      if (b.bordas_ativas !== undefined) configSet("perfil_bordas_ativas", b.bordas_ativas ? "1" : "0");
      return json({ ok: true, ...perfilJoice() });
    }
    if (path === "/api/joice/pacientes" && req.method === "GET") {
      // Lista sem a rubrica (imagem pesada): ela vem ao abrir a paciente.
      const rows = (db.query("SELECT * FROM joice_pacientes ORDER BY criado_em DESC").all() as any[])
        .map((r) => ({ ...r, rubrica: "", tem_rubrica: r.rubrica ? 1 : 0 }));
      return json({ ok: true, pacientes: rows });
    }
    const mRub = /^\/api\/joice\/pacientes\/(\d+)\/rubrica$/.exec(path);
    if (mRub && req.method === "GET") {
      const r = db.query("SELECT rubrica FROM joice_pacientes WHERE id=?").get(Number(mRub[1])) as any;
      if (!r) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      return json({ ok: true, rubrica: r.rubrica || "" });
    }
    if (path === "/api/joice/pacientes" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      if (!s(b.nome)) return json({ ok: false, message: "Informe o nome." }, 400);
      if (s(b.cpf, 20) && cpfJaCadastrado(db, s(b.cpf, 20)))
        return json({ ok: false, message: "Já existe paciente com este CPF. Abra a ficha dela em vez de cadastrar de novo." }, 409);
      const vp = validarPlano(b);
      if (vp.erro) return json({ ok: false, message: vp.erro }, 400);
      const diaV = diaVencimentoDe(b, null);
      if (b.pago && (valorCentavos(b.valor) <= 0 || !diaV))
        return json({ ok: false, message: "Para marcar como pago, informe o valor e o dia do vencimento." }, 400);
      let venc = diaV ? proximaDataDia(diaV, hojeBR()) : s(b.vencimento, 20);
      if (b.pago && venc) { venc = somarMeses(venc, cicloMeses(vp.plano), diaV || Number(venc.slice(8, 10))); }
      const r = db.query(`INSERT INTO joice_pacientes
        (nome,cpf,whatsapp,email,endereco,nascimento,sexo,queixa,observacoes,contrato,assinatura,rubrica,assinado_em,valor,vencimento,pago,criado_em,plano,modalidade,forma_pagamento,dia_vencimento)
        VALUES (?,?,?,?,?,?,?,?,?,0,'','',NULL,?,?,?,?,?,?,?,?)`).run(
        s(b.nome, 160), s(b.cpf, 20), s(b.whatsapp, 30), s(b.email, 160), s(b.endereco, 400),
        s(b.nascimento, 20), sexoValido(b.sexo), s(b.queixa, 600), s(b.observacoes, 1000),
        s(b.valor, 30), venc, b.pago ? 1 : 0, now(), vp.plano, vp.modalidade, vp.forma, diaV);
      if (b.pago) {
        db.query("UPDATE joice_pacientes SET pago_em=? WHERE id=?")
          .run(hojeBR(), Number(r.lastInsertRowid));
        if (valorCentavos(b.valor) > 0)
          db.query("INSERT INTO joice_pagamentos (paciente_id, valor_centavos, data, criado_em) VALUES (?,?,?,?)")
            .run(Number(r.lastInsertRowid), valorCentavos(b.valor), hojeBR(), now());
      }
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    const mFotoPac = /^\/api\/joice\/pacientes\/(\d+)\/foto$/.exec(path);
    if (mFotoPac && req.method === "POST") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mFotoPac[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const foto = fotoPerfilValida(b.foto);
      if (foto === null) return json({ ok: false, message: "Foto inválida. Escolha uma imagem JPG, PNG ou WebP." }, 400);
      db.query("UPDATE joice_pacientes SET foto_perfil=? WHERE id=?").run(foto, pac.id);
      return json({ ok: true, foto_perfil: foto });
    }
    const mContratoLink = /^\/api\/joice\/pacientes\/(\d+)\/contrato-link$/.exec(path);
    if (mContratoLink && req.method === "POST") {
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?")
        .get(Number(mContratoLink[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      if (pac.contrato)
        return json({ ok: false, message: "Esta paciente já assinou o contrato." }, 409);
      // Gerar outro link revoga o anterior ainda nao usado.
      db.query("UPDATE joice_contrato_links SET revogado=1 WHERE paciente_id=? AND usado_em IS NULL")
        .run(pac.id);
      const token = randomBytes(24).toString("hex");
      const expira = now() + 30 * 864e5;
      db.query(`INSERT INTO joice_contrato_links
        (paciente_id, token_hash, expira_em, criado_em) VALUES (?,?,?,?)`)
        .run(pac.id, tokenHash(token), expira, now());
      return json({ ok: true, token, expira_em: expira });
    }

    const mAcesso = /^\/api\/joice\/pacientes\/(\d+)\/acesso$/.exec(path);
    if (mAcesso && req.method === "GET") {
      const a = db.query("SELECT ativo,motivo,senha_hash,atualizado_em FROM joice_paciente_acesso WHERE paciente_id=?")
        .get(Number(mAcesso[1])) as any;
      return json({ ok: true, acesso: a ? { tem_login: !!a.senha_hash, ativo: !!a.ativo, motivo: a.motivo || "" }
        : { tem_login: false, ativo: false, motivo: "" } });
    }
    if (mAcesso && req.method === "POST") {
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(Number(mAcesso[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const atual = db.query("SELECT * FROM joice_paciente_acesso WHERE paciente_id=?").get(pac.id) as any;
      if (b.acao === "criar" || b.acao === "redefinir_senha") {
        if (!cpfValido(String(pac.cpf || "")))
          return json({ ok: false, message: "Cadastre um CPF válido da paciente antes de criar o login (o CPF é o usuário dela)." }, 400);
        let senha = s(b.senha, 200);
        if (!senha) senha = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
        if (senha.length < 6) return json({ ok: false, message: "A senha precisa de pelo menos 6 caracteres." }, 400);
        const hash = await Bun.password.hash(senha, { algorithm: "bcrypt", cost: 10 });
        db.query(`INSERT INTO joice_paciente_acesso (paciente_id,senha_hash,ativo,motivo,atualizado_em)
          VALUES (?,?,1,'',?) ON CONFLICT(paciente_id) DO UPDATE SET senha_hash=excluded.senha_hash,ativo=1,motivo='',atualizado_em=excluded.atualizado_em`)
          .run(pac.id, hash, now());
        db.query("DELETE FROM joice_paciente_sessoes WHERE paciente_id=?").run(pac.id);
        return json({ ok: true, senha_temporaria: senha, login: String(pac.cpf).replace(/\D/g, "") });
      }
      if (b.acao === "desativar") {
        if (!atual?.senha_hash) return json({ ok: false, message: "Esta paciente ainda não tem login criado." }, 400);
        const motivo = b.motivo === "contrato_encerrado" ? "contrato_encerrado" : "falta_pagamento";
        db.query("UPDATE joice_paciente_acesso SET ativo=0,motivo=?,atualizado_em=? WHERE paciente_id=?")
          .run(motivo, now(), pac.id);
        db.query("DELETE FROM joice_paciente_sessoes WHERE paciente_id=?").run(pac.id);
        return json({ ok: true, ativo: false, motivo });
      }
      if (b.acao === "ativar") {
        if (!atual?.senha_hash) return json({ ok: false, message: "Crie o login primeiro." }, 400);
        db.query("UPDATE joice_paciente_acesso SET ativo=1,motivo='',atualizado_em=? WHERE paciente_id=?")
          .run(now(), pac.id);
        return json({ ok: true, ativo: true });
      }
      return json({ ok: false, message: "Ação inválida." }, 400);
    }
    const mPdf = /^\/api\/joice\/pacientes\/(\d+)\/contrato\.pdf$/.exec(path);
    if (mPdf && req.method === "GET") {
      const p = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(Number(mPdf[1])) as any;
      if (!p) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      if (!p.contrato) return json({ ok: false, message: "Esta paciente ainda não assinou o contrato pelo cadastro." }, 400);
      const pdf = await contratoPdf(p);
      const nomeArquivo = `Contrato - ${p.nome}.pdf`;
      const ascii = nomeArquivo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w .()-]/g, "");
      return new Response(pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nomeArquivo)}`,
          ...JOICE_SECURITY_HEADERS,
        },
      });
    }
    const mPac = /^\/api\/joice\/pacientes\/(\d+)$/.exec(path);
    if (mPac && req.method === "PUT") {
      const b: any = await req.json().catch(() => ({}));
      const atual = db.query("SELECT * FROM joice_pacientes WHERE id=?")
        .get(Number(mPac[1])) as any;
      if (!atual) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const vp = validarPlano(b, atual);
      if (vp.erro) return json({ ok: false, message: vp.erro }, 400);
      const hoje = hojeBR();
      const diaV = diaVencimentoDe(b, atual);
      const valor = b.valor === undefined ? atual.valor : s(b.valor, 30);
      let venc = atual.vencimento || "";
      const diaMudou = diaV && diaV !== Number(atual.dia_vencimento || 0);
      if (diaV && (diaMudou || !venc)) {
        /* Quem ja pagou mantem o fim do ciclo pago: so troca o dia
           dentro do mesmo mes de vencimento, sem antecipar a virada. */
        venc = atual.pago && venc ? somarMeses(venc, 0, diaV) : proximaDataDia(diaV, hoje);
        if (atual.pago && venc <= hoje) venc = somarMeses(venc, cicloMeses(vp.plano), diaV);
      }
      if (!diaV && b.vencimento !== undefined) venc = s(b.vencimento, 20);
      if (b.cpf !== undefined && s(b.cpf, 20) && cpfJaCadastrado(db, s(b.cpf, 20), atual.id))
        return json({ ok: false, message: "Já existe outra paciente com este CPF." }, 409);
      const pagoNovo = b.pago === undefined ? !!atual.pago : !!b.pago;
      if (pagoNovo && !atual.pago && (valorCentavos(valor) <= 0 || !diaV))
        return json({ ok: false, message: "Para marcar o pagamento, informe antes o valor e o dia do vencimento no plano." }, 400);
      let pagoEm = atual.pago_em || "";
      if (pagoNovo && !atual.pago) {
        // Marcou paga: entra no historico e o proximo vencimento pula
        // um ciclo (mes/trimestre/semestre) a partir do vencimento atual.
        pagoEm = hoje;
        if (valorCentavos(valor) > 0)
          db.query("INSERT INTO joice_pagamentos (paciente_id, valor_centavos, data, criado_em) VALUES (?,?,?,?)")
            .run(Number(mPac[1]), valorCentavos(valor), hoje, now());
        if (diaV) {
          venc = somarMeses(venc || proximaDataDia(diaV, hoje), cicloMeses(vp.plano), diaV);
          while (venc <= hoje) venc = somarMeses(venc, cicloMeses(vp.plano), diaV);
        }
      } else if (!pagoNovo && atual.pago && b.pago !== undefined) {
        // Voltar para pendente na mao e correcao: tira o ultimo
        // pagamento do historico. A virada automatica nao passa aqui.
        /* So apaga o pagamento desta marcacao (mesma data e valor);
           pagamento de ciclo anterior fica nas Financas. */
        const destaMarcacao = db.query(
          "SELECT id FROM joice_pagamentos WHERE paciente_id=? AND data=? AND valor_centavos=? ORDER BY id DESC")
          .get(Number(mPac[1]), atual.pago_em || "", valorCentavos(atual.valor)) as any;
        if (destaMarcacao) db.query("DELETE FROM joice_pagamentos WHERE id=?").run(destaMarcacao.id);
        pagoEm = "";
        /* Vencimento volta ao ciclo que estava pago, nao pula para o
           mes que vem escondendo o atraso. */
        if (diaV) venc = venc ? somarMeses(venc, -cicloMeses(vp.plano), diaV) : proximaDataDia(diaV, hoje);
      }
      db.query(`UPDATE joice_pacientes SET nome=?,cpf=?,whatsapp=?,email=?,endereco=?,
        nascimento=?,sexo=?,queixa=?,observacoes=?,valor=?,vencimento=?,pago=?,pago_em=?,
        plano=?,modalidade=?,forma_pagamento=?,dia_vencimento=? WHERE id=?`).run(
        s(b.nome, 160) || atual.nome,
        b.cpf === undefined ? atual.cpf : s(b.cpf, 20),
        b.whatsapp === undefined ? atual.whatsapp : s(b.whatsapp, 30),
        b.email === undefined ? atual.email : s(b.email, 160),
        b.endereco === undefined ? atual.endereco : s(b.endereco, 400),
        b.nascimento === undefined ? atual.nascimento : s(b.nascimento, 20),
        b.sexo === undefined ? (atual.sexo || "") : sexoValido(b.sexo),
        b.queixa === undefined ? atual.queixa : s(b.queixa, 600),
        b.observacoes === undefined ? atual.observacoes : s(b.observacoes, 1000),
        valor, venc, pagoNovo ? 1 : 0, pagoEm,
        vp.plano, vp.modalidade, vp.forma, diaV, Number(mPac[1]));
      return json({ ok: true, vencimento: venc, dia_vencimento: diaV });
    }
    if (mPac && req.method === "DELETE") {
      // Apagar a paciente apaga junto agenda, evolucao e links dela:
      // nada de dado orfao sobrando no painel (inspecao 14/12/2026).
      const pid = Number(mPac[1]);
      db.query("DELETE FROM joice_agenda WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_evolucao WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_avaliacoes WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_fotos_posturais WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_exercicios_casa WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_relatorios WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_controle_aulas WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_controle_obs WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_compartilhamentos WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_pagamentos WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_contrato_links WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_paciente_sessoes WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_paciente_acesso WHERE paciente_id=?").run(pid);
      db.query("DELETE FROM joice_pacientes WHERE id=?").run(pid);
      return json({ ok: true });
    }
    const mPlanoAulas = /^\/api\/joice\/pacientes\/(\d+)\/plano-aulas$/.exec(path);
    if (mPlanoAulas && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(Number(mPlanoAulas[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const meses = ({ Mensal: 1, Trimestral: 3, Semestral: 6 } as any)[s(b.plano, 30)];
      const dias: number[] = Array.isArray(b.dias) ? [...new Set<number>(b.dias.map(Number).filter((d: number) => d >= 0 && d <= 6))] : [];
      const hora = s(b.hora, 10);
      // Horario por dia da semana (14/12/2026): {1:"09:00",3:"14:00"}.
      const horarios: Record<string, string> = {};
      if (b.horarios && typeof b.horarios === "object")
        for (const d of dias) if (/^\d{2}:\d{2}$/.test(s(b.horarios[d], 10))) horarios[d] = s(b.horarios[d], 10);
      if (!meses) return json({ ok: false, message: "Selecione o plano: Mensal, Trimestral ou Semestral." }, 400);
      if (!dias.length || (!hora && !Object.keys(horarios).length))
        return json({ ok: false, message: "Escolha os dias da semana e o horário de cada dia." }, 400);
      const dur = Math.max(15, Math.min(480, Number(b.duracao) || 50));
      const inicioTxt = dataRealValida(s(b.inicio, 20)) ? s(b.inicio, 20) : hojeBR();
      if (inicioTxt < hojeBR())
        return json({ ok: false, message: "A data de início das aulas não pode ser no passado." }, 400);
      if (hora && !horaValida(hora)) return json({ ok: false, message: "Horário inválido." }, 400);
      for (const h of Object.values(horarios)) if (!horaValida(h)) return json({ ok: false, message: "Horário inválido." }, 400);
      const inicio = new Date(inicioTxt + "T12:00:00Z");
      const fimTxt = somarMeses(inicioTxt, meses, Number(inicioTxt.slice(8, 10)));
      const fim = new Date(fimTxt + "T12:00:00Z");
      let criadas = 0; const conflitos: string[] = [];
      for (let d = new Date(inicio); d < fim; d.setUTCDate(d.getUTCDate() + 1)) {
        if (!dias.includes(d.getUTCDay())) continue;
        const horaDia = horarios[d.getUTCDay()] || hora;
        if (!horaDia) continue;
        const data = d.toISOString().slice(0, 10);
        const jaTem = db.query("SELECT id FROM joice_agenda WHERE paciente_id=? AND data=? AND hora=? AND status!='cancelado'").get(pac.id, data, horaDia) as any;
        if (jaTem) continue; // salvar o plano de novo nao duplica a aula
        // Recesso do contrato: Natal e Ano Novo nao ganham aula nova.
        if (data.slice(5) === "12-25" || data.slice(5) === "01-01") {
          conflitos.push(`${data} (feriado, sem aula)`); continue;
        }
        const bloq = db.query("SELECT * FROM joice_bloqueios WHERE inicio<=? AND fim>=?").get(data, data) as any;
        if (bloq) { conflitos.push(`${data} (dia bloqueado)`); continue; }
        const ini = minutos(horaDia), f = ini + dur;
        const modalidadeAula = modalidadeValida(b.modalidade) || pac.modalidade || "";
        const trava = travaCapacidade(db, data, ini, f, modalidadeAula, pac.id);
        if (trava) { conflitos.push(`${data} ${horaDia} (${trava})`); continue; }
        db.query(`INSERT INTO joice_agenda (paciente_id,nome,whatsapp,data,hora,duracao,tipo,status,criado_em,modalidade)
          VALUES (?,?,?,?,?,?,?,'agendado',?,?)`)
          .run(pac.id, pac.nome, pac.whatsapp || "", data, horaDia, dur, "Aula de fisioterapia", now(), modalidadeAula);
        criadas++;
      }
      return json({ ok: true, criadas, conflitos });
    }
    if (path === "/api/joice/agenda" && req.method === "GET") {
      const rows = db.query(`SELECT a.*,
        CASE WHEN a.modalidade!='' THEN a.modalidade
             ELSE COALESCE(p.modalidade,'') END AS modalidade
        FROM joice_agenda a LEFT JOIN joice_pacientes p ON p.id=a.paciente_id
        ORDER BY a.data, a.hora`).all();
      return json({ ok: true, agenda: rows });
    }
    if (path === "/api/joice/agenda" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const data = s(b.data, 20), hora = s(b.hora, 10), dur = Math.max(15, Math.min(480, Number(b.duracao) || 50));
      if (!s(b.nome) || !data || !hora) return json({ ok: false, message: "Informe nome, dia e hora." }, 400);
      if (!dataRealValida(data) || !horaValida(hora)) return json({ ok: false, message: "Dia ou horário inválido." }, 400);
      if (b.paciente_id && !db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(b.paciente_id)))
        return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const bloq = db.query("SELECT * FROM joice_bloqueios WHERE inicio<=? AND fim>=?").get(data, data) as any;
      if (bloq) return json({ ok: false, message: `Dia bloqueado (${bloq.motivo || "folga"}). Escolha outro dia.` }, 409);
      const ini = minutos(hora), fim = ini + dur;
      const pacienteId = b.paciente_id ? Number(b.paciente_id) : null;
      let modalidade = modalidadeValida(b.modalidade);
      if (!modalidade && pacienteId) {
        const pac = db.query("SELECT modalidade FROM joice_pacientes WHERE id=?").get(pacienteId) as any;
        modalidade = pac?.modalidade || "";
      }
      const trava = travaCapacidade(db, data, ini, fim, modalidade, pacienteId);
      if (trava) return json({ ok: false, message: trava }, 409);
      const r = db.query(`INSERT INTO joice_agenda
        (paciente_id,nome,whatsapp,data,hora,duracao,tipo,status,criado_em,modalidade) VALUES (?,?,?,?,?,?,?,'agendado',?,?)`)
        .run(pacienteId, s(b.nome, 160), s(b.whatsapp, 30),
          data, hora, dur, s(b.tipo, 80) || "Sessão", now(), modalidade);
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    const mAg = /^\/api\/joice\/agenda\/(\d+)$/.exec(path);
    if (mAg && req.method === "PUT") {
      const b: any = await req.json().catch(() => ({}));
      const atual = db.query("SELECT * FROM joice_agenda WHERE id=?").get(Number(mAg[1])) as any;
      if (!atual) return json({ ok: false, message: "Agendamento não encontrado." }, 404);
      const data = s(b.data, 20) || atual.data, hora = s(b.hora, 10) || atual.hora;
      if (!dataRealValida(data) || !horaValida(hora)) return json({ ok: false, message: "Dia ou horário inválido." }, 400);
      const STATUS_AGENDA = ["agendado", "confirmado", "falta", "cancelado", "realizado"];
      if (b.status !== undefined && !STATUS_AGENDA.includes(s(b.status, 20)))
        return json({ ok: false, message: "Situação do atendimento inválida." }, 400);
      const dur = Math.max(15, Math.min(480, Number(b.duracao) || atual.duracao));
      if (b.status !== "cancelado" && (data !== atual.data || hora !== atual.hora || atual.status === "cancelado")) {
        const bloq = db.query("SELECT * FROM joice_bloqueios WHERE inicio<=? AND fim>=?").get(data, data) as any;
        if (bloq) return json({ ok: false, message: `Dia bloqueado (${bloq.motivo || "folga"}). Escolha outro dia.` }, 409);
      }
      const modalidade = b.modalidade === undefined
        ? (atual.modalidade || "") : modalidadeValida(b.modalidade);
      if (b.status !== "cancelado") {
        const ini = minutos(hora), fim = ini + dur;
        const trava = travaCapacidade(db, data, ini, fim, modalidade,
          atual.paciente_id ? Number(atual.paciente_id) : null, Number(mAg[1]));
        if (trava) return json({ ok: false, message: trava }, 409);
      }
      const pacienteIdNovo = b.paciente_id === undefined ? atual.paciente_id
        : (b.paciente_id ? Number(b.paciente_id) : null);
      if (pacienteIdNovo && !db.query("SELECT id FROM joice_pacientes WHERE id=?").get(pacienteIdNovo))
        return json({ ok: false, message: "Paciente não encontrada." }, 404);
      db.query(`UPDATE joice_agenda SET paciente_id=?,nome=?,whatsapp=?,data=?,hora=?,duracao=?,tipo=?,status=?,justificada=?,reposicao=?,modalidade=? WHERE id=?`)
        .run(pacienteIdNovo, s(b.nome, 160) || atual.nome,
          b.whatsapp === undefined ? atual.whatsapp : s(b.whatsapp, 30), data, hora, dur,
          s(b.tipo, 80) || atual.tipo, s(b.status, 20) || atual.status,
          b.justificada === undefined ? (atual.justificada ? 1 : 0) : (b.justificada ? 1 : 0),
          b.reposicao === undefined ? (atual.reposicao ? 1 : 0) : (b.reposicao ? 1 : 0),
          modalidade, Number(mAg[1]));
      return json({ ok: true });
    }
    if (mAg && req.method === "DELETE") {
      const r = db.query("DELETE FROM joice_agenda WHERE id=?").run(Number(mAg[1]));
      if (!r.changes) return json({ ok: false, message: "Agendamento não encontrado." }, 404);
      return json({ ok: true });
    }
    const mEvo = /^\/api\/joice\/pacientes\/(\d+)\/evolucao$/.exec(path);
    if (mEvo && req.method === "GET") {
      const rows = db.query("SELECT * FROM joice_evolucao WHERE paciente_id=? ORDER BY data, id").all(Number(mEvo[1]));
      return json({ ok: true, evolucao: rows });
    }
    if (mEvo && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      if (!db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mEvo[1])))
        return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const fotos = Array.isArray(b.fotos) ? b.fotos.filter((f: any) => typeof f === "string" && f.length <= 1500000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f)).slice(0, 8) : [];
      if (JSON.stringify(fotos).length > 6000000) return json({ ok: false, message: "Fotos muito grandes. Envie menos fotos por vez." }, 400);
      const dor = b.dor === null || b.dor === undefined || b.dor === "" ? null : Math.max(0, Math.min(10, Number(b.dor)));
      const dadosEvo = b.dados && typeof b.dados === "object" ? JSON.stringify(b.dados) : "{}";
      if (dadosEvo.length > 1500000) return json({ ok: false, message: "Ficha muito grande." }, 400);
      const r = db.query(`INSERT INTO joice_evolucao
        (paciente_id,data,dor,observacoes,conduta,proximos,fotos,visivel,fotos_visiveis,criado_em,dados) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(Number(mEvo[1]), dataRealValida(s(b.data, 20)) ? s(b.data, 20) : hojeBR(), dor,
          s(b.observacoes, 2000), s(b.conduta, 2000), s(b.proximos, 2000), JSON.stringify(fotos), b.visivel === false ? 0 : 1, b.fotos_visiveis ? 1 : 0, now(), dadosEvo);
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    const mEvoId = /^\/api\/joice\/evolucao\/(\d+)$/.exec(path);
    if (mEvoId && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_evolucao WHERE id=?").run(Number(mEvoId[1]));
      if (!rDel.changes) return json({ ok: false, message: "Registro de evolução não encontrado." }, 404);
      return json({ ok: true });
    }
    // Exercicios para casa: listar, adicionar (com video anexado) e
    // apagar. Upload em multipart para o video nao virar texto gigante.
    const mExCasa = /^\/api\/joice\/pacientes\/(\d+)\/exercicios-casa$/.exec(path);
    if (mExCasa && req.method === "GET") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mExCasa[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      return json({ ok: true, exercicios_casa: listarExerciciosCasa(Number(mExCasa[1])) });
    }
    if (mExCasa && req.method === "POST") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mExCasa[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const form = await req.formData().catch(() => null);
      if (!form) return json({ ok: false, message: "Envio inválido. Tente de novo." }, 400);
      const titulo = s(form.get("titulo"), 160);
      const observacao = s(form.get("observacao"), 2000);
      const evolucaoId = Number(form.get("evolucao_id")) || null;
      const youtubeLink = s(form.get("youtube_url"), 500);
      const youtubeId = youtubeIdDoLink(youtubeLink);
      if (youtubeLink && !youtubeId)
        return json({ ok: false, message: "Link do YouTube inválido. Cole o link do vídeo (youtube.com ou youtu.be) e tente de novo." }, 400);
      const arquivo = form.get("video");
      let videoNome = "", videoTipo = "", videoDados: Uint8Array | null = null;
      if (arquivo && typeof arquivo !== "string" && arquivo.size > 0) {
        if (arquivo.size > VIDEO_MAX_BYTES)
          return json({ ok: false, message: "Vídeo muito grande (máximo 50 MB). Grave um vídeo mais curto ou envie em qualidade menor." }, 400);
        const ext = (arquivo.name || "").toLowerCase().split(".").pop() || "";
        videoTipo = VIDEO_TIPOS[arquivo.type] ||
          (ext === "mp4" || ext === "m4v" ? "video/mp4" : ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : "");
        if (!videoTipo)
          return json({ ok: false, message: "Formato de vídeo não aceito. Envie MP4, MOV ou WebM." }, 400);
        videoNome = s(arquivo.name, 160);
        videoDados = new Uint8Array(await arquivo.arrayBuffer());
      }
      if (youtubeId && videoDados)
        return json({ ok: false, message: "Escolha um vídeo só: o arquivo anexado ou o link do YouTube." }, 400);
      if (!titulo && !observacao && !videoDados && !youtubeId)
        return json({ ok: false, message: "Escreva o nome do exercício, anexe um vídeo ou cole o link do YouTube." }, 400);
      const r = db.query(`INSERT INTO joice_exercicios_casa
        (paciente_id,evolucao_id,titulo,observacao,video_nome,video_tipo,video_tamanho,video_dados,youtube_id,criado_em)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(Number(mExCasa[1]), evolucaoId,
          titulo || "Exercício para casa", observacao, videoNome, videoTipo,
          videoDados ? videoDados.length : 0, videoDados, youtubeId, now());
      const novo = db.query(`SELECT id,paciente_id,evolucao_id,titulo,observacao,video_nome,video_tipo,video_tamanho,youtube_id,criado_em
        FROM joice_exercicios_casa WHERE id=?`).get(Number(r.lastInsertRowid)) as any;
      return json({ ok: true, exercicio: exercicioCasaJson(novo) });
    }
    const mExCasaId = /^\/api\/joice\/exercicios-casa\/(\d+)$/.exec(path);
    if (mExCasaId && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_exercicios_casa WHERE id=?").run(Number(mExCasaId[1]));
      if (!rDel.changes) return json({ ok: false, message: "Exercício não encontrado." }, 404);
      return json({ ok: true });
    }
    // Fotos posturais novas da evolucao: listar, adicionar e apagar.
    // A foto inicial nao mora aqui: vem da avaliacao e fica fixa.
    const mFotosPost = /^\/api\/joice\/pacientes\/(\d+)\/fotos-posturais$/.exec(path);
    if (mFotosPost && req.method === "GET") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mFotosPost[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const rows = db.query(
        "SELECT * FROM joice_fotos_posturais WHERE paciente_id=? ORDER BY data, id").all(Number(mFotosPost[1]));
      return json({ ok: true, fotos_posturais: rows });
    }
    if (mFotosPost && req.method === "POST") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mFotosPost[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const fotoOk = (v: any) => {
        const f = typeof v === "string" ? v.trim() : "";
        if (f.length > 1200000) return "";
        return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f) ? f : "";
      };
      const anterior = fotoOk(b.anterior), posterior = fotoOk(b.posterior);
      const lateralDireita = fotoOk(b.lateral_direita) || fotoOk(b.lateral);
      const lateralEsquerda = fotoOk(b.lateral_esquerda);
      const lateral = lateralDireita;
      let pontos = "{}";
      try { const bruto = typeof b.pontos === "string" ? JSON.parse(b.pontos) : b.pontos;
        const limpo: Record<string, number[][]> = {};
        for (const vista of ["anterior", "lateral_direita", "lateral_esquerda", "posterior"])
          limpo[vista] = (Array.isArray(bruto?.[vista]) ? bruto[vista] : []).slice(0, 24)
            .map((x: any) => [Math.max(0, Math.min(100, Number(x?.[0]) || 0)), Math.max(0, Math.min(100, Number(x?.[1]) || 0))]);
        pontos = JSON.stringify(limpo);
      } catch { pontos = "{}"; }
      if (!anterior && !lateralDireita && !lateralEsquerda && !posterior)
        return json({ ok: false, message: "Adicione pelo menos uma foto postural." }, 400);
      const data = dataRealValida(s(b.data, 20)) ? s(b.data, 20) : hojeBR();
      const r = db.query(`INSERT INTO joice_fotos_posturais
        (paciente_id,data,anterior,lateral,posterior,lateral_direita,lateral_esquerda,pontos,observacao,criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(Number(mFotosPost[1]), data, anterior, lateral, posterior, lateralDireita, lateralEsquerda, pontos, s(b.observacao, 2000), now());
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    const mFotoPostId = /^\/api\/joice\/fotos-posturais\/(\d+)$/.exec(path);
    if (mFotoPostId && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_fotos_posturais WHERE id=?").run(Number(mFotoPostId[1]));
      if (!rDel.changes) return json({ ok: false, message: "Foto não encontrada." }, 404);
      return json({ ok: true });
    }
    // Avaliacao: resumo para a guia (quantas e a ultima de cada
    // paciente), historico por paciente, salvar, editar e apagar.
    if (path === "/api/joice/avaliacoes/resumo" && req.method === "GET") {
      const rows = db.query(`SELECT paciente_id, COUNT(*) AS total,
        MAX(data) AS ultima_data FROM joice_avaliacoes GROUP BY paciente_id`).all() as any[];
      const resumo: Record<string, any> = {};
      for (const r of rows) {
        const ultima = db.query(
          "SELECT * FROM joice_avaliacoes WHERE paciente_id=? ORDER BY data DESC, id DESC LIMIT 1")
          .get(r.paciente_id) as any;
        resumo[r.paciente_id] = { total: r.total, ultima_data: r.ultima_data,
          ultimo_tipo: ultima?.tipo || "" };
      }
      return json({ ok: true, resumo });
    }
    const mAv = /^\/api\/joice\/pacientes\/(\d+)\/avaliacoes$/.exec(path);
    if (mAv && req.method === "GET") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mAv[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const rows = db.query(
        "SELECT * FROM joice_avaliacoes WHERE paciente_id=? ORDER BY data, id").all(Number(mAv[1])) as any[];
      return json({ ok: true, avaliacoes: rows.map(avaliacaoJson) });
    }
    if (mAv && req.method === "POST") {
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mAv[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const v = validarAvaliacao(b);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      const r = db.query(`INSERT INTO joice_avaliacoes
        (paciente_id,data,tipo,dados,criado_em,atualizado_em) VALUES (?,?,?,?,?,?)`)
        .run(Number(mAv[1]), v.data!, v.tipo!, JSON.stringify(v.dados), now(), now());
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    const mAvId = /^\/api\/joice\/avaliacoes\/(\d+)$/.exec(path);
    if (mAvId && req.method === "PUT") {
      const atual = db.query("SELECT * FROM joice_avaliacoes WHERE id=?").get(Number(mAvId[1])) as any;
      if (!atual) return json({ ok: false, message: "Avaliação não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const v = validarAvaliacao(b);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      db.query("UPDATE joice_avaliacoes SET data=?, tipo=?, dados=?, atualizado_em=? WHERE id=?")
        .run(v.data!, v.tipo!, JSON.stringify(v.dados), now(), Number(mAvId[1]));
      return json({ ok: true });
    }
    if (mAvId && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_avaliacoes WHERE id=?").run(Number(mAvId[1]));
      if (!rDel.changes) return json({ ok: false, message: "Avaliação não encontrada." }, 404);
      return json({ ok: true });
    }
    // PDF da ficha: da avaliacao salva (historico) ou da ficha ainda
    // aberta na tela (POST, sem salvar e sem exigir assinatura).
    const mAvPdf = /^\/api\/joice\/avaliacoes\/(\d+)\/pdf$/.exec(path);
    if (mAvPdf && req.method === "GET") {
      const row = db.query("SELECT * FROM joice_avaliacoes WHERE id=?").get(Number(mAvPdf[1])) as any;
      if (!row) return json({ ok: false, message: "Avaliação não encontrada." }, 404);
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(row.paciente_id) as any;
      const pdf = await avaliacaoPdf(pac || {}, avaliacaoJson(row));
      return new Response(pdf, { headers: { "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="avaliacao.pdf"', ...JOICE_SECURITY_HEADERS } });
    }
    const mAvPdfNovo = /^\/api\/joice\/pacientes\/(\d+)\/avaliacoes\/pdf$/.exec(path);
    if (mAvPdfNovo && req.method === "POST") {
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(Number(mAvPdfNovo[1])) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const v = validarAvaliacao(b, true);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      const pdf = await avaliacaoPdf(pac, { data: v.data, tipo: v.tipo, ...v.dados });
      return new Response(pdf, { headers: { "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="avaliacao.pdf"', ...JOICE_SECURITY_HEADERS } });
    }

    // Relatorio fisioterapeutico: historico, salvar, editar, apagar
    // e PDF no modelo timbrado (salvo ou ainda aberto na tela).
    if (path === "/api/joice/relatorios" && req.method === "GET") {
      const rows = db.query(`SELECT r.*, p.nome AS paciente_nome FROM joice_relatorios r
        LEFT JOIN joice_pacientes p ON p.id=r.paciente_id
        ORDER BY r.data DESC, r.id DESC`).all() as any[];
      return json({ ok: true, relatorios: rows });
    }
    if (path === "/api/joice/relatorios" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const v = validarRelatorio(b);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(v.paciente_id) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const r = db.query(`INSERT INTO joice_relatorios
        (paciente_id,finalidade,texto,cidade,data,criado_em,atualizado_em)
        VALUES (?,?,?,?,?,?,?)`).run(v.paciente_id, v.finalidade, v.texto, v.cidade, v.data, now(), now());
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    if (path === "/api/joice/relatorios/pdf" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const v = validarRelatorio(b, true);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(v.paciente_id) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const pdf = await relatorioPdf(pac, v);
      return new Response(pdf, { headers: { "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="relatorio.pdf"', ...JOICE_SECURITY_HEADERS } });
    }
    const mRel = /^\/api\/joice\/relatorios\/(\d+)$/.exec(path);
    if (mRel && req.method === "PUT") {
      const atual = db.query("SELECT * FROM joice_relatorios WHERE id=?").get(Number(mRel[1])) as any;
      if (!atual) return json({ ok: false, message: "Relatório não encontrado." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const v = validarRelatorio(b);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      if (!db.query("SELECT id FROM joice_pacientes WHERE id=?").get(v.paciente_id))
        return json({ ok: false, message: "Paciente não encontrada." }, 404);
      db.query(`UPDATE joice_relatorios SET paciente_id=?, finalidade=?, texto=?,
        cidade=?, data=?, atualizado_em=? WHERE id=?`)
        .run(v.paciente_id, v.finalidade, v.texto, v.cidade, v.data, now(), Number(mRel[1]));
      return json({ ok: true });
    }
    if (mRel && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_relatorios WHERE id=?").run(Number(mRel[1]));
      if (!rDel.changes) return json({ ok: false, message: "Relatório não encontrado." }, 404);
      return json({ ok: true });
    }
    const mRelPdf = /^\/api\/joice\/relatorios\/(\d+)\/pdf$/.exec(path);
    if (mRelPdf && req.method === "GET") {
      const row = db.query("SELECT * FROM joice_relatorios WHERE id=?").get(Number(mRelPdf[1])) as any;
      if (!row) return json({ ok: false, message: "Relatório não encontrado." }, 404);
      const pac = db.query("SELECT * FROM joice_pacientes WHERE id=?").get(row.paciente_id) as any;
      const pdf = await relatorioPdf(pac || {}, row);
      return new Response(pdf, { headers: { "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="relatorio.pdf"', ...JOICE_SECURITY_HEADERS } });
    }

    // Controle de Aulas: ocorrencias manuais + observacoes por periodo.
    if (path === "/api/joice/controle-aulas" && req.method === "GET") {
      const ocorrencias = db.query(`SELECT c.*, p.nome AS paciente_nome
        FROM joice_controle_aulas c LEFT JOIN joice_pacientes p ON p.id=c.paciente_id
        ORDER BY c.data, c.id`).all();
      const observacoes = db.query("SELECT * FROM joice_controle_obs").all();
      return json({ ok: true, ocorrencias, observacoes });
    }
    const OCORRENCIAS = ["presenca","falta_justificada","falta_sem_justificativa","aviso_viagem","reposicao","cancelada"];
    const validarOcorrencia = (b: any) => {
      const paciente_id = Number(b.paciente_id) || 0;
      const data = s(b.data, 20), ocorrencia = s(b.ocorrencia, 40);
      if (!paciente_id) return { erro: "Selecione a paciente." };
      if (!dataRealValida(data)) return { erro: "Informe a data da ocorrência." };
      if (!OCORRENCIAS.includes(ocorrencia)) return { erro: "Selecione a ocorrência." };
      const hora = s(b.hora, 10);
      if (hora && !horaValida(hora)) return { erro: "Horário inválido." };
      return { paciente_id, data, hora, ocorrencia, aula: s(b.aula, 80) || "Pilates",
        justificativa: s(b.justificativa, 400), direito: s(b.direito, 40), status: s(b.status, 60) };
    };
    if (path === "/api/joice/controle-aulas" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const v: any = validarOcorrencia(b);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      const pac = db.query("SELECT id FROM joice_pacientes WHERE id=?").get(v.paciente_id) as any;
      if (!pac) return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const r = db.query(`INSERT INTO joice_controle_aulas
        (paciente_id,data,hora,aula,ocorrencia,justificativa,direito,status,criado_em,atualizado_em)
        VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(v.paciente_id, v.data, v.hora, v.aula, v.ocorrencia, v.justificativa, v.direito, v.status, now(), now());
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    if (path === "/api/joice/controle-aulas/observacoes" && req.method === "PUT") {
      const b: any = await req.json().catch(() => ({}));
      const paciente_id = Number(b.paciente_id) || 0, periodo = s(b.periodo, 10);
      if (!paciente_id || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)
        || !db.query("SELECT id FROM joice_pacientes WHERE id=?").get(paciente_id))
        return json({ ok: false, message: "Paciente ou período inválido." }, 400);
      db.query(`INSERT INTO joice_controle_obs (paciente_id,periodo,texto,atualizado_em)
        VALUES (?,?,?,?) ON CONFLICT(paciente_id,periodo)
        DO UPDATE SET texto=excluded.texto, atualizado_em=excluded.atualizado_em`)
        .run(paciente_id, periodo, s(b.texto, 2000), now());
      return json({ ok: true });
    }
    const mCa = /^\/api\/joice\/controle-aulas\/(\d+)$/.exec(path);
    if (mCa && req.method === "PUT") {
      const atual = db.query("SELECT * FROM joice_controle_aulas WHERE id=?").get(Number(mCa[1])) as any;
      if (!atual) return json({ ok: false, message: "Ocorrência não encontrada." }, 404);
      const b: any = await req.json().catch(() => ({}));
      const v: any = validarOcorrencia(b);
      if (v.erro) return json({ ok: false, message: v.erro }, 400);
      if (!db.query("SELECT id FROM joice_pacientes WHERE id=?").get(v.paciente_id))
        return json({ ok: false, message: "Paciente não encontrada." }, 404);
      db.query(`UPDATE joice_controle_aulas SET paciente_id=?,data=?,hora=?,aula=?,ocorrencia=?,
        justificativa=?,direito=?,status=?,atualizado_em=? WHERE id=?`)
        .run(v.paciente_id, v.data, v.hora, v.aula, v.ocorrencia, v.justificativa, v.direito, v.status, now(), Number(mCa[1]));
      return json({ ok: true });
    }
    if (mCa && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_controle_aulas WHERE id=?").run(Number(mCa[1]));
      if (!rDel.changes) return json({ ok: false, message: "Ocorrência não encontrada." }, 404);
      return json({ ok: true });
    }
    const mShare = /^\/api\/joice\/pacientes\/(\d+)\/compartilhar$/.exec(path);
    if (mShare && req.method === "GET") {
      const rows = db.query("SELECT id, expira_em, revogado, criado_em FROM joice_compartilhamentos WHERE paciente_id=? ORDER BY criado_em DESC").all(Number(mShare[1]));
      return json({ ok: true, links: rows });
    }
    if (mShare && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      if (!db.query("SELECT id FROM joice_pacientes WHERE id=?").get(Number(mShare[1])))
        return json({ ok: false, message: "Paciente não encontrada." }, 404);
      const dias = Math.max(1, Math.min(90, Number(b.dias) || 30));
      const token = randomBytes(24).toString("hex");
      const r = db.query("INSERT INTO joice_compartilhamentos (paciente_id, token, expira_em, criado_em) VALUES (?,?,?,?)")
        .run(Number(mShare[1]), tokenHash(token), now() + dias * 864e5, now());
      return json({ ok: true, id: Number(r.lastInsertRowid), token });
    }
    const mRev = /^\/api\/joice\/compartilhar\/(\d+)\/revogar$/.exec(path);
    if (mRev && req.method === "POST") {
      const rRev = db.query("UPDATE joice_compartilhamentos SET revogado=1 WHERE id=?").run(Number(mRev[1]));
      if (!rRev.changes) return json({ ok: false, message: "Link não encontrado." }, 404);
      return json({ ok: true });
    }
    if (path === "/api/joice/bloqueios" && req.method === "GET") {
      return json({ ok: true, bloqueios: db.query("SELECT * FROM joice_bloqueios ORDER BY inicio").all() });
    }
    if (path === "/api/joice/bloqueios" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const inicio = s(b.inicio, 20), fim = s(b.fim, 20) || inicio;
      if (!dataRealValida(inicio) || !dataRealValida(fim))
        return json({ ok: false, message: "Informe o dia do bloqueio." }, 400);
      const r = db.query("INSERT INTO joice_bloqueios (inicio, fim, motivo, criado_em) VALUES (?,?,?,?)")
        .run(inicio, fim < inicio ? inicio : fim, s(b.motivo, 120), now());
      const afetadas = db.query(
        "SELECT * FROM joice_agenda WHERE data>=? AND data<=? AND status IN ('agendado','confirmado') ORDER BY data, hora")
        .all(inicio, fim < inicio ? inicio : fim);
      return json({ ok: true, id: Number(r.lastInsertRowid), afetadas });
    }
    const mBloq = /^\/api\/joice\/bloqueios\/(\d+)$/.exec(path);
    if (mBloq && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_bloqueios WHERE id=?").run(Number(mBloq[1]));
      if (!rDel.changes) return json({ ok: false, message: "Bloqueio não encontrado." }, 404);
      return json({ ok: true });
    }
    if (path === "/api/joice/financeiro" && req.method === "GET") {
      const lancamentos = db.query(
        "SELECT * FROM joice_financeiro ORDER BY data DESC, id DESC").all();
      // Entradas automaticas: historico de pagamentos das pacientes.
      // A virada de vencimento volta a paciente para pendente sem
      // apagar o que ja foi pago.
      const pagamentos = db.query(
        `SELECT pg.id, pg.valor_centavos, pg.data, p.nome FROM joice_pagamentos pg
         JOIN joice_pacientes p ON p.id=pg.paciente_id ORDER BY pg.data DESC, pg.id DESC`).all() as any[];
      const automaticas = pagamentos.map((pg) => ({
        id: "pag-" + pg.id, automatico: true, tipo: "entrada", categoria: "Paciente",
        descricao: pg.nome, valor_centavos: pg.valor_centavos, data: pg.data,
      }));
      // A receber: pendente com valor e vencimento combinados (a mesma
      // definicao do selo Cobrar no painel). Sem valor ou sem
      // vencimento nao e divida: fica fora da soma e e contado a parte
      // para a tela explicar a diferenca.
      const pendentes = db.query(
        "SELECT nome, valor, vencimento FROM joice_pacientes WHERE pago=0").all() as any[];
      const hoje = hojeBR();
      let aReceber = 0, vencido = 0, aReceberQtd = 0, semValorQtd = 0;
      for (const p of pendentes) {
        const v = valorCentavos(p.valor);
        if (v <= 0 || !p.vencimento) { semValorQtd++; continue; }
        aReceber += v; aReceberQtd++;
        if (p.vencimento < hoje) vencido += v;
      }
      return json({ ok: true, lancamentos, automaticas, a_receber_centavos: aReceber,
        vencido_centavos: vencido, a_receber_qtd: aReceberQtd,
        pendentes_sem_valor_qtd: semValorQtd });
    }
    if (path === "/api/joice/financeiro" && req.method === "POST") {
      const b: any = await req.json().catch(() => ({}));
      const { erro, dados } = validarLancamento(b);
      if (erro) return json({ ok: false, message: erro }, 400);
      const r = db.query(`INSERT INTO joice_financeiro
        (tipo,categoria,descricao,valor_centavos,data,criado_em) VALUES (?,?,?,?,?,?)`)
        .run(dados.tipo, dados.categoria, dados.descricao, dados.valor_centavos, dados.data, now());
      return json({ ok: true, id: Number(r.lastInsertRowid) });
    }
    const mFin = /^\/api\/joice\/financeiro\/(\d+)$/.exec(path);
    if (mFin && req.method === "PUT") {
      const b: any = await req.json().catch(() => ({}));
      const { erro, dados } = validarLancamento(b);
      if (erro) return json({ ok: false, message: erro }, 400);
      const rFin = db.query(`UPDATE joice_financeiro SET tipo=?,categoria=?,descricao=?,valor_centavos=?,data=? WHERE id=?`)
        .run(dados.tipo, dados.categoria, dados.descricao, dados.valor_centavos, dados.data, Number(mFin[1]));
      if (!rFin.changes) return json({ ok: false, message: "Lançamento não encontrado." }, 404);
      return json({ ok: true });
    }
    if (mFin && req.method === "DELETE") {
      const rDel = db.query("DELETE FROM joice_financeiro WHERE id=?").run(Number(mFin[1]));
      if (!rDel.changes) return json({ ok: false, message: "Lançamento não encontrado." }, 404);
      return json({ ok: true });
    }
    return json({ ok: false, message: "Rota não encontrada." }, 404);
  } catch (e) {
    console.error("[joice] erro:", e);
    return json({ ok: false, message: "Não foi possível concluir agora. Tente de novo." }, 500);
  }
}
function minutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// --- PDF do contrato assinado (pedido do Felipe, 14/12/2026) -----------
// Texto EXATO do contrato autorizado na pagina de cadastro. Se o texto
// da pagina mudar, mudar aqui junto, palavra por palavra.
const CONTRATO_TITULO = "Contrato de Prestação de Serviços de Fisioterapia";
function contratoIntro(nomeProfissional: string): string {
  return `Pelo presente termo, de um lado ${nomeProfissional}, fisioterapeuta, doravante denominada PROFISSIONAL, e de outro lado a pessoa identificada no cadastro acima, doravante denominada CONTRATANTE, celebram o presente contrato de prestação de serviços de fisioterapia, nas condições a seguir.`;
}
const CONTRATO_CLAUSULAS: [string, string][] = [
  ["1. Do objeto.", "A PROFISSIONAL prestará a CONTRATANTE serviços de fisioterapia, que podem incluir avaliação, planejamento terapêutico e sessões de tratamento, de acordo com a necessidade clínica identificada e com a conduta profissional adequada a cada caso."],
  ["2. Das sessões e do agendamento.", "As sessões serão realizadas em datas e horários combinados previamente entre as partes. CONTRATANTE compromete-se a comparecer pontualmente e, caso precise faltar ou remarcar, a avisar a PROFISSIONAL com a maior antecedência possível, para que o horário possa ser reorganizado. As regras de falta e reposição estão detalhadas nos itens 10 a 13 da cláusula 9."],
  ["3. Do valor e do pagamento.", "O valor do atendimento é aquele combinado previamente entre as partes e informado a CONTRATANTE antes do início do tratamento. O pagamento será combinado diretamente com a PROFISSIONAL. O comprovante de pagamento poderá ser solicitado pela PROFISSIONAL. CONTRATANTE autoriza o envio de lembretes de vencimento e cobranças para o número de WhatsApp informado neste cadastro. Em caso de atraso no pagamento, aplicam-se a multa e os juros previstos no item 7 da cláusula 9."],
  ["4. Das informações de saúde.", "CONTRATANTE declara que as informações prestadas neste cadastro são verdadeiras e compromete-se a informar à PROFISSIONAL sobre doenças, cirurgias, medicamentos em uso, alergias, gravidez ou qualquer outra condição que possa influenciar o tratamento, bem como a comunicar qualquer alteração do seu estado de saúde ao longo do acompanhamento."],
  ["5. Da colaboração com o tratamento.", "CONTRATANTE compromete-se a seguir as orientações da PROFISSIONAL, incluindo exercícios e cuidados indicados para casa, ciente de que os resultados do tratamento dependem também da sua adesão e regularidade, e de que não há garantia de resultado específico, por se tratar de obrigação de meio."],
  ["6. Do sigilo e dos dados pessoais.", "As informações de saúde e os dados pessoais de CONTRATANTE serão utilizados exclusivamente para fins do atendimento fisioterapêutico, do agendamento e da cobrança, e serão tratados com sigilo profissional, nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018). Os dados não serão compartilhados com terceiros, salvo com autorização de CONTRATANTE ou por obrigação legal."],
  ["7. Das situações de urgência.", "Este atendimento não substitui atendimento médico de urgência. Em caso de sintomas graves ou emergência, CONTRATANTE deve procurar imediatamente um serviço de saúde ou ligar para o SAMU (192)."],
  ["8. Da rescisão.", "Qualquer das partes pode encerrar este contrato a qualquer tempo, mediante comunicação à outra parte, ficando devidos apenas os valores referentes às sessões já realizadas, ressalvadas as regras dos planos de fidelização previstas no item 15 da cláusula 9 e os demais valores devidos nos termos deste contrato."],
  ["9. Das normas de funcionamento.", "Além das cláusulas acima, valem as seguintes normas de funcionamento das aulas:\n1-  As aulas ministradas em grupo, respeitarão o limite de cinco contratantes por horário/fisioterapeuta, segundo preceitua o Conselho Regional de Fisioterapia e TO – CREFITO;\n2-  O fisioterapeuta informado na parte acima será o profissional responsável pela instrução e prática da atividade contratada.\n3-  As aulas ocorrerão em dias e horários fixos, estabelecidos no início da contratação.\n4-  As aulas duram, em média, de 50 minutos, com uma tolerância de 10 minutos de atraso;\n5-  As aulas serão programadas para o mês que se inicia a prática da atividade, e conforme a frequência pretendida.\n6-  O vencimento da mensalidade será ajustado entre as partes do dia 01 ao dia 15 de cada mês.\n7-  Fica estabelecido que, se a mensalidade for paga após o vencimento ficará sujeito ao acréscimo de multa de 2% (dois por cento) sobre o valor da prestação a cada dia de atraso e juros de mora a razão de 1% ao mês, correção monetária ocorrida no período (correção monetária pro-rata-die), bem como possíveis despesas com cobrança administrativa ou judicial.\n8-  A mensalidade da direito à realização do Pilates durante o mês de referência, em horário marcado, não correspondendo a um número especificado de aulas, mas sim ao número de aulas compreendidas nos dias úteis do mês referente.\n9-  O não pagamento da mensalidade cancela, automaticamente, o horário do contratante, mas não representa a quitação das demais obrigações devidas.\n10-  Não sendo possível o comparecimento do contratante no horário marcado, será lhe concedido o direito à reposição da aula perdida, DESDE que avise com antecedência mínima de (2) duas horas. Serão permitidas 2(duas) reposições ao mês, a serem realizadas no prazo de 15 dias após a aula desmarcada;\n11-  A reposição deverá ser marcada em dias e horários disponibilizados ao contratante em comum acordo com o fisioterapeuta responsável, no período de vigência da mensalidade.\n12-  Os feriados nacionais, estaduais e municipais não concedem o direito ao crédito de reposição.\n13-  Não ocorrerá o direito à reposição da aula de reposição.\n14-  Para iniciar as atividades, faz-se necessária e obrigatória uma avaliação fisioterapêutica. Essa é uma medida essencial para o tratamento, bem-estar e desenvolvimento do contratante. Esta avaliação tem o custo de R$120,00.\n15-  Nos planos de fidelização, havendo desistência por parte do contratante, incidirá uma multa compensatória de 20 % sobre o valor integral das mensalidades restantes devendo notificar a rescisão contratual com antecedência de 30 dias, sob pena de ser-lhe cobrado o equivalente ao mês.\n16-  Sendo necessária a ausência prolongada do contratante, e, desde que notificado com antecedência de 15 dias, ser-lhe-á cobrado o valor proporcional às atividades realizadas naquele mês. Entretanto, não lhe será permitido o direito à reposição, uma vez que não pagou pelas aulas não realizadas.\n17-  Em caso de ausência integral durante o mês, o contratante deverá pagar a quantia referente a 40% da mensalidade, a fim de garantir sua vaga.\n18-  ALUNOS COM TOTALPASS os alunos que utilizam o TOTALPASS como forma de pagamento das aulas devem gerar token e enviar ao fisioterapeuta responsável na primeira aula. Devem ser gerados 12 check-ins no mês para fidelização no horário para 2 vezes na semana. Será cobrado a parte a avaliação (R$120,00 – Cento e vinte reais) e se enquadram somente em horários de grupo. Caso o contratante tenha interesse em fazer aulas individuais poderá pagar a diferença do valor em dinheiro.\n19-  O Studio encerra suas atividades anualmente na data de 24 de dezembro ao primeiro dia útil do mês de janeiro."],
  ["10. Do aceite eletrônico.", "CONTRATANTE declara ter lido e compreendido este termo e concorda com todas as suas cláusulas. O aceite registrado nesta página, acompanhado da assinatura digitada com o nome completo e da rubrica feita na tela logo abaixo, com data e hora, vale como manifestação expressa de concordância com este contrato."],
];
function fmtDataBR(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v || "";
}
export async function contratoPdf(p: any): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const perfil = perfilJoice();
  doc.setTitle(`Contrato - ${p.nome}`);
  doc.setAuthor(`${perfil.nome_profissional} - Fisioterapia`);
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const fonteBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fonteItalica = await doc.embedFont(StandardFonts.HelveticaOblique);
  const verde = rgb(0.05, 0.23, 0.16), cinza = rgb(0.25, 0.32, 0.28), dourado = rgb(0.72, 0.55, 0.25);
  const LARG = 595.28, ALT = 841.89, MARG = 56, UTIL = LARG - MARG * 2;
  let pagina = doc.addPage([LARG, ALT]);
  let y = ALT - MARG;
  const novaPaginaSePrecisar = (altura: number) => {
    if (y - altura < MARG) { pagina = doc.addPage([LARG, ALT]); y = ALT - MARG; }
  };
  const linhas = (texto: string, f: any, tam: number): string[] => {
    const out: string[] = []; let atual = "";
    for (const palavra of texto.split(/\s+/)) {
      const teste = atual ? atual + " " + palavra : palavra;
      if (f.widthOfTextAtSize(teste, tam) > UTIL && atual) { out.push(atual); atual = palavra; }
      else atual = teste;
    }
    if (atual) out.push(atual);
    return out;
  };
  const paragrafo = (texto: string, f: any = fonte, tam = 10.5, cor = cinza, espacoDepois = 8) => {
    for (const linha of linhas(texto, f, tam)) {
      novaPaginaSePrecisar(tam * 1.45);
      pagina.drawText(linha, { x: MARG, y, size: tam, font: f, color: cor });
      y -= tam * 1.45;
    }
    y -= espacoDepois;
  };
  // Cabecalho
  paragrafo(perfil.nome_profissional, fonteBold, 15, verde, 0);
  paragrafo("FISIOTERAPIA", fonteBold, 9, dourado, perfil.crefito ? 2 : 4);
  if (perfil.crefito) paragrafo("CREFITO " + perfil.crefito, fonte, 9.5, cinza, 4);
  pagina.drawLine({ start: { x: MARG, y }, end: { x: LARG - MARG, y }, thickness: 1.2, color: dourado });
  y -= 26;
  paragrafo(CONTRATO_TITULO, fonteBold, 16, verde, 12);
  // Dados do cadastro
  paragrafo("Dados do cadastro", fonteBold, 11.5, verde, 4);
  const dados: [string, string][] = [
    ["Nome completo", p.nome], ["CPF", p.cpf], ["Data de nascimento", fmtDataBR(p.nascimento)],
    ["Telefone / WhatsApp", p.whatsapp], ["E-mail", p.email], ["Endereço", p.endereco],
    ["Queixa principal", p.queixa], ["Observações de saúde", p.observacoes],
  ];
  for (const [rotulo, valor] of dados) if (valor) paragrafo(`${rotulo}: ${valor}`, fonte, 10.5, cinza, 2);
  y -= 8;
  paragrafo(contratoIntro(perfil.nome_profissional));
  for (const [titulo, texto] of CONTRATO_CLAUSULAS) {
    paragrafo(titulo, fonteBold, 11, verde, 2);
    for (const parte of texto.split("\n")) paragrafo(parte);
  }
  // Aceite, assinatura e rubrica
  const quando = p.assinado_em
    ? new Date(p.assinado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";
  y -= 6;
  paragrafo("Aceite e assinatura", fonteBold, 11.5, verde, 4);
  paragrafo(`Termo aceito eletronicamente em ${quando}.`, fonte, 10.5, cinza, 10);
  paragrafo("Assinatura (nome completo digitado):", fonte, 10.5, cinza, 2);
  paragrafo(p.assinatura || p.nome, fonteItalica, 14, verde, 12);
  const desenharRubrica = async (dataUrl: string, rotulo: string) => {
    if (!dataUrl || !dataUrl.startsWith("data:image/")) return;
    try {
      const b64 = dataUrl.split(",")[1] || "";
      const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
      const img = dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg")
        ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      const escala = Math.min(220 / img.width, 110 / img.height, 1);
      const w = img.width * escala, h = img.height * escala;
      novaPaginaSePrecisar(h + 30);
      paragrafo(rotulo, fonte, 10.5, cinza, 4);
      novaPaginaSePrecisar(h + 6);
      pagina.drawImage(img, { x: MARG, y: y - h, width: w, height: h });
      y -= h + 14;
    } catch (e) { console.error("[joice] rubrica no PDF:", e); }
  };
  await desenharRubrica(String(p.rubrica || ""), "Rubrica da paciente, feita na tela:");
  await desenharRubrica(perfil.rubrica, "Rubrica da profissional:");
  paragrafo(`Contratante: ${p.nome}${p.cpf ? " - CPF " + p.cpf : ""}`, fonte, 10.5, cinza, 2);
  paragrafo(`Profissional: ${perfil.nome_profissional} - Fisioterapia` +
    (perfil.crefito ? " - CREFITO " + perfil.crefito : ""), fonte, 10.5, cinza, 0);
  return doc.save();
}


// --- PDF da ficha de avaliacao (15/12/2026, pedido do Felipe) -------
// Assinatura da fisioterapeuta desenhada com o dedo na ficha; sem
// assinatura, sai a linha em branco para assinar no papel impresso.
const AV_PDF_SECOES: [string, [string, string, string?][]][] = [
  ["Objetivo principal", [["objetivo_principal", "Qual é o seu principal objetivo com o tratamento?"],
    ["objetivos_especificos", "Objetivos específicos"]]],
  ["Acompanhamento médico", [["diagnostico_medico", "Possui algum diagnóstico médico?"],
    ["diagnostico_qual", "Diagnóstico"], ["medico_responsavel", "Médico responsável"],
    ["especialidade", "Especialidade"], ["medicamentos_uso", "Faz uso de medicamentos?"],
    ["medicamentos_quais", "Medicamentos — quais?"]]],
  ["Indicação", [["indicacao_como_chegou", "Como chegou até o Pilates / Fisioterapia?"],
    ["indicacao_de", "Indicação de", "lista"]]],
  ["Histórico cirúrgico", [["historico_cirurgico", "Já realizou alguma cirurgia?"],
    ["cirurgias_quais", "Qual(is)?"], ["cirurgias_quando", "Quando?", "data"]]],
  ["Condições de saúde", [["condicoes_saude", "Condições", "lista"],
    ["condicoes_outras", "Outras condições / detalhes"]]],
  ["Queixa principal e dor", [["queixa", "Queixa principal"], ["dor_local", "Local da dor"],
    ["dor_tipo", "A dor é"], ["dor_inicio", "Quando iniciou?", "data"],
    ["dor_piora", "O que piora?"], ["dor_alivia", "O que alivia?"],
    ["limitacao_diaria", "Há limitação nas atividades diárias?"]]],
  ["Avaliação postural", [["postural_anterior_obs", "Vista anterior — observações"],
    ["postural_lateral_direita_obs", "Vista lateral direita — observações"],
    ["postural_lateral_esquerda_obs", "Vista lateral esquerda — observações"],
    ["postural_posterior_obs", "Vista posterior — observações"]]],
  ["Avaliação física e funcional", [["avaliacao_fisica", "Itens avaliados", "lista"]]],
  ["Testes", [["testes_lista", "Testes", "testes"]]],
  ["Observações do fisioterapeuta", [["observacoes", "Observações"]]],
  ["Conduta e planejamento terapêutico", [["objetivos_terapeuticos", "Objetivos terapêuticos"],
    ["frequencia_semanal", "Frequência semanal recomendada"],
    ["planejamento_inicial", "Planejamento inicial / conduta"],
    ["reavaliacao", "Reavaliação prevista", "data"]]],
];
export async function avaliacaoPdf(p: any, a: any): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const perfil = perfilJoice();
  doc.setTitle(`Avaliação Fisioterapêutica - ${p.nome || "paciente"}`);
  doc.setAuthor(`${perfil.nome_profissional} - Fisioterapia`);
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const fonteBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const verde = rgb(0.05, 0.23, 0.16), cinza = rgb(0.25, 0.32, 0.28), dourado = rgb(0.72, 0.55, 0.25);
  const LARG = 595.28, ALT = 841.89, MARG = 56, UTIL = LARG - MARG * 2;
  let pagina = doc.addPage([LARG, ALT]);
  let y = ALT - MARG;
  const novaPaginaSePrecisar = (altura: number) => {
    if (y - altura < MARG) { pagina = doc.addPage([LARG, ALT]); y = ALT - MARG; }
  };
  const paragrafo = (texto: string, f: any = fonte, tam = 10.5, cor = cinza, espacoDepois = 6) => {
    for (const trecho of String(texto).split("\n")) {
      let atual = "";
      const palavras = trecho.split(/\s+/).filter(Boolean);
      const linhas: string[] = [];
      for (const palavra of palavras) {
        const teste = atual ? atual + " " + palavra : palavra;
        if (f.widthOfTextAtSize(teste, tam) > UTIL && atual) { linhas.push(atual); atual = palavra; }
        else atual = teste;
      }
      if (atual || !linhas.length) linhas.push(atual);
      for (const linha of linhas) {
        novaPaginaSePrecisar(tam * 1.45);
        if (linha) pagina.drawText(linha, { x: MARG, y, size: tam, font: f, color: cor });
        y -= tam * 1.45;
      }
    }
    y -= espacoDepois;
  };
  paragrafo(perfil.nome_profissional, fonteBold, 15, verde, 0);
  paragrafo("FISIOTERAPIA" + (perfil.crefito ? "  ·  CREFITO " + perfil.crefito : ""), fonteBold, 9, dourado, 4);
  pagina.drawLine({ start: { x: MARG, y }, end: { x: LARG - MARG, y }, thickness: 1.2, color: dourado });
  y -= 26;
  paragrafo("Avaliação Fisioterapêutica", fonteBold, 16, verde, 4);
  paragrafo(`Paciente: ${p.nome || ""}${p.nascimento ? "  ·  Nascimento: " + fmtDataBR(p.nascimento) : ""}`, fonte, 10.5, cinza, 2);
  paragrafo(`${a.tipo || "Avaliação inicial"} em ${fmtDataBR(a.data || "")}` +
    (a.dor !== null && a.dor !== undefined ? `  ·  Dor ${a.dor}/10` : ""), fonte, 10.5, cinza, 10);
  const valor = (campo: string, tipo?: string): string => {
    if (tipo === "data") return a[campo] ? fmtDataBR(a[campo]) : "";
    if (tipo === "lista") {
      try { const l = JSON.parse(a[campo] || "[]"); return Array.isArray(l) ? l.join(", ") : ""; }
      catch { return String(a[campo] || ""); }
    }
    if (tipo === "testes") {
      try {
        const l = JSON.parse(a[campo] || "[]");
        return Array.isArray(l) ? l.map((x: any) => (x.teste ? x.teste + ": " : "") + (x.resultado || "")).join("\n") : "";
      } catch { return ""; }
    }
    return String(a[campo] || "");
  };
  for (const [titulo, campos] of AV_PDF_SECOES) {
    const cheios = campos.map(([c, r, tp]) => [r, valor(c, tp)] as [string, string]).filter(([, v]) => v.trim());
    if (!cheios.length) continue;
    paragrafo(titulo, fonteBold, 11.5, verde, 3);
    for (const [rotulo, v] of cheios) paragrafo(`${rotulo}: ${v}`, fonte, 10.5, cinza, 3);
    y -= 4;
  }
  const desenharImagem = async (dataUrl: string, rotulo: string, maxW: number, maxH: number,
    overlay?: { pontos: number[][]; linhas: number[][] }) => {
    if (!dataUrl || !dataUrl.startsWith("data:image/")) return false;
    try {
      const bytes = Uint8Array.from(Buffer.from(dataUrl.split(",")[1] || "", "base64"));
      const img = dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg")
        ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      const escala = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = img.width * escala, h = img.height * escala;
      novaPaginaSePrecisar(h + 26);
      if (rotulo) paragrafo(rotulo, fonte, 10.5, cinza, 4);
      novaPaginaSePrecisar(h + 6);
      pagina.drawImage(img, { x: MARG, y: y - h, width: w, height: h });
      if (overlay) {
        // Pontinhos e linhas vermelhas sobre a foto, nas mesmas
        // posições percentuais ajustadas na tela.
        const vermelho = rgb(0.9, 0.28, 0.3), branco = rgb(1, 1, 1);
        const px = (pt: number[]) => ({ x: MARG + pt[0] / 100 * w, y: y - pt[1] / 100 * h });
        for (const [i, j] of overlay.linhas) {
          if (!overlay.pontos[i] || !overlay.pontos[j]) continue;
          pagina.drawLine({ start: px(overlay.pontos[i]), end: px(overlay.pontos[j]),
            thickness: 1.4, color: vermelho });
        }
        for (const pt of overlay.pontos) {
          const c = px(pt);
          pagina.drawCircle({ x: c.x, y: c.y, size: 4.2, color: branco,
            borderColor: vermelho, borderWidth: 1.8 });
        }
      }
      y -= h + 12;
      return true;
    } catch (e) { console.error("[joice] imagem no PDF da avaliacao:", e); return false; }
  };
  // Quatro vistas, com os mesmos pontos padrão da tela quando a
  // avaliação antiga ainda não tem pontos salvos.
  const PONTOS_PDF: Record<string, number[][]> = {
    anterior: [[42,12],[58,12],[36,24],[64,24],[34,38],[66,38],[43,48],[57,48],[44,68],[56,68],[44,90],[56,90]],
    posterior: [[50,16],[50,27],[50,38],[43,48],[57,48],[44,68],[56,68],[44,90],[56,90]],
    lateral_direita: [[56,10],[50,18],[48,28],[54,40],[50,50],[50,69],[50,90]],
    lateral_esquerda: [[44,10],[50,18],[52,28],[46,40],[50,50],[50,69],[50,90]],
  };
  const LINHAS_PDF: Record<string, number[][]> = {
    anterior: [[0,1],[2,3],[2,4],[3,5],[4,6],[5,7],[6,7],[6,8],[7,9],[8,10],[9,11]],
    posterior: [[0,1],[1,2],[2,3],[2,4],[3,4],[3,5],[4,6],[5,7],[6,8]],
    lateral_direita: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]],
    lateral_esquerda: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]],
  };
  for (const [vista, rotulo] of [["anterior", "Vista anterior"], ["lateral_direita", "Vista lateral direita"],
      ["lateral_esquerda", "Vista lateral esquerda"], ["posterior", "Vista posterior"]] as const) {
    const foto = String(a["postural_" + vista + "_foto"] ||
      (vista === "lateral_direita" ? a.postural_lateral_foto : "") || "");
    let pontos: number[][] = [];
    try { pontos = JSON.parse(String(a["postural_" + vista + "_pontos"] || "[]")); } catch { pontos = []; }
    if (!Array.isArray(pontos) || pontos.length !== PONTOS_PDF[vista].length) pontos = PONTOS_PDF[vista];
    pontos = pontos.map((pt: any) => [Math.max(0, Math.min(100, Number(pt?.[0]) || 0)),
      Math.max(0, Math.min(100, Number(pt?.[1]) || 0))]);
    await desenharImagem(foto, "Foto postural — " + rotulo + ":", 220, 300,
      { pontos, linhas: LINHAS_PDF[vista] });
  }
  y -= 8;
  const assinou = await desenharImagem(String(a.assinatura_fisio || ""), "", 260, 110);
  if (!assinou) { novaPaginaSePrecisar(40); y -= 34; }
  pagina.drawLine({ start: { x: MARG, y }, end: { x: MARG + 280, y }, thickness: 1, color: cinza });
  y -= 16;
  paragrafo("Assinatura da fisioterapeuta", fonte, 10.5, cinza, 2);
  paragrafo(`${perfil.nome_profissional} — Fisioterapeuta` + (perfil.crefito ? " — CREFITO " + perfil.crefito : ""), fonte, 10.5, cinza, 0);
  return doc.save();
}


// --- Relatorio fisioterapeutico (15/12/2026, pedido do Felipe) -----
// PDF exatamente no modelo timbrado enviado por ele: a foto do
// modelo vira o fundo da pagina e os dados sao escritos sobre as
// linhas. Assinatura fica em branco para assinar manualmente
// depois de imprimir. Cidade e editavel (o modelo traz
// Divinopolis - MG, mas nao fica fixo no sistema).
function validarRelatorio(b: any, soPdf = false): any {
  const paciente_id = Number(b?.paciente_id) || 0;
  if (!paciente_id) return { erro: "Escolha a paciente do relatório." };
  const finalidade = s(b?.finalidade, 300);
  const texto = String(b?.texto ?? "").trim().slice(0, 12000);
  if (!soPdf && !texto) return { erro: "Escreva o texto do relatório." };
  const cidade = s(b?.cidade, 120) || perfilJoice().cidade;
  const data = dataRealValida(s(b?.data, 20)) ? s(b.data, 20) : hojeBR();
  return { paciente_id, finalidade, texto, cidade, data };
}
export async function relatorioPdf(p: any, r: any): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const doc = await PDFDocument.create();
  doc.setTitle(`Relatório Fisioterapêutico - ${p.nome || "paciente"}`);
  const perfil = perfilJoice();
  doc.setAuthor(`${perfil.nome_profissional} - Fisioterapia`);
  let modelo: any = null;
  try {
    modelo = perfil.timbrado_relatorio
      ? (perfil.timbrado_relatorio.startsWith("data:image/png")
        ? await doc.embedPng(Uint8Array.from(Buffer.from(perfil.timbrado_relatorio.split(",")[1] || "", "base64")))
        : await doc.embedJpg(Uint8Array.from(Buffer.from(perfil.timbrado_relatorio.split(",")[1] || "", "base64"))))
      : await doc.embedJpg(readFileSync(join(import.meta.dir, "../../joice-page/relatorio-modelo.jpg")));
  } catch { modelo = null; } // sem timbrado/modelo: folha simples abaixo
  const fonte = await doc.embedFont(StandardFonts.TimesRoman);
  const fonteItalica = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const tinta = rgb(0.16, 0.13, 0.11);
  const fundo = rgb(0.988, 0.961, 0.951);
  const LARG = 595.28, ALT = 841.89;
  // Posicoes medidas na foto do modelo (1055 x 1491 px).
  const X = (px: number) => px * LARG / 1055;
  const Y = (py: number) => ALT - py * ALT / 1491;
  const meses = ["janeiro","fevereiro","março","abril","maio","junho","julho",
    "agosto","setembro","outubro","novembro","dezembro"];
  const mData = /^(\d{4})-(\d{2})-(\d{2})/.exec(r.data || "");
  const dataExtenso = mData
    ? `${Number(mData[3])} de ${meses[Number(mData[2]) - 1]} de ${mData[1]}` : "";
  // Quebra o texto nas linhas pautadas do modelo (17 por pagina).
  const larguraUtil = X(970) - X(85);
  const linhasTexto: string[] = [];
  for (const trecho of String(r.texto || "").split("\n")) {
    let atual = "";
    for (const palavra of trecho.split(/\s+/).filter(Boolean)) {
      const teste = atual ? atual + " " + palavra : palavra;
      if (fonte.widthOfTextAtSize(teste, 12.5) > larguraUtil && atual) {
        linhasTexto.push(atual); atual = palavra;
      } else atual = teste;
    }
    linhasTexto.push(atual);
  }
  const paginas = Math.max(1, Math.ceil(linhasTexto.length / 17));
  for (let pg = 0; pg < paginas; pg++) {
    const pagina = doc.addPage([LARG, ALT]);
    if (modelo) pagina.drawImage(modelo, { x: 0, y: 0, width: LARG, height: ALT });
    else {
      pagina.drawRectangle({ x: 0, y: 0, width: LARG, height: ALT, color: fundo });
      const nomeTopo = perfil.nome_profissional.toUpperCase();
      pagina.drawText(nomeTopo, { x: (LARG - fonte.widthOfTextAtSize(nomeTopo, 17)) / 2, y: Y(225), size: 17, font: fonte, color: tinta });
      pagina.drawText("F I S I O T E R A P I A", { x: (LARG - fonte.widthOfTextAtSize("F I S I O T E R A P I A", 10)) / 2, y: Y(258), size: 10, font: fonte, color: tinta });
      for (let i = 0; i < 17; i++)
        pagina.drawLine({ start: { x: X(85), y: Y(561 + i * 37.4) }, end: { x: X(970), y: Y(561 + i * 37.4) }, thickness: 0.5, color: rgb(0.85, 0.8, 0.72) });
      if (pg === paginas - 1) {
        // Assinatura so manual no papel: linha em branco + nome/CREFITO.
        pagina.drawLine({ start: { x: X(330), y: Y(1330) }, end: { x: X(725), y: Y(1330) }, thickness: 0.8, color: tinta });
        const nomeAss = perfil.nome_profissional;
        pagina.drawText(nomeAss, { x: (LARG - fonteItalica.widthOfTextAtSize(nomeAss, 14)) / 2, y: Y(1358), size: 14, font: fonteItalica, color: tinta });
        const rotulo = "FISIOTERAPEUTA" + (perfil.crefito ? " - CREFITO " + perfil.crefito : "");
        pagina.drawText(rotulo, { x: (LARG - fonte.widthOfTextAtSize(rotulo, 10)) / 2, y: Y(1386), size: 10, font: fonte, color: tinta });
      }
    }
    if (!perfil.timbrado_relatorio && perfil.nome_profissional !== "Joice Ferreira Silva") {
      // Modelo padrao traz a marca da Joice impressa: cobre e escreve
      // a profissional configurada, para nao vazar nome de outra.
      pagina.drawRectangle({ x: X(220), y: Y(278), width: X(835) - X(220), height: Y(30) - Y(278), color: fundo });
      const nomeTopo = perfil.nome_profissional.toUpperCase();
      pagina.drawText(nomeTopo, { x: (LARG - fonte.widthOfTextAtSize(nomeTopo, 17)) / 2, y: Y(225), size: 17, font: fonte, color: tinta });
      pagina.drawText("F I S I O T E R A P I A", { x: (LARG - fonte.widthOfTextAtSize("F I S I O T E R A P I A", 10)) / 2, y: Y(258), size: 10, font: fonte, color: tinta });
      pagina.drawRectangle({ x: X(330), y: Y(1435), width: X(725) - X(330), height: Y(1315) - Y(1435), color: fundo });
      const nomeAss = perfil.nome_profissional;
      pagina.drawText(nomeAss, { x: (LARG - fonteItalica.widthOfTextAtSize(nomeAss, 14)) / 2, y: Y(1350), size: 14, font: fonteItalica, color: tinta });
      pagina.drawText("F I S I O T E R A P E U T A", { x: (LARG - fonte.widthOfTextAtSize("F I S I O T E R A P E U T A", 9)) / 2, y: Y(1378), size: 9, font: fonte, color: tinta });
      pagina.drawText("CREFITO:", { x: X(430), y: Y(1404) + 3, size: 11, font: fonte, color: tinta });
    }
    const escrever = (texto: string, px: number, pyLinha: number, tam = 12.5, f: any = fonte) => {
      if (texto) pagina.drawText(texto, { x: X(px), y: Y(pyLinha) + 3, size: tam, font: f, color: tinta });
    };
    escrever(String(p.nome || ""), 205, 433);
    escrever(String(r.finalidade || ""), 350, 496);
    linhasTexto.slice(pg * 17, pg * 17 + 17).forEach((linha, i) => {
      escrever(linha, 85, 561 + i * 37.4);
    });
    if (pg === paginas - 1) {
      // Cidade/data editaveis: cobre a linha impressa do modelo e
      // escreve a cidade escolhida com a data por extenso.
      pagina.drawRectangle({ x: X(255), y: Y(1254), width: X(805) - X(255),
        height: 26, color: fundo });
      const localData = `${r.cidade || perfil.cidade}, ${dataExtenso}.`;
      const w = fonteItalica.widthOfTextAtSize(localData, 12.5);
      pagina.drawText(localData, { x: (LARG - w) / 2, y: Y(1240) + 3,
        size: 12.5, font: fonteItalica, color: tinta });
      if (perfil.crefito) escrever(perfil.crefito, 518, 1404, 12);
    }
  }
  return doc.save();
}
