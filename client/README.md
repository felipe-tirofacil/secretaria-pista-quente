# Cliente React — como colocar o cliente real aqui
## ATENÇÃO — o cliente NÃO está copiado neste pacote
O cliente React (guia clicável, Credenciamento, Estudos, Cursos, Página,
Simulado, Arte, Circulares — ~8.100 linhas em `App.tsx`) vive no artefato
do Muse (`assistente-iat`, slug `assistente-iat`) e **não pode ser copiado
diretamente daqui pelo pacote de migração**: ele depende do SDK do Muse
(`@hatch/space-sdk`, `ctx.db`, `ctx.blobs`, `ctx.agent.spawnTask`) e só o
construtor do artefato pode exportar/regenerar essa fonte. O que este
pacote entrega é o servidor reescrito + os arquivos de adaptação abaixo.
Quando o artefato for exportado, copie a fonte para cá e adapte conforme
os passos 1–4. Sem isso, o servidor sobe e responde à API, mas serve a
mensagem "cliente ainda não foi colocado" (ver `server/src/index.ts`).
## 1. Copiar a fonte do artefato (fazer no export do artefato)
```
client/
  src/App.tsx        <- do artefato (fonte, ~8.100 linhas)
  src/theme.css      <- do artefato
  src/assets/        <- do artefato (logo, fundos de certificado, PDF circular)
  index.html         <- adaptar: trocar o root do Muse por <div id="root">
```
## 2. Trocar o cliente de API (arquivo já pronto aqui)
`client/src/api.ts` (neste pacote) substitui o `api.ts` original, que usava
`createActionClient` do `@hatch/space-sdk`. Ele expõe os MESMOS métodos
(`login`, `getMySubscription`, `getMyPage`, `saveInstructorPage`,
`uploadPagePhoto`, `submitCircular`, `listCirculars`, `requestFirstAccess`,
`setPassword`, `requestManualActivation`, `requestPageCreation`,
`saveAffiliateLink`, `saveProductAffiliateLink`) sobre REST (`/api/*`) e
com os mesmos formatos de resposta — o `App.tsx` não precisa mudar as
chamadas, só o import continua `./api`.
Diferenças a conferir no `App.tsx` ao adaptar:
- `login` agora cria sessão de verdade (cookie httpOnly) — o cliente não
  precisa guardar flag em localStorage; o servidor devolve o cookie.
- `getMySubscription` virou `GET /api/me`.
- `uploadPagePhoto` e `submitCircular` usam `FormData` (multipart).
- `saveInstructorPage` exige `termoAceito: true` e devolve `link`.
- `requestPageCreation` é síncrono (gerador de template) e devolve
  `createdPageUrl` na hora — o polling de 4s do cliente pode ser mantido
  (a primeira leitura já traz "pronta") ou simplificado.
- Dados de Cursos (turmas, certificados, plano de treino) continuam em
  `localStorage` no cliente — na v1 da hospedagem isso NÃO muda; migrar
  para o banco é um passo separado (ver README principal, "O que NÃO está
  neste pacote").
## 3. Trocar o entrypoint
`client/src/main.tsx` (neste pacote) substitui o `main.tsx` original:
sem `@hatch/space-sdk/client`, com `QueryClient` próprio do
`@tanstack/react-query` e root `<div id="root">`.
## 4. Build
`client/build.mjs` (neste pacote) usa `Bun.build` + plugin do Tailwind
para gerar `client/dist/`. Rodar `bun run build:client` depois de copiar
a fonte. O servidor serve `client/dist` automaticamente.
> Este build ainda NÃO foi testado com o `App.tsx` real (ele não está
> neste pacote). Ao copiar a fonte, rodar o build e corrigir os imports
> que apontarem para `@hatch/space-sdk/*` — nenhum pode restar no cliente.
## Dependências do cliente (adicionar ao package.json na hora do build)
```
react, react-dom, @tanstack/react-query, lucide-react, recharts,
tailwindcss, tailwindcss-safe-area, zod
```
(as mesmas versões do package.json do artefato)
