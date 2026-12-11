// Logo personalizada do Gerenciador Tiro Fácil WhatsApp (pedido do Felipe,
// 11/12/2026): o balão de conversa do WhatsApp, mas com o alvo da Tiro
// Fácil dentro — em vez do ícone genérico de mensagens. Desenhada no mesmo
// estilo dos ícones Lucide (traço, `stroke="currentColor"`), para herdar a
// cor do círculo laranja do cartão do Painel de Tiro. O alvo é o mesmo
// símbolo da marca: dois círculos concêntricos com o ponto central.
//
// Uso: no cartão "Gerenciador Tiro Fácil WhatsApp" da guia Clube de Tiro,
// no lugar do `MessagesSquare` genérico.

type TiroFacilWhatsAppIconProps = {
  className?: string;
  strokeWidth?: number;
  "aria-hidden"?: boolean | "true" | "false";
};

export function TiroFacilWhatsAppIcon({
  className,
  strokeWidth = 2.25,
  "aria-hidden": ariaHidden,
}: TiroFacilWhatsAppIconProps) {
  return (
    <svg
      aria-hidden={ariaHidden}
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Balão de conversa do WhatsApp, com a cauda embaixo à esquerda. */}
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      {/* Alvo da Tiro Fácil dentro do balão. */}
      <circle cx="12" cy="11" r="4" />
      <circle cx="12" cy="11" r="1.8" />
      <circle cx="12" cy="11" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}
