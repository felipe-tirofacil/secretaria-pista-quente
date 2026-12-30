// Modelos de provas compartilhados: Secretaria (acervo do clube) e
// aplicativo do atleta (guia Treinos) usam a mesma fonte.
export type AlvoTipo =
  | "precisao"
  | "relampago"
  | "centro"
  | "silhueta"
  | "cores"
  | "circulos";

export type ModalidadeProva = {
  id: string;
  nome: string;
  arma: string;
  tiros: string;
  tempo: string;
  tempoSegundos: number; // cronômetro por série (0 = tempo livre ajustável)
  distancia?: string; // padrão: 7 metros
  distanciaCurta?: string;
  series: number;
  resumo: string;
  passos: string[];
  pontuacao: string;
  pontuacaoMaxima: number;
  alvo: AlvoTipo;
  alvoNome: string;
  alvoA4: boolean;
  alvoOficial?: string;
  categorias?: string[];
};

export const MODALIDADES_PROVA: ModalidadeProva[] = [
  {
    id: "precisao-classica",
    nome: "Precisão Clássica",
    arma: "Pistola ou revólver",
    tiros: "10 tiros",
    tempo: "2 séries de 5, até 5 min por série",
    tempoSegundos: 300,
    series: 2,
    resumo:
      "A prova de precisão pura do clube: agrupar e somar pontos no alvo de anéis, sem pressa de cronômetro.",
    passos: [
      "Fixe o alvo A4 de precisão no suporte, a 7 metros da linha de tiro, na altura dos olhos do atirador.",
      "Explique a prova: são 10 tiros em 2 séries de 5, com até 5 minutos por série. Vale a soma dos anéis (5 a 10).",
      "Ao comando “carregar”, o atirador alimenta a arma e aguarda apontada para o alvo, dedo fora do gatilho.",
      "Ao comando “fogo”, ele dispara os 5 tiros da série no seu ritmo, dentro do tempo da série.",
      "Ao fim da série: arma descarregada e aberta sobre a mesa. Confira e demarque os furos antes da segunda série.",
      "Repita a segunda série de 5 tiros, some os anéis das duas séries e anote a pontuação do atirador (máximo 100 pontos).",
    ],
    pontuacao:
      "Soma dos valores dos anéis atingidos (5 a 10). Furo que corta a linha divisória vale o anel maior. Máximo: 100 pontos. Desempate: maior número de furos no 10; persistindo, no 9.",
    pontuacaoMaxima: 100,
    alvo: "precisao",
    alvoNome: "Alvo de precisão de anéis (5 a 10)",
    alvoA4: true,
  },
  {
    id: "serie-relampago",
    nome: "Série Relâmpago",
    arma: "Pistola ou revólver",
    tiros: "5 tiros",
    tempo: "1 série única, até 10 segundos",
    tempoSegundos: 10,
    series: 1,
    resumo:
      "Cinco tiros contra o relógio em anéis grandes: velocidade com controle, no formato que anima qualquer etapa regional.",
    passos: [
      "Fixe o alvo A4 relâmpago (anéis grandes 5, 8 e 10) a 7 metros da linha de tiro.",
      "Explique a prova: é 1 série única de 5 tiros em até 10 segundos, contados do comando “fogo” ao último disparo.",
      "Ao comando “carregar”, o atirador alimenta a arma e assume a posição, arma apontada para o alvo.",
      "Ao comando “fogo”, dispare os 5 tiros sem parar. O cronômetro fecha aos 10 segundos.",
      "Tiro disparado depois dos 10 segundos não conta: desconte o furo de maior valor do alvo.",
      "Arma descarregada e aberta sobre a mesa. Some os anéis dos furos válidos e anote a pontuação (máximo 50 pontos).",
    ],
    pontuacao:
      "Soma dos anéis (5, 8 ou 10) dos tiros dentro do tempo. Tiro após os 10 s anula o furo de maior valor. Máximo: 50 pontos. Desempate: menor tempo da série.",
    pontuacaoMaxima: 50,
    alvo: "relampago",
    alvoNome: "Alvo relâmpago de anéis grandes (5, 8 e 10)",
    alvoA4: true,
  },
  {
    id: "desafio-do-centro",
    nome: "Desafio do Centro",
    arma: "Pistola ou revólver",
    tiros: "5 tiros",
    tempo: "1 série, até 3 minutos",
    tempoSegundos: 180,
    series: 1,
    resumo:
      "Poucos tiros e muita mira: vence quem mais se aproxima do X central do alvo.",
    passos: [
      "Fixe o alvo A4 do Desafio do Centro a 7 metros, com o X bem visível no meio da folha.",
      "Explique a prova: são só 5 tiros, com até 3 minutos. Conta a soma dos anéis e cada furo no X vale bônus.",
      "Ao comando “carregar”, o atirador alimenta a arma e aguarda o comando de fogo.",
      "Ao comando “fogo”, ele dispara os 5 tiros no seu ritmo, buscando o centro do alvo.",
      "Ao fim: arma descarregada e aberta sobre a mesa. Meça e demarque cada furo com o atirador olhando.",
      "Some os anéis (6 a 10) e acrescente 5 pontos por furo dentro do círculo do X. Anote a pontuação final.",
    ],
    pontuacao:
      "Soma dos anéis (6 a 10) + 5 pontos por furo no círculo do X. Máximo: 75 pontos. Desempate: furo mais próximo do centro do X, medido com régua.",
    pontuacaoMaxima: 75,
    alvo: "centro",
    alvoNome: "Alvo de centro com X (anéis 6 a 10 + bônus do X)",
    alvoA4: true,
  },
  {
    id: "duelo-silhueta",
    nome: "Duelo na Silhueta",
    arma: "Pistola",
    tiros: "10 tiros",
    tempo: "2 séries de 5, até 20 s por série",
    tempoSegundos: 20,
    series: 2,
    resumo:
      "Silhueta humanoide padrão SAT de prova de laudo de tiro: acertos na zona central valem mais, no ritmo de um duelo regional.",
    passos: [
      "Use o alvo de silhueta humanoide oficial, tamanho padrão SAT de prova de laudo de tiro, a 7 metros da linha de tiro, bem preso para não balançar. Ele não cabe em folha A4 — diminuir a silhueta para caber em A4 muda o tamanho das zonas e não tem sentido para a prova.",
      "Explique as zonas: elipse central vale 10, restante da silhueta vale 5 e fora da silhueta não pontua.",
      "Ao comando “carregar”, o atirador alimenta a pistola e aguarda apontado para o alvo.",
      "Ao comando “fogo”, ele dispara 5 tiros em até 20 segundos, buscando a zona central.",
      "Ao fim da série: arma descarregada e aberta sobre a mesa. Demarque os furos antes da segunda série.",
      "Repita a segunda série, some os pontos das duas e anote a pontuação (máximo 100 pontos).",
    ],
    pontuacao:
      "10 pontos por furo na elipse central, 5 por furo no restante da silhueta, 0 fora dela. Máximo: 100 pontos. Desempate: maior número de furos na zona central.",
    pontuacaoMaxima: 100,
    alvo: "silhueta",
    alvoNome: "Alvo de silhueta humanoide padrão SAT — tamanho de prova de laudo (não cabe em A4)",
    alvoA4: false,
    alvoOficial:
      "Silhueta humanoide padrão SAT/ANP/PF, zonas de pontuação de 5 a 0 pontos — tamanho padrão de prova de laudo de tiro. Não existe versão em folha A4: diminuir a silhueta para caber em A4 muda o tamanho das zonas e não tem sentido para a prova. Use o alvo oficial.",
  },
  {
    id: "quatro-cores",
    nome: "Quatro Cores sob Comando",
    arma: "Pistola ou revólver",
    tiros: "12 tiros",
    tempo: "4 séries de 3, cor sorteada por série",
    tempoSegundos: 0,
    series: 4,
    resumo:
      "O instrutor comanda a cor e o atirador responde: atenção, leitura do alvo e tiro certo na cor certa.",
    passos: [
      "Use o alvo oficial de quatro cores (amarelo, vermelho, azul e verde), tamanho padrão SAT/ANP de 46 cm x 64 cm, a 7 metros da linha de tiro. Ele não cabe em folha A4 — diminuir para caber em A4 muda o tamanho dos quadrantes e não tem sentido para a prova.",
      "Explique a prova: 4 séries de 3 tiros. Antes de cada série, o instrutor sorteia e anuncia UMA cor.",
      "Ao comando “carregar”, o atirador alimenta a arma e aguarda. O instrutor anuncia a cor da série (ex.: “COR: AZUL!”).",
      "Ao comando “fogo”, o atirador dispara os 3 tiros somente no quadrante da cor anunciada.",
      "Ao fim de cada série: arma descarregada e aberta, furos demarcados e nova cor sorteada para a série seguinte.",
      "Ao fim das 4 séries, some: 10 pontos por furo na cor certa e 5 no círculo central. Furo em cor errada não pontua. Anote o total (máximo 120 pontos).",
    ],
    pontuacao:
      "10 pontos por furo no quadrante da cor comandada, 5 por furo no círculo central, 0 em cor errada ou fora do alvo. Máximo: 120 pontos. Desempate: menos furos em cor errada.",
    pontuacaoMaxima: 120,
    alvo: "cores",
    alvoNome: "Alvo de quatro cores padrão SAT/ANP — 46 cm x 64 cm (não cabe em A4)",
    alvoA4: false,
    alvoOficial:
      "Alvo de quatro cores, tipo fogo central, padrão SAT/ANP, medindo 46 cm x 64 cm — tamanho padrão de prova de laudo de tiro. Não existe versão em folha A4: diminuir para caber em A4 muda o tamanho dos quadrantes e não tem sentido para a prova. Use o alvo oficial.",
  },
  {
    id: "caca-circulos",
    nome: "Caça-Círculos",
    arma: "Pistola ou revólver",
    tiros: "10 tiros",
    tempo: "1 série, até 4 minutos",
    tempoSegundos: 240,
    series: 1,
    resumo:
      "Dez círculos com valores diferentes na mesma folha: um tiro por círculo, estratégia e mira fina.",
    passos: [
      "Fixe o alvo A4 Caça-Círculos a 7 metros: são 10 círculos com valores de 1 a 10 espalhados pela folha.",
      "Explique a regra de ouro: vale UM tiro por círculo. Segundo furo no mesmo círculo não conta nada.",
      "Ao comando “carregar”, o atirador alimenta a arma e estuda a folha: ele escolhe a ordem dos círculos.",
      "Ao comando “fogo”, ele dispara os 10 tiros, um em cada círculo, em até 4 minutos.",
      "Ao fim: arma descarregada e aberta sobre a mesa. Confira círculo por círculo junto com o atirador.",
      "Some os valores dos círculos furados uma única vez e anote a pontuação (máximo 55 pontos).",
    ],
    pontuacao:
      "Soma dos valores dos círculos atingidos com um único furo (valores de 1 a 10). Segundo furo no mesmo círculo vale 0. Máximo: 55 pontos. Desempate: maior círculo atingido.",
    pontuacaoMaxima: 55,
    alvo: "circulos",
    alvoNome: "Alvo com 10 círculos de valores (1 a 10)",
    alvoA4: true,
  },
  {
    id: "reacao-no-boteco",
    nome: "Reação no Boteco",
    arma: "Pistola, revólver ou carabina/fuzil",
    tiros: "10 tiros",
    tempo: "Tempo total cronometrado, sem limite",
    tempoSegundos: 0,
    series: 1,
    distancia: "alvo 1 a 4 metros e alvo 2 a 7 metros",
    distanciaCurta: "alvo 1 a 4 m · alvo 2 a 7 m",
    resumo:
      "A antiga Prova Interna Chá de Fraldas: começa sentado, reage ao bipe, alimenta a arma, atira sentado no alvo 1, a 4 metros, e termina de pé no alvo 2, a 7 metros.",
    passos: [
      "Monte dois alvos humanoides padrão SAT, bem presos para não balançar: o alvo 1 a 4 metros e o alvo 2 a 7 metros da linha de tiro.",
      "O atirador começa sentado. Na pistola e na carabina/fuzil, a arma fica descarregada sobre a mesa, com um carregador com 10 munições ao lado. No revólver, ele começa com o tambor cheio e aberto, e as munições restantes ficam soltas sobre a mesa ou no jet loader.",
      "Ao bipe do cronômetro, o tempo começa: na pistola e na carabina/fuzil, ele insere o carregador e alimenta a arma; no revólver, fecha o tambor.",
      "Ainda sentado, dispara 4 tiros no alvo 1, a 4 metros.",
      "Levanta e dispara os 6 tiros restantes, de pé, no alvo 2, a 7 metros — no revólver, recarregando as munições restantes, soltas ou no jet loader, quando precisar. O cronômetro para no último disparo.",
      "Arma descarregada e aberta sobre a mesa. Some os pontos dos dois alvos e desconte a penalidade, se houver.",
    ],
    pontuacao:
      "Soma dos pontos dos 10 tiros nos dois alvos, menos a penalidade em pontos. Vence a maior pontuação final; no empate, ganha o menor tempo. Categorias separadas: Pistola, Revólver e Carabina/Fuzil, cada uma com seu ranking.",
    pontuacaoMaxima: 100,
    alvo: "silhueta",
    alvoNome: "Dois alvos humanoides padrão SAT — alvo 1 a 4 metros, sentado; alvo 2 a 7 metros, de pé (não cabe em A4)",
    alvoA4: false,
    alvoOficial:
      "Alvo humanoide padrão SAT/ANP/PF, tamanho padrão de prova de laudo de tiro, um para cada etapa: alvo 1 a 4 metros, sentado, e alvo 2 a 7 metros, de pé. Não existe versão em folha A4: diminuir a silhueta para caber em A4 muda o tamanho das zonas e não tem sentido para a prova. Use o alvo oficial.",
    categorias: ["pistola", "revolver", "carabina-fuzil"],
  },

];

// Desenho do alvo (string SVG) em folha A4 de 1240×1754 px (150 dpi):
// cabeçalho com a modalidade, o alvo da prova, linhas de nome/data e o
// rodapé oficial — logo da Tiro Fácil (embutida como data URL) +
// tirofacil.com.br. A mesma string serve à prévia na tela e ao PNG A4.
export function buildTargetSvg(m: ModalidadeProva, logoDataUrl: string): string {
  const cx = 620;
  const cy = 750;
  let desenho = "";
  if (m.alvo === "precisao" || m.alvo === "relampago") {
    const aneis =
      m.alvo === "precisao"
        ? [
            { r: 520, v: "5", fill: "#ffffff" },
            { r: 416, v: "6", fill: "#ffffff" },
            { r: 312, v: "7", fill: "#111111" },
            { r: 208, v: "8", fill: "#111111" },
            { r: 104, v: "9", fill: "#111111" },
          ]
        : [
            { r: 520, v: "5", fill: "#ffffff" },
            { r: 342, v: "8", fill: "#ffffff" },
            { r: 163, v: "", fill: "#111111" },
          ];
    // Linha de cada anel em cor contrastante com o fundo dele:
    // anel preto (7, 8 e 9 da precisão) ganha linha BRANCA — com
    // linha preta ela sumia dentro da área preta e o atirador não
    // via onde um anel terminava e o outro começava.
    desenho = aneis
      .map(
        (a) =>
          `<circle cx="${cx}" cy="${cy}" r="${a.r}" fill="${a.fill}" stroke="${a.fill === "#111111" ? "#ffffff" : "#111111"}" stroke-width="4"/>`,
      )
      .join("");
    // Reforço das linhas dentro da área preta, desenhadas por cima
    // dos preenchimentos e 2 px para dentro da borda: assim a linha
    // branca aparece inteira (4 px) sobre o preto, inclusive na
    // divisa entre o anel branco 6 e o anel preto 7.
    desenho += aneis
      .filter((a) => a.fill === "#111111")
      .map(
        (a) =>
          `<circle cx="${cx}" cy="${cy}" r="${a.r - 2}" fill="none" stroke="#ffffff" stroke-width="4"/>`,
      )
      .join("");
    // Lógica da pontuação: cada número fica CENTRADO no meio do anel
    // que ele vale — entre as duas linhas que delimitam aquele anel —
    // e não encostado na borda de cima dele, como estava antes (o 9
    // ficava colado no círculo do 10). O raio interno do último anel
    // numerado é o círculo do 10.
    const raioCentro = m.alvo === "precisao" ? 50 : 55;
    desenho += aneis
      .map((a, i) => {
        if (!a.v) return "";
        const dark = a.fill === "#111111";
        const raioInterno = aneis[i + 1]?.r ?? raioCentro;
        const meio = (a.r + raioInterno) / 2;
        const fonte = a.v === "9" ? 54 : 60;
        const y = Math.round(cy - meio + fonte * 0.35);
        return `<text x="${cx}" y="${y}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="${fonte}" font-weight="700" fill="${dark ? "#ffffff" : "#111111"}">${a.v}</text>`;
      })
      .join("");
    desenho += `<circle cx="${cx}" cy="${cy}" r="${raioCentro}" fill="${m.alvo === "precisao" ? "#111111" : "#ffffff"}" stroke="${m.alvo === "precisao" ? "#ffffff" : "#111111"}" stroke-width="3"/><text x="${cx}" y="${cy + 19}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="56" font-weight="800" fill="${m.alvo === "precisao" ? "#ffffff" : "#111111"}">10</text>`;
  } else if (m.alvo === "centro") {
    // Mesma lógica da precisão: cada número centrado no meio do seu
    // anel, entre as duas linhas dele. O "X = +5" NÃO fica mais colado
    // embaixo do círculo do X (cy + 185 queimava a linha do anel 9):
    // ele vai para o meio da faixa do anel 9 abaixo do X, a 212 px do
    // centro (meio entre os raios 165 e 260), fonte 48 — reto, legível
    // e sem tocar nenhuma linha (a linha do 9 passa a ~888 e a do 8 a
    // ~994 nessa altura; o texto ocupa ~946–980).
    const aneisCentro = [
      { r: 520, v: "6" },
      { r: 390, v: "7" },
      { r: 260, v: "8" },
      { r: 165, v: "9" },
    ];
    desenho = aneisCentro
      .map((a, i) => {
        const raioInterno = aneisCentro[i + 1]?.r ?? 90;
        const meio = (a.r + raioInterno) / 2;
        const y = Math.round(cy - meio + 58 * 0.35);
        return `<circle cx="${cx}" cy="${cy}" r="${a.r}" fill="#ffffff" stroke="#111111" stroke-width="4"/><text x="${cx}" y="${y}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="58" font-weight="700" fill="#111111">${a.v}</text>`;
      })
      .join("");
    desenho += `<circle cx="${cx}" cy="${cy}" r="90" fill="#ffffff" stroke="#b91c1c" stroke-width="5"/><line x1="${cx - 62}" y1="${cy - 62}" x2="${cx + 62}" y2="${cy + 62}" stroke="#b91c1c" stroke-width="12"/><line x1="${cx - 62}" y1="${cy + 62}" x2="${cx + 62}" y2="${cy - 62}" stroke="#b91c1c" stroke-width="12"/><text x="${cx}" y="${cy + 230}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="48" font-weight="800" fill="#b91c1c">X = +5</text>`;
  } else if (m.alvo === "silhueta" || m.alvo === "cores") {
    // Sem versão em folha A4: silhueta e quatro cores são alvos
    // padrão SAT de prova de laudo de tiro (o de quatro cores mede
    // 46 cm x 64 cm) — diminuir para caber em A4 não tem sentido.
    throw new Error("alvo sem versão em folha A4: usar o alvo oficial");
  } else {
    // circulos: 10 círculos com valores 1..10 espalhados pela folha
    const valores = [5, 10, 6, 9, 3, 8, 4, 7, 2, 1];
    const pos: Array<[number, number]> = [
      [285, 350],
      [620, 350],
      [955, 350],
      [285, 640],
      [620, 640],
      [955, 640],
      [285, 930],
      [620, 930],
      [955, 930],
      [620, 1175],
    ];
    desenho = pos
      .map(([x, y], i) => {
        const v = valores[i] ?? 0;
        const destaque = v >= 9;
        return `<circle cx="${x}" cy="${y}" r="118" fill="${destaque ? "#111111" : "#ffffff"}" stroke="#111111" stroke-width="4"/><circle cx="${x}" cy="${y}" r="72" fill="none" stroke="${destaque ? "#ffffff" : "#111111"}" stroke-width="2.5"/><text x="${x}" y="${y + 22}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="64" font-weight="800" fill="${destaque ? "#ffffff" : "#111111"}">${v}</text>`;
      })
      .join("");
  }
  const logo = logoDataUrl
    ? `<image href="${logoDataUrl}" x="92" y="1588" width="92" height="92"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1754" viewBox="0 0 1240 1754">
<rect x="0" y="0" width="1240" height="1754" fill="#ffffff"/>
<rect x="38" y="38" width="1164" height="1678" fill="none" stroke="#0b2239" stroke-width="4"/>
<text x="620" y="128" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="56" font-weight="800" fill="#0b2239">${m.nome.toUpperCase()}</text>
<text x="620" y="178" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="31" font-weight="600" fill="#54687c">PROVA REGIONAL DE CLUBE • ALVO A 7 METROS • FOLHA A4</text>
${desenho}
<text x="92" y="1340" font-family="Archivo, Arial, sans-serif" font-size="30" fill="#0b2239">Nome do atirador: ______________________________________</text>
<text x="92" y="1392" font-family="Archivo, Arial, sans-serif" font-size="30" fill="#0b2239">Data: ____/____/________    Pontuação: __________</text>
<text x="92" y="1438" font-family="Archivo, Arial, sans-serif" font-size="27" fill="#54687c">${m.alvoNome} • ${m.tiros} • ${m.tempo}</text>
<line x1="70" y1="1548" x2="1170" y2="1548" stroke="#d9a441" stroke-width="5"/>
${logo}
<text x="208" y="1632" font-family="Archivo, Arial, sans-serif" font-size="42" font-weight="800" fill="#0b2239">TIRO FÁCIL</text>
<text x="208" y="1682" font-family="Archivo, Arial, sans-serif" font-size="35" font-weight="700" fill="#b45309">tirofacil.com.br</text>
<text x="1170" y="1658" text-anchor="end" font-family="Archivo, Arial, sans-serif" font-size="27" fill="#54687c">Imprima em folha A4</text>
</svg>`;
}