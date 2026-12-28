// Conta única do atleta multi-clubes (28/12/2026, ordem do Felipe):
// a identidade é uma só por e-mail/WhatsApp normalizados. A mesma
// pessoa abrindo o link de clubes diferentes cai sempre na mesma
// conta; documentos e armas são da conta, competições e histórico
// ficam separados por clube.
export function normalizarEmailAtleta(v: unknown): string {
  return String(v ?? "").trim().toLowerCase();
}
export function normalizarWhatsappAtleta(v: unknown): string {
  let digitos = String(v ?? "").replace(/\D/g, "");
  // +55 (22) 99999-0000 e (22) 99999-0000 são a mesma pessoa.
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55"))
    digitos = digitos.slice(2);
  if (digitos.length === 11 && digitos.startsWith("0")) digitos = digitos.slice(1);
  return digitos;
}
export type ContaAtletaIdentidade = { id: number; email: string; whatsapp: string };
// Agrupa contas que são a mesma pessoa (mesmo e-mail normalizado ou
// mesmo WhatsApp normalizado, inclusive por transitividade: A=B pelo
// e-mail e B=C pelo WhatsApp viram um grupo só). Cada grupo vem com o
// menor id primeiro, que é a conta principal que sobrevive à fusão.
export function gruposContasDuplicadas(contas: ContaAtletaIdentidade[]): number[][] {
  const pai = new Map<number, number>(contas.map((c) => [c.id, c.id]));
  const raiz = (id: number): number => {
    let r = id;
    while (pai.get(r) !== r) r = pai.get(r)!;
    let atual = id;
    while (pai.get(atual) !== r) { const prox = pai.get(atual)!; pai.set(atual, r); atual = prox; }
    return r;
  };
  const unir = (a: number, b: number) => { const ra = raiz(a), rb = raiz(b); if (ra !== rb) pai.set(Math.max(ra, rb), Math.min(ra, rb)); };
  const porChave = new Map<string, number>();
  for (const conta of contas) {
    const chaves = [
      normalizarEmailAtleta(conta.email) ? `email:${normalizarEmailAtleta(conta.email)}` : "",
      normalizarWhatsappAtleta(conta.whatsapp) ? `whats:${normalizarWhatsappAtleta(conta.whatsapp)}` : "",
    ].filter(Boolean);
    for (const chave of chaves) {
      const outra = porChave.get(chave);
      if (outra !== undefined) unir(conta.id, outra);
      else porChave.set(chave, conta.id);
    }
  }
  const grupos = new Map<number, number[]>();
  for (const conta of contas) {
    const r = raiz(conta.id);
    grupos.set(r, [...(grupos.get(r) ?? []), conta.id]);
  }
  return [...grupos.values()]
    .filter((g) => g.length > 1)
    .map((g) => [...g].sort((a, b) => a - b))
    .sort((a, b) => a[0]! - b[0]!);
}
