// CAC News — testes das regras puras e da semente (sem rede): parse do RSS,
// classificação CAC x reação, e primeira carga com as 8 manchetes da prévia
// aprovada pelo Felipe em 11/12/2026.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

// Banco de teste isolado (DATA_DIR temporário, antes de importar o db).
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-cac-news-test-"));

const { getDb } = await import("./db");
const {
  CAC_NEWS_SEED,
  classifyNews,
  listCacNews,
  parseGoogleNewsDataP,
  parseOgImage,
  parseRss,
  seedCacNews,
} = await import("./cacNews");

describe("parse do RSS do Google Notícias", () => {
  test("extrai título, link, data e fonte; ignora item sem link", () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <item><title>PF apreende armas de CACs</title><link>https://exemplo.com/a</link>
      <pubDate>Wed, 10 Dec 2026 12:00:00 GMT</pubDate><source url="https://x">PF</source>
      <description>Resumo da notícia.</description></item>
      <item><title>Sem link</title><pubDate>Wed, 10 Dec 2026 12:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const items = parseRss(xml);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("PF apreende armas de CACs");
    expect(items[0].link).toBe("https://exemplo.com/a");
    expect(items[0].source).toBe("PF");
    expect(items[0].description).toBe("Resumo da notícia.");
  });

  test("decodifica CDATA e entidades HTML", () => {
    const xml = `<rss><channel><item><title><![CDATA[Homem reage a assalto & foge]]></title><link>https://exemplo.com/b</link></item></channel></rss>`;
    const items = parseRss(xml);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Homem reage a assalto & foge");
  });
});

describe("classificação CAC x reação a assalto", () => {
  test("título com CAC/CR/CRAF é CAC; resto é reação", () => {
    expect(classifyNews("PF revisa registros de CACs")).toBe("cac");
    expect(classifyNews("Renovação do CRAF começa em janeiro")).toBe("cac");
    expect(classifyNews("Colecionador é preso com armas")).toBe("cac");
    expect(classifyNews("Mulher reage a assalto com guarda-chuva")).toBe("reacao");
    expect(classifyNews("Homem é baleado ao reagir a assalto")).toBe("reacao");
  });
});

describe("semente da guia (prévia aprovada em 11/12/2026)", () => {
  test("primeira carga tem 8 notícias, 3 de CAC e 5 de reação, sem duplicar", async () => {
    const db = getDb();
    await seedCacNews(db);
    await seedCacNews(db);
    const { items } = await listCacNews(db);
    expect(items).toHaveLength(CAC_NEWS_SEED.length);
    expect(items.filter((i) => i.category === "cac")).toHaveLength(3);
    expect(items.filter((i) => i.category === "reacao")).toHaveLength(5);
    const urls = new Set(items.map((i) => i.url));
    expect(urls.size).toBe(items.length);
    expect(items.every((i) => i.title && i.source && i.url.startsWith("http"))).toBe(true);
  });
});

describe("foto da notícia (og:image)", () => {
  test("extrai og:image nas duas ordens de atributo e amplia a miniatura do Google", () => {
    expect(
      parseOgImage('<meta property="og:image" content="https://lh3.googleusercontent.com/abc=s0-w300-rw">'),
    ).toBe("https://lh3.googleusercontent.com/abc=s0-w800-rw");
    expect(
      parseOgImage('<meta content="https://exemplo.com/foto.jpg" property="og:image">'),
    ).toBe("https://exemplo.com/foto.jpg");
  });

  test("logo genérico do Google Notícias não é foto da notícia", () => {
    expect(
      parseOgImage(
        '<meta property="og:image" content="https://lh3.googleusercontent.com/J6_coFbogxhRI9iM864NL_liGXvsQp2AupsKei7z0cNNfDvGUmWUy20nuUhkREQyrpY4bEeIBuc=s0-w300-rw">',
      ),
    ).toBe("");
  });

  test("extrai carimbo e assinatura do data-p do Google Notícias", () => {
    const html =
      '<div data-p="%.@.&quot;CBMiabc&quot;,[null,null,1797198968,&quot;AcrgZTB2hlDt-CPy0oWAAiWqYYRr&quot;]"></div>';
    expect(parseGoogleNewsDataP(html)).toEqual({
      timestamp: 1797198968,
      signature: "AcrgZTB2hlDt-CPy0oWAAiWqYYRr",
    });
    expect(parseGoogleNewsDataP("<html></html>")).toBeNull();
  });

  test("sem og:image ou com URL não-https, devolve vazio", () => {
    expect(parseOgImage("<html><head><title>x</title></head>")).toBe("");
    expect(
      parseOgImage('<meta property="og:image" content="http://exemplo.com/f.jpg">'),
    ).toBe("");
  });
});
