# Minhas Aventuras da Yuna e da Alícia (Papai Otílio)

Cópia separada do Minhas Aventuras para o Papai Otílio usar com as filhas
Yuna (5 anos) e Alícia (6 anos), de São Pedro da Aldeia, RJ. Criada em
19/12/2026 a pedido de Felipe, com perfis separados: cada filha entra pelo
próprio nome e código e tem estrelas, moedas, avatar, fotos, recompensas,
rotinas e missões próprios. O Papai Otílio entra com uma senha só e alterna
entre as duas no painel.

- Servidor Bun sem dependências (`server.ts`), página em `public/index.html`.
- Estado dos dois perfis em `DATA_DIR/state.json` (`{ profiles: { yuna, alicia } }`),
  fotos em `DATA_DIR/photos`, trocas de código/senha em `DATA_DIR/auth.json`.
- Variáveis: `SESSION_SECRET`, `YUNA_CODE_HASH`, `ALICIA_CODE_HASH`,
  `PARENT_PIN_HASH` (hashes scrypt `salt:hash`), `DATA_DIR`, `PORT`.
- Conteúdo adaptado: Yuna (5) ouve e liga figuras em inglês/espanhol, conta
  até 10 com desenhos; Alícia (6) monta frase curta, números até 20 e
  somas/subtrações simples. Cidade nas missões: São Pedro da Aldeia
  (aldeia de 1617, Lagoa de Araruama, salinas, Casa da Flor, cidade em 1929).
- Publicação: branch `pagina-infantil-otilio` do repositório privado
  `felipe-tirofacil/secretaria-pista-quente`, pasta `pagina-infantil-otilio/`,
  serviço e volume próprios na Railway. Não confundir com a página da Yana
  (branch `pagina-infantil`, pasta `pagina-infantil/`).
