// ---------------------------------------------------------------------------
// Limite de dispositivos por assinante (pedido do Felipe, 11/12/2026).
//
// Regras aprovadas por ele:
//  - Limite base por tipo de aparelho (ver LIMITE_BASE abaixo);
//    o valor exato nao aparece em nenhuma tela, texto ou resposta
//    da Secretaria (regra do Felipe, 11/12/2026).
//  - O limite e POR DISPOSITIVO, nunca por IP: cada aparelho tem um
//    identificador proprio (fingerprint) gerado no navegador e guardado
//    em localStorage (`spq_device_id`) + no servidor (so o SHA-256 dele,
//    nunca o identificador em texto puro). Trocar de rede, de Wi-Fi ou
//    de IP nao libera nem bloqueia nada; o que conta e o aparelho.
//  - Ao exceder, o login e recusado e a tela mostra a janela
//    "Limite de acessos" com o texto exato abaixo (LIMITE_ACESSOS_MSG).
//  - Upgrade pago: R$ 10,77/mes por dispositivo extra, via Asaas
//    (venda direta, como a assinatura que migra para o Asaas) — ver
//    server/src/asaas.ts. A chave de API de producao do Asaas ainda
//    NAO foi gerada (conta aprovada, SMS nao chegou): sem ela o botao
//    "Compre aqui" prepara o checkout e avisa que o pagamento ainda
//    nao esta ligado; nada e inventado nem cobrado.
//  - O assinante ve a lista de aparelhos (tipo, nome, ultimo acesso)
//    em Configuracoes, pode renomear cada um ("PC do escritorio",
//    "Celular pessoal") e desconectar um, liberando a vaga na hora.
//    Desconectar tambem derruba as sessoes daquele aparelho.
// ---------------------------------------------------------------------------
import { createHash } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";
import type { SubscriberRow } from "./auth";

export const LIMITE_COMPUTADORES = 4;
export const LIMITE_CELULARES = 2;
// Preco do upgrade aprovado pelo Felipe (11/12/2026): R$ 10,77/mes
// por dispositivo extra. O valor em centavos vive aqui e em asaas.ts.
export const UPGRADE_PRECO_MENSAL = 10.77;
export const UPGRADE_PRECO_MENSAL_CENTAVOS = 1077;

// Texto EXATO da janela "Limite de acessos" (pedido do Felipe,
// 11/12/2026). Nao mudar nenhuma palavra sem ele pedir.
export const LIMITE_ACESSOS_MSG =
  "Limite de acessos atingido. Para liberar este dispositivo, faça um upgrade no plano por R$ 10,77 por mês por dispositivo. Compre aqui e libere seu acesso!";

export type DeviceTipo = "computador" | "celular";

// Conta do dono (Felipe): sem limite de acessos, por ordem dele em
// 13/12/2026 — exclusivamente a conta dele, para as verificações e o
// trabalho na plataforma nunca travarem no limite. Os aparelhos dele
// continuam registrados e aparecem em Configurações normalmente.
export const DONO_EMAIL = "iatfelipecruz@gmail.com";
export function isContaDono(email: string): boolean {
  return (email ?? "").trim().toLowerCase() === DONO_EMAIL;
}

export const LIMITE_BASE: Record<DeviceTipo, number> = {
  computador: LIMITE_COMPUTADORES,
  celular: LIMITE_CELULARES,
};

export function hashDeviceId(deviceId: string): string {
  return createHash("sha256").update(deviceId.trim()).digest("hex");
}

/** Tipo do aparelho pelo User-Agent (ou pela dica enviada pelo cliente).
 *  Qualquer coisa com "Mobi"/Android/iPhone/iPad e celular; o resto e
 *  computador. Nunca usa IP para decidir nada. */
export function detectDeviceTipo(userAgent: string, hint?: string): DeviceTipo {
  if (hint === "celular" || hint === "computador") return hint;
  return /Mobi|Android|iPhone|iPad|iPod|Mobile/i.test(userAgent ?? "")
    ? "celular"
    : "computador";
}

export function defaultDeviceName(tipo: DeviceTipo): string {
  return tipo === "celular" ? "Celular" : "Computador";
}

export function normalizeDeviceName(raw: string): string | null {
  const nome = String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  return nome.length >= 1 ? nome : null;
}

export type DeviceRow = typeof schema.subscriberDevices.$inferSelect;

export interface DevicePublic {
  id: number;
  tipo: DeviceTipo;
  nome: string;
  ultimoAcesso: string | null;
  primeiroAcesso: string | null;
  atual: boolean;
}

export function toPublicDevice(row: DeviceRow, currentHash: string | null): DevicePublic {
  return {
    id: row.id,
    tipo: (row.tipo === "celular" ? "celular" : "computador") as DeviceTipo,
    nome: row.nome || defaultDeviceName(row.tipo as DeviceTipo),
    ultimoAcesso: row.ultimoAcesso?.toISOString() ?? null,
    primeiroAcesso: row.criadoEm?.toISOString() ?? null,
    atual: !!currentHash && row.deviceHash === currentHash,
  };
}

export async function listSubscriberDevices(subscriberId: number): Promise<DeviceRow[]> {
  const db = getDb();
  return db
    .select()
    .from(schema.subscriberDevices)
    .where(
      and(
        eq(schema.subscriberDevices.subscriberId, subscriberId),
        eq(schema.subscriberDevices.revogado, 0),
      ),
    )
    .orderBy(desc(schema.subscriberDevices.ultimoAcesso));
}

/** Vagas extras aprovadas por tipo (upgrade Asaas ou liberação manual do dono). */
export async function extraSlots(subscriberId: number, tipo: DeviceTipo): Promise<number> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.deviceUpgrades)
    .where(
      and(
        eq(schema.deviceUpgrades.subscriberId, subscriberId),
        eq(schema.deviceUpgrades.tipo, tipo),
        eq(schema.deviceUpgrades.status, "aprovada"),
      ),
    );
  return rows.reduce((acc, r) => acc + (r.quantidade || 0), 0);
}

export async function effectiveLimits(subscriberId: number): Promise<Record<DeviceTipo, number>> {
  return {
    computador: LIMITE_BASE.computador + (await extraSlots(subscriberId, "computador")),
    celular: LIMITE_BASE.celular + (await extraSlots(subscriberId, "celular")),
  };
}


/** Estado completo para administração interna. Nunca usar em tela do
 *  assinante: a regra do limite invisível continua valendo para ele. */
export async function adminDeviceStatus(sub: SubscriberRow) {
  const db = getDb();
  const ativos = await listSubscriberDevices(sub.id);
  const upgrades = await db
    .select()
    .from(schema.deviceUpgrades)
    .where(eq(schema.deviceUpgrades.subscriberId, sub.id))
    .orderBy(asc(schema.deviceUpgrades.createdAt));
  const extras = {
    computador: await extraSlots(sub.id, "computador"),
    celular: await extraSlots(sub.id, "celular"),
  };
  return {
    assinante: { id: sub.id, email: sub.email, nome: sub.nome || "", status: sub.status },
    base: { ...LIMITE_BASE },
    extras,
    limites: await effectiveLimits(sub.id),
    usados: {
      computador: ativos.filter((d) => d.tipo === "computador").length,
      celular: ativos.filter((d) => d.tipo === "celular").length,
    },
    dispositivos: ativos.map((d) => toPublicDevice(d, null)),
    upgrades: upgrades.map((u) => ({
      id: u.id,
      tipo: u.tipo,
      quantidade: u.quantidade,
      precoMensalCentavos: u.precoMensalCentavos,
      status: u.status,
      referencia: u.asaasPaymentId,
      criadoEm: u.createdAt.toISOString(),
    })),
  };
}

/** Libera uma vaga extra por ordem manual do dono, sem cobrança.
 *  A referência torna a operação idempotente: repetir a mesma ordem
 *  não soma outra vaga. */
export async function grantManualExtraSlot(
  sub: SubscriberRow,
  tipo: DeviceTipo,
  referencia: string,
): Promise<{ ok: boolean; created: boolean; message: string }> {
  const ref = referencia.trim();
  if (!/^[a-z0-9][a-z0-9_-]{7,79}$/i.test(ref)) {
    return { ok: false, created: false, message: "Referência inválida para a liberação manual." };
  }
  const paymentRef = `manual:${ref}`;
  const db = getDb();
  const existentes = await db
    .select()
    .from(schema.deviceUpgrades)
    .where(eq(schema.deviceUpgrades.asaasPaymentId, paymentRef))
    .limit(1);
  if (existentes[0]) {
    if (existentes[0].subscriberId === sub.id && existentes[0].tipo === tipo) {
      return { ok: true, created: false, message: "Esta vaga extra já estava liberada." };
    }
    return { ok: false, created: false, message: "Referência já usada em outra liberação." };
  }
  await db.insert(schema.deviceUpgrades).values({
    subscriberId: sub.id,
    email: sub.email,
    tipo,
    quantidade: 1,
    precoMensalCentavos: 0,
    status: "aprovada",
    asaasPaymentId: paymentRef,
  });
  return { ok: true, created: true, message: "Vaga extra liberada manualmente, sem cobrança." };
}

export type DeviceGateResult =
  | { allowed: true; device: DeviceRow; isNew: boolean }
  // Bloqueado: NAO devolve o limite nem quantos aparelhos ja existem
  // (regra do Felipe, 11/12/2026 — o assinante so descobre o limite
  // quando tenta ultrapassar, na janela "Limite de acessos"). So o
  // tipo do aparelho (para o botao "Compre aqui") e a lista de
  // aparelhos, para desconectar um e liberar a vaga.
  | {
      allowed: false;
      tipo: DeviceTipo;
      dispositivos: DevicePublic[];
    };

/** Porta de entrada do login: confere o aparelho e, se houver vaga,
 *  registra/atualiza o ultimo acesso. Sem deviceId (cliente antigo em
 *  cache), nao bloqueia ninguem — so nao registra o aparelho. */
export async function checkAndRegisterDevice(
  sub: SubscriberRow,
  deviceId: string | null | undefined,
  userAgent: string,
  tipoHint?: string,
): Promise<DeviceGateResult> {
  const db = getDb();
  if (!deviceId || !String(deviceId).trim()) {
    // Cliente sem identificador: deixa entrar (compatibilidade) sem
    // contar vaga. O cliente atual sempre envia o deviceId.
    return {
      allowed: true,
      isNew: false,
      device: {
        id: 0,
        subscriberId: sub.id,
        email: sub.email,
        deviceHash: "",
        tipo: "computador",
        nome: "",
        userAgent: "",
        revogado: 0,
        criadoEm: new Date(),
        ultimoAcesso: new Date(),
      } as DeviceRow,
    };
  }
  const hash = hashDeviceId(deviceId);
  const tipo = detectDeviceTipo(userAgent, tipoHint);
  const agora = new Date();
  const userAgentAtual = (userAgent ?? "").slice(0, 500);

  // O índice único é (assinante, aparelho), sem separar revogados.
  // Por isso a busca precisa enxergar também um aparelho desconectado:
  // se ele voltar e houver vaga, a mesma linha é reativada. Antes, a
  // busca só via ativos e o INSERT batia no índice único, derrubando
  // o login com erro genérico de internet (visto em 27/12/2026).
  const buscarExistente = async () =>
    (
      await db
        .select()
        .from(schema.subscriberDevices)
        .where(
          and(
            eq(schema.subscriberDevices.subscriberId, sub.id),
            eq(schema.subscriberDevices.deviceHash, hash),
          ),
        )
        .limit(1)
    )[0];

  const reativarOuAtualizar = async (existente: DeviceRow) => {
    const nomeAtual = existente.nome || defaultDeviceName(tipo);
    const nome =
      nomeAtual === defaultDeviceName("computador") ||
      nomeAtual === defaultDeviceName("celular")
        ? defaultDeviceName(tipo)
        : nomeAtual;
    const [device] = await db
      .update(schema.subscriberDevices)
      .set({
        email: sub.email,
        tipo,
        nome,
        userAgent: userAgentAtual,
        revogado: 0,
        ultimoAcesso: agora,
      })
      .where(eq(schema.subscriberDevices.id, existente.id))
      .returning();
    return device!;
  };

  const existente = await buscarExistente();
  if (existente && existente.revogado === 0 && existente.tipo === tipo) {
    const device = await reativarOuAtualizar(existente);
    return { allowed: true, device, isNew: false };
  }

  const limites = await effectiveLimits(sub.id);
  const limite = limites[tipo];
  const ativos = await listSubscriberDevices(sub.id);
  // Se o aparelho já estava ativo, mas classificado no outro tipo, ele
  // não ocupa vaga no tipo corrigido; os demais ativos continuam contando.
  const usados = ativos.filter(
    (d) => d.tipo === tipo && d.id !== existente?.id,
  ).length;
  if (!isContaDono(sub.email) && usados >= limite) {
    return {
      allowed: false,
      tipo,
      dispositivos: ativos.map((d) => toPublicDevice(d, hash)),
    };
  }

  if (existente) {
    const device = await reativarOuAtualizar(existente);
    return { allowed: true, device, isNew: false };
  }

  try {
    const [device] = await db
      .insert(schema.subscriberDevices)
      .values({
        subscriberId: sub.id,
        email: sub.email,
        deviceHash: hash,
        tipo,
        nome: defaultDeviceName(tipo),
        userAgent: userAgentAtual,
        revogado: 0,
        criadoEm: agora,
        ultimoAcesso: agora,
      })
      .returning();
    return { allowed: true, device: device!, isNew: true };
  } catch (e) {
    // Dois toques simultâneos no Entrar podem disputar o mesmo INSERT.
    // Quem perdeu a corrida reaproveita/reativa a linha já criada.
    const mensagem = e instanceof Error ? e.message : String(e);
    if (!mensagem.includes("UNIQUE constraint failed")) throw e;
    const concorrente = await buscarExistente();
    if (!concorrente) throw e;
    const device = await reativarOuAtualizar(concorrente);
    return { allowed: true, device, isNew: false };
  }
}

/** Renomeia um aparelho do assinante ("PC do escritorio", etc.). */
export async function renameDevice(
  subscriberId: number,
  deviceRowId: number,
  nome: string,
): Promise<{ ok: boolean; message: string; nome?: string }> {
  const clean = normalizeDeviceName(nome);
  if (!clean) return { ok: false, message: "Digite um nome para o aparelho." };
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.subscriberDevices)
    .where(
      and(
        eq(schema.subscriberDevices.id, deviceRowId),
        eq(schema.subscriberDevices.subscriberId, subscriberId),
        eq(schema.subscriberDevices.revogado, 0),
      ),
    )
    .limit(1);
  if (!rows[0]) return { ok: false, message: "Aparelho não encontrado." };
  await db
    .update(schema.subscriberDevices)
    .set({ nome: clean })
    .where(eq(schema.subscriberDevices.id, deviceRowId));
  return { ok: true, message: "Nome do aparelho salvo.", nome: clean };
}

/** Desconecta um aparelho: libera a vaga e derruba as sessoes dele. */
export async function revokeDevice(
  subscriberId: number,
  deviceRowId: number,
): Promise<{ ok: boolean; message: string }> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.subscriberDevices)
    .where(
      and(
        eq(schema.subscriberDevices.id, deviceRowId),
        eq(schema.subscriberDevices.subscriberId, subscriberId),
        eq(schema.subscriberDevices.revogado, 0),
      ),
    )
    .limit(1);
  if (!rows[0]) return { ok: false, message: "Aparelho não encontrado." };
  await db
    .update(schema.subscriberDevices)
    .set({ revogado: 1 })
    .where(eq(schema.subscriberDevices.id, deviceRowId));
  // Derruba as sessoes que nasceram neste aparelho (a sessao guarda o
  // hash do aparelho — ver auth.createSession).
  await db
    .delete(schema.sessions)
    .where(eq(schema.sessions.deviceHash, rows[0].deviceHash));
  return { ok: true, message: "Aparelho desconectado. A vaga foi liberada." };
}

/** Resumo para o painel: SO a lista de aparelhos. Regra do Felipe
 *  (11/12/2026): o painel NAO mostra o limite nem quantos faltam —
 *  nem limites, nem base, nem extras, nem contagem por tipo. */
export async function deviceSummary(subscriberId: number, currentHash: string | null) {
  const ativos = await listSubscriberDevices(subscriberId);
  return {
    dispositivos: ativos.map((d) => toPublicDevice(d, currentHash)),
  };
}
