# Extensão Tiro Fácil — Consulta de Processos (Chrome)

Consulta os processos dos clientes no Portal PF / gov.br a partir da
guia **Processos** da Secretaria Pista Quente.

## O problema que ela resolve

O Controle Bélico usa uma **janelinha** para entrar no gov.br — é como
um navegador novo a cada consulta. Por isso, mesmo clicando em "salvar
navegador", o gov.br sempre pedia o código de duas etapas de novo, e o
despachante tinha que ligar para o cliente toda vez para gerar o código.

Esta extensão **não usa janelinha**. Ela abre o portal da PF numa **aba
normal do Chrome**, no mesmo perfil e na mesma janela do despachante
(`chrome.tabs.create` — nunca `chrome.windows.create`, nunca aba
anônima). Os cookies e o navegador confiável do gov.br são os mesmos
de sempre: depois da primeira vez em que o despachante marca "salvar
este navegador", o gov.br só volta a pedir o código quando a sessão
expirar ou os cookies forem limpos.

## Como funciona

1. Na guia Processos da Secretaria, com a extensão instalada, o botão
   vira "Consultar processo (extensão)".
2. Ao clicar, a extensão pede ao servidor da Secretaria a consulta
   daquele cliente (`POST /api/processos/:id/consultar`, com o cookie
   da sessão do despachante logado no mesmo Chrome) e abre o portal
   da PF numa aba normal.
3. O content script preenche o CPF, clica em "Continuar", preenche a
   senha e clica em "Entrar" no gov.br.
4. Se o gov.br pedir verificação em duas etapas ou mostrar CAPTCHA, a
   extensão **para e avisa** — o despachante resolve na aba do portal
   (o cliente envia o código e o despachante digita), e a extensão
   retoma a leitura quando o login concluir. Ela **não resolve CAPTCHA**,
   não tenta burlar verificação do gov.br e **nunca digita nada no campo
   do código**: o preenchimento automático é exatamente CPF, senha e
   "Entrar", uma só vez por consulta.
5. Depois do login, ela lê a lista "Minhas solicitações" (Portal PF)
   ou a tabela de requerimentos (Sinarm) e salva o status na Secretaria
   (`POST /api/processos/:id/resultado`), com data/hora da consulta.
   O tempo de espera entre consultas continua aparecendo na guia como
   informação ("Próxima consulta em MM:SS"), mas o botão "Consultar"
   nunca trava — um clique só abre o portal e não garante que o
   processo foi consultado.

## Segurança das credenciais

- CPF e senha gov.br do cliente ficam cifrados no servidor da
  Secretaria (AES-256-GCM, só com consentimento registrado) — como
  já era na guia Processos.
- A extensão **não grava** CPF/senha em lugar nenhum: nem em
  `chrome.storage`, nem em `localStorage`, nem em arquivo, nem em log.
  As credenciais vivem só numa variável em memória do service worker
  durante a consulta e são apagadas ao terminar, ao fechar a aba, ao
  trocar de cliente ou ao expirar (10 min).
- A página da Secretaria nunca recebe a senha em texto puro nesse
  fluxo — só o background da extensão, que a passa ao content script
  do gov.br por mensagem interna da extensão.

## Limites honestos

- O gov.br e a PF mudam o layout de tempos em tempos. Os seletores de
  login e de leitura da lista são "melhor esforço", com vários
  fallbacks. Se um campo não for encontrado, a extensão avisa e deixa
  a aba aberta para o login manual — a guia continua funcionando no
  modo manual de sempre.
- A extensão só funciona no Chrome (computador) com o despachante
  logado na Secretaria no mesmo perfil. Não funciona no celular.
- A primeira consulta de um cliente ainda pode pedir o código de duas
  etapas (o navegador ainda não é "confiável" para aquela conta).
  Depois de marcar "salvar este navegador" na aba normal, as próximas
  não devem pedir — até a sessão expirar ou os cookies serem limpos.

## Instalação local (carregar descompactada)

1. Baixe o `.zip` em https://secretaria.tirofacil.com.br/extensao/tiro-facil-processos.zip
   (ou gere com `./scripts/build-extensao.sh`) e descompacte numa pasta.
2. No Chrome, abra `chrome://extensions` e ligue o **Modo do desenvolvedor**
   (canto superior direito).
3. Clique em **Carregar sem compactação** e escolha a pasta da extensão.
4. Abra a Secretaria (https://secretaria.tirofacil.com.br), guia
   **Processos** — deve aparecer "Status: instalada ✓". Se ainda
   aparecer "não detectada": recarregue a página (F5) e toque no botão
   "Já instalei — verificar novamente" da guia. Importante: se a
   Secretaria já estava aberta quando você instalou, é preciso
   recarregar — o Chrome só injeta a extensão nas páginas carregadas
   depois da instalação.
5. Para atualizar: baixe o zip novo, descompacte por cima da mesma pasta
   e clique no botão de recarregar da extensão em `chrome://extensions`.

## Publicar na Chrome Web Store (caminho, não feito ainda)

1. Criar/conta de desenvolvedor Chrome Web Store (taxa única de US$ 5,
   conta Google do Felipe) em https://chromewebstore.google.com/devconsole
2. Empacotar com `./scripts/build-extensao.sh` (gera o `.zip`).
3. Enviar o zip como novo item, preencher descrição, ícones e capturas
   de tela, e enviar para revisão (a revisão do Google leva em geral
   alguns dias; extensões que lidam com login de terceiros passam por
   revisão mais rigorosa — a descrição deve deixar claro que as
   credenciais são do próprio despachante, com autorização do cliente).
4. Depois de aprovado, a instalação passa a ser pela loja, com
   atualização automática — sem precisar do modo desenvolvedor.
