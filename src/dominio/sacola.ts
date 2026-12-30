import { maximoVendavel, type Familia, type Opcao } from "./familias";
import { ehAtacado, ehPacoteDe50, gramasAtacado, precoUnitario, type Progresso } from "./preco";
import { brindes, ehPote } from "./promocao";

/** id do produto -> pacotes. Só vive na memória: recarregou, começa outro cliente. */
export type Sacola = Record<string, number>;

export type Linha = {
  familia: Familia;
  opcao: Opcao;
  quantidade: number;
  unitario: number;
  /** Quantos destes são por conta da casa. */
  brinde: number;
  total: number;
  economia: number;
  /** A mesma linha se o pedido chegar ao atacado. */
  totalAtacado: number;
  gramas: number;
  /** A mesma linha em preço de varejo, sem os brindes. */
  varejo: number;
};

export type Soma = Progresso & {
  total: number; economia: number; pacotes: number;
  /** Valor do que sai de graça no "compre 1, leve outro". */
  presente: number;
  /** Chegou à meta (ver preco.ts): o pedido inteiro está no preço de atacado. */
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

export function linhasDaSacola(sacola: Sacola, familias: Familia[], leveOutro = true): Linha[] {
  const indice = new Map(familias.flatMap((f) => f.opcoes.map((o) => [o.produto.id, { f, o }] as const)));
  const itens = Object.entries(sacola).flatMap(([id, quantidade]) => {
    const achado = indice.get(id);
    return achado ? [{ ...achado, id, quantidade, gramas: gramasAtacado(achado.o.produto) * quantidade }] : [];
  });
  const gratisCom = (noAtacado: boolean) =>
    leveOutro
      ? brindes(itens.filter((i) => ehPote(i.o.produto)).map((i) => ({ id: i.id, quantidade: i.quantidade, preco: precoUnitario(i.o.produto, noAtacado) })))
      : new Map<string, number>();
  const gratisNoVarejo = gratisCom(false), gratisNoAtacado = gratisCom(true);
  const noVarejo = (i: (typeof itens)[number]) => precoUnitario(i.o.produto, false) * (i.quantidade - (gratisNoVarejo.get(i.id) ?? 0));
  const atacado = ehAtacado({
    gramas: itens.reduce((s, i) => s + i.gramas, 0),
    varejo: itens.reduce((s, i) => s + noVarejo(i), 0),
    so50: itens.every((i) => ehPacoteDe50(i.o.produto)),
  });
  const gratis = atacado ? gratisNoAtacado : gratisNoVarejo;
  return itens.map((item) => {
    const { f, o, id, quantidade, gramas } = item;
    const unitario = precoUnitario(o.produto, atacado);
    const brinde = gratis.get(id) ?? 0;
    return {
      familia: f, opcao: o, quantidade, gramas, unitario, brinde, varejo: noVarejo(item),
      total: unitario * (quantidade - brinde),
      economia: (precoUnitario(o.produto, false) - unitario) * (quantidade - brinde),
      totalAtacado: precoUnitario(o.produto, true) * (quantidade - (gratisNoAtacado.get(id) ?? 0)),
    };
  });
}

export function somar(linhas: Linha[]): Soma {
  const s = (f: (l: Linha) => number) => linhas.reduce((t, l) => t + f(l), 0);
  const total = s((l) => l.total);
  const progresso = { gramas: s((l) => l.gramas), varejo: s((l) => l.varejo), so50: linhas.every((l) => ehPacoteDe50(l.opcao.produto)) };
  return {
    ...progresso, total, economia: s((l) => l.economia), pacotes: s((l) => l.quantidade), presente: s((l) => l.unitario * l.brinde),
    atacado: ehAtacado(progresso), aEconomizar: total - s((l) => l.totalAtacado),
  };
}

/** Ficou um pote pago sem o par: o cliente ainda tem um de graça para escolher. */
export const faltaPote = (linhas: Linha[]) => linhas.filter((l) => ehPote(l.opcao.produto)).reduce((s, l) => s + l.quantidade, 0) % 2 === 1;

/** Depois de recarregar o catálogo: tira o que acabou e baixa o que passou do estoque. */
export function ajustarAoCatalogo(sacola: Sacola, familias: Familia[]): Sacola {
  let nova: Sacola = {};
  for (const l of linhasDaSacola(sacola, familias)) nova = definirQuantidade(nova, l.opcao, l.quantidade);
  return nova;
}

/** O que mudou na sacola por falta de estoque, já no jeito de dizer ao cliente. */
export function faltas(antes: Sacola, depois: Sacola, familias: Familia[]): string[] {
  return linhasDaSacola(antes, familias).flatMap((l) => {
    const ficou = depois[l.opcao.produto.id] ?? 0;
    if (ficou >= l.quantidade) return [];
    const nome = l.familia.nomeCompleto;
    return [ficou === 0 ? `${nome} acabou e saiu da sua sacola.` : `${nome}: só ${ficou === 1 ? "temos 1 pacote" : `temos ${ficou} pacotes`}.`];
  });
}
