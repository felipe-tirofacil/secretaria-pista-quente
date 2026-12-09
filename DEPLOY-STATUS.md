# Status do deploy — Secretaria Pista Quente na Railway
**Atualizado em 09/12/2026, 13:47 -03. NO AR em https://secretaria.tirofacil.com.br** (domínio ativo, HTTPS; volume /data criado; webhook Kiwify criado com os 6 eventos; **domínio tirofacil.com.br verificado no Resend em 09/12/2026 — DKIM corrigido, e-mail como suporte@tirofacil.com.br funcionando**; login gratuito de Felipe (iatfelipecruz@gmail.com) criado via ativação manual e e-mail de primeiro acesso enviado).

## Sincronização das 5 correções do protótipo v51 (09/12/2026, ~10:51 -03)
- Portadas do artefato `assistente-iat` v51 para `client/src/App.tsx`, mantendo as adaptações de transporte da hospedagem (`api.ts` REST, `photo-raw`, `PdfViewer` por iframe, `SafeAreaTopScrim`/`FIELDS` locais). Nenhum outro conteúdo, guia ou função alterado.
  1. **Minha página — pré-preenchimento do Felipe:** quando o logado é `iatfelipecruz@gmail.com` e não há página salva, o formulário já abre com nome, WhatsApp, Instagram, portaria, cidade/UF, clube e as 4 armas dele. Nada é salvo automaticamente; dado salvo nunca é sobrescrito (o ramo só roda sem página salva).
  2. **Cursos — Montar turma:** campos Data/Hora empilham no celular (`grid-cols-1`, lado a lado só a partir de 480px, `min-w-0`), sem sobreposição.
  3. **Marketing — modelo de laudo preservado:** `laudoModel` guarda o último modelo escolhido; voltar de "Chamada de curso" para "Chamada de laudo" restaura o modelo (1 ou 2) em vez de voltar ao Modelo 1.
  4. **Marketing — prévia com dados do instrutor:** a montagem usa nome, clube e cidade salvos na Minha página do logado (só preenche campo ainda no valor inicial); genérico só sem cadastro.
  5. **Minha página abre no topo:** `window.scrollTo({ top: 0 })` na montagem da guia.
- Ajuste de porte: no hospedado o retorno de `api.getMyPage` não é tipado como no protótipo — anotado `(c: string)` no `find` dos clubes (única diferença de código além do porte literal).
- Testes locais em 09/12/2026: `bun install`, `build:client`, `bun test` 17 pass, `tsc` servidor e cliente OK.
- Push via API GitHub (helper `push_secretaria.py`; `git fetch` SSH sem acesso neste ambiente): commit remoto **PENDENTE — preencher após o push**, deploy Railway a confirmar no ar.

## Correção da faixa branca no fim da página (09/12/2026)
- Bug: ao rolar até o fim de uma guia no iPhone, aparecia uma faixa branca grande abaixo da barra inferior. Causa: `html`/`body` sem fundo (transparente → branco) e a raiz com `min-h-screen` (100vh, viewport "grande" do iOS Safari), que o Safari expõe abaixo do app junto com a área da barra do navegador/home indicator. O protótipo não mostra isso porque o ambiente do Muse pinta o fundo atrás do artefato. Medido em Chromium headless: o documento em si estava correto (último cartão da Marketing aos 2851 px, fim aos 2987 px, painéis recolhidos com 0 px, barra fixa no rodapé) — não havia conteúdo extra.
- Correção (só visual, sem mudar conteúdo/guias/funções): `html, body` com `background-color: var(--bg)` (segue claro/escuro) e a raiz do app com `.tf-app-root` (`min-height: 100vh; min-height: 100dvh`), no lugar de `min-h-screen`. Verificado localmente: fundo do body `#e9eef4`, `build:client`, `bun test` 9 pass, `tsc` OK.

## Reforços de segurança (09/12/2026)
- **2FA por código no e-mail (opt-in):** escolhido o código de 6 dígitos no e-mail em vez de TOTP — o Resend já está verificado, então o código chega no mesmo e-mail da compra e o assinante não precisa instalar aplicativo autenticador. Código vale 10 min, uso único, só o hash fica no banco. Desligado por padrão para todo mundo (o login do Felipe não muda sem ele ativar). Ativar: área logada, cartão "Segurança — verificação em duas etapas" no topo → confirmar a senha → digitar o código do e-mail. Desativar: mesmo cartão, confirmar a senha. Rotas: `POST /api/2fa/enable`, `/api/2fa/confirm`, `/api/2fa/disable`, `/api/login/verify-2fa`, `/api/login/resend-2fa`.
- **Limite de tentativas de login:** 5 tentativas incorretas (senha ou código 2FA) bloqueiam o e-mail por 15 minutos; cada novo bloqueio dobra (15, 30, 60 min, teto 60 min) e nunca é permanente. A senha certa zera as tentativas. Mensagem clara na tela de login com o tempo de bloqueio. Persistido no banco (`login_attempts`), sobrevive a reinício. Também há limite por IP.
- **Backup automático do banco:** `VACUUM INTO` (snapshot consistente sem parar o servidor), 1x na subida do servidor (após 1 min) e a cada 24h por temporizador interno — sem custo extra e sem serviço externo. Fica em `<DATA_DIR>/backups/app-AAAA-MM-DD-HHmmss.db`, retenção de 30 dias mantendo sempre os 7 mais recentes. Restauração: `scripts/restore-backup.sh` (guarda cópia do atual, copia o backup por cima de app.db, confere integridade). Admin: `POST /api/admin/backup` e `GET /api/admin/backups` (com `x-admin-token`). O backup cobre o banco; os uploads ficam em `<DATA_DIR>/uploads` e não entram no .db.
- Testes locais em 09/12/2026: `bun test` 17 pass (9 Kiwify + 8 novos de segurança/backup), `tsc` servidor e cliente OK, `build:client` OK; fluxo local completo em `scripts/test-security.sh`: 5 senhas erradas → 429, 2FA ativar/confirmar/login com código (errado falha, certo entra), desativar, backup via admin + restauração com `integrity_check: ok`.
- Nenhuma variável de ambiente nova: 2FA usa o EMAIL_PROVIDER/Resend já configurado; backup usa o DATA_DIR/volume já existente.
- Deploy: commit remoto **6d662be1146868df1e1929f01529572f3c99abff** (push via API GitHub), Railway subiu — bundle ao vivo `main-9k4dybyt.js` com md5 idêntico ao build local, `/healthz` ok. Verificado ao vivo em 09/12/2026 ~10:53 -03: 5 tentativas de login erradas → 429 com a mensagem de bloqueio de 15 min; backup de subida criado no volume (`/data/backups/app-2026-12-09-135246.db`) e backup manual via admin confirmado. O 2FA foi testado de ponta a ponta só localmente (ativar/confirmar/login com código), pois testar com a conta do Felipe ao vivo exigiria a senha dele; o envio do código usa o mesmo caminho Resend já comprovado do e-mail de primeiro acesso.

## Sincronização de layout com o protótipo (09/12/2026)
- Cliente hospedado agora é o **mesmo App.tsx do protótipo** (`assistente-iat`), portado para a API REST: mesmo cabeçalho/faixa azul-marinho com filete dourado, barra inferior azul-marinho (mobile) e superior (PC), cores, cartões, tipografia (Archivo/Barlow), layout max-w-6xl em 2 colunas no PC, 9 guias, guia Marketing (Chamada de laudo, certificado, textos prontos), guia Clube de Tiro com os dois botões recolhíveis (Termo + Acervo de competições, 6 modalidades A4 a 7 m, ranking WhatsApp/Story/PDF, imprimir regras) e suporte@tirofacil.com.br no lugar do e-mail pessoal.
- Resumo da guia Clube de Tiro revertido no protótipo e na hospedagem para o texto anterior ("Ferramentas do clube: envie o Termo...") — o texto "Ferramentas rápidas..." era para a página principal, não para a guia.
- Adaptações só de transporte (sem mudar visual/conteúdo): `api.ts` com aliases (`getFixedClubName`, `saveFixedClubName`, `expireCourseTerm`, `getCourseTermByToken`, `submitCourseTerm`, `setPassword` com `newPassword`, `getMySubscription` com `found`), nova rota `POST /api/page/photo-raw` (base64, como o protótipo), `PdfViewer` substituído por iframe, `SafeAreaTopScrim` e `FIELDS` recriados localmente.
- Testes locais em 09/12/2026: `bun install`, `build:client`, `bun test` 9 pass, `tsc` (servidor e cliente) OK; fluxo local completo: webhook → conta → senha → login → /api/me → salvar página → photo-raw → criar termo → termo público (pendente → preenchido) → encerrar.
- Commit remoto (push via API GitHub): **4a2801fb310421a6ae534f74336f652ddac64942** (commit local c0ef601), deploy Railway confirmado no ar em 09/12/2026 ~10:27 -03 — bundle JS ao vivo com md5 idêntico ao build local.

## Resumo (estado anterior, 09/12/2026 00:07 -03)

## Resumo
- **NO AR:** https://secretaria.tirofacil.com.br — abre a tela de login; `https://secretaria-pista-quente-production.up.railway.app/healthz` responde `{"ok":true,"service":"secretaria-pista-quente"}`.
- Cliente sincronizado com o protótipo (artefato `assistente-iat`): **9 guias** (Guia, Credenciamento, Estudos, Cursos, Clube de Tiro, Minha página, Simulado, Marketing, Circulares) — guia Arte substituída pela Marketing (artes + certificado + textos prontos); guia Clube de Tiro com Termo de Curso de Fundamentos Práticos (cliente só nome e CPF, clube fixado pelo assinante, data/hora automáticas no envio, link único wa.me 72h); layout PC (max-w-6xl, barra superior, 2 colunas, celular inalterado); login refinado com logo oficial da Tiro Fácil; **emoji de fogo removido de todo o código** (título, login, guias, e-mails, canvas do selo agora com "TF").
- Commit remoto **d8396df7** (09/12/2026 ~00:10 -03, push via helper GitHub): sincronização com o protótipo + remoção do emoji de fogo de todo o código (incl. `client/build.mjs`, que gerava o `<title>` com o emoji). Deploy automático da Railway subiu; verificado no ar: título "Secretaria Pista Quente" sem emoji, bundle sem nenhuma ocorrência do emoji, guias Marketing e Clube de Tiro presentes, `/healthz` OK. Commit local correspondente: `aad30e7` (o git local continua atrás do remoto por causa do push via API — sincronizar antes de novos pushes).
- Correção (commit remoto 8fcc4197, 08/12/2026 23:08 -03): novo `nixpacks.toml` instalando SOMENTE Bun no setup (o projeto não usa Node em runtime/build), `engines.node: 22` + `packageManager: bun@1.4.4` no package.json e `.nvmrc` com 22. Testes locais OK (build cliente, 9 testes, typecheck).
- Não verificado via API da Railway: a API GraphQL retornou 403 (token/escopo) — status confirmado pela URL pública, não pelo painel. Para ver o log do deploy no painel, abrir a Railway no navegador.
- O que já foi feito (antes desta atualização): servidor reescrito + cliente React reimplementado + repositório Git local com 2 commits + Railway CLI instalada + testes locais de ponta a ponta passando.

## O que já foi feito
- [x] Conta Railway criada no nome do Felipe (iatfelipecruz@gmail.com), plano **Hobby ativo**, US$ 5 pagos em 08/12/2026 (fatura H6NOLJME-0001), workspace "Felipe Cruz's Projects", sem projetos ainda.
- [x] Pacote de migração em `~/workspace/secretaria-pista-quente-hospedagem/` (servidor Bun + SQLite, webhook Kiwify com HMAC-SHA1, login com cookie + bcrypt, e-mail de 1º acesso, gerador de página por template).
- [x] Cliente React **reimplementado do zero** (`client/src/App.tsx`): login, 9 guias (Guia, Cred., Estudos, Cursos, Clube de Tiro, Página, Simul., Marketing, Circ.), sem agendamento automático, sem guia Ficha, sem azul claro. Não é cópia do `App.tsx` original do artefato (não há exportação pelo tooling) — é fiel em estrutura, conteúdo e regras, com as simplificações listadas abaixo. Logo oficial em `client/src/assets/tiro-facil-logo.png`.
- [x] `bun run build:client` OK (`client/dist/` com index + JS 690 KB + CSS 25 KB). `bun test`: 9 pass. `bun x tsc --noEmit`: OK.
- [x] Teste local de ponta a ponta (porta 3103, `EMAIL_PROVIDER=log`): healthz OK → webhook `order_approved` com assinatura cria conta → duplicado detectado → criar senha → login com cookie → `/api/me` ativa → salvar cadastro → gerar página → `GET /paginas/instrutora-joice/` 200 com selo correto "LAUDOS: Clube de Tiro 7.62" (bug de duplicação corrigido).
- [x] Repositório Git local: 2 commits (`c3ce768`, `728e32b`), branch `main`. Sem remote ainda.
- [x] Segredos gerados: `SESSION_SECRET` e `ADMIN_TOKEN` em `.env.railway` (gitignored, NÃO commitado, NÃO está neste arquivo).
- [x] Railway CLI 5.79.0 instalada. `railway whoami` = Unauthorized (sem login).

## O que falta — na ordem
1. **Login na Railway** (agente com navegador ou `railway login` no terminal do Felipe): entrar na conta iatfelipecruz@gmail.com.
2. **Repositório remoto**: criar repo no GitHub (ex.: `tiro-facil/secretaria-pista-quente`, privado) e `git push`. O `gh` não está logado aqui (`gh auth login` precisa do Felipe).
3. **Criar o projeto na Railway** — FEITO em 08/12/2026: projeto "secretaria-pista-quente", serviço conectado ao repo GitHub (deploy automático), domínio temporário confirmado e NO AR: `https://secretaria-pista-quente-production.up.railway.app`.
4. **Volume persistente**: criar volume na Railway e apontar `DATA_DIR=/data` (banco SQLite + uploads + páginas geradas).
5. **Variáveis de ambiente** (Service > Variables): copiar de `.env.railway` (SESSION_SECRET e ADMIN_TOKEN já gerados) + preencher:
   - `KIWIFY_WEBHOOK_TOKEN` — só depois do passo 7 (webhook na Kiwify).
   - `EMAIL_PROVIDER=resend` (ou `sendgrid`) + `RESEND_API_KEY` (ou `SENDGRID_API_KEY`) — criar conta gratuita no Resend/SendGrid primeiro. Enquanto estiver `log`, o e-mail de 1º acesso NÃO chega ao assinante.
   - `BASE_URL=https://secretaria.tirofacil.com.br` (depois do DNS).
6. **DNS no Cloudflare** (domínio `tirofacil.com.br`, plano gratuito): criar o registro do subdomínio. O destino exato (CNAME) só aparece depois do passo 3 — a Railway mostra o endereço do serviço (ex.: `secretaria-pista-quente-production-XXXX.up.railway.app`). Registro a criar:
   - Tipo: **CNAME** | Nome: **`secretaria`** | Destino: **`<endereço-da-railway>`** | Proxy: ligado (nuvem laranja) | TTL: automático.
   - Depois, cadastrar `secretaria.tirofacil.com.br` como domínio personalizado na Railway e confirmar o HTTPS.
7. **Webhook na Kiwify** (conta do Felipe, Apps → Webhooks): apontar para `https://secretaria.tirofacil.com.br/webhooks/kiwify`, marcando compra aprovada, compra reembolsada, chargeback, assinatura renovada, assinatura atrasada e assinatura cancelada. Copiar o **token** gerado para `KIWIFY_WEBHOOK_TOKEN` na Railway e usar o botão Testar Webhook.
8. **Aula na área de membros da Kiwify**: publicar "Acessar a Secretaria Pista Quente" com o link `https://secretaria.tirofacil.com.br` e a orientação de usar o mesmo e-mail da compra.
9. **Página principal da Tiro Fácil**: trocar o botão "Já sou assinante" para `https://secretaria.tirofacil.com.br` e republicar.
10. **Teste de ponta a ponta como Joice** (em produção): pagar (ou simular) → webhook cria conta → e-mail de 1º acesso chega → cria senha → entra → salva cadastro → gera página → sai e volta a entrar.

## Simplificações e lacunas conhecidas (v1)
- Cliente é reimplementação, não o `App.tsx` original de 8.112 linhas: conteúdo da Guia, Credenciamento, Estudos, Cursos, Página, Simulado, Arte e Circulares reproduzido a partir do resumo do projeto; textos longos resumidos onde o original não estava disponível.
- Credenciamento: sem datas exatas das provas de 2026 por estado (só "prova realizada em 2026"); próximas janelas como possibilidades pela regra semestral do art. 5º da IN 111.
- Arte/certificados: renderizados em canvas; selo Tiro Fácil desenhado (sem o arquivo da logo no pacote — não há `assets/`); certificados só com 3 cores sólidas de fundo (sem as 3 fotos de estande).
- Dados de Cursos (turmas, certificados, plano de treino) continuam em `localStorage` — não sincronizam entre aparelhos na v1.
- Gerador de página por template gera HTML simples com a estrutura do modelo oficial (11 seções, selo correto) — não é o visual completo da premium.
- Não testado: envio real de e-mail, webhook real da Kiwify, login real de assinante em produção.
- V1 **não tem agendamento automático no Tiro Digital** (a Secretaria prepara a ficha; o lançamento continua manual ou via Lume). Confirmado com o Felipe.

## Custos
- Railway Hobby: US$ 5/mês de mínimo (já pago, US$ 5 de crédito incluído); uso estimado US$ 6–10/mês. 1 assinante (~R$ 13,68 líquidos) já cobre.
- Resend/SendGrid: plano gratuito para começar.
- Domínio já pago; Kiwify só cobra taxa por venda.
