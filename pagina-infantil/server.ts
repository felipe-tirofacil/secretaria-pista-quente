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
const GAME_FILE = join(DATA_DIR, "ultima-carta.json");
const NAVAL_FILE = join(DATA_DIR, "batalha-naval.json");
const KART_FILE = join(DATA_DIR, "corrida-corujinha.json");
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


// ---------- Semanas 2 a 4 (4 semanas no total = 1 mês de assinatura) ----------
DAYS[8] = { words: ["cow", "pig", "horse", "duck"], icons: ["🐄", "🐷", "🐴", "🦆"], sentence: "The cow is big", historyCorrect: 0, word: "cultivar", home: ["s2-ajudar-regar", "s2-guardar-calcados", "s2-separar-roupa"], gameOfDay: "memory", spellWord: "cow", esWords: ["vaca", "cerdo", "caballo", "pato"], esIcons: ["🐄", "🐷", "🐴", "🦆"], esSentence: "La vaca es grande" };
DAYS[9] = { words: ["wave", "boat", "shell", "sand"], icons: ["🌊", "⛵", "🐚", "🏖️"], sentence: "I see a boat", historyCorrect: 0, word: "horizonte", home: ["s2-toalha", "s2-copos", "s2-desenho-mar"], gameOfDay: "quiz", spellWord: "boat", esWords: ["ola", "barco", "concha", "arena"], esIcons: ["🌊", "⛵", "🐚", "🏖️"], esSentence: "Veo un barco" };
DAYS[10] = { words: ["bee", "butterfly", "leaf", "seed"], icons: ["🐝", "🦋", "🍃", "🌱"], sentence: "The bee is small", historyCorrect: 1, word: "polinização", home: ["s2-plantinha", "s2-folhas", "s2-cartao-flor"], gameOfDay: "spell", spellWord: "bee", esWords: ["abeja", "mariposa", "hoja", "semilla"], esIcons: ["🐝", "🦋", "🍃", "🌱"], esSentence: "La abeja es pequeña" };
DAYS[11] = { words: ["rain", "cloud", "wind", "rainbow"], icons: ["🌧️", "☁️", "💨", "🌈"], sentence: "I like the rain", historyCorrect: 0, word: "tempestade", home: ["s2-guarda-chuva", "s2-janela", "s2-livro-chuva"], gameOfDay: "memory", spellWord: "rain", esWords: ["lluvia", "nube", "viento", "arcoíris"], esIcons: ["🌧️", "☁️", "💨", "🌈"], esSentence: "Me gusta la lluvia" };
DAYS[12] = { words: ["monkey", "frog", "snake", "owl"], icons: ["🐵", "🐸", "🐍", "🦉"], sentence: "The frog can jump", historyCorrect: 2, word: "preservar", home: ["s2-brinquedos-tipo", "s2-mesa-limpa", "s2-som-animais"], gameOfDay: "quiz", spellWord: "frog", esWords: ["mono", "rana", "serpiente", "búho"], esIcons: ["🐵", "🐸", "🐍", "🦉"], esSentence: "La rana puede saltar" };
DAYS[13] = { words: ["star", "sky", "night", "dream"], icons: ["⭐", "🌌", "🌙", "💤"], sentence: "I see a star", historyCorrect: 1, word: "universo", home: ["s2-pijama", "s2-dentes-noite", "s2-boa-noite"], gameOfDay: "spell", spellWord: "star", esWords: ["estrella", "cielo", "noche", "sueño"], esIcons: ["⭐", "🌌", "🌙", "💤"], esSentence: "Veo una estrella" };
DAYS[14] = { words: ["chick", "puppy", "kitten", "egg"], icons: ["🐣", "🐶", "🐱", "🥚"], sentence: "The chick is yellow", historyCorrect: 0, word: "instinto", home: ["s2-cuidar-bichinho", "s2-caixa-brinquedos", "s2-desenho-bebe"], gameOfDay: "quiz", spellWord: "egg", esWords: ["pollito", "cachorro", "gatito", "huevo"], esIcons: ["🐣", "🐶", "🐱", "🥚"], esSentence: "El pollito es amarillo" };
DAYS[15] = { words: ["book", "pencil", "school", "teacher"], icons: ["📚", "✏️", "🏫", "👩‍🏫"], sentence: "I have a book", historyCorrect: 2, word: "conhecimento", home: ["s3-mochila-escola", "s3-lapis-lugar", "s3-recado-professora"], gameOfDay: "memory", spellWord: "book", esWords: ["libro", "lápiz", "escuela", "maestra"], esIcons: ["📚", "✏️", "🏫", "👩‍🏫"], esSentence: "Tengo un libro" };
DAYS[16] = { words: ["house", "door", "window", "bed"], icons: ["🏠", "🚪", "🪟", "🛏️"], sentence: "This is my house", historyCorrect: 1, word: "arquitetura", home: ["s3-cama-arrumada", "s3-porta-fechada", "s3-ajudar-cozinha"], gameOfDay: "quiz", spellWord: "house", esWords: ["casa", "puerta", "ventana", "cama"], esIcons: ["🏠", "🚪", "🪟", "🛏️"], esSentence: "Esta es mi casa" };
DAYS[17] = { words: ["shirt", "dress", "shoes", "hat"], icons: ["👕", "👗", "👟", "🎩"], sentence: "I like my dress", historyCorrect: 0, word: "elegância", home: ["s3-roupa-gaveta", "s3-sapatos-par", "s3-escolher-look"], gameOfDay: "spell", spellWord: "hat", esWords: ["camiseta", "vestido", "zapatos", "sombrero"], esIcons: ["👕", "👗", "👟", "🎩"], esSentence: "Me gusta mi vestido" };
DAYS[18] = { words: ["ball", "doll", "kite", "toy"], icons: ["⚽", "🪆", "🪁", "🧸"], sentence: "I have a ball", historyCorrect: 2, word: "criatividade", home: ["s3-bola-lugar", "s3-boneca-cama", "s3-brinquedo-doar"], gameOfDay: "memory", spellWord: "ball", esWords: ["pelota", "muñeca", "cometa", "juguete"], esIcons: ["⚽", "🪆", "🪁", "🧸"], esSentence: "Tengo una pelota" };
DAYS[19] = { words: ["car", "bus", "bike", "train"], icons: ["🚗", "🚌", "🚲", "🚂"], sentence: "The bus is yellow", historyCorrect: 1, word: "itinerário", home: ["s3-capacete", "s3-olhar-rua", "s3-desenho-onibus"], gameOfDay: "quiz", spellWord: "bus", esWords: ["coche", "autobús", "bicicleta", "tren"], esIcons: ["🚗", "🚌", "🚲", "🚂"], esSentence: "El autobús es amarillo" };
DAYS[20] = { words: ["doctor", "firefighter", "baker", "farmer"], icons: ["👩‍⚕️", "🧑‍🚒", "👨‍🍳", "🧑‍🌾"], sentence: "The doctor helps me", historyCorrect: 0, word: "dedicação", home: ["s3-agradecer", "s3-cartao-ajuda", "s3-ajudar-vizinho"], gameOfDay: "spell", spellWord: "doctor", esWords: ["médica", "bombero", "panadero", "granjero"], esIcons: ["👩‍⚕️", "🧑‍🚒", "👨‍🍳", "🧑‍🌾"], esSentence: "La médica me ayuda" };
DAYS[21] = { words: ["street", "park", "shop", "bridge"], icons: ["🛣️", "🌳", "🏪", "🌉"], sentence: "I play in the park", historyCorrect: 2, word: "patrimônio", home: ["s3-lixo-lixeira", "s3-praca-cuidado", "s3-mapa-rua"], gameOfDay: "quiz", spellWord: "park", esWords: ["calle", "parque", "tienda", "puente"], esIcons: ["🛣️", "🌳", "🏪", "🌉"], esSentence: "Juego en el parque" };
DAYS[22] = { words: ["happy", "sad", "love", "friend"], icons: ["😊", "😢", "❤️", "👧"], sentence: "I am happy", historyCorrect: 1, word: "convivência", home: ["s4-abraco-familia", "s4-falar-sentimento", "s4-bilhete-amor"], gameOfDay: "memory", spellWord: "happy", esWords: ["feliz", "triste", "amor", "amiga"], esIcons: ["😊", "😢", "❤️", "👧"], esSentence: "Estoy feliz" };
DAYS[23] = { words: ["water", "fruit", "soap", "sleep"], icons: ["💧", "🍓", "🧼", "😴"], sentence: "I drink water", historyCorrect: 0, word: "nutrição", home: ["s4-agua-dia", "s4-fruta-lanche", "s4-maos-lavadas"], gameOfDay: "quiz", spellWord: "water", esWords: ["agua", "fruta", "jabón", "dormir"], esIcons: ["💧", "🍓", "🧼", "😴"], esSentence: "Bebo agua" };
DAYS[24] = { words: ["run", "jump", "swim", "dance"], icons: ["🏃", "🤸", "🏊", "💃"], sentence: "I can jump", historyCorrect: 2, word: "superação", home: ["s4-pular-corda", "s4-alongar", "s4-guardar-bola"], gameOfDay: "spell", spellWord: "jump", esWords: ["correr", "saltar", "nadar", "bailar"], esIcons: ["🏃", "🤸", "🏊", "💃"], esSentence: "Puedo saltar" };
DAYS[25] = { words: ["music", "paint", "song", "drum"], icons: ["🎵", "🎨", "🎤", "🥁"], sentence: "I like music", historyCorrect: 1, word: "harmonia", home: ["s4-cantar-familia", "s4-arte-parede", "s4-ritmo-palmas"], gameOfDay: "memory", spellWord: "music", esWords: ["música", "pintura", "canción", "tambor"], esIcons: ["🎵", "🎨", "🎤", "🥁"], esSentence: "Me gusta la música" };
DAYS[26] = { words: ["beach", "fish", "crab", "sun"], icons: ["🏖️", "🐠", "🦀", "☀️"], sentence: "I play on the beach", historyCorrect: 0, word: "ecossistema", home: ["s4-conchas", "s4-protetor", "s4-desenho-praia"], gameOfDay: "quiz", spellWord: "crab", esWords: ["playa", "pez", "cangrejo", "sol"], esIcons: ["🏖️", "🐠", "🦀", "☀️"], esSentence: "Juego en la playa" };
DAYS[27] = { words: ["earth", "recycle", "clean", "plant"], icons: ["🌍", "♻️", "✨", "🌱"], sentence: "I love the Earth", historyCorrect: 2, word: "sustentável", home: ["s4-separar-lixo", "s4-fechar-torneira", "s4-plantar-semente"], gameOfDay: "spell", spellWord: "earth", esWords: ["tierra", "reciclar", "limpio", "plantar"], esIcons: ["🌍", "♻️", "✨", "🌱"], esSentence: "Amo la Tierra" };
DAYS[28] = { words: ["party", "cake", "gift", "smile"], icons: ["🎉", "🎂", "🎁", "😄"], sentence: "What a fun party", historyCorrect: 1, word: "conquista", home: ["s4-ajudar-festa", "s4-agradecer-mes", "s4-foto-familia"], gameOfDay: "quiz", spellWord: "cake", esWords: ["fiesta", "pastel", "regalo", "sonrisa"], esIcons: ["🎉", "🎂", "🎁", "😄"], esSentence: "Qué fiesta tan divertida" };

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
// Afazeres de casa das Semanas 2 a 4.
HOME_DEFAULTS[8] = [{"id": "s2-ajudar-regar", "icon": "🪴", "title": "Regar com cuidado", "desc": "Regue uma plantinha com pouca água.", "stars": 2}, {"id": "s2-guardar-calcados", "icon": "👟", "title": "Sapatos em fila", "desc": "Deixe os sapatos um do lado do outro.", "stars": 2}, {"id": "s2-separar-roupa", "icon": "👕", "title": "Roupa do dia seguinte", "desc": "Separe a roupa de amanhã com ajuda de um adulto.", "stars": 2}];
HOME_DEFAULTS[9] = [{"id": "s2-toalha", "icon": "🏖️", "title": "Guardar a toalha", "desc": "Dobre a toalha e guarde no lugar.", "stars": 2}, {"id": "s2-copos", "icon": "🥤", "title": "Levar os copos", "desc": "Leve os copos para a pia com cuidado.", "stars": 2}, {"id": "s2-desenho-mar", "icon": "🌊", "title": "Desenho do mar", "desc": "Desenhe o mar e mostre para a família.", "stars": 2}];
HOME_DEFAULTS[10] = [{"id": "s2-plantinha", "icon": "🌱", "title": "Cuidar da plantinha", "desc": "Veja se a plantinha precisa de água.", "stars": 2}, {"id": "s2-folhas", "icon": "🍃", "title": "Juntar folhas secas", "desc": "Junte as folhas secas do cantinho.", "stars": 2}, {"id": "s2-cartao-flor", "icon": "🌷", "title": "Cartão com flor", "desc": "Desenhe uma flor num cartão para alguém.", "stars": 2}];
HOME_DEFAULTS[11] = [{"id": "s2-guarda-chuva", "icon": "☂️", "title": "Guardar o guarda-chuva", "desc": "Deixe o guarda-chuva secando no lugar certo.", "stars": 2}, {"id": "s2-janela", "icon": "🪟", "title": "Fechar a janela", "desc": "Feche a janela se a chuva apertar, com um adulto.", "stars": 2}, {"id": "s2-livro-chuva", "icon": "📖", "title": "Historinha de chuva", "desc": "Leia ou ouça uma historinha curtinha.", "stars": 2}];
HOME_DEFAULTS[12] = [{"id": "s2-brinquedos-tipo", "icon": "🧩", "title": "Separar brinquedos", "desc": "Separe os brinquedos por tipo.", "stars": 2}, {"id": "s2-mesa-limpa", "icon": "🧽", "title": "Limpar a mesinha", "desc": "Passe um paninho na sua mesinha.", "stars": 2}, {"id": "s2-som-animais", "icon": "🐸", "title": "Imitar sons", "desc": "Imite o som de três animais para a família adivinhar.", "stars": 2}];
HOME_DEFAULTS[13] = [{"id": "s2-pijama", "icon": "🌙", "title": "Pijama prontinho", "desc": "Deixe o pijama separado para a noite.", "stars": 2}, {"id": "s2-dentes-noite", "icon": "🪥", "title": "Dentes antes de dormir", "desc": "Escove os dentes antes de deitar.", "stars": 2}, {"id": "s2-boa-noite", "icon": "💛", "title": "Boa noite carinhoso", "desc": "Dê boa noite para todo mundo da casa.", "stars": 2}];
HOME_DEFAULTS[14] = [{"id": "s2-cuidar-bichinho", "icon": "🐣", "title": "Cuidar com carinho", "desc": "Ajude a cuidar de um bichinho ou de uma plantinha.", "stars": 2}, {"id": "s2-caixa-brinquedos", "icon": "🧸", "title": "Caixa de brinquedos", "desc": "Guarde tudo na caixa de brinquedos.", "stars": 2}, {"id": "s2-desenho-bebe", "icon": "🎨", "title": "Desenho de filhote", "desc": "Desenhe um filhotinho bem fofo.", "stars": 2}];
HOME_DEFAULTS[15] = [{"id": "s3-mochila-escola", "icon": "🎒", "title": "Mochila da escola", "desc": "Confira a mochila para amanhã.", "stars": 2}, {"id": "s3-lapis-lugar", "icon": "✏️", "title": "Lápis no estojo", "desc": "Guarde os lápis no estojo.", "stars": 2}, {"id": "s3-recado-professora", "icon": "💌", "title": "Recado gentil", "desc": "Desenhe um recado gentil para a professora.", "stars": 2}];
HOME_DEFAULTS[16] = [{"id": "s3-cama-arrumada", "icon": "🛏️", "title": "Cama arrumadinha", "desc": "Estique o lençol da sua cama.", "stars": 2}, {"id": "s3-porta-fechada", "icon": "🚪", "title": "Porta com cuidado", "desc": "Feche a porta devagarinho, sem bater.", "stars": 2}, {"id": "s3-ajudar-cozinha", "icon": "🍳", "title": "Ajudar na cozinha", "desc": "Ajude a guardar a louça seca.", "stars": 2}];
HOME_DEFAULTS[17] = [{"id": "s3-roupa-gaveta", "icon": "👗", "title": "Roupa na gaveta", "desc": "Guarde uma roupa dobrada na gaveta.", "stars": 2}, {"id": "s3-sapatos-par", "icon": "👟", "title": "Par de sapatos", "desc": "Junte os pares de sapatos.", "stars": 2}, {"id": "s3-escolher-look", "icon": "🎩", "title": "Escolher a roupa", "desc": "Escolha a roupa de amanhã e deixe separada.", "stars": 2}];
HOME_DEFAULTS[18] = [{"id": "s3-bola-lugar", "icon": "⚽", "title": "Bola no lugar", "desc": "Guarde a bola depois de brincar.", "stars": 2}, {"id": "s3-boneca-cama", "icon": "🪆", "title": "Boneca descansando", "desc": "Deixe a boneca ou o bichinho de pelúcia arrumado.", "stars": 2}, {"id": "s3-brinquedo-doar", "icon": "🎁", "title": "Brinquedo para doar", "desc": "Separe um brinquedo bom para doar.", "stars": 2}];
HOME_DEFAULTS[19] = [{"id": "s3-capacete", "icon": "🚲", "title": "Capacete guardado", "desc": "Guarde o capacete ou o boné no lugar.", "stars": 2}, {"id": "s3-olhar-rua", "icon": "🛣️", "title": "Olhar antes de atravessar", "desc": "Treine olhar para os dois lados com um adulto.", "stars": 2}, {"id": "s3-desenho-onibus", "icon": "🚌", "title": "Desenho do ônibus", "desc": "Desenhe um ônibus bem colorido.", "stars": 2}];
HOME_DEFAULTS[20] = [{"id": "s3-agradecer", "icon": "🙏", "title": "Agradecer quem ajuda", "desc": "Agradeça alguém que ajuda a sua família.", "stars": 2}, {"id": "s3-cartao-ajuda", "icon": "💌", "title": "Cartão de obrigada", "desc": "Faça um cartão de obrigada para alguém.", "stars": 2}, {"id": "s3-ajudar-vizinho", "icon": "🏠", "title": "Ajudar em casa", "desc": "Faça uma ajudinha sem ninguém pedir.", "stars": 2}];
HOME_DEFAULTS[21] = [{"id": "s3-lixo-lixeira", "icon": "🗑️", "title": "Lixo na lixeira", "desc": "Jogue o lixo no lugar certo.", "stars": 2}, {"id": "s3-praca-cuidado", "icon": "🌳", "title": "Cuidar da praça", "desc": "Se for à praça, deixe tudo limpinho.", "stars": 2}, {"id": "s3-mapa-rua", "icon": "🗺️", "title": "Mapa da rua", "desc": "Desenhe a sua rua e a sua casa.", "stars": 2}];
HOME_DEFAULTS[22] = [{"id": "s4-abraco-familia", "icon": "💛", "title": "Abraço em família", "desc": "Dê um abraço apertado em alguém da família.", "stars": 2}, {"id": "s4-falar-sentimento", "icon": "😊", "title": "Falar do sentimento", "desc": "Conte como você está se sentindo hoje.", "stars": 2}, {"id": "s4-bilhete-amor", "icon": "❤️", "title": "Bilhete de amor", "desc": "Desenhe um coração para alguém especial.", "stars": 2}];
HOME_DEFAULTS[23] = [{"id": "s4-agua-dia", "icon": "💧", "title": "Beber água", "desc": "Beba água ao longo do dia.", "stars": 2}, {"id": "s4-fruta-lanche", "icon": "🍓", "title": "Fruta no lanche", "desc": "Coma uma frutinha no lanche.", "stars": 2}, {"id": "s4-maos-lavadas", "icon": "🧼", "title": "Mãos lavadas", "desc": "Lave as mãos antes de comer.", "stars": 2}];
HOME_DEFAULTS[24] = [{"id": "s4-pular-corda", "icon": "🤸", "title": "Pular e mexer o corpo", "desc": "Pule ou dance por cinco minutinhos.", "stars": 2}, {"id": "s4-alongar", "icon": "🧘", "title": "Alongar o corpinho", "desc": "Estique os braços bem alto e respire fundo.", "stars": 2}, {"id": "s4-guardar-bola", "icon": "⚽", "title": "Guardar o material", "desc": "Guarde a bola ou o material do exercício.", "stars": 2}];
HOME_DEFAULTS[25] = [{"id": "s4-cantar-familia", "icon": "🎤", "title": "Cantar para a família", "desc": "Cante uma musiquinha para a família.", "stars": 2}, {"id": "s4-arte-parede", "icon": "🎨", "title": "Arte na parede", "desc": "Mostre uma arte sua num lugar especial.", "stars": 2}, {"id": "s4-ritmo-palmas", "icon": "🥁", "title": "Ritmo com palmas", "desc": "Bata palmas no ritmo de uma música.", "stars": 2}];
HOME_DEFAULTS[26] = [{"id": "s4-conchas", "icon": "🐚", "title": "Conchinhas guardadas", "desc": "Guarde conchinhas ou pedrinhas numa caixinha.", "stars": 2}, {"id": "s4-protetor", "icon": "☀️", "title": "Cuidado com o sol", "desc": "Lembre do protetor e do chapéu ao sair.", "stars": 2}, {"id": "s4-desenho-praia", "icon": "🏖️", "title": "Desenho da praia", "desc": "Desenhe a praia ou a lagoa da sua cidade.", "stars": 2}];
HOME_DEFAULTS[27] = [{"id": "s4-separar-lixo", "icon": "♻️", "title": "Separar o lixo", "desc": "Separe papel e plástico com um adulto.", "stars": 2}, {"id": "s4-fechar-torneira", "icon": "💧", "title": "Fechar a torneira", "desc": "Feche a torneira ao escovar os dentes.", "stars": 2}, {"id": "s4-plantar-semente", "icon": "🌱", "title": "Plantar uma semente", "desc": "Plante uma sementinha num copinho.", "stars": 2}];
HOME_DEFAULTS[28] = [{"id": "s4-ajudar-festa", "icon": "🎉", "title": "Ajudar na festinha", "desc": "Ajude a enfeitar um cantinho da casa.", "stars": 2}, {"id": "s4-agradecer-mes", "icon": "💛", "title": "Obrigada pelo mês", "desc": "Desenhe o que você mais gostou de aprender.", "stars": 2}, {"id": "s4-foto-familia", "icon": "📷", "title": "Foto em família", "desc": "Tire uma foto sorrindo com a família.", "stars": 2}];

// Tarefinhas iniciais pedidas por Felipe em 19/12/2026, com valor inicial
// de estrelas só como ponto de partida: ele ajusta quanto vale cada uma
// no painel do pai (Afazeres de casa, campo de estrelas ao lado do nome).
const TAREFINHAS_POR_DIA: Record<number, { id: string; icon: string; title: string; desc: string; stars: number }[]> = {};
for (let d = 1; d <= 28; d++) {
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
for (let d = 1; d <= 28; d++) {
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
      reveal: "Eram os índios tamoios, e o tempero era o gecay, de sal e pimenta. Eles já viviam aqui muito antes de os navios chegarem." },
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
STUDY_MISSIONS[8] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a vaca faz muuu e come capim o dia todo? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "A vaca é herbívora: come capim, guarda na barriga e mastiga de novo devagarinho. O muuu é a voz dela chamando o filhote e as amigas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: quem acorda cedinho para tirar leite e cuidar dos animais da fazenda? Desenhe e conte ao papai!", "reveal": "O fazendeiro e a fazendeira cuidam dos animais e das plantações."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 4, 7 e 10 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "4 + 7 + 10 = 21 reais. Troco: 50 − 21 = 29 reais."}];
STUDY_MISSIONS[9] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a onda vem e volta na praia? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "O vento empurra a água do mar e forma as ondas, que quebram na areia e voltam."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: quem sai de barco antes do sol nascer para trazer peixe fresquinho? Desenhe e conte ao papai!", "reveal": "O pescador, que conhece o mar e o tempo como ninguém."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 25 estrelas e ganha 5 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "5 × 3 = 15; 25 + 15 = 40 estrelas."}];
STUDY_MISSIONS[10] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Como a abelha ajuda a flor? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "A abelha leva o pólen de flor em flor, e assim nascem sementes e frutos."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual bichinho amarelo e preto faz mel e ajuda as flores? Desenhe e conte ao papai!", "reveal": "A abelha! Ela faz mel e leva pólen de flor em flor."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 24 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "24 dividido por 4 é 6. Cada pessoa recebe 6 morangos."}];
STUDY_MISSIONS[11] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "De onde vem a água da chuva? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "A água evapora, forma nuvens e depois cai de volta como chuva."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: o que cai do céu, molha a terra e enche a lagoa? Desenhe e conte ao papai!", "reveal": "A chuva, que vem das nuvens."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 7, 10 e 13 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "7 + 10 + 13 = 30 reais. Troco: 50 − 30 = 20 reais."}];
STUDY_MISSIONS[12] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que o sapo pula tão longe? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "As pernas traseiras do sapo são fortes e funcionam como molas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual floresta rica em animais fica perto do litoral brasileiro? Desenhe e conte ao papai!", "reveal": "A Mata Atlântica, casa de micos, tucanos e preguiças."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 28 estrelas e ganha 8 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "8 × 3 = 24; 28 + 24 = 52 estrelas."}];
STUDY_MISSIONS[13] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que as estrelas só aparecem de noite? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "De dia, a luz forte do sol esconde o brilho fraquinho das estrelas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: o que os navegadores antigos olhavam para achar o caminho no mar? Desenhe e conte ao papai!", "reveal": "As estrelas, que desenham caminhos no céu da noite."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 36 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "36 dividido por 4 é 9. Cada pessoa recebe 9 morangos."}];
STUDY_MISSIONS[14] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que o pintinho nasce do ovo? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Dentro do ovo chocado pela galinha, o pintinho cresce protegido até estar pronto para sair. Ovo da geladeira não vira pintinho."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: como se chama o bebê da galinha que sai do ovo? Desenhe e conte ao papai!", "reveal": "Pintinho! Ele nasce amarelinho e piando."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 10, 13 e 16 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "10 + 13 + 16 = 39 reais. Troco: 50 − 39 = 11 reais."}];
STUDY_MISSIONS[15] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a gente precisa dormir? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Dormindo, o corpo descansa e a cabeça guarda o que aprendeu no dia."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: quem ensina as crianças a ler e escrever na escola? Desenhe e conte ao papai!", "reveal": "A professora e o professor, com muita paciência."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 31 estrelas e ganha 11 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "11 × 3 = 33; 31 + 33 = 64 estrelas."}];
STUDY_MISSIONS[16] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a casa tem telhado inclinado? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Para a água da chuva escorrer e não ficar parada em cima da casa."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: O Forte São Mateus guarda a entrada da lagoa há mais de 400 anos, e a cidade foi fundada em 1615. Qual construção antiga da sua cidade você conhece? Desenhe e conte ao papai!", "reveal": "As construções antigas contam a história de Cabo Frio."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 48 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "48 dividido por 4 é 12. Cada pessoa recebe 12 morangos."}];
STUDY_MISSIONS[17] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "De onde vem o algodão da camiseta? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "De uma plantinha que dá bolinhas brancas e macias, o algodoeiro."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: de qual plantinha vem o tecido macio da camiseta? Desenhe e conte ao papai!", "reveal": "Do algodoeiro, que dá bolinhas brancas de algodão."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 13, 16 e 19 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "13 + 16 + 19 = 48 reais. Troco: 50 − 48 = 2 reais."}];
STUDY_MISSIONS[18] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a pipa voa? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "O vento empurra a pipa para cima e a linha segura ela no céu."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual brinquedo antigo voa no céu segurado por uma linha? Desenhe e conte ao papai!", "reveal": "A pipa, também chamada de papagaio em alguns lugares."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 34 estrelas e ganha 14 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "14 × 3 = 42; 34 + 42 = 76 estrelas."}];
STUDY_MISSIONS[19] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a bicicleta não cai andando? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Andando e virando o guidão bem pouquinho para o lado certo, a gente mantém o equilíbrio."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual transporte anda sobre trilhos fazendo piuí? Desenhe e conte ao papai!", "reveal": "O trem, que carrega muita gente e carga."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 60 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "60 dividido por 4 é 15. Cada pessoa recebe 15 morangos."}];
STUDY_MISSIONS[20] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que o bombeiro usa roupa especial? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Para se proteger do fogo e do calor enquanto ajuda as pessoas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: quem apaga incêndios e salva pessoas e animais? Desenhe e conte ao papai!", "reveal": "O bombeiro, sempre pronto para ajudar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 4, 7 e 10 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "4 + 7 + 10 = 21 reais. Troco: 50 − 21 = 29 reais."}];
STUDY_MISSIONS[21] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que a rua tem faixa de pedestre? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Para atravessar no lugar certo, olhando para os lados e esperando os carros pararem, sempre com um adulto."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual é o nome da cidade onde você mora e do estado dela? Desenhe e conte ao papai!", "reveal": "Cabo Frio, no estado do Rio de Janeiro."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 37 estrelas e ganha 5 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "5 × 3 = 15; 37 + 15 = 52 estrelas."}];
STUDY_MISSIONS[22] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que o coração bate mais rápido correndo? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "O corpo precisa de mais oxigênio e o coração trabalha mais depressa."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: quem são as pessoas que cuidam da gente desde bebê? Desenhe e conte ao papai!", "reveal": "A família: mãe, pai, avós e quem ama a gente."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 24 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "24 dividido por 4 é 6. Cada pessoa recebe 6 morangos."}];
STUDY_MISSIONS[23] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que escovar os dentes? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Para tirar a sujeirinha e evitar cáries e dor de dente."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: o que devemos lavar antes de comer para espantar micróbios? Desenhe e conte ao papai!", "reveal": "As mãos, com água e sabonete."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 7, 10 e 13 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "7 + 10 + 13 = 30 reais. Troco: 50 − 30 = 20 reais."}];
STUDY_MISSIONS[24] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que suamos quando faz calor? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "O suor ajuda o corpo a esfriar, igual a um ar-condicionado natural."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual esporte é jogado com os pés e uma bola na praia? Desenhe e conte ao papai!", "reveal": "O futevôlei e o futebol de areia são queridinhos da praia."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 40 estrelas e ganha 8 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "8 × 3 = 24; 40 + 24 = 64 estrelas."}];
STUDY_MISSIONS[25] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Como o tambor faz som? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "A pele do tambor vibra quando a gente bate, e a vibração vira som."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual ritmo brasileiro faz todo mundo sambar no carnaval? Desenhe e conte ao papai!", "reveal": "O samba, com tamborim, cuíca e muita alegria."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 36 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "36 dividido por 4 é 9. Cada pessoa recebe 9 morangos."}];
STUDY_MISSIONS[26] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que o caranguejo anda de lado? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "As perninhas dele dobram de um jeito que empurra o corpo para o lado."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: qual lagoa enorme e salgadinha fica na Região dos Lagos? Desenhe e conte ao papai!", "reveal": "A Lagoa de Araruama, a maior lagoa bem salgadinha do mundo, mais salgada que o mar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Mercadinho: três itens custam 10, 13 e 16 reais. Quanto custa tudo? Se pagar com 50 reais, quanto volta? Fotografe!", "reveal": "10 + 13 + 16 = 39 reais. Troco: 50 − 39 = 11 reais."}];
STUDY_MISSIONS[27] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que separar o lixo? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "Para reciclar papel e plástico e não sujar a natureza. Vidro quebrado é só com um adulto!"}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: o que a gente faz com papel e plástico para não sujar o planeta? Desenhe e conte ao papai!", "reveal": "Separa para reciclar e reaproveitar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Você tem 43 estrelas e ganha 11 por dia em 3 dias. Quantas terá? Resolva no papel e fotografe!", "reveal": "11 × 3 = 33; 43 + 33 = 76 estrelas."}];
STUDY_MISSIONS[28] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 10, "desc": "Por que o bolo cresce no forno? Primeiro chute a resposta, desenhe o que você imagina e só depois toque para conferir. Tire foto do desenho!", "reveal": "O fermento faz bolhinhas de ar que empurram a massa para cima."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 10, "desc": "Pista: quantas semanas de aventura você completou até aqui? Desenhe e conte ao papai!", "reveal": "Quatro semanas inteirinhas de missões. Parabéns!"}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 8, "desc": "Divida 48 morangos igualzinho entre 4 pessoas. Quantos cada uma recebe? Desenhe e fotografe!", "reveal": "48 dividido por 4 é 12. Cada pessoa recebe 12 morangos."}];
for (let d = 1; d <= 28; d++) {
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
  "acordar-10h",
]);
// Regra de repetição de cada tarefa: tarefinhas de rotina são DIÁRIAS
// (liberam todo dia, estrela uma vez por dia) e as três missões de
// estudo aprovadas são SEMANAIS (voltam na semana seguinte). Missão de
// casa comum e arte são uma vez por dia de missão, sem repetição.
const DAILY_IDS = ROUTINE_IDS;
const WEEKLY_IDS = STUDY_IDS;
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
function dateKeySP(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

// Resposta das missoes de estudo (21/12/2026): se o estado salvo ou o
// salvamento do painel apagou o reveal, repoe do catalogo do dia. Sem
// reveal, as opcoes A/B/C e o botao Visualizar resposta somem da tela.
function backfillStudyReveal(list: any[], d: number) {
  for (const m of list) {
    const t = (STUDY_MISSIONS[d] || []).find((x) => x.id === m.id);
    // Pergunta e resposta andam juntas: estado salvo antigo podia guardar
    // a descricao de um dia com o reveal de outro (alternativas trocadas,
    // visto em 23/12/2026 na pergunta das xicaras). Sincroniza desc e
    // reveal do catalogo do dia, preservando estrelas editaveis e progresso.
    if (t) { m.desc = t.desc; m.reveal = t.reveal; }
  }
  return list;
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
// Coreano (matéria de idioma, 20/12/2026): palavras e palavrinha de
// cada dia para o servidor conferir ouvir, figuras e montagem.
const KO_DAYS: Record<number, { words: string[]; build: string }> = {
1: { words: ["안녕", "감사합니다", "네", "아니요"], build: "안녕하세요" },
2: { words: ["하나", "둘", "셋", "넷"], build: "하나" },
3: { words: ["빨강", "파랑", "노랑", "초록"], build: "파랑" },
4: { words: ["강아지", "고양이", "새", "물고기"], build: "고양이" },
5: { words: ["엄마", "아빠", "언니", "오빠"], build: "엄마" },
6: { words: ["밥", "물", "우유", "사과"], build: "사과" },
7: { words: ["학교", "책", "연필", "가방"], build: "학교" },
8: { words: ["머리", "손", "눈", "발"], build: "머리" },
9: { words: ["해", "달", "나무", "꽃"], build: "나무" },
10: { words: ["바다", "파도", "모래", "배"], build: "바다" },
11: { words: ["집", "문", "창문", "침대"], build: "창문" },
12: { words: ["옷", "신발", "모자", "드레스"], build: "신발" },
13: { words: ["바나나", "포도", "딸기", "수박"], build: "바나나" },
14: { words: ["당근", "감자", "토마토", "오이"], build: "토마토" },
15: { words: ["자동차", "버스", "자전거", "기차"], build: "자전거" },
16: { words: ["의사", "선생님", "소방관", "경찰"], build: "선생님" },
17: { words: ["공원", "시장", "병원", "도서관"], build: "도서관" },
18: { words: ["비", "구름", "바람", "무지개"], build: "무지개" },
19: { words: ["기뻐요", "슬퍼요", "좋아요", "사랑해요"], build: "사랑해요" },
20: { words: ["먹어요", "마셔요", "자요", "놀아요"], build: "놀아요" },
21: { words: ["공", "인형", "풍선", "연"], build: "풍선" },
22: { words: ["노래", "춤", "피아노", "북"], build: "피아노" },
23: { words: ["오늘", "내일", "아침", "밤"], build: "오늘" },
24: { words: ["다섯", "여섯", "일곱", "여덟"], build: "일곱" },
25: { words: ["크다", "작다", "빠르다", "느리다"], build: "빠르다" },
26: { words: ["뭐예요?", "어디예요?", "누구예요?", "왜요?"], build: "뭐예요?" },
27: { words: ["도와주세요", "괜찮아요", "미안해요", "잘 자요"], build: "도와주세요" },
28: { words: ["축하해요", "선물", "케이크", "친구"], build: "축하해요" }
};
const GAME_TYPES = ["memory", "quiz", "spell", "portugues", "ciencias", "cabofrio"];

// ---------- Estado ----------
function emptyDay() {
  return {
    english: { listen: false, match: false, sentence: false, awarded: false },
    spanish: { listen: false, match: false, sentence: false, awarded: false },
    history: { done: false, attempts: 0 },
    cityHistory: { done: false, attempts: 0, awarded: false, stars: 0 },
    korean: { listen: false, match: false, build: false, awarded: false, stars: 0 },
    word: { done: false, sentence: "" },
    home: {} as Record<string, { status: string; photoId: string | null; awarded: boolean; at: string | null }>,
    art: { status: "pending", photoId: null as string | null, awarded: false, at: null as string | null },
    gameOfDayAwarded: false,
  };
}
function defaultState(): any {
  const days: any = {}, games: any = {};
  for (let d = 1; d <= 28; d++) {
    days[d] = emptyDay();
    for (const m of DAYS[d].home) days[d].home[m] = { status: "pending", photoId: null, awarded: false, at: null };
    games[d] = { memory: false, quiz: false, spell: false, portugues: false, ciencias: false, cabofrio: false };
  }
  return {
    version: 1, cityHistoryStars: 5, koreanStars: 5, childName: "", unlockedDay: 1, soundOn: true, musicChoice: "caixinha", searchEnabled: true, noticeEnabled: true, voiceEnabled: true, searchLog: [] as any[],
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
    // Jogo de cartas pai e filha ("Última Carta!"): placar e valores das
    // estrelas (editáveis no painel). A partida em si fica em arquivo
    // separado (GAME_FILE) para a mão de um nunca ir no estado do outro.
    cardGame: { winsChild: 0, winsParent: 0, soloWinsChild: 0, matches: 0, playStars: 5, winStars: 5, soloPlayStars: 3, soloWinStars: 2, lastAwardDate: "" },
    navalGame: { winsChild: 0, winsParent: 0, soloWinsChild: 0, matches: 0, playStars: 5, winStars: 5, soloPlayStars: 3, soloWinStars: 2, lastAwardDate: "" },
    photos: [] as any[],
    routineWeek: weekKeySP(),
    routineWeekHistory: [] as any[],
    routineDate: dateKeySP(),
    routineArchive: [] as any[],
    stats: {
      seconds: 0, todayDate: "", todaySeconds: 0,
      areas: {
        english: { correct: 0, attempts: 0 }, spanish: { correct: 0, attempts: 0 },
        history: { correct: 0, attempts: 0 },
        word: { correct: 0, attempts: 0 }, game: { correct: 0, attempts: 0 },
        portugues: { correct: 0, attempts: 0 }, ciencias: { correct: 0, attempts: 0 },
        cabofrio: { correct: 0, attempts: 0 }, korean: { correct: 0, attempts: 0 },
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
    for (let d = 1; d <= 28; d++) {
      state.days[d] = { ...base.days[d], ...(loaded.days?.[d] || {}) };
      state.days[d].english = { ...base.days[d].english, ...(loaded.days?.[d]?.english || {}) };
      state.days[d].cityHistory = { ...base.days[d].cityHistory, ...(loaded.days?.[d]?.cityHistory || {}) };
      state.days[d].korean = { ...base.days[d].korean, ...(loaded.days?.[d]?.korean || {}) };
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
    for (let d = 1; d <= 28; d++) {
      const clean = cleanHomeMissions(loaded.homeMissions?.[d]);
      state.homeMissions[d] = backfillStudyReveal(clean || JSON.parse(JSON.stringify(HOME_DEFAULTS[d])), d);
      for (const m of state.homeMissions[d]) {
        if (!state.days[d].home[m.id]) state.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
      }
    }
    // Tarefinhas iniciais: entram uma única vez no estado já salvo, sem
    // apagar afazeres editados pelo pai; depois ele ajusta as estrelas.
    if (!loaded.tarefinhasIniciais) {
      for (let d = 1; d <= 28; d++) {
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
      for (let d = 1; d <= 28; d++) {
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
      for (let d = 1; d <= 28; d++) {
        for (const t of STUDY_MISSIONS[d]) {
          if (!state.homeMissions[d].some((m: any) => m.id === t.id) && state.homeMissions[d].length < 17) {
            state.homeMissions[d].push({ ...t });
          }
          if (!state.days[d].home[t.id]) state.days[d].home[t.id] = { status: "pending", photoId: null, awarded: false, at: null };
        }
      }
      state.missoesEstudo = true;
    }
    // História da cidade virou matéria (20/12/2026): dia em que ela já
    // tinha feito o joguinho da cidade conta como matéria cumprida, sem
    // estrela retroativa e sem desfazer nada; os outros dias entram como
    // missão para fazer, sem travar o próximo dia.
    if (!loaded.historiaCidadeMateria20261220) {
      for (let d = 1; d <= 28; d++) {
        if (state.games[d]?.cabofrio && !state.days[d].cityHistory.done) {
          state.days[d].cityHistory.done = true;
          state.days[d].cityHistory.awarded = true;
        }
      }
      state.historiaCidadeMateria20261220 = true;
    }
    if (typeof state.cityHistoryStars !== "number") state.cityHistoryStars = 5;
    if (typeof state.koreanStars !== "number") state.koreanStars = 5;
    state.stats = { ...base.stats, ...(loaded.stats || {}) };
    state.stats.areas = { ...base.stats.areas, ...(loaded.stats?.areas || {}) };
    state.cardGame = { ...base.cardGame, ...(loaded.cardGame || {}) };
    state.navalGame = { ...base.navalGame, ...(loaded.navalGame || {}) };
  }
} catch (e) { console.error("Falha ao ler state.json, começando do zero:", e); }

function save() {
  state.updatedAt = new Date().toISOString();
  const tmp = STATE_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(state, null, 2));
  renameSync(tmp, STATE_FILE);
}
if (!existsSync(STATE_FILE)) save();

// Devolução do cabelo cacheado (20/12/2026): a Yana gastou 30 moedas
// num cacheado que ficava careca atrás. O cabelo foi corrigido com
// volume e cobertura completa, continua desbloqueado e escolhido, e
// as 30 moedas voltam uma única vez, como pedido de desculpas. A
// marca abaixo roda só na primeira abertura depois da correção:
// quem comprar o cacheado já corrigido depois não recebe devolução.
if (!state.cacheadoRefund20261220) {
  const tinhaCacheado = Array.isArray(state.avatar3d?.owned) && state.avatar3d.owned.includes("hair:cacheado");
  if (tinhaCacheado) state.coins = (Number(state.coins) || 0) + 30;
  state.cacheadoRefund20261220 = {
    coins: tinhaCacheado ? 30 : 0,
    at: new Date().toISOString(),
    motivo: "Cabelo cacheado corrigido com volume; moedas devolvidas uma única vez, cabelo continua desbloqueado.",
  };
  save();
}

// Tarefinhas de rotina são do DIA (comida dos gatinhos de manhã e à
// noite, acordar, refeições sem celular...): no dia seguinte elas voltam
// a ficar disponíveis para foto nova, sem apagar estrelas, fotos nem
// histórico. Antes a trava era uma vez por semana e ela não conseguia
// enviar a foto dos gatinhos no dia seguinte. Tarefinha ainda esperando
// aprovação de outro dia não some: vai para routineArchive e continua
// na lista do pai para aprovar (com as estrelas daquele dia).
function freshRoutineSlot(slot: any): any {
  return {
    status: "pending", photoId: null, awarded: false, at: null, week: null, date: null,
    everAwarded: Boolean(slot?.everAwarded || slot?.awarded),
    stars: slot?.stars,
  };
}
function slotDateSP(slot: any): string {
  if (slot?.date) return String(slot.date);
  if (slot?.at) return dateKeySP(new Date(slot.at));
  return "";
}
function rolloverRoutineWeek(): boolean {
  // Virada das tarefinhas (20/12/2026, correção funda): diárias liberam
  // TODO dia e missões de estudo liberam toda semana, conferido a cada
  // pedido, sem trava de "já virei hoje". Antes, se a data guardada já
  // fosse hoje (estado antigo da trava semanal, sem routineDate, herdava
  // a data de hoje do estado padrão), a virada era pulada e a tarefinha
  // feita ontem continuava aprovada o dia inteiro: "só semana que vem".
  // Foto esperando de outro dia/semana vai para routineArchive e
  // continua no painel para aprovar, com as estrelas daquele dia.
  const wk = weekKeySP();
  const today = dateKeySP();
  if (!Array.isArray(state.routineArchive)) state.routineArchive = [];
  let changed = false, reset = 0, archived = 0;
  const archiveWaiting = (d: number, id: string, slot: any) => {
    if (slot.status !== "waiting") return;
    const exists = state.routineArchive.some((a: any) =>
      a.day === d && a.missionId === id && a.photoId === slot.photoId && a.date === slotDateSP(slot));
    if (exists) return;
    const mission = (state.homeMissions[d] || []).find((m: any) => m.id === id);
    state.routineArchive.unshift({
      id: Date.now().toString(36) + randomBytes(4).toString("hex"),
      day: d, missionId: id, title: mission?.title || id,
      stars: slot.stars || mission?.stars || 2,
      photoId: slot.photoId || null, date: slotDateSP(slot) || state.routineDate || "",
      status: "waiting", at: slot.at || new Date().toISOString(),
    });
    archived++;
  };
  for (let d = 1; d <= 28; d++) {
    for (const id of DAILY_IDS) {
      const slot = state.days[d]?.home?.[id];
      if (!slot || slot.status === "pending") continue;
      if (slotDateSP(slot) === today) continue;
      archiveWaiting(d, id, slot);
      state.days[d].home[id] = freshRoutineSlot(slot);
      reset++;
    }
    for (const id of WEEKLY_IDS) {
      const slot = state.days[d]?.home?.[id];
      if (!slot || slot.status === "pending") continue;
      const slotWeek = slot.week || (slot.at ? weekKeySP(new Date(slot.at)) : "");
      if (slotWeek === wk) continue;
      archiveWaiting(d, id, slot);
      state.days[d].home[id] = freshRoutineSlot(slot);
      reset++;
    }
  }
  if (archived) state.routineArchive = state.routineArchive.slice(0, 60);
  if (state.routineDate !== today) {
    state.routineDate = today;
    if (!Array.isArray(state.routineWeekHistory)) state.routineWeekHistory = [];
    state.routineWeekHistory.push({ to: wk, date: today, at: new Date().toISOString(), reset, archived });
    state.routineWeekHistory = state.routineWeekHistory.slice(-52);
    changed = true;
  }
  if (state.routineWeek !== wk) { state.routineWeek = wk; changed = true; }
  if (changed || reset || archived) save();
  return changed || reset > 0;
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
function makeSession(role: string, hours = 7 * 24): string {
  const payload = Buffer.from(JSON.stringify({ role, exp: Date.now() + hours * 3600 * 1000 })).toString("base64url");
  return payload + "." + sign(payload);
}
function readSession(req: Request, cookieName = "sessao"): string | null {
  if (!SESSION_SECRET) return null;
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(new RegExp("(?:^|;\\s*)" + cookieName + "=([^;]+)"));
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
function json(data: any, status = 200, extra: Record<string, string> | Headers = {}): Response {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS });
  if (extra instanceof Headers) extra.forEach((v, k) => headers.append(k, v)); else Object.entries(extra).forEach(([k, v]) => headers.set(k, v));
  return new Response(JSON.stringify(data), { status, headers });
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

// ---------- 4 semanas: próximo dia só às 6h e bloqueio no fim ----------
// Regras de Felipe (19/12/2026): concluir as atividades agenda o próximo
// dia para as 6h da manhã (America/Sao_Paulo); ao concluir o Dia 7 da
// Semana 4 (dia 28), o perfil bloqueia na hora até Felipe mandar liberar
// novas aventuras. Nada é apagado.
function spParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour") % 24, min: get("minute"), sec: get("second") };
}
function spOffsetMs(now = new Date()): number {
  const p = spParts(now);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.sec) - Math.floor(now.getTime() / 1000) * 1000;
}
function nextSixAmSP(now = new Date()): string {
  const p = spParts(now);
  const addDays = p.h < 6 ? 0 : 1;
  const targetUtc = Date.UTC(p.y, p.m - 1, p.d + addDays, 6, 0, 0) - spOffsetMs(now);
  return new Date(targetUtc).toISOString();
}
function sixAmTodaySP(now = new Date()): string {
  const p = spParts(now);
  return new Date(Date.UTC(p.y, p.m - 1, p.d, 6, 0, 0) - spOffsetMs(now)).toISOString();
}
// Dia pelo calendário (correção 30/12/2026, pedido de Felipe): um dia
// novo abre às 6h de cada manhã, mesmo se o dia anterior não foi
// concluído; o dia anterior continua aberto para terminar depois, sem
// apagar progresso. Antes, não concluir empurrava a sequência inteira
// e o dia seguinte nunca chegava na data certa. Só um dia novo por
// manhã: ausência longa não libera a semana inteira de uma vez.
function calendarUnlock(): boolean {
  ensureWeekFields();
  if (state.blocked || state.pendingDay) return false;
  const frontier = state.maxUnlockedDay || state.unlockedDay;
  if (frontier < 1 || frontier >= 28 || state.unlockedDay !== frontier) return false;
  const today = dateKeySP();
  if (Date.now() < Date.parse(sixAmTodaySP())) return false;
  if (state.lastCalendarUnlockDate === today) return false;
  const anchor = state.lastUnlockedAt && !Number.isNaN(Date.parse(state.lastUnlockedAt))
    ? dateKeySP(new Date(state.lastUnlockedAt)) : null;
  if (!anchor) {
    // Estado antigo sem âncora: ancora hoje para não liberar em massa;
    // amanhã às 6h o calendário passa a andar sozinho.
    state.lastUnlockedDay = frontier;
    state.lastUnlockedAt = sixAmTodaySP();
    return true;
  }
  if (anchor >= today) return false;
  state.unlockedDay = frontier + 1;
  state.maxUnlockedDay = frontier + 1;
  state.lastUnlockedDay = frontier + 1;
  state.lastUnlockedAt = sixAmTodaySP();
  state.lastCalendarUnlockDate = today;
  return true;
}
function coreDone(day: number): boolean {
  const d = state.days[day];
  return Boolean(d && d.english.awarded && d.history.done && d.word.done);
}
function ensureWeekFields() {
  if (typeof state.maxUnlockedDay !== "number" || state.maxUnlockedDay < state.unlockedDay)
    state.maxUnlockedDay = state.unlockedDay;
  if (typeof state.releasedWeeks !== "number") state.releasedWeeks = 4;
  if (coreDone(28) && state.releasedWeeks <= 4) state.blocked = true;
  if (typeof state.blocked !== "boolean") state.blocked = false;
}
function scheduleNextUnlock(day: number, completedAt = new Date()): boolean {
  if (day < 1 || day >= 28 || !coreDone(day)) return false;
  const next = day + 1;
  if (state.maxUnlockedDay >= next) return false;
  const when = nextSixAmSP(completedAt);
  if (state.pendingDay === next && state.nextUnlockAt === when) return false;
  // Um agendamento antigo, já liberado ou de outro dia não pode impedir
  // o agendamento do dia atual. Antes, qualquer pendingDay existente
  // fazia maybeUnlockNext desistir e o próximo dia atrasava um dia.
  state.pendingDay = next;
  state.nextUnlockAt = when;
  return true;
}
function reconcileUnlockSchedule(): boolean {
  ensureWeekFields();
  if (state.blocked) return false;
  let changed = false;
  if (state.pendingDay && state.pendingDay <= state.unlockedDay) {
    state.pendingDay = null; state.nextUnlockAt = null; changed = true;
  }
  const current = state.unlockedDay;
  if (current >= 1 && current < 28 && coreDone(current)) {
    const stamp = state.days[current]?.coreCompletedAt;
    const completedAt = stamp && !Number.isNaN(Date.parse(stamp)) ? new Date(stamp) : null;
    // Sem carimbo antigo, só cria agendamento se ele estiver faltando ou
    // apontando para o dia errado; não empurra um agendamento válido.
    if (!state.pendingDay || state.pendingDay !== current + 1 || completedAt)
      changed = scheduleNextUnlock(current, completedAt || new Date()) || changed;
  }
  return changed;
}
function applyUnlockSchedule(): boolean {
  ensureWeekFields();
  if (state.blocked) return false;
  // Correção pontual confirmada por Felipe em 27/12/2026: hoje já era
  // Semana 2, Dia 3 (dia geral 10). Se o estado ainda estiver no dia 9
  // concluído com o dia 10 agendado, libera agora sem tocar progresso,
  // fotos ou códigos. Janela curta para nunca valer num recomeço futuro.
  const hojeSP = dateKeySP();
  if (!state.correcaoDia3Semana2_20261227 && hojeSP >= "2026-12-27" && hojeSP <= "2026-12-29"
      && state.unlockedDay === 9 && state.pendingDay === 10 && coreDone(9)) {
    state.unlockedDay = 10;
    state.maxUnlockedDay = Math.max(state.maxUnlockedDay || 0, 10);
    state.lastUnlockedDay = 10;
    state.lastUnlockedAt = state.nextUnlockAt;
    state.pendingDay = null; state.nextUnlockAt = null;
    state.correcaoDia3Semana2_20261227 = { at: new Date().toISOString(), motivo: "Felipe confirmou que 27/12/2026 já era Semana 2, Dia 3." };
    save();
    return true;
  }
  let changed = reconcileUnlockSchedule();
  if (state.pendingDay && state.nextUnlockAt && Date.now() >= Date.parse(state.nextUnlockAt)) {
    state.unlockedDay = Math.max(state.unlockedDay, state.pendingDay);
    state.maxUnlockedDay = Math.max(state.maxUnlockedDay, state.unlockedDay);
    state.lastUnlockedDay = state.pendingDay;
    state.lastUnlockedAt = state.nextUnlockAt;
    state.pendingDay = null; state.nextUnlockAt = null;
    changed = true;
    // Se o dia recém-liberado já estava concluído, agenda o seguinte a
    // partir da data real da conclusão, sem esperar outra ação da criança.
    changed = reconcileUnlockSchedule() || changed;
  }
  changed = calendarUnlock() || changed;
  // Correção pontual de 30/12/2026: Felipe mostrou a Semana 2 ainda no
  // Dia 4 (dia geral 11, 0 de 10 missões) e confirmou que hoje já era
  // para ser o Dia 5. Libera o dia 12 sem apagar o progresso do Dia 4,
  // que continua aberto para ela terminar. Janela curta, uma vez só.
  if (!state.correcaoDia5Semana2_20261230 && hojeSP >= "2026-12-30" && hojeSP <= "2026-12-31"
      && state.unlockedDay === 11 && (state.maxUnlockedDay || 11) === 11 && coreDone(10) && !coreDone(11)) {
    state.unlockedDay = 12;
    state.maxUnlockedDay = 12;
    state.lastUnlockedDay = 12;
    state.lastUnlockedAt = sixAmTodaySP();
    state.lastCalendarUnlockDate = hojeSP;
    state.pendingDay = null; state.nextUnlockAt = null;
    state.correcaoDia5Semana2_20261230 = { at: new Date().toISOString(), motivo: "Felipe confirmou em 30/12/2026 que já era Semana 2, Dia 5." };
    changed = true;
  }
  if (changed) save();
  return changed;
}

function maybeUnlockNext(day: number) {
  ensureWeekFields();
  if (!coreDone(day)) return;
  if (!state.days[day].coreCompletedAt)
    state.days[day].coreCompletedAt = new Date().toISOString();
  if (day >= 28) {
    if (state.releasedWeeks <= 4 && !state.blocked) { state.blocked = true; state.blockedAt = new Date().toISOString(); }
    return;
  }
  scheduleNextUnlock(day, new Date(state.days[day].coreCompletedAt));
  applyUnlockSchedule();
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

// ---------- Última Carta! (jogo de cartas pai e filha) ----------
// Jogo nosso, no espírito dos jogos de cartas coloridas, sem nome, arte
// nem cartas de marca registrada. O servidor é a fonte da verdade:
// embaralha, distribui, valida a jogada, a vez, a compra, o castigo
// gentil e a vitória. A partida fica em GAME_FILE, separada do estado,
// para a mão de um jogador nunca ser enviada ao aparelho do outro.
// Só pai e filha: sem chat, sem texto livre e sem convite público.
const CG_COLORS = ["vermelho", "azul", "verde", "amarelo"];
const CG_GRACE_MS = 4000; // tempo para gritar "ÚLTIMA CARTA!" antes do castigo
// Três lugares separados, igual à corrida: pai e filha, ela sozinha
// contra a corujinha do computador e ele sozinho. Assim uma partida
// com o pai aberta nunca esconde nem prende o modo sozinha dela.
let cardMatches: any = { duo: null, soloChild: null, soloParent: null };
try {
  if (existsSync(GAME_FILE)) {
    const loaded = JSON.parse(readFileSync(GAME_FILE, "utf8"));
    if (loaded && loaded.hands) cardMatches.duo = loaded; // formato antigo: era a partida dos dois
    else if (loaded && typeof loaded === "object") cardMatches = { duo: null, soloChild: null, soloParent: null, ...loaded };
  }
} catch { cardMatches = { duo: null, soloChild: null, soloParent: null }; }
const cgSlotOf = (mode: string, role: string) => mode === "solo" ? (role === "child" ? "soloChild" : "soloParent") : "duo";
const cgActive = (m: any) => Boolean(m && ["waiting", "playing"].includes(m.status));
function cgFind(id: string): { slot: string; m: any } | null {
  for (const slot of ["duo", "soloChild", "soloParent"]) {
    const m = cardMatches[slot];
    if (m && m.id === id) return { slot, m };
  }
  return null;
}
function cgCurrent(role: string): { slot: string; m: any } | null {
  const mine = cardMatches[cgSlotOf("solo", role)];
  if (cgActive(mine)) return { slot: cgSlotOf("solo", role), m: mine };
  const duo = cardMatches.duo;
  if (cgActive(duo)) return { slot: "duo", m: duo };
  if (mine && duo) return mine.updatedAt >= duo.updatedAt ? { slot: cgSlotOf("solo", role), m: mine } : { slot: "duo", m: duo };
  if (mine) return { slot: cgSlotOf("solo", role), m: mine };
  if (duo) return { slot: "duo", m: duo };
  return null;
}
const cgSeen: Record<string, number> = { child: 0, parent: 0 };
// Lugar de cada jogador amarrado ao aparelho que sentou à mesa. Se os dois
// celulares estiverem com o mesmo login (por exemplo, o dela ainda logado
// como pai de uma aprovação anterior), os dois enxergariam a mesma mão.
// Com o lugar amarrado, o segundo aparelho com o mesmo login não recebe
// carta nenhuma: recebe o aviso para trocar o login, e a partida continua.
const cgSeatSeen: Record<string, { device: string; at: number }> = {};
function cgSeats(m: any) {
  if (!m.seats || typeof m.seats !== "object") m.seats = { child: null, parent: null };
  return m.seats;
}
// Devolve true se este aparelho está em conflito: o lugar deste login já
// está ocupado por outro aparelho ativo agora.
function cgSeatConflict(m: any, role: string, device: string): boolean {
  if (!m || !device || !["waiting", "placing", "playing", "countdown", "racing"].includes(m.status)) return false;
  const seat = cgSeats(m)[role];
  if (!seat || seat === device) return false;
  const seen = cgSeatSeen[role];
  return Boolean(seen && seen.device === seat && Date.now() - seen.at < 20000);
}
function cgClaimSeat(m: any, role: string, device: string) {
  if (!m || !device) return;
  cgSeats(m)[role] = device;
  cgSeatSeen[role] = { device, at: Date.now() };
}
function cgSave() {
  const tmp = GAME_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(cardMatches, null, 2));
  renameSync(tmp, GAME_FILE);
}
function cgEnsureSettings() {
  if (!state.cardGame || typeof state.cardGame !== "object")
    state.cardGame = { winsChild: 0, winsParent: 0, soloWinsChild: 0, matches: 0, playStars: 5, winStars: 5, soloPlayStars: 3, soloWinStars: 2, lastAwardDate: "" };
  const c = state.cardGame;
  c.winsChild = Math.max(0, Math.floor(Number(c.winsChild) || 0));
  c.winsParent = Math.max(0, Math.floor(Number(c.winsParent) || 0));
  c.soloWinsChild = Math.max(0, Math.floor(Number(c.soloWinsChild) || 0));
  c.matches = Math.max(0, Math.floor(Number(c.matches) || 0));
  c.playStars = Math.min(20, Math.max(0, Math.floor(Number(c.playStars ?? 5))));
  c.winStars = Math.min(20, Math.max(0, Math.floor(Number(c.winStars ?? 5))));
  c.soloPlayStars = Math.min(20, Math.max(0, Math.floor(Number(c.soloPlayStars ?? 3))));
  c.soloWinStars = Math.min(20, Math.max(0, Math.floor(Number(c.soloWinStars ?? 2))));
  if (typeof c.lastAwardDate !== "string") c.lastAwardDate = "";
  return c;
}
function cgDeck(): any[] {
  const deck: any[] = [];
  let n = 0;
  const add = (color: string | null, kind: string, value: number | null = null) =>
    deck.push({ id: "c" + (++n), color, kind, value });
  for (const color of CG_COLORS) {
    add(color, "num", 0);
    for (let v = 1; v <= 9; v++) { add(color, "num", v); add(color, "num", v); }
    for (const kind of ["skip", "reverse", "draw2"]) { add(color, kind); add(color, kind); }
  }
  for (let i = 0; i < 4; i++) add(null, "wild");
  for (let i = 0; i < 4; i++) add(null, "wild4");
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
const cgOther = (r: string) => (r === "child" ? "parent" : "child");
function cgNewMatch(startedBy: string, status: string, firstTurn: string, mode = "duo"): any {
  return {
    id: Date.now().toString(36) + randomBytes(4).toString("hex"),
    mode, humanRole: mode === "solo" ? startedBy : null,
    status, startedBy, turn: firstTurn, winner: null, finishReason: null,
    hands: { child: [], parent: [] }, deck: [], discard: [], currentColor: null,
    saidLast: { child: false, parent: false }, lastCardSince: { child: null, parent: null },
    seats: { child: null, parent: null },
    pendingDraw: null, lastAction: { type: "waiting", actor: startedBy },
    starsAwarded: null, rematchId: null, version: 1,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}
function cgDeal(m: any) {
  m.deck = cgDeck();
  m.hands = { child: [], parent: [] };
  for (let i = 0; i < 7; i++) { m.hands.child.push(m.deck.pop()); m.hands.parent.push(m.deck.pop()); }
  // A carta do meio para começar é sempre de número, para não travar o início.
  let idx = m.deck.findIndex((c: any) => c.kind === "num");
  const [top] = m.deck.splice(idx, 1);
  m.discard = [top];
  m.currentColor = top.color;
  m.status = "playing";
  m.lastAction = { type: "start", actor: m.turn };
}
function cgTouch(m: any) { m.version++; m.updatedAt = new Date().toISOString(); cgSave(); }
function cgTop(m: any) { return m.discard[m.discard.length - 1] || null; }
function cgPlayable(m: any, card: any): boolean {
  if (!card) return false;
  if (card.kind === "wild" || card.kind === "wild4") return true;
  if (card.color === m.currentColor) return true;
  const top = cgTop(m);
  if (!top) return true;
  if (card.kind === "num" && top.kind === "num" && card.value === top.value) return true;
  if (card.kind !== "num" && card.kind === top.kind) return true;
  return false;
}
function cgDrawCards(m: any, who: string, count: number): any[] {
  const drawn: any[] = [];
  for (let i = 0; i < count; i++) {
    if (!m.deck.length && m.discard.length > 1) {
      const top = m.discard.pop();
      m.deck = m.discard;
      m.discard = [top];
      for (let k = m.deck.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1));
        [m.deck[k], m.deck[j]] = [m.deck[j], m.deck[k]];
      }
    }
    const card = m.deck.pop();
    if (!card) break;
    m.hands[who].push(card);
    drawn.push(card);
  }
  cgRefreshLast(m, who);
  return drawn;
}
function cgRefreshLast(m: any, who: string) {
  if (m.hands[who].length === 1) {
    if (!m.lastCardSince[who]) m.lastCardSince[who] = Date.now();
  } else {
    m.saidLast[who] = false;
    m.lastCardSince[who] = null;
  }
}
 
function cgFinish(m: any, winner: string | null, reason: string) {
  if (m.status === "finished") return;
  m.status = "finished";
  m.winner = winner;
  m.finishReason = reason;
  m.pendingDraw = null;
  const cfg = cgEnsureSettings();
  if (reason === "won" && winner) {
    cfg.matches++;
    if (m.mode === "solo") {
      if (m.humanRole === "child" && winner === "child") cfg.soloWinsChild++;
    } else if (winner === "child") cfg.winsChild++; else cfg.winsParent++;
    // Jogo nao da estrela nem moeda (decisao de Felipe em 20/12/2026:
    // "o jogo em si ja e a recompensa"). Estrela ja ganha fica no saldo.
  }
  save();
}
function cgApplyPlay(m: any, who: string, card: any, chosen: string) {
  const idx = m.hands[who].findIndex((c: any) => c.id === card.id);
  if (idx >= 0) m.hands[who].splice(idx, 1);
  m.discard.push(card);
  m.currentColor = chosen;
  m.pendingDraw = null;
  cgRefreshLast(m, who);
  if (m.hands[who].length === 1) m.saidLast[who] = m.mode === "solo" && who !== m.humanRole ? true : m.saidLast[who];
  const other = cgOther(who);
  if (m.hands[who].length === 0) {
    m.lastAction = { type: "won", actor: who, card };
    cgFinish(m, who, "won");
    cgTouch(m);
    return;
  }
  if (card.kind === "skip" || card.kind === "reverse") {
    m.lastAction = { type: card.kind, actor: who, card };
  } else if (card.kind === "draw2" || card.kind === "wild4") {
    const n = card.kind === "draw2" ? 2 : 4;
    cgDrawCards(m, other, n);
    m.lastAction = { type: card.kind, actor: who, card, drew: n };
  } else {
    m.lastAction = { type: "play", actor: who, card };
    m.turn = other;
  }
  cgTouch(m);
}
// Corujinha do computador no modo sozinha: joga com calma, uma ação por
// vez, para ela ver a carta dela aparecer na mesa.
const cgCpuTimers = new Set<string>();
function cgCpuSchedule(m: any) {
  if (!m || m.mode !== "solo" || m.status !== "playing") return;
  const cpu = cgOther(m.humanRole);
  if (m.turn !== cpu || cgCpuTimers.has(m.id)) return;
  cgCpuTimers.add(m.id);
  setTimeout(() => {
    cgCpuTimers.delete(m.id);
    try { cgCpuTurn(m); } catch (e) { console.error("cpu cartas", e); }
    cgCpuSchedule(m);
  }, 1100);
}
function cgCpuTurn(m: any) {
  if (m.status !== "playing") return;
  const cpu = cgOther(m.humanRole), human = m.humanRole;
  if (m.turn !== cpu) return;
  // Pega no flagra se ela esqueceu de gritar (depois do tempo de gritar).
  if (m.hands[human].length === 1 && !m.saidLast[human]
      && m.lastCardSince[human] && Date.now() - m.lastCardSince[human] >= CG_GRACE_MS) {
    cgDrawCards(m, human, 2);
    m.lastAction = { type: "catch", actor: cpu, drew: 2 };
    cgTouch(m);
    return;
  }
  if (m.pendingDraw && m.pendingDraw.player === cpu) {
    const card = m.hands[cpu].find((c: any) => c.id === m.pendingDraw.cardId);
    if (card && cgPlayable(m, card)) {
      const chosen = card.color || cgCpuColor(m, cpu);
      cgApplyPlay(m, cpu, card, chosen);
    } else {
      m.pendingDraw = null;
      m.lastAction = { type: "pass", actor: cpu };
      m.turn = human;
      cgTouch(m);
    }
    return;
  }
  const playable = m.hands[cpu].filter((c: any) => cgPlayable(m, c));
  if (!playable.length) {
    const drawn = cgDrawCards(m, cpu, 1);
    if (!drawn.length) {
      m.lastAction = { type: "pass", actor: cpu };
      m.turn = human;
    } else if (cgPlayable(m, drawn[0])) {
      m.pendingDraw = { player: cpu, cardId: drawn[0].id };
      m.lastAction = { type: "draw-playable", actor: cpu };
    } else {
      m.lastAction = { type: "draw", actor: cpu };
      m.turn = human;
    }
    cgTouch(m);
    return;
  }
  // Prefere carta comum, guarda coringa para quando precisar; de vez em
  // quando erra a melhor jogada, para ela ter chance de ganhar.
  const commons = playable.filter((c: any) => c.kind !== "wild" && c.kind !== "wild4");
  const pool = commons.length && Math.random() < 0.85 ? commons : playable;
  const card = pool[Math.floor(Math.random() * pool.length)];
  cgApplyPlay(m, cpu, card, card.color || cgCpuColor(m, cpu));
}
function cgCpuColor(m: any, cpu: string): string {
  const counts: Record<string, number> = {};
  for (const c of m.hands[cpu]) if (c.color) counts[c.color] = (counts[c.color] || 0) + 1;
  return CG_COLORS.slice().sort((a, b) => (counts[b] || 0) - (counts[a] || 0))[0];
}
function cgView(role: string, device = "", preferId = ""): any {
  cgEnsureSettings();
  const cfg = state.cardGame;
  const base: any = {
    role, blocked: Boolean(state.blocked),
    childName: state.childName || "Exploradora",
    wins: { child: cfg.winsChild, parent: cfg.winsParent, soloChild: cfg.soloWinsChild },
    matches: cfg.matches, playStars: cfg.playStars, winStars: cfg.winStars,
    soloPlayStars: cfg.soloPlayStars, soloWinStars: cfg.soloWinStars,
    starsTodayDone: cfg.lastAwardDate === dateKeySP(),
    opponentOnline: Date.now() - (cgSeen[cgOther(role)] || 0) < 7000,
    match: null,
  };
  const cur = preferId ? cgFind(preferId) : cgCurrent(role);
  if (!cur) return base;
  const m = cur.m;
  if (m.mode === "solo") cgCpuSchedule(m);
  const other = cgOther(role);
  const common = {
    id: m.id, mode: m.mode || "duo", humanRole: m.humanRole || null,
    status: m.status, startedBy: m.startedBy, turn: m.turn,
    winner: m.winner, finishReason: m.finishReason, version: m.version,
    deckCount: m.deck.length, top: cgTop(m), currentColor: m.currentColor,
    saidLast: m.saidLast, lastAction: m.lastAction, starsAwarded: m.starsAwarded,
    rematchId: m.rematchId, updatedAt: m.updatedAt,
  };
  if (m.mode !== "solo" && cgSeatConflict(m, role, device)) {
    base.conflict = { role };
    base.match = { ...common, myHand: [], opponentCount: m.hands[other].length,
      canCatch: false, pendingDrawCardId: null, playableIds: [] };
    return base;
  }
  if (device && (m.status === "waiting" || m.status === "playing")) cgClaimSeat(m, role, device);
  const canCatch = m.status === "playing" && m.hands[other].length === 1 && !m.saidLast[other]
    && m.lastCardSince[other] && Date.now() - m.lastCardSince[other] >= CG_GRACE_MS;
  base.match = {
    ...common,
    myHand: m.hands[role], opponentCount: m.hands[other].length,
    canCatch: Boolean(canCatch),
    pendingDrawCardId: m.pendingDraw && m.pendingDraw.player === role ? m.pendingDraw.cardId : null,
    playableIds: m.status === "playing" && m.turn === role
      ? m.hands[role].filter((c: any) =>
          cgPlayable(m, c) && (!m.pendingDraw || m.pendingDraw.cardId === c.id)).map((c: any) => c.id)
      : [],
  };
  return base;
}


// ---------- Batalha Naval (jogo pai e filha) ----------
// Arte e nome próprios, corujinha capitã. O servidor é a fonte da
// verdade: posição dos navios, vez, tiro, acerto, navio afundado e
// vitória são conferidos aqui. A partida fica em NAVAL_FILE, separada do
// estado, e a tela de cada um só recebe os próprios navios e os tiros já
// dados: os navios escondidos do outro nunca vão para o aparelho dele.
// Só pai e filha: sem chat, sem texto livre e sem convite público.
const BN_SIZE = 8;
const BN_SHIPS = [4, 3, 3, 2];
let navalMatches: any = { duo: null, soloChild: null, soloParent: null };
try {
  if (existsSync(NAVAL_FILE)) {
    const loaded = JSON.parse(readFileSync(NAVAL_FILE, "utf8"));
    if (loaded && loaded.boards) navalMatches.duo = loaded;
    else if (loaded && typeof loaded === "object") navalMatches = { duo: null, soloChild: null, soloParent: null, ...loaded };
  }
} catch { navalMatches = { duo: null, soloChild: null, soloParent: null }; }
const bnActive = (m: any) => Boolean(m && ["waiting", "placing", "playing"].includes(m.status));
function bnFind(id: string): { slot: string; m: any } | null {
  for (const slot of ["duo", "soloChild", "soloParent"]) {
    const m = navalMatches[slot];
    if (m && m.id === id) return { slot, m };
  }
  return null;
}
function bnCurrent(role: string): { slot: string; m: any } | null {
  const mine = navalMatches[cgSlotOf("solo", role)];
  if (bnActive(mine)) return { slot: cgSlotOf("solo", role), m: mine };
  const duo = navalMatches.duo;
  if (bnActive(duo)) return { slot: "duo", m: duo };
  if (mine && duo) return mine.updatedAt >= duo.updatedAt ? { slot: cgSlotOf("solo", role), m: mine } : { slot: "duo", m: duo };
  if (mine) return { slot: cgSlotOf("solo", role), m: mine };
  if (duo) return { slot: "duo", m: duo };
  return null;
}
function bnSave() {
  const tmp = NAVAL_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(navalMatches, null, 2));
  renameSync(tmp, NAVAL_FILE);
}
function bnEnsureSettings() {
  if (!state.navalGame || typeof state.navalGame !== "object")
    state.navalGame = { winsChild: 0, winsParent: 0, soloWinsChild: 0, matches: 0, playStars: 5, winStars: 5, soloPlayStars: 3, soloWinStars: 2, lastAwardDate: "" };
  const c = state.navalGame;
  c.winsChild = Math.max(0, Math.floor(Number(c.winsChild) || 0));
  c.winsParent = Math.max(0, Math.floor(Number(c.winsParent) || 0));
  c.soloWinsChild = Math.max(0, Math.floor(Number(c.soloWinsChild) || 0));
  c.matches = Math.max(0, Math.floor(Number(c.matches) || 0));
  c.playStars = Math.min(20, Math.max(0, Math.floor(Number(c.playStars ?? 5))));
  c.winStars = Math.min(20, Math.max(0, Math.floor(Number(c.winStars ?? 5))));
  c.soloPlayStars = Math.min(20, Math.max(0, Math.floor(Number(c.soloPlayStars ?? 3))));
  c.soloWinStars = Math.min(20, Math.max(0, Math.floor(Number(c.soloWinStars ?? 2))));
  if (typeof c.lastAwardDate !== "string") c.lastAwardDate = "";
  return c;
}
const bnOther = cgOther;
function bnNewMatch(startedBy: string, status: string, mode = "duo"): any {
  return {
    id: Date.now().toString(36) + randomBytes(4).toString("hex"),
    mode, humanRole: mode === "solo" ? startedBy : null,
    status, startedBy, turn: startedBy, winner: null, finishReason: null,
    boards: {
      child: { ships: [], ready: false },
      parent: { ships: [], ready: false },
    },
    shots: { child: [], parent: [] },
    seats: { child: null, parent: null },
    lastAction: { type: "waiting", actor: startedBy },
    starsAwarded: null, rematchId: null, rematchOf: null, version: 1,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}
function bnTouch(m: any) { m.version++; m.updatedAt = new Date().toISOString(); bnSave(); }
function bnCells(cell: number, size: number, dir: string): number[] | null {
  if (!Number.isInteger(cell) || cell < 0 || cell >= BN_SIZE * BN_SIZE) return null;
  const col = cell % BN_SIZE, row = Math.floor(cell / BN_SIZE);
  const cells: number[] = [];
  for (let i = 0; i < size; i++) {
    const c = dir === "v" ? col : col + i;
    const r = dir === "v" ? row + i : row;
    if (c >= BN_SIZE || r >= BN_SIZE) return null;
    cells.push(r * BN_SIZE + c);
  }
  return cells;
}
function bnPlaceError(m: any, role: string, cells: number[]): string | null {
  const taken = new Set(m.boards[role].ships.flatMap((s: any) => s.cells));
  if (cells.some((c) => taken.has(c)))
    return "Ops! Aí já tem um navio seu. Escolha outra casinha, capitã! 🦉";
  return null;
}
function bnAutoPlace(m: any, role: string): boolean {
  const board = m.boards[role];
  let guard = 0;
  while (board.ships.length < BN_SHIPS.length && guard++ < 500) {
    const size = BN_SHIPS[board.ships.length];
    const dir = Math.random() < 0.5 ? "h" : "v";
    const cell = Math.floor(Math.random() * BN_SIZE * BN_SIZE);
    const cells = bnCells(cell, size, dir);
    if (!cells || bnPlaceError(m, role, cells)) continue;
    board.ships.push({ id: "n" + board.ships.length, size, cells, hits: [] });
  }
  return board.ships.length === BN_SHIPS.length;
}

function bnFinish(m: any, winner: string | null, reason: string) {
  if (m.status === "finished") return;
  m.status = "finished";
  m.winner = winner;
  m.finishReason = reason;
  const cfg = bnEnsureSettings();
  if (reason === "won" && winner) {
    cfg.matches++;
    if (m.mode === "solo") {
      if (m.humanRole === "child" && winner === "child") cfg.soloWinsChild++;
    } else if (winner === "child") cfg.winsChild++; else cfg.winsParent++;
    // Jogo nao da estrela nem moeda (decisao de Felipe em 20/12/2026:
    // "o jogo em si ja e a recompensa"). Estrela ja ganha fica no saldo.
  }
  save();
}
function bnApplyShot(m: any, who: string, cell: number) {
  const other = bnOther(who);
  const ship = m.boards[other].ships.find((sh: any) => sh.cells.includes(cell));
  if (!ship) {
    m.shots[who].push({ cell, result: "miss" });
    m.lastAction = { type: "shot-miss", actor: who, cell };
    m.turn = other;
    bnTouch(m);
    return;
  }
  ship.hits.push(cell);
  const sunk = ship.hits.length === ship.size;
  m.shots[who].push({ cell, result: "hit", sunk: sunk || undefined });
  const allSunk = m.boards[other].ships.every((sh: any) => sh.hits.length === sh.size);
  if (allSunk) {
    m.lastAction = { type: "won", actor: who, cell, size: ship.size };
    bnFinish(m, who, "won");
  } else if (sunk) {
    m.lastAction = { type: "sunk", actor: who, cell, size: ship.size };
  } else {
    m.lastAction = { type: "shot-hit", actor: who, cell };
  }
  bnTouch(m);
}
// Capitã corujinha do computador: procura em volta dos acertos, senão
// atira em xadrez, com um errinho de vez em quando para ela ter chance.
const bnCpuTimers = new Set<string>();
function bnCpuSchedule(m: any) {
  if (!m || m.mode !== "solo" || m.status !== "playing") return;
  const cpu = bnOther(m.humanRole);
  if (m.turn !== cpu || bnCpuTimers.has(m.id)) return;
  bnCpuTimers.add(m.id);
  setTimeout(() => {
    bnCpuTimers.delete(m.id);
    try { bnCpuTurn(m); } catch (e) { console.error("cpu naval", e); }
    bnCpuSchedule(m);
  }, 1200);
}
function bnCpuTurn(m: any) {
  if (m.status !== "playing") return;
  const cpu = bnOther(m.humanRole), human = m.humanRole;
  if (m.turn !== cpu) return;
  const shotCells = new Set(m.shots[cpu].map((sh: any) => sh.cell));
  const openHits: number[] = [];
  for (const ship of m.boards[human].ships)
    if (ship.hits.length && ship.hits.length < ship.size) openHits.push(...ship.hits);
  let candidates: number[] = [];
  for (const cell of openHits) {
    const col = cell % BN_SIZE, row = Math.floor(cell / BN_SIZE);
    for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const c = col + dc, r = row + dr;
      if (c < 0 || r < 0 || c >= BN_SIZE || r >= BN_SIZE) continue;
      const n = r * BN_SIZE + c;
      if (!shotCells.has(n)) candidates.push(n);
    }
  }
  if (!candidates.length || Math.random() < 0.32) {
    const free: number[] = [];
    for (let cell = 0; cell < BN_SIZE * BN_SIZE; cell++)
      if (!shotCells.has(cell) && (Math.floor(cell / BN_SIZE) + cell % BN_SIZE) % 2 === 0) free.push(cell);
    candidates = free.length ? free : Array.from({ length: 64 }, (_, i) => i).filter((c) => !shotCells.has(c));
  }
  if (!candidates.length) return;
  bnApplyShot(m, cpu, candidates[Math.floor(Math.random() * candidates.length)]);
}
function bnView(role: string, device = "", preferId = ""): any {
  bnEnsureSettings();
  const cfg = state.navalGame;
  const base: any = {
    role, blocked: Boolean(state.blocked),
    childName: state.childName || "Exploradora",
    wins: { child: cfg.winsChild, parent: cfg.winsParent, soloChild: cfg.soloWinsChild },
    matches: cfg.matches, playStars: cfg.playStars, winStars: cfg.winStars,
    soloPlayStars: cfg.soloPlayStars, soloWinStars: cfg.soloWinStars,
    starsTodayDone: cfg.lastAwardDate === dateKeySP(),
    opponentOnline: Date.now() - (cgSeen[bnOther(role)] || 0) < 7000,
    match: null,
  };
  const cur = preferId ? bnFind(preferId) : bnCurrent(role);
  if (!cur) return base;
  const m = cur.m;
  if (m.mode === "solo") bnCpuSchedule(m);
  const other = bnOther(role);
  const common = {
    id: m.id, mode: m.mode || "duo", humanRole: m.humanRole || null,
    status: m.status, startedBy: m.startedBy, turn: m.turn,
    winner: m.winner, finishReason: m.finishReason, version: m.version,
    lastAction: m.lastAction, starsAwarded: m.starsAwarded,
    rematchId: m.rematchId, updatedAt: m.updatedAt,
  };
  if (m.mode !== "solo" && cgSeatConflict(m, role, device)) {
    base.conflict = { role };
    base.match = { ...common, myShips: [], myReady: false, opponentReady: false,
      myShots: [], opponentShots: [], opponentSunk: [], mySunk: [] };
    return base;
  }
  if (device && ["waiting", "placing", "playing"].includes(m.status)) cgClaimSeat(m, role, device);
  const sunkOf = (who: string) =>
    m.boards[who].ships.filter((sh: any) => sh.hits.length === sh.size).map((sh: any) => sh.size);
  base.match = {
    ...common,
    myShips: m.boards[role].ships,
    myReady: Boolean(m.boards[role].ready),
    opponentReady: Boolean(m.boards[other].ready),
    opponentShipsPlaced: m.boards[other].ships.length,
    myShots: m.shots[role],
    opponentShots: m.shots[other],
    opponentSunk: sunkOf(other),
    mySunk: sunkOf(role),
  };
  return base;
}

// ---------- Corrida da Corujinha (kart pai e filha + modo sozinha) ----------
// Jogo nosso, pista de praia de Cabo Frio, corujinha e bichinhos da casa.
// Nada de nome, personagem, pista ou música de jogo existente. Cada
// aparelho pilota o próprio kart sem atraso e manda posição, velocidade
// e volta para cá; o servidor guarda o estado da corrida, entrega ao
// outro aparelho, sorteia item, aplica acerto e registra volta e vitória
// para os dois lados concordarem. No modo sozinha, três bichinhos do
// computador correm com ela (simulados no aparelho, conferidos aqui no
// registro da chegada). Só pai e filha, sem chat e sem convite público.
const KR_LAP = 900;               // metros por volta
const KR_TOTAL = KR_LAP * 3;      // três voltas
const KR_ITEMS = ["turbo", "casquinha", "banana", "estrela", "raio"];
const KR_CPUS = [
  { id: "cpu1", name: "Tico, o gatinho", emoji: "🐱", color: "#3aa0ff" },
  { id: "cpu2", name: "Lola, a coelhinha", emoji: "🐰", color: "#ff5d8f" },
  { id: "cpu3", name: "Bento, o cachorrinho", emoji: "🐶", color: "#2ec4a6" },
];
// Personagens e pistas escolhiveis antes de largar (20/12/2026).
// Escolher e gratis, fica guardado e pode trocar toda corrida. A
// crianca pode ser "eu" (a boneca do avatar dela); o pai ou a mae
// escolhe entre os bichinhos e o boneco simples, sem usar o avatar dela.
const KR_TRACKS = ["praia", "cidade", "fazenda", "floresta", "neve", "deserto", "tesouro", "vulcao", "gelo", "dino", "espaco"];
// Niveis de habilidade (21/12/2026): muda SO a velocidade dos
// bichinhos (maxima, aceleracao e ritmo nas curvas). Itens seguem
// equilibrados iguais nos tres niveis, sem mais item no Dificil.
const KR_LEVELS: Record<string, { base: number; accel: number; curve: number }> = {
  facil: { base: 23.4, accel: 11, curve: 0.16 },
  medio: { base: 26.4, accel: 13, curve: 0.08 },
  dificil: { base: 28.8, accel: 15, curve: 0.04 },
};
const krValidLevel = (v: any) => KR_LEVELS[String(v || "")] ? String(v) : "facil";
// Cilindrada (21/12/2026): muda a velocidade de TODOS os carrinhos,
// inclusive do jogador. Habilidade muda so os bichinhos.
const KR_CC: Record<string, number> = { "50": 0.78, "100": 1, "150": 1.22 };
const krValidCc = (v: any) => KR_CC[String(v || "")] ? String(v) : "50";
const KR_CHARACTERS: Record<string, { emoji: string; name: string; color: string }> = {
  coruja: { emoji: "🦉", name: "Corujinha", color: "#ff7a59" },
  gato: { emoji: "🐱", name: "Gatinho", color: "#3aa0ff" },
  coelha: { emoji: "🐰", name: "Coelhinha", color: "#ff5d8f" },
  cachorro: { emoji: "🐶", name: "Cachorrinho", color: "#2ec4a6" },
  passarinho: { emoji: "🐦", name: "Passarinho", color: "#4da3ff" },
  tartaruga: { emoji: "🐢", name: "Tartaruguinha", color: "#57b84c" },
  hamster: { emoji: "🐹", name: "Hamster", color: "#f5a623" },
  eu: { emoji: "👧", name: "Eu mesma", color: "#ff5d8f" },
  pai: { emoji: "👨", name: "Papai", color: "#3aa0ff" },
  boneco: { emoji: "🧑", name: "Boneco", color: "#7c4dff" },
};
const KR_OUTFIT_COLORS: Record<string, string> = {
  rosa: "#ff5d8f", roxo: "#7c4dff", azul: "#3aa0ff", menta: "#2ec4a6",
  coral: "#ff7a59", dourado: "#f5a623", arcoiris: "#ff5d8f",
};
function krValidCharacter(roleId: string, v: any): string {
  const ch = String(v || "");
  if (ch === "eu") return "eu";
  // Avatar do pai/mãe: os dois podem escolher, inclusive ela sozinha.
  if (ch === "pai" || ch === "boneco") return "pai";
  return KR_CHARACTERS[ch] && ch !== "boneco" ? ch : roleId === "parent" ? "gato" : "coruja";
}
function krParentAvatar(): any {
  const base = { skin: 1, hair: "curto", hairColor: "castanho", beard: false,
    outfitColor: "azul", accessory: "", shoes: "branco", made: false };
  const cur = (state as any).parentAvatar;
  return { ...base, ...(cur && typeof cur === "object" ? cur : {}) };
}
function krParentAvatarSnapshot(): any {
  const a = krParentAvatar();
  return { skin: Number(a.skin ?? 1), outfit: "macacao",
    outfitColor: a.outfitColor || "azul",
    hair: a.hair === "curto" ? "curto" : a.hair || "curto",
    hairColor: a.hairColor || "castanho", accessory: a.accessory || "",
    shoes: "branco", beard: !!a.beard };
}
function krAvatarSnapshot(): any {
  const a = state.avatar3d || {};
  return {
    skin: Number(a.skin ?? 1), outfit: a.outfit || "vestido",
    outfitColor: a.outfitColor || "rosa", hair: a.hair || "solto",
    hairColor: a.hairColor || "castanho", accessory: a.accessory || "",
    shoes: a.shoes || "rosa", pet: a.pet || "gato",
  };
}
function krApplyCharacter(racer: any): any {
  const cfg = krEnsureSettings();
  const ch = krValidCharacter(racer.id, racer.id === "parent" ? cfg.parentCharacter : cfg.character);
  racer.character = ch;
  racer.emoji = KR_CHARACTERS[ch].emoji;
  racer.color = KR_CHARACTERS[ch].color;
  racer.avatar = ch === "eu" ? krAvatarSnapshot() : ch === "pai" ? krParentAvatarSnapshot() : null;
  if (ch === "eu" || ch === "pai") racer.color = KR_OUTFIT_COLORS[racer.avatar.outfitColor] || "#3aa0ff";
  racer.vehicle = (racer.id === "parent" ? cfg.parentVehicle : cfg.vehicle) || "kart";
  const chosen = racer.id === "parent" ? cfg.parentKartColor : cfg.kartColor;
  if (chosen && /^#[0-9a-f]{6}$/i.test(chosen)) racer.color = chosen;
  return racer;
}
function krCpuRacers(humanCharacters: string[], count = 9): any[] {
  // Grid cheio de kart classico: 10 corredores por corrida. Sozinha
  // sao 9 bichinhos; a dois, 8 completam pai/mamae e crianca. Nomes,
  // cores e ritmos proprios nossos, sem repetir o personagem humano
  // nas primeiras posicoes quando der para evitar.
  const roster = [
    { name: "Tico, o gatinho", character: "gato", color: "#3aa0ff" },
    { name: "Lola, a coelhinha", character: "coelha", color: "#ff5d8f" },
    { name: "Bento, o cachorrinho", character: "cachorro", color: "#2ec4a6" },
    { name: "Piu, o passarinho", character: "passarinho", color: "#4da3ff" },
    { name: "Tuga, a tartaruguinha", character: "tartaruga", color: "#57b84c" },
    { name: "Nino, o hamster", character: "hamster", color: "#f5a623" },
    { name: "Mel, a corujinha", character: "coruja", color: "#ff7a59" },
    { name: "Zeca, o gatinho", character: "gato", color: "#7c4dff" },
    { name: "Fifi, a coelhinha", character: "coelha", color: "#ff8fab" },
    { name: "Rex, o cachorrinho", character: "cachorro", color: "#118ab2" },
  ];
  const used = new Set(humanCharacters);
  const picked: any[] = [];
  for (const b of roster) {
    if (picked.length >= count) break;
    if (used.has(b.character) && picked.length < 6) continue;
    picked.push(b); used.add(b.character);
  }
  for (const b of roster) {
    if (picked.length >= count) break;
    if (!picked.includes(b)) picked.push(b);
  }
  const skills = [1.8, 1.5, 1.2, 0.9, 0.6, 0.3, 0.0, -0.3, -0.6];
  return picked.slice(0, count).map((b, i) => {
    const r = krRacer("cpu" + (i + 1), b.name, KR_CHARACTERS[b.character].emoji, b.color, true);
    r.character = b.character; r.vehicle = ["kart","quad","moto","kart"][i % 4];
    r.avatar = null;
    r.skill = skills[i] ?? 0;
    r.lane = [-0.72, -0.36, 0, 0.36, 0.72, -0.54, 0.54, -0.18, 0.18][i] ?? 0;
    r.lastSimAt = 0;
    return r;
  });
}
function krGridSlots(racers: any[], mode: string): void {
  // Largada organizada em duas fileiras de cinco, sem sobrepor:
  // pista de 34 m, karts com cerca de 6 m entre centros na fileira.
  const slots = [
    { progress: 0, x: -0.72 }, { progress: 0, x: -0.36 }, { progress: 0, x: 0 },
    { progress: 0, x: 0.36 }, { progress: 0, x: 0.72 },
    { progress: -8, x: -0.72 }, { progress: -8, x: -0.36 }, { progress: -8, x: 0 },
    { progress: -8, x: 0.36 }, { progress: -8, x: 0.72 },
  ];
  const humans = racers.filter((r: any) => !r.cpu);
  const cpus = racers.filter((r: any) => r.cpu);
  const order: any[] = new Array(slots.length).fill(null);
  if (mode === "solo") order[2] = humans[0];
  else { order[1] = humans[0]; order[3] = humans[1]; }
  let ci = 0;
  for (let i = 0; i < slots.length; i++) if (!order[i]) order[i] = cpus[ci++];
  order.forEach((r: any, i: number) => {
    if (!r) return;
    r.progress = slots[i].progress;
    r.x = slots[i].x;
    if (r.cpu) r.lane = slots[i].x;
  });
}
function krStepServerCpus(m: any, now: number): void {
  // A dois, os bichinhos sao simulados aqui no servidor, no ritmo das
  // sincronizacoes dos celulares. Recuperacao de quem fica para tras
  // sem roubar a vitoria: quem lidera nao ganha empurrao.
  if (m.mode !== "duo" || m.status !== "racing") return;
  const humans = m.racers.filter((r: any) => !r.cpu);
  const leader = Math.max(...m.racers.map((r: any) => r.progress));
  for (const cpu of m.racers.filter((r: any) => r.cpu)) {
    if (cpu.finishedAt) continue;
    const dt = cpu.lastSimAt ? Math.min(1, (now - cpu.lastSimAt) / 1000) : 0;
    cpu.lastSimAt = now;
    if (!dt) continue;
    const gap = leader - cpu.progress;
    const lvl = KR_LEVELS[krValidLevel(m.level)];
    let target = (lvl.base + (cpu.skill || 0)) * KR_CC[krValidCc(m.cc)] + (gap > 180 ? 3.4 : gap > 80 ? 2.0 : 0);
    if (cpu.progress > leader - 5 && humans.every((h: any) => cpu.progress > h.progress + 160)) target -= 2.0;
    if (cpu.slowUntil > now) target = Math.min(target, 15);
    if (cpu.spinUntil > now && (cpu.spinFrom || 0) <= now) target = 6;
    if (cpu.turboUntil > now) target = 34;
    if (cpu.starUntil > now) target = Math.max(target, 31);
    cpu.speed = Math.max(0, (cpu.speed || 0) + Math.max(-18 * dt, Math.min(lvl.accel * KR_CC[krValidCc(m.cc)] * dt, target - (cpu.speed || 0))));
    const laneTarget = (cpu.lane || 0) * 0.82 + Math.sin(cpu.progress / 110 + (cpu.skill || 0) * 4) * 0.16;
    cpu.x += Math.max(-0.55 * dt, Math.min(0.55 * dt, laneTarget - cpu.x));
    cpu.x = Math.max(-0.92, Math.min(0.92, cpu.x));
    const prev = cpu.progress;
    cpu.progress = Math.min(KR_TOTAL, cpu.progress + cpu.speed * dt);
    for (const b of m.bananas) {
      if (b.used || b.by === cpu.id) continue;
      let crossed = false;
      for (let t = b.progress; t <= KR_TOTAL; t += KR_LAP) if (prev < t && cpu.progress >= t) crossed = true;
      if (crossed && Math.abs(cpu.x - b.x) < 0.3 && cpu.starUntil <= now && (cpu.invulnUntil || 0) <= now) {
        b.used = true;
        if (krGuardBlock(cpu)) {
          m.lastEvent = { type: "protected", actor: cpu.id, at: now };
        } else {
          cpu.spinUntil = now + 900; cpu.spinFrom = now; cpu.invulnUntil = now + 3400;
          m.lastEvent = { type: "slip", actor: cpu.id, at: now };
        }
      }
    }
    cpu.sampleT = now; cpu.lastAt = now;
    if (cpu.progress >= KR_TOTAL && !cpu.finishedAt) cpu.finishedAt = now;
  }
}
function krSaveChoice(roleId: string, body: any): void {
  const cfg = krEnsureSettings();
  if (body && body.character) {
    const ch = krValidCharacter(roleId, body.character);
    if (roleId === "parent") cfg.parentCharacter = ch; else cfg.character = ch;
  }
  if (body && KR_TRACKS.includes(body.track)) cfg.track = body.track;
  if (body && body.level) cfg.level = krValidLevel(body.level);
  if (body && body.cc) cfg.cc = krValidCc(body.cc);
  if (body && ["kart","quad","moto"].includes(body.vehicle)) {
    if (roleId === "parent") cfg.parentVehicle = body.vehicle; else cfg.vehicle = body.vehicle;
  }
  if (body && /^#[0-9a-f]{6}$/i.test(String(body.color || ""))) {
    if (roleId === "parent") cfg.parentKartColor = body.color; else cfg.kartColor = body.color;
  }
  save();
}
// Três lugares de corrida separados: pai e filha, ela sozinha e ele
// sozinho. Assim o pai correr sozinho nunca prende a corrida dela.
let kartMatches: any = { duo: null, soloChild: null, soloParent: null };
try {
  if (existsSync(KART_FILE)) {
    const loaded = JSON.parse(readFileSync(KART_FILE, "utf8"));
    if (loaded && typeof loaded === "object") kartMatches = { duo: null, soloChild: null, soloParent: null, ...loaded };
  }
} catch { kartMatches = { duo: null, soloChild: null, soloParent: null }; }
function krSave() {
  const tmp = KART_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(kartMatches, null, 2));
  renameSync(tmp, KART_FILE);
}
function krEnsureSettings() {
  if (!state.kartGame || typeof state.kartGame !== "object")
    state.kartGame = { winsChild: 0, winsParent: 0, soloWinsChild: 0, matches: 0, playStars: 5, winStars: 5, soloPlayStars: 3, soloWinStars: 2, lastAwardDate: "", character: "coruja", parentCharacter: "gato", track: "praia", level: "facil", cc: "50" };
  const c = state.kartGame;
  for (const k of ["winsChild", "winsParent", "soloWinsChild", "matches"])
    c[k] = Math.max(0, Math.floor(Number(c[k]) || 0));
  c.playStars = Math.min(20, Math.max(0, Math.floor(Number(c.playStars ?? 5))));
  c.winStars = Math.min(20, Math.max(0, Math.floor(Number(c.winStars ?? 5))));
  // Modo sozinha vale menos e divide o mesmo teto diário do jogo, para
  // não virar máquina de estrela repetindo corrida contra o computador.
  c.soloPlayStars = Math.min(20, Math.max(0, Math.floor(Number(c.soloPlayStars ?? 3))));
  c.soloWinStars = Math.min(20, Math.max(0, Math.floor(Number(c.soloWinStars ?? 2))));
  if (typeof c.lastAwardDate !== "string") c.lastAwardDate = "";
  c.character = krValidCharacter("child", c.character || "coruja");
  c.parentCharacter = krValidCharacter("parent", c.parentCharacter || "gato");
  if (!KR_TRACKS.includes(c.track)) c.track = "praia";
  c.level = krValidLevel(c.level);
  c.cc = krValidCc(c.cc);
  // Padrao gentil para crianca (21/12/2026): uma vez so, volta para
  // 50cc + Facil; depois a escolha dela/familia fica guardada normal.
  if (!c.krGentleDefault20261221) { c.krGentleDefault20261221 = true; c.level = "facil"; c.cc = "50"; }
  return c;
}
const krSlotOf = (mode: string, role: string) =>
  mode === "solo" ? (role === "child" ? "soloChild" : "soloParent") : "duo";
function krRacer(id: string, name: string, emoji: string, color: string, cpu = false): any {
  return {
    id, name, emoji, color, cpu,
    progress: 0, x: id === "parent" || id === "cpu2" ? 0.35 : -0.35, speed: 0,
    item: null, guard: 0, spinUntil: 0, slowUntil: 0, starUntil: 0, turboUntil: 0, invulnUntil: 0, nextPickupAt: 0,
    finishedAt: null, place: null, lastAt: 0,
  };
}
function krNewMatch(mode: string, startedBy: string, status: string, trackChoice?: string): any {
  const childName = (state.childName || "Exploradora").split(" ")[0];
  const cfg0 = krEnsureSettings();
  const humanChars = mode === "solo"
    ? [krValidCharacter(startedBy, startedBy === "parent" ? cfg0.parentCharacter : cfg0.character)]
    : [krValidCharacter("child", cfg0.character), krValidCharacter("parent", cfg0.parentCharacter)];
  const racers = mode === "solo"
    ? [startedBy === "child"
        ? krRacer("child", childName, "🦉", "#ff7a59")
        : krRacer("parent", "Papai", "🐱", "#3aa0ff"),
       ...krCpuRacers(humanChars, 9)]
    : [krRacer("child", childName, "🦉", "#ff7a59"), krRacer("parent", "Papai", "🐱", "#3aa0ff"),
       ...krCpuRacers(humanChars, 8)];
  krGridSlots(racers, mode);
  const cfg = krEnsureSettings();
  racers.forEach((r: any) => { if (!r.cpu) krApplyCharacter(r); });
  if (mode === "duo" && racers[0].character === racers[1].character && racers[0].character !== "eu") {
    // Mesmo bichinho dos dois: a cor do kart diferencia, sem travar.
    racers[1].color = racers[1].color === "#7c4dff" ? "#ffc531" : "#7c4dff";
  }
  return {
    track: KR_TRACKS.includes(trackChoice || "") ? trackChoice : cfg.track,
    level: krValidLevel(cfg.level), cc: krValidCc(cfg.cc), cc: krValidCc(cfg.cc),
    id: Date.now().toString(36) + randomBytes(4).toString("hex"),
    mode, status, startedBy, humanRole: mode === "solo" ? startedBy : null,
    startAt: status === "countdown" ? Date.now() + 4200 : null,
    racers, bananas: [], seats: { child: null, parent: null }, raioLap: 0, lastCpuAttackAt: 0,
    winner: null, finishReason: null, starsAwarded: null,
    lastEvent: { type: status === "countdown" ? "countdown" : "waiting", actor: startedBy, at: Date.now() },
    rematchId: null, rematchOf: null, version: 1,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), finishedAt: null,
  };
}
function krTouch(m: any) { m.version++; m.updatedAt = new Date().toISOString(); krSave(); }
const krActive = (m: any) => Boolean(m && ["waiting", "countdown", "racing"].includes(m.status));
function krFind(id: string): { slot: string; m: any } | null {
  for (const slot of ["duo", "soloChild", "soloParent"]) {
    const m = kartMatches[slot];
    if (m && m.id === id) return { slot, m };
  }
  return null;
}
// A corrida que esta tela deve ver: primeiro a de pai e filha acontecendo,
// senão a corrida sozinha de quem entrou, senão a última terminada dela.
function krExpireStale() {
  let changed = false;
  for (const slot of ["duo", "soloChild", "soloParent"]) {
    const m = kartMatches[slot];
    if (!m || !krActive(m)) continue;
    const idle = Date.now() - (Date.parse(m.updatedAt || 0) || 0);
    const limit = m.status === "waiting" ? 10 * 60 * 1000 : 3 * 60 * 1000;
    if (idle > limit) { krFinish(m, null, "quit"); m.finishedAt = Date.parse(m.updatedAt || 0) || Date.now(); changed = true; }
  }
  if (changed) { try { krSave(); } catch {} }
}
function krCurrent(role: string, entry = false): { slot: string; m: any } | null {
  krExpireStale();
  const duo = kartMatches.duo;
  if (krActive(duo)) return { slot: "duo", m: duo };
  const mine = kartMatches[krSlotOf("solo", role)];
  // Entrada fresca no kart (clicou na Corrida de novo): corrida sozinha
  // abandonada, encerrada ou terminada nunca volta. Encerra a abandonada
  // e cai na escolha limpa, sem precisar clicar em Sair. Corrida de pai
  // e filha ativa continua valendo (outro jogador ou televisao nela).
  if (entry) {
    if (krActive(mine)) { krFinish(mine, null, "quit"); try { krSave(); } catch {} }
    return null;
  }
  // Pódio da corrida com o pai não some porque existe uma corrida
  // sozinha guardada de antes: ela espera a revanche ou nova chamada.
  if (duo && duo.status === "finished" && duo.finishReason !== "quit" && duo.finishedAt && Date.now() - duo.finishedAt < 5 * 60 * 1000
      && (!mine || !krActive(mine) || (mine.startAt || 0) < duo.finishedAt))
    return { slot: "duo", m: duo };
  if (krActive(mine)) return { slot: krSlotOf("solo", role), m: mine };
  if (duo && duo.status === "finished" && duo.finishReason !== "quit" && duo.finishedAt && Date.now() - duo.finishedAt < 5 * 60 * 1000 && (!mine || duo.updatedAt >= mine.updatedAt)) return { slot: "duo", m: duo };
  if (mine && !(mine.status === "finished" && (mine.finishReason === "quit" || (mine.finishedAt && Date.now() - mine.finishedAt >= 5 * 60 * 1000)))) return { slot: krSlotOf("solo", role), m: mine };
  return null;
}
function krPlaces(m: any) {
  const done = m.racers.filter((r: any) => r.finishedAt).sort((a: any, b: any) => a.finishedAt - b.finishedAt);
  done.forEach((r: any, i: number) => { r.place = i + 1; });
  return done;
}
function krFinish(m: any, winner: string | null, reason: string) {
  if (m.status === "finished") return;
  m.status = "finished";
  m.winner = winner;
  m.finishReason = reason;
  m.finishedAt = Date.now();
  const cfg = krEnsureSettings();
  if (reason === "won" && winner) {
    cfg.matches++;
    if (m.mode === "duo") {
      if (winner === "child") cfg.winsChild++; else cfg.winsParent++;
    } else if (m.humanRole === "child" && winner === "child") {
      cfg.soloWinsChild++;
    }
    // Jogo nao da estrela nem moeda (decisao de Felipe em 20/12/2026:
    // "o jogo em si ja e a recompensa"). Estrela ja ganha fica no saldo.
  }
  save();
}
function krView(role: string, device = "", preferId = "", entry = false): any {
  krEnsureSettings();
  const cfg = state.kartGame;
  const base: any = {
    role, blocked: Boolean(state.blocked), serverNow: Date.now(),
    childName: state.childName || "Exploradora",
    wins: { child: cfg.winsChild, parent: cfg.winsParent, soloChild: cfg.soloWinsChild },
    matches: cfg.matches, playStars: cfg.playStars, winStars: cfg.winStars,
    soloPlayStars: cfg.soloPlayStars, soloWinStars: cfg.soloWinStars,
    starsTodayDone: cfg.lastAwardDate === new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
    choices: { character: cfg.character, parentCharacter: cfg.parentCharacter, track: cfg.track, level: krValidLevel(cfg.level), cc: krValidCc(cfg.cc), parentAvatar: krParentAvatar(),
      vehicle: (role === "parent" ? cfg.parentVehicle : cfg.vehicle) || "kart",
      kartColor: (role === "parent" ? cfg.parentKartColor : cfg.kartColor) || null },
    opponentOnline: Date.now() - (cgSeen[cgOther(role)] || 0) < 7000,
    lapLength: KR_LAP, laps: 3, match: null,
  };
  const cur = preferId ? krFind(preferId) : krCurrent(role, entry);
  if (!cur) return base;
  const m = cur.m;
  // Largada sincronizada: passado o horário combinado, a corrida vale.
  if (m.status === "countdown" && m.startAt && Date.now() >= m.startAt) {
    m.status = "racing";
    m.lastEvent = { type: "go", actor: m.startedBy, at: Date.now() };
    krTouch(m);
  }
  if (m.mode === "duo" && cgSeatConflict(m, role, device)) {
    base.conflict = { role };
    base.match = {
      id: m.id, mode: m.mode, status: m.status, startedBy: m.startedBy,
      track: m.track || "praia", level: krValidLevel(m.level), cc: krValidCc(m.cc),
      startAt: m.startAt, winner: m.winner, finishReason: m.finishReason,
      racers: [], bananas: [], lastEvent: m.lastEvent,
      starsAwarded: m.starsAwarded, rematchId: m.rematchId, version: m.version,
    };
    return base;
  }
  if (device && krActive(m)) cgClaimSeat(m, role, device);
  base.match = {
    id: m.id, mode: m.mode, status: m.status, startedBy: m.startedBy,
    track: m.track || "praia", level: krValidLevel(m.level), cc: krValidCc(m.cc),
    humanRole: m.humanRole, startAt: m.startAt, winner: m.winner,
    finishReason: m.finishReason, finishedAt: m.finishedAt,
    racers: m.racers.map((r: any) => ({
      id: r.id, name: r.name, emoji: r.emoji, color: r.color, cpu: r.cpu,
      character: r.character || null, avatar: r.avatar || null, vehicle: r.vehicle || "kart",
      progress: Math.round(r.progress * 10) / 10, x: r.x, speed: r.speed,
      item: r.item, guard: r.guard || 0, jump: r.jump || 0, spinUntil: r.spinUntil, spinFrom: r.spinFrom || 0, slowUntil: r.slowUntil, invulnUntil: r.invulnUntil || 0,
      starUntil: r.starUntil, turboUntil: r.turboUntil,
      finishedAt: r.finishedAt, place: r.place,
    })),
    bananas: m.bananas.filter((b: any) => !b.used).map((b: any) => ({ id: b.id, progress: b.progress, x: b.x, by: b.by, armAt: b.armAt || 0 })),
    lastEvent: m.lastEvent, starsAwarded: m.starsAwarded,
    rematchId: m.rematchId, version: m.version, updatedAt: m.updatedAt,
  };
  return base;
}
// Casquinhas/bananas guardadas giram em volta do kart protegendo
// (ideia de Felipe em 21/12/2026): sao 3 na volta; ataque que bate
// nelas consome uma e nao acerta o kart. Tacar/soltar usa uma de cada vez.
function krGuardBlock(r: any): boolean {
  if ((r.item === "banana" || r.item === "casquinha") && (r.guard || 0) > 0) {
    r.guard -= 1;
    if (r.guard <= 0) { r.guard = 0; r.item = null; }
    r.invulnUntil = Math.max(r.invulnUntil || 0, Date.now() + 1200);
    return true;
  }
  return false;
}
function krPickItem(m: any, racer: any): string {
  // Balanceamento de kart classico (pedido de Felipe em 20/12/2026):
  // item conforme a posicao. Quem lidera pega defesa fraca, o meio
  // pega item medio e quem esta bem atras pega ajuda maior. Raio e
  // rarissimo: so para os dois ultimos, muito atras, no maximo um
  // por volta na corrida inteira e nunca nos primeiros 20 segundos.
  const sorted = [...m.racers].sort((a: any, b: any) => b.progress - a.progress);
  const rank = sorted.findIndex((r: any) => r.id === racer.id); // 0 = primeiro
  const gap = sorted[0].progress - racer.progress;
  const lap = Math.min(3, Math.floor(sorted[0].progress / KR_LAP) + 1);
  const raceAge = m.startAt ? Date.now() - m.startAt : 0;
  const raioOk = rank >= 8 && gap > 220 && raceAge > 20000 && (m.raioLap || 0) < lap;
  const table: [string, number][] = rank === 0
    ? [["banana", 70], ["turbo", 30]]
    : rank <= 2
      ? [["banana", 40], ["casquinha", 35], ["turbo", 25]]
      : rank <= 5
        ? [["casquinha", 35], ["turbo", 40], ["banana", 15], ["estrela", 10]]
        : rank <= 7
          ? [["turbo", 50], ["estrela", 25], ["casquinha", 25]]
          : raioOk
            ? [["raio", 8], ["turbo", 47], ["estrela", 30], ["casquinha", 15]]
            : [["turbo", 55], ["estrela", 30], ["casquinha", 15]];
  let roll = Math.random() * 100;
  for (const [item, weight] of table) {
    roll -= weight;
    if (roll <= 0) {
      if (item === "raio") m.raioLap = lap; // reserva: um raio por volta
      return item;
    }
  }
  return "turbo";
}


// ---------- Pesquisa segura para a missão ----------
// Não é Google livre nem navegador: o servidor busca só na Wikipédia em
// português (enciclopédia), filtra termo impróprio, devolve cartões
// simples sem link para fora e guarda o histórico para o painel.
// Só a pergunta pesquisada sai do servidor, sem nome, foto ou progresso.
const SEARCH_BLOCKED = ["porno","pornografia","sexo","sexual","nudez","pelada","pelado","erotico","erotica","aposta","cassino","droga","cocaina","maconha","suicidio","assassinato","terrorismo","bomba caseira","como fazer bomba","hackear"];
const SEARCH_CURATED = [
  { keys:["cabo frio"], title:"Cabo Frio", emoji:"🏖️", summary:"Cabo Frio é uma cidade de praia no Rio de Janeiro, na Região dos Lagos. Ela foi fundada em 13 de novembro de 1615 e nasceu com o nome de Santa Helena. É famosa pelo mar clarinho, pela areia branquinha e pelo Forte São Mateus.", source:"Historinha da cidade do aplicativo" },
  { keys:["sao pedro da aldeia"], title:"São Pedro da Aldeia", emoji:"⛪", summary:"São Pedro da Aldeia é uma cidade da Região dos Lagos, no Rio de Janeiro, pertinho da Lagoa de Araruama. A igreja de São Pedro, bem antiga, é um dos símbolos da cidade.", source:"Historinha da cidade do aplicativo" },
  { keys:["coreano","coreia","hangul"], title:"Coreano e hangul", emoji:"🇰🇷", summary:"O coreano é a língua da Coreia do Sul. A escrita dela se chama hangul e foi criada para todo mundo conseguir ler e escrever. Para dizer oi, falamos annyeong, que se lê mais ou menos an-ión.", source:"Matéria de Coreano do aplicativo" },
  { keys:["tartaruga"], title:"Tartaruga", emoji:"🐢", summary:"A tartaruga é um animal com casco duro que protege o corpo dela. As tartarugas marinhas nadam no mar e voltam para a areia para colocar os ovinhos.", source:"Enciclopédia infantil do aplicativo" },
  { keys:["coruja"], title:"Coruja", emoji:"🦉", summary:"A coruja é uma ave que enxerga muito bem no escuro e vira a cabecinha para olhar ao redor. Ela ajuda a natureza comendo ratinhos e insetos.", source:"Enciclopédia infantil do aplicativo" },
];
function searchNorm(s: string) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
async function safeSearch(qRaw: string) {
  const q = String(qRaw || "").trim().slice(0, 80);
  const norm = searchNorm(q);
  if (q.length < 2) return { blocked:false, results:[], message:"Escreva o que você quer saber para a missão. 🦉" };
  if (SEARCH_BLOCKED.some((w) => norm.includes(w)))
    return { blocked:true, results:[], message:"Hmm, isso não é assunto da missão. 🦉 Que tal pesquisar sobre a historinha, um animal, uma cidade ou uma palavrinha nova?" };
  const curated = SEARCH_CURATED.filter((c) => c.keys.some((k) => norm.includes(searchNorm(k))))
    .map((c) => ({ title:c.title, emoji:c.emoji, summary:c.summary, source:c.source, image:"" }));
  let wiki: any[] = [];
  try {
    const u = "https://pt.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=6&prop=extracts|pageimages&exintro=1&explaintext=1&exchars=420&pithumbsize=240&gsrsearch=" + encodeURIComponent(q);
    const r = await fetch(u, { headers:{ "User-Agent":"MinhasAventuras/1.0 (pesquisa infantil segura)" }, signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const data: any = await r.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];
      wiki = pages.sort((a,b)=>(a.index||99)-(b.index||99)).filter((p) => {
        const t = searchNorm((p.title||"") + " " + (p.extract||""));
        return p.extract && !searchNorm(p.title||"").includes("coreia do norte") && !SEARCH_BLOCKED.some((w)=>t.includes(w));
      }).slice(0,5).map((p) => ({
        title:String(p.title||"").slice(0,80), emoji:"📚",
        summary:String(p.extract||"").replace(/\s+/g," ").trim().slice(0,420),
        source:"Wikipédia em português, resumido aqui dentro",
        image: /^https:\/\/upload\.wikimedia\.org\//.test(p.thumbnail?.source||"") ? p.thumbnail.source : "",
      }));
    }
  } catch {}
  const seen = new Set<string>(); const results:any[] = [];
  for (const item of [...curated, ...wiki]) {
    const k = searchNorm(item.title); if (seen.has(k)) continue; seen.add(k); results.push(item);
  }
  return { blocked:false, results:results.slice(0,6),
    message: results.length ? "" : "Não achei isso ainda. 🦉 Tente escrever de outro jeito, com o nome da cidade, do animal ou da palavrinha da missão." };
}


// ---------- Modo televisão (20/12/2026) ----------
// A televisão abre tv.tirofacil.com.br (ou ?tv=1 no link da família),
// ganha um código curto de sala e só mostra o jogo público: corrida em
// tela dividida, mesa/placar das cartas e tiros da naval. Carta e
// navio escondido nunca vão para a televisão. Celulares entram com o
// código já logados como pai/mãe e criança; código errado não entra.
const TV_FILE = join(DATA_DIR, "tv-rooms.json");
const tvRooms = new Map<string, any>();
try {
  if (existsSync(TV_FILE)) for (const r of JSON.parse(readFileSync(TV_FILE, "utf8")))
    if (r && r.code && Date.now() - (r.createdAt || 0) < 6 * 3600 * 1000) tvRooms.set(r.code, r);
} catch {}
function tvSave() {
  try { const tmp = TV_FILE + ".tmp"; writeFileSync(tmp, JSON.stringify([...tvRooms.values()])); renameSync(tmp, TV_FILE); } catch {}
}
const tvNorm = (v: any) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function tvNewCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  do { code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); }
  while (tvRooms.has(code));
  return code;
}

// Sala não fica presa (20/12/2026): conexão ou partida antiga sem
// ação por 15 minutos expira sozinha e libera a sala. Jogar sozinho
// funciona mesmo com a criança conectada; só partida dos dois com
// ação recente pede escolha (continuar, encerrar e jogar sozinho
// ou esperar), sem botão morto.
const TV_IDLE_MS = 3 * 60 * 1000;
function tvAllMatches(): any[] {
  const out: any[] = []; const seen = new Set<any>();
  const push = (game: string, slot: string, m: any) => {
    if (m && m.status && !seen.has(m)) { seen.add(m); out.push({ game, slot, m }); }
  };
  for (const slot of ["duo", "soloChild", "soloParent"]) {
    for (const [game, all] of [["card", cardMatches], ["naval", navalMatches], ["kart", kartMatches]] as any[]) {
      push(game, slot, all[slot]);
      // Cópias com perfis separados guardam as partidas por perfil.
      for (const b of Object.values(all)) if (b && typeof b === "object") push(game, slot, (b as any)[slot]);
    }
  }
  return out;
}
const tvMatchActive = (m: any) => m && ["waiting", "placing", "playing", "countdown", "racing"].includes(m.status);
const tvMatchAt = (m: any) => Date.parse(m?.updatedAt || 0) || 0;
function tvLastActivity(room: any): number {
  let last = Math.max(room?.lastActionAt || 0, room?.createdAt || 0);
  for (const v of Object.values(room?.joinedAt || {})) last = Math.max(last, Number(v) || 0);
  const slot = room?.soloRole ? (room.soloRole === "child" ? "soloChild" : "soloParent") : "duo";
  for (const x of tvAllMatches()) if (x.slot === slot && tvMatchActive(x.m)) last = Math.max(last, tvMatchAt(x.m));
  return last;
}
function tvEndMatches(slots?: string[]) {
  let changed = false;
  for (const { game, slot, m } of tvAllMatches()) {
    if (slots && !slots.includes(slot)) continue;
    if (!tvMatchActive(m)) continue;
    m.status = "finished"; m.winner = m.winner || null;
    if (game === "kart") m.finishedAt = Date.now();
    m.updatedAt = new Date().toISOString(); m.version = (m.version || 0) + 1;
    changed = true;
  }
  if (changed) { try { cgSave(); } catch {} try { bnSave(); } catch {} try { krSave(); } catch {} }
  return changed;
}
function tvClearRoom(room: any, endMatches = false) {
  if (endMatches) tvEndMatches();
  room.joined = { child: false, parent: false };
  room.joinedAt = {}; room.soloRole = null; room.waitingRole = null;
  room.lastActionAt = Date.now(); room.createdAt = Date.now();
  tvSave();
}
function tvExpireRoom(room: any) {
  if (!room) return false;
  const held = room.joined?.child || room.joined?.parent || room.soloRole || room.waitingRole;
  if (!held) return false;
  if (Date.now() - tvLastActivity(room) <= TV_IDLE_MS) return false;
  tvClearRoom(room, true);
  return true;
}
function tvRecentConflict(role: string, solo: boolean): any[] {
  const now = Date.now();
  return tvAllMatches().filter(({ slot, m }) => {
    if (!tvMatchActive(m) || now - tvMatchAt(m) > 45 * 1000) return false;
    if (solo) return slot === "duo" || (slot !== "duo" && m.humanRole && m.humanRole !== role);
    return slot !== "duo" && m.humanRole && m.humanRole !== role;
  });
}

// Conexão contínua da televisão (20/12/2026): em vez de a TV
// consultar de tempos em tempos e o kart pular de quadro em quadro, o
// servidor empurra o estado público a cada sincronização dos
// celulares. Sem carta nem navio escondido, como na consulta.
const tvStreams = new Map<string, Set<any>>();
function tvBroadcast() {
  for (const [code, set] of tvStreams) {
    const room = tvRooms.get(code);
    if (!room || !set.size) continue;
    const msg = "data: " + JSON.stringify(tvPublicState(room)) + "\n\n";
    for (const ctl of [...set]) {
      try { ctl.enqueue(new TextEncoder().encode(msg)); }
      catch { set.delete(ctl); }
    }
  }
}
function tvPublicState(room: any): any {
  tvExpireRoom(room);
  const slot = room.soloRole ? (room.soloRole === "child" ? "soloChild" : "soloParent") : "duo";
  krExpireStale();
  let kart = kartMatches[slot];
  if (kart && kart.status === "finished" && kart.finishedAt && Date.now() - kart.finishedAt > 2 * 60 * 1000) kart = null;
  const naval = navalMatches[slot];
  const card = cardMatches[slot];
  return {
    code: room.code, joined: room.joined, soloRole: room.soloRole || null,
    waitingRole: room.waitingRole || null, lastActionAt: room.lastActionAt || null, childName: state.childName || "Exploradora",
    soundOn: state.soundOn !== false, voiceEnabled: state.voiceEnabled !== false,
    serverNow: Date.now(),
    kart: kart ? { id: kart.id, updatedAt: kart.updatedAt, mode: kart.mode, humanRole: kart.humanRole || null, status: kart.status, track: kart.track, level: krValidLevel(kart.level), cc: krValidCc(kart.cc), startAt: kart.startAt,
      winner: kart.winner, racers: kart.racers, bananas: kart.bananas || [], lastEvent: kart.lastEvent } : null,
    naval: naval ? { id: naval.id, updatedAt: naval.updatedAt, mode: naval.mode, humanRole: naval.humanRole || null, status: naval.status, turn: naval.turn, winner: naval.winner,
      lastAction: naval.lastAction,
      shotsChild: naval.shots.child, shotsParent: naval.shots.parent,
      sunkChild: naval.boards.child.ships.filter((sh: any) => sh.hits.length === sh.size).map((sh: any) => sh.size),
      sunkParent: naval.boards.parent.ships.filter((sh: any) => sh.hits.length === sh.size).map((sh: any) => sh.size) } : null,
    card: card ? { id: card.id, updatedAt: card.updatedAt, mode: card.mode, humanRole: card.humanRole || null, status: card.status, turn: card.turn, winner: card.winner,
      top: cgTop(card), currentColor: card.currentColor, deckCount: card.deck.length,
      countChild: card.hands.child.length, countParent: card.hands.parent.length,
      saidLast: card.saidLast, lastAction: card.lastAction } : null,
  };
}

// ---------- Servidor ----------
const server = Bun.serve({
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;
    const role = readSession(req);
    const parentPanel = role === "parent" || readSession(req, "painel") === "parent";
    const secure = req.headers.get("x-forwarded-proto") === "https" || url.protocol === "https:";
    const cookieAttrs = `HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 3600}${secure ? "; Secure" : ""}`;

    // Na primeira visita da semana nova, as tarefinhas de rotina voltam.
    rolloverRoutineWeek();
    applyUnlockSchedule();

    if (path === "/health") return json({ ok: true, configured: Boolean(SESSION_SECRET && storedHash("child") && storedHash("parent")), versao: "foto-obrigatoria-dia-novo-20261231", semanaRotina: state.routineWeek, rotinaHoje: state.routineDate });
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain", ...SECURITY_HEADERS } });
    if (path === "/" || path === "/index.html") {
      return new Response(Bun.file(INDEX_FILE), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS } });
    }
    const PUBLIC_FILES: Record<string, string> = {
      "/favicon.ico": "image/png",
      "/favicon.png": "image/png",
      "/apple-touch-icon.png": "image/png",
      "/icon-192.png": "image/png",
      "/icon-512.png": "image/png",
      "/manifest.webmanifest": "application/manifest+json",
      "/sw.js": "text/javascript; charset=utf-8",
      "/coruja-exploradora.webp": "image/webp",
      "/avatar3d.js": "text/javascript; charset=utf-8",
      "/kart3d.js": "text/javascript; charset=utf-8",
      "/naval3d.js": "text/javascript; charset=utf-8",
      "/tv-qr.png": "image/png",
      "/vendor/three.module.js": "text/javascript; charset=utf-8",
      "/vendor/three.core.js": "text/javascript; charset=utf-8",
    };
    if (path in PUBLIC_FILES) {
      const fileName = path === "/favicon.ico" ? "favicon.png" : path.slice(1);
      const file = join(import.meta.dir, "public", fileName);
      if (!existsSync(file)) return err("Não encontrado.", 404);
      return new Response(Bun.file(file), {
        headers: { "Content-Type": PUBLIC_FILES[path], "Cache-Control": path.endsWith(".js") ? "no-store" : "public, max-age=86400", ...SECURITY_HEADERS },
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
      if (!/^(en|pt|es)\/(day([1-9]|1[0-9]|2[0-8])|extra)-[a-z-]+\.mp3$/.test(name)) return err("Não encontrado.", 404);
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
      if (body.panelOnly === true && wanted === "parent") {
        if (!role) return err("Entre primeiro com o código da criança ou do pai/mãe.", 401);
        return json({ ok: true, role, parentPanel: true }, 200, { "Set-Cookie": `painel=${encodeURIComponent(makeSession("parent", 2))}; ${cookieAttrs}` });
      }
      const headers = new Headers();
      headers.append("Set-Cookie", `sessao=${encodeURIComponent(makeSession(wanted))}; ${cookieAttrs}`);
      headers.append("Set-Cookie", wanted === "parent" ? `painel=${encodeURIComponent(makeSession("parent", 2))}; ${cookieAttrs}` : `painel=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`);
      return json({ ok: true, role: wanted, parentPanel: wanted === "parent" }, 200, headers);
    }
    if (path === "/api/panel-logout" && method === "POST") {
      return json({ ok: true, role }, 200, { "Set-Cookie": `painel=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}` });
    }
    if (path === "/api/logout" && method === "POST") {
      const headers = new Headers();
      headers.append("Set-Cookie", `sessao=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`);
      headers.append("Set-Cookie", `painel=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`);
      return json({ ok: true }, 200, headers);
    }
    if (path === "/api/tv/create" && method === "POST") {
      for (const [k, r] of tvRooms) if (Date.now() - r.createdAt > 6 * 3600 * 1000) tvRooms.delete(k);
      // Televisao que recarregou volta com o mesmo codigo guardado:
      // os celulares continuam na sala, sem digitar codigo novo.
      const wanted = tvNorm(body && body.code);
      if (wanted && tvRooms.has(wanted)) {
        const room = tvRooms.get(wanted); tvExpireRoom(room);
        room.lastActionAt = Date.now(); room.directAt = Date.now(); tvSave(); tvBroadcast();
        return json({ code: wanted, reused: true });
      }
      const code = wanted && wanted.length === 4 ? wanted : tvNewCode();
      tvRooms.set(code, { code, createdAt: Date.now(), lastActionAt: Date.now(), directAt: Date.now(), joinedAt: {}, joined: { child: false, parent: false }, soloRole: null, waitingRole: null }); tvSave();
      return json({ code });
    }
    if (path === "/api/tv/state" && method === "GET") {
      const room = tvRooms.get(tvNorm(url.searchParams.get("code")));
      if (!room) return err("Sala não encontrada. Confira o código da televisão.", 404);
      return json(tvPublicState(room));
    }
    if (path === "/api/tv/stream" && method === "GET") {
      const room = tvRooms.get(tvNorm(url.searchParams.get("code")));
      if (!room) return err("Sala não encontrada. Confira o código da televisão.", 404);
      let ctlRef: any = null, beat: any = null;
      const stream = new ReadableStream({
        start(ctl) {
          ctlRef = ctl;
          if (!tvStreams.has(room.code)) tvStreams.set(room.code, new Set());
          tvStreams.get(room.code)!.add(ctl);
          ctl.enqueue(new TextEncoder().encode("data: " + JSON.stringify(tvPublicState(room)) + "\n\n"));
          beat = setInterval(() => {
            try { ctl.enqueue(new TextEncoder().encode(": vivo\n\n")); }
            catch { clearInterval(beat); }
          }, 15000);
        },
        cancel() {
          if (beat) clearInterval(beat);
          tvStreams.get(room.code)?.delete(ctlRef);
        },
      });
      return new Response(stream, { headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store", "Connection": "keep-alive",
        "X-Accel-Buffering": "no", ...SECURITY_HEADERS } });
    }
        if (path === "/api/tv/reset" && method === "POST") {
      const room = tvRooms.get(tvNorm(body.code));
      if (!room) return err("Sala não encontrada. Confira o código da televisão.", 404);
      tvClearRoom(room, true); tvBroadcast();
      return json({ ok: true, code: room.code, joined: room.joined });
    }
    if (!role) return err("Faça login para continuar.", 401);
    if (path === "/api/tv/join" && method === "POST") {
      // Jogar direto na TV (23/12/2026): sem digitar codigo, entra na
      // sala da televisao aberta mais recente desta familia/copia.
      // Codigo continua como reserva manual.
      let room = tvRooms.get(tvNorm(body.code));
      if (!room && body.direct) {
        const abertas = [...tvRooms.values()].filter((r: any) => Date.now() - (r.directAt || r.createdAt || 0) < 6 * 3600 * 1000)
          .sort((a: any, b: any) => (b.directAt || b.createdAt || 0) - (a.directAt || a.createdAt || 0));
        room = abertas[0] || null;
        if (!room) return err("Abra a televisão no navegador primeiro e toque de novo 📺", 404);
      }
      if (!room) return err("Código errado. Confira o código na televisão e tente de novo.", 404);
      tvExpireRoom(room);
      const tvRole = role === "parent" ? "parent" : "child";
      const solo = Boolean(body.solo);
      const force = Boolean(body.force);
      const conflict = tvRecentConflict(tvRole, solo);
      if (conflict.length && !force) {
        return json({ ok: false, conflict: true, code: room.code, joined: room.joined,
          message: "Tem uma partida em andamento na televisão. O que você quer fazer?" });
      }
      if (conflict.length && force) {
        // Encerrar e jogar do seu jeito: só encerra a partida que
        // segurava a sala, sem mexer em placar nem progresso.
        tvEndMatches([...new Set(conflict.map((c: any) => c.slot))]);
        room.waitingRole = null;
      }
      // Partida antiga/aberta sem ação recente não segura ninguém.
      if (solo) {
        const stale = tvAllMatches().filter(({ slot, m }) => tvMatchActive(m) &&
          (slot === "duo" || (m.humanRole && m.humanRole !== tvRole)) &&
          Date.now() - tvMatchAt(m) > 45 * 1000);
        if (stale.length) tvEndMatches([...new Set(stale.map((c: any) => c.slot))]);
        room.soloRole = tvRole; room.waitingRole = null;
      } else {
        room.soloRole = null; room.waitingRole = null;
      }
      room.joined[tvRole] = true;
      room.joinedAt = { ...(room.joinedAt || {}), [tvRole]: Date.now() };
      room.lastActionAt = Date.now(); room.createdAt = Date.now();
      tvSave(); tvBroadcast();
      return json({ ok: true, code: room.code, joined: room.joined, solo: room.soloRole === tvRole, waiting: false });
    }
    if (path === "/api/tv/end" && method === "POST") {
      const room = tvRooms.get(tvNorm(body.code));
      if (!room) return err("Sala não encontrada. Confira o código da televisão.", 404);
      tvClearRoom(room, true); tvBroadcast();
      return json({ ok: true, code: room.code, joined: room.joined });
    }
    if (path === "/api/tv/leave" && method === "POST") {
      const room = tvRooms.get(tvNorm(body.code));
      if (room) {
        const tvRole = role === "parent" ? "parent" : "child";
        room.joined[tvRole] = false;
        if (room.joinedAt) delete room.joinedAt[tvRole];
        if (room.soloRole === tvRole) room.soloRole = null;
        if (room.waitingRole === tvRole) room.waitingRole = null;
        room.lastActionAt = Date.now(); tvSave(); tvBroadcast();
      }
      return json({ ok: true });
    }
    if (path === "/api/me" && method === "GET") return json({ role, parentPanel });
    if (path === "/api/state" && method === "GET") return json({ role, parentPanel, state });
    // Perfil bloqueado ao fim da Semana 4: criança só lê o estado e sai.
    if (state.blocked && !parentPanel && method !== "GET" && path !== "/api/logout")
      return err("As aventuras deste mês acabaram. Peça pro Papai e Mamãe liberar novas aventuras!", 403);


    // Pesquisa segura para a missão: só dentro do aplicativo, com
    // histórico para o painel e interruptor do pai/mãe.
    if (path === "/api/search/log" && method === "POST") {
      if (state.searchEnabled === false) return err("A pesquisa está desligada no painel do pai/mãe.", 403);
      const q = String(body.q || "").trim().slice(0, 80);
      if (q.length < 2) return err("Escreva o que você quer saber.");
      if (!Array.isArray(state.searchLog)) state.searchLog = [];
      state.searchLog.unshift({ q, at: new Date().toISOString(), blocked: false, results: 0, google: true });
      state.searchLog = state.searchLog.slice(0, 100);
      save();
      return json({ ok: true });
    }
    if (path === "/api/search" && method === "POST") {
      if (state.searchEnabled === false) return err("A pesquisa está desligada no painel do pai/mãe.", 403);
      const q = String(body.q || "").trim().slice(0, 80);
      const found = await safeSearch(q);
      if (!Array.isArray(state.searchLog)) state.searchLog = [];
      state.searchLog.unshift({ q, at: new Date().toISOString(), blocked: Boolean(found.blocked), results: (found.results || []).length });
      state.searchLog = state.searchLog.slice(0, 100);
      save();
      return json({ ok:true, blocked:found.blocked, message:found.message, results:found.results, state });
    }

    // --- Última Carta!: com o Papai ou sozinha contra a corujinha ---
    if (path.startsWith("/api/game")) {
      cgSeen[role] = Date.now();
      const device = String(req.headers.get("x-cg-device") || "").slice(0, 80);
      if (path === "/api/game" && method === "GET") return json(cgView(role, device));
      if (method !== "POST") return err("Não encontrado.", 404);
      if (path === "/api/game/start") {
        const mode = body.mode === "solo" ? "solo" : "duo";
        const slot = cgSlotOf(mode, role);
        const existing = cardMatches[slot];
        if (cgActive(existing)) return json(cgView(role, device, existing.id));
        const m = cgNewMatch(role, mode === "solo" ? "playing" : "waiting", role, mode);
        cardMatches[slot] = m;
        cgClaimSeat(m, role, device);
        if (mode === "solo") cgDeal(m);
        cgSave();
        return json(cgView(role, device, m.id));
      }
      const found = body.matchId ? cgFind(String(body.matchId)) : cgCurrent(role);
      const m = found ? found.m : null;
      if (m && m.mode !== "solo" && cgActive(m) && cgSeatConflict(m, role, device))
        return err(role === "parent"
          ? "Os dois celulares estão logados como pai. Num deles, saia e entre com o código da exploradora."
          : "Os dois celulares estão logados como exploradora. Num deles, saia e entre como pai, pelo painel.", 409);
      if (m && m.mode === "solo" && m.humanRole !== role)
        return err("Esta partida sozinha é do outro jogador.", 409);
      if (path === "/api/game/join") {
        const duo = cardMatches.duo;
        if (!duo || duo.status !== "waiting") return err("Não há partida esperando.", 409);
        if (duo.startedBy === role) return err("Esperando o outro jogador entrar.", 409);
        cgClaimSeat(duo, role, device);
        cgDeal(duo);
        cgTouch(duo);
        return json(cgView(role, device, duo.id));
      }
      if (path === "/api/game/rematch") {
        if (!m || m.status !== "finished") return err("A partida ainda não terminou.", 409);
        const mode = m.mode || "duo";
        const slot = cgSlotOf(mode, role);
        const current = cardMatches[slot];
        if (current && current.status === "playing" && current.rematchOf === m.id)
          return json(cgView(role, device, current.id));
        const firstTurn = mode === "solo" ? role : (m.winner ? cgOther(m.winner) : cgOther(role));
        const next = cgNewMatch(role, mode === "solo" ? "playing" : "waiting", firstTurn, mode);
        next.rematchOf = m.id;
        m.rematchId = next.id;
        cardMatches[slot] = next;
        if (m.seats) next.seats = { ...m.seats };
        cgClaimSeat(next, role, device);
        if (mode === "solo") cgDeal(next);
        cgSave();
        return json(cgView(role, device, next.id));
      }
      if (path === "/api/game/quit" && m && (m.status === "waiting" || m.status === "playing")) {
        m.lastAction = { type: "quit", actor: role };
        cgFinish(m, null, "quit");
        cgTouch(m);
        return json(cgView(role, device, m.id));
      }
      if (!m || m.status !== "playing") return err("Não há partida acontecendo agora.", 409);
      const done = () => { cgCpuSchedule(m); return json(cgView(role, device, m.id)); };
      if (path === "/api/game/play") {
        if (m.turn !== role) return err("Ainda não é a sua vez.", 409);
        const card = m.hands[role].find((c: any) => c.id === String(body.cardId || ""));
        if (!card) return err("Esta carta não está na sua mão.", 409);
        if (m.pendingDraw && m.pendingDraw.cardId !== card.id)
          return err("Você comprou uma carta: jogue ela ou passe a vez.", 409);
        if (!cgPlayable(m, card)) return err("Esta carta não combina com a carta do meio.", 409);
        let chosen = card.color;
        if (card.kind === "wild" || card.kind === "wild4") {
          chosen = String(body.chosenColor || "");
          if (!CG_COLORS.includes(chosen)) return err("Escolha a nova cor.", 400);
        }
        cgApplyPlay(m, role, card, chosen);
        return done();
      }
      if (path === "/api/game/draw") {
        if (m.turn !== role) return err("Ainda não é a sua vez.", 409);
        if (m.pendingDraw) return err("Você já comprou: jogue a carta comprada ou passe a vez.", 409);
        const drawn = cgDrawCards(m, role, 1);
        if (!drawn.length) {
          m.lastAction = { type: "pass", actor: role };
          m.turn = cgOther(role);
        } else if (cgPlayable(m, drawn[0])) {
          m.pendingDraw = { player: role, cardId: drawn[0].id };
          m.lastAction = { type: "draw-playable", actor: role };
        } else {
          m.lastAction = { type: "draw", actor: role };
          m.turn = cgOther(role);
        }
        cgTouch(m);
        return done();
      }
      if (path === "/api/game/pass") {
        if (m.turn !== role || !m.pendingDraw || m.pendingDraw.player !== role)
          return err("Você só passa a vez depois de comprar uma carta.", 409);
        m.pendingDraw = null;
        m.lastAction = { type: "pass", actor: role };
        m.turn = cgOther(role);
        cgTouch(m);
        return done();
      }
      if (path === "/api/game/shout") {
        if (m.hands[role].length !== 1) return err("Você ainda tem mais de uma carta.", 409);
        m.saidLast[role] = true;
        m.lastAction = { type: "shout", actor: role };
        cgTouch(m);
        return done();
      }
      if (path === "/api/game/catch") {
        const other = cgOther(role);
        if (m.hands[other].length !== 1 || m.saidLast[other])
          return err("Ninguém esqueceu de gritar agora.", 409);
        if (!m.lastCardSince[other] || Date.now() - m.lastCardSince[other] < CG_GRACE_MS)
          return err("Espera um pouquinho: ainda dá tempo de gritar!", 409);
        cgDrawCards(m, other, 2);
        m.lastAction = { type: "catch", actor: role, drew: 2 };
        cgTouch(m);
        return done();
      }
      return err("Não encontrado.", 404);
    }

    // --- Batalha Naval: com o Papai ou sozinha contra a capitã corujinha ---
    if (path.startsWith("/api/naval")) {
      cgSeen[role] = Date.now();
      const device = String(req.headers.get("x-cg-device") || "").slice(0, 80);
      if (path === "/api/naval" && method === "GET") return json(bnView(role, device));
      if (method !== "POST") return err("Não encontrado.", 404);
      if (path === "/api/naval/start") {
        const mode = body.mode === "solo" ? "solo" : "duo";
        const slot = cgSlotOf(mode, role);
        const existing = navalMatches[slot];
        if (bnActive(existing)) return json(bnView(role, device, existing.id));
        const m = bnNewMatch(role, mode === "solo" ? "placing" : "waiting", mode);
        navalMatches[slot] = m;
        cgClaimSeat(m, role, device);
        if (mode === "solo") {
          bnAutoPlace(m, bnOther(role));
          m.boards[bnOther(role)].ready = true;
          m.lastAction = { type: "placing", actor: role };
        }
        bnSave();
        return json(bnView(role, device, m.id));
      }
      const found = body.matchId ? bnFind(String(body.matchId)) : bnCurrent(role);
      const m = found ? found.m : null;
      if (m && m.mode !== "solo" && bnActive(m) && cgSeatConflict(m, role, device))
        return err(role === "parent"
          ? "Os dois celulares estão logados como pai. Num deles, saia e entre com o código da exploradora."
          : "Os dois celulares estão logados como exploradora. Num deles, saia e entre como pai, pelo painel.", 409);
      if (m && m.mode === "solo" && m.humanRole !== role)
        return err("Esta batalha sozinha é do outro jogador.", 409);
      if (path === "/api/naval/join") {
        const duo = navalMatches.duo;
        if (!duo || duo.status !== "waiting") return err("Não há partida esperando.", 409);
        if (duo.startedBy === role) return err("Esperando o outro jogador entrar.", 409);
        cgClaimSeat(duo, role, device);
        duo.status = "placing";
        duo.lastAction = { type: "placing", actor: role };
        bnTouch(duo);
        return json(bnView(role, device, duo.id));
      }
      if (path === "/api/naval/rematch") {
        if (!m || m.status !== "finished") return err("A partida ainda não terminou.", 409);
        const mode = m.mode || "duo";
        const slot = cgSlotOf(mode, role);
        const current = navalMatches[slot];
        if (current && ["placing", "playing"].includes(current.status) && current.rematchOf === m.id)
          return json(bnView(role, device, current.id));
        const next = bnNewMatch(role, "placing", mode);
        next.turn = mode === "solo" ? role : (m.winner ? bnOther(m.winner) : bnOther(role));
        next.rematchOf = m.id;
        m.rematchId = next.id;
        navalMatches[slot] = next;
        if (m.seats) next.seats = { ...m.seats };
        cgClaimSeat(next, role, device);
        if (mode === "solo") {
          bnAutoPlace(next, bnOther(role));
          next.boards[bnOther(role)].ready = true;
        }
        next.lastAction = { type: "placing", actor: role };
        bnSave();
        return json(bnView(role, device, next.id));
      }
      if (path === "/api/naval/quit") {
        if (!m || !bnActive(m)) return err("Não há partida acontecendo agora.", 409);
        m.lastAction = { type: "quit", actor: role };
        bnFinish(m, null, "quit");
        bnTouch(m);
        return json(bnView(role, device, m.id));
      }
      if (!m || (m.status !== "placing" && m.status !== "playing"))
        return err("Não há partida acontecendo agora.", 409);
      if (["/api/naval/place", "/api/naval/auto", "/api/naval/undo", "/api/naval/clear", "/api/naval/ready"].includes(path)) {
        if (m.status !== "placing") return err("Os navios já estão no mar. Agora é hora de atirar!", 409);
        const board = m.boards[role];
        if (board.ready) return err("Você já está pronto! Esperando o outro capitão ficar pronto.", 409);
        if (path === "/api/naval/place") {
          if (board.ships.length >= BN_SHIPS.length)
            return err("Todos os seus navios já estão no mar. Toque em Começar a batalha!", 409);
          const size = BN_SHIPS[board.ships.length];
          const dir = body.dir === "v" ? "v" : "h";
          const cells = bnCells(Math.floor(Number(body.cell)), size, dir);
          if (!cells)
            return err("Ops! Esse navio não cabe aí, ele sai do mar. Escolha uma casinha mais para dentro ou gire o navio. 🦉", 409);
          const bad = bnPlaceError(m, role, cells);
          if (bad) return err(bad, 409);
          board.ships.push({ id: "n" + board.ships.length, size, cells, hits: [] });
          m.lastAction = { type: "placed", actor: role, size };
        } else if (path === "/api/naval/auto") {
          if (!bnAutoPlace(m, role)) return err("Não coube. Toque em recomeçar e tente de novo.", 409);
          m.lastAction = { type: "placed-auto", actor: role };
        } else if (path === "/api/naval/undo") {
          if (!board.ships.length) return err("Ainda não há navio para tirar do mar.", 409);
          board.ships.pop();
          m.lastAction = { type: "placed", actor: role };
        } else if (path === "/api/naval/clear") {
          board.ships = [];
          m.lastAction = { type: "placed", actor: role };
        } else if (path === "/api/naval/ready") {
          if (board.ships.length < BN_SHIPS.length)
            return err("Faltam navios no seu mar. Coloque os 4 navios antes de começar.", 409);
          board.ready = true;
          if (m.boards.child.ready && m.boards.parent.ready) {
            m.status = "playing";
            m.lastAction = { type: "start", actor: m.turn };
          } else {
            m.lastAction = { type: "ready", actor: role };
          }
        }
        bnTouch(m);
        bnCpuSchedule(m);
        return json(bnView(role, device, m.id));
      }
      if (path === "/api/naval/shoot") {
        if (m.status !== "playing") return err("A batalha ainda não começou. Posicione os navios primeiro!", 409);
        if (m.turn !== role) return err("Ainda não é a sua vez de atirar.", 409);
        const cell = Math.floor(Number(body.cell));
        if (!Number.isInteger(cell) || cell < 0 || cell >= BN_SIZE * BN_SIZE)
          return err("Escolha uma casinha do mar para atirar.", 400);
        if (m.shots[role].some((sh: any) => sh.cell === cell))
          return err("Você já atirou nessa casinha! Escolha outra, sem perder a vez. 🦉", 409);
        bnApplyShot(m, role, cell);
        bnCpuSchedule(m);
        return json(bnView(role, device, m.id));
      }
      return err("Não encontrado.", 404);
    }

    // --- Corrida da Corujinha: kart pai e filha + modo sozinha ---
    if (path.startsWith("/api/kart")) {
      cgSeen[role] = Date.now();
      const device = String(req.headers.get("x-cg-device") || "").slice(0, 80);
      if (path === "/api/kart" && method === "GET") return json(krView(role, device, "", req.headers.get("x-kr-entry") === "1"));
      if (method !== "POST") return err("Não encontrado.", 404);
      const found = body.matchId ? krFind(String(body.matchId)) : krCurrent(role);
      const m = found ? found.m : null;
      if (m && m.mode === "duo" && krActive(m) && cgSeatConflict(m, role, device))
        return err(role === "parent"
          ? "Os dois celulares estão logados como pai. Num deles, saia e entre com o código da exploradora."
          : "Os dois celulares estão logados como exploradora. Num deles, saia e entre como pai, pelo painel.", 409);
      if (path === "/api/kart/parent-avatar" && method === "POST") {
        if (!parentPanel) return err("Só o pai ou a mãe monta o próprio avatar.", 403);
        const a = body.parentAvatar || {};
        const pick = (v: any, list: string[], dflt: string) => list.includes(String(v)) ? String(v) : dflt;
        (state as any).parentAvatar = {
          skin: Math.max(0, Math.min(4, Math.floor(Number(a.skin ?? 1)))),
          hair: pick(a.hair, ["curto", "solto", "cacheado", "coque"], "curto"),
          hairColor: pick(a.hairColor, ["castanho", "preto", "loiro", "ruivo"], "castanho"),
          beard: !!a.beard,
          outfitColor: pick(a.outfitColor, ["azul", "menta", "coral", "roxo", "dourado", "rosa"], "azul"),
          accessory: pick(a.accessory, ["", "bone", "oculos", "chapeu"], ""),
          made: true,
        };
        save();
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      if (path === "/api/kart/start") {
        const mode = body.mode === "solo" ? "solo" : "duo";
        krSaveChoice(role, body);
        const slot = krSlotOf(mode, role);
        const existing = kartMatches[slot];
        if (krActive(existing)) { existing.racers.forEach((r: any) => { if (!r.cpu) krApplyCharacter(r); }); krTouch(existing); tvBroadcast(); return json(krView(role, device, existing.id)); }
        // Sozinha larga na hora (contagem); pai e filha espera o outro entrar.
        kartMatches[slot] = krNewMatch(mode, role, mode === "solo" ? "countdown" : "waiting", body.track);
        cgClaimSeat(kartMatches[slot], role, device);
        krSave();
        return json(krView(role, device, kartMatches[slot].id));
      }
      if (path === "/api/kart/choice") {
        krSaveChoice(role, body);
        if (m && (m.status === "waiting" || m.status === "countdown")) {
          const racer = m.racers.find((r: any) => r.id === role);
          if (racer) krApplyCharacter(racer);
          if (m.startedBy === role && KR_TRACKS.includes(body.track)) m.track = body.track;
          if (m.startedBy === role && body.level) m.level = krValidLevel(body.level);
          if (m.startedBy === role && body.cc) m.cc = krValidCc(body.cc);
          krTouch(m);
        }
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      if (!m) return err("Não há corrida acontecendo agora.", 409);
      if (path === "/api/kart/join") {
        if (m.mode !== "duo" || m.status !== "waiting") return err("Não há corrida esperando.", 409);
        if (m.startedBy === role) return err("Esperando o outro piloto entrar.", 409);
        krSaveChoice(role, body);
        m.racers.forEach((r: any) => { if (!r.cpu) krApplyCharacter(r); });
        if (m.racers[0].character === m.racers[1].character && m.racers[0].character !== "eu")
          m.racers[1].color = m.racers[1].color === "#7c4dff" ? "#ffc531" : "#7c4dff";
        cgClaimSeat(m, role, device);
        m.status = "countdown";
        m.startAt = Date.now() + 6500; // largada juntos: tempo do outro aparelho entrar na contagem
        m.lastEvent = { type: "countdown", actor: role, at: Date.now() };
        krTouch(m);
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      if (path === "/api/kart/rematch") {
        if (krActive(m) && m.rematchOf) { tvBroadcast(); return json(krView(role, device, m ? m.id : "")); }
        if (m.status !== "finished") return err("A corrida ainda não terminou.", 409);
        if (m.mode === "solo" && m.humanRole !== role) return err("Esta corrida é do outro piloto.", 409);
        krSaveChoice(role, body);
        const next = krNewMatch(m.mode, role, m.mode === "solo" ? "countdown" : "waiting", body.track || m.track); // revanche a dois espera o outro entrar, largam juntos
        next.rematchOf = m.id;
        m.rematchId = next.id;
        if (m.seats) next.seats = { ...m.seats };
        kartMatches[found.slot] = next;
        cgClaimSeat(next, role, device);
        krSave();
        tvBroadcast();
        return json(krView(role, device, next.id));
      }
      if (path === "/api/kart/quit") {
        if (!krActive(m)) return err("Não há corrida acontecendo agora.", 409);
        if (m.mode === "solo" && m.humanRole !== role) return err("Esta corrida é do outro piloto.", 409);
        m.lastEvent = { type: "quit", actor: role, at: Date.now() };
        krFinish(m, null, "quit");
        krTouch(m);
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      if (!krActive(m)) return err("Não há corrida acontecendo agora.", 409);
      const me = m.racers.find((r: any) => r.id === role);
      if (!me) return err("Você não está nesta corrida.", 409);
      if (m.mode === "solo" && m.humanRole !== role) return err("Esta corrida é do outro piloto.", 409);
      if (path === "/api/kart/pickup") {
        if (m.status !== "racing") return err("A corrida ainda não largou.", 409);
        if (me.item || (me.nextPickupAt || 0) > Date.now()) { tvBroadcast(); return json(krView(role, device, m ? m.id : "")); }
        me.nextPickupAt = Date.now() + 10000; // caixinha nao entrega item toda hora
        me.item = krPickItem(m, me);
        me.guard = (me.item === "banana" || me.item === "casquinha") ? 3 : 0;
        m.lastEvent = { type: "pickup", actor: role, item: me.item, at: Date.now() };
        krTouch(m);
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      if (path === "/api/kart/use") {
        if (m.status !== "racing") return err("A corrida ainda não largou.", 409);
        const item = me.item;
        if (!item || !KR_ITEMS.includes(item)) return err("Você ainda não pegou um item. Passe por cima de uma caixinha! 🎁", 409);
        if ((item === "banana" || item === "casquinha") && (me.guard || 0) > 1) me.guard -= 1;
        else { me.item = null; me.guard = 0; }
        const now = Date.now();
        // Direção escolhida nos botões ⬆️ tacar / ⬇️ soltar. Sem direção
        // (aparelho antigo), vale o jeito de antes: banana atrás,
        // casquinha para frente.
        const dir = body.dir === "back" || body.dir === "front" ? body.dir
          : item === "banana" ? "back" : "front";
        const others = m.racers.filter((r: any) => r.id !== role && !r.finishedAt);
        if (item === "turbo") {
          me.turboUntil = now + 2200;
          m.lastEvent = { type: "turbo", actor: role, at: now };
        } else if (item === "estrela") {
          me.starUntil = now + 6000;
          m.lastEvent = { type: "estrela", actor: role, at: now };
        } else if (item === "banana") {
          while (m.bananas.filter((b: any) => !b.used).length >= 6) { const old = m.bananas.find((b: any) => !b.used); if (!old) break; old.used = true; }
          m.bananas.push({ id: "b" + now.toString(36) + randomBytes(2).toString("hex"), progress: dir === "front" ? Math.min(KR_TOTAL, me.progress + 38) : Math.max(0, me.progress - 8), x: me.x, by: role, used: false, armAt: now + 2500 });
          m.lastEvent = { type: "banana", actor: role, dir, at: now };
        } else if (item === "casquinha") {
          const ahead = dir === "back"
            ? others.filter((r: any) => r.progress < me.progress - 4)
              .sort((a: any, b: any) => b.progress - a.progress)[0]
            : others.filter((r: any) => r.progress > me.progress + 4)
              .sort((a: any, b: any) => a.progress - b.progress)[0];
          if (!ahead) {
            m.lastEvent = { type: "casquinha-miss", actor: role, dir, at: now };
          } else if (ahead.starUntil > now || (ahead.invulnUntil || 0) > now || krGuardBlock(ahead)) {
            m.lastEvent = { type: "protected", actor: role, target: ahead.id, dir, at: now };
          } else {
            const delay = Math.min(2500, Math.max(500, Math.abs(ahead.progress - me.progress) / 30 * 1000));
            ahead.spinUntil = now + delay + 900;
            ahead.spinFrom = now + delay;
            ahead.invulnUntil = now + delay + 3400;
            m.lastEvent = { type: "casquinha", actor: role, target: ahead.id, dir, at: now };
          }
        } else if (item === "raio") {
          let hitAny = false;
          for (const r of others) {
            if (r.starUntil > now || (r.invulnUntil || 0) > now) continue;
            if (krGuardBlock(r)) continue;
            r.slowUntil = now + 1800;
            r.invulnUntil = now + 4800;
            hitAny = true;
          }
          m.lastEvent = { type: hitAny ? "raio" : "protected", actor: role, at: now };
        }
        krTouch(m);
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      if (path === "/api/kart/state") {
        const now = Date.now();
        if (m.status === "countdown" && m.startAt && now >= m.startAt) {
          m.status = "racing";
          m.lastEvent = { type: "go", actor: m.startedBy, at: now };
        }
        if (m.status === "racing") {
          const prev = me.progress;
          let progress = Math.min(KR_TOTAL, Math.max(-20, Number(body.progress) || 0));
          // Sanidade: o kart não teleporta. Queda de conexão pausa o
          // aparelho, então não existe salto grande legítimo.
          const dt = me.lastAt ? Math.min(5, (now - me.lastAt) / 1000) : 1;
          progress = Math.min(progress, prev + 25 + dt * 48);
          progress = Math.max(prev, progress);
          const seq = Number(body.seq) || 0;
          if (seq && me.seq && seq < me.seq) { tvBroadcast(); return json(krView(role, device, m ? m.id : "")); }
          if (seq) me.seq = seq;
          me.sampleT = Number(body.t) || now;
          me.progress = progress;
          me.x = Math.min(1.7, Math.max(-1.7, Number(body.x) || 0));
          me.speed = Math.min(45, Math.max(0, Number(body.speed) || 0));
          me.steer = Math.min(1, Math.max(-1, Number(body.steer) || 0));
          me.drifting = Boolean(body.drifting);
          me.slip = Math.min(1, Math.max(-1, Number(body.slip) || 0));
          me.driftLevel = Math.min(2, Math.max(0, Number(body.driftLevel) || 0));
          me.boost = Boolean(body.boost);
          me.jump = Math.min(1, Math.max(0, Number(body.jump) || 0));
          me.lastAt = now;
          krStepServerCpus(m, now);
          // Banana no caminho: escorrega, a não ser com a estrela ligada.
          for (const b of m.bananas) {
            if (b.used) continue;
            if (b.by === role && now < (b.armAt || 0)) continue;
            let crossed = false;
            for (let t = b.progress; t <= KR_TOTAL; t += KR_LAP) if (prev < t && progress >= t) crossed = true;
            if (crossed && Math.abs(me.x - b.x) < 0.38 && (me.jump || 0) < 0.35) {
              b.used = true;
              if (me.starUntil > now || (me.invulnUntil || 0) > now || krGuardBlock(me)) {
                m.lastEvent = { type: "protected", actor: role, at: now };
              } else {
                me.spinUntil = now + 900;
                me.spinFrom = now;
                me.invulnUntil = now + 3400;
                m.lastEvent = { type: "slip", actor: role, at: now };
              }
            }
          }
          // Modo sozinha: os bichinhos do computador são simulados no
          // aparelho de quem corre e registrados aqui para a chegada.
          if (m.mode === "solo" && Array.isArray(body.cpus)) {
            for (const c of body.cpus.slice(0, 12)) {
              const cpu = m.racers.find((r: any) => r.id === String(c.id) && r.cpu);
              if (!cpu || cpu.finishedAt) continue;
              cpu.progress = Math.min(KR_TOTAL, Math.max(cpu.progress, Number(c.progress) || 0));
              cpu.x = Math.min(1.7, Math.max(-1.7, Number(c.x) || 0));
              cpu.speed = Math.min(45, Math.max(0, Number(c.speed) || 0));
              cpu.sampleT = Number(body.t) || now; cpu.lastAt = now;
              cpu.item = KR_ITEMS.includes(c.item) ? c.item : null;
              cpu.guard = Math.min(3, Math.max(0, Number(c.guard) || 0));
              if (c.event && ["turbo", "estrela", "banana", "casquinha", "raio", "slip"].includes(c.event.type)
                  && !( ["banana", "casquinha", "raio"].includes(c.event.type) && now - (m.lastCpuAttackAt || 0) < 6000)) {
                if (["banana", "casquinha", "raio"].includes(c.event.type)) m.lastCpuAttackAt = now;
                const evDir = c.event.dir === "back" ? "back" : "front";
                m.lastEvent = { type: c.event.type, actor: cpu.id, target: c.event.target || null, dir: evDir, at: now };
                if (c.event.type === "banana") {
                  while (m.bananas.filter((b: any) => !b.used).length >= 6) { const old = m.bananas.find((b: any) => !b.used); if (!old) break; old.used = true; }
                  m.bananas.push({ id: "b" + now.toString(36) + randomBytes(2).toString("hex"), progress: evDir === "front" ? Math.min(KR_TOTAL, cpu.progress + 38) : Math.max(0, cpu.progress - 8), x: cpu.x, by: cpu.id, used: false, armAt: now + 2500 });
                }
                if (c.event.type === "casquinha" && c.event.target === role && me.starUntil <= now && (me.invulnUntil || 0) <= now && !krGuardBlock(me)) {
                  me.spinUntil = now + 1400;
                  me.spinFrom = now + 500;
                  me.invulnUntil = now + 3900;
                }
                if (c.event.type === "raio" && me.starUntil <= now && (me.invulnUntil || 0) <= now && !krGuardBlock(me)) {
                  const lap = Math.min(3, Math.floor(Math.max(...m.racers.map((r: any) => r.progress)) / KR_LAP) + 1);
                  if ((m.raioLap || 0) < lap && (!m.startAt || now - m.startAt > 20000)) {
                    m.raioLap = lap;
                    me.slowUntil = now + 1800;
                    me.invulnUntil = now + 4800;
                  }
                }
              }
              if (cpu.progress >= KR_TOTAL && !cpu.finishedAt) cpu.finishedAt = now;
            }
          }
          if (me.progress >= KR_TOTAL && !me.finishedAt) {
            // Ninguém completa três voltas em segundos: protege a
            // vitória e as estrelas de um aparelho com relógio errado.
            if (m.startAt && now - m.startAt < 20000) {
              me.progress = KR_TOTAL - 1;
            } else {
              me.finishedAt = now;
            }
          }
          krPlaces(m);
          const human = m.racers.find((r: any) => r.id === (m.mode === "solo" ? m.humanRole : role));
          const firstDone = m.racers.filter((r: any) => r.finishedAt)
            .sort((a: any, b: any) => a.finishedAt - b.finishedAt)[0];
          const firstHumanDone = m.racers.filter((r: any) => !r.cpu && r.finishedAt).sort((a: any, b: any) => a.finishedAt - b.finishedAt)[0];
          if (m.mode === "duo" && firstHumanDone) {
            m.lastEvent = { type: "won", actor: firstDone.id, at: now };
            krFinish(m, firstDone.id, "won");
          } else if (m.mode === "solo" && human && (human.finishedAt || m.racers.every((r: any) => r.cpu ? r.finishedAt : true))) {
            const winner = firstDone ? firstDone.id : human.id;
            m.lastEvent = { type: "won", actor: winner, at: now };
            krFinish(m, winner, "won");
          }
          krTouch(m);
        }
        tvBroadcast();
        return json(krView(role, device, m ? m.id : ""));
      }
      return err("Não encontrado.", 404);
    }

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
      if (!parentPanel && photo.status !== "waiting") return err("Esta foto já foi avaliada.", 403);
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
    const dayOk = Number.isInteger(day) && day >= 1 && day <= 28;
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
      const area = ["english", "spanish", "history", "word", "game", "portugues", "ciencias", "cabofrio", "korean"].includes(body.area) ? body.area : null;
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
      } else if (part === "korean-listen") {
        const heard: string[] = Array.isArray(body.heard) ? body.heard.map((x: any) => String(x)) : [];
        if (!KO_DAYS[day].words.every((w) => heard.includes(w))) return err("Ouça as 4 palavras primeiro.");
        if (!d.korean) d.korean = { listen: false, match: false, build: false, awarded: false, stars: 0 };
        d.korean.listen = true;
      } else if (part === "korean-match") {
        const matches = body.matches || {};
        const icons = [["👋", "🙏", "✅", "❌"], ["1️⃣", "2️⃣", "3️⃣", "4️⃣"], ["🔴", "🔵", "🟡", "🟢"], ["🐶", "🐱", "🐦", "🐠"], ["👩", "👨", "👧", "👦"], ["🍚", "💧", "🥛", "🍎"], ["🏫", "📚", "✏️", "🎒"], ["🙂", "✋", "👁️", "🦶"], ["☀️", "🌙", "🌳", "🌸"], ["🌊", "🌊", "🏖️", "⛵"], ["🏠", "🚪", "🪟", "🛏️"], ["👕", "👟", "🎩", "👗"], ["🍌", "🍇", "🍓", "🍉"], ["🥕", "🥔", "🍅", "🥒"], ["🚗", "🚌", "🚲", "🚂"], ["👩‍⚕️", "👩‍🏫", "🧑‍🚒", "👮"], ["🌳", "🏪", "🏥", "📚"], ["🌧️", "☁️", "💨", "🌈"], ["😊", "😢", "👍", "💛"], ["🍽️", "🥤", "😴", "🎈"], ["⚽", "🪆", "🎈", "🪁"], ["🎵", "💃", "🎹", "🥁"], ["📅", "🌅", "🌤️", "🌙"], ["5️⃣", "6️⃣", "7️⃣", "8️⃣"], ["🐘", "🐭", "🐆", "🐢"], ["❓", "📍", "🙋", "🤔"], ["🙏", "👍", "💛", "🌙"], ["🎉", "🎁", "🎂", "👭"]];
        const ok = KO_DAYS[day].words.every((w, i) => matches[w] === icons[day - 1][i]);
        noteAttempt("korean", ok, day, ok ? "" : "Ligar palavra coreana e figura");
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        if (!d.korean) d.korean = { listen: false, match: false, build: false, awarded: false, stars: 0 };
        d.korean.match = true;
      } else if (part === "korean-build") {
        const built = String(body.built || "").replace(/[? ]/g, "");
        const ok = built === KO_DAYS[day].build.replace(/[? ]/g, "");
        noteAttempt("korean", ok, day, ok ? "" : `Montar a palavrinha: ${built.slice(0, 30)}`);
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        if (!d.korean) d.korean = { listen: false, match: false, build: false, awarded: false, stars: 0 };
        d.korean.build = true;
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
        // Lições de português, ciências e Cabo Frio (20/12/2026): terminar
        // a lição vale o prêmio, sem reprovação por nota — ela aprende com
        // a historinha e com a ajuda ao errar. A estatística do painel
        // continua honesta: "acerto" da área só com 3 ou mais de 4.
        let attemptOk = ok;
        if (["portugues", "ciencias", "cabofrio"].includes(type)) {
          const score = Number(body.score), total = Number(body.total);
          ok = total >= 4 && score >= 0 && score <= total;
          attemptOk = score >= 3;
        }
        noteAttempt(["portugues", "ciencias", "cabofrio"].includes(type) ? type : "game", attemptOk, day, attemptOk ? "" : `Jogo ${type}: ${Number(body.score) || 0}/${Number(body.total) || 0}`);
        if (!ok) { save(); return json({ ok: true, correct: false, state }); }
        if (!state.games[day][type]) { state.games[day][type] = true; coins = 10; awardCoins(10); }
        // História da cidade é matéria: terminar a lição marca a missão
        // do dia e concede as estrelas da matéria uma única vez por dia,
        // no valor editável no painel. Não entra no coreDone, então não
        // trava a liberação do próximo dia às 6h.
        if (type === "cabofrio") {
          if (!d.cityHistory) d.cityHistory = { done: false, attempts: 0, awarded: false, stars: 0 };
          d.cityHistory.attempts++;
          if (!d.cityHistory.done) d.cityHistory.done = true;
          if (!d.cityHistory.awarded) {
            const amount = Math.min(20, Math.max(0, Math.floor(Number(state.cityHistoryStars ?? 5))));
            d.cityHistory.awarded = true;
            d.cityHistory.stars = amount;
            if (amount > 0) { stars += amount; awardStars(amount); }
          }
        }
        if (type === def.gameOfDay && !d.gameOfDayAwarded) { d.gameOfDayAwarded = true; stars = 5; awardStars(5); }
      } else return err("Parte inválida.");

      // Inglês completo (3 etapas) vale 5 estrelas, uma vez.
      if (part.startsWith("english") && d.english.listen && d.english.match && d.english.sentence && !d.english.awarded) {
        d.english.awarded = true; stars += 5; awardStars(5);
      }
      // Coreano completo (ouvir, figuras e palavrinha) vale as estrelas
      // da matéria uma única vez por dia, no valor do painel. Não entra
      // no coreDone: não trava a liberação do próximo dia às 6h.
      if (part.startsWith("korean") && d.korean && d.korean.listen && d.korean.match && d.korean.build && !d.korean.awarded) {
        const amount = Math.min(20, Math.max(0, Math.floor(Number(state.koreanStars ?? 5))));
        d.korean.awarded = true;
        d.korean.stars = amount;
        if (amount > 0) { stars += amount; awardStars(amount); }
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
      if (slot.status === "approved") return err(
        kind === "home" && missionId && DAILY_IDS.has(missionId)
          ? "Você já fez esta tarefinha hoje. Amanhã tem de novo! ⭐"
          : kind === "home" && missionId && WEEKLY_IDS.has(missionId)
            ? "Você já fez esta missão de estudo nesta semana. Ela volta semana que vem! 🔎"
            : "Esta missão já foi aprovada.", 409);
      if (kind === "home" && missionId && ROUTINE_IDS.has(missionId)) {
        const today = dateKeySP();
        for (let dd = 1; dd <= 28; dd++) {
          if (dd === day) continue;
          const other = state.days[dd]?.home?.[missionId];
          if (other && slotDateSP(other) === today && (other.status === "approved" || (other.status === "waiting" && other.photoId)))
            return err("Você já fez esta tarefinha hoje. Ela volta amanhã cedinho! 🐱", 409);
          // Envio de hoje sem foto guardado em outro dia (ela tocou em
          // "Ja fiz" sem foto no Dia anterior e o Dia novo abriu): ao
          // mandar a foto agora, o envio sem foto sai para nao ficar
          // duplicado esperando o pai, sem apagar progresso nem foto.
          if (other && slotDateSP(other) === today && other.status === "waiting" && !other.photoId && body.photoDataUrl)
            state.days[dd].home[missionId] = freshRoutineSlot(other);
        }
      }
      // Foto em cada tarefa (regra do Felipe): sem foto nao envia.
      // Envio antigo que ficou esperando sem foto pode receber a foto
      // agora, sem apagar progresso nem travar a tarefinha do dia.
      if (slot.status === "waiting" && slot.photoId) return err("Esta missão já está esperando aprovação.", 409);
      if (!body.photoDataUrl) return err("Tire uma foto da tarefinha para o papai ver antes de enviar. 📷", 400);
      let photo: any = null;
      if (body.photoDataUrl) {
        photo = savePhoto(String(body.photoDataUrl), day, kind, missionId);
        if (!photo) return err("A foto não pôde ser enviada. Tente outra foto.");
      }
      slot.status = "waiting";
      slot.photoId = photo ? photo.id : null;
      slot.at = new Date().toISOString();
      if (kind === "home" && missionId && (DAILY_IDS.has(missionId) || WEEKLY_IDS.has(missionId))) { slot.week = weekKeySP(); slot.date = dateKeySP(); }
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
      if (!parentPanel) return err("Esta área é só do pai.", 403);

      if (path === "/api/parent/tv-reset") {
        for (const room of tvRooms.values()) tvClearRoom(room, true);
        tvBroadcast();
        return json({ ok: true });
      }

      if (path === "/api/parent/approve") {
        if (body.archiveId) {
          if (!Array.isArray(state.routineArchive)) state.routineArchive = [];
          const entry = state.routineArchive.find((a: any) => a.id === String(body.archiveId));
          if (!entry || entry.status !== "waiting") return err("Esta tarefinha não está esperando aprovação.", 409);
          const decision = body.decision === "redo" ? "redo" : "approved";
          if (decision === "approved" && !entry.photoId) return err("Esta tarefinha chegou sem foto. Peça para refazer com foto antes de aprovar.", 409);
          entry.status = decision;
          if (entry.photoId) {
            const photo = state.photos.find((p: any) => p.id === entry.photoId);
            if (photo) photo.status = decision;
          }
          let stars = 0;
          if (decision === "approved" && !entry.awarded && !state.blocked) {
            entry.awarded = true;
            stars = Math.min(20, Math.max(1, Math.floor(Number(entry.stars) || 2)));
            awardStars(stars);
          }
          save();
          return json({ ok: true, stars, state });
        }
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
        if (decision === "approved" && !slot.photoId) return err("Esta tarefinha chegou sem foto. Peça para refazer com foto antes de aprovar.", 409);
        slot.status = decision;
        if (slot.photoId) {
          const photo = state.photos.find((p: any) => p.id === slot.photoId);
          if (photo) photo.status = decision;
        }
        let stars = 0;
        if (decision === "approved" && !slot.awarded && !state.blocked) {
          slot.awarded = true;
          slot.everAwarded = true;
          const mission = (state.homeMissions[day] || []).find((m: any) => m.id === missionId);
          stars = kind === "art" ? 6 : Math.min(20, Math.max(1, Math.floor(Number(slot.stars || mission?.stars) || 2)));
          awardStars(stars);
        }
        // Tarefinha de rotina de outro dia decidida agora: as estrelas
        // daquele dia entram (acima) e a de hoje já fica livre.
        if (kind === "home" && missionId && ((DAILY_IDS.has(missionId) && slotDateSP(slot) !== dateKeySP()) ||
            (WEEKLY_IDS.has(missionId) && (slot.week || (slot.at ? weekKeySP(new Date(slot.at)) : "")) !== weekKeySP()))) {
          d.home[missionId] = freshRoutineSlot(slot);
        }
        save();
        return json({ ok: true, stars, state });
      }

      if (path === "/api/parent/settings") {
        if (typeof body.childName === "string") state.childName = body.childName.trim().slice(0, 40);
        if (typeof body.soundOn === "boolean") state.soundOn = body.soundOn;
        if (typeof body.searchEnabled === "boolean") state.searchEnabled = body.searchEnabled;
        if (typeof body.noticeEnabled === "boolean") state.noticeEnabled = body.noticeEnabled;
        if (typeof body.voiceEnabled === "boolean") state.voiceEnabled = body.voiceEnabled;
        if (["caixinha", "pianinho", "violao", "antiga", "desligada"].includes(body.musicChoice)) state.musicChoice = body.musicChoice;
        if (body.cityHistoryStars !== undefined)
          state.cityHistoryStars = Math.min(20, Math.max(0, Math.floor(Number(body.cityHistoryStars) || 0)));
        if (body.koreanStars !== undefined)
          state.koreanStars = Math.min(20, Math.max(0, Math.floor(Number(body.koreanStars) || 0)));
        if (body.cardGameStars && typeof body.cardGameStars === "object") {
          const cfg = cgEnsureSettings();
          cfg.playStars = Math.min(20, Math.max(0, Math.floor(Number(body.cardGameStars.play) || 0)));
          cfg.winStars = Math.min(20, Math.max(0, Math.floor(Number(body.cardGameStars.win) || 0)));
          if (body.cardGameStars.soloPlay !== undefined) cfg.soloPlayStars = Math.min(20, Math.max(0, Math.floor(Number(body.cardGameStars.soloPlay) || 0)));
          if (body.cardGameStars.soloWin !== undefined) cfg.soloWinStars = Math.min(20, Math.max(0, Math.floor(Number(body.cardGameStars.soloWin) || 0)));
        }
        if (body.navalGameStars && typeof body.navalGameStars === "object") {
          const cfg = bnEnsureSettings();
          cfg.playStars = Math.min(20, Math.max(0, Math.floor(Number(body.navalGameStars.play) || 0)));
          cfg.winStars = Math.min(20, Math.max(0, Math.floor(Number(body.navalGameStars.win) || 0)));
          if (body.navalGameStars.soloPlay !== undefined) cfg.soloPlayStars = Math.min(20, Math.max(0, Math.floor(Number(body.navalGameStars.soloPlay) || 0)));
          if (body.navalGameStars.soloWin !== undefined) cfg.soloWinStars = Math.min(20, Math.max(0, Math.floor(Number(body.navalGameStars.soloWin) || 0)));
        }
        if (body.kartGameStars && typeof body.kartGameStars === "object") {
          const cfg = krEnsureSettings();
          cfg.playStars = Math.min(20, Math.max(0, Math.floor(Number(body.kartGameStars.play) || 0)));
          cfg.winStars = Math.min(20, Math.max(0, Math.floor(Number(body.kartGameStars.win) || 0)));
          cfg.soloPlayStars = Math.min(20, Math.max(0, Math.floor(Number(body.kartGameStars.soloPlay) || 0)));
          cfg.soloWinStars = Math.min(20, Math.max(0, Math.floor(Number(body.kartGameStars.soloWin) || 0)));
        }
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
        const daysToApply = body.applyAll ? Array.from({length:28},(_,i)=>i+1) : [day];
        if (!body.applyAll && !dayOk) return err("Dia inválido.");
        for (const d of daysToApply) {
          state.homeMissions[d] = backfillStudyReveal(JSON.parse(JSON.stringify(missions)), d);
          for (const m of missions) {
            if (!state.days[d].home[m.id]) state.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
          }
        }
        save();
        return json({ ok: true, state });
      }

      if (path === "/api/parent/unlock") {
        const n = Math.min(state.maxUnlockedDay || state.unlockedDay, Math.max(1, Math.floor(Number(body.unlockedDay) || 1)));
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
        const keepCityStars = state.cityHistoryStars ?? 5;
        const keepKoStars = state.koreanStars ?? 5;
        const keepName = state.childName, keepRewards = state.rewards, keepHome = state.homeMissions, keepSound = state.soundOn !== false, keepSearch = state.searchEnabled !== false, keepSearchLog = state.searchLog || [], keepMusic = state.musicChoice || "caixinha";
        const keepCardStars = { playStars: cgEnsureSettings().playStars, winStars: cgEnsureSettings().winStars, soloPlayStars: cgEnsureSettings().soloPlayStars, soloWinStars: cgEnsureSettings().soloWinStars };
        const keepNavalStars = { playStars: bnEnsureSettings().playStars, winStars: bnEnsureSettings().winStars, soloPlayStars: bnEnsureSettings().soloPlayStars, soloWinStars: bnEnsureSettings().soloWinStars };
        cardMatches = { duo: null, soloChild: null, soloParent: null }; cgSave();
        try { unlinkSync(GAME_FILE); } catch {}
        navalMatches = { duo: null, soloChild: null, soloParent: null }; bnSave();
        try { unlinkSync(NAVAL_FILE); } catch {}
        const keepPet = { type: state.pet?.type || "gato", name: state.pet?.name || "" };
        state = defaultState();
        state.childName = keepName;
        state.cityHistoryStars = keepCityStars;
        state.koreanStars = keepKoStars;
        state.rewards = keepRewards;
        state.homeMissions = keepHome;
        state.soundOn = keepSound;
        state.musicChoice = keepMusic;
        state.searchEnabled = keepSearch;
        state.searchLog = keepSearchLog;
        state.cardGame.playStars = keepCardStars.playStars;
        state.cardGame.winStars = keepCardStars.winStars;
        state.cardGame.soloPlayStars = keepCardStars.soloPlayStars;
        state.cardGame.soloWinStars = keepCardStars.soloWinStars;
        state.navalGame.playStars = keepNavalStars.playStars;
        state.navalGame.winStars = keepNavalStars.winStars;
        state.navalGame.soloPlayStars = keepNavalStars.soloPlayStars;
        state.navalGame.soloWinStars = keepNavalStars.soloWinStars;
        for (let d = 1; d <= 28; d++) for (const m of state.homeMissions[d]) if (!state.days[d].home[m.id]) state.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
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
