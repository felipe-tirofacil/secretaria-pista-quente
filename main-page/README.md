# Página principal da Tiro Fácil — hospedada direto em tirofacil.com.br

Esta pasta é uma **cópia do build do artefato `tiro-facil-pagina-principal`**
(versão publicada v52 em 09/12/2026: vídeo sem botão de silenciar, roda 1 vez
com botão "Assistir novamente", rodapé com as demonstrações
`tirofacil.com.br/instrutorfelipecruz` e `tirofacil.com.br/despachante-demo`).

O servidor (`server/src/index.ts`) serve estes arquivos quando o Host da
requisição é `tirofacil.com.br` (ou `www.tirofacil.com.br`): `/` serve
`index.html` e `/assets/*` serve os arquivos desta pasta. Qualquer outro host
(por exemplo `secretaria.tirofacil.com.br`) continua servindo a Secretaria
normalmente. As rotas `/api/*`, `/webhooks/*`, `/paginas/*` e `/healthz`
continuam funcionando em qualquer host.

Só estão aqui os arquivos referenciados pelo `index.html` (vídeo v7 e poster).
Não há nenhum link para `muse.ai` nesta página.

## Depois de editar a página principal no artefato

A publicação no muse.ai **não** atualiza mais o site no ar. Depois de cada
edição do artefato, rode:

```bash
bash scripts/sync-main-page.sh
```

O script copia o `index.html` e os assets referenciados do artefato para cá,
confere que não há link para `muse.ai` e mostra o que mudou. Depois é só
commit + push (o deploy na Railway é automático).

## DNS / domínio (passo feito uma vez, no navegador)

1. Na Railway, no serviço `secretaria-pista-quente`, adicionar o domínio
   personalizado `tirofacil.com.br` (a Railway mostra o destino CNAME).
2. No Cloudflare, **remover/desativar só a regra de redirecionamento da raiz**
   (`tirofacil.com.br/` → muse.ai) e criar o registro do ápice apontando
   para a Railway (CNAME com proxy ligado — o Cloudflare achata o CNAME do
   ápice). **Manter** as regras de `/simulado`, `/despachante-demo` e
   `/demonstracao-despachante`: elas disparam antes de chegar ao servidor e
   continuam funcionando. A regra de `/instrutorfelipecruz` foi **desativada
   em 10/12/2026** (a página premium agora é servida pelo servidor, de
   `felipe-page/` — ver `felipe-page/README.md`). O subdomínio
   `secretaria.tirofacil.com.br` não muda.
