/**
 * Preço do totem, em centavos. A mesma regra está na função criar_pedido_totem
 * (supabase/migrations/2026-12-23-totem-seguro.sql), que é quem manda: se as
 * duas divergirem o pedido é recusado. supabase/testes compara as duas com o
 * catálogo inteiro.
 *
 *  - as colunas price_cpf_* são por kg quando o item não é "pacote", então
 *    multiplicam pelo peso;
 *  - o PEDIDO inteiro vira atacado aos 10 kg ou aos R$ 300 em preço de varejo,
 *    o que vier primeiro. Só pacotes de 50: 20 pacotes, e o valor não conta
 *    (decisão do dono, 30/12/2026). O valor é sempre o de varejo, já sem os
 *    brindes: medido no preço de atacado, o pedido viraria e desviraria;
 *  - pacote de 50 conta meio quilo (20 pacotes = 10 kg) e o de 10 grandes conta
 *    2 kg (vira em 5), como o caixa já praticava.
 */
export type Precificavel = {
  name: string;
  is_package: boolean;
  weight: number;
  price_cpf_varejo: number;
  price_cpf_atacado: number;
};

export const META_GRAMAS = 10_000;
export const META_CENTAVOS = 30_000;

const gramas = (p: Precificavel) => Math.round(p.weight * 1000);

export const ehPacoteDe50 = (p: { name: string }) => /\b50 ?un/i.test(p.name);

/** Quanto um pacote soma para o atacado. */
export function gramasAtacado(p: Precificavel): number {
  if (ehPacoteDe50(p)) return 500;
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

/** O que decide se o pedido é atacado. */
export type Progresso = {
  gramas: number;
  /** Total em preço de varejo, já sem os brindes. */
  varejo: number;
  /** Só tem pacote de 50 (sacola vazia também conta). */
  so50: boolean;
};

export const ehAtacado = (p: Progresso) => p.gramas >= META_GRAMAS || (!p.so50 && p.varejo >= META_CENTAVOS);

/** De 0 a 1, pela meta que está mais perto. */
export const parteDoAtacado = (p: Progresso) => Math.min(1, Math.max(p.gramas / META_GRAMAS, p.so50 ? 0 : p.varejo / META_CENTAVOS));

export const somarAoProgresso = (p: Progresso, produto: Precificavel, quantidade: number): Progresso => ({
  gramas: p.gramas + gramasAtacado(produto) * quantidade,
  varejo: p.varejo + precoUnitario(produto, false) * quantidade,
  so50: p.so50 && ehPacoteDe50(produto),
});

/** Quantos pacotes deste produto levam o pedido ao atacado. */
export function pacotesParaAtacado(p: Progresso, produto: Precificavel): number {
  const cada = gramasAtacado(produto), preco = precoUnitario(produto, false);
  const porPeso = cada > 0 ? Math.ceil((META_GRAMAS - p.gramas) / cada) : Infinity;
  const porValor = preco > 0 && !(p.so50 && ehPacoteDe50(produto)) ? Math.ceil((META_CENTAVOS - p.varejo) / preco) : Infinity;
  return Math.max(1, Math.min(porPeso, porValor));
}

/** "Faltam 2 kg ou R$ 80,00"; só com pacotes de 50, "Faltam 6 pacotes". */
export function quantoFalta(p: Progresso): string {
  if (p.so50 && p.gramas > 0) {
    const n = Math.ceil((META_GRAMAS - p.gramas) / 500);
    return n === 1 ? "Falta 1 pacote" : `Faltam ${n} pacotes`;
  }
  return `Faltam ${quilos(META_GRAMAS - p.gramas)} ou ${reais(META_CENTAVOS - p.varejo)}`;
}

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const quilos = (g: number) =>
  g > 0 && g < 1000 ? `${g} g` : `${(g / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
