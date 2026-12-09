// Teste: proporção dos alvos A4 do Acervo de competições (guia Clube de
// Tiro). Os alvos de anéis e círculos devem ocupar quase a folha A4
// inteira (1240x1754 px), com só um espaço pequeno para nome, data e
// pontuação; silhueta e quatro cores NÃO têm versão A4 — são alvos
// padrão SAT de prova de laudo de tiro (o de quatro cores mede
// 46 cm x 64 cm) e usam o alvo oficial.
// Uso: bun scripts/test-alvos-a4.ts
const app = await Bun.file("client/src/App.tsx").text();

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// Extrai o código real de App.tsx (sem copiar os dados aqui).
const modsSrc = app
  .split("const MODALIDADES_PROVA")[1]
  ?.split("\n];")[0]
  ?.replace(": ModalidadeProva[] = [", "= [");
const modalidades = new Function(
  "const MODALIDADES_PROVA" + modsSrc + "\n]; return MODALIDADES_PROVA;",
)() as Array<{
  id: string;
  nome: string;
  alvo: string;
  alvoA4: boolean;
  alvoOficial?: string;
  passos: string[];
}>;
const fnSrc = app
  .split("function buildTargetSvg")[1]
  ?.split("\ntype InscritoProva")[0];
const buildTargetSvg = new Function(
  "function buildTargetSvg" +
    fnSrc
      .replace(
        "(m: ModalidadeProva, logoDataUrl: string): string {",
        "(m, logoDataUrl) {",
      )
      .replace("const pos: Array<[number, number]>", "const pos") +
    "; return buildTargetSvg;",
)() as (m: unknown, logo: string) => string;

check("6 modalidades no acervo", modalidades.length === 6, `${modalidades.length}`);
const a4 = modalidades.filter((m) => m.alvoA4);
const oficiais = modalidades.filter((m) => !m.alvoA4);
check(
  "4 modalidades com alvo A4",
  a4.length === 4,
  a4.map((m) => m.id).join(", "),
);
check(
  "2 modalidades sem A4: silhueta e quatro cores",
  oficiais.length === 2 &&
    oficiais.some((m) => m.alvo === "silhueta") &&
    oficiais.some((m) => m.alvo === "cores"),
  oficiais.map((m) => m.id).join(", "),
);

for (const m of oficiais) {
  let jogou = false;
  try {
    buildTargetSvg(m, "");
  } catch {
    jogou = true;
  }
  check(`sem SVG A4 gerado para ${m.nome}`, jogou);
  check(
    `${m.nome}: explica alvo oficial SAT, sem A4`,
    (m.alvoOficial ?? "").includes("SAT") &&
      (m.alvoOficial ?? "").toLowerCase().includes("não existe versão em folha a4"),
  );
  check(
    `${m.nome}: passo fala do alvo oficial e de que não cabe em A4`,
    m.passos.some((p) => p.includes("não cabe em folha A4")),
  );
}
const cores = oficiais.find((m) => m.alvo === "cores");
check(
  "quatro cores: tamanho padrão 46 cm x 64 cm",
  (cores?.alvoOficial ?? "").includes("46 cm x 64 cm"),
);
check(
  "nenhum passo fala em alvo A4 de silhueta ou de quatro cores",
  !/alvo A4 (de silhueta|de quatro cores)/.test(app),
);

for (const m of a4) {
  const svg = buildTargetSvg(m, "");
  check(`${m.nome}: SVG 1240x1754`, svg.includes('width="1240" height="1754"'));
  // Geometria dos círculos do alvo (o desenho): caixa envolvente.
  const circles = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map(
    (x) => ({ cx: +x[1], cy: +x[2], r: +x[3] }),
  );
  const x0 = Math.min(...circles.map((c) => c.cx - c.r));
  const x1 = Math.max(...circles.map((c) => c.cx + c.r));
  const y0 = Math.min(...circles.map((c) => c.cy - c.r));
  const y1 = Math.max(...circles.map((c) => c.cy + c.r));
  const larg = x1 - x0;
  const alt = y1 - y0;
  check(
    `${m.nome}: alvo ocupa quase a largura da folha`,
    larg >= 850 && x0 >= 38 && x1 <= 1202,
    `${larg.toFixed(0)} px de largura (x ${x0.toFixed(0)}–${x1.toFixed(0)})`,
  );
  check(
    `${m.nome}: alvo ocupa quase a altura útil da folha`,
    alt >= 1000 && y0 >= 190 && y1 <= 1300,
    `${alt.toFixed(0)} px de altura (y ${y0.toFixed(0)}–${y1.toFixed(0)})`,
  );
  check(
    `${m.nome}: espaço de preenchimento pequeno, abaixo do alvo`,
    svg.includes('y="1340"') && svg.includes('y="1392"') && svg.includes('y="1438"'),
    "nome/data/pontuação em y 1340/1392, detalhe em 1438",
  );
}

if (fail) process.exit(1);
console.log("Todos os checks de alvos A4 passaram.");
