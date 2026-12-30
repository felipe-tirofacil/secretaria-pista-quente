// MAGO Studio · comparativo dos 11 alunos (30/12/2026).
// Só lê: confere pasta/URL local, capa, logo, abas da página atual e os
// treinos em treinos-painel.json. Não altera nada, não chama rede.
// Uso: bun studio-comparar.ts   (também roda com node >= 22)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));

// Mesma ordem e mesmos slugs do ALUNAS em server.ts e do treinos-painel.json.
// URL atual de cada aluno é /<slug>/ e não muda na migração.
const ALUNOS: Array<{ slug: string; nome: string }> = [
  { slug: "vitoriagomes", nome: "Vitória Gomes Mota" },
  { slug: "thamyresbaumgratz", nome: "Thamyres Baumgratz" },
  { slug: "claudiobergami", nome: "Claudio Bergami" },
  { slug: "talitaramos", nome: "Talita Ramos" },
  { slug: "douglasfreitas", nome: "Douglas Freitas" },
  { slug: "anacecilia", nome: "Ana Cecília Santana Beltrão Lima" },
  { slug: "thamyresmotta", nome: "Thamyres S Motta" },
  { slug: "eduardoalves", nome: "Eduardo dos Santos Alves" },
  { slug: "anarangel", nome: "Ana Carolina Rangel" },
  { slug: "leonardoteixeira", nome: "Leonardo Teixeira" },
  { slug: "leandrobarriga", nome: "Leandro Barriga" },
];

type Divisao = { letra?: string; nome?: string; exercicios?: unknown[] };
type Plano = {
  atual?: { titulo?: string; divisoes?: Divisao[] };
  futuros?: Array<{ titulo?: string }>;
};

function lerJson(caminho: string): Record<string, Plano> {
  try {
    return JSON.parse(readFileSync(caminho, "utf8")) as Record<string, Plano>;
  } catch {
    return {};
  }
}

function unicos(valores: string[]): string[] {
  return [...new Set(valores)];
}

const painel = lerJson(join(ROOT, "treinos-painel.json"));
const problemas: string[] = [];
const linhas: string[] = [];

for (const { slug, nome } of ALUNOS) {
  const pasta = join(ROOT, slug);
  const index = join(pasta, "index.html");
  const assets = join(pasta, "assets");
  const temPasta = existsSync(pasta) && statSync(pasta).isDirectory();
  const temIndex = existsSync(index);
  const qtdAssets = existsSync(assets) ? readdirSync(assets).length : 0;
  const html = temIndex ? readFileSync(index, "utf8") : "";

  const abas = unicos([...html.matchAll(/data-tab="([A-Z])"/g)].map((m) => m[1]));
  const guias = unicos([...html.matchAll(/data-guia="([a-z]+)"/g)].map((m) => m[1]));
  const capa = html.match(/src="assets\/(capa[^"]*)"/)?.[1] ?? "";
  const capaExiste = capa !== "" && existsSync(join(assets, capa));
  const logoExiste = existsSync(join(assets, "logo-mago.png"));
  const temEX = html.includes("var EX=");
  const temNomes = html.includes("var NOMES=");

  const plano = painel[slug];
  const divisoes = plano?.atual?.divisoes ?? [];
  const letrasPainel = divisoes.map((d) => String(d.letra ?? "?"));
  const exercicios = divisoes.reduce(
    (total, d) => total + (Array.isArray(d.exercicios) ? d.exercicios.length : 0),
    0,
  );
  const futuros = Array.isArray(plano?.futuros) ? plano.futuros.length : null;
  const titulo = plano?.atual?.titulo ?? "(sem plano no painel)";

  if (!temPasta) problemas.push(`${slug}: pasta ${slug}/ não existe`);
  if (!temIndex) problemas.push(`${slug}: ${slug}/index.html não existe`);
  if (!capa) problemas.push(`${slug}: capa não encontrada no HTML atual`);
  else if (!capaExiste) problemas.push(`${slug}: capa ${capa} citada no HTML não existe em assets/`);
  if (!logoExiste) problemas.push(`${slug}: assets/logo-mago.png não existe`);
  if (!plano) problemas.push(`${slug}: sem entrada em treinos-painel.json`);
  if (abas.join("") !== letrasPainel.join(""))
    problemas.push(
      `${slug}: abas da página (${abas.join("") || "nenhuma"}) diferem das divisões do painel (${letrasPainel.join("") || "nenhuma"})`,
    );
  if (!temEX) problemas.push(`${slug}: página atual sem var EX= (seed de GIF/séries/steps)`);
  if (guias.length !== 10)
    problemas.push(`${slug}: ${guias.length} guias na página atual (esperado 10): ${guias.join(", ")}`);

  linhas.push(
    [
      slug,
      `/${slug}/`,
      temIndex ? "ok" : "FALTA",
      capaExiste ? capa : `${capa || "?"} (FALTA)`,
      logoExiste ? "ok" : "FALTA",
      String(qtdAssets),
      abas.join("") || "-",
      letrasPainel.join("") || "-",
      String(exercicios),
      futuros === null ? "sem futuros" : String(futuros),
      temNomes ? "sim" : "não",
      titulo,
    ].join(" | "),
  );
  void nome;
}

console.log("MAGO Studio · comparativo dos 11 alunos (somente leitura)");
console.log(`Raiz: ${ROOT}`);
console.log("");
console.log(
  "slug | URL atual | index.html | capa | logo | assets | abas página | divisões painel | exercícios (painel) | meses futuros | NOMES na página | mês atual (painel)",
);
console.log(
  "--- | --- | --- | --- | --- | ---: | --- | --- | ---: | ---: | --- | ---",
);
for (const linha of linhas) console.log(linha);
console.log("");
console.log(
  "Manifesto de instalação: gerado pelo server.ts em /<slug>/manifest.webmanifest " +
    "(start_url /<slug>/), não é arquivo na pasta — a URL não muda na migração.",
);
console.log(
  "Template novo: studio-aluno-template.html " +
    (existsSync(join(ROOT, "studio-aluno-template.html")) ? "presente" : "AUSENTE") +
    " · Documento: studio-migracao.md " +
    (existsSync(join(ROOT, "studio-migracao.md")) ? "presente" : "ainda não escrito"),
);
console.log("");
if (problemas.length) {
  console.log(`Divergências encontradas (${problemas.length}):`);
  for (const problema of problemas) console.log(`- ${problema}`);
  process.exitCode = 1;
} else {
  console.log("Nenhuma divergência estrutural: 11 pastas, 11 páginas, capas, logos,");
  console.log("abas e divisões do painel conferem para todos os alunos.");
}
