import { maximoVendavel, type Familia, type Opcao } from "./familias";
import { ofertaAtacado, precoUnitario } from "./preco";

/** id do produto -> pacotes. Só vive na memória: recarregou, começa outro cliente. */
export type Sacola = Record<string, number>;

export type Linha = {
  familia: Familia;
  opcao: Opcao;
  quantidade: number;
  unitario: number;
  total: number;
  economia: number;
  /** Quantos faltam para o preço baixar, quando está perto. */
  dica: { faltam: number; preco: number } | null;
};

export function definirQuantidade(sacola: Sacola, opcao: Opcao, quantidade: number): Sacola {
  const q = Math.min(Math.max(0, Math.floor(quantidade)), maximoVendavel(opcao.produto));
  const { [opcao.produto.id]: _antes, ...resto } = sacola;
  if (q === 0) return resto;
  return opcao.produto.id in sacola ? { ...sacola, [opcao.produto.id]: q } : { ...resto, [opcao.produto.id]: q };
}

export function linhasDaSacola(sacola: Sacola, familias: Familia[]): Linha[] {
  const indice = new Map(familias.flatMap((f) => f.opcoes.map((o) => [o.produto.id, { f, o }] as const)));
  return Object.entries(sacola).flatMap(([id, quantidade]) => {
    const achado = indice.get(id);
    if (!achado) return [];
    const { produto } = achado.o;
    const unitario = precoUnitario(produto, quantidade);
    const oferta = ofertaAtacado(produto);
    const faltam = oferta ? oferta.apartirDe - quantidade : 0;
    return [{
      familia: achado.f,
      opcao: achado.o,
      quantidade,
      unitario,
      total: unitario * quantidade,
      economia: (precoUnitario(produto, 1) - unitario) * quantidade,
      dica: oferta && faltam > 0 && faltam <= Math.max(2, Math.floor(oferta.apartirDe / 2)) && oferta.apartirDe <= maximoVendavel(produto)
        ? { faltam, preco: oferta.preco } : null,
    }];
  });
}

export const somar = (linhas: Linha[]) => ({
  total: linhas.reduce((s, l) => s + l.total, 0),
  economia: linhas.reduce((s, l) => s + l.economia, 0),
  pacotes: linhas.reduce((s, l) => s + l.quantidade, 0),
});

/** Depois de recarregar o catálogo: tira o que acabou e baixa o que passou do estoque. */
export function ajustarAoCatalogo(sacola: Sacola, familias: Familia[]): Sacola {
  let nova: Sacola = {};
  for (const l of linhasDaSacola(sacola, familias)) nova = definirQuantidade(nova, l.opcao, l.quantidade);
  return nova;
}
