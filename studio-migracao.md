# MAGO Studio — migração das páginas dos alunos para o modelo único

Data: 30/12/2026. Arquivos novos desta frente, sem tocar em `server.ts`,
`painel.html` nem nas páginas atuais:

- `studio-aluno-template.html` — modelo único, orientado a dados.
- `studio-comparar.ts` — conferência somente leitura dos 11 alunos
  (`bun studio-comparar.ts`).
- Este documento.

## Princípio da migração: link e notificação não mudam

- A URL de cada aluno continua sendo `/<slug>/`. O modelo novo é servido
  nessa mesma URL; o link que o aluno já tem, o ícone instalado na tela
  inicial e o `start_url` do manifesto (`/<slug>/manifest.webmanifest`,
  gerado pelo `server.ts`) seguem valendo sem o aluno fazer nada.
- Notificações não são migradas: a assinatura push fica guardada no
  servidor por usuário e o service worker continua `/mago-sw.js` com
  escopo `/`. O modelo reutiliza `GET/POST /api/aluno/notificacoes`
  exatamente como as páginas atuais, inclusive reassinando em silêncio
  quando já existe assinatura neste aparelho.
- Nada de dado dinâmico muda de lugar. Marcador, pesos, mensagens,
  cardápio, suplementos e ajustes continuam nas rotas que já existem,
  decididas pela sessão do aluno:
  `GET/POST /api/treinos`, `GET/POST /api/pesos`,
  `GET/POST /api/observacoes` (o "Salvar mensagem" manda
  `{texto, treino, enviar: true}` e notifica o Felipe),
  `GET/POST /api/alimentacao-suplementos`, `GET/POST /api/ajustes`
  e `POST /api/ajustes/capa-foto`.
- O que muda é só de onde vêm os dados fixos da página: em vez de HTML
  copiado por aluno, o modelo lê `GET /api/studio/aluno/:login/publico`
  (com `?login=` aceito para conferência) e desenha tudo a partir dele.

## Contrato esperado da API pública do Studio

Sessão do próprio aluno (mesma regra das outras rotas: sessão diferente
do login não recebe os dados). Mês bloqueado expõe só título e descrição,
**nunca os exercícios** — igual à página atual, que não traz o treino dos
meses futuros no HTML.

```jsonc
{
  "ok": true,
  "aluno": {
    "login": "thamyresmotta",
    "nome": "Thamyres S Motta",
    "objetivo": "Emagrecimento",
    "mesAtual": "Mês 1 de 6",
    "frequenciaSemana": 6,
    "sexo": "feminino",            // frase do story no gênero certo
    "idade": "35 anos", "nivel": "Intermediário",
    "capaUrl": "capa-3-fotos-v2.jpg",   // nome, assets/... ou URL
    "logoUrl": "logo-mago.png",
    "heroTexto": "...",            // opcional; sem ele o modelo monta
    "regras": [{ "titulo": "...", "texto": "..." }],    // opcional
    "cuidados": [{ "titulo": "...", "texto": "..." }],  // opcional
    "meses": [
      { "titulo": "Mês 1 de 6", "descricao": "...", "liberado": true },
      { "titulo": "Mês 2 de 6", "descricao": "...", "liberado": false }
    ],
    "financeiro": { "status": "...", "vencimento": "...",
                    "diasRestantes": "...", "rotina": "...", "aviso": "..." },
    "treinos": [
      { "letra": "A", "nome": "Glúteo x posterior", "exercicios": [
        { "nome": "Elevação de quadril com barra", "alias": "...",
          "img": "elevacao-quadril-barra.webp", "sets": 4,
          "dose": ["4 séries válidas", "10 repetições"],
          "forwhat": "...", "steps": ["..."], "breath": "...",
          "care": "...", "adapt": "..." }
      ]}
    ]
  }
}
```

O modelo também lê o formato do `studio-backend.ts` que já está no
worktree (`meses[].divisoes[].exercicios[]` com `subtitulo`, `series`,
`repeticoes`, `carga`, `descanso`, `tecnica`, `observacoes`, `gifUrl`,
`doseOriginal`; `aparencia` com tema, `capaFotos` e papel de parede;
`treinoConfig.regras/cuidados`; `frequencia[]` importada entra no
calendário). Na conferência de 30/12/2026 esse backend ainda **não**
tinha a rota pública do aluno — só as rotas administrativas
`/api/studio/...`. Quem integrar precisa expor
`GET /api/studio/aluno/:login/publico` devolvendo esse aluno já
filtrado (mês bloqueado sem divisões, sem `observacoesInternas`, sem
hash de senha/código, sem financeiro interno), amarrado à sessão.

O modelo também aceita o formato atual do `treinos-painel.json`
(`atual.divisoes[]` com `exercicios: [{nome, dose}]` em texto e
`futuros: [{titulo}]`), lendo o número de séries da dose quando `sets`
não vem. Isso permite ligar um aluno antes de o seed completo existir,
mas o cartão fica pobre (sem GIF, sem passos) até o seed importar o
`EX` da página atual — ver abaixo.

## Os 11 alunos: URL preservada e o que o seed importa

Rodado em 30/12/2026 com `bun studio-comparar.ts`: 11 pastas, 11
`index.html`, capa e logo presentes em todos, abas da página iguais às
divisões do `treinos-painel.json` em todos. Nenhuma divergência
estrutural.

| Slug | URL atual (preservada) | Treinos | Mês atual no painel | Futuros | Capa atual |
| --- | --- | --- | --- | ---: | --- |
| `vitoriagomes` | `/vitoriagomes/` | A–C | 5º mês | 4 | `capa-vitoria-3-fotos.jpg` |
| `thamyresbaumgratz` | `/thamyresbaumgratz/` | A–E | Mês atual | 1 | `capa-3-fotos.jpg` |
| `claudiobergami` | `/claudiobergami/` | A–D | Mês 1 de 6 | 5 | `capa-padrao-logo-circulo-dourado.jpg` |
| `talitaramos` | `/talitaramos/` | A–F | Mês 3 de 6 — liberado | 4 | `capa-3-fotos.jpg` |
| `douglasfreitas` | `/douglasfreitas/` | A–F | Mês 3 de 6 — liberado | 3 | `capa-3-fotos.jpg` |
| `anacecilia` | `/anacecilia/` | A–F | Treino atual — PROJETO MAGO 2 | 0 | `capa-3-fotos.jpg` |
| `thamyresmotta` | `/thamyresmotta/` | A–F | Mês 1 de 6 — liberado | 5 | `capa-3-fotos-v2.jpg` |
| `eduardoalves` | `/eduardoalves/` | A–F | Treino atual — Push Pull Legs Upper | sem `futuros` | `capa-3-fotos-v2.jpg` |
| `anarangel` | `/anarangel/` | A–F | Mês 1 de 6 — liberado | 5 | `capa-3-fotos.jpg` |
| `leonardoteixeira` | `/leonardoteixeira/` | A–E | Treino atual — Corpo inteiro, 5 dias | sem `futuros` | `capa-3-fotos-v2.jpg` |
| `leandrobarriga` | `/leandrobarriga/` | A–F | Treino atual — Corpo inteiro mesclado, 5 dias + 6º opcional | sem `futuros` | `capa-leandro-barriga-v2.jpg` |

Para cada aluno, o seed importa de três fontes que já existem:

1. **`ALUNAS` no `server.ts`** — nome, letras de treino,
   `frequenciaSemana`, objetivo, `mesAtual`, idade, altura e peso
   quando houver.
2. **`treinos-painel.json`** — `atual.titulo` (e `atual.nota`, que hoje
   só a Vitória tem), `atual.divisoes` (letra, nome e exercícios com
   dose em texto) e `futuros[].titulo` como meses bloqueados. Os
   exercícios dos meses futuros **não** vão para a API pública.
3. **A página atual do aluno (`<slug>/index.html`)** — é a única fonte
   do cartão completo: `var EX` (nome, apelido, GIF em `img`, `sets`,
   `dose[]`, `forwhat`, `steps`, `breath`, `care`, `adapt`),
   `var NOMES` (nome de cada treino), `var WORKOUTS` (ordem dos
   exercícios em cada letra), capa, fundo feminino/masculino, texto do
   Início, regras, cuidados, cartões de meses e financeiro.

Os GIFs e fotos continuam nos `assets/` de cada aluno (19 a 42 arquivos
por pasta) e são servidos na mesma URL de hoje,
`/<slug>/assets/...`; o seed guarda só o nome do arquivo. Nada é
copiado nem renomeado, então GIF aprovado continua o mesmo arquivo.

## Divergências página atual × modelo

Gerais:

- As páginas atuais têm cerca de 183–210 KB cada (HTML repetido com o
  treino embutido); o modelo tem cerca de 96 KB uma vez só e busca os
  dados. Carrossel de exercícios vira lista de cartões um abaixo do
  outro, com as mesmas séries clicáveis, peso e "Marcar exercício como
  feito" em um toque.
- Marcador e cronômetro são versões simplificadas, mas funcionais e nas
  mesmas rotas: iniciar/finalizar com séries marcadas e observação,
  tempo correndo, descanso de 1:00/1:30/2:00 com apito e vibração.
  Ao finalizar, o modelo abre a guia Story já com a moldura pronta.
- A arte de frequência (mês e ano, 1080×1920, paleta clean aprovada:
  navy, azul, dourado discreto, logo, totais, sequência e
  "Constância vence talento.") foi reimplementada no modelo com os
  mesmos elementos; conferir lado a lado antes de virar a chave.
- A moldura de story segue o modelo 3 aprovado (canto discreto, TEAM
  MAGO espaçado no topo, linha dourada, logo com anel dourado, nome em
  dourado, frase do pack à direita com gênero pelo campo `sexo`).
  Nas páginas atuais o mapa de nomes do story está incompleto (na da
  Thamyres Motta só tem 6 alunos); no modelo o nome vem dos dados.
- Financeiro: nas páginas atuais o texto é fixo por aluno e já nasceu
  com erro de cópia — a página da Thamyres Motta manda WhatsApp dizendo
  "Sou a Ana Cecília". No modelo o nome vem dos dados; o seed precisa
  importar status, vencimento e aviso de cada um, sem copiar o erro.
- Cuidados e regras: texto próprio por aluno nas páginas atuais (a
  Vitória, gestante, tem cuidados de gravidez). Sem `regras`/`cuidados`
  no seed, o modelo usa o texto padrão do método — para a Vitória isso
  seria regressão, então o seed dela precisa trazer os textos dela.
- Olho de senha: a página do aluno não tem campo de senha; o olho fica
  no cartão de entrada que o modelo mostra quando falta sessão ou
  login, postando em `/api/login` como a página de login atual.

Por aluno:

- **Vitória Gomes** — capa própria com nome diferente
  (`capa-vitoria-3-fotos.jpg`, classe `capa-vitoria`), sem `var NOMES`
  (treinos sem nome no seed até importar da página), título de gravidez,
  cuidados próprios e `atual.nota` no painel. É o aluno que mais perde
  se o seed for só painel + `ALUNAS`.
- **Claudio Bergami** — capa é a padrão MAGO com logo em círculo
  dourado, não foto de 3 fotos dele. O modelo mantém a logo sobre a
  capa; conferir se não duplica visualmente com a logo já desenhada na
  capa padrão.
- **Talita e Douglas** — mês 3 liberado com datas no título; os meses
  1 e 2 da Talita aparecem em `futuros` como concluídos, e o modelo
  mostraria como "Bloqueado" se o seed copiar sem marcar. No painel, os
  treinos B e E do Douglas têm 1 exercício só (cardio/HYROX): conferir
  se a página atual mostra o mesmo antes de migrar.
- **Ana Cecília** — `futuros` vazio: guia Meses fica só com o mês atual
  até o Felipe definir os próximos.
- **Eduardo, Leonardo e Leandro** — sem chave `futuros` no painel:
  mesmo caso, guia Meses só com o atual. O Leandro tem 6º dia opcional
  (letra F) com `frequenciaSemana` 5 no `ALUNAS`; o modelo mostra as 6
  abas e a frequência da semana pelos registros reais.
- **Leonardo Teixeira** — acesso removido por decisão do Felipe. A
  pasta, a página e a entrada no painel continuam existindo; migrar o
  modelo **não** pode reativar o acesso dele. Conferir a trava de
  acesso antes e depois.
- **Thamyres Baumgratz** — página montada, acesso só liberado quando
  pagar. Mesma cautela: a migração não libera ninguém.
- **Thamyres Motta, Eduardo, Leonardo** — capa `capa-3-fotos-v2.jpg`;
  **Leandro**, `capa-leandro-barriga-v2.jpg`. O modelo tenta os nomes
  conhecidos nessa ordem quando a API não manda `capaUrl`, mas o certo
  é o seed mandar o nome exato de cada um.

## Checklist de conferência lado a lado (por aluno, antes de virar)

Abrir a página atual e o modelo no mesmo celular, um do lado do outro:

- [ ] Capa igual à aprovada, logo pequena sobre a capa, botão Atualizar
      girando uma vez só e Sair funcionando.
- [ ] Saudação, frequência da semana e guias Início/Treino/Story/+ com
      Meses, Cuidados, Minha Alimentação, Meus Suplementos, Financeiro,
      Ajustes e Aplicativo.
- [ ] Letras de treino iguais às de hoje; nome de cada treino igual.
- [ ] Cada exercício: nome, GIF certo (conferir a pegada), séries,
      dose, detalhes, peso salvo aparecendo e "Marcar exercício como
      feito" marcando e desmarcando em um toque.
- [ ] Iniciar treino notifica o Felipe, trava as letras e mostra o
      tempo; finalizar registra, aparece na frequência e abre o Story.
- [ ] Cronômetro de descanso apita e vibra no fim, mesmo fechado.
- [ ] "Deixe uma mensagem para o MAGO": Salvar mensagem guarda com data
      e chega na notificação do Felipe.
- [ ] Compartilhar o mês e Compartilhar o ano geram a arte clean
      aprovada, com os dias certos.
- [ ] Story: foto da câmera e da galeria, moldura igual à aprovada,
      frase no gênero certo, sem o @ dentro da imagem.
- [ ] Cardápio e suplementos: cartões atuais aparecem; adicionar,
      editar e excluir salvam e o Felipe vê no painel.
- [ ] Ajustes: trocar cor (azul padrão, preto e dourado e as outras),
      enviar foto de capa, capa padrão, capa original e Voltar ao
      padrão — e conferir que continua salvo ao reabrir.
- [ ] Instalar Aplicativo: botão abre a instalação no Android e mostra
      o caminho do Safari no iPhone; ícone MAGO abre na página do aluno.
- [ ] Notificações: cartão ativa neste aparelho, chega a de teste e,
      num aparelho que já tinha ativado, continua ativada sem pedir de
      novo.
- [ ] Mês bloqueado não mostra exercício nenhum, nem pelo código da
      página nem pela resposta da API pública.
- [ ] Aluno sem acesso (Leonardo, Thamyres Baumgratz) continua sem
      acesso; aluno logado não abre a página de outro trocando o login.

## Volta atrás

A migração é reversível por aluno, sem tocar em dado nenhum:

1. As páginas atuais (`<slug>/index.html`) e os `assets/` ficam intactos
   no repositório. Virar a chave é só o `server.ts` passar a servir o
   modelo na URL `/<slug>/` para aquele slug (lista/flag por aluno).
2. Para voltar, desliga a flag daquele slug: a URL volta a servir o
   `index.html` atual, com o mesmo link, o mesmo ícone instalado e as
   mesmas notificações, porque nenhuma rota nem assinatura mudou.
3. Treinos marcados, pesos, mensagens, cardápio, ajustes e assinaturas
   de notificação gravados durante o teste no modelo continuam valendo
   na página antiga, pois são as mesmas rotas e os mesmos registros.
4. Só apagar a página antiga de um aluno depois de o Felipe aprovar o
   modelo naquele aluno conferindo lado a lado. Até lá, nada é apagado.

## Riscos

- **Seed incompleto é o maior risco.** Só com `treinos-painel.json` o
  cartão perde GIF, séries exatas, passos, respiração e cuidados. O
  seed precisa importar o `EX`/`NOMES`/`WORKOUTS` de cada página e
  conferir exercício por exercício contra a página atual.
- **Texto próprio por aluno** (hero, regras, cuidados, meses,
  financeiro) some se o seed não importar; o padrão do modelo é rede de
  segurança, não substituto — principalmente Vitória (gravidez) e
  Talita/Douglas (datas do contrato).
- **API pública vazando mês bloqueado** se devolver `futuros` com
  exercícios. O modelo ignora exercícios de mês bloqueado, mas a
  resposta em si não pode trazê-los.
- **Troca de login na URL**: a API precisa amarrar o `:login` à sessão,
  igual às rotas atuais; o modelo sozinho não protege nada.
- **Capa padrão do Claudio** já tem logo desenhada; logo do modelo por
  cima pode duplicar. Conferir visualmente.
- **Arte de frequência e moldura de story** foram reimplementadas:
  mesmo desenho aprovado, código novo. Só virar depois da conferência
  lado a lado no celular.
- **Cache do aplicativo instalado**: ao virar a chave, conferir que o
  botão Atualizar entrega o modelo novo no aparelho de um aluno real
  antes de virar para todos.

## Integração no servidor (30/12/2026)

- `/painel/` serve a dashboard nova (`studio.html`); o painel antigo
  continua em `/painel/antigo/`, só para o administrador.
- `/api/studio/*` é atendido por `handleStudio` (`studio-backend.ts`),
  incluindo os aliases que a dashboard usa (`/resumo`, `/exercicios`,
  `/exportar`, `/relatorio/:login`, `/notificacoes/enviar`,
  `/guias/cortesia` e `PUT` de alunos, agenda, financeiro e acesso).
- Ao subir, o servidor semeia `DATA_DIR/studio.json` com os 11 alunos,
  a biblioteca e os guias, sem sobrescrever o que já existe. Se o
  arquivo estiver ilegível, o erro é registrado e as páginas e o login
  atuais continuam no ar.
- Aluno novo criado na dashboard entra pelo código de primeiro acesso
  (guardado só como hash), cria a senha e passa a usar o login normal;
  a página `/<login>/` serve `studio-aluno-template.html` e a rota
  pública só responde para o próprio aluno ou para o administrador,
  sem exercícios de mês bloqueado. Arquivado, bloqueado ou vencido não
  entra.
- Os 11 alunos atuais seguem exatamente como antes: mesma pasta, mesmo
  link, mesmo login e mesmas notificações. Na dashboard nova, bloqueio,
  vencimento e senha nova valem de verdade para eles (espelhados em
  `DATA_DIR/mago-acesso-overrides.json` e no arquivo de login atual).
  Editar treino, cardápio ou aparência de um aluno atual na dashboard
  ainda **não** muda a página real dele; isso fica guardado no Studio
  até a migração das páginas ser feita e aprovada.
- Cortesia de guia liberada na dashboard é reconhecida na trava
  existente de e-mail e código, sem mexer em compras nem na cortesia
  atual da Thamyres. Validade e revogação são conferidas a cada
  abertura do guia. O reenvio de código **não** troca o código da
  cortesia do Studio; para trocar, é preciso gerar uma cortesia nova.
- Pendências conhecidas: aparelhos históricos dos alunos atuais não
  foram importados para a guia Acesso (novos logins passam a
  registrar); a dashboard não mostra o total real de vendas dos guias;
  fotos de capa grandes embutidas podem passar do limite de envio;
  a numeração dos meses importados é pela posição (o mês atual vira
  mês 1 na dashboard, mesmo quando o título diz outra coisa).
