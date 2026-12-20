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
// Cópia separada para o Papai Otílio: dois perfis isolados no mesmo serviço.
const PROFILES: Record<string, { name: string; age: number }> = {
  yuna: { name: "Yuna", age: 5 },
  alicia: { name: "Alícia", age: 6 },
};
const PROFILE_IDS = Object.keys(PROFILES);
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
  1: { words: ["red", "blue", "yellow", "green"], icons: ["🔴", "🔵", "🟡", "🟢"], sentence: "I like blue", historyCorrect: 0, word: "alegria", home: ["cama", "brinquedos", "roupa-suja"], gameOfDay: "memory", spellWord: "blue", esWords: ["rojo", "azul", "amarillo", "verde"], esIcons: ["🔴", "🔵", "🟡", "🟢"], esSentence: "Me gusta el azul" },
  2: { words: ["dog", "cat", "bird", "fish"], icons: ["🐶", "🐱", "🐦", "🐠"], sentence: "I have two cats", historyCorrect: 1, word: "calma", home: ["mesa", "sapatos", "planta"], gameOfDay: "quiz", spellWord: "bird", esWords: ["perro", "gato", "pájaro", "pez"], esIcons: ["🐶", "🐱", "🐦", "🐠"], esSentence: "Tengo dos gatos" },
  3: { words: ["one", "two", "three", "four"], icons: ["1️⃣", "2️⃣", "3️⃣", "4️⃣"], sentence: "I have three books", historyCorrect: 2, word: "coragem", home: ["mochila", "mesa-estudos", "livros"], gameOfDay: "spell", spellWord: "three", esWords: ["uno", "dos", "tres", "cuatro"], esIcons: ["1️⃣", "2️⃣", "3️⃣", "4️⃣"], esSentence: "Tengo tres libros" },
  4: { words: ["apple", "banana", "bread", "milk"], icons: ["🍎", "🍌", "🍞", "🥛"], sentence: "I like bananas", historyCorrect: 0, word: "partilha", home: ["compras", "limpar-mesa", "doar"], gameOfDay: "memory", spellWord: "apple", esWords: ["manzana", "banana", "pan", "leche"], esIcons: ["🍎", "🍌", "🍞", "🥛"], esSentence: "Me gustan las bananas" },
  5: { words: ["head", "hand", "eye", "foot"], icons: ["🙂", "✋", "👁️", "🦶"], sentence: "Touch your head", historyCorrect: 1, word: "bondade", home: ["dobrar-roupas", "quarto", "varrer"], gameOfDay: "quiz", spellWord: "hand", esWords: ["cabeza", "mano", "ojo", "pie"], esIcons: ["🙂", "✋", "👁️", "🦶"], esSentence: "Toca tu cabeza" },
  6: { words: ["sun", "moon", "tree", "flower"], icons: ["☀️", "🌙", "🌳", "🌸"], sentence: "The sun is yellow", historyCorrect: 2, word: "amizade", home: ["organizar-brinquedos", "sala", "ler"], gameOfDay: "spell", spellWord: "flower", esWords: ["sol", "luna", "árbol", "flor"], esIcons: ["☀️", "🌙", "🌳", "🌸"], esSentence: "El sol es amarillo" },
  7: { words: ["hello", "please", "thank you", "goodbye"], icons: ["👋", "🙏", "💛", "🌈"], sentence: "Thank you very much", historyCorrect: 0, word: "obrigado", home: ["cama", "cozinha", "bilhete"], gameOfDay: "quiz", spellWord: "hello", esWords: ["hola", "gracias", "mamá", "papá"], esIcons: ["👋", "💛", "👩", "👨"], esSentence: "Hola mamá" },
};


// ---------- Semanas 2 a 4 (4 semanas no total = 1 mês de assinatura) ----------
DAYS[8] = { words: ["cow", "pig", "horse", "duck"], icons: ["🐄", "🐷", "🐴", "🦆"], sentence: "The cow is big", historyCorrect: 0, word: "carinho", home: ["s2-ajudar-regar", "s2-guardar-calcados", "s2-separar-roupa"], gameOfDay: "memory", spellWord: "cow", esWords: ["vaca", "cerdo", "caballo", "pato"], esIcons: ["🐄", "🐷", "🐴", "🦆"], esSentence: "La vaca es grande" };
DAYS[9] = { words: ["wave", "boat", "shell", "sand"], icons: ["🌊", "⛵", "🐚", "🏖️"], sentence: "I see a boat", historyCorrect: 0, word: "onda", home: ["s2-toalha", "s2-copos", "s2-desenho-mar"], gameOfDay: "quiz", spellWord: "boat", esWords: ["ola", "barco", "concha", "arena"], esIcons: ["🌊", "⛵", "🐚", "🏖️"], esSentence: "Veo un barco" };
DAYS[10] = { words: ["bee", "butterfly", "leaf", "seed"], icons: ["🐝", "🦋", "🍃", "🌱"], sentence: "The bee is small", historyCorrect: 1, word: "flor", home: ["s2-plantinha", "s2-folhas", "s2-cartao-flor"], gameOfDay: "spell", spellWord: "bee", esWords: ["abeja", "mariposa", "hoja", "semilla"], esIcons: ["🐝", "🦋", "🍃", "🌱"], esSentence: "La abeja es pequeña" };
DAYS[11] = { words: ["rain", "cloud", "wind", "rainbow"], icons: ["🌧️", "☁️", "💨", "🌈"], sentence: "I like the rain", historyCorrect: 0, word: "chuva", home: ["s2-guarda-chuva", "s2-janela", "s2-livro-chuva"], gameOfDay: "memory", spellWord: "rain", esWords: ["lluvia", "nube", "viento", "arcoíris"], esIcons: ["🌧️", "☁️", "💨", "🌈"], esSentence: "Me gusta la lluvia" };
DAYS[12] = { words: ["monkey", "frog", "snake", "owl"], icons: ["🐵", "🐸", "🐍", "🦉"], sentence: "The frog can jump", historyCorrect: 2, word: "mata", home: ["s2-brinquedos-tipo", "s2-mesa-limpa", "s2-som-animais"], gameOfDay: "quiz", spellWord: "frog", esWords: ["mono", "rana", "serpiente", "búho"], esIcons: ["🐵", "🐸", "🐍", "🦉"], esSentence: "La rana puede saltar" };
DAYS[13] = { words: ["star", "sky", "night", "dream"], icons: ["⭐", "🌌", "🌙", "💤"], sentence: "I see a star", historyCorrect: 1, word: "estrela", home: ["s2-pijama", "s2-dentes-noite", "s2-boa-noite"], gameOfDay: "spell", spellWord: "star", esWords: ["estrella", "cielo", "noche", "sueño"], esIcons: ["⭐", "🌌", "🌙", "💤"], esSentence: "Veo una estrella" };
DAYS[14] = { words: ["chick", "puppy", "kitten", "egg"], icons: ["🐣", "🐶", "🐱", "🥚"], sentence: "The chick is yellow", historyCorrect: 0, word: "bebê", home: ["s2-cuidar-bichinho", "s2-caixa-brinquedos", "s2-desenho-bebe"], gameOfDay: "quiz", spellWord: "egg", esWords: ["pollito", "cachorro", "gatito", "huevo"], esIcons: ["🐣", "🐶", "🐱", "🥚"], esSentence: "El pollito es amarillo" };
DAYS[15] = { words: ["book", "pencil", "school", "teacher"], icons: ["📚", "✏️", "🏫", "👩‍🏫"], sentence: "I have a book", historyCorrect: 2, word: "escola", home: ["s3-mochila-escola", "s3-lapis-lugar", "s3-recado-professora"], gameOfDay: "memory", spellWord: "book", esWords: ["libro", "lápiz", "escuela", "maestra"], esIcons: ["📚", "✏️", "🏫", "👩‍🏫"], esSentence: "Tengo un libro" };
DAYS[16] = { words: ["house", "door", "window", "bed"], icons: ["🏠", "🚪", "🪟", "🛏️"], sentence: "This is my house", historyCorrect: 1, word: "casa", home: ["s3-cama-arrumada", "s3-porta-fechada", "s3-ajudar-cozinha"], gameOfDay: "quiz", spellWord: "house", esWords: ["casa", "puerta", "ventana", "cama"], esIcons: ["🏠", "🚪", "🪟", "🛏️"], esSentence: "Esta es mi casa" };
DAYS[17] = { words: ["shirt", "dress", "shoes", "hat"], icons: ["👕", "👗", "👟", "🎩"], sentence: "I like my dress", historyCorrect: 0, word: "roupa", home: ["s3-roupa-gaveta", "s3-sapatos-par", "s3-escolher-look"], gameOfDay: "spell", spellWord: "hat", esWords: ["camiseta", "vestido", "zapatos", "sombrero"], esIcons: ["👕", "👗", "👟", "🎩"], esSentence: "Me gusta mi vestido" };
DAYS[18] = { words: ["ball", "doll", "kite", "toy"], icons: ["⚽", "🪆", "🪁", "🧸"], sentence: "I have a ball", historyCorrect: 2, word: "brinquedo", home: ["s3-bola-lugar", "s3-boneca-cama", "s3-brinquedo-doar"], gameOfDay: "memory", spellWord: "ball", esWords: ["pelota", "muñeca", "cometa", "juguete"], esIcons: ["⚽", "🪆", "🪁", "🧸"], esSentence: "Tengo una pelota" };
DAYS[19] = { words: ["car", "bus", "bike", "train"], icons: ["🚗", "🚌", "🚲", "🚂"], sentence: "The bus is yellow", historyCorrect: 1, word: "passeio", home: ["s3-capacete", "s3-olhar-rua", "s3-desenho-onibus"], gameOfDay: "quiz", spellWord: "bus", esWords: ["coche", "autobús", "bicicleta", "tren"], esIcons: ["🚗", "🚌", "🚲", "🚂"], esSentence: "El autobús es amarillo" };
DAYS[20] = { words: ["doctor", "firefighter", "baker", "farmer"], icons: ["👩‍⚕️", "🧑‍🚒", "👨‍🍳", "🧑‍🌾"], sentence: "The doctor helps me", historyCorrect: 0, word: "ajuda", home: ["s3-agradecer", "s3-cartao-ajuda", "s3-ajudar-vizinho"], gameOfDay: "spell", spellWord: "doctor", esWords: ["médica", "bombero", "panadero", "granjero"], esIcons: ["👩‍⚕️", "🧑‍🚒", "👨‍🍳", "🧑‍🌾"], esSentence: "La médica me ayuda" };
DAYS[21] = { words: ["street", "park", "shop", "bridge"], icons: ["🛣️", "🌳", "🏪", "🌉"], sentence: "I play in the park", historyCorrect: 2, word: "cidade", home: ["s3-lixo-lixeira", "s3-praca-cuidado", "s3-mapa-rua"], gameOfDay: "quiz", spellWord: "park", esWords: ["calle", "parque", "tienda", "puente"], esIcons: ["🛣️", "🌳", "🏪", "🌉"], esSentence: "Juego en el parque" };
DAYS[22] = { words: ["happy", "sad", "love", "friend"], icons: ["😊", "😢", "❤️", "👧"], sentence: "I am happy", historyCorrect: 1, word: "família", home: ["s4-abraco-familia", "s4-falar-sentimento", "s4-bilhete-amor"], gameOfDay: "memory", spellWord: "happy", esWords: ["feliz", "triste", "amor", "amiga"], esIcons: ["😊", "😢", "❤️", "👧"], esSentence: "Estoy feliz" };
DAYS[23] = { words: ["water", "fruit", "soap", "sleep"], icons: ["💧", "🍓", "🧼", "😴"], sentence: "I drink water", historyCorrect: 0, word: "saúde", home: ["s4-agua-dia", "s4-fruta-lanche", "s4-maos-lavadas"], gameOfDay: "quiz", spellWord: "water", esWords: ["agua", "fruta", "jabón", "dormir"], esIcons: ["💧", "🍓", "🧼", "😴"], esSentence: "Bebo agua" };
DAYS[24] = { words: ["run", "jump", "swim", "dance"], icons: ["🏃", "🤸", "🏊", "💃"], sentence: "I can jump", historyCorrect: 2, word: "equipe", home: ["s4-pular-corda", "s4-alongar", "s4-guardar-bola"], gameOfDay: "spell", spellWord: "jump", esWords: ["correr", "saltar", "nadar", "bailar"], esIcons: ["🏃", "🤸", "🏊", "💃"], esSentence: "Puedo saltar" };
DAYS[25] = { words: ["music", "paint", "song", "drum"], icons: ["🎵", "🎨", "🎤", "🥁"], sentence: "I like music", historyCorrect: 1, word: "música", home: ["s4-cantar-familia", "s4-arte-parede", "s4-ritmo-palmas"], gameOfDay: "memory", spellWord: "music", esWords: ["música", "pintura", "canción", "tambor"], esIcons: ["🎵", "🎨", "🎤", "🥁"], esSentence: "Me gusta la música" };
DAYS[26] = { words: ["beach", "fish", "crab", "sun"], icons: ["🏖️", "🐠", "🦀", "☀️"], sentence: "I play on the beach", historyCorrect: 0, word: "praia", home: ["s4-conchas", "s4-protetor", "s4-desenho-praia"], gameOfDay: "quiz", spellWord: "crab", esWords: ["playa", "pez", "cangrejo", "sol"], esIcons: ["🏖️", "🐠", "🦀", "☀️"], esSentence: "Juego en la playa" };
DAYS[27] = { words: ["earth", "recycle", "clean", "plant"], icons: ["🌍", "♻️", "✨", "🌱"], sentence: "I love the Earth", historyCorrect: 2, word: "planeta", home: ["s4-separar-lixo", "s4-fechar-torneira", "s4-plantar-semente"], gameOfDay: "spell", spellWord: "earth", esWords: ["tierra", "reciclar", "limpio", "plantar"], esIcons: ["🌍", "♻️", "✨", "🌱"], esSentence: "Amo la Tierra" };
DAYS[28] = { words: ["party", "cake", "gift", "smile"], icons: ["🎉", "🎂", "🎁", "😄"], sentence: "Happy party", historyCorrect: 1, word: "festa", home: ["s4-ajudar-festa", "s4-agradecer-mes", "s4-foto-familia"], gameOfDay: "quiz", spellWord: "cake", esWords: ["fiesta", "pastel", "regalo", "sonrisa"], esIcons: ["🎉", "🎂", "🎁", "😄"], esSentence: "Feliz fiesta" };

// Afazeres de casa padrão de cada dia (o pai pode editar no painel).
const HOME_BASE: Record<number, { id: string; icon: string; title: string; desc: string; stars: number; reveal?: string }[]> = {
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
HOME_BASE[8] = [{"id": "s2-ajudar-regar", "icon": "🪴", "title": "Regar com cuidado", "desc": "Regue uma plantinha com pouca água.", "stars": 2}, {"id": "s2-guardar-calcados", "icon": "👟", "title": "Sapatos em fila", "desc": "Deixe os sapatos um do lado do outro.", "stars": 2}, {"id": "s2-separar-roupa", "icon": "👕", "title": "Roupa do dia seguinte", "desc": "Separe a roupa de amanhã com ajuda de um adulto.", "stars": 2}];
HOME_BASE[9] = [{"id": "s2-toalha", "icon": "🏖️", "title": "Guardar a toalha", "desc": "Dobre a toalha e guarde no lugar.", "stars": 2}, {"id": "s2-copos", "icon": "🥤", "title": "Levar os copos", "desc": "Leve os copos para a pia com cuidado.", "stars": 2}, {"id": "s2-desenho-mar", "icon": "🌊", "title": "Desenho do mar", "desc": "Desenhe o mar e mostre para a família.", "stars": 2}];
HOME_BASE[10] = [{"id": "s2-plantinha", "icon": "🌱", "title": "Cuidar da plantinha", "desc": "Veja se a plantinha precisa de água.", "stars": 2}, {"id": "s2-folhas", "icon": "🍃", "title": "Juntar folhas secas", "desc": "Junte as folhas secas do cantinho.", "stars": 2}, {"id": "s2-cartao-flor", "icon": "🌷", "title": "Cartão com flor", "desc": "Desenhe uma flor num cartão para alguém.", "stars": 2}];
HOME_BASE[11] = [{"id": "s2-guarda-chuva", "icon": "☂️", "title": "Guardar o guarda-chuva", "desc": "Deixe o guarda-chuva secando no lugar certo.", "stars": 2}, {"id": "s2-janela", "icon": "🪟", "title": "Fechar a janela", "desc": "Feche a janela se a chuva apertar, com um adulto.", "stars": 2}, {"id": "s2-livro-chuva", "icon": "📖", "title": "Historinha de chuva", "desc": "Leia ou ouça uma historinha curtinha.", "stars": 2}];
HOME_BASE[12] = [{"id": "s2-brinquedos-tipo", "icon": "🧩", "title": "Separar brinquedos", "desc": "Separe os brinquedos por tipo.", "stars": 2}, {"id": "s2-mesa-limpa", "icon": "🧽", "title": "Limpar a mesinha", "desc": "Passe um paninho na sua mesinha.", "stars": 2}, {"id": "s2-som-animais", "icon": "🐸", "title": "Imitar sons", "desc": "Imite o som de três animais para a família adivinhar.", "stars": 2}];
HOME_BASE[13] = [{"id": "s2-pijama", "icon": "🌙", "title": "Pijama prontinho", "desc": "Deixe o pijama separado para a noite.", "stars": 2}, {"id": "s2-dentes-noite", "icon": "🪥", "title": "Dentes antes de dormir", "desc": "Escove os dentes antes de deitar.", "stars": 2}, {"id": "s2-boa-noite", "icon": "💛", "title": "Boa noite carinhoso", "desc": "Dê boa noite para todo mundo da casa.", "stars": 2}];
HOME_BASE[14] = [{"id": "s2-cuidar-bichinho", "icon": "🐣", "title": "Cuidar com carinho", "desc": "Ajude a cuidar de um bichinho ou de uma plantinha.", "stars": 2}, {"id": "s2-caixa-brinquedos", "icon": "🧸", "title": "Caixa de brinquedos", "desc": "Guarde tudo na caixa de brinquedos.", "stars": 2}, {"id": "s2-desenho-bebe", "icon": "🎨", "title": "Desenho de filhote", "desc": "Desenhe um filhotinho bem fofo.", "stars": 2}];
HOME_BASE[15] = [{"id": "s3-mochila-escola", "icon": "🎒", "title": "Mochila da escola", "desc": "Confira a mochila para amanhã.", "stars": 2}, {"id": "s3-lapis-lugar", "icon": "✏️", "title": "Lápis no estojo", "desc": "Guarde os lápis no estojo.", "stars": 2}, {"id": "s3-recado-professora", "icon": "💌", "title": "Recado gentil", "desc": "Desenhe um recado gentil para a professora.", "stars": 2}];
HOME_BASE[16] = [{"id": "s3-cama-arrumada", "icon": "🛏️", "title": "Cama arrumadinha", "desc": "Estique o lençol da sua cama.", "stars": 2}, {"id": "s3-porta-fechada", "icon": "🚪", "title": "Porta com cuidado", "desc": "Feche a porta devagarinho, sem bater.", "stars": 2}, {"id": "s3-ajudar-cozinha", "icon": "🍳", "title": "Ajudar na cozinha", "desc": "Ajude a guardar a louça seca.", "stars": 2}];
HOME_BASE[17] = [{"id": "s3-roupa-gaveta", "icon": "👗", "title": "Roupa na gaveta", "desc": "Guarde uma roupa dobrada na gaveta.", "stars": 2}, {"id": "s3-sapatos-par", "icon": "👟", "title": "Par de sapatos", "desc": "Junte os pares de sapatos.", "stars": 2}, {"id": "s3-escolher-look", "icon": "🎩", "title": "Escolher a roupa", "desc": "Escolha a roupa de amanhã e deixe separada.", "stars": 2}];
HOME_BASE[18] = [{"id": "s3-bola-lugar", "icon": "⚽", "title": "Bola no lugar", "desc": "Guarde a bola depois de brincar.", "stars": 2}, {"id": "s3-boneca-cama", "icon": "🪆", "title": "Boneca descansando", "desc": "Deixe a boneca ou o bichinho de pelúcia arrumado.", "stars": 2}, {"id": "s3-brinquedo-doar", "icon": "🎁", "title": "Brinquedo para doar", "desc": "Separe um brinquedo bom para doar.", "stars": 2}];
HOME_BASE[19] = [{"id": "s3-capacete", "icon": "🚲", "title": "Capacete guardado", "desc": "Guarde o capacete ou o boné no lugar.", "stars": 2}, {"id": "s3-olhar-rua", "icon": "🛣️", "title": "Olhar antes de atravessar", "desc": "Treine olhar para os dois lados com um adulto.", "stars": 2}, {"id": "s3-desenho-onibus", "icon": "🚌", "title": "Desenho do ônibus", "desc": "Desenhe um ônibus bem colorido.", "stars": 2}];
HOME_BASE[20] = [{"id": "s3-agradecer", "icon": "🙏", "title": "Agradecer quem ajuda", "desc": "Agradeça alguém que ajuda a sua família.", "stars": 2}, {"id": "s3-cartao-ajuda", "icon": "💌", "title": "Cartão de obrigada", "desc": "Faça um cartão de obrigada para alguém.", "stars": 2}, {"id": "s3-ajudar-vizinho", "icon": "🏠", "title": "Ajudar em casa", "desc": "Faça uma ajudinha sem ninguém pedir.", "stars": 2}];
HOME_BASE[21] = [{"id": "s3-lixo-lixeira", "icon": "🗑️", "title": "Lixo na lixeira", "desc": "Jogue o lixo no lugar certo.", "stars": 2}, {"id": "s3-praca-cuidado", "icon": "🌳", "title": "Cuidar da praça", "desc": "Se for à praça, deixe tudo limpinho.", "stars": 2}, {"id": "s3-mapa-rua", "icon": "🗺️", "title": "Mapa da rua", "desc": "Desenhe a sua rua e a sua casa.", "stars": 2}];
HOME_BASE[22] = [{"id": "s4-abraco-familia", "icon": "💛", "title": "Abraço em família", "desc": "Dê um abraço apertado em alguém da família.", "stars": 2}, {"id": "s4-falar-sentimento", "icon": "😊", "title": "Falar do sentimento", "desc": "Conte como você está se sentindo hoje.", "stars": 2}, {"id": "s4-bilhete-amor", "icon": "❤️", "title": "Bilhete de amor", "desc": "Desenhe um coração para alguém especial.", "stars": 2}];
HOME_BASE[23] = [{"id": "s4-agua-dia", "icon": "💧", "title": "Beber água", "desc": "Beba água ao longo do dia.", "stars": 2}, {"id": "s4-fruta-lanche", "icon": "🍓", "title": "Fruta no lanche", "desc": "Coma uma frutinha no lanche.", "stars": 2}, {"id": "s4-maos-lavadas", "icon": "🧼", "title": "Mãos lavadas", "desc": "Lave as mãos antes de comer.", "stars": 2}];
HOME_BASE[24] = [{"id": "s4-pular-corda", "icon": "🤸", "title": "Pular e mexer o corpo", "desc": "Pule ou dance por cinco minutinhos.", "stars": 2}, {"id": "s4-alongar", "icon": "🧘", "title": "Alongar o corpinho", "desc": "Estique os braços bem alto e respire fundo.", "stars": 2}, {"id": "s4-guardar-bola", "icon": "⚽", "title": "Guardar o material", "desc": "Guarde a bola ou o material do exercício.", "stars": 2}];
HOME_BASE[25] = [{"id": "s4-cantar-familia", "icon": "🎤", "title": "Cantar para a família", "desc": "Cante uma musiquinha para a família.", "stars": 2}, {"id": "s4-arte-parede", "icon": "🎨", "title": "Arte na parede", "desc": "Mostre uma arte sua num lugar especial.", "stars": 2}, {"id": "s4-ritmo-palmas", "icon": "🥁", "title": "Ritmo com palmas", "desc": "Bata palmas no ritmo de uma música.", "stars": 2}];
HOME_BASE[26] = [{"id": "s4-conchas", "icon": "🐚", "title": "Conchinhas guardadas", "desc": "Guarde conchinhas ou pedrinhas numa caixinha.", "stars": 2}, {"id": "s4-protetor", "icon": "☀️", "title": "Cuidado com o sol", "desc": "Lembre do protetor e do chapéu ao sair.", "stars": 2}, {"id": "s4-desenho-praia", "icon": "🏖️", "title": "Desenho da praia", "desc": "Desenhe a praia ou a lagoa da sua cidade.", "stars": 2}];
HOME_BASE[27] = [{"id": "s4-separar-lixo", "icon": "♻️", "title": "Separar o lixo", "desc": "Separe papel e plástico com um adulto.", "stars": 2}, {"id": "s4-fechar-torneira", "icon": "💧", "title": "Fechar a torneira", "desc": "Feche a torneira ao escovar os dentes.", "stars": 2}, {"id": "s4-plantar-semente", "icon": "🌱", "title": "Plantar uma semente", "desc": "Plante uma sementinha num copinho.", "stars": 2}];
HOME_BASE[28] = [{"id": "s4-ajudar-festa", "icon": "🎉", "title": "Ajudar na festinha", "desc": "Ajude a enfeitar um cantinho da casa.", "stars": 2}, {"id": "s4-agradecer-mes", "icon": "💛", "title": "Obrigada pelo mês", "desc": "Desenhe o que você mais gostou de aprender.", "stars": 2}, {"id": "s4-foto-familia", "icon": "📷", "title": "Foto em família", "desc": "Tire uma foto sorrindo com a família.", "stars": 2}];

// Tarefinhas iniciais pedidas por Felipe em 19/12/2026, com valor inicial
// de estrelas só como ponto de partida: ele ajusta quanto vale cada uma
// no painel do pai (Afazeres de casa, campo de estrelas ao lado do nome).
const TAREFINHAS_POR_DIA: Record<number, { id: string; icon: string; title: string; desc: string; stars: number }[]> = {};
for (let d = 1; d <= 28; d++) {
  TAREFINHAS_POR_DIA[d] = [
    { id: "escovar-dentes", icon: "🪥", title: "Escovar os dentes", desc: "Escove os dentes com capricho, em cima e embaixo, sem pressa.", stars: 1 },
    d % 2 === 1
      ? { id: "desenhar-papai-otilio", icon: "🎨", title: "Desenhar para o Papai Otílio", desc: "Faça um desenho bem bonito para o Papai Otílio e tire uma foto para ele ver.", stars: 2 }
      : { id: "ler-historinha", icon: "📖", title: "Ouvir ou ler uma historinha", desc: "Escolha um livrinho e ouça ou leia uma historinha inteira, no seu cantinho.", stars: 2 },
  ];
  for (const t of TAREFINHAS_POR_DIA[d]) {
    if (!HOME_BASE[d].some((m) => m.id === t.id)) HOME_BASE[d].push({ ...t });
  }
}
// Tarefinhas de rotina pedidas por Felipe em 19/12/2026, para todos os
// dias, com os nomes exatamente como ele escreveu (MANHÃ e NOITE em
// destaque para diferenciar a comida dos gatinhos). Valor inicial de
// estrelas só como ponto de partida: ele ajusta no painel do pai.
const TAREFINHAS_ROTINA: { id: string; icon: string; title: string; desc: string; stars: number }[] = [
  { id: "guardar-brinquedos-todo-dia", icon: "🧸", title: "Guardar os brinquedos", desc: "Guarde os brinquedos na caixa ou na prateleira.", stars: 1 },
  { id: "mochila-todo-dia", icon: "🎒", title: "Arrumar a mochila", desc: "Deixe a mochila prontinha para amanhã, com ajuda do Papai Otílio.", stars: 1 },
  { id: "almocar-sem-celular", icon: "🍽️", title: "Almoçar sem celular", desc: "Na hora do almoço, deixe o celular guardado e coma prestando atenção na comida e na conversa.", stars: 2 },
  { id: "jantar-sem-celular", icon: "🍽️", title: "Jantar sem celular", desc: "Na hora do jantar, deixe o celular guardado e coma prestando atenção na comida e na conversa.", stars: 2 },
];
for (let d = 1; d <= 28; d++) {
  for (const t of TAREFINHAS_ROTINA) {
    if (!HOME_BASE[d].some((m) => m.id === t.id)) HOME_BASE[d].push({ ...t });
  }
}

// Missões de estudo adaptadas por idade (Yuna 5 anos, Alícia 6 anos),
// repetindo toda semana. Cidade: São Pedro da Aldeia, RJ.
type StudyMission = { id: string; icon: string; title: string; desc: string; stars: number; reveal: string };
function studySet(pergunta: [string,string][], detetive: [string,string][], matematica: [string,string][]): Record<number, StudyMission[]> {
  const out: Record<number, StudyMission[]> = {};
  for (let d = 1; d <= 7; d++) out[d] = [
    { id: "pergunta-misteriosa", icon: "🔎", title: "Pergunta Misteriosa", stars: 5, desc: pergunta[d-1][0], reveal: pergunta[d-1][1] },
    { id: "detetive-historia", icon: "🕵️", title: "Detetive da História", stars: 5, desc: detetive[d-1][0], reveal: detetive[d-1][1] },
    { id: "matematica-vida-real", icon: "🧮", title: "Matemática da Vida Real", stars: 4, desc: matematica[d-1][0], reveal: matematica[d-1][1] },
  ];
  return out;
}
const STUDY_MISSIONS: Record<string, Record<number, StudyMission[]>> = {
  yuna: studySet(
    [["Por que o céu é azul? Chute, desenhe o céu e só depois confira. Tire foto do desenho!","A luz do sol se espalha no ar e a cor azul aparece por todo o céu!"],
     ["Por que a lua aparece de noite? Desenhe a lua e as estrelinhas e depois confira!","A lua brilha com a luz do sol e aparece no céu escuro da noite."],
     ["Do que a plantinha precisa para crescer? Desenhe uma plantinha feliz e depois confira!","A plantinha precisa de água, luz do sol e carinho."],
     ["O que acontece com o gelo fora da geladeira? Desenhe o gelo derretendo e depois confira!","O gelo esquenta, derrete e vira água de novo."],
     ["Por que a gente vê o clarão antes do barulho do trovão? Desenhe a chuva e depois confira!","A luz é bem rapidinha e chega aos olhos antes do som."],
     ["Por que a água da lagoa é salgadinha? Desenhe a lagoa e depois confira!","A Lagoa de Araruama tem muita água com sal, mais salgada até que o mar!"],
     ["Por que a sombra muda de lugar? Desenhe o sol e a sua sombra e depois confira!","A Terra gira, o sol parece andar no céu e a sombra anda junto."]],
    [["Pista: a sua cidade tem uma lagoa bem grande e salgadinha. Como ela se chama? Desenhe a lagoa e conte ao Papai Otílio!","É a Lagoa de Araruama, a maior lagoa salgada do mundo!"],
     ["Pista: o nome da sua cidade é São Pedro da... o quê? Desenhe a sua casinha e conte ao Papai Otílio!","São Pedro da Aldeia! Aldeia era o nome do povoado onde a cidade nasceu, há muito tempo."],
     ["Pista: na lagoa, o sol ajuda a fazer um tempero branquinho. O que é? Desenhe e conte ao Papai Otílio!","É o sal! O sol seca a água da lagoa nas salinas e o sal branquinho fica."],
     ["Pista: há muito tempo, quem já morava aqui eram os povos... Desenhe e conte ao Papai Otílio!","Os povos indígenas já moravam aqui muito antes de a cidade existir."],
     ["Pista: na sua cidade tem uma casinha toda enfeitada de cacos coloridos, a Casa da... Desenhe uma casinha colorida!","Casa da Flor! Um senhor chamado Gabriel fez a casa com cacos e transformou em flor."],
     ["Pista: São Pedro da Aldeia fica em qual estado? Desenhe a bandeira do Brasil e conte ao Papai Otílio!","No Rio de Janeiro, na Região dos Lagos!"],
     ["Pista: uma árvore de madeira vermelha deu nome ao nosso país. Desenhe a árvore e conte ao Papai Otílio!","É o pau-brasil! Foi dele que veio o nome Brasil."]],
    [["Desenhe 3 bolinhas e depois mais 2 bolinhas. Quantas bolinhas são ao todo? Tire foto!","3 + 2 = 5 bolinhas!"],
     ["Desenhe 4 estrelinhas e risque 1. Quantas sobraram? Tire foto!","4 − 1 = 3 estrelinhas."],
     ["Desenhe 5 dedinhos da mão e conte em voz alta: 1, 2, 3, 4, 5. Tire foto do desenho!","São 5 dedinhos em cada mão!"],
     ["Você tem 2 lápis e ganha mais 2. Desenhe os lápis e conte quantos são. Tire foto!","2 + 2 = 4 lápis."],
     ["Desenhe 6 conchinhas e pinte 3 de rosa. Quantas ficaram sem pintar? Tire foto!","6 − 3 = 3 conchinhas sem pintar."],
     ["Desenhe 7 florzinhas e conte uma por uma, devagarinho. Tire foto!","São 7 florzinhas!"],
     ["Desenhe 8 bolinhas e junte em duplinhas. Quantas duplinhas você fez? Tire foto!","8 bolinhas fazem 4 duplinhas."]],
  ),
  alicia: studySet(
    [["Por que o céu é azul? Primeiro chute, desenhe e só depois confira. Tire foto!","A luz do sol tem todas as cores. No ar, a cor azul se espalha para todos os lados e o céu fica azul."],
     ["Por que a lua muda de formato? Desenhe a lua de três jeitos e depois confira!","A lua não muda: o sol ilumina uma parte dela e a gente vê essa parte de jeitos diferentes."],
     ["Por que as plantas precisam do sol? Desenhe uma planta crescendo e depois confira!","Com luz do sol, água e ar, a planta faz a própria comida e cresce."],
     ["Por que o gelo derrete fora do congelador? Desenhe e depois confira!","O gelo é água bem gelada. Quando esquenta, derrete e volta a ser água."],
     ["Por que vemos o relâmpago antes de ouvir o trovão? Desenhe a tempestade e depois confira!","A luz viaja muito mais rápido que o som, por isso o clarão chega primeiro."],
     ["Por que a Lagoa de Araruama é tão salgada? Desenhe a lagoa e depois confira!","Ela recebe pouca água doce e o sol evapora muita água, então o sal fica concentrado."],
     ["Por que a sombra muda de lugar durante o dia? Desenhe o sol de manhã e de tarde e depois confira!","A Terra gira, o sol parece mudar de lugar no céu e a sombra muda junto."]],
    [["Pista: a sua cidade nasceu como uma aldeia há mais de 400 anos, em 1617. Quem fundou a aldeia? Desenhe e conte ao Papai Otílio!","Os padres jesuítas fundaram a Aldeia de São Pedro em 1617."],
     ["Pista: a igreja antiga do centro da cidade se chama Igreja Matriz de... Desenhe a igreja e conte ao Papai Otílio!","Igreja Matriz de São Pedro, construída pelos jesuítas."],
     ["Pista: nas salinas da lagoa, o sol ajuda a fazer um tempero branquinho. Como ele aparece? Desenhe a salina!","É o sal: o sol seca a água da Lagoa de Araruama e o sal fica."],
     ["Pista: muito antes da cidade, quem já morava na beira da lagoa? Desenhe e conte ao Papai Otílio!","Os povos indígenas já viviam aqui muito antes de 1617."],
     ["Pista: um artista da sua cidade fez uma casa toda de cacos coloridos. Como ela se chama e quem fez? Desenhe!","Casa da Flor, feita por Gabriel Joaquim dos Santos com cacos que ele juntava."],
     ["Pista: São Pedro da Aldeia só virou cidade em 1929. Antes, ela fazia parte de qual cidade vizinha? Desenhe o mapa!","Ela se separou de Cabo Frio e depois virou cidade em 1929."],
     ["Pista: uma árvore de madeira avermelhada deu nome ao Brasil. Que árvore é essa? Desenhe e conte ao Papai Otílio!","É o pau-brasil, usado para fazer tinta vermelha."]],
    [["Mercadinho: um suco custa 4 reais e um biscoito, 6 reais. Quanto custa tudo? Resolva no papel e fotografe!","4 + 6 = 10 reais."],
     ["Você tem 12 adesivos e dá 5 para a sua irmã. Quantos sobram? Desenhe e fotografe!","12 − 5 = 7 adesivos."],
     ["São 3 pacotinhos com 4 balas cada um. Quantas balas ao todo? Desenhe e fotografe!","4 + 4 + 4 = 12 balas."],
     ["Um brinquedo custa 17 reais e você pagou com 20. Quanto volta de troco? Desenhe as moedas e fotografe!","20 − 17 = 3 reais de troco."],
     ["Conte de 2 em 2 até 20 no papel: 2, 4, 6... Tire foto da contagem!","2, 4, 6, 8, 10, 12, 14, 16, 18, 20!"],
     ["Você juntou 15 conchinhas e achou mais 5 na lagoa. Quantas são agora? Desenhe e fotografe!","15 + 5 = 20 conchinhas."],
     ["Divida 12 morangos igualzinho entre você e a sua irmã. Quantos cada uma ganha? Desenhe e fotografe!","12 dividido por 2 é 6. Cada uma ganha 6 morangos."]],
  ),
};
STUDY_MISSIONS.yuna[8] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a vaca faz muuu e come capim o dia todo? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "A vaca é herbívora: come plantas e mastiga devagarinho para aproveitar bem o capim."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem acorda cedinho para tirar leite e cuidar dos animais da fazenda? Desenhe e conte ao Papai Otílio!", "reveal": "O fazendeiro e a fazendeira cuidam dos animais e das plantações."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 2 bolinhas e depois mais 1. Quantas são ao todo? Tire foto!", "reveal": "2 + 1 = 3 bolinhas!"}];
STUDY_MISSIONS.yuna[9] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a onda vem e volta na praia? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "O vento empurra a água do mar e forma as ondas, que quebram na areia e voltam."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem sai de barco antes do sol nascer para trazer peixe fresquinho? Desenhe e conte ao Papai Otílio!", "reveal": "O pescador, que conhece o mar e o tempo como ninguém."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 6 estrelinhas e risque 2. Quantas sobraram? Tire foto!", "reveal": "6 − 2 = 4 estrelinhas."}];
STUDY_MISSIONS.yuna[10] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Como a abelha ajuda a flor? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "A abelha leva o pólen de flor em flor, e assim nascem sementes e frutos."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual bichinho amarelo e preto faz mel e ajuda as flores? Desenhe e conte ao Papai Otílio!", "reveal": "A abelha! Ela faz mel e leva pólen de flor em flor."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 4 bolinhas e depois mais 3. Quantas são ao todo? Tire foto!", "reveal": "4 + 3 = 7 bolinhas!"}];
STUDY_MISSIONS.yuna[11] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "De onde vem a água da chuva? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "A água evapora, forma nuvens e depois cai de volta como chuva."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que cai do céu, molha a terra e enche a lagoa? Desenhe e conte ao Papai Otílio!", "reveal": "A chuva, que vem das nuvens."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 8 estrelinhas e risque 1. Quantas sobraram? Tire foto!", "reveal": "8 − 1 = 7 estrelinhas."}];
STUDY_MISSIONS.yuna[12] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o sapo pula tão longe? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "As pernas traseiras do sapo são fortes e funcionam como molas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual floresta rica em animais fica perto do litoral brasileiro? Desenhe e conte ao Papai Otílio!", "reveal": "A Mata Atlântica, casa de micos, tucanos e preguiças."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 2 bolinhas e depois mais 2. Quantas são ao todo? Tire foto!", "reveal": "2 + 2 = 4 bolinhas!"}];
STUDY_MISSIONS.yuna[13] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que as estrelas só aparecem de noite? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "De dia, a luz forte do sol esconde o brilho fraquinho das estrelas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que os navegadores antigos olhavam para achar o caminho no mar? Desenhe e conte ao Papai Otílio!", "reveal": "As estrelas, que desenham caminhos no céu da noite."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 5 estrelinhas e risque 3. Quantas sobraram? Tire foto!", "reveal": "5 − 3 = 2 estrelinhas."}];
STUDY_MISSIONS.yuna[14] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o pintinho nasce do ovo? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Dentro do ovo, o pintinho cresce protegido até estar pronto para sair."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: como se chama o bebê da galinha que sai do ovo? Desenhe e conte ao Papai Otílio!", "reveal": "Pintinho! Ele nasce amarelinho e piando."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 4 bolinhas e depois mais 1. Quantas são ao todo? Tire foto!", "reveal": "4 + 1 = 5 bolinhas!"}];
STUDY_MISSIONS.yuna[15] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a gente precisa dormir? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Dormindo, o corpo descansa e a cabeça guarda o que aprendeu no dia."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem ensina as crianças a ler e escrever na escola? Desenhe e conte ao Papai Otílio!", "reveal": "A professora e o professor, com muita paciência."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 7 estrelinhas e risque 2. Quantas sobraram? Tire foto!", "reveal": "7 − 2 = 5 estrelinhas."}];
STUDY_MISSIONS.yuna[16] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a casa tem telhado inclinado? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Para a água da chuva escorrer e não ficar parada em cima da casa."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: A aldeia nasceu em 1617 com os padres jesuítas, a Igreja Matriz de São Pedro é bem antiga e a Casa da Flor é um tesouro da cidade. Qual construção antiga da sua cidade você conhece? Desenhe e c", "reveal": "As construções antigas contam a história de São Pedro da Aldeia."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 2 bolinhas e depois mais 3. Quantas são ao todo? Tire foto!", "reveal": "2 + 3 = 5 bolinhas!"}];
STUDY_MISSIONS.yuna[17] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "De onde vem o algodão da camiseta? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "De uma plantinha que dá bolinhas brancas e macias, o algodoeiro."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: de qual plantinha vem o tecido macio da camiseta? Desenhe e conte ao Papai Otílio!", "reveal": "Do algodoeiro, que dá bolinhas brancas de algodão."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 9 estrelinhas e risque 1. Quantas sobraram? Tire foto!", "reveal": "9 − 1 = 8 estrelinhas."}];
STUDY_MISSIONS.yuna[18] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a pipa voa? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "O vento empurra a pipa para cima e a linha segura ela no céu."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual brinquedo antigo voa no céu segurado por uma linha? Desenhe e conte ao Papai Otílio!", "reveal": "A pipa, também chamada de papagaio em alguns lugares."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 4 bolinhas e depois mais 2. Quantas são ao todo? Tire foto!", "reveal": "4 + 2 = 6 bolinhas!"}];
STUDY_MISSIONS.yuna[19] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a bicicleta não cai andando? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Andando, as rodas girando ajudam a manter o equilíbrio."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual transporte anda sobre trilhos fazendo piuí? Desenhe e conte ao Papai Otílio!", "reveal": "O trem, que carrega muita gente e carga."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 6 estrelinhas e risque 3. Quantas sobraram? Tire foto!", "reveal": "6 − 3 = 3 estrelinhas."}];
STUDY_MISSIONS.yuna[20] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o bombeiro usa roupa especial? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Para se proteger do fogo e do calor enquanto ajuda as pessoas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem apaga incêndios e salva pessoas e animais? Desenhe e conte ao Papai Otílio!", "reveal": "O bombeiro, sempre pronto para ajudar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 2 bolinhas e depois mais 1. Quantas são ao todo? Tire foto!", "reveal": "2 + 1 = 3 bolinhas!"}];
STUDY_MISSIONS.yuna[21] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a rua tem faixa de pedestre? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Para as pessoas atravessarem com segurança, no lugar certo."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual é o nome da cidade onde você mora e do estado dela? Desenhe e conte ao Papai Otílio!", "reveal": "São Pedro da Aldeia, no estado do Rio de Janeiro."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 8 estrelinhas e risque 2. Quantas sobraram? Tire foto!", "reveal": "8 − 2 = 6 estrelinhas."}];
STUDY_MISSIONS.yuna[22] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o coração bate mais rápido correndo? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "O corpo precisa de mais oxigênio e o coração trabalha mais depressa."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem são as pessoas que cuidam da gente desde bebê? Desenhe e conte ao Papai Otílio!", "reveal": "A família: mãe, pai, avós e quem ama a gente."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 4 bolinhas e depois mais 3. Quantas são ao todo? Tire foto!", "reveal": "4 + 3 = 7 bolinhas!"}];
STUDY_MISSIONS.yuna[23] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que escovar os dentes? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Para tirar a sujeirinha e evitar cáries e dor de dente."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que devemos lavar antes de comer para espantar micróbios? Desenhe e conte ao Papai Otílio!", "reveal": "As mãos, com água e sabonete."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 5 estrelinhas e risque 1. Quantas sobraram? Tire foto!", "reveal": "5 − 1 = 4 estrelinhas."}];
STUDY_MISSIONS.yuna[24] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que suamos quando faz calor? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "O suor ajuda o corpo a esfriar, igual a um ar-condicionado natural."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual esporte é jogado com os pés e uma bola na praia? Desenhe e conte ao Papai Otílio!", "reveal": "O futevôlei e o futebol de areia são queridinhos da praia."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 2 bolinhas e depois mais 2. Quantas são ao todo? Tire foto!", "reveal": "2 + 2 = 4 bolinhas!"}];
STUDY_MISSIONS.yuna[25] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Como o tambor faz som? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "A pele do tambor vibra quando a gente bate, e a vibração vira som."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual ritmo brasileiro faz todo mundo sambar no carnaval? Desenhe e conte ao Papai Otílio!", "reveal": "O samba, com tamborim, cuíca e muita alegria."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 7 estrelinhas e risque 3. Quantas sobraram? Tire foto!", "reveal": "7 − 3 = 4 estrelinhas."}];
STUDY_MISSIONS.yuna[26] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o caranguejo anda de lado? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "As perninhas dele dobram de um jeito que empurra o corpo para o lado."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual lagoa enorme e salgadinha fica na Região dos Lagos? Desenhe e conte ao Papai Otílio!", "reveal": "A Lagoa de Araruama, a maior lagoa salgada do mundo."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 4 bolinhas e depois mais 1. Quantas são ao todo? Tire foto!", "reveal": "4 + 1 = 5 bolinhas!"}];
STUDY_MISSIONS.yuna[27] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que separar o lixo? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "Para reciclar papel, plástico e vidro e não sujar a natureza."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que a gente faz com papel e plástico para não sujar o planeta? Desenhe e conte ao Papai Otílio!", "reveal": "Separa para reciclar e reaproveitar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 9 estrelinhas e risque 2. Quantas sobraram? Tire foto!", "reveal": "9 − 2 = 7 estrelinhas."}];
STUDY_MISSIONS.yuna[28] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o bolo cresce no forno? Chute, desenhe e só depois confira. Tire foto do desenho!", "reveal": "O fermento faz bolhinhas de ar que empurram a massa para cima."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quantas semanas de aventura você completou até aqui? Desenhe e conte ao Papai Otílio!", "reveal": "Quatro semanas inteirinhas de missões. Parabéns!"}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Desenhe 2 bolinhas e depois mais 3. Quantas são ao todo? Tire foto!", "reveal": "2 + 3 = 5 bolinhas!"}];
STUDY_MISSIONS.alicia[8] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a vaca faz muuu e come capim o dia todo? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "A vaca é herbívora: come plantas e mastiga devagarinho para aproveitar bem o capim."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem acorda cedinho para tirar leite e cuidar dos animais da fazenda? Desenhe e conte ao Papai Otílio!", "reveal": "O fazendeiro e a fazendeira cuidam dos animais e das plantações."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 2 reais e outro 4 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "2 + 4 = 6 reais."}];
STUDY_MISSIONS.alicia[9] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a onda vem e volta na praia? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "O vento empurra a água do mar e forma as ondas, que quebram na areia e voltam."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem sai de barco antes do sol nascer para trazer peixe fresquinho? Desenhe e conte ao Papai Otílio!", "reveal": "O pescador, que conhece o mar e o tempo como ninguém."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 12 adesivos e dá 3 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "12 − 3 = 9 adesivos."}];
STUDY_MISSIONS.alicia[10] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Como a abelha ajuda a flor? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "A abelha leva o pólen de flor em flor, e assim nascem sementes e frutos."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual bichinho amarelo e preto faz mel e ajuda as flores? Desenhe e conte ao Papai Otílio!", "reveal": "A abelha! Ela faz mel e leva pólen de flor em flor."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 5 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "5 + 5 + 5 = 15 balas."}];
STUDY_MISSIONS.alicia[11] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "De onde vem a água da chuva? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "A água evapora, forma nuvens e depois cai de volta como chuva."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que cai do céu, molha a terra e enche a lagoa? Desenhe e conte ao Papai Otílio!", "reveal": "A chuva, que vem das nuvens."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 5 reais e outro 4 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "5 + 4 = 9 reais."}];
STUDY_MISSIONS.alicia[12] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o sapo pula tão longe? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "As pernas traseiras do sapo são fortes e funcionam como molas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual floresta rica em animais fica perto do litoral brasileiro? Desenhe e conte ao Papai Otílio!", "reveal": "A Mata Atlântica, casa de micos, tucanos e preguiças."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 15 adesivos e dá 6 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "15 − 6 = 9 adesivos."}];
STUDY_MISSIONS.alicia[13] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que as estrelas só aparecem de noite? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "De dia, a luz forte do sol esconde o brilho fraquinho das estrelas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que os navegadores antigos olhavam para achar o caminho no mar? Desenhe e conte ao Papai Otílio!", "reveal": "As estrelas, que desenham caminhos no céu da noite."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 3 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "3 + 3 + 3 = 9 balas."}];
STUDY_MISSIONS.alicia[14] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o pintinho nasce do ovo? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Dentro do ovo, o pintinho cresce protegido até estar pronto para sair."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: como se chama o bebê da galinha que sai do ovo? Desenhe e conte ao Papai Otílio!", "reveal": "Pintinho! Ele nasce amarelinho e piando."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 3 reais e outro 9 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "3 + 9 = 12 reais."}];
STUDY_MISSIONS.alicia[15] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a gente precisa dormir? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Dormindo, o corpo descansa e a cabeça guarda o que aprendeu no dia."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem ensina as crianças a ler e escrever na escola? Desenhe e conte ao Papai Otílio!", "reveal": "A professora e o professor, com muita paciência."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 18 adesivos e dá 4 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "18 − 4 = 14 adesivos."}];
STUDY_MISSIONS.alicia[16] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a casa tem telhado inclinado? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Para a água da chuva escorrer e não ficar parada em cima da casa."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: A aldeia nasceu em 1617 com os padres jesuítas, a Igreja Matriz de São Pedro é bem antiga e a Casa da Flor é um tesouro da cidade. Qual construção antiga da sua cidade você conhece? Desenhe e c", "reveal": "As construções antigas contam a história de São Pedro da Aldeia."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 6 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "6 + 6 + 6 = 18 balas."}];
STUDY_MISSIONS.alicia[17] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "De onde vem o algodão da camiseta? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "De uma plantinha que dá bolinhas brancas e macias, o algodoeiro."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: de qual plantinha vem o tecido macio da camiseta? Desenhe e conte ao Papai Otílio!", "reveal": "Do algodoeiro, que dá bolinhas brancas de algodão."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 6 reais e outro 1 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "6 + 1 = 7 reais."}];
STUDY_MISSIONS.alicia[18] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a pipa voa? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "O vento empurra a pipa para cima e a linha segura ela no céu."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual brinquedo antigo voa no céu segurado por uma linha? Desenhe e conte ao Papai Otílio!", "reveal": "A pipa, também chamada de papagaio em alguns lugares."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 13 adesivos e dá 2 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "13 − 2 = 11 adesivos."}];
STUDY_MISSIONS.alicia[19] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a bicicleta não cai andando? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Andando, as rodas girando ajudam a manter o equilíbrio."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual transporte anda sobre trilhos fazendo piuí? Desenhe e conte ao Papai Otílio!", "reveal": "O trem, que carrega muita gente e carga."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 4 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "4 + 4 + 4 = 12 balas."}];
STUDY_MISSIONS.alicia[20] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o bombeiro usa roupa especial? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Para se proteger do fogo e do calor enquanto ajuda as pessoas."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem apaga incêndios e salva pessoas e animais? Desenhe e conte ao Papai Otílio!", "reveal": "O bombeiro, sempre pronto para ajudar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 4 reais e outro 6 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "4 + 6 = 10 reais."}];
STUDY_MISSIONS.alicia[21] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que a rua tem faixa de pedestre? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Para as pessoas atravessarem com segurança, no lugar certo."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual é o nome da cidade onde você mora e do estado dela? Desenhe e conte ao Papai Otílio!", "reveal": "São Pedro da Aldeia, no estado do Rio de Janeiro."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 16 adesivos e dá 5 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "16 − 5 = 11 adesivos."}];
STUDY_MISSIONS.alicia[22] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o coração bate mais rápido correndo? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "O corpo precisa de mais oxigênio e o coração trabalha mais depressa."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quem são as pessoas que cuidam da gente desde bebê? Desenhe e conte ao Papai Otílio!", "reveal": "A família: mãe, pai, avós e quem ama a gente."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 7 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "7 + 7 + 7 = 21 balas."}];
STUDY_MISSIONS.alicia[23] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que escovar os dentes? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Para tirar a sujeirinha e evitar cáries e dor de dente."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que devemos lavar antes de comer para espantar micróbios? Desenhe e conte ao Papai Otílio!", "reveal": "As mãos, com água e sabonete."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 2 reais e outro 11 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "2 + 11 = 13 reais."}];
STUDY_MISSIONS.alicia[24] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que suamos quando faz calor? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "O suor ajuda o corpo a esfriar, igual a um ar-condicionado natural."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual esporte é jogado com os pés e uma bola na praia? Desenhe e conte ao Papai Otílio!", "reveal": "O futevôlei e o futebol de areia são queridinhos da praia."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 11 adesivos e dá 3 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "11 − 3 = 8 adesivos."}];
STUDY_MISSIONS.alicia[25] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Como o tambor faz som? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "A pele do tambor vibra quando a gente bate, e a vibração vira som."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual ritmo brasileiro faz todo mundo sambar no carnaval? Desenhe e conte ao Papai Otílio!", "reveal": "O samba, com tamborim, cuíca e muita alegria."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 5 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "5 + 5 + 5 = 15 balas."}];
STUDY_MISSIONS.alicia[26] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o caranguejo anda de lado? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "As perninhas dele dobram de um jeito que empurra o corpo para o lado."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: qual lagoa enorme e salgadinha fica na Região dos Lagos? Desenhe e conte ao Papai Otílio!", "reveal": "A Lagoa de Araruama, a maior lagoa salgada do mundo."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Mercadinho: um item custa 5 reais e outro 3 reais. Quanto custa tudo? Resolva no papel e fotografe!", "reveal": "5 + 3 = 8 reais."}];
STUDY_MISSIONS.alicia[27] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que separar o lixo? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "Para reciclar papel, plástico e vidro e não sujar a natureza."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: o que a gente faz com papel e plástico para não sujar o planeta? Desenhe e conte ao Papai Otílio!", "reveal": "Separa para reciclar e reaproveitar."}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "Você tem 14 adesivos e dá 6 para a sua irmã. Quantos sobram? Desenhe e fotografe!", "reveal": "14 − 6 = 8 adesivos."}];
STUDY_MISSIONS.alicia[28] = [{"id": "pergunta-misteriosa", "icon": "🔎", "title": "Pergunta Misteriosa", "stars": 5, "desc": "Por que o bolo cresce no forno? Primeiro chute, desenhe e só depois confira. Tire foto!", "reveal": "O fermento faz bolhinhas de ar que empurram a massa para cima."}, {"id": "detetive-historia", "icon": "🕵️", "title": "Detetive da História", "stars": 5, "desc": "Pista: quantas semanas de aventura você completou até aqui? Desenhe e conte ao Papai Otílio!", "reveal": "Quatro semanas inteirinhas de missões. Parabéns!"}, {"id": "matematica-vida-real", "icon": "🧮", "title": "Matemática da Vida Real", "stars": 4, "desc": "São 3 pacotinhos com 3 balas cada um. Quantas balas ao todo? Desenhe e fotografe!", "reveal": "3 + 3 + 3 = 9 balas."}];
const STUDY_IDS = new Set(["pergunta-misteriosa", "detetive-historia", "matematica-vida-real"]);
// Tarefinhas de rotina que repetem toda semana (decisão de Felipe em
// 19/12/2026, para a recompensa "Lanche do sábado" de 250 estrelas poder
// se repetir): as de rotina de todos os dias mais escovar os dentes e
// desenhar para o papai / ler uma historinha. Editar nome ou estrelas no
// painel do pai mantém a repetição, porque ela é pelo id da tarefinha.
const ROUTINE_IDS = new Set<string>([
  ...TAREFINHAS_ROTINA.map((t) => t.id),
  "escovar-dentes", "desenhar-papai-otilio", "ler-historinha",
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
function homeDefaults(profile: string): Record<number, any[]> {
  const out: Record<number, any[]> = {};
  for (let d = 1; d <= 28; d++) {
    out[d] = JSON.parse(JSON.stringify(HOME_BASE[d]));
    for (const t of STUDY_MISSIONS[profile][d]) if (!out[d].some((m: any) => m.id === t.id)) out[d].push({ ...t });
  }
  return out;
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
function defaultState(profile: string): any {
  const days: any = {}, games: any = {};
  for (let d = 1; d <= 28; d++) {
    days[d] = emptyDay();
    for (const m of DAYS[d].home) days[d].home[m] = { status: "pending", photoId: null, awarded: false, at: null };
    games[d] = { memory: false, quiz: false, spell: false, portugues: false, ciencias: false, cabofrio: false };
  }
  const missions = homeDefaults(profile);
  for (let d = 1; d <= 28; d++)
    for (const m of missions[d])
      if (!days[d].home[m.id]) days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
  return {
    version: 1, childName: PROFILES[profile].name, unlockedDay: 1, soundOn: true,
    homeMissions: missions, profileId: profile, profileAge: PROFILES[profile].age,
    stars: 0, totalStarsEarned: 0, coins: 0, totalCoinsEarned: 0,
    avatar: { skin: 1, hair: 0, hairColor: 0, outfit: 0, accessory: "", owned: [] as string[] },
    pet: { type: "gato", name: "", accessory: "", owned: [] as string[] },
    avatar3d: { skin: 1, outfit: "vestido", outfitColor: "rosa", hair: "solto", hairColor: "castanho", accessory: "laco", shoes: "rosa", pet: "gato", owned: [] as string[] },
    days, games,
    rewards: [
      { id: "filme", icon: "🎬", title: "Filme em família", cost: 30 },
      { id: "praca", icon: "🛝", title: "Passeio na praça", cost: 40 },
      { id: "sorvete", icon: "🍦", title: "Sorvete especial", cost: 50 },
      { id: "jogos", icon: "🎲", title: "Noite de jogos", cost: 60 },
      { id: "livro", icon: "📚", title: "Um livro novo", cost: 80 },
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
let states: Record<string, any> = {};
let currentProfile = "yuna";
let state: any = null;
function loadProfile(profile: string, loaded: any): any {
  const base = defaultState(profile);
  if (!loaded || typeof loaded !== "object") return base;
  const st = { ...base, ...loaded, profileId: profile, profileAge: PROFILES[profile].age };
  st.days = {}; st.games = {}; st.homeMissions = {};
  for (let d = 1; d <= 28; d++) {
    st.days[d] = { ...base.days[d], ...(loaded.days?.[d] || {}) };
    st.days[d].english = { ...base.days[d].english, ...(loaded.days?.[d]?.english || {}) };
    st.days[d].spanish = { ...base.days[d].spanish, ...(loaded.days?.[d]?.spanish || {}) };
    st.days[d].home = { ...base.days[d].home, ...(loaded.days?.[d]?.home || {}) };
    st.games[d] = { ...base.games[d], ...(loaded.games?.[d] || {}) };
    const clean = cleanHomeMissions(loaded.homeMissions?.[d]);
    st.homeMissions[d] = clean || homeDefaults(profile)[d];
    for (const m of st.homeMissions[d]) if (!st.days[d].home[m.id]) st.days[d].home[m.id] = { status: "pending", photoId: null, awarded: false, at: null };
  }
  st.avatar = { ...base.avatar, ...(loaded.avatar || {}) };
  st.pet = { ...base.pet, ...(loaded.pet || {}) };
  if (!PET_TYPES.includes(st.pet.type)) st.pet.type = "gato";
  if (!Array.isArray(st.pet.owned)) st.pet.owned = [];
  st.avatar3d = { ...base.avatar3d, ...(loaded.avatar3d || {}) };
  if (!Array.isArray(st.avatar3d.owned)) st.avatar3d.owned = [];
  if (!Array.isArray(st.rewards)) st.rewards = base.rewards;
  if (!Array.isArray(st.photos)) st.photos = [];
  if (!Array.isArray(st.rewardRequests)) st.rewardRequests = [];
  st.stats = { ...base.stats, ...(loaded.stats || {}) };
  st.stats.areas = { ...base.stats.areas, ...(loaded.stats?.areas || {}) };
  if (!Array.isArray(st.stats.difficulties)) st.stats.difficulties = [];
  return st;
}
try {
  const loadedAll = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : {};
  for (const p of PROFILE_IDS) states[p] = loadProfile(p, loadedAll.profiles?.[p]);
} catch (e) {
  console.error("Falha ao ler state.json, começando do zero:", e);
  for (const p of PROFILE_IDS) states[p] = defaultState(p);
}
state = states[currentProfile];
function setProfile(profile: string) {
  currentProfile = PROFILE_IDS.includes(profile) ? profile : "yuna";
  state = states[currentProfile];
  return currentProfile;
}

function save() {
  state.updatedAt = new Date().toISOString();
  states[currentProfile] = state;
  const tmp = STATE_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify({ profiles: states }, null, 2));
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
  for (let d = 1; d <= 28; d++) {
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
  if (role === "child:yuna") return authOverrides["child-yuna"] || process.env.YUNA_CODE_HASH;
  if (role === "child:alicia") return authOverrides["child-alicia"] || process.env.ALICIA_CODE_HASH;
  return authOverrides.parent || process.env.PARENT_PIN_HASH;
}
function configured(): boolean {
  return Boolean(SESSION_SECRET && storedHash("child:yuna") && storedHash("child:alicia") && storedHash("parent"));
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
    if (!["child:yuna", "child:alicia", "parent"].includes(data.role)) return null;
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
function applyUnlockSchedule(): boolean {
  ensureWeekFields();
  if (state.blocked) return false;
  if (state.pendingDay && state.nextUnlockAt && Date.now() >= Date.parse(state.nextUnlockAt)) {
    state.unlockedDay = Math.max(state.unlockedDay, state.pendingDay);
    state.maxUnlockedDay = Math.max(state.maxUnlockedDay, state.unlockedDay);
    state.lastUnlockedDay = state.pendingDay;
    state.lastUnlockedAt = new Date().toISOString();
    state.pendingDay = null; state.nextUnlockAt = null;
    save();
    return true;
  }
  return false;
}

function maybeUnlockNext(day: number) {
  ensureWeekFields();
  if (!coreDone(day)) return;
  if (day >= 28) {
    if (state.releasedWeeks <= 4 && !state.blocked) { state.blocked = true; state.blockedAt = new Date().toISOString(); }
    return;
  }
  const next = day + 1;
  if (state.maxUnlockedDay >= next) return;
  if (!state.pendingDay) {
    state.pendingDay = next;
    state.nextUnlockAt = nextSixAmSP();
  }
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

    // Na primeira visita da semana nova, as tarefinhas de rotina voltam
    // nos dois perfis, sem misturar o progresso das irmãs.
    for (const p of PROFILE_IDS) { setProfile(p); rolloverRoutineWeek();
    applyUnlockSchedule(); }
    setProfile("yuna");

    if (path === "/health") return json({ ok: true, configured: configured(), versao: "otilio-tela-branca-corrigida-20261219", perfis: PROFILE_IDS, semanaRotina: states.yuna.routineWeek });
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
      if (!configured())
        return err("A página ainda não foi configurada. Avise o pai.", 503);
      const ip = srv.requestIP(req)?.address || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
      if (loginBlocked(ip)) return err("Muitas tentativas. Espere 15 minutos e tente de novo.", 429);
      const wanted = body.role === "parent" ? "parent" : "child:" + (PROFILE_IDS.includes(body.profile) ? body.profile : "yuna");
      const code = String(body.code || "");
      if (!verifyCode(code, storedHash(wanted))) {
        recordLoginFail(ip);
        await Bun.sleep(600);
        return err(wanted === "parent" ? "Senha incorreta." : "Código incorreto. Confira e tente de novo.", 401);
      }
      loginFails.delete(ip);
      return json({ ok: true, role: wanted, profile: wanted === "parent" ? "yuna" : wanted.slice(6) }, 200, { "Set-Cookie": `sessao=${encodeURIComponent(makeSession(wanted))}; ${cookieAttrs}` });
    }
    if (path === "/api/logout" && method === "POST") {
      return json({ ok: true }, 200, { "Set-Cookie": `sessao=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}` });
    }
    if (!role) return err("Faça login para continuar.", 401);
    // Criança fica presa ao próprio perfil; o pai alterna com ?perfil= ou body.perfil.
    const requestedProfile = url.searchParams.get("perfil") || body.perfil || req.headers.get("x-perfil") || "yuna";
    const profile = role === "parent" ? setProfile(String(requestedProfile)) : setProfile(role.slice(6));
    if (path === "/api/me" && method === "GET") return json({ role, profile, profiles: PROFILE_IDS.map((id) => ({ id, ...PROFILES[id] })) });
    if (path === "/api/state" && method === "GET") return json({ role, profile, profiles: PROFILE_IDS.map((id) => ({ id, ...PROFILES[id] })), state });
    // Perfil bloqueado ao fim da Semana 4: criança só lê o estado e sai.
    if (state.blocked && role !== "parent" && method !== "GET" && path !== "/api/logout")
      return err("As aventuras deste mês acabaram. Peça pro Papai e Mamãe liberar novas aventuras!", 403);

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
    const dayOk = Number.isInteger(day) && day >= 1 && day <= 28;
    const dayUnlocked = dayOk && day <= state.unlockedDay;

    // --- Tempo de uso (batimento do cliente, com teto) ---
    if (path === "/api/time" && method === "POST") {
      const secs = Math.min(120, Math.max(0, Number(body.seconds) || 0));
      if (role.startsWith("child:")) {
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
        const minWords = state.profileAge <= 5 ? 1 : 3;
        if (sentence.split(/\s+/).filter(Boolean).length < minWords) return err(`Escreva uma frase com pelo menos ${minWords} palavra${minWords > 1 ? "s" : ""}.`);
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
      if (kind === "home" && missionId && ROUTINE_IDS.has(missionId)) {
        const wk = weekKeySP();
        for (let dd = 1; dd <= 28; dd++) {
          if (dd === day) continue;
          const other = state.days[dd]?.home?.[missionId];
          if (other && other.week === wk && (other.status === "waiting" || other.status === "approved"))
            return err("Você já fez esta tarefinha nesta semana. Ela volta na semana que vem!", 409);
        }
      }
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
        if (decision === "approved" && !slot.awarded && !state.blocked) {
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
        const daysToApply = body.applyAll ? Array.from({length:28},(_,i)=>i+1) : [day];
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
        const which = body.which === "child" ? "child-" + currentProfile : "parent";
        const code = String(body.newCode || "");
        if (code.length < 4 || code.length > 64) return err("Use de 4 a 64 caracteres.");
        authOverrides[which] = hashCode(code);
        saveAuth();
        return json({ ok: true });
      }

      if (path === "/api/parent/reset") {
        if (body.confirm !== "ZERAR") return err('Digite ZERAR para confirmar.');
        for (const photo of state.photos) deletePhotoFile(photo);
        const keepName = state.childName, keepRewards = state.rewards, keepHome = state.homeMissions, keepSound = state.soundOn !== false;
        const keepPet = { type: state.pet?.type || "gato", name: state.pet?.name || "" };
        state = defaultState(currentProfile);
        states[currentProfile] = state;
        state.childName = keepName;
        state.rewards = keepRewards;
        state.homeMissions = keepHome;
        state.soundOn = keepSound;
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
console.log(`Minhas Aventuras do Papai Otílio no ar na porta ${server.port} (dados em ${DATA_DIR})`);
