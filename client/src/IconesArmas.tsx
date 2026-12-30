// Ícones próprios das armas do atleta (30/12/2026, pedido do Felipe):
// pistola, revólver, carabina/fuzil e espingarda em linha dourada,
// para o cartão da guia Armas mostrar a arma de verdade em vez de só
// o alvo. Desenho em SVG nosso (viewBox largo 36x24, traço currentColor
// herdando o âmbar do Icone), reconhecível no tamanho pequeno do cartão:
// pistola = ferrolho + empunhadura inclinada; revólver = tambor redondo
// + cano; carabina/fuzil = luneta + carregador curvo + coronha;
// espingarda = cano com tubo embaixo e pump estriado.
export type TipoIconeArma = "pistola" | "revolver" | "carabina-fuzil" | "espingarda";

// Mapeia o tipo vindo do CRAF: primeiro a categoria guardada
// (pistola/revolver/carabina-fuzil/espingarda), depois o texto livre do
// tipo lido do documento (ex.: "CARABINA FUZIL", "PISTOLA SEMIAUTOMATICA",
// "REVOLVER", "ESPINGARDA"). Sem reconhecer, devolve "" e quem chama usa
// o alvo como reserva.
export function tipoIconeArma(categoria?: string | null, tipoArma?: string | null): TipoIconeArma | "" {
  const texto = `${categoria ?? ""} ${tipoArma ?? ""}`
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  if (/\bESPINGARDA\b/.test(texto)) return "espingarda";
  if (/\bREVOLVER\b/.test(texto)) return "revolver";
  if (/\b(CARABINA|FUZIL)\b/.test(texto)) return "carabina-fuzil";
  if (/\bPISTOLA\b/.test(texto)) return "pistola";
  return "";
}

const TRACOS: Record<TipoIconeArma, React.ReactNode> = {
  pistola: (<>
    <path d="M5.2 6V4.6h3V6M28.6 6V4.8" />
    <path d="M3 6h27.5A1.5 1.5 0 0 1 32 7.5V11h-12.5l-1 2.8a1 1 0 0 1-.95.7h-3.6a1 1 0 0 1-.95-.7L12 11h-1.2L8.6 19.2a1.6 1.6 0 0 1-1.55 1.3H5.2a1.4 1.4 0 0 1-1.35-1.75L5.8 11H3Z" />
    <path d="M4.6 9h25.4M15.4 11.3c.2 1.1-.3 1.9-1.1 2.5M9.4 14.2 8.1 18.6" />
  </>),
  revolver: (<>
    <path d="M30.6 7.5V5.7M5.6 7.4 3.7 5.5" />
    <path d="M17.2 7.5h15.3V11H18.6l1.7 2.4h-2.4" />
    <path d="M18.4 9.3h14.1" />
    <circle cx="13.4" cy="10.6" r="4.3" />
    <circle cx="13.4" cy="10.6" r="1.1" />
    <path d="M4.6 7.2C7.2 6.3 10.2 6.1 13.2 6.4M9.9 14.1C8.1 16.6 7.3 19 8.3 21a1.5 1.5 0 0 0 1.4.9h2.1a1.4 1.4 0 0 0 1.35-1.8c-.5-2-.2-3.8.8-5.4" />
    <path d="M14.6 14.3c1.8.2 3 1.3 3 2.8 0 1.7-1.4 2.8-3.2 2.8h-1.1M15.8 14.6c.1 1-.3 1.8-1 2.3" />
  </>),
  "carabina-fuzil": (<>
    <rect x="14.2" y="5.6" width="7.2" height="2.1" rx="1.05" />
    <path d="M16.2 7.7v1.6M19.8 7.7v1.6" />
    <path d="M19.5 10.2H34M34 8.9v2.6M19.5 12.4h8.6" />
    <path d="M12.6 9.3h7.2v4.3h-7.2Z" />
    <path d="M12.6 10.6 6 12.2 3.5 18.5a1.2 1.2 0 0 0 1.15 1.6h2.4l3.5-6h2" />
    <path d="M14.4 13.6l-.9 3.6a1.2 1.2 0 0 0 1.15 1.5h1.5l.8-5.1M17.9 13.6c.2 2 1 3.7 2.4 5l2.1-1.2c-1.2-1.1-1.9-2.4-2.1-3.8Z" />
  </>),
  espingarda: (<>
    <path d="M32.6 8.5V6.7" />
    <path d="M15.5 8.5H34M16 12.1h15.6" />
    <rect x="21" y="10.5" width="6.8" height="3.5" rx="1.2" />
    <path d="M23.2 10.7v3.1M25.5 10.7v3.1" />
    <path d="M10.8 8h5.4v5.6h-5.4Z" />
    <path d="M10.8 10 5.6 12 3.6 18.7a1.2 1.2 0 0 0 1.15 1.6h2.3l3.2-5.9h1.8" />
    <path d="M12.4 13.6c1.7 0 2.8 1 2.8 2.2 0 1.4-1.2 2.3-2.8 2.3" />
  </>),
};

export function IconeArma({ tipo, className = "h-6 w-9" }: { tipo: TipoIconeArma; className?: string }) {
  return (
    <svg viewBox="0 0 36 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {TRACOS[tipo]}
    </svg>
  );
}
