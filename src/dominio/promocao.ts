/**
 * "Compre 1, leve outro" dos potes de alho em creme. Vale entre sabores: a cada
 * dois potes, um é por conta da casa. Em 146 vendas do PDV (ago a dez/2026) o
 * caixa cobra o mais barato do par, e aqui é igual.
 *
 * O brinde continua com preço cheio no pedido: o PDV não cobra, mas leva esse
 * valor para o pedido de bonificação no CIGAM (nota tipo B, CFOP 5910).
 * A mesma conta está em criar_pedido_totem, no banco.
 */
export const ehPote = (p: { name: string }) => /\bOMG Pote\b/i.test(p.name);

/** Quantos de cada produto saem de graça. */
export function brindes(potes: Array<{ id: string; preco: number; quantidade: number }>): Map<string, number> {
  let resta = Math.floor(potes.reduce((s, p) => s + p.quantidade, 0) / 2);
  const gratis = new Map<string, number>();
  for (const p of [...potes].sort((a, b) => b.preco - a.preco || (a.id < b.id ? -1 : 1))) {
    const n = Math.min(resta, p.quantidade);
    if (n) gratis.set(p.id, n);
    resta -= n;
  }
  return gratis;
}
