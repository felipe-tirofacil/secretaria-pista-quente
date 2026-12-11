// Smoke test do limite de dispositivos por assinante (pedido do Felipe,
// 11/12/2026): sobe o servidor com DATA_DIR temporario, cria um
// assinante de teste direto no banco e percorre o fluxo — login em
// varios computadores ate o bloqueio, janela "Limite de acessos" com o
// texto exato (sem revelar o limite em numeros), renomear e desconectar
// no painel, liberar vaga pela tela de login, limite proprio do celular
// e upgrade Asaas ainda nao ligado.
// Uso: bun scripts/test-dispositivos.ts
// (o script sobe o servidor na porta 3124 e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import { rmSync, readFileSync, existsSync } from "node:fs";

process.env.DATA_DIR = "/tmp/dispositivos-smoke-data";
process.env.PORT = "3124";
process.env.KIWIFY_WEBHOOK_TOKEN = "token-teste";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/dispositivos-smoke-data", { recursive: true, force: true });

const BASE = "http://localhost:3124";
const TEXTO_EXATO =
  "Limite de acessos atingido. Para liberar este dispositivo, faça um upgrade no plano por R$ 10,77 por mês por dispositivo. Compre aqui e libere seu acesso!";
let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

await import("../server/src/index.ts");
await new Promise((r) => setTimeout(r, 800));

try {
  const db = getDb();
  const senhaHash = await hashPassword("Teste123!");
  await db.insert(schema.subscribers).values({
    email: "teste-dispositivos@exemplo.com", nome: "Assinante Teste",
    status: "ativa", senhaHash, plano: "mensal",
  });

  const login = async (deviceId: string, deviceTipo = "computador") => {
    const res = await fetch(`${BASE}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "teste-dispositivos@exemplo.com", password: "Teste123!", deviceId, deviceTipo }),
    });
    const data = (await res.json()) as any;
    const sc = res.headers.get("set-cookie");
    return { status: res.status, data, cookie: sc ? sc.split(";")[0]! : "" };
  };
  const call = async (cookie: string, path: string, body?: unknown, method = "POST") => {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: (await res.json()) as any };
  };

  check("healthz 200", ((await (await fetch(`${BASE}/healthz`)).json()) as any).ok === true);

  // 4 computadores entram; o 5o e bloqueado.
  let cookie = "";
  for (let i = 1; i <= 4; i++) {
    const r = await login(`pc-${i}`);
    check(`login computador ${i} ok`, r.data.ok === true, r.data.status ?? "");
    if (i === 1) cookie = r.cookie;
  }
  const mesmo = await login("pc-1");
  check("mesmo computador entra de novo sem gastar vaga", mesmo.data.ok === true);
  const bloqueado = await login("pc-5");
  check("5o computador bloqueado (403)", bloqueado.status === 403 && bloqueado.data.ok === false);
  check("janela com o texto exato", bloqueado.data.message === TEXTO_EXATO);
  check("resposta do bloqueio nao traz o limite", !("limite" in bloqueado.data) && !("usados" in bloqueado.data));
  check("resposta traz a lista de aparelhos", Array.isArray(bloqueado.data.dispositivos) && bloqueado.data.dispositivos.length === 4);

  // Painel: lista, sem limite nem contagem.
  const lista = await call(cookie, "/api/devices?deviceId=pc-1&deviceTipo=computador", undefined, "GET");
  check("GET /api/devices 200", lista.status === 200 && lista.data.ok === true);
  check("painel lista os 4 aparelhos", lista.data.dispositivos?.length === 4);
  check(
    "painel nao expoe limite nem contagem",
    !("limites" in lista.data) && !("usados" in lista.data) && !("base" in lista.data) && !("extras" in lista.data),
  );
  const pc2 = lista.data.dispositivos.find((d: any) => d.nome === "Computador" && d.id !== lista.data.dispositivos[0].id);
  const pc1 = lista.data.dispositivos.find((d: any) => d.atual === true) ?? lista.data.dispositivos[0];
  check("aparelho atual marcado", pc1.atual === true);

  // Renomear.
  const renomear = await call(cookie, `/api/devices/${pc1.id}/renomear`, { nome: "PC do escritório" });
  check("renomear aparelho", renomear.data.ok === true && renomear.data.nome === "PC do escritório");
  const lista2 = await call(cookie, "/api/devices?deviceId=pc-1&deviceTipo=computador", undefined, "GET");
  check(
    "nome novo aparece na lista",
    lista2.data.dispositivos.some((d: any) => d.id === pc1.id && d.nome === "PC do escritório"),
  );
  const renomearVazio = await call(cookie, `/api/devices/${pc1.id}/renomear`, { nome: "   " });
  check("renomear vazio recusado", renomearVazio.status === 400);
  const renomearOutro = await call(cookie, "/api/devices/999999/renomear", { nome: "Outro" });
  check("renomear aparelho inexistente recusado", renomearOutro.status === 400);

  // Desconectar libera a vaga: o 5o computador entra.
  const desconectar = await call(cookie, `/api/devices/${pc2.id}/desconectar`, {});
  check("desconectar aparelho libera a vaga", desconectar.data.ok === true);
  const entra5 = await login("pc-5");
  check("apos desconectar, o 5o computador entra", entra5.data.ok === true);

  // Liberar vaga pela tela de login (sem estar logado): encher de novo
  // e desconectar com e-mail + senha.
  await login("pc-6"); // 4o de novo? pcs ativos: pc-1, pc-3, pc-4, pc-5
  const bloqueado2 = await login("pc-7");
  check("computador extra bloqueado de novo", bloqueado2.status === 403);
  const lista3 = await call(cookie, "/api/devices?deviceId=pc-1&deviceTipo=computador", undefined, "GET");
  const alvo = lista3.data.dispositivos.find((d: any) => d.nome === "Computador");
  const liberarErrada = await fetch(`${BASE}/api/login/liberar-vaga`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-dispositivos@exemplo.com", password: "SenhaErrada1", deviceId: alvo.id }),
  });
  check("liberar vaga com senha errada recusado", liberarErrada.status === 400);
  const liberar = await fetch(`${BASE}/api/login/liberar-vaga`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-dispositivos@exemplo.com", password: "Teste123!", deviceId: alvo.id }),
  });
  const liberarData = (await liberar.json()) as any;
  check("liberar vaga com a senha certa", liberar.status === 200 && liberarData.ok === true);
  const entra7 = await login("pc-7");
  check("apos liberar pela tela de login, entra", entra7.data.ok === true);

  // Celular tem limite proprio: 2 entram, o 3o bloqueia.
  const cel1 = await login("cel-1", "celular");
  const cel2 = await login("cel-2", "celular");
  check("2 celulares entram", cel1.data.ok === true && cel2.data.ok === true);
  const cel3 = await login("cel-3", "celular");
  check("3o celular bloqueado", cel3.status === 403 && cel3.data.message === TEXTO_EXATO);
  check("bloqueio do celular nao traz o limite", !("limite" in cel3.data) && !("usados" in cel3.data));

  // Upgrade Asaas: sem chave, prepara e avisa — nada e cobrado.
  const upgrade = await call(cookie, "/api/devices/upgrade", { tipo: "computador" });
  check("upgrade sem chave Asaas: nao configurado", upgrade.data.configured === false && upgrade.data.checkoutUrl === null);
  check("upgrade avisa que ainda nao esta ligado", typeof upgrade.data.message === "string" && upgrade.data.message.includes("ainda não está ligado"));

  // Sem login, o painel nao abre.
  const semLogin = await fetch(`${BASE}/api/devices`);
  check("GET /api/devices sem login -> 401", semLogin.status === 401);

  // Bundle: janela, painel e botoes presentes; limite em numeros ausente.
  const distIndex = existsSync("client/dist/index.html")
    ? readFileSync("client/dist/index.html", "utf8")
    : "";
  const m = /\/main-[^"]+\.js/.exec(distIndex);
  check("client/dist existe com bundle", !!m, m?.[0] ?? "");
  if (m) {
    const bundle = await (await fetch(`${BASE}${m[0]}`)).text();
    check("bundle tem a janela Limite de acessos", bundle.includes("Limite de acessos"));
    check("bundle tem o texto exato", bundle.includes(TEXTO_EXATO));
    check("bundle tem o painel Dispositivos conectados", bundle.includes("Dispositivos conectados"));
    check("bundle tem Renomear e Desconectar", bundle.includes("Renomear") && bundle.includes("Desconectar"));
    check("bundle tem o botao Compre aqui", bundle.includes("Compre aqui"));
    check("bundle NAO mostra o limite em numeros", !bundle.includes("4 computadores") && !bundle.includes("2 celulares"));
    check("bundle NAO mostra contagem de aparelhos", !bundle.includes("Computadores:") && !bundle.includes("Celulares:"));
  }
} finally {
  process.exit(fail ? 1 : 0);
}
