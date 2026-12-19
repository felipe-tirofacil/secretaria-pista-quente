// Página infantil privada — servidor Bun sem dependências externas.
// Autenticação por cookie HttpOnly assinado; estado e fotos em DATA_DIR.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, readdirSync } from "node:fs";
import { join, extname } from "node:path";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || "/data";
const PHOTO_DIR = join(DATA_DIR, "photos");
const STATE_FILE = join(DATA_DIR, "state.json");
const AUTH_FILE = join(DATA_DIR, "auth.json");
const SESSION_SECRET = process.env.SESSION_SECRET || "";
const INDEX_FILE = join(import.meta.dir, "public", "index.html");
const ASSETS_DIR = join(import.meta.dir, "public", "assets");

mkdirSync(PHOTO_DIR, { recursive: true });

// ---------- Conteúdo canônico (validação no servidor) ----------
type DayDef = {
  words: string[]; icons: string[]; sentence: string; historyCorrect: number;
  word: string; home: string[]; gameOfDay: string; spellWord: string;
  esWords: string[]; esIcons: string[]; esSentence: string;
};
const DAYS: Record<number, DayDef> = {
  1: { words: ["red", "blue", "yellow", "green"], icons: ["🔴", "🔵", "🟡", "🟢"], sentence: "I like blue", historyCorrect: 0, word: "esplêndido", home: ["cama", "brinquedos", "roupa-suja"], gameOfDay: "memory", spellWord: "blue", esWords: ["rojo", "azul", "amarillo", "verde"], esIcons: ["🔴", "🔵", "🟡", "🟢"], esSentence: "Me gusta el azul" },
  2: { words: ["dog", "cat", "bird", "fish"], icons: ["🐶", "🐱", "🐦", "🐠"], sentence: "I have two cats", historyCorrect: 1, word: "sereno", home: ["mesa", "sapatos", "planta"], gameOfDay: "quiz", spellWord: "bird", esWords: ["perro", "gato", "pájaro", "pez"], esIcons: ["🐶", "🐱", "🐦", "🐠"], esSentence: "Tengo dos gatos" },
  3: { words: ["one", "two", "three", "four"], icons: ["1️⃣", "2️⃣", "3️⃣", "4️⃣"], sentence: "I have three books", historyCorrect: 2, word: "perseverança", home: ["mochila", "mesa-estudos", "livros"], gameOfDay: "spell", spellWord: "three", esWords: ["uno", "dos", "tres", "cuatro"], esIcons: ["1️⃣", "2️⃣", "3️⃣", "4️⃣"], esSentence: "Tengo tres libros" },
  4: { words: ["apple", "banana", "bread", "milk"], icons: ["🍎", "🍌", "🍞", "🥛"], sentence: "I like bananas", historyCorrect: 0, word: "generoso", home: ["compras", "limpar-mesa", "doar"], gameOfDay: "memory", spellWord: "apple", esWords: ["manzana", "banana", "pan", "leche"], esIcons: ["🍎", "🍌", "🍞", "🥛"], esSentence: "Me gustan las bananas" },
  5: { words: ["head", "hand", "eye", "foot"], icons: ["🙂", "✋", "👁️", "🦶"], sentence: "Touch your head", historyCorrect: 1, word: "admirável", home: ["dobrar-roupas", "quarto", "varrer"], gameOfDay: "quiz", spellWord: "hand", esWords: ["cabeza", "mano", "ojo", "pie"], esIcons: ["🙂", "✋", "👁️", "🦶"], esSentence: "Toca tu cabeza" },
  6: { words: ["sun", "moon", "tree", "flower"], icons: ["☀️", "🌙", "🌳", "🌸"], sentence: "The sun is yellow", historyCorrect: 2, word: "valentia", home: ["organizar-brinquedos", "sala", "ler"], gameOfDay: "spell", spellWord: "flower", esWords: ["sol", "luna", "árbol", "flor"], esIcons: ["☀️", "🌙", "🌳", "🌸"], esSentence: "El sol es amarillo" },
  7: { words: ["hello", "please", "thank you", "goodbye"], icons: ["👋", "🙏", "💛", "🌈"], sentence: "Thank you very much", historyCorrect: 0, word: "gratidão", home: ["cama", "cozinha", "bilhete"], gameOfDay: "quiz", spellWord: "hello", esWords: ["hola", "gracias", "mamá", "papá"], esIcons: ["👋", "💛", "👩", "👨"], esSentence: "Hola mamá" },
};

// Afazeres de casa padrão de cada dia (o pai pode editar no painel).
const HOME_DEFAULTS: Record<number, { id: string; icon: string; title: string; desc: string; stars: number }[]> = {
  1: [
    { id: "cama", icon: "🛏️", title: "Arrumar a cama", desc: "Estique o lençol e deixe o travesseiro no lugar.", stars: 2 },
    { id: "brinquedos", icon: "🧸", title: "Guardar os brinquedos", desc: "Guarde os brinquedos na caixa ou na prateleira.", stars: 2 },
    { id: "roupa-suja", icon: "👕", title: "Roupa suja no cesto", desc: "Leve a roupa suja para o cesto de roupas.", stars: 2 },
  ],
  2: [
    { id: "mesa", icon: "🍽️", title: "Pôr a mesa", desc: "Coloque os pratos e talheres na mesa com cuidado.", stars: 2 },
    { id: "sapatos", icon: "👟", title: "Guardar os sapatos", desc: "Guarde os sapatos no lugar certo, um do lado do outro.", stars: 2 },
    { id: "planta", icon: "🪴", title: "Regar uma planta", desc: "Regue uma plantinha com um copo de água, sem exagerar.", stars: 2 },
  ],
  3: [
    { id: "mochila", icon: "🎒", title: "Arrumar a mochila", desc: "Confira a mochila e deixe tudo pronto para amanhã.", stars: 2 },
    { id: "mesa-estudos", icon: "✏️", title: "Arrumar a mesa de estudos", desc: "Deixe a mesa limpa, com lápis e caderno no lugar.", stars: 2 },
    { id: "livros", icon: "📚", title: "Organizar os livros", desc: "Arrume os livros em fila, do maior para o menor.", stars: 2 },
  ],
  4: [
    { id: "compras", icon: "🛍️", title: "Guardar as compras", desc: "Ajude a guardar as compras no armário ou na geladeira.", stars: 2 },
    { id: "limpar-mesa", icon: "🧽", title: "Limpar a mesa", desc: "Passe um paninho na mesa depois da refeição.", stars: 2 },
    { id: "doar", icon: "🎁", title: "Separar um brinquedo para doar", desc: "Escolha um brinquedo em bom estado para doar a outra criança.", stars: 2 },
  ],
  5: [
    { id: "dobrar-roupas", icon: "👗", title: "Dobrar roupas", desc: "Dobre três peças de roupa e guarde na gaveta.", stars: 2 },
    { id: "quarto", icon: "🛋️", title: "Arrumar o quarto", desc: "Deixe o chão do quarto livre e tudo no seu lugar.", stars: 2 },
    { id: "varrer", icon: "🧹", title: "Varrer um cantinho", desc: "Varra um cantinho da casa com a vassoura, com cuidado.", stars: 2 },
  ],
  6: [
    { id: "organizar-brinquedos", icon: "🧩", title: "Organizar os brinquedos por tipo", desc: "Separe os brinquedos: bonecas com bonecas, blocos com blocos.", stars: 2 },
    { id: "sala", icon: "🛋️", title: "Ajudar a arrumar a sala", desc: "Guarde o que estiver fora do lugar na sala.", stars: 2 },
    { id: "ler", icon: "📖", title: "Ler por 10 minutos", desc: "Escolha um livro e leia por 10 minutos, no seu cantinho.", stars: 2 },
  ],
  7: [
    { id: "cama", icon: "🛏️", title: "Arrumar a cama caprichado", desc: "Arruma a cama com capricho, como num hotel!", stars: 2 },
    { id: "cozinha", icon: "🍳", title: "Ajudar na cozinha", desc: "Ajude a guardar a louça seca ou a pôr a mesa.", stars: 2 },
    { id: "bilhete", icon: "💌", title: "Bilhete de gratidão", desc: "Escreva ou desenhe um bilhete agradecendo alguém da família.", stars: 2 },
  ],
};
// Tarefinhas iniciais pedidas por Felipe em 19/12/2026, com valor inicial
// de estrelas só como ponto de partida: ele ajusta quanto vale cada uma
// no painel do pai (Afazeres de casa, campo de estrelas ao lado do nome).
const TAREFINHAS_POR_DIA: Record<number, { id: string; icon: string; title: string; desc: string; stars: number }[]> = {};
for (let d = 1; d <= 7; d++) {
  TAREFINHAS_POR_DIA[d] = [
    { id: "escovar-dentes", icon: "🪥", title: "Escovar os dentes", desc: "Escove os dentes com capricho, em cima e embaixo, sem pressa.", stars: 1 },
    d % 2 === 1
      ? { id: "desenhar-papai", icon: "🎨", title: "Desenhar para o papai", desc: "Faça um desenho bem bonito para o papai e tire uma foto para ele ver.", stars: 2 }
      : { id: "ler-historinha", icon: "📖", title: "Ler uma historinha", desc: "Escolha um livrinho e leia uma historinha inteira, no seu cantinho.", stars: 2 },
  ];
  for (const t of TAREFINHAS_POR_DIA[d]) {
    if (!HOME_DEFAULTS[d].some((m) => m.id === t.id)) HOME_DEFAULTS[d].push({ ...t });
  }
}
// Tarefinhas de rotina pedidas por Felipe em 19/12/2026, para todos os
// dias, com os nomes exatamente como ele escreveu (MANHÃ e NOITE em
// destaque para diferenciar a comida dos gatinhos). Valor inicial de
// estrelas só como ponto de partida: ele ajusta no painel do pai.
const TAREFINHAS_ROTINA: { id: string; icon: string; title: string; desc: string; stars: number }[] = [
  { id: "gatinhos-manha", icon: "🐱", title: "Colocar comida pros gatinhos MANHÃ", desc: "De manhã, coloque comidinha fresca e água limpa para os gatinhos.", stars: 1 },
  { id: "gatinhos-noite", icon: "🐱", title: "Colocar comida pros gatinhos NOITE", desc: "À noite, coloque comidinha fresca e água limpa para os gatinhos dormirem de barriguinha cheia.", stars: 1 },
  { id: "acordar-10h", icon: "⏰", title: "Acordar no máximo 10h", desc: "Acorde até as 10h da manhã, levante e arrume a caminha.", stars: 2 },
  { id: "almocar-sem-celular", icon: "🍽️", title: "Almoçar sem celular", desc: "Na hora do almoço, deixe o celular guardado e coma prestando atenção na comida e na conversa.", stars: 2 },
  { id: "jantar-sem-celular", icon: "🍽️", title: "Jantar sem celular", desc: "Na hora do jantar, deixe o celular guardado e coma prestando atenção na comida e na conversa.", stars: 2 },
];
for (let d = 1; d <= 7; d++) {
  for (const t of TAREFINHAS_ROTINA) {
    if (!HOME_DEFAULTS[d].some((m) => m.id === t.id)) HOME_DEFAULTS[d].push({ ...t });
  }
}

// Missões de estudo aprovadas por Felipe em 19/12/2026 (só estas três):
// Pergunta Misteriosa (10), Detetive da História (10) e Matemática da
// Vida Real (8), uma de cada por dia, com conteúdo diferente nos 7 dias.
// A resposta fica em `reveal`, escondida até ela chutar/resolver e tocar
// para conferir; a foto vai para aprovação do pai como nas outras tarefas.
// Repetem toda semana (ids em ROUTINE_IDS), sem duplicar estrela na mesma
// semana e sem apagar progresso, fotos ou histórico.
const STUDY_MISSIONS: Record<number, { id: string; icon: string; title: string; desc: string; stars: number; reveal: string }[]> = {
  1: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Por que o céu é azul? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!",
      reveal: "A luz do sol parece branca, mas tem todas as cores. Ao atravessar o ar, a cor azul se espalha para todos os lados — por isso o céu fica azul!" },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: um forte bem antigo guarda a entrada da lagoa de Cabo Frio. Qual é o nome dele e para que ele servia? Desenhe o forte e conte ao papai!",
      reveal: "É o Forte São Mateus! Ele protegia a entrada da lagoa e a cidade dos navios inimigos, há mais de 400 anos." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "Mercadinho: um suco custa 4 reais e um biscoito custa 6 reais. Quanto custa tudo junto? Se pagar com 20 reais, quanto volta de troco? Resolva no papel e fotografe!",
      reveal: "4 + 6 = 10 reais. Pagando com 20, o troco é 20 − 10 = 10 reais." },
  ],
  2: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Por que a lua muda de formato no céu? Primeiro chute a resposta, desenhe as fases que você conhece e só depois toque para conferir. Tire foto do desenho!",
      reveal: "A lua não muda de formato: o sol ilumina uma parte dela, e da Terra a gente vê essa parte iluminada de jeitos diferentes ao longo do mês." },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: o nome da sua cidade tem a ver com a água do mar. Por que Cabo Frio se chama Cabo FRIO? Desenhe o mar da sua cidade e conte ao papai!",
      reveal: "Por causa das correntes de água fria que passam por aqui. Foi essa água geladinha que deu o nome de Cabo Frio à cidade." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "Você tem 3 pacotinhos com 5 balas em cada um. Quantas balas são ao todo? Desenhe os pacotinhos no papel, conte e fotografe!",
      reveal: "5 + 5 + 5 = 15 balas. Também dá para pensar 3 × 5 = 15." },
  ],
  3: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Por que as plantas precisam da luz do sol? Primeiro chute a resposta, desenhe uma plantinha feliz e só depois toque para conferir. Tire foto do desenho!",
      reveal: "Com a luz do sol, a água e o ar, a planta fabrica a própria comida e cresce. Sem sol, ela fica fraquinha." },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: muito antes dos navios, um povo indígena morava aqui e chamava a região de Gecay, nome ligado a um tempero. Quem era esse povo e qual é o tempero?",
      reveal: "Eram os índios tamoios, e o tempero é o sal grosso da lagoa. Eles já viviam aqui muito antes de os navios chegarem." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "Uma receita pede 2 xícaras de farinha. Se a gente quiser fazer o dobro da receita, quantas xícaras vão ser? Desenhe as xícaras no papel e fotografe!",
      reveal: "O dobro de 2 é 2 + 2 = 4 xícaras de farinha." },
  ],
  4: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Por que o gelo derrete quando sai do congelador? Primeiro chute a resposta, desenhe o gelo virando água e só depois toque para conferir. Tire foto do desenho!",
      reveal: "O gelo é água bem gelada e durinha. Quando esquenta, ele derrete e volta a ser água líquida." },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: Cabo Frio faz aniversário em novembro e é uma das cidades mais antigas do Brasil. Em que ano ela foi fundada e qual era o primeiro nome dela?",
      reveal: "Cabo Frio foi fundada em 13 de novembro de 1615, por Constantino Menelau, com o nome de Santa Helena do Cabo Frio." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "O Lanche do sábado custa 250 estrelas. Se você já tiver 180 estrelas, quantas faltam? Depois conte quantas você tem de verdade e quantas faltam para você!",
      reveal: "250 − 180 = 70 estrelas. Faltariam 70 para o lanche!" },
  ],
  5: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Numa tempestade, por que a gente vê o relâmpago antes de ouvir o trovão? Chute a resposta, desenhe a tempestade e só depois toque para conferir!",
      reveal: "A luz viaja muito mais rápido que o som. Por isso o clarão do relâmpago chega aos olhos antes de o barulho do trovão chegar aos ouvidos." },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: uma árvore de madeira avermelhada fazia tinta vermelha e deu nome ao nosso país. Que árvore é essa? Desenhe a árvore e conte ao papai!",
      reveal: "É o pau-brasil! Os navios portugueses vinham buscar essa madeira, e foi assim que o país ganhou o nome de Brasil." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "Um brinquedo custa 17 reais e você pagou com uma nota de 20 reais. Quanto volta de troco? Desenhe as moedas do troco no papel e fotografe!",
      reveal: "20 − 17 = 3 reais de troco." },
  ],
  6: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Por que a água do mar é salgada? Primeiro chute a resposta, desenhe o mar e só depois toque para conferir. Tire foto do desenho!",
      reveal: "Os rios levam um pouquinho de sal das pedras até o mar, há muuuito tempo. Esse sal fica acumulado na água do mar." },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: nas salinas da Lagoa de Araruama, o sol ajuda a fazer um tempero branquinho. Como esse tempero aparece? Desenhe a salina e conte ao papai!",
      reveal: "É o sal! O sol seca a água da lagoa nas salinas e o sal branquinho fica. Até D. Pedro II visitou as salinas de Cabo Frio, em 1847." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "Você tem uma fita de 30 centímetros e corta um pedaço de 12 centímetros para uma arte. Quantos centímetros sobram? Desenhe a fita no papel e fotografe!",
      reveal: "30 − 12 = 18 centímetros de fita sobrando." },
  ],
  7: [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 10,
      desc: "Por que a sombra das coisas muda de lugar durante o dia? Chute a resposta, desenhe o sol e uma sombra de manhã e de tarde, e só depois confira!",
      reveal: "A Terra gira sem parar. Com isso, o sol parece mudar de lugar no céu, e a sombra muda junto: de manhã fica de um lado, de tarde do outro." },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 10,
      desc: "Pista: o Brasil já teve capital no Rio de Janeiro, até construírem uma cidade nova com formato de avião vista de cima. Que cidade é essa e em que ano ela nasceu?",
      reveal: "É Brasília, inaugurada em 21 de abril de 1960. Ela é a capital do Brasil até hoje." },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 8,
      desc: "Você juntou 24 conchinhas na praia e quer dividir igualzinho entre 4 pessoas. Quantas conchinhas cada uma recebe? Desenhe a divisão no papel e fotografe!",
      reveal: "24 dividido por 4 é igual a 6. Cada pessoa recebe 6 conchinhas." },
  ],
};
for (let d = 1; d <= 7; d++) {
  for (const t of STUDY_MISSIONS[d]) {
    if (!HOME_DEFAULTS[d].some((m) => m.id === t.id)) HOME_DEFAULTS[d].push({ ...t });
  }
}
const STUDY_IDS = new Set(["pergunta-misteriosa", "detetive-historia", "matematica-vida-real"]);
// Tarefinhas de rotina que repetem toda semana (decisão de Felipe em
// 19/12/2026, para a recompensa "Lanche do sábado" de 250 estrelas poder
// se repetir): as de rotina de todos os dias mais escovar os dentes e
// desenhar para o papai / ler uma historinha. Editar nome ou estrelas no
// painel do pai mantém a repetição, porque ela é pelo id da tarefinha.
const ROUTINE_IDS = new Set<string>([
  ...TAREFINHAS_ROTINA.map((t) => t.id),
  "escovar-dentes", "desenhar-papai", "ler-historinha",
  ...STUDY_IDS,
]);
// Chave da semana (segunda a domingo, semana ISO) no fuso da família.
function weekKeySP(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const d = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
  const dayNum = (d.getUTCDay() + 6) % 7; // segunda = 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // quinta-feira da semana ISO
  const isoYear = d.getUTCFullYear();
  const firstThu = new Date(Date.UTC(isoYear, 0, 4));
  const firstDayNum = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThu.getTime()) / (7 * 86400000));
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}
function cleanHomeMissions(list: any): { id: string; icon: string; title: string; desc: string; stars: number }[] | null {
  if (!Array.isArray(list) || list.length < 1 || list.length > 17) return null;
  const seen = new Set<string>();
  const out: any[] = [];
  for (const m of list) {
    const title = String(m?.title || "").trim().slice(0, 80);
    if (!title) return null;
    let id = String(m?.id || "").trim().slice(0, 48).replace(/[^A-Za-z0-9_-]/g, "");
    if (!id || seen.has(id)) id = "afazer-" + randomBytes(4).toString("hex");
    seen.add(id);
    out.push({
      id,
      icon: String(m?.icon || "🧹").trim().slice(0, 4) || "🧹",
      title,
      desc: String(m?.desc || "").trim().slice(0, 200),
      stars: Math.min(20, Math.max(1, Math.floor(Number(m?.stars) || 2))),
      ...(typeof m?.reveal === "string" && m.reveal.trim() ? { reveal: m.reveal.trim().slice(0, 240) } : {}),
    });
  }
  return out;
}
const SHOP: Record<string, number> = { laco: 20, oculos: 30, chapeu: 40, fones: 50, coroa: 80, varinha: 100 };
const PET_TYPES = ["gato", "cachorro", "coelho", "passarinho", "tartaruga", "hamster"];
// Acessórios do bichinho: alguns custam moedas, outros estrelas.
const PET_SHOP: Record<string, { coins?: number; stars?: number }> = {
  laco: { coins: 15 }, oculos: { coins: 25 }, chapeu: { coins: 35 },
  bandana: { stars: 15 }, coroa: { coins: 50 }, plaquinha: { stars: 30 },
};
const GAME_TYPES = ["memory", "quiz", "spell", "portugues", "ciencias", "cabofrio"];

// ---------- Estado ----------
function emptyDay() {
  return {
    english: { listen: false, match: false, sentence: false, awarded: false },
    spanish: { listen: false, match: false, sentence: false, awarded: false },
    history: { done: false, attempts: 0 },
    word: { done: false, sentence: "" },
    home: {} as Record<string, { status: string; photoId: string | null; awarded: boolean; at: string | null }>,
    art: { status: "pending", photoId: null as string | null, awarded: false, at: null as string | null },
    gameOfDayAwarded: false,
  };
}
function defaultState(): any {
  const days: any = {}, games: any = {};
  for (let d = 1; d <= 7; d++) {
    days[d] = emptyDay();
    for (const m of DAYS[d].home) days[d].home[m] = { status: "pending", photoId: null, awarded: false, at: null };
    games[d] = { memory: false, quiz: false, spell: false, portugues: false, ciencias: false, cabofrio: false };
  }
  return {
    version: 1, childName: "", unlockedDay: 1, soundOn: true,
    homeMissions: JSON.parse(JSON.stringify(HOME_DEFAULTS)),
    stars: 0, totalStarsEarned: 0, coins: 0, totalCoinsEarned: 0,
    avatar: { skin: 1, hair: 0, hairColor: 0, outfit: 0, accessory: "", owned: [] as string[] },
    pet: { type: "gato", name: "", accessory: "", owned: [] as string[] },
    avatar3d: { skin: 1, outfit: "vestido", outfitColor: "rosa", hair: "solto", hairColor: "castanho", accessory: "laco", shoes: "rosa", pet: "gato", owned: [] as string[] },
    days, games,
    rewards: [
      { id: "filme", icon: "🎬", title: "Filme em família", cost: 40 },
      { id: "praca", icon: "🛝", title: "Passeio na praça", cost: 60 },
      { id: "sorvete", icon: "🍦", title: "Sorvete especial", cost: 80 },
      { id: "jogos", icon: "🎲", title: "Noite de jogos", cost: 100 },
      { id: "livro", icon: "📚", title: "Um livro novo", cost: 150 },
      { id: "lanche-sabado", icon: "🍔", title: "Lanche do sábado", cost: 250 },
    ],
    rewardRequests: [] as any[],
    photos: [] as any[],
    routineWeek: weekKeySP(),
    routineWeekHistory: [] as any[],
    stats: {
      seconds: 0, todayDate: "", todaySeconds: 0,
      areas: {
        english: { correct: 0, attempts: 0 }, spanish: { correct: 0, attempts: 0 },
        history: { correct: 0, attempts: 0 },
        word: { correct: 0, attempts: 0 }, game: { correct: 0, attempts: 0 },
        portugues: { correct: 0, attempts: 0 }, ciencias: { correct: 0, attempts: 0 },
        cabofrio: { correct: 0, attempts: 0 },
      },
      difficulties: [] as any[],
    },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}
let state: any = defaultState();
try {
  if (existsSync(STATE_FILE)) {
    const loaded = JSON.parse(readFileSync(STATE_FILE, "utf8"));
    state = { ...defaultState(), ...loaded };
    // Garante estrutura completa mesmo se o arquivo for de versão anterior.
    const base = defaultState();
    for (let d = 1; d <= 7; d++) {
      state.days[d] = { ...base.days[d], ...(loaded.days?.[d] || {}) };
      state.days[d].english = { ...base.days[d].english, ...(loaded.days?.[d]?.english || {}) };
      state.days[d].spanish = { ...base.days[d].spanish, ...(loaded.days?.[d]?.spanish || {}) };
      state.days[d].home = { ...base.days[d].home, ...(loaded.days?.[d]?.home || {}) };
      state.games[d] = { ...base.games[d], ...(loaded.games?.[d] || {}) };
    }
    state.avatar = { ...base.avatar, ...(loaded.avatar || {}) };
    state.pet = { ...base.pet, ...(loaded.pet || {}) };
    if (!PET_TYPES.includes(state.pet.type)) state.pet.type = "gato";
    if (!Array.isArray(state.pet.owned)) state.pet.owned = [];
    state.avatar3d = { ...base.avatar3d, ...(loaded.avatar3d || {}) };
    if (!Array.isArray(state.avatar3d.owned)) state.avatar3d.owned = [];
    state.homeMissions = {};
    for (let d = 1; d <= 7; d++) {
      const clean = cleanHomeMissions(loaded.homeMissions?.[d]);
      state.homeMissions[d] = clean || JSON.parse(JSON.stringify(HOME_DEFAULTS[d]));
      for (const m of state.homeMissions[d]) {
        if (!state.days[d].home[m.id]) state.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
      }
    }
    // Tarefinhas iniciais: entram uma única vez no estado já salvo, sem
    // apagar afazeres editados pelo pai; depois ele ajusta as estrelas.
    if (!loaded.tarefinhasIniciais) {
      for (let d = 1; d <= 7; d++) {
        for (const t of TAREFINHAS_POR_DIA[d]) {
          if (!state.homeMissions[d].some((m: any) => m.id === t.id) && state.homeMissions[d].length < 14) {
            state.homeMissions[d].push({ ...t });
          }
          if (!state.days[d].home[t.id]) state.days[d].home[t.id] = { status: "pending", photoId: null, awarded: false, at: null };
        }
      }
      state.tarefinhasIniciais = true;
    }
    // Tarefinhas de rotina (gatinhos, acordar e refeições sem celular):
    // entram uma única vez no estado já salvo, sem apagar nem duplicar
    // afazeres editados pelo pai; depois ele ajusta as estrelas.
    if (!loaded.tarefinhasRotina) {
      for (let d = 1; d <= 7; d++) {
        for (const t of TAREFINHAS_ROTINA) {
          if (!state.homeMissions[d].some((m: any) => m.id === t.id) && state.homeMissions[d].length < 14) {
            state.homeMissions[d].push({ ...t });
          }
          if (!state.days[d].home[t.id]) state.days[d].home[t.id] = { status: "pending", photoId: null, awarded: false, at: null };
        }
      }
      state.tarefinhasRotina = true;
    }
    // Recompensa "Lanche do sábado" (250 estrelas), pedida por Felipe:
    // entra uma única vez no estado já salvo, somada às recompensas que já
    // existem, sem apagar nem duplicar recompensas editadas pelo pai.
    if (!loaded.recompensaLancheSabado) {
      if (!Array.isArray(state.rewards)) state.rewards = base.rewards;
      if (!state.rewards.some((r: any) => r.id === "lanche-sabado") && state.rewards.length < 12) {
        state.rewards.push({ id: "lanche-sabado", icon: "🍔", title: "Lanche do sábado", cost: 250 });
      }
      state.recompensaLancheSabado = true;
    }
    // Missões de estudo (Pergunta Misteriosa, Detetive da História e
    // Matemática da Vida Real): entram uma única vez no estado já salvo,
    // sem apagar nem duplicar afazeres editados pelo pai.
    if (!loaded.missoesEstudo) {
      for (let d = 1; d <= 7; d++) {
        for (const t of STUDY_MISSIONS[d]) {
          if (!state.homeMissions[d].some((m: any) => m.id === t.id) && state.homeMissions[d].length < 17) {
            state.homeMissions[d].push({ ...t });
          }
          if (!state.days[d].home[t.id]) state.days[d].home[t.id] = { status: "pending", photoId: null, awarded: false, at: null };
        }
      }
      state.missoesEstudo = true;
    }
    state.stats = { ...base.stats, ...(loaded.stats || {}) };
    state.stats.areas = { ...base.stats.areas, ...(loaded.stats?.areas || {}) };
  }
} catch (e) { console.error("Falha ao ler state.json, começando do zero:", e); }

function save() {
  state.updatedAt = new Date().toISOString();
  const tmp = STATE_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(state, null, 2));
  renameSync(tmp, STATE_FILE);
}
if (!existsSync(STATE_FILE)) save();

// Virada de semana das tarefinhas de rotina: na semana seguinte elas
// voltam a ficar disponíveis para fazer de novo, sem apagar estrelas já
// ganhas, fotos nem histórico. Tarefinha ainda esperando aprovação do pai
// NÃO é apagada: continua na lista dele e, ao aprovar (ou pedir refazer),
// libera a tarefinha da semana nova. Migração segura: estado antigo sem
// routineWeek entra na semana atual sem zerar nada do que já foi feito.
function freshRoutineSlot(slot: any): any {
  return {
    status: "pending", photoId: null, awarded: false, at: null, week: null,
    everAwarded: Boolean(slot?.everAwarded || slot?.awarded),
    stars: slot?.stars,
  };
}
function rolloverRoutineWeek(): boolean {
  const wk = weekKeySP();
  if (!/^\d{4}-W\d{2}$/.test(String(state.routineWeek || ""))) {
    state.routineWeek = wk;
    if (!Array.isArray(state.routineWeekHistory)) state.routineWeekHistory = [];
    save();
    return true;
  }
  if (state.routineWeek === wk) return false;
  const from = state.routineWeek;
  let reset = 0, waiting = 0;
  for (let d = 1; d <= 7; d++) {
    for (const id of ROUTINE_IDS) {
      const slot = state.days[d]?.home?.[id];
      if (!slot) continue;
      if (slot.status === "waiting") {
        waiting++;
        if (!slot.week) slot.week = from; // enviada antes da repetição existir
        continue;
      }
      if (slot.status === "approved" || slot.status === "redo" || slot.awarded) {
        state.days[d].home[id] = freshRoutineSlot(slot);
        reset++;
      }
    }
  }
  state.routineWeek = wk;
  if (!Array.isArray(state.routineWeekHistory)) state.routineWeekHistory = [];
  state.routineWeekHistory.push({ from, to: wk, at: new Date().toISOString(), reset, waiting });
  state.routineWeekHistory = state.routineWeekHistory.slice(-52);
  save();
  return true;
}

// Hashes trocados pelo painel do pai ficam em auth.json (nunca vão para o cliente).
let authOverrides: any = {};
try { if (existsSync(AUTH_FILE)) authOverrides = JSON.parse(readFileSync(AUTH_FILE, "utf8")); } catch {}
function saveAuth() { writeFileSync(AUTH_FILE, JSON.stringify(authOverrides)); }

// ---------- Autenticação ----------
function hashCode(code: string): string {
  const salt = randomBytes(16);
  return salt.toString("hex") + ":" + scryptSync(code, salt, 64).toString("hex");
}
function verifyCode(code: string, stored: string | undefined): boolean {
  if (!stored || !code) return false;
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, "hex");
    const actual = scryptSync(code, Buffer.from(saltHex, "hex"), expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch { return false; }
}
function storedHash(role: string): string | undefined {
  if (role === "child") return authOverrides.child || process.env.CHILD_CODE_HASH;
  return authOverrides.parent || process.env.PARENT_PIN_HASH;
}
function sign(payload: string): string {
  return createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
}
function makeSession(role: string): string {
  const payload = Buffer.from(JSON.stringify({ role, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString("base64url");
  return payload + "." + sign(payload);
}
function readSession(req: Request): string | null {
  if (!SESSION_SECRET) return null;
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)sessao=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = decodeURIComponent(m[1]).split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (data.exp < Date.now()) return null;
    if (data.role !== "child" && data.role !== "parent") return null;
    return data.role;
  } catch { return null; }
}

// Limite de tentativas de login por IP: 8 falhas em 15 minutos.
const loginFails = new Map<string, number[]>();
function loginBlocked(ip: string): boolean {
  const now = Date.now();
  const list = (loginFails.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  loginFails.set(ip, list);
  return list.length >= 8;
}
function recordLoginFail(ip: string) {
  const list = loginFails.get(ip) || [];
  list.push(Date.now());
  loginFails.set(ip, list);
}

// ---------- Respostas ----------
const SECURITY_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'self'",
};
function json(data: any, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS, ...extra },
  });
}
const err = (msg: string, status = 400) => json({ error: msg }, status);

function awardStars(n: number) { state.stars += n; state.totalStarsEarned += n; }
function awardCoins(n: number) { state.coins += n; state.totalCoinsEarned += n; }
function noteAttempt(area: string, correct: boolean, day: number, detail: string) {
  const a = state.stats.areas[area];
  if (a) { a.attempts++; if (correct) a.correct++; }
  if (!correct && detail) {
    state.stats.difficulties.unshift({ area, day, detail: String(detail).slice(0, 160), at: new Date().toISOString() });
    state.stats.difficulties = state.stats.difficulties.slice(0, 60);
  }
}
function maybeUnlockNext(day: number) {
  const d = state.days[day];
  if (d.english.awarded && d.history.done && d.word.done && day < 7 && state.unlockedDay < day + 1) {
    state.unlockedDay = day + 1;
  }
}
const norm = (s: any) => String(s || "").trim().toLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");

// ---------- Fotos ----------
const MIME_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
function checkMagic(buf: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8;
  if (mime === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/webp") return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  return false;
}
function savePhoto(dataUrl: string, day: number, kind: string, missionId: string | null): any | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length < 40 || buf.length > 2_500_000) return null;
  if (!checkMagic(buf, m[1])) return null;
  const id = Date.now().toString(36) + randomBytes(6).toString("hex");
  const file = id + "." + MIME_EXT[m[1]];
  writeFileSync(join(PHOTO_DIR, file), buf);
  const photo = { id, day, kind, missionId, status: "waiting", file, mime: m[1], at: new Date().toISOString() };
  state.photos.unshift(photo);
  return photo;
}
function deletePhotoFile(photo: any) {
  try { unlinkSync(join(PHOTO_DIR, photo.file)); } catch {}
}

// ---------- Servidor ----------
const server = Bun.serve({
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;
    const role = readSession(req);
    const secure = req.headers.get("x-forwarded-proto") === "https" || url.protocol === "https:";
    const cookieAttrs = `HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 3600}${secure ? "; Secure" : ""}`;

    // Na primeira visita da semana nova, as tarefinhas de rotina voltam.
    rolloverRoutineWeek();

    if (path === "/health") return json({ ok: true, configured: Boolean(SESSION_SECRET && storedHash("child") && storedHash("parent")), versao: "atualizar-som-revisao-20261219", semanaRotina: state.routineWeek });
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain", ...SECURITY_HEADERS } });
    if (path === "/" || path === "/index.html") {
      return new Response(Bun.file(INDEX_FILE), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", ...SECURITY_HEADERS } });
    }
    const PUBLIC_FILES: Record<string, string> = {
      "/favicon.ico": "image/png",
      "/favicon.png": "image/png",
      "/apple-touch-icon.png": "image/png",
      "/icon-192.png": "image/png",
      "/icon-512.png": "image/png",
      "/manifest.webmanifest": "application/manifest+json",
      "/coruja-exploradora.webp": "image/webp",
      "/avatar3d.js": "text/javascript; charset=utf-8",
      "/vendor/three.module.js": "text/javascript; charset=utf-8",
      "/vendor/three.core.js": "text/javascript; charset=utf-8",
    };
    if (path in PUBLIC_FILES) {
      const fileName = path === "/favicon.ico" ? "favicon.png" : path.slice(1);
      const file = join(import.meta.dir, "public", fileName);
      if (!existsSync(file)) return err("Não encontrado.", 404);
      return new Response(Bun.file(file), {
        headers: { "Content-Type": PUBLIC_FILES[path], "Cache-Control": "public, max-age=86400", ...SECURITY_HEADERS },
      });
    }
    // Recortes do avatar/bichinho: só para quem fez login, como o resto da página.
    if (path.startsWith("/assets/")) {
      if (!role) return err("Faça login para continuar.", 401);
      const name = path.slice("/assets/".length);
      if (!/^avatar-[a-z]+\.webp$/.test(name)) return err("Não encontrado.", 404);
      const file = join(ASSETS_DIR, name);
      if (!existsSync(file)) return err("Não encontrado.", 404);
      return new Response(Bun.file(file), {
        headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", ...SECURITY_HEADERS },
      });
    }
    // Áudios curtos de inglês, espanhol e da palavra culta: só para quem fez login.
    if (path.startsWith("/audio/")) {
      if (!role) return err("Faça login para continuar.", 401);
      const name = path.slice("/audio/".length);
      if (!/^(en|pt|es)\/(day[1-7]|extra)-[a-z-]+\.mp3$/.test(name)) return err("Não encontrado.", 404);
      const file = join(import.meta.dir, "public", "audio", name);
      if (!existsSync(file)) return err("Não encontrado.", 404);
      return new Response(Bun.file(file), {
        headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400", ...SECURITY_HEADERS },
      });
    }
    if (!path.startsWith("/api/")) return err("Não encontrado.", 404);

    let body: any = {};
    if (method === "POST" || method === "DELETE") {
      const text = await req.text();
      if (text.length > 4_000_000) return err("Pedido muito grande.", 413);
      if (text) { try { body = JSON.parse(text); } catch { return err("JSON inválido."); } }
    }

    // --- Login / logout / sessão ---
    if (path === "/api/login" && method === "POST") {
      if (!SESSION_SECRET || !storedHash("child") || !storedHash("parent"))
        return err("A página ainda não foi configurada. Avise o pai.", 503);
      const ip = srv.requestIP(req)?.address || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
      if (loginBlocked(ip)) return err("Muitas tentativas. Espere 15 minutos e tente de novo.", 429);
      const wanted = body.role === "parent" ? "parent" : "child";
      const code = String(body.code || "");
      if (!verifyCode(code, storedHash(wanted))) {
        recordLoginFail(ip);
        await Bun.sleep(600);
        return err(wanted === "parent" ? "Senha incorreta." : "Código incorreto. Confira e tente de novo.", 401);
      }
      loginFails.delete(ip);
      return json({ ok: true, role: wanted }, 200, { "Set-Cookie": `sessao=${encodeURIComponent(makeSession(wanted))}; ${cookieAttrs}` });
    }
    if (path === "/api/logout" && method === "POST") {
      return json({ ok: true }, 200, { "Set-Cookie": `sessao=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}` });
    }
    if (!role) return err("Faça login para continuar.", 401);
    if (path === "/api/me" && method === "GET") return json({ role });
    if (path === "/api/state" && method === "GET") return json({ role, state });

    // Foto: só autenticado, nunca pública.
    const photoMatch = path.match(/^\/api\/photos\/([A-Za-z0-9]+)$/);
    if (photoMatch && method === "GET") {
      const photo = state.photos.find((p: any) => p.id === photoMatch[1]);
      if (!photo || !existsSync(join(PHOTO_DIR, photo.file))) return err("Foto não encontrada.", 404);
      return new Response(Bun.file(join(PHOTO_DIR, photo.file)), {
        headers: { "Content-Type": photo.mime, "Cache-Control": "private, no-store", ...SECURITY_HEADERS },
      });
    }
    if (photoMatch && method === "DELETE") {
      const idx = state.photos.findIndex((p: any) => p.id === photoMatch[1]);
      if (idx < 0) return err("Foto não encontrada.", 404);
      const photo = state.photos[idx];
      if (role !== "parent" && photo.status !== "waiting") return err("Esta foto já foi avaliada.", 403);
      // Se a missão apontava para esta foto, volta para pendente.
      const d = state.days[photo.day];
      if (photo.kind === "art" && d?.art.photoId === photo.id) { d.art = { status: "pending", photoId: null, awarded: d.art.awarded, at: null }; }
      if (photo.kind === "home" && photo.missionId && d?.home[photo.missionId]?.photoId === photo.id) {
        const old = d.home[photo.missionId];
        d.home[photo.missionId] = {
          status: "pending", photoId: null, awarded: old.awarded, at: null,
          week: old.week || null, everAwarded: Boolean(old.everAwarded || old.awarded), stars: old.stars,
        };
      }
      deletePhotoFile(photo);
      state.photos.splice(idx, 1);
      save();
      return json({ ok: true, state });
    }

    const day = Number(body.day);
    const dayOk = Number.isInteger(day) && day >= 1 && day <= 7;
    const dayUnlocked = dayOk && day <= state.unlockedDay;

    // --- Tempo de uso (batimento do cliente, com teto) ---
    if (path === "/api/time" && method === "POST") {
      const secs = Math.min(120, Math.max(0, Number(body.seconds) || 0));
      if (role === "child") {
        state.stats.seconds += secs;
        const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
        if (state.stats.todayDate !== today) { state.stats.todayDate = today; state.stats.todaySeconds = 0; }
        state.stats.todaySeconds = (state.stats.todaySeconds || 0) + secs;
        save();
      }
      return json({ ok: true, seconds: state.stats.seconds });
    }

    // --- Tentativas (acertos e dificuldades) ---
    if (path === "/api/attempt" && method === "POST") {
      if (!dayUnlocked) return err("Este mundo ainda está fechado.", 403);
      const area = ["english", "spanish", "history", "word", "game", "portugues", "ciencias", "cabofrio"].includes(body.area) ? body.area : null;
      if (!area) return err("Área inválida.");
      noteAttempt(area, Boolean(body.correct), day, String(body.detail || ""));
      save();
      return json({ ok: true });
    }

    // --- Conclusão de partes (estrelas concedidas uma única vez) ---
    if (path === "/api/complete" && method === "POST") {
      if (!dayUnlocked) return err("Este mundo ainda está fechado.", 403);
      const def = DAYS[day], d = state.days[day], part = String(body.part || "");
      let stars = 0, coins = 0, correct = true;

      if (part === "english-listen") {
        const heard: string[] = Array.isArray(body.heard) ? body.heard.map(norm) : [];
        if (!def.words.every((w) => heard.includes(norm(w)))) return err("Ouça as 4 palavras primeiro.");
        d.english.listen = true;
      } else if (part === "english-match") {
        const matches = body.matches || {};
        const ok = def.words.every((w, i) => matches[w] === def.icons[i]);
        noteAttempt("english", ok, day, ok ? "" : "Ligar palavra e figura");
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        d.english.match = true;
      } else if (part === "english-sentence") {
        const ok = norm(body.sentence) === norm(def.sentence);
        noteAttempt("english", ok, day, ok ? "" : `Montar a frase: ${String(body.sentence || "").slice(0, 60)}`);
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        d.english.sentence = true;
      } else if (part === "spanish-listen") {
        const heard: string[] = Array.isArray(body.heard) ? body.heard.map(norm) : [];
        if (!def.esWords.every((w) => heard.includes(norm(w)))) return err("Ouça as 4 palavras primeiro.");
        d.spanish.listen = true;
      } else if (part === "spanish-match") {
        const matches = body.matches || {};
        const ok = def.esWords.every((w, i) => matches[w] === def.esIcons[i]);
        noteAttempt("spanish", ok, day, ok ? "" : "Ligar palavra e figura em espanhol");
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        d.spanish.match = true;
      } else if (part === "spanish-sentence") {
        const ok = norm(body.sentence) === norm(def.esSentence);
        noteAttempt("spanish", ok, day, ok ? "" : `Montar a frase em espanhol: ${String(body.sentence || "").slice(0, 60)}`);
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        d.spanish.sentence = true;
      } else if (part === "history") {
        const ok = Number(body.answerIndex) === def.historyCorrect;
        d.history.attempts++;
        noteAttempt("history", ok, day, ok ? "" : "Pergunta de história");
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        if (!d.history.done) { d.history.done = true; stars = 5; awardStars(5); }
      } else if (part === "word") {
        const sentence = String(body.sentence || "").trim().slice(0, 300);
        if (sentence.split(/\s+/).filter(Boolean).length < 3) return err("Escreva uma frase com pelo menos 3 palavras.");
        noteAttempt("word", true, day, "");
        if (!d.word.done) { d.word.done = true; d.word.sentence = sentence; stars = 3; awardStars(3); }
        else d.word.sentence = sentence;
      } else if (part === "game") {
        const type = String(body.gameType || "");
        if (!GAME_TYPES.includes(type)) return err("Jogo inválido.");
        let ok = false;
        if (type === "memory") ok = Number(body.pairs) >= 4;
        if (type === "quiz") ok = Number(body.score) >= 3 && Number(body.total) >= 4;
        if (type === "spell") ok = norm(body.word) === norm(def.spellWord);
        if (["portugues", "ciencias", "cabofrio"].includes(type)) ok = Number(body.score) >= 3 && Number(body.total) >= 4;
        noteAttempt(["portugues", "ciencias", "cabofrio"].includes(type) ? type : "game", ok, day, ok ? "" : `Jogo ${type}: ${Number(body.score) || 0}/${Number(body.total) || 0}`);
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        if (!state.games[day][type]) { state.games[day][type] = true; coins = 10; awardCoins(10); }
        if (type === def.gameOfDay && !d.gameOfDayAwarded) { d.gameOfDayAwarded = true; stars = 5; awardStars(5); }
      } else return err("Parte inválida.");

      // Inglês completo (3 etapas) vale 5 estrelas, uma vez.
      if (part.startsWith("english") && d.english.listen && d.english.match && d.english.sentence && !d.english.awarded) {
        d.english.awarded = true; stars += 5; awardStars(5);
      }
      // Espanhol completo (3 etapas) vale 5 estrelas, uma vez.
      if (part.startsWith("spanish") && d.spanish.listen && d.spanish.match && d.spanish.sentence && !d.spanish.awarded) {
        d.spanish.awarded = true; stars += 5; awardStars(5);
      }
      maybeUnlockNext(day);
      save();
      return json({ ok: true, correct, stars, coins, state });
    }

    // --- Missões de casa e artes (foto opcional; aguardando aprovação) ---
    if (path === "/api/missions/submit" && method === "POST") {
      if (!dayUnlocked) return err("Este mundo ainda está fechado.", 403);
      const kind = body.kind === "art" ? "art" : body.kind === "home" ? "home" : null;
      if (!kind) return err("Tipo inválido.");
      const d = state.days[day];
      let slot: any, missionId: string | null = null;
      if (kind === "art") slot = d.art;
      else {
        missionId = String(body.missionId || "");
        const mission = (state.homeMissions[day] || []).find((m: any) => m.id === missionId);
        if (!mission) return err("Missão inválida.");
        if (!d.home[missionId]) d.home[missionId] = { status: "pending", photoId: null, awarded: false, at: null };
        slot = d.home[missionId];
        slot.stars = mission.stars;
      }
      if (slot.status === "approved") return err("Esta missão já foi aprovada.", 409);
      if (slot.status === "waiting") return err("Esta missão já está esperando aprovação.", 409);
      let photo: any = null;
      if (body.photoDataUrl) {
        photo = savePhoto(String(body.photoDataUrl), day, kind, missionId);
        if (!photo) return err("A foto não pôde ser enviada. Tente outra foto.");
      }
      slot.status = "waiting";
      slot.photoId = photo ? photo.id : null;
      slot.at = new Date().toISOString();
      if (kind === "home" && missionId && ROUTINE_IDS.has(missionId)) slot.week = weekKeySP();
      save();
      return json({ ok: true, state });
    }

    // --- Avatar e lojinha ---
    if (path === "/api/avatar" && method === "POST") {
      const a = body.avatar || {};
      const clamp = (v: any, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
      const accessory = String(a.accessory || "");
      if (accessory && !(accessory in SHOP)) return err("Acessório inválido.");
      if (accessory && !state.avatar.owned.includes(accessory)) return err("Você ainda não tem este acessório.", 403);
      state.avatar = {
        skin: clamp(a.skin, 4), hair: clamp(a.hair, 4), hairColor: clamp(a.hairColor, 5),
        outfit: clamp(a.outfit, 4), accessory, owned: state.avatar.owned,
      };
      save();
      return json({ ok: true, state });
    }
    if (path === "/api/shop/buy" && method === "POST") {
      const item = String(body.itemId || "");
      if (!(item in SHOP)) return err("Item inválido.");
      if (state.avatar.owned.includes(item)) return err("Você já tem este item.", 409);
      if (state.coins < SHOP[item]) return err("Moedas insuficientes. Jogue mais um pouquinho!", 402);
      state.coins -= SHOP[item];
      state.avatar.owned.push(item);
      state.avatar.accessory = item;
      save();
      return json({ ok: true, state });
    }

    // --- Bichinho companheiro ---
    if (path === "/api/pet" && method === "POST") {
      const p = body.pet || {};
      const type = String(p.type || state.pet.type);
      if (!PET_TYPES.includes(type)) return err("Bichinho inválido.");
      const accessory = String(p.accessory ?? state.pet.accessory ?? "");
      if (accessory && !(accessory in PET_SHOP)) return err("Acessório inválido.");
      if (accessory && !state.pet.owned.includes(accessory)) return err("Você ainda não tem este acessório do bichinho.", 403);
      state.pet = {
        type,
        name: typeof p.name === "string" ? p.name.trim().slice(0, 24) : state.pet.name,
        accessory, owned: state.pet.owned,
      };
      state.avatar3d.pet = type;
      save();
      return json({ ok: true, state });
    }
    if (path === "/api/pet/buy" && method === "POST") {
      const item = String(body.itemId || "");
      const price = PET_SHOP[item];
      if (!price) return err("Item inválido.");
      if (state.pet.owned.includes(item)) return err("Seu bichinho já tem este item.", 409);
      if (price.coins && state.coins < price.coins) return err("Moedas insuficientes. Jogue mais um pouquinho!", 402);
      if (price.stars && state.stars < price.stars) return err("Estrelas insuficientes para este acessório.", 402);
      if (price.coins) state.coins -= price.coins;
      if (price.stars) state.stars -= price.stars;
      state.pet.owned.push(item);
      state.pet.accessory = item;
      save();
      return json({ ok: true, state });
    }

    // --- Pedido de recompensa (debita estrelas) ---
    // Avatar 3D personalizável: escolha salva e itens desbloqueáveis.
    const AVATAR3D_OPTIONS: Record<string, string[]> = {
      outfit: ["vestido", "macacao", "saia", "festa"],
      outfitColor: ["rosa", "roxo", "azul", "menta", "coral", "dourado", "arcoiris"],
      hair: ["solto", "coque", "trancinhas", "cacheado"],
      hairColor: ["castanho", "preto", "loiro", "ruivo", "rosa", "azul"],
      accessory: ["", "laco", "tiara", "chapeu", "coroa", "oculos", "fones", "varinha"],
      shoes: ["rosa", "branco", "roxo", "vermelho", "dourado", "azul"],
      pet: PET_TYPES,
    };
    const AVATAR3D_LOCKS: Record<string, { coins?: number; stars?: number }> = {
      "outfit:macacao": { coins: 30 }, "outfit:saia": { coins: 50 }, "outfit:festa": { stars: 20 },
      "outfitColor:dourado": { coins: 40 }, "outfitColor:arcoiris": { stars: 15 },
      "hair:cacheado": { coins: 30 },
      "hairColor:rosa": { coins: 40 }, "hairColor:azul": { coins: 40 },
      "accessory:tiara": { coins: 35 },
      "shoes:dourado": { coins: 30 },
    };
    const avatar3dUnlocked = (key: string) => {
      if (!(key in AVATAR3D_LOCKS)) {
        const acc = key.startsWith("accessory:") ? key.slice("accessory:".length) : "";
        if (acc && acc !== "laco" && acc in SHOP) return state.avatar.owned.includes(acc);
        return true;
      }
      return state.avatar3d.owned.includes(key);
    };
    if (path === "/api/avatar3d" && method === "POST") {
      const a = body.avatar3d || {};
      const next: any = { ...state.avatar3d };
      next.skin = Math.max(0, Math.min(4, Number(a.skin) || 0));
      for (const field of Object.keys(AVATAR3D_OPTIONS)) {
        const value = String(a[field] ?? next[field] ?? "");
        if (!AVATAR3D_OPTIONS[field].includes(value)) return err("Opção inválida do avatar.");
        if (value && !avatar3dUnlocked(field + ":" + value)) return err("Este item ainda está bloqueado.", 403);
        next[field] = value;
      }
      next.owned = state.avatar3d.owned;
      state.avatar3d = next;
      state.pet.type = next.pet;
      save();
      return json({ ok: true, state });
    }
    if (path === "/api/avatar3d/unlock" && method === "POST") {
      const key = String(body.key || "");
      const lock = AVATAR3D_LOCKS[key];
      if (!lock) return err("Item inválido.");
      if (state.avatar3d.owned.includes(key)) return err("Você já tem este item.", 409);
      if (lock.coins && state.coins < lock.coins) return err("Moedas insuficientes. Jogue mais um pouquinho!", 402);
      if (lock.stars && state.stars < lock.stars) return err("Estrelas insuficientes. Complete mais missões!", 402);
      if (lock.coins) state.coins -= lock.coins;
      if (lock.stars) state.stars -= lock.stars;
      state.avatar3d.owned.push(key);
      save();
      return json({ ok: true, state });
    }
    if (path === "/api/rewards/request" && method === "POST") {
      const reward = state.rewards.find((r: any) => r.id === String(body.rewardId || ""));
      if (!reward) return err("Recompensa inválida.");
      if (state.stars < reward.cost) return err("Estrelas insuficientes para esta recompensa.", 402);
      state.stars -= reward.cost;
      state.rewardRequests.unshift({
        id: Date.now().toString(36) + randomBytes(4).toString("hex"),
        rewardId: reward.id, title: reward.title, icon: reward.icon, cost: reward.cost,
        status: "requested", at: new Date().toISOString(),
      });
      save();
      return json({ ok: true, state });
    }

    // --- Somente pai ---
    if (path.startsWith("/api/parent/")) {
      if (role !== "parent") return err("Esta área é só do pai.", 403);

      if (path === "/api/parent/approve") {
        if (!dayOk) return err("Dia inválido.");
        const kind = body.kind === "art" ? "art" : "home";
        const decision = body.decision === "redo" ? "redo" : "approved";
        const d = state.days[day];
        let slot: any, missionId: string | null = null;
        if (kind === "art") slot = d.art;
        else {
          missionId = String(body.missionId || "");
          if (!d.home[missionId]) return err("Missão inválida.");
          slot = d.home[missionId];
        }
        if (slot.status !== "waiting") return err("Esta missão não está esperando aprovação.", 409);
        slot.status = decision;
        if (slot.photoId) {
          const photo = state.photos.find((p: any) => p.id === slot.photoId);
          if (photo) photo.status = decision;
        }
        let stars = 0;
        if (decision === "approved" && !slot.awarded) {
          slot.awarded = true;
          slot.everAwarded = true;
          const mission = (state.homeMissions[day] || []).find((m: any) => m.id === missionId);
          stars = kind === "art" ? 6 : Math.min(20, Math.max(1, Math.floor(Number(slot.stars || mission?.stars) || 2)));
          awardStars(stars);
        }
        // Tarefinha de rotina enviada na semana passada e decidida agora:
        // as estrelas daquela semana entram (acima) e a tarefinha já fica
        // livre para ela fazer a desta semana, sem ganhar duas vezes na
        // mesma semana.
        if (kind === "home" && missionId && ROUTINE_IDS.has(missionId) && slot.week && slot.week !== weekKeySP()) {
          d.home[missionId] = freshRoutineSlot(slot);
        }
        save();
        return json({ ok: true, stars, state });
      }

      if (path === "/api/parent/settings") {
        if (typeof body.childName === "string") state.childName = body.childName.trim().slice(0, 40);
        if (typeof body.soundOn === "boolean") state.soundOn = body.soundOn;
        if (Array.isArray(body.rewards)) {
          const clean = body.rewards.slice(0, 12).map((r: any, i: number) => ({
            id: String(r.id || "recompensa-" + i).slice(0, 40),
            icon: String(r.icon || "🎁").slice(0, 4),
            title: String(r.title || "").trim().slice(0, 60),
            cost: Math.min(10000, Math.max(1, Math.floor(Number(r.cost) || 1))),
          })).filter((r: any) => r.title);
          state.rewards = clean;
        }
        save();
        return json({ ok: true, state });
      }


      if (path === "/api/parent/home-missions") {
        const missions = cleanHomeMissions(body.missions);
        if (!missions) return err("Confira os afazeres: cada um precisa de nome, e são de 1 a 8 por dia.");
        const daysToApply = body.applyAll ? [1, 2, 3, 4, 5, 6, 7] : [day];
        if (!body.applyAll && !dayOk) return err("Dia inválido.");
        for (const d of daysToApply) {
          state.homeMissions[d] = JSON.parse(JSON.stringify(missions));
          for (const m of missions) {
            if (!state.days[d].home[m.id]) state.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
          }
        }
        save();
        return json({ ok: true, state });
      }

      if (path === "/api/parent/unlock") {
        const n = Math.min(7, Math.max(1, Math.floor(Number(body.unlockedDay) || 1)));
        state.unlockedDay = n;
        save();
        return json({ ok: true, state });
      }

      if (path === "/api/parent/reward-decision") {
        const reqItem = state.rewardRequests.find((r: any) => r.id === String(body.requestId || ""));
        if (!reqItem) return err("Pedido não encontrado.", 404);
        if (reqItem.status !== "requested") return err("Este pedido já foi resolvido.", 409);
        if (body.decision === "returned") { reqItem.status = "returned"; state.stars += reqItem.cost; }
        else reqItem.status = "delivered";
        reqItem.decidedAt = new Date().toISOString();
        save();
        return json({ ok: true, state });
      }

      if (path === "/api/parent/change-secret") {
        const which = body.which === "child" ? "child" : "parent";
        const code = String(body.newCode || "");
        if (code.length < 4 || code.length > 64) return err("Use de 4 a 64 caracteres.");
        authOverrides[which] = hashCode(code);
        saveAuth();
        return json({ ok: true });
      }

      if (path === "/api/parent/reset") {
        if (body.confirm !== "ZERAR") return err('Digite ZERAR para confirmar.');
        for (const photo of state.photos) deletePhotoFile(photo);
        try { for (const f of readdirSync(PHOTO_DIR)) unlinkSync(join(PHOTO_DIR, f)); } catch {}
        const keepName = state.childName, keepRewards = state.rewards, keepHome = state.homeMissions, keepSound = state.soundOn !== false;
        const keepPet = { type: state.pet?.type || "gato", name: state.pet?.name || "" };
        state = defaultState();
        state.childName = keepName;
        state.rewards = keepRewards;
        state.homeMissions = keepHome;
        state.soundOn = keepSound;
        for (let d = 1; d <= 7; d++) for (const m of state.homeMissions[d]) if (!state.days[d].home[m.id]) state.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
        state.pet.type = keepPet.type; // o bichinho e o nome dele ficam; acessórios zeram
        state.pet.name = keepPet.name;
        save();
        return json({ ok: true, state });
      }
      return err("Não encontrado.", 404);
    }

    return err("Não encontrado.", 404);
  },
});
console.log(`Página infantil no ar na porta ${server.port} (dados em ${DATA_DIR})`);
