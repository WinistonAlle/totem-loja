import { maximoVendavel, type Familia, type Opcao } from "./familias";
import { gramasAtacado, META_GRAMAS, precoUnitario } from "./preco";

/** id do produto -> pacotes. Só vive na memória: recarregou, começa outro cliente. */
export type Sacola = Record<string, number>;

export type Linha = {
  familia: Familia;
  opcao: Opcao;
  quantidade: number;
  unitario: number;
  total: number;
  economia: number;
  /** A mesma linha se o pedido chegar ao atacado. */
  totalAtacado: number;
  gramas: number;
};

export type Soma = {
  total: number; economia: number; pacotes: number; gramas: number;
  /** Chegou aos 10 kg: o pedido inteiro está no preço de atacado. */
  atacado: boolean;
  /** Quanto cai do total ao chegar no atacado. Zero depois de chegar. */
  aEconomizar: number;
};

export function definirQuantidade(sacola: Sacola, opcao: Opcao, quantidade: number): Sacola {
  const q = Math.min(Math.max(0, Math.floor(quantidade)), maximoVendavel(opcao.produto));
  const { [opcao.produto.id]: _antes, ...resto } = sacola;
  if (q === 0) return resto;
  return opcao.produto.id in sacola ? { ...sacola, [opcao.produto.id]: q } : { ...resto, [opcao.produto.id]: q };
}

export function linhasDaSacola(sacola: Sacola, familias: Familia[]): Linha[] {
  const indice = new Map(familias.flatMap((f) => f.opcoes.map((o) => [o.produto.id, { f, o }] as const)));
  const itens = Object.entries(sacola).flatMap(([id, quantidade]) => {
    const achado = indice.get(id);
    return achado ? [{ ...achado, quantidade, gramas: gramasAtacado(achado.o.produto) * quantidade }] : [];
  });
  const atacado = itens.reduce((s, i) => s + i.gramas, 0) >= META_GRAMAS;
  return itens.map(({ f, o, quantidade, gramas }) => {
    const unitario = precoUnitario(o.produto, atacado);
    return {
      familia: f, opcao: o, quantidade, gramas, unitario,
      total: unitario * quantidade,
      economia: (precoUnitario(o.produto, false) - unitario) * quantidade,
      totalAtacado: precoUnitario(o.produto, true) * quantidade,
    };
  });
}

export function somar(linhas: Linha[]): Soma {
  const s = (f: (l: Linha) => number) => linhas.reduce((t, l) => t + f(l), 0);
  const gramas = s((l) => l.gramas), total = s((l) => l.total);
  return {
    total, gramas, economia: s((l) => l.economia), pacotes: s((l) => l.quantidade),
    atacado: gramas >= META_GRAMAS, aEconomizar: total - s((l) => l.totalAtacado),
  };
}

/** Depois de recarregar o catálogo: tira o que acabou e baixa o que passou do estoque. */
export function ajustarAoCatalogo(sacola: Sacola, familias: Familia[]): Sacola {
  let nova: Sacola = {};
  for (const l of linhasDaSacola(sacola, familias)) nova = definirQuantidade(nova, l.opcao, l.quantidade);
  return nova;
}
