// Notificações Web Push do aplicativo do atleta (29/12/2026).
// Opt-in por aparelho: só recebe quem tocou em "Ativar notificações"
// e permitiu no celular. Avisos: documento vencendo/vencido,
// competição nova publicada pelo clube vinculado e ranking
// publicado ao encerrar a prova, com
// mensagem personalizada de posição para 1º, 2º e 3º de cada
// categoria. Cada aviso tem chave única gravada antes do envio,
// então publicar/encerrar de novo não duplica a notificação.
import * as webpush from "web-push";
import { createHash } from "node:crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";
import { ROTULO_CATEGORIA, fmtTempoMs, ordenarResultados, publicRegistration } from "./atletas";

export type PushPayload = { title: string; body: string; url: string; tag: string };

let vapidCache: { publicKey: string; privateKey: string } | null = null;

export async function vapidKeys() {
  if (vapidCache) return vapidCache;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) {
    vapidCache = { publicKey: envPub, privateKey: envPriv };
    return vapidCache;
  }
  const db = getDb();
  const rows = await db.select().from(schema.athletePushConfig);
  const pub = rows.find((r) => r.key === "vapid_public")?.value;
  const priv = rows.find((r) => r.key === "vapid_private")?.value;
  if (pub && priv) {
    vapidCache = { publicKey: pub, privateKey: priv };
    return vapidCache;
  }
  const generated = webpush.generateVAPIDKeys();
  await db.insert(schema.athletePushConfig).values([
    { key: "vapid_public", value: generated.publicKey },
    { key: "vapid_private", value: generated.privateKey },
  ]).onConflictDoNothing();
  const again = await db.select().from(schema.athletePushConfig);
  vapidCache = {
    publicKey: again.find((r) => r.key === "vapid_public")?.value ?? generated.publicKey,
    privateKey: again.find((r) => r.key === "vapid_private")?.value ?? generated.privateKey,
  };
  return vapidCache;
}

export async function pushPublicKey() {
  return (await vapidKeys()).publicKey;
}

export function subscriptionValida(raw: any): { endpoint: string; p256dh: string; auth: string } | null {
  const endpoint = String(raw?.endpoint ?? "");
  const p256dh = String(raw?.keys?.p256dh ?? "");
  const auth = String(raw?.keys?.auth ?? "");
  if (!endpoint.startsWith("https://") || endpoint.length > 2000) return null;
  if (p256dh.length < 20 || p256dh.length > 300 || auth.length < 8 || auth.length > 100) return null;
  return { endpoint, p256dh, auth };
}

export async function salvarAssinaturaPush(
  athleteId: number, raw: any, userAgent = "", deviceId = "", previousEndpoint = "",
) {
  const sub = subscriptionValida(raw);
  if (!sub) return null;
  const db = getDb();
  const dev = /^[a-zA-Z0-9-]{16,80}$/.test(deviceId) ? deviceId : "";
  const ua = userAgent.slice(0, 300);
  await db.insert(schema.athletePushSubscriptions).values({
    athleteId, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth,
    userAgent: ua, deviceId: dev,
  }).onConflictDoUpdate({
    target: schema.athletePushSubscriptions.endpoint,
    set: { athleteId, p256dh: sub.p256dh, auth: sub.auth, userAgent: ua, deviceId: dev, updatedAt: new Date() },
  });
  // Um registro por aparelho (29/12/2026, foto do Felipe: cada
  // "Reativar" criava um endpoint novo e o servidor contava 3
  // aparelhos para o mesmo iPhone, porque o endpoint antigo nunca
  // era apagado). Apaga: o endpoint anterior informado, outros
  // endpoints do mesmo aparelho e registros antigos sem device_id
  // com o mesmo navegador (legado das ativações anteriores).
  const antigos = await db.select().from(schema.athletePushSubscriptions)
    .where(and(
      eq(schema.athletePushSubscriptions.athleteId, athleteId),
      ne(schema.athletePushSubscriptions.endpoint, sub.endpoint),
    ));
  const remover = antigos.filter((a) =>
    (previousEndpoint && a.endpoint === previousEndpoint) ||
    (dev && a.deviceId === dev) ||
    (dev && !a.deviceId && ua && a.userAgent === ua));
  for (const a of remover) {
    await db.delete(schema.athletePushSubscriptions)
      .where(eq(schema.athletePushSubscriptions.id, a.id)).catch(() => {});
  }
  if (remover.length)
    console.log("[atleta-push] assinaturas antigas removidas atleta", athleteId, "removidas", remover.length);
  return sub;
}

export async function removerAssinaturaPush(athleteId: number, endpoint: string) {
  const db = getDb();
  await db.delete(schema.athletePushSubscriptions).where(and(
    eq(schema.athletePushSubscriptions.athleteId, athleteId),
    eq(schema.athletePushSubscriptions.endpoint, endpoint),
  ));
}

export async function assinaturasDoAtleta(athleteId: number) {
  const db = getDb();
  return db.select().from(schema.athletePushSubscriptions)
    .where(eq(schema.athletePushSubscriptions.athleteId, athleteId));
}

// Grava a chave do evento antes de enviar: se já existia, o aviso
// já foi disparado e nada é enviado de novo.
export async function reivindicarEventoPush(dedupeKey: string): Promise<boolean> {
  const db = getDb();
  const inserted = await db.insert(schema.athletePushEvents)
    .values({ dedupeKey }).onConflictDoNothing().returning();
  return inserted.length > 0;
}

async function enviarParaAssinaturas(
  subs: (typeof schema.athletePushSubscriptions.$inferSelect)[],
  payload: PushPayload,
) {
  if (!subs.length) return { enviados: 0, removidos: 0, falhas: 0, aparelhos: 0 };
  const keys = await vapidKeys();
  webpush.setVapidDetails("mailto:suporte@tirofacil.com.br", keys.publicKey, keys.privateKey);
  const db = getDb();
  let enviados = 0, removidos = 0, falhas = 0;
  await Promise.all(subs.map(async (sub) => {
    try {
      const resp: any = await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24, urgency: "high", topic: payload.tag.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) },
      );
      enviados++;
      // Evidência do aceite (ex.: Apple responde 201): só o código
      // e o serviço, nunca o endpoint. Aceite não é exibição: com o
      // aplicativo aberto o iPhone pode guardar na Central sem faixa.
      let servico = "";
      try { servico = new URL(sub.endpoint).hostname; } catch {}
      console.log("[atleta-push] aceito atleta", sub.athleteId, "servico", servico, "status", resp?.statusCode ?? "?");
    } catch (e: any) {
      falhas++;
      const status = Number(e?.statusCode ?? 0);
      console.error("[atleta-push] envio falhou atleta", sub.athleteId, "status", status || e?.message || "erro");
      if (status === 404 || status === 410) {
        removidos++;
        await db.delete(schema.athletePushSubscriptions)
          .where(eq(schema.athletePushSubscriptions.id, sub.id)).catch(() => {});
      }
    }
  }));
  return { enviados, removidos, falhas, aparelhos: subs.length };
}

// Envia payloads diferentes por atleta (ex.: posição no pódio),
// respeitando opt-in e sem duplicar o evento.
export async function notificarAtletas(
  dedupeKey: string,
  mensagens: Map<number, PushPayload>,
) {
  if (!mensagens.size) return { enviados: 0, duplicado: false, atletasComPush: 0, aparelhos: 0 };
  const db = getDb();
  const ids = [...mensagens.keys()];
  const subs = await db.select().from(schema.athletePushSubscriptions)
    .where(inArray(schema.athletePushSubscriptions.athleteId, ids));
  const atletasComPush = new Set(subs.map((s) => s.athleteId)).size;
  // Sem nenhum aparelho com opt-in, NÃO reivindica o evento: se os
  // atletas ativarem depois, o clube ainda consegue avisar (botão
  // Avisar atletas). Reivindicar aqui queimava o aviso para sempre.
  if (!subs.length) {
    console.log("[atleta-push]", dedupeKey, "sem nenhum aparelho com opt-in; evento nao queimado");
    return { enviados: 0, duplicado: false, atletasComPush: 0, aparelhos: 0 };
  }
  if (!(await reivindicarEventoPush(dedupeKey))) {
    console.log("[atleta-push]", dedupeKey, "duplicado; aparelhos", subs.length);
    return { enviados: 0, duplicado: true, atletasComPush, aparelhos: subs.length };
  }
  let enviados = 0;
  for (const [athleteId, payload] of mensagens) {
    const r = await enviarParaAssinaturas(subs.filter((s) => s.athleteId === athleteId), payload);
    enviados += r.enviados;
  }
  console.log("[atleta-push]", dedupeKey, "aparelhos", subs.length, "enviados", enviados);
  return { enviados, duplicado: false, atletasComPush, aparelhos: subs.length };
}

// Contagem para o clube saber quantos atletas vão receber o aviso,
// sem expor dado pessoal: vinculados, com opt-in e aparelhos.
export async function contagemPushClube(subscriberEmail: string) {
  const db = getDb();
  const members = await db.select().from(schema.athleteClubMemberships)
    .where(eq(schema.athleteClubMemberships.subscriberEmail, subscriberEmail));
  const ids = members.map((m) => m.athleteId);
  const subs = ids.length
    ? await db.select().from(schema.athletePushSubscriptions)
        .where(inArray(schema.athletePushSubscriptions.athleteId, ids))
    : [];
  return {
    atletasVinculados: ids.length,
    comNotificacoes: new Set(subs.map((s) => s.athleteId)).size,
    aparelhos: subs.length,
  };
}

// Estado real no servidor para a tela mostrar a verdade: quantos
// aparelhos a conta tem salvos e a quais clubes o atleta esta
// vinculado (aviso de competicao so sai para vinculado ao clube).
export async function estadoPushAtleta(athleteId: number) {
  const db = getDb();
  const subs = await assinaturasDoAtleta(athleteId);
  const members = await db.select().from(schema.athleteClubMemberships)
    .where(eq(schema.athleteClubMemberships.athleteId, athleteId));
  const clubes: string[] = [];
  for (const m of members) {
    const rows = await db.select().from(schema.clubSettings)
      .where(eq(schema.clubSettings.subscriberEmail, m.subscriberEmail)).limit(1);
    clubes.push(rows[0]?.clubeNome || "Clube de Tiro");
  }
  return { aparelhos: subs.length, endpoints: subs.map((x) => x.endpoint), clubes };
}

export async function notificarTeste(athleteId: number, endpointAtual = "") {
  const todas = await assinaturasDoAtleta(athleteId);
  // Teste é só para ESTE aparelho: antes ia para todos os endpoints
  // salvos e "enviados" contava aceite de aparelho antigo.
  const subs = endpointAtual ? todas.filter((s) => s.endpoint === endpointAtual) : todas;
  return enviarParaAssinaturas(subs, {
    title: "🔔 Notificações ativadas",
    body: "Você será avisado de documentos vencendo, competições novas e do ranking publicado.",
    url: "/atleta",
    // Etiqueta nova a cada teste: com a mesma etiqueta o iPhone
    // substitui a notificação anterior em silêncio, sem faixa nem
    // som, e parece que não chegou (logs 21:01-21:04 de 29/12:
    // Apple aceitou todos, nenhum apareceu).
    tag: `atleta-teste-${Date.now()}`,
  });
}

function fmtDataPush(data: string, hora: string) {
  const m = data.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dia = m ? `${m[3]}/${m[2]}` : data;
  return [dia, hora].filter(Boolean).join(" às ");
}

async function nomeDoClube(subscriberEmail: string) {
  const db = getDb();
  const rows = await db.select().from(schema.clubSettings)
    .where(eq(schema.clubSettings.subscriberEmail, subscriberEmail)).limit(1);
  return rows[0]?.clubeNome || "Seu clube";
}

// Competição nova publicada: avisa todos os atletas vinculados ao
// clube que ativaram notificações.
export async function notificarNovaCompeticao(
  comp: typeof schema.clubCompetitions.$inferSelect,
  manual = false,
) {
  try {
    const db = getDb();
    const members = await db.select().from(schema.athleteClubMemberships)
      .where(eq(schema.athleteClubMemberships.subscriberEmail, comp.subscriberEmail));
    if (!members.length) {
      console.log("[atleta-push] nova-competicao", comp.id, "sem atletas vinculados ao clube");
      return { atletasVinculados: 0, comNotificacoes: 0, enviados: 0, duplicado: false };
    }
    const clube = await nomeDoClube(comp.subscriberEmail);
    const quando = fmtDataPush(comp.data, comp.hora);
    const payload: PushPayload = {
      title: "🏆 Nova competição",
      body: `${comp.nome} · ${clube}${quando ? ` · ${quando}` : ""}. Toque para se inscrever.`,
      // Abre Provas já no clube desta competição: sem isso, atleta
      // com outro clube selecionado no topo não via a prova nova.
      url: `/atleta?guia=competicoes&competicao=${comp.id}`,
      tag: manual ? tagAvisoManual(`competicao-${comp.id}`) : `competicao-${comp.id}`,
    };
    // Aviso automático: uma vez por competição. Aviso manual do
    // clube (botão Avisar atletas): pode repetir, mas no máximo
    // uma vez a cada 10 minutos para não virar spam.
    const chave = manual
      ? `nova-competicao-manual:${comp.id}:${Math.floor(Date.now() / 600000)}`
      : `nova-competicao:${comp.id}`;
    const r = await notificarAtletas(chave, new Map(members.map((m) => [m.athleteId, payload])));
    console.log("[atleta-push] nova-competicao", comp.id, "vinculados", members.length,
      "comPush", r.atletasComPush, "aparelhos", r.aparelhos, "enviados", r.enviados, "duplicado", r.duplicado);
    return {
      atletasVinculados: members.length,
      comNotificacoes: r.atletasComPush,
      enviados: r.enviados,
      duplicado: r.duplicado,
    };
  } catch (e) {
    console.error("[atleta-push] nova competicao falhou", e instanceof Error ? e.message : e);
    return { atletasVinculados: 0, comNotificacoes: 0, enviados: 0, duplicado: false, erro: true };
  }
}

const MEDALHA = ["🥇", "🥈", "🥉"];
const ORDINAL = ["1º", "2º", "3º"];

// Etiqueta única a cada aviso manual (30/12/2026, Felipe: "Botão de
// avisar a prova ainda não tá funcionando"): com a mesma etiqueta
// "ranking-<id>", o iPhone substitui a notificação anterior em
// silêncio, sem faixa nem som — a Apple aceita o envio, mas parece
// que nada chegou (mesmo erro já visto no botão de teste em 29/12).
export function tagAvisoManual(base: string, agora = Date.now()) {
  return `${base}-${agora}`;
}

// Ranking publicado ao encerrar: 1º, 2º e 3º de cada categoria
// recebem a própria posição e pontos; os demais inscritos com
// resultado recebem que a prova encerrou e o ranking saiu. A chave
// automática inclui a impressão digital dos resultados: encerrar de
// novo sem mudar nada não duplica; corrigir resultado e encerrar de
// novo avisa outra vez. O aviso manual do clube (botão Avisar prova
// encerrada na Secretaria) pode repetir, no máximo uma vez a cada
// 10 minutos, para alcançar quem ativou as notificações depois.
export async function notificarRankingPublicado(
  comp: typeof schema.clubCompetitions.$inferSelect,
  manual = false,
) {
  try {
    const db = getDb();
    const regs = await db.select().from(schema.clubCompetitionRegistrations)
      .where(eq(schema.clubCompetitionRegistrations.competitionId, comp.id));
    const comResultado = regs.filter((r) => r.status !== "cancelado" && r.pontuacao !== null && r.athleteId);
    if (!comResultado.length) return { atletasComResultado: 0, comNotificacoes: 0, enviados: 0, duplicado: false };
    const fingerprint = createHash("sha256")
      .update(comResultado.map((r) => `${r.id}:${r.categoria}:${r.pontuacao}:${r.penalidade}:${r.tempoMs}`).sort().join("|"))
      .digest("hex").slice(0, 16);
    const mensagens = new Map<number, PushPayload>();
    const categorias = [...new Set(comResultado.map((r) => r.categoria))];
    for (const categoria of categorias) {
      const ranking = ordenarResultados(
        comResultado.filter((r) => r.categoria === categoria).map(publicRegistration),
        comp.escopo === "interclubes",
      );
      ranking.forEach((r, i) => {
        if (!r.athleteId) return;
        const rotulo = ROTULO_CATEGORIA[categoria] ?? categoria;
        const pontos = `${r.pontuacaoFinal} pts${r.tempoMs ? ` · ${fmtTempoMs(r.tempoMs)}` : ""}`;
        const payload: PushPayload = i < 3
          ? {
              title: `${MEDALHA[i]} Você ficou em ${ORDINAL[i]} lugar!`,
              body: `${comp.nome} · ${rotulo}: ${pontos}. Toque para ver o ranking.`,
              url: `/atleta?guia=competicoes&competicao=${comp.id}`,
              tag: manual ? tagAvisoManual(`ranking-${comp.id}`) : `ranking-${comp.id}-${fingerprint}`,
            }
          : {
              title: "🏆 Prova encerrada",
              body: `${comp.nome} · ${rotulo}: ranking publicado, você fez ${pontos}. Toque para ver sua posição.`,
              url: `/atleta?guia=competicoes&competicao=${comp.id}`,
              tag: manual ? tagAvisoManual(`ranking-${comp.id}`) : `ranking-${comp.id}-${fingerprint}`,
            };
        // Atleta em duas categorias: fica a melhor posição (pódio
        // vence aviso comum) para não receber duas notificações.
        const anterior = mensagens.get(r.athleteId);
        if (!anterior || (i < 3 && !anterior.title.includes("lugar"))) {
          mensagens.set(r.athleteId, payload);
        }
      });
    }
    const chave = manual
      ? `ranking-manual:${comp.id}:${Math.floor(Date.now() / 600000)}`
      : `ranking:${comp.id}:${fingerprint}`;
    const r = await notificarAtletas(chave, mensagens);
    console.log("[atleta-push] ranking", comp.id, manual ? "manual" : "automatico",
      "comResultado", mensagens.size, "comPush", r.atletasComPush,
      "aparelhos", r.aparelhos, "enviados", r.enviados, "duplicado", r.duplicado);
    return {
      atletasComResultado: mensagens.size,
      comNotificacoes: r.atletasComPush,
      enviados: r.enviados,
      duplicado: r.duplicado,
    };
  } catch (e) {
    /* aviso nunca derruba o encerramento da prova */
    console.error("[atleta-push] ranking falhou", e instanceof Error ? e.message : e);
    return { atletasComResultado: 0, comNotificacoes: 0, enviados: 0, duplicado: false, erro: true };
  }
}


// --- Documento vencendo/vencido (29/12/2026) -------------------------
// CR e CRAF: 60 dias, 30 dias e depois de 5 em 5 dias até vencer
// e já vencido. GT mantém avisos curtos: 37, 15, 7, 2 e 1 dia, no
// dia do vencimento e vencido. "Já protocolei" para os avisos. Cada marco tem chave própria por
// documento e validade: conferir de novo não duplica, e corrigir a
// validade cria avisos novos para a data certa. O texto nunca leva
// número do documento; só tipo, arma (quando houver) e validade.
export const MARCOS_VENCIMENTO_DOCUMENTO = [37, 15, 7, 2, 1, 0] as const;
export const MARCOS_VENCIMENTO_CR_CRAF = [60, 30, 25, 20, 15, 10, 5, 0] as const;

export function marcoVencimentoDocumento(dias: number, tipo = ""): string | null {
  if (!Number.isFinite(dias)) return null;
  if (dias < 0) {
    return tipo === "cr" || tipo === "craf"
      ? `vencido-${Math.floor((Math.abs(dias) - 1) / 5)}`
      : "vencido";
  }
  const marcos = tipo === "cr" || tipo === "craf" ? MARCOS_VENCIMENTO_CR_CRAF : MARCOS_VENCIMENTO_DOCUMENTO;
  for (const marco of [...marcos].sort((a, b) => a - b)) {
    if (dias <= marco) return String(marco);
  }
  return null;
}

export function diasParaVencerDocumento(validade: string, hoje = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((validade ?? "").trim());
  if (!m) return null;
  const alvo = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (!Number.isFinite(alvo)) return null;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(hoje);
  const valor = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  const atual = Date.UTC(Number(valor.year), Number(valor.month) - 1, Number(valor.day));
  return Math.round((alvo - atual) / 86400000);
}

function rotuloDocumento(tipo: string) {
  return tipo === "cr" ? "CR" : tipo === "craf" ? "CRAF" : "GT";
}
function validadeBr(validade: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(validade);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : validade;
}

export async function notificarDocumentosVencendo(hoje = new Date()) {
  try {
    const db = getDb();
    const [docs, armas] = await Promise.all([
      db.select().from(schema.athleteDocuments),
      db.select().from(schema.athleteWeapons),
    ]);
    const armaPorId = new Map(armas.map((a) => [a.id, a]));
    const itens: { athleteId: number; chave: string; tipo: string; validade: string; arma: string; documentoId?: number }[] = [];
    for (const d of docs) {
      if (!d.validade || (d as any).protocoladoAt) continue;
      const arma = d.weaponId ? armaPorId.get(d.weaponId) : undefined;
      itens.push({
        athleteId: d.athleteId,
        chave: `documento:${d.id}:${d.validade}`,
        tipo: d.tipo,
        validade: d.validade,
        arma: arma?.especificacao || arma?.modelo || "",
        documentoId: d.id,
      });
    }
    // Arma cadastrada pelo CRAF sem documento CRAF guardado também
    // avisa pela validade do cadastro, sem duplicar quem tem o arquivo.
    const armasComCraf = new Set(docs.filter((d) => d.tipo === "craf" && d.weaponId).map((d) => d.weaponId));
    for (const a of armas) {
      if (!a.validadeCraf || armasComCraf.has(a.id) || (a as any).crafProtocoladoAt) continue;
      itens.push({
        athleteId: a.athleteId,
        chave: `arma-craf:${a.id}:${a.validadeCraf}`,
        tipo: "craf",
        validade: a.validadeCraf,
        arma: a.especificacao || a.modelo || "",
      });
    }
    let avaliados = 0, enviados = 0, duplicados = 0;
    for (const item of itens) {
      const dias = diasParaVencerDocumento(item.validade, hoje);
      if (dias === null) continue;
      const marco = marcoVencimentoDocumento(dias, item.tipo);
      if (!marco) continue;
      avaliados++;
      const rotulo = rotuloDocumento(item.tipo);
      const quando = marco.startsWith("vencido")
        ? `venceu em ${validadeBr(item.validade)}`
        : dias === 0
          ? `vence hoje, ${validadeBr(item.validade)}`
          : `vence em ${dias} ${dias === 1 ? "dia" : "dias"}, ${validadeBr(item.validade)}`;
      const payload: PushPayload = {
        title: marco.startsWith("vencido") ? `⚠️ ${rotulo} vencido` : `⚠️ ${rotulo} vencendo`,
        body: `${rotulo}${item.arma ? ` · ${item.arma}` : ""} ${quando}. Toque para abrir e marcar Já protocolei.`,
        url: item.documentoId ? `/atleta?guia=documentos&documento=${item.documentoId}` : "/atleta?guia=documentos",
        tag: `documento-${item.chave.replace(/[^a-zA-Z0-9_-]/g, "-")}-${marco}`,
      };
      const r = await notificarAtletas(
        `documento-vencimento:${item.chave}:${marco}`,
        new Map([[item.athleteId, payload]]),
      );
      enviados += r.enviados;
      if (r.duplicado) duplicados++;
    }
    if (avaliados) console.log("[atleta-push] documentos vencendo avaliados", avaliados, "enviados", enviados, "duplicados", duplicados);
    return { avaliados, enviados, duplicados };
  } catch (e) {
    console.error("[atleta-push] documentos vencendo falhou", e instanceof Error ? e.message : e);
    return { avaliados: 0, enviados: 0, duplicados: 0, erro: true };
  }
}

let agendamentoDocumentos: ReturnType<typeof setInterval> | null = null;
export function agendarAvisosDocumentos() {
  if (agendamentoDocumentos) return;
  // Logo após subir (pega GT vencendo em 2 dias, por exemplo) e a
  // cada 6 horas; a chave por marco impede aviso repetido.
  setTimeout(() => { void notificarDocumentosVencendo(); }, 60_000);
  agendamentoDocumentos = setInterval(() => { void notificarDocumentosVencendo(); }, 6 * 60 * 60 * 1000);
}
