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
