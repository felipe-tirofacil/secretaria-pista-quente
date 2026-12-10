# Página premium de Felipe Cruz — hospedada direto em tirofacil.com.br/instrutorfelipecruz

Esta pasta é uma **cópia do build do artefato `formulario-de-laudo-de-tiro-premium`**
(página única rolável, azul-marinho, com fotos, armas, checklist, FAQ,
prateleira do simulado, apostilas oficiais da PF e envio da ficha pelo
WhatsApp).

O servidor (`server/src/index.ts`) serve estes arquivos quando o Host da
requisição é `tirofacil.com.br` (ou `www.tirofacil.com.br`):
`/instrutorfelipecruz` (com ou sem barra final) serve `index.html` e
`/instrutorfelipecruz/assets/*` serve as fotos. Qualquer outro host
(por exemplo `secretaria.tirofacil.com.br`) continua servindo a Secretaria
normalmente. As rotas `/api/*`, `/webhooks/*`, `/paginas/*` e `/healthz`
continuam funcionando em qualquer host.

Diferença em relação ao artefato: os 5 `src="assets/..."` foram reescritos
para o caminho absoluto `/instrutorfelipecruz/assets/...`, para a página
funcionar servida em `/instrutorfelipecruz` (sem barra final o navegador
resolveria o caminho relativo contra a raiz e bateria nos assets da
página principal). Não há nenhum link para `muse.ai` nesta página — o
formulário é 100% estático e monta o link `wa.me/5522988388160` no
navegador do aluno; nenhum dado passa pelo servidor.

Assets (todos presentes, copiados do artefato):
- `foto-de-perfil.jpg` — perfil de Felipe
- `foto-de-capa.jpg` — capa (sala de aula, camisa vermelha)
- `masada-icon.png` — Pistola Israelense IWI MASSADA
- `rt66-icon.png` — Revólver TAURUS RT66
- `puma-icon.png` — Carabina / Fuzil CBC PUMA 24 Polegadas
- A Espingarda CAL.12 não tem foto por decisão do layout (cartão `nofoto`,
  com descrição do calibre) — igual ao artefato.

## Depois de editar a página premium no artefato

A publicação no muse.ai **não** atualiza mais o site no ar. Depois de cada
edição do artefato, rode:

```bash
bash scripts/sync-felipe-page.sh
```

O script copia o `index.html` e os assets referenciados do artefato para cá,
reescreve os caminhos dos assets para o absoluto, confere que não há link
para `muse.ai` e mostra o que mudou. Depois é só commit + push (o deploy na
Railway é automático).

## DNS / Cloudflare (passo feito uma vez, no navegador)

No Cloudflare, **desativar/remover só a regra de redirecionamento de
`/instrutorfelipecruz`** (`tirofacil.com.br/instrutorfelipecruz` → muse.ai).
Enquanto a regra existir, ela dispara antes de chegar ao servidor e a
página hospedada não é alcançada — o visitante continua caindo no artefato
do Muse. Manter as regras de `/simulado`, `/despachante-demo` e
`/demonstracao-despachante`. Nada muda no DNS nem no subdomínio
`secretaria.tirofacil.com.br`.
