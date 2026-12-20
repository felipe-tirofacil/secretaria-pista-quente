# Página Infantil Privada

Página privada para uma criança de 8 anos: 7 mundos (um por dia) com inglês e
espanhol (ouvir, ligar palavra à figura e montar frase), história
do Brasil com linha do tempo e pergunta, palavra culta do dia, missões de
casa (com tarefinhas iniciais de valor ajustável pelo pai no painel),
artes fora da tela com figuras demonstrativas de cada passo, jogos curtos, avatar e bichinho companheiro em seis duplas ilustradas (gatinho em fundo
rosa, cachorrinho em fundo azul, coelhinho em fundo lilás, passarinho em
fundo verde, tartaruguinha em fundo pêssego e hamster em fundo amarelo;
recortes em `public/assets/`, servidos só para quem fez login), com nome do
bichinho e acessórios desbloqueáveis com moedas ou estrelas, avatar 3D de blocos
interativo (cabeça, tronco, braços e pernas em blocos arredondados, cabelo e
roupas em camadas e bichinho também em blocos; girar com o dedo, trocar roupa, cor da roupa, cabelo, cor do
cabelo, laço/acessório, sapato, tom de pele e bichinho companheiro, com
itens desbloqueáveis por moedas/estrelas e escolha salva no servidor;
modelo em `public/avatar3d.js` com Three.js em `public/vendor/`, carregado
só ao abrir o avatar), estrelas/moedas/medalhas/recompensas e painel do pai.

Os sons do inglês, do espanhol (palavras e frases dos 7 dias) e da palavra culta são
arquivos MP3 próprios em `public/audio/`, servidos só para quem fez login;
a voz do navegador fica apenas como reserva se um arquivo falhar. Todas as
janelas (avatar, bichinho, painel do pai, área do pai e foto ampliada) abrem
em tela cheia no celular, com rolagem natural e fechar sempre visível.

O painel do pai reúne as opções do protótipo aprovado (resumo com tempo de
hoje e dias de missão, acertos por área com barras e ponto de atenção,
frases, aprovações com foto, galeria, recompensas editáveis com adicionar e
remover, nome dela, liberar mundos inclusive todos de uma vez, trocar
código/senha, zerar e a explicação do controle do celular) e a edição dos
afazeres de casa: texto, explicação, ícone, estrelas, ordem, adicionar e
remover, por dia ou para todos os dias, refletindo na guia Casa com foto e
aprovação. As janelas abrem em fluxo normal da página (não fixas sobre ela),
para o teclado do iPhone abrir e rolar até os campos editáveis.

Sem anúncios, sem chat, sem links externos. A página tem `noindex` e só abre
com código da criança ou senha do pai. Estado e fotos ficam no servidor, em
`DATA_DIR`, e as fotos só são servidas para quem fez login.

## Como rodar

Requer [Bun](https://bun.sh) (sem dependências para instalar).

```bash
bun server.ts
```

## Variáveis de ambiente

| Variável | Para que serve |
|---|---|
| `PORT` | Porta do servidor (a Railway define sozinha). Padrão: `3000`. |
| `DATA_DIR` | Pasta persistente do estado e das fotos. Na Railway, monte um volume e use `/data`. Padrão: `/data`. |
| `SESSION_SECRET` | Segredo que assina o cookie de login. Use um texto longo e aleatório. |
| `CHILD_CODE_HASH` | Hash scrypt do código da criança, no formato `saltHex:hashHex`. |
| `PARENT_PIN_HASH` | Hash scrypt da senha do pai, no mesmo formato. |

Os códigos em si **nunca** vão para o código nem para as variáveis: só os
hashes. Para gerar um hash (troque `SEU-CODIGO` pelo código escolhido, num
terminal seu, sem compartilhar):

```bash
bun -e 'const {randomBytes,scryptSync}=require("node:crypto");const s=randomBytes(16);console.log(s.toString("hex")+":"+scryptSync("SEU-CODIGO",s,64).toString("hex"))'
```

Gere um para o código da criança (`CHILD_CODE_HASH`) e outro para a senha do
pai (`PARENT_PIN_HASH`). Depois de entrar como pai, dá para trocar o código e
a senha pelo painel (engrenagem): a troca fica guardada em `DATA_DIR/auth.json`
e passa a valer no lugar das variáveis.

## Railway (quando for publicar)

1. Crie o serviço a partir desta pasta. O `railway.json` já define
   `bun server.ts` e o healthcheck em `/health`.
2. Adicione um **volume** montado em `/data` e defina `DATA_DIR=/data`,
   senão o progresso e as fotos somem a cada novo deploy.
3. Defina `SESSION_SECRET`, `CHILD_CODE_HASH` e `PARENT_PIN_HASH` nas
   variáveis do serviço.
4. Só então conecte o domínio. A página é privada: compartilhe o endereço só
   com a família.

## Regras do jogo (resumo)

- Cada dia vale 35 estrelas: Inglês 5, Espanhol 5, História 5, Palavra culta 3,
  Casa 6 (2 por missão, após aprovação do pai), Artes 6 (após aprovação) e
  Jogo do dia 5.
- Os jogos (memória em inglês, quiz, monte a palavra, português com
  caça-palavras, ciências e história de Cabo Frio) dão 10 moedas na
  primeira conclusão de cada tipo em cada dia. Moedas compram acessórios do
  avatar; estrelas trocam por recompensas (o pai entrega ou devolve).
- O próximo mundo abre ao terminar inglês, história e palavra culta do dia
  atual; o pai também pode liberar ou fechar mundos pelo painel.
- Foto de missão/arte é opcional, é reduzida no aparelho antes de enviar,
  tem prévia com trocar/apagar e fica `waiting` até o pai aprovar ou pedir
  para refazer. Estrelas só chegam na aprovação, uma única vez.
- Missões de estudo na guia Aprender, aprovadas por Felipe em 19/12/2026
  (só estas três): Pergunta Misteriosa (10 estrelas, ciências/curiosidade:
  ela chuta, desenha e só depois confere a resposta escondida), Detetive
  da História (10, pista de Cabo Frio ou do Brasil) e Matemática da Vida
  Real (8, mercadinho, troco, medidas e contagem de estrelas). Conteúdo
  diferente em cada um dos 7 dias, foto para aprovação do pai (que vê a
  resposta certa no painel) e repetição semanal igual às rotinas, sem
  duplicar estrela na mesma semana. Valores editáveis no painel do pai,
  em Afazeres de casa.
- As tarefinhas de rotina (comida dos gatinhos manhã/noite, acordar até
  10h, almoçar e jantar sem celular, escovar os dentes e desenhar para o
  papai / ler uma historinha) são do dia e voltam no dia seguinte
  (America/Sao_Paulo), sem apagar estrelas, fotos nem histórico, e sem
  ganhar duas vezes pela mesma tarefinha no mesmo dia. (Até 20/12/2026 a
  trava era semanal e ela não conseguia enviar a foto dos gatinhos no dia
  seguinte.) Tarefinha esperando aprovação na virada do dia vai para
  `routineArchive` e continua na lista do pai; ao aprovar, as estrelas
  daquele dia entram e a de hoje já está livre. Se o envio da foto
  falhar, a foto escolhida fica na tela com botão de tentar de novo.
  Editar nome/estrelas da tarefinha no painel mantém a repetição (ela é
  pelo id).
- Salinha de jogos: Última Carta!, Batalha Naval e Corrida da Corujinha
  têm, em cada jogo, dois botões grandes, "Jogar com o Papai" e "Jogar
  sozinha" contra o computador (corujinha nas cartas e no naval,
  bichinhos na corrida). Partidas sozinha ficam em lugares separados da
  partida com o pai, então uma chamada aberta nunca esconde o modo
  sozinha. Estrelas do modo sozinha são editáveis no painel e valem no
  mesmo teto diário de cada jogo.

## Segurança

- Cookie de sessão `HttpOnly`, assinado com HMAC-SHA256 (`SESSION_SECRET`),
  `SameSite=Lax` e `Secure` quando a conexão é HTTPS.
- Login com limite de 8 tentativas erradas por IP a cada 15 minutos.
- O servidor valida as respostas (inglês, história, palavra, jogos) e concede
  estrelas/moedas uma única vez por parte; aprovações, configurações e o
  "zerar" exigem login do pai.
- Cabeçalhos `noindex`, CSP sem origens externas, `X-Frame-Options: DENY`.

## Botão de atualizar e som (19/12/2026)

- Botões discretos no canto superior esquerdo: atualizar (recarrega
  furando o cache, mantendo o login; avisa se houver texto ou foto ainda
  não enviados) e som (pausa e retoma a trilha).
- Trilha infantil instrumental suave gerada no aparelho (WebAudio, sem
  arquivo externo), em loop, só depois do primeiro toque e do login;
  abaixa durante os áudios de palavra e frase. Barulhinhos curtos nos
  botões, com sons próprios para acerto, erro gentil, estrela, moeda,
  aprovação e abrir/fechar janela.
- No painel do pai, em Configurações, o interruptor "Som do aplicativo"
  liga e desliga trilha e barulhinhos daquele perfil; a escolha fica
  salva no servidor (`soundOn`) e a criança não consegue religar pelo
  botão de som o que o pai desligou.
- "Revisar meu dia" (19/12/2026): botão na tela inicial do dia e cartão
  na guia Aprender, com palavrinhas de inglês e espanhol para ouvir de
  novo, historinha com pergunta e resposta certa, palavra do dia com a
  frase dela, missões de estudo feitas com a resposta para relembrar,
  estrelas e moedas do dia e mini joguinho de ouvir e escolher a figura
  só com o conteúdo já aprendido. Revisar não dá estrela nem moeda de
  novo, não chama o servidor e respeita o som desligado no painel
  (ouvir só com o som ligado).

## Última Carta! — jogo de cartas pai e filha (20/12/2026)

Primeiro jogo da salinha "Jogar com o Papai" (cartão na tela inicial e na
guia Jogos; no painel do pai, a área "Jogar com a Yana"). Jogo nosso, com
nome e arte próprios, no espírito dos jogos de cartas coloridas, sem nome
nem cartas de marca registrada. Só nesta cópia por enquanto (teste);
Otílio e Lana entram depois da aprovação de Felipe.

- Pai contra filha, cada um no seu aparelho, em tempo real (a tela consulta
  o servidor a cada 1,5 segundo) ou por turnos: se um sair, a partida fica
  guardada no servidor (`ultima-carta.json` em `DATA_DIR`, separado do
  estado para a mão de um nunca ir ao aparelho do outro) e continua de
  onde parou. Sem chat, sem texto livre e sem convite público.
- Baralho nosso: 4 cores, números de 0 a 9, pular a vez, voltar (em dois
  jogadores o outro perde a vez), comprar duas, coringa que troca a cor e
  coringa de comprar quatro. Sete cartas para cada um, carta do meio
  sempre de número, só dá para tocar nas cartas que servem; sem carta,
  compra uma do monte e pode jogar a comprada ou passar a vez.
- Com uma carta só, botão grande "ÚLTIMA CARTA!" para gritar; quem esquecer
  e for pego pelo outro (depois de 4 segundos de graça) compra 2 cartas.
  Quem baixar todas primeiro ganha; placar de vitórias guardado, revanche
  na hora e encerrar a partida dos dois lados com confirmação.
- Terminar uma partida vale 5 estrelas uma vez por dia (America/Sao_Paulo),
  e mais 5 se ela ganhar; valores editáveis no painel do pai. Desistir não
  dá estrela nem entra no placar. Perfil bloqueado no fim da Semana 4
  bloqueia o jogo junto; o painel do pai continua abrindo.
- O servidor valida tudo (embaralhar, distribuir, jogada, vez, compra,
  castigo e vitória); toque duplo ou aparelho voltando do cache não duplica
  carta, estrela nem vitória. Sons próprios do jogo respeitam o interruptor
  "Som do aplicativo" do painel.

## 4 semanas (19/12/2026)
Semana 1 é a original; Semanas 2 a 4 têm missões novas por tema e idade.
O próximo dia só libera às 6h da manhã (America/Sao_Paulo) depois de
concluir inglês, história e palavra do dia, inclusive na virada de
semana. Ao concluir o Dia 7 da Semana 4, o perfil bloqueia na hora com o
botão flutuante "Peça pro Papai e Mamãe pagar o APP para liberar novas
aventuras", sem apagar nada, até Felipe mandar liberar novas semanas
(state.releasedWeeks / state.blocked). Painel do pai/mãe continua
acessível, sem liberação antecipada nem desbloqueio próprio.

## Lições com historinha e ajuda (20/12/2026)

Português, ciências e História de Cabo Frio deixaram de ser quiz direto:
cada lição começa com uma historinha curta ensinando o que vai ser
perguntado (com botão grande de ouvir, respeitando o interruptor de som
do painel) e a explicação de como funciona; ao responder, a explicação
aparece na mesma tela e ela só avança tocando em Continuar; ao errar,
não perde estrela nem moeda e pode tentar de novo aquela pergunta com
dica da corujinha e a opção tentada riscada. Terminar a lição vale as
mesmas 10 moedas uma vez por dia (e as estrelas do jogo do dia), sem reprovação
por nota e sem duplicar prêmio ao refazer. As missões de estudo
ganharam ouvir a missão, dica da corujinha e ouvir a resposta, sem
mudar valores nem a aprovação por foto. Versão no `/health`:
`licoes-cabofrio-20261220`.

## História da cidade e Coreano como matérias (20/12/2026)

História de Cabo Frio virou matéria de verdade, igual à História do
Brasil: cartão nas Missões do Dia ao lado dela e na guia Aprender,
historinha com botão de ouvir antes das perguntas, ajuda ao errar sem
reprovação e estrelas uma vez por dia no valor editável no painel
(padrão 5, `cityHistoryStars`), além das 10 moedas da lição. O atalho
na guia Jogos abre a mesma matéria, sem duplicar prêmio. Dia já feito
no joguinho antigo conta como matéria cumprida, sem estrela retroativa.

Coreano entrou como matéria de idioma igual a Inglês e Espanhol:
cartão nas Missões do Dia e na guia Aprender, 4 palavras por dia nas
4 semanas com hangul bem grande, pronúncia escrita do jeito que a
criança lê em português e significado, ouvir e repetir, escolher a
figura e montar a palavrinha, com ajuda ao errar. Estrelas uma vez por
dia no valor editável no painel (padrão 5, `koreanStars`). Sem voz
coreana no aparelho, a voz em português fala a pronúncia escrita, com
aviso, e a lição continua.

Nenhuma das duas trava o próximo dia: o `coreDone` continua inglês,
História do Brasil e palavra do dia, então o dia seguinte libera às
6h mesmo sem fazer as matérias novas, que continuam disponíveis
depois, sem punição. Versão no `/health`:
`historia-cidade-coreano-20261220`.

## Corrida com vários dedos, derrapada e sons (20/12/2026)

Controles da Corrida da Corujinha aceitam vários dedos ao mesmo tempo:
segurar o acelerador e tocar no item, virar ou derrapar com outro dedo
não solta nada, e usar item não reconstrói mais a tela. Também dá para
virar arrastando o dedo na pista. Derrapada com a traseira escorregando
para fora, kart andando de lado, faísca azul, dourada e laranja conforme
o tempo, turbinha de saída ao soltar, freio com ré curtinha e rodopio
com estrelinhas na banana. Música de corrida própria só durante a
corrida, motor que sobe com a velocidade, chiado da derrapada e sons de
item, banana, casquinha, estrela, raio, ultrapassagem, volta final,
vitória e derrota, tudo gerado no aparelho e respeitando o som do painel.
Versão no `/health`: `corrida-multidedo-20261220`.

## Tacar item para frente ou soltar para trás (20/12/2026)

A Corrida da Corujinha ganhou dois botões de item: ⬆️ tacar para
frente e ⬇️ soltar para trás, os dois funcionando com vários dedos
sem soltar o acelerador. Banana tacada voa em arco e cai na pista à
frente; solta cai logo atrás do kart. Casquinha tacada vai atrás de
quem está na frente; solta vai atrás de quem está colado atrás.
Turbinha, estrela e raio funcionam igual nos dois botões. Os
bichinhos do computador e o outro piloto também escolhem a direção,
com a mesma regra. Sons próprios de tacar e de soltar, respeitando o
som do painel, e a música da corrida continua sozinha. Banana na
pista faz escorregar em qualquer volta, menos nos primeiros instantes
para quem acabou de jogar. Versão no `/health`: `tacar-item-20261220`.

## Tacar item, personagem, pistas, motor, sem recompensa e musiquinha (20/12/2026)

- Corrida: dois botões de item, tacar para frente e soltar para trás
  (banana e casquinha com direção; turbinha, estrela e raio iguais nos
  dois), vários dedos sem soltar o acelerador, CPU e pai/mãe com a
  mesma regra.
- Escolher personagem antes de largar: corujinha, gatinho, coelhinha,
  cachorrinho, passarinho, tartaruguinha, hamster e "Eu mesma" com a
  boneca do avatar (pele, cabelo, roupa, acessório e bichinho
  companheiro). Pai/mãe escolhe bichinho ou boneco simples. Grátis,
  guardado, trocável toda corrida.
- Quatro pistas com traçado e cenário próprios: praia, cidade à
  noite, fazenda e morros e floresta encantada. Quem chama a corrida
  escolhe a pista no duo; escolha guardada.
- Motor: causa do barulho que ficava era função de parar duplicada que
  só desligava um dos dois osciladores. Agora para os dois e desliga
  em toda saída (desistir, trocar de jogo/guia, sair da conta, esconder
  o aplicativo).
- Jogos sem recompensa: Última Carta!, Batalha Naval e Corrida não
  dão mais estrela nem moeda ("o jogo em si já é a recompensa").
  Estrela já ganha fica; missões e matérias continuam valendo estrela.
  Painel sem campos de estrela dos jogos.
- Musiquinha nova suave como padrão (caixinha de música longa e
  variada), com escolha no painel: caixinha, pianinho da manhã,
  violãozinho calmo, antiga ou desligada. Guardada por perfil.
