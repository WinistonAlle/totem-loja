import dados from "./combinacoes.json";
import { maximoVendavel, type Familia, type Opcao } from "./familias";
import { gramasAtacado, META_GRAMAS, precoUnitario } from "./preco";
import { ehPote } from "./promocao";
import type { Linha, Soma } from "./sacola";

const vendas = dados.familias as unknown as Record<string, [number, string]>;
const juntos = dados.juntos as unknown as Record<string, Array<[string, number]>>;

export type Sugestao = { familia: Familia; opcao: Opcao; motivo: string };

/** O pacote que mais sai da família; sem venda medida, o primeiro. */
export const maisLevada = (f: Familia): Opcao => f.opcoes.find((o) => o.produto.id === vendas[f.id]?.[1]) ?? f.opcoes[0];

/**
 * O que combina com a sacola, pelo que os clientes da loja levam juntos
 * (scripts/gerar-combinacoes.mjs). Pesa quanto sai junto e quanto isso é
 * próprio do par: o pão de queijo, que sai em tudo, não toma o lugar dos outros.
 * No máximo dois do mesmo tipo, para não virar uma fila de coxinhas.
 */
export function sugerir(linhas: Linha[], familias: Familia[], quantas = 4): Sugestao[] {
  const tem = new Set(linhas.map((l) => l.familia.id));
  const naSacola = [...new Map(linhas.map((l) => [l.familia.id, l.familia])).values()];
  const nota = new Map<string, { valor: number; parte: number; com: Familia }>();
  for (const a of naSacola) {
    for (const [b, parte] of juntos[a.id] ?? []) {
      if (tem.has(b)) continue;
      const valor = parte * Math.sqrt(Math.min(6, parte / (vendas[b]?.[0] ?? 1)));
      const antes = nota.get(b);
      nota.set(b, {
        valor: valor + (antes?.valor ?? 0),
        ...(antes && antes.parte >= parte ? { parte: antes.parte, com: antes.com } : { parte, com: a }),
      });
    }
  }
  // Quem não tem par medido entra depois, pelo que mais sai na loja.
  const pontos = (f: Familia) => nota.get(f.id)?.valor ?? (vendas[f.id]?.[0] ?? 0) / 100;
  const porTipo = new Map<string, number>();
  const escolhidas: Sugestao[] = [];
  for (const familia of familias.filter((f) => !tem.has(f.id) && pontos(f) > 0 && !f.opcoes.some((o) => ehPote(o.produto))).sort((a, b) => pontos(b) - pontos(a))) {
    const tipo = `${familia.categoria}|${familia.secao}`;
    if ((porTipo.get(tipo) ?? 0) >= 2) continue;
    porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + 1);
    const n = nota.get(familia.id);
    const em10 = Math.round((n?.parte ?? 0) * 10);
    escolhidas.push({
      familia, opcao: maisLevada(familia),
      motivo: !n ? "Um dos mais pedidos da loja" : em10 >= 3 ? `${em10} em cada 10 levam com ${n.com.nome}` : `Sai bastante com ${n.com.nome}`,
    });
    if (escolhidas.length === quantas) break;
  }
  return escolhidas;
}

export type Completar = { familia: Familia; opcao: Opcao; quantidade: number; aMais: number };

const PERTO_GRAMAS = 6_000;

/**
 * Perto do atacado, completar custa pouco porque o resto da sacola fica mais
 * barato. Acha o jeito que menos pesa no bolso, entre o que já está na sacola e
 * o que combina com ela. `aMais` pode ser negativo: leva mais e paga menos.
 */
export function completarAtacado(linhas: Linha[], soma: Soma, sugestoes: Sugestao[]): Completar | null {
  if (soma.atacado || soma.gramas < PERTO_GRAMAS) return null;
  const opcoes = [...linhas.map((l) => ({ ...l, tem: l.quantidade })), ...sugestoes.map((s) => ({ ...s, tem: 0 }))].filter((o) => !ehPote(o.opcao.produto));
  const jeitos = opcoes.flatMap(({ familia, opcao, tem }) => {
    const cada = gramasAtacado(opcao.produto);
    const quantidade = cada > 0 ? Math.ceil((META_GRAMAS - soma.gramas) / cada) : Infinity;
    if (tem + quantidade > maximoVendavel(opcao.produto)) return [];
    return [{ familia, opcao, quantidade, aMais: precoUnitario(opcao.produto, true) * quantidade - soma.aEconomizar }];
  });
  return jeitos.sort((a, b) => a.aMais - b.aMais)[0] ?? null;
}

/** Os que mais saem, com no máximo três de cada categoria. */
export function maisVendidas(familias: Familia[], quantas = 12): Familia[] {
  const porCategoria = new Map<number, number>();
  return familias
    .filter((f) => vendas[f.id])
    .sort((a, b) => vendas[b.id][0] - vendas[a.id][0])
    .filter((f) => {
      const n = (porCategoria.get(f.categoria) ?? 0) + 1;
      porCategoria.set(f.categoria, n);
      return n <= 3;
    })
    .slice(0, quantas);
}
