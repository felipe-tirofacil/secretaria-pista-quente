// Campo de senha/PIN/código com botão olho mostrar/ocultar
// (pedido do Felipe, 28/12/2026: "um olho pra visualizar as senhas
// digitadas em todas"). Um componente só para Secretaria, Atleta e
// demais telas do cliente React: o olho alterna password<->text sem
// apagar o valor, sem submeter o formulário (type="button") e
// mantendo o inputMode (PIN continua com teclado numérico).
// Estado visual: olho aberto = visível, olho cortado = oculto.
import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** Nome do segredo para o leitor de tela: "senha", "PIN", "código", "token"… */
  rotuloOlho?: string;
  /** Campo centralizado (PIN de desbloqueio): reserva espaço dos dois lados. */
  centralizado?: boolean;
};

export function CampoSenha({ rotuloOlho = "senha", centralizado = false, className, style, ...props }: Props) {
  const [visivel, setVisivel] = useState(false);
  const rotulo = visivel ? `Ocultar ${rotuloOlho}` : `Mostrar ${rotuloOlho}`;
  return (
    <span className="relative block w-full">
      <input
        {...props}
        type={visivel ? "text" : "password"}
        className={className}
        style={{ paddingRight: "3rem", ...(centralizado ? { paddingLeft: "3rem" } : {}), ...style }}
      />
      <button
        type="button"
        aria-label={rotulo}
        aria-pressed={visivel}
        title={rotulo}
        // Não rouba o foco nem fecha o teclado do celular ao tocar no olho.
        // Transform inline: a regra .tf-main button:active do tema
        // substituiria o -translate-y-1/2 e o botão pularia no toque,
        // fazendo o clique cair no campo (visto no 2FA, 28/12/2026).
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVisivel((v) => !v)}
        style={{ transform: "translateY(-50%)" }}
        className="absolute right-1 top-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] transition-colors hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]"
      >
        {visivel ? <Eye className="h-5 w-5" aria-hidden="true" /> : <EyeOff className="h-5 w-5" aria-hidden="true" />}
      </button>
    </span>
  );
}
