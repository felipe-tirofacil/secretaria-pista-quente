# Secretaria Pista Quente 🔥 — pacote de migração para a Railway
**Preparado em 08/12/2026. Nada comprado, assinado, cadastrado ou implantado.
Nenhuma conta do Felipe foi acessada. Preços pesquisados em 08/12/2026;
confirmar no checkout antes de fechar.**
Base: `~/workspace/secretaria-pista-quente-plano-hospedagem.md` (ler antes de
implantar). Fonte mapeada: artefato `assistente-iat` (cliente React,
16 ações em `server/src/actions.ts`, esquema Drizzle, migrações 0001–0009).
## O que este pacote é
Servidor reescrito em **Bun + TypeScript + SQLite (bun:sqlite + Drizzle)**,
pronto para deploy na Railway (Hobby, ~US$ 6–10/mês — 1 assinante a
~R$ 13,68 líquidos já cobre; 2 pagam o mês). O servidor serve o cliente
React estático, a API REST, o webhook da Kiwify e as páginas geradas.
O que mudou em relação ao artefato original (tudo documentado no código):
| Assunto | No artefato (Muse) | Neste pacote |
|---|---|---|
| Login/sessão | flag em `localStorage` | sessão de verdade: cookie httpOnly + tabela `sessions` (30 dias) |
| Senha | SHA-256 com salt | bcrypt via `Bun.password` |
| Webhook Kiwify | sem validar assinatura; nomes de evento misturados | `POST /webhooks/kiwify` valida **HMAC-SHA1** (`?signature=`), usa `webhook_event_type`, idempotente por (order_id + evento) |
| Cancelamento | bloqueia na hora | mantém acesso até `customer_access.access_until` (fim do período pago) |
| E-mail de 1º acesso | token gerado, e-mail **nunca enviado** | envio real por Resend ou SendGrid (ou `log` para testar sem enviar) |
| Fotos/PDFs | `ctx.blobs` | disco no volume persistente (`DATA_DIR/uploads/`, chave aleatória) |
| Criação da página | agente Muse (`ctx.agent.spawnTask`) | gerador de template (`server/src/pageGenerator.ts`) — ver "Falta" |
| Agendamento no Tiro Digital | agente Muse (já removido do artefato em 08/12/2026) | **não existe nesta v1** — a Secretaria prepara a ficha; o instrutor aplica manualmente (ou a Lume, como hoje) |
| IA de completar ficha | `ctx.inference.complete` | não existe nesta v1 (extração determinística; API de IA é passo futuro, com teto de gasto) |
| Dados de Cursos | `localStorage` no aparelho | continuam em `localStorage` na v1 (ver "Falta") |
## Estrutura
```
secretaria-pista-quente-hospedagem/
├── README.md                  <- este arquivo
├── package.json               <- Bun; deps: drizzle-orm, zod (sem bcrypt externo: Bun.password)
├── railway.json               <- deploy Railway (Nixpacks, healthcheck /healthz)
├── .env.example               <- todas as variáveis; copiar para .env (nunca commitar o real)
├── .gitignore
├── tsconfig.json
├── drizzle/0001_secretaria.sql <- migração consolidada (0001–0009 do artefato + tabelas novas)
├── server/src/
│   ├── index.ts               <- Bun.serve: estático + /api/* + /webhooks/kiwify + /paginas/*
│   ├── db.ts                  <- SQLite (WAL) + migração automática na subida
│   ├── schema.ts              <- tabelas (subscribers, instructor_pages, circulars, sessions, webhook_events, manual_activations; legado tiro_connections/schedules)
│   ├── auth.ts                <- bcrypt, sessão, isAccessActive (regra do access_until), ADMIN_TOKEN
│   ├── kiwify.ts              <- HMAC-SHA1, parse do corpo, mapa dos 6 eventos, idempotência
│   ├── kiwify.test.ts         <- 9 testes (bun test)
│   ├── email.ts               <- Resend / SendGrid / log; link de 1º acesso (vale 7 dias)
│   ├── storage.ts             <- uploads em disco (JPG/PNG/WebP, PDF; máx. 10 MB)
│   ├── pageGenerator.ts       <- gerador de template da página do instrutor (ESQUELETO — ver "Falta")
│   └── routes.ts              <- as 16 ações originais como REST (ver tabela abaixo)
├── client/
│   ├── README.md              <- como copiar o cliente real e adaptar (passos 1–4)
│   ├── index.html             <- root #root (sem SDK do Muse)
│   ├── build.mjs              <- Bun.build + Tailwind -> client/dist/
│   └── src/
│       ├── api.ts             <- cliente REST com os MESMOS métodos do api.ts original
│       └── main.tsx           <- entrypoint sem @hatch/space-sdk
├── scripts/
│   ├── sign-webhook.ts        <- gera HMAC-SHA1 para testar o webhook
│   └── test-end-to-end.sh     <- smoke test (healthz, 401 sem assinatura, duplicado, login)
└── data/.gitkeep              <- DATA_DIR local (banco + uploads + páginas; na Railway vira o volume)
```
### Rotas (equivalentes às 16 ações do artefato)
| REST | Ação original |
|---|---|
| `POST /api/login` (+ cookie) | `login` |
| `POST /api/logout` | — (novo) |
| `POST /api/request-first-access` | `requestFirstAccess` (não revela se o e-mail existe) |
| `POST /api/set-password` | `setPassword` (token do link, senha ≥ 8) |
| `POST /api/request-manual-activation` | `requestManualActivation` (+ tabela `manual_activations`) |
| `POST /api/admin/activate` (header `x-admin-token`) | `activateSubscriber` |
| `GET /api/me` | `getMySubscription` |
| `GET/POST /api/circulars` (multipart PDF) | `listCirculars` / `submitCircular` |
| `GET/POST /api/page` | `getMyPage` / `saveInstructorPage` |
| `POST /api/page/photo` (multipart) | `uploadPagePhoto` (perfil/capa/arma) |
| `POST /api/page/affiliate-link` | `saveAffiliateLink` |
| `POST /api/page/product-affiliate-link` | `saveProductAffiliateLink` |
| `POST /api/page/request-creation` | `requestPageCreation` (síncrono, gerador de template) |
| `POST /api/page/report-creation` (admin) | `reportPageCreationOutcome` (compatibilidade) |
| `POST /webhooks/kiwify?signature=...` | `kiwifyWebhook` (com validação + idempotência) |
| `GET /healthz`, `GET /paginas/<slug>/`, `GET /api/uploads/*` | — (novos) |
## Status — o que foi verificado aqui (08/12/2026, sem deploy)
- [x] `bun install` ok (7 pacotes).
- [x] `bun test`: **9 pass, 0 fail** (HMAC válido/inválido/sem token, 6 eventos, nomes antigos, parse do corpo, payload inválido).
- [x] `bun x tsc --noEmit`: **ok, sem erros**.
- [x] Servidor local (porta 3101, `DATA_DIR=/tmp/spq-test`, `EMAIL_PROVIDER=log`): smoke test passou — healthz ok; webhook sem assinatura → 401; `order_approved` com assinatura → conta criada (`aguardando_primeiro_acesso`, e-mail registrado no log); mesmo webhook repetido → `duplicado` sem reaplicar; login antes da senha → `aguardando_primeiro_acesso`; criar senha → login com cookie → `GET /api/me` ok; salvar página → gerar página → `GET /paginas/instrutorajoice/` serve o HTML gerado.
- [x] Cancelamento com `access_until` futuro: status vira `cancelada`, mas o login continua funcionando e avisa até quando vale o acesso (regra que o artefato original não respeitava).
- [ ] **NÃO testado: build do cliente** (o `App.tsx` real não está neste pacote — ver "Falta" 1).
- [ ] **NÃO testado: envio real de e-mail** (só `log`; Resend/SendGrid precisam de chave real).
- [ ] **NÃO testado: webhook real da Kiwify** (só simulação com HMAC calculado localmente).
- [ ] **NÃO feito: conta Railway, repositório Git, DNS, webhook na Kiwify, aula na área de membros, botão "Já sou assinante"** — todos precisam do Felipe (ver checklist).
## O que FALTA (não está neste pacote — ler antes de dizer que está pronto)
1. **O cliente React real (`client/src/App.tsx`, ~8.100 linhas, + `theme.css` e `assets/`).** Ele vive no artefato do Muse (`assistente-iat`) e **não foi copiado para este pacote**: depende do SDK do Muse e só pode sair de lá por exportação/regeneração pelo construtor do artefato. Passos exatos em `client/README.md` (copiar fonte → trocar `api.ts` e `main.tsx` pelos deste pacote → `bun run build:client` → corrigir qualquer import `@hatch/space-sdk/*` restante). Sem isso, o servidor sobe mas serve a mensagem "cliente ainda não foi colocado".
2. **O HTML visual completo da página premium no gerador de template.** `pageGenerator.ts` gera hoje um HTML simples com a estrutura do modelo oficial (11 seções, na ordem exata, selo `LAUDOS: Clube de Tiro [clube]`). O visual fiel da premium (`formulario-de-laudo-de-tiro-premium`: hero, capa, cartões de armas com caixa branca, prateleira, FAQ) precisa ser extraído desse artefato e colado em `template/premium.html` com os placeholders listados no cabeçalho de `pageGenerator.ts`.
3. **As ações do servidor originais não foram copiadas verbatim** — foram reescritas como REST a partir do mapeamento (nomes, campos e regras lidos em `server/src/actions.ts`). Revisar campo a campo na primeira implantação, sobretudo os formatos de resposta que o `App.tsx` espera (ex.: `getMyPage` devolve `fotoBlobKey`/`fotoUrl`; `saveInstructorPage` devolve `link`).
4. **Dados de Cursos (turmas, certificados, plano de treino) continuam em `localStorage`** — não sincronizam entre aparelhos na v1. Migrar para o banco é um passo separado (novas tabelas + rotas).
5. **Backup e monitoramento**: backup diário do volume (banco + uploads) e alerta de "site no ar" — a Railway avisa, mas o backup precisa ser configurado.
## Checklist de deploy (na ordem — nada disso foi feito)
- [ ] Felipe cria a conta na Railway **no nome dele** (e-mail + cartão internacional) — ninguém cria conta de hospedagem por ele.
- [ ] Criar o repositório Git com este pacote + cliente adaptado; conectar o deploy automático na Railway (ou `railway up`).
- [ ] Na Railway: criar o **volume persistente** e apontar `DATA_DIR` para ele (ex.: `/data`); criar as variáveis de ambiente do `.env.example` (SESSION_SECRET e ADMIN_TOKEN gerados com `openssl rand -hex 32`; KIWIFY_WEBHOOK_TOKEN depois do passo da Kiwify; EMAIL_PROVIDER + chave do Resend/SendGrid).
- [ ] No Cloudflare (domínio `tirofacil.com.br`): criar o DNS do subdomínio **`secretaria.tirofacil.com.br`** (CNAME para o endereço da Railway) e cadastrar o domínio na Railway; confirmar o HTTPS.
- [ ] Na Kiwify (conta do Felipe): Apps → Webhooks → criar o webhook para `https://secretaria.tirofacil.com.br/webhooks/kiwify`, marcando compra aprovada, compra reembolsada, chargeback, assinatura renovada, assinatura atrasada e assinatura cancelada; copiar o **token** para a variável `KIWIFY_WEBHOOK_TOKEN`; usar o botão **Testar Webhook**.
- [ ] Criar a conta de e-mail transacional (Resend ou SendGrid, plano gratuito para começar) e colar a chave na Railway; trocar `EMAIL_PROVIDER` de `log` para o provedor.
- [ ] Na área de membros da Kiwify, publicar a aula **"Acessar a Secretaria Pista Quente 🔥"** com o link `https://secretaria.tirofacil.com.br` e a orientação de usar o mesmo e-mail da compra.
- [ ] Na página principal da Tiro Fácil, trocar o botão "Já sou assinante" para `https://secretaria.tirofacil.com.br` e republicar a página.
- [ ] Teste de ponta a ponta como Joice: pagar (ou simular) → webhook cria a conta → e-mail de primeiro acesso chega → cria a senha → entra → salva o cadastro → gera a página → sai e volta a entrar. (O script `scripts/test-end-to-end.sh` cobre a parte sem cliente e sem Kiwify real.)
- [ ] Confirmar com o Felipe que a v1 **não tem agendamento automático no Tiro Digital** (a Secretaria prepara a ficha; o lançamento continua manual ou via Lume).
## Teste de ponta a ponta (local, sem gastar nada)
```bash
cd secretaria-pista-quente-hospedagem
bun install
bun test                                    # 9 testes do webhook
DATA_DIR=/tmp/spq-test KIWIFY_WEBHOOK_TOKEN=token-teste EMAIL_PROVIDER=log \
  SESSION_SECRET=teste ADMIN_TOKEN=admin-teste PORT=3101 bun server/src/index.ts &
./scripts/test-end-to-end.sh                # healthz, 401, order_approved, duplicado, login
# Fluxo completo (senha -> login -> pagina): ver o historico de testes em
# scripts/test-end-to-end.sh e o README — o token de primeiro acesso fica
# no banco (SELECT access_token FROM subscribers WHERE email=...).
```
## Custos (pesquisados em 08/12/2026 — confirmar no checkout)
- Railway Hobby: ~US$ 6–10/mês (mínimo US$ 5, vira crédito). Sem fidelidade.
- Resend/SendGrid: plano gratuito para começar (confirmar limites na conta).
- Domínio já pago; Kiwify só cobra taxa por venda (8,99% + R$ 2,49).
- 1 assinante (~R$ 13,68 líquidos/mês) já cobre a hospedagem; 2 pagam o mês com folga.
