// ---------------------------------------------------------------------------
// Gerador de pagina do instrutor por TEMPLATE.
// No artefato original, tocar em "Criar minha pagina agora" acionava um
// agente Muse (ctx.agent.spawnTask) que criava a pagina publica seguindo o
// MODELO OFICIAL UNICO: o layout da pagina premium do Felipe Cruz, igual
// para todos os instrutores, sem excecao. Fora do Muse nao ha agente —
// entao a criacao vira geracao a partir de um template.
//
// ESTADO DESTE ARQUIVO: esqueleto funcional com o HTML minimo seguindo a
// estrutura do modelo oficial (11 secoes, na ordem exata). O HTML visual
// completo da premium — o artefato `formulario-de-laudo-de-tiro-premium`
// (hero azul-marinho, capa, cartoes de armas com caixa branca, prateleira
// de produtos, FAQ etc.) — AINDA PRECISA ser extraido desse artefato e
// colado em `template/premium.html` com os placeholders {{NOME}},
// {{SLUG}}, {{WHATSAPP}}, {{INSTAGRAM}}, {{PORTARIA}}, {{CIDADE_UF}},
// {{CLUBE}}, {{ARMAS}}, {{FOTO_PERFIL}}, {{FOTO_CAPA}} e
// {{LINKS_AFILIADOS}}. Ver client/README.md e o README principal.
// Ate la, a pagina gerada e valida e publica, mas com visual simples.
// ---------------------------------------------------------------------------
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./db";

export interface PageData {
  nome: string;
  slug: string;
  whatsapp: string;
  instagram: string;
  portaria: string;
  cidade: string;
  uf: string;
  clubes: string[];
  armas: { nome: string; fotoUrl?: string | null }[];
  fotoPerfilUrl: string | null;
  fotoCapaUrl: string | null;
  linkAfiliado: string;
  affiliateLinks: { essencial: string; avancado: string; video: string; combo: string };
}

export const OFFICIAL_MODEL_SECTIONS = [
  "Hero azul-marinho (logo Tiro Facil, capa, foto de perfil, selo 'LAUDOS: Clube de Tiro [clube]')",
  "Seus dados",
  "Endereco",
  "Agendamento (armas em caixa branca + painel 'Conheca a arma')",
  "Laudo psicologico",
  "Despachante",
  "Prepare-se para o dia do laudo (2 apostilas oficiais da PF + prateleira de produtos)",
  "Revisao e envio (ficha para o WhatsApp)",
  "O que levar no dia",
  "Perguntas frequentes",
  "Rodape",
] as const;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function generatePageHtml(d: PageData): string {
  const clube = d.clubes[0] ?? "";
  const armas = d.armas.map((a) => `<li>${esc(a.nome)}</li>`).join("");
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Laudo de tiro — ${esc(d.nome)} | Tiro Fácil</title>
<style>body{font-family:system-ui,sans-serif;margin:0;background:#0a2540;color:#fff}
header{padding:2rem 1rem;text-align:center}section{background:#fff;color:#111;margin:1rem auto;max-width:720px;padding:1.5rem;border-radius:12px}
h1{margin:.5rem 0}.badge{display:inline-block;background:#1d4ed8;color:#fff;padding:.3rem .8rem;border-radius:999px}</style>
</head><body>
<header><p>TIRO FÁCIL</p><h1>${esc(d.nome)}</h1>
<p>Instrutor de Armamento e Tiro — IAT credenciado na Polícia Federal${d.portaria ? ` ${esc(d.portaria)}` : ""}</p>
${clube ? `<span class="badge">LAUDOS: Clube de Tiro ${esc(clube.replace(/^\s*clube de tiro\s+/i, ""))}</span>` : ""}
${d.instagram ? `<p>${esc(d.instagram)}</p>` : ""}</header>
<main>
<section><h2>Seus dados</h2><p>Preencha a ficha para agendar o seu laudo de tiro.</p></section>
<section><h2>Endereço</h2><p>${esc(d.cidade)}${d.uf ? `/${esc(d.uf)}` : ""}</p></section>
<section><h2>Agendamento</h2><p>Local: ${esc(clube)} — horário padrão 10:30.</p><ul>${armas}</ul></section>
<section><h2>Laudo psicológico</h2><p>Informe se já tem o laudo em PDF ou se ainda não fez.</p></section>
<section><h2>Despachante</h2><p>Informe o despachante, se tiver.</p></section>
<section><h2>Prepare-se para o dia do laudo</h2><p>Apostilas oficiais da Polícia Federal e simulado da prova teórica.</p></section>
<section><h2>Revisão e envio</h2><p>A ficha é enviada pelo WhatsApp para ${esc(d.whatsapp)}.</p></section>
<section><h2>O que levar no dia</h2><p>Documento com foto e laudo psicológico.</p></section>
<section><h2>Perguntas frequentes</h2><p>Dúvidas sobre o laudo de tiro.</p></section>
</main>
<footer style="text-align:center;padding:1rem">Tiro Fácil — Criado pelo IAT ${esc(d.nome)}</footer>
</body></html>`;
}

/** Gera a pagina estatica em DATA_DIR/pages/<slug>/index.html e devolve a URL. */
export function generateInstructorPage(d: PageData): { url: string; filePath: string } {
  const dir = join(dataDir(), "pages", d.slug);
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, "index.html");
  writeFileSync(filePath, generatePageHtml(d), "utf8");
  const base = (process.env.BASE_URL ?? "https://secretaria.tirofacil.com.br").replace(/\/$/, "");
  return { url: `${base}/paginas/${d.slug}/`, filePath };
}
