/**
 * Preço do totem, em centavos. A mesma regra está na função criar_pedido_totem
 * (supabase/migrations/2026-12-23-totem-seguro.sql), que é quem manda: se as
 * duas divergirem o pedido é recusado. supabase/testes compara as duas com o
 * catálogo inteiro.
 *
 *  - as colunas price_cpf_* são por kg quando o item não é "pacote", então
 *    multiplicam pelo peso;
 *  - o PEDIDO vira atacado aos 10 kg, misturando produtos, e aí todos os itens
 *    baixam. É o que o caixa já pratica: em 2.487 vendas do PDV (set a
 *    dez/2026), 99% das que passam de 10 kg saíram no atacado e 0,7% das de
 *    varejo passam disso. Pacote de 50 salgados conta meio quilo (a virada
 *    deles é em 20 pacotes) e pacote de 10 grandes conta 2 kg (vira em 5).
 */
export type Precificavel = {
  name: string;
  is_package: boolean;
  weight: number;
  price_cpf_varejo: number;
  price_cpf_atacado: number;
};

export const META_GRAMAS = 10_000;

const gramas = (p: Precificavel) => Math.round(p.weight * 1000);

/** Quanto um pacote soma para o atacado. */
export function gramasAtacado(p: Precificavel): number {
  if (/\b50 ?un/i.test(p.name)) return 500;
  if (/\b10 ?un/i.test(p.name)) return 2000;
  return gramas(p);
}

/** Quanto custa cada pacote, no varejo ou no atacado. Atacado nunca sai mais caro. */
export function precoUnitario(p: Precificavel, atacado: boolean): number {
  const vale = atacado && p.price_cpf_atacado > 0 ? Math.min(p.price_cpf_atacado, p.price_cpf_varejo) : p.price_cpf_varejo;
  const centavos = Math.round(vale * 100);
  // Conta em inteiros para o meio centavo arredondar igual ao numeric do Postgres.
  return p.is_package || gramas(p) <= 1000 ? centavos : Math.round((centavos * gramas(p)) / 1000);
}

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const quilos = (g: number) =>
  g > 0 && g < 1000 ? `${g} g` : `${(g / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
