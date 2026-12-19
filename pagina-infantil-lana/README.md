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
