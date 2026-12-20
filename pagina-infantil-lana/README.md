# Minhas Aventuras da Mirella (Mamãe Lana)

Cópia separada do Minhas Aventuras para a Mamãe Lana usar com a filha
Mirella (7 anos), de São Pedro da Aldeia, RJ. Criada em 19/12/2026 a
pedido de Felipe, com um perfil só: a Mirella entra pelo próprio nome e
código e tem estrelas, moedas, avatar, fotos, recompensas, rotinas e
missões próprios. A Mamãe Lana entra com uma senha só no painel dela.

- Servidor Bun sem dependências (`server.ts`), página em `public/index.html`.
- Estado em `DATA_DIR/state.json` (`{ profiles: { mirella } }`), fotos em
  `DATA_DIR/photos`, trocas de código/senha em `DATA_DIR/auth.json`.
- Variáveis: `SESSION_SECRET`, `MIRELLA_CODE_HASH`, `PARENT_PIN_HASH`
  (hashes scrypt `salt:hash`), `DATA_DIR`, `PORT`.
- Conteúdo adaptado para 7 anos: frases curtas, leitura de frases
  simples, números até 50, somas e subtrações com desenho, inglês e
  espanhol ouvindo, ligando figuras e montando frase curta, historinhas
  curtas e palavra do dia fácil. Cidade nas missões: São Pedro da
  Aldeia (aldeia de 1617, Igreja Matriz de São Pedro, Lagoa de
  Araruama, salinas, Casa da Flor, cidade em 1929).
- Publicação: branch `pagina-infantil-lana` do repositório privado
  `felipe-tirofacil/secretaria-pista-quente`, pasta
  `pagina-infantil-lana/`, serviço e volume próprios na Railway. Não
  confundir com a página da Yana (branch `pagina-infantil`) nem com a
  cópia do Papai Otílio (branch `pagina-infantil-otilio`).

## Botão de atualizar e som (19/12/2026)

- Botões discretos no canto superior esquerdo: atualizar (recarrega
  furando o cache, mantendo o login; avisa se houver texto ou foto ainda
  não enviados) e som (pausa e retoma a trilha).
- Trilha infantil instrumental suave gerada no aparelho (WebAudio, sem
  arquivo externo), em loop, só depois do primeiro toque e do login;
  abaixa durante os áudios de palavra e frase. Barulhinhos curtos nos
  botões, com sons próprios para acerto, erro gentil, estrela, moeda,
  aprovação e abrir/fechar janela.
- No painel da Mamãe Lana, em Configurações, o interruptor "Som do
  aplicativo" liga e desliga trilha e barulhinhos da Mirella; a escolha
  fica salva no servidor (`soundOn`) e a criança não consegue religar
  pelo botão de som o que a mãe desligou.
- "Revisar meu dia" (19/12/2026): botão na tela inicial do dia e cartão
  na guia Aprender, com palavrinhas de inglês e espanhol para ouvir de
  novo, historinha com pergunta e resposta certa, palavra do dia com a
  frase dela, missões de estudo feitas com a resposta para relembrar,
  estrelas e moedas do dia e mini joguinho de ouvir e escolher a figura
  só com o conteúdo já aprendido. Revisar não dá estrela nem moeda de
  novo, não chama o servidor e respeita o som desligado no painel
  (ouvir só com o som ligado).

## 4 semanas (19/12/2026)
Semana 1 é a original; Semanas 2 a 4 têm missões novas por tema e idade.
O próximo dia só libera às 6h da manhã (America/Sao_Paulo) depois de
concluir inglês, história e palavra do dia, inclusive na virada de
semana. Ao concluir o Dia 7 da Semana 4, o perfil bloqueia na hora com o
botão flutuante "Peça pro Papai e Mamãe pagar o APP para liberar novas
aventuras", sem apagar nada, até Felipe mandar liberar novas semanas
(state.releasedWeeks / state.blocked). Painel do pai/mãe continua
acessível, sem liberação antecipada nem desbloqueio próprio.

## Correções das três cópias (20/12/2026)

Portadas da cópia da Yana e adaptadas para a Mirella (7 anos, São Pedro
da Aldeia, Mamãe Lana): lições de português, ciências e da cidade com
historinha curta e botão de ouvir antes das perguntas, explicação na
mesma tela e tentativa de novo com ajuda sem perder o prêmio;
tarefinhas de rotina do dia (voltam no dia seguinte, foto esperando
aprovação de outro dia fica guardada no painel e envio de foto
reforçado com redução no aparelho e "Tentar enviar de novo"); salinha
de jogos com Última Carta!, Batalha Naval e Corrida da Corujinha 3D
(pista larga de 22 metros), cada um com "Jogar com a Mamãe" e "Jogar
sozinha", estrelas uma vez por dia editáveis no painel e proteção de
mesmo login; e cabelo cacheado do avatar 3D com volume e cobertura
atrás até a nuca, com devolução única de 30 moedas só se ela já tinha
comprado o cacheado com defeito. Versão no `/health`:
`correcoes-tres-copias-20261220`.

## História da cidade e Coreano como matérias (20/12/2026)

História de São Pedro da Aldeia virou matéria de verdade, igual à História do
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
