/**
 * Preço do totem, em centavos. A mesma regra está na função criar_pedido_totem
 * (supabase/migrations/2026-12-23-totem-seguro.sql), que é quem manda: se as
 * duas divergirem o pedido é recusado. supabase/testes compara as duas com o
 * catálogo inteiro.
 *
 * Regras confirmadas com o dono em 04/09/2026:
 *  - as colunas price_cpf_* são por kg quando o item não é "pacote", então
 *    multiplicam pelo peso;
 *  - cada item vira atacado sozinho, pela própria quantidade: salgados
 *    (categorias 2 e 3) aos 10 pacotes, o resto aos 10 kg.
 */
export type Precificavel = {
  category_id: number | null;
  is_package: boolean;
  weight: number;
  price_cpf_varejo: number;
  price_cpf_atacado: number;
};

const CATEGORIAS_POR_CONTAGEM = [2, 3];
const PACOTES_ATACADO = 10;
const GRAMAS_ATACADO = 10_000;

const gramas = (p: Precificavel) => Math.round(p.weight * 1000);
const porContagem = (p: Precificavel) => CATEGORIAS_POR_CONTAGEM.includes(Number(p.category_id));

export function ehAtacado(p: Precificavel, quantidade: number): boolean {
  return porContagem(p) ? quantidade >= PACOTES_ATACADO : gramas(p) * quantidade >= GRAMAS_ATACADO;
}

/** Quanto custa cada pacote quando se leva `quantidade` deste item. */
export function precoUnitario(p: Precificavel, quantidade: number): number {
  const centavos = Math.round((ehAtacado(p, quantidade) ? p.price_cpf_atacado : p.price_cpf_varejo) * 100);
  // Conta em inteiros para o meio centavo arredondar igual ao numeric do Postgres.
  return p.is_package || gramas(p) <= 1000 ? centavos : Math.round((centavos * gramas(p)) / 1000);
}

/** A partir de quantos pacotes o preço baixa, ou null se nunca baixa. */
export function ofertaAtacado(p: Precificavel): { apartirDe: number; preco: number } | null {
  const apartirDe = porContagem(p) ? PACOTES_ATACADO : gramas(p) > 0 ? Math.ceil(GRAMAS_ATACADO / gramas(p)) : 0;
  if (apartirDe < 2) return null;
  const preco = precoUnitario(p, apartirDe);
  return preco > 0 && preco < precoUnitario(p, 1) ? { apartirDe, preco } : null;
}

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
