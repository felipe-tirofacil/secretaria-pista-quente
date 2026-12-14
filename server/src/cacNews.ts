// ---------------------------------------------------------------------------
// CAC News (pedido do Felipe, 11/12/2026): notícias diárias sobre CAC e
// reação a assalto. Fonte: Google Notícias (RSS público, sem chave de API).
// O servidor busca as duas consultas uma vez por dia — na primeira leitura
// do dia — e guarda tudo no banco; a guia só lê o banco, nunca a internet
// direto. A URL é a chave: a mesma notícia nunca entra duas vezes.
// ---------------------------------------------------------------------------
import { desc, eq, like, or, sql } from "drizzle-orm";
import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";

export type CacNewsCategory = "cac" | "reacao" | "livre";

// Interesses que o assinante pode selecionar na guia (pedido do
// Felipe, 13/12/2026): o botão "Meus interesses" mostra estes temas;
// a lista passa a mostrar só notícias que falam dos temas escolhidos
// (palavras-chave no título/resumo). Sem nenhum selecionado, mostra tudo.
export const NEWS_INTERESTS = [
  { id: "cac", label: "CAC", keywords: ["cac", "craf", "colecionador", "atirador desportivo", "caçador", "sigma", "guia de trânsito", "guia de tráfego"] },
  { id: "reacao-assalto", label: "Reação a Assalto", keywords: ["assalto", "reagiu", "reage", "reagir", "roubo"] },
  { id: "clube-de-tiro", label: "Clube de tiro", keywords: ["clube de tiro", "estande", "competição", "campeonato", "prova de tiro"] },
  { id: "armas-apreendidas", label: "Armas Apreendidas", keywords: ["apreend", "apreensão", "arsenal", "arma apreendida", "armas apreendidas"] },
  { id: "legislacao-decretos", label: "Legislação e Decretos sobre Armas", keywords: ["decreto", "legislação", "portaria", "lei de armas", "estatuto do desarmamento", "regulament"] },
  { id: "porte", label: "Porte", keywords: ["porte de arma", "porte", "defesa pessoal"] },
  { id: "posse", label: "Posse", keywords: ["posse de arma", "posse", "sinarm", "autorização de compra"] },
] as const;

export type NewsInterestId = (typeof NEWS_INTERESTS)[number]["id"];

// Interesses livres (Felipe, 14/12/2026): o assinante escreve o tema,
// fixa na conta e a plataforma busca no Google Noticias. Ate 5 temas
// por assinante, 40 caracteres cada.
export function sanitizeCustomInterests(raw: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else {
    try { list = JSON.parse(String(raw ?? "[]")); } catch { list = []; }
    if (!Array.isArray(list)) list = [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of list) {
    const termo = String(v).replace(/[\u0000-\u001f<>"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
    const chave = termo.toLowerCase();
    if (termo.length < 3 || seen.has(chave)) continue;
    seen.add(chave);
    out.push(termo);
    if (out.length >= 5) break;
  }
  return out;
}

export function sanitizeInterests(raw: unknown): NewsInterestId[] {
  const valid = new Set<string>(NEWS_INTERESTS.map((i) => i.id));
  const list = Array.isArray(raw) ? raw : String(raw ?? "").split(",");
  return [...new Set(list.map((v) => String(v).trim()).filter((v) => valid.has(v)))] as NewsInterestId[];
}

export type CacNewsItem = {
  id: number;
  title: string;
  summary: string;
  category: CacNewsCategory;
  source: string;
  url: string;
  imageUrl: string;
  publishedAt: string;
};

export const CAC_NEWS_REFRESH_MS = 24 * 60 * 60 * 1000; // 1 dia
export const CAC_NEWS_MAX_ITEMS = 80; // 40 por categoria — uma história
// grande num dia só (ex.: o caso do CAC em Cuiabá) não espreme a outra.
const GOOGLE_NEWS_RSS =
  "https://news.google.com/rss/search?q={q}&hl=pt-BR&gl=BR&ceid=BR:pt-419";

// Manchetes reais da prévia aprovada pelo Felipe em 11/12/2026
// (artefato `previa-noticias-cac-e-reacao-a-assalto`) — primeira carga da
// guia; a atualização diária substitui o conteúdo por notícias novas.
export const CAC_NEWS_SEED: {
  title: string;
  summary: string;
  category: CacNewsCategory;
  source: string;
  url: string;
  publishedAt: string;
}[] = [
  {
    title: "PF apreende armas, munições e acessórios em Rondônia e no Acre",
    summary:
      "Operação Guardiões de Fogo mira CRs de CAC obtidos ou mantidos em desacordo com os requisitos de idoneidade. Foram 7 mandados de busca e apreensão, com 2 armas e 561 munições apreendidas.",
    category: "cac",
    source: "Polícia Federal · gov.br",
    url: "https://www.gov.br/pf/pt-br/assuntos/noticias/2026/12/pf-apreende-armas-municoes-e-acessorios-no-acre-e-em-rondonia",
    publishedAt: "2026-12-10T12:00:00.000Z",
  },
  {
    title: "Armada com um banquinho, atendente reage a assalto e faz criminoso fugir",
    summary:
      "Em farmácia de Londrina (PR), atendente avançou com um banquinho contra assaltante armado com faca; a proprietária ajudou com um porrete e o criminoso fugiu sem levar nada. Ninguém se feriu.",
    category: "reacao",
    source: "Maringá FM",
    url: "https://maringafm.com.br/noticia/armada-com-um-banquinho-atendente-reage-a-assalto-e-faz-criminoso-fugir-veja-o-video",
    publishedAt: "2026-12-11T12:00:00.000Z",
  },
  {
    title:
      "PF revisa registros de CACs e apura possíveis desvios de armas para o crime organizado",
    summary:
      "Revisão acontece na renovação obrigatória dos CRAFs — cerca de 80 mil pedidos por mês, com prazos escalonados até julho de 2027. Quem não renovar pode ter o CR cancelado e responder por posse ilegal.",
    category: "cac",
    source: "Rede MRio",
    url: "https://redemrio.com.br/pf-revisa-registros-de-cacs-e-apura-possiveis-desvios-de-armas-para-o-crime-organizado/",
    publishedAt: "2026-12-09T12:00:00.000Z",
  },
  {
    title: "Homem de 68 anos é assassinado ao reagir a assalto em sua casa",
    summary:
      "Idoso foi baleado durante invasão à residência em Conceição da Barra (ES) e morreu após três dias internado. Segundo a família, ele teria tentado reagir; a casa já havia sido invadida antes.",
    category: "reacao",
    source: "Sudeste Notícias",
    url: "https://sudestenoticias.com.br/2026/12/10/homem-de-68-anos-e-assassinado-ao-reagir-a-assalto-em-sua-casa/",
    publishedAt: "2026-12-10T12:00:00.000Z",
  },
  {
    title: "Quem é Eduardo Ferraz, CAC suspeito de matar PM em Cuiabá",
    summary:
      "Colecionador, atirador e caçador de 50 anos é o principal suspeito de matar um sargento da PM após discussão entre vizinhos em condomínio de Cuiabá (MT). Foi preso em flagrante.",
    category: "cac",
    source: "NC News",
    url: "https://ncnews.com.br/2026/12/10/quem-e-eduardo-ferraz-sargento-cac-cuiaba/",
    publishedAt: "2026-12-10T12:00:00.000Z",
  },
  {
    title:
      "Homem é empurrado em tentativa de assalto e morre atropelado por ônibus em Fortaleza",
    summary:
      "Vítima reagiu ao ser abordada em parada de ônibus no Centro de Fortaleza, foi empurrada para a pista e atingida por um ônibus. Os criminosos fugiram.",
    category: "reacao",
    source: "Rádio Jovem Gospel",
    url: "https://radiojovemgospel.redederadio.com.br/news/viewAuto/homem-e-empurrado-em-tentativa-de-assalto-e-morre-atropelado-por-onibus-em-fortaleza",
    publishedAt: "2026-12-10T12:00:00.000Z",
  },
  {
    title:
      "Mulher reage a assalto e bate em suspeitos com guarda-chuva no litoral de SP",
    summary:
      "Empresária de 47 anos, acompanhada do filho de 7 anos, enfrentou dois suspeitos de bicicleta em São Vicente (SP) e os fez fugir sem levar nada.",
    category: "reacao",
    source: "Rádio Paranaense",
    url: "https://radiowebparanaensederiubonitopr.suamidia.net/news/viewAuto/mulher-reage-a-assalto-e-bate-em-suspeitos-com-guardachuva-no-litoral-de-sp-video",
    publishedAt: "2026-11-28T12:00:00.000Z",
  },
  {
    title:
      "Mulher reage a assalto, derruba suspeito de moto e evita roubo de bolsa em Ivaiporã",
    summary:
      "Moradora entrou em luta corporal com o assaltante no centro de Ivaiporã (PR), derrubou o suspeito da moto e impediu o roubo da bolsa. Ele fugiu.",
    category: "reacao",
    source: "The Insider",
    url: "https://www.theinsider.com.br/brasil/mulher-reage-a-assalto-derruba-suspeito-de-moto-e-evita-roubo-de-bolsa-em-ivaipo",
    publishedAt: "2026-11-26T12:00:00.000Z",
  },
];

type RssItem = { title: string; link: string; pubDate: string; source: string; description: string };

export function parseRss(xml: string): RssItem[] {
  const items: RssItem[] = [];
  for (const block of xml.match(/<item>([\s\S]*?)<\/item>/g) ?? []) {
    const tag = (name: string) => {
      const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
      if (!m) return "";
      return m[1]
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&nbsp;/gi, " ")
        .replace(/&#39;|&apos;/g, "'")
        .trim();
    };
    const title = tag("title");
    const link = tag("link");
    if (!title || !link) continue;
    const description = tag("description")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    items.push({ title, link, pubDate: tag("pubDate"), source: tag("source"), description });
  }
  return items;
}

// CAC = fala de CAC/CR/CRAF/colecionador/atirador/caçador ou de arma de fogo
// no contexto de registro; o resto da busca de assalto é reação.
export function classifyNews(title: string): CacNewsCategory {
  return /\b(cacs?|cr|craf|colecionador|atirador|caçador|cacador)\b/i.test(title)
    ? "cac"
    : "reacao";
}

function rssUrl(query: string): string {
  return GOOGLE_NEWS_RSS.replace("{q}", encodeURIComponent(query));
}

async function fetchRss(query: string): Promise<RssItem[]> {
  const res = await fetch(rssUrl(query), {
    headers: { "User-Agent": "Mozilla/5.0 (Tiro Facil Secretaria)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Google Notícias devolveu ${res.status}`);
  return parseRss(await res.text());
}

// Foto da notícia (pedido do Felipe, 13/12/2026): o RSS do Google
// Notícias não traz imagem, mas a página do link traz og:image — a
// foto que a fonte escolheu para a matéria. O servidor busca essa
// foto na atualização diária e guarda a URL; a guia mostra a foto no
// cartão. Sem foto, o cartão sai com o bloco azul-marinho padrão.
// Logo genérico do Google Notícias: é o og:image da página do Google,
// igual para todas as matérias (visto pelo Felipe em 13/12/2026 na
// janela flutuante). Nunca é a foto da notícia.
export const GOOGLE_NEWS_LOGO_HASH = "J6_coFbogxhRI9iM864NL";
export function isFotoGenericaGoogle(url: string): boolean {
  return (url ?? "").includes(GOOGLE_NEWS_LOGO_HASH);
}

function limparUrlFoto(url: string): string {
  const limpa = url
    .replace(/&#0?38;/g, "&")
    .replace(/&#x26;/gi, "&")
    .replace(/&amp;/g, "&")
    .trim();
  if (!/^https:\/\//i.test(limpa)) return "";
  if (isFotoGenericaGoogle(limpa)) return "";
  return limpa.replace(/=s0-w\d+-rw$/, "=s0-w800-rw").slice(0, 800);
}

export function parseOgImage(html: string): string {
  // Candidatas na ordem de preferência: a foto real da matéria costuma
  // estar no twitter:image quando o og:image é uma arte gerada com a
  // manchete por cima (ex.: Metrovale, visto em 13/12/2026) — nesse
  // caso o twitter:image, que é a foto limpa, vem primeiro.
  const og =
    html.match(/<meta[^>]+property=["']og:image(?::url)?["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::url)?["']/i)?.[1] ??
    "";
  const twitter =
    html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i)?.[1] ??
    "";
  const ogLimpa = limparUrlFoto(og);
  const twitterLimpa = limparUrlFoto(twitter);
  const ogEhArteGerada = /orshot|dynamic-url/i.test(ogLimpa);
  if (ogEhArteGerada && twitterLimpa) return twitterLimpa;
  if (ogLimpa) return ogLimpa;
  if (twitterLimpa) return twitterLimpa;
  // Sem meta de foto: primeira imagem grande do corpo da matéria,
  // ignorando logo, ícone e pixel de rastreamento.
  const imgs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)]
    .map((m) => limparUrlFoto(m[1]))
    .filter(
      (u) =>
        u &&
        /\.(jpe?g|png|webp)(\?|$)/i.test(u) &&
        !/logo|icon|avatar|facebook\.com\/tr|pixel|sprite/i.test(u),
    );
  return imgs[0] ?? "";
}

const UA_NAVEGADOR =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// O link do RSS é do Google Notícias, e a página dele só tem o logo
// genérico. Para achar a foto de verdade é preciso resolver o link
// até a matéria na fonte: a página do artigo traz assinatura e
// carimbo (data-p) e o serviço interno do Google devolve a URL real.
export function parseGoogleNewsDataP(html: string): {
  timestamp: number;
  signature: string;
} | null {
  const m = html.match(/data-p="([^"]+)"/);
  if (!m) return null;
  const raw = m[1].replace(/&quot;/g, '"');
  const fim = raw.match(/,(\d{9,}),"([^"]+)"\]$/);
  if (!fim) return null;
  return { timestamp: Number(fim[1]), signature: fim[2] };
}

async function resolverUrlFonte(url: string): Promise<string> {
  const idMatch = url.match(/news\.google\.com\/(?:rss\/)?articles\/([^/?#]+)/);
  if (!idMatch) return url;
  const id = idMatch[1];
  const pageRes = await fetch(
    `https://news.google.com/articles/${id}?hl=pt-BR&gl=BR&ceid=BR:pt-419`,
    { headers: { "User-Agent": UA_NAVEGADOR }, signal: AbortSignal.timeout(10_000) },
  );
  if (!pageRes.ok) return "";
  const cookies = (pageRes.headers.getSetCookie?.() ?? [])
    .map((c) => c.split(";")[0])
    .join("; ");
  const dados = parseGoogleNewsDataP(await pageRes.text());
  if (!dados) return "";
  const payload = [
    "Fbv4je",
    `["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],"X","X",1,[1,1,1],1,1,null,0,0,null,0],"${id}",${dados.timestamp},"${dados.signature}"]`,
  ];
  const res = await fetch(
    "https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=Fbv4je",
    {
      method: "POST",
      headers: {
        "User-Agent": UA_NAVEGADOR,
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        ...(cookies ? { Cookie: cookies } : {}),
      },
      body: new URLSearchParams({ "f.req": JSON.stringify([[payload]]) }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) return "";
  const text = await res.text();
  for (const line of text.split("\n")) {
    try {
      const j = JSON.parse(line);
      const inner = j?.[0]?.[2];
      if (inner) {
        const arr = JSON.parse(inner);
        if (typeof arr?.[1] === "string" && /^https:\/\//.test(arr[1])) {
          return arr[1];
        }
      }
    } catch {
      // linha que não é JSON: segue procurando
    }
  }
  return "";
}

async function fetchOgImage(
  url: string,
): Promise<{ foto: string; fonte: string }> {
  try {
    const fonte = await resolverUrlFonte(url);
    if (!fonte) return { foto: "", fonte: "" };
    const res = await fetch(fonte, {
      headers: {
        "User-Agent": UA_NAVEGADOR,
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
      signal: AbortSignal.timeout(10_000),
      redirect: "follow",
    });
    if (!res.ok) return { foto: "", fonte };
    const html = (await res.text()).slice(0, 2_000_000);
    return { foto: parseOgImage(html), fonte };
  } catch {
    return { foto: "", fonte: "" };
  }
}

// Busca as fotos das notícias sem foto (novas e antigas), poucas por
// vez para não martelar as fontes. Falha de uma não trava as outras.
async function preencherFotos(db: Db, limite = 80): Promise<number> {
  const semFoto = await db
    .select({
      id: schema.cacNews.id,
      url: schema.cacNews.url,
      imageUrl: schema.cacNews.imageUrl,
    })
    .from(schema.cacNews)
    .where(
      or(
        eq(schema.cacNews.imageUrl, ""),
        like(schema.cacNews.imageUrl, `%${GOOGLE_NEWS_LOGO_HASH}%`),
        like(schema.cacNews.imageUrl, "%orshot%"),
        like(schema.cacNews.imageUrl, "%&#038;%"),
        // Link ainda do Google: resolve para a fonte mesmo se já
        // tiver foto, para o "Ler na fonte" não dar erro 400.
        like(schema.cacNews.url, "%news.google.com%"),
      ),
    )
    .orderBy(desc(schema.cacNews.publishedAt))
    .limit(limite);
  let preenchidas = 0;
  const fila = [...semFoto];
  async function trabalhador() {
    for (;;) {
      const item = fila.shift();
      if (!item) return;
      const { foto, fonte } = await fetchOgImage(item.url);
      if (!foto && isFotoGenericaGoogle(item.imageUrl ?? "")) {
        await db
          .update(schema.cacNews)
          .set({ imageUrl: "" })
          .where(eq(schema.cacNews.id, item.id));
      }
      if (foto || fonte) {
        // Grava a foto e troca o link do Google pelo link direto da
        // matéria: "Ler na fonte" abre a fonte, sem passar pelo
        // Google (que às vezes devolve erro 400 no link dele).
        await db
          .update(schema.cacNews)
          .set({
            ...(foto ? { imageUrl: foto } : {}),
            ...(fonte && fonte !== item.url ? { url: fonte.slice(0, 2000) } : {}),
          })
          .where(eq(schema.cacNews.id, item.id))
          .catch(() => {
            // URL da fonte já existe em outra linha: grava só a foto.
            return db
              .update(schema.cacNews)
              .set({ imageUrl: foto })
              .where(eq(schema.cacNews.id, item.id));
          });
        if (foto) preenchidas += 1;
      }
    }
  }
  await Promise.all([
    trabalhador(),
    trabalhador(),
    trabalhador(),
    trabalhador(),
    trabalhador(),
    trabalhador(),
  ]);
  console.log(
    `[cac-news] fotos: ${preenchidas}/${semFoto.length} notícias ganharam foto`,
  );
  return preenchidas;
}

export function toCacNewsItem(
  row: typeof schema.cacNews.$inferSelect,
): CacNewsItem {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary.replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim(),
    category: row.category,
    source: row.source,
    url: row.url,
    imageUrl: isFotoGenericaGoogle(row.imageUrl ?? "") ? "" : (row.imageUrl ?? ""),
    publishedAt: row.publishedAt.toISOString(),
  };
}

type Db = BunSQLiteDatabase<typeof schema>;

export async function seedCacNews(db: Db): Promise<void> {
  const existing = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.cacNews);
  if ((existing[0]?.n ?? 0) > 0) return;
  const now = new Date();
  for (const item of CAC_NEWS_SEED) {
    await db
      .insert(schema.cacNews)
      .values({
        title: item.title,
        summary: item.summary,
        category: item.category,
        source: item.source,
        url: item.url,
        publishedAt: new Date(item.publishedAt),
        fetchedAt: now,
      })
      .onConflictDoNothing();
  }
}

// Busca as duas consultas no Google Notícias e grava as novas. Devolve
// quantas entraram. Nunca apaga a semente por falha de rede — se a busca
// falhar, a guia continua mostrando o que já tem.
export async function refreshCacNews(db: Db): Promise<{ added: number }> {
  // Linhas antigas com o link do Google cortado em 500 caracteres
  // (erro 400 ao clicar, visto pelo Felipe em 13/12/2026): apaga para
  // a busca abaixo trazer a notícia de novo, com o link inteiro.
  await db
    .delete(schema.cacNews)
    .where(
      sql`length(${schema.cacNews.url}) = 500 AND ${schema.cacNews.url} LIKE '%news.google.com%'`,
    )
    .catch(() => {});
  // Fotos primeiro: as notícias que já estão na lista ganham foto sem
  // esperar a busca de notícias novas (e mesmo se ela falhar).
  await preencherFotos(db).catch(() => 0);
  const [cacItems, reacaoItems] = await Promise.all([
    // No Google Notícias, vários termos sem OR viram E — por isso as
    // consultas usam OR. "CAC-40" é bolsa, não CAC: cai no bloqueio abaixo.
    fetchRss('CAC OR CRAF OR "registro de arma" OR "colecionador atirador"'),
    fetchRss('"reagiu a assalto" OR "reage a assalto" OR "reagir a assalto" OR "reação a assalto"'),
  ]);
  const now = new Date();
  let added = 0;
  const seen = new Set<string>();
  for (const [items, category] of [
    [cacItems, "cac"],
    [reacaoItems, "reacao"],
  ] as const) {
    for (const item of items) {
      const url = item.link.split("?")[0];
      if (seen.has(url)) continue;
      seen.add(url);
      const title = item.title.replace(/ - [^-]+$/, "");
      const published = item.pubDate ? new Date(item.pubDate) : now;
      if (Number.isNaN(published.getTime())) continue;
      // Fora do assunto: a busca de CAC traz esporte ("atirador" de futebol)
      // e a de assalto traz política — só entra o que fala de arma/CAC ou
      // de reação a assalto de verdade.
      const hay = `${title} ${item.source}`.toLowerCase();
      const onTopic =
        category === "cac"
          ? !/\b(cac-?40|bolsa|ibovespa|wall street|dow jones|índice bovespa)\b/.test(hay) &&
            /\b(cacs?|craf|\bcr\b|colecionador|caçador|atirador desportivo|arma de fogo|porte de arma|registro de arma)\b/.test(
              hay,
            )
          : /\b(assalto|assaltante|roubo|reagiu|reagir)\b/.test(hay);
      if (!onTopic) continue;
      const res = await db
        .insert(schema.cacNews)
        .values({
          title: title.slice(0, 300),
          summary: item.description.slice(0, 400),
          category,
          source: item.source.slice(0, 120),
          url: url.slice(0, 2000),
          publishedAt: published,
          fetchedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: schema.cacNews.id });
      if (res.length > 0) added += 1;
    }
  }
  // Guarda só as mais recentes, 40 por categoria; notícia velha (45+ dias)
  // sai da lista.
  const cutoff = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);
  await db
    .delete(schema.cacNews)
    .where(sql`${schema.cacNews.publishedAt} < ${cutoff.getTime()}`);
  for (const category of ["cac", "reacao"] as const) {
    const rows = await db
      .select({ id: schema.cacNews.id })
      .from(schema.cacNews)
      .where(eq(schema.cacNews.category, category))
      .orderBy(desc(schema.cacNews.publishedAt));
    for (const extra of rows.slice(CAC_NEWS_MAX_ITEMS / 2)) {
      await db.delete(schema.cacNews).where(eq(schema.cacNews.id, extra.id));
    }
  }
  // Interesses livres de todos os assinantes: busca cada tema distinto
  // (teto de 20 temas por rodada) e guarda como categoria "livre".
  added += await buscarInteressesLivres(db).catch(() => 0);
  // Fotos das notícias novas e das antigas que ainda não têm.
  await preencherFotos(db).catch(() => 0);
  return { added };
}

export async function buscarInteressesLivres(
  db: Db,
  termosForcados?: string[],
): Promise<number> {
  let termos = termosForcados ?? [];
  if (!termosForcados) {
    const subs = await db
      .select({ custom: schema.subscribers.newsCustomInterests })
      .from(schema.subscribers);
    const distintos = new Map<string, string>();
    for (const sub of subs)
      for (const termo of sanitizeCustomInterests(sub.custom))
        distintos.set(termo.toLowerCase(), termo);
    termos = [...distintos.values()].slice(0, 20);
  }
  const now = new Date();
  let added = 0;
  for (const termo of termos.slice(0, 20)) {
    const items = await fetchRss(`"${termo}"`).catch(() => []);
    for (const item of items.slice(0, 15)) {
      const url = item.link.split("?")[0];
      const title = item.title.replace(/ - [^-]+$/, "");
      const published = item.pubDate ? new Date(item.pubDate) : now;
      if (Number.isNaN(published.getTime())) continue;
      const res = await db
        .insert(schema.cacNews)
        .values({
          title: title.slice(0, 300),
          summary: item.description.slice(0, 400),
          category: "livre",
          source: item.source.slice(0, 120),
          url: url.slice(0, 2000),
          publishedAt: published,
          fetchedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: schema.cacNews.id });
      if (res.length > 0) added += 1;
    }
  }
  // Teto das livres: 60 mais recentes.
  const livres = await db
    .select({ id: schema.cacNews.id })
    .from(schema.cacNews)
    .where(eq(schema.cacNews.category, "livre"))
    .orderBy(desc(schema.cacNews.publishedAt));
  for (const extra of livres.slice(60))
    await db.delete(schema.cacNews).where(eq(schema.cacNews.id, extra.id));
  await preencherFotos(db).catch(() => 0);
  return added;
}

let refreshRunning: Promise<{ added: number }> | null = null;
let lastPhotoBackfillAt = 0;

export async function listCacNews(db: Db): Promise<{
  items: CacNewsItem[];
  updatedAt: string | null;
}> {
  await seedCacNews(db);
  const rows = await db
    .select()
    .from(schema.cacNews)
    .orderBy(desc(schema.cacNews.publishedAt))
    .limit(CAC_NEWS_MAX_ITEMS + 60);
  const updatedAt =
    rows.length > 0
      ? new Date(Math.max(...rows.map((r) => r.fetchedAt.getTime()))).toISOString()
      : null;
  // Atualização diária: se a última busca tem mais de 24h, busca de novo em
  // segundo plano — a leitura nunca espera a rede.
  const lastFetch = updatedAt ? new Date(updatedAt).getTime() : 0;
  // Notícias recentes sem foto (ex.: logo depois de a foto entrar no
  // sistema): busca as fotos em segundo plano, no máximo 1x a cada
  // 5 minutos, até preencher todas.
  const semFotoRecente = rows
    .slice(0, 40)
    .some(
      (r) =>
        !r.imageUrl ||
        isFotoGenericaGoogle(r.imageUrl) ||
        /orshot|&#038;/.test(r.imageUrl) ||
        r.url.includes("news.google.com"),
    );
  const precisaFotos =
    semFotoRecente && Date.now() - lastPhotoBackfillAt > 5 * 60 * 1000;
  if (precisaFotos) lastPhotoBackfillAt = Date.now();
  const temLinkCortado = rows.some(
    (r) => r.url.length === 500 && r.url.includes("news.google.com"),
  );
  if (
    (Date.now() - lastFetch > CAC_NEWS_REFRESH_MS ||
      precisaFotos ||
      temLinkCortado) &&
    !refreshRunning
  ) {
    refreshRunning = refreshCacNews(db).finally(() => {
      refreshRunning = null;
    });
    refreshRunning.catch(() => {});
  }
  return { items: rows.map(toCacNewsItem), updatedAt };
}
