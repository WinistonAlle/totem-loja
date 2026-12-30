import { mensagemDe, supabase } from "../lib/supabase";
import { agruparFamilias, maximoVendavel, type Familia, type Produto } from "./familias";
import { DEMO } from "./pedido";
import { maisVendidas } from "./sugestoes";

export type Aviso = { id: string; title: string; body: string | null; image_url: string };
/** Escolhas da loja no admin. `tema` "auto" segue o calendário. */
export type Config = { tema: string; leveOutro: boolean };
export const CONFIG_PADRAO: Config = { tema: "auto", leveOutro: true };
export type Catalogo = { familias: Familia[]; avisos: Aviso[]; config: Config; carregadoEm: number };

/** Ordem e nome das categorias na tela. A 7 se chama "Kits e Combos" no banco, mas só tem alho em creme. */
export const CATEGORIAS: Array<{ id: number; nome: string }> = [
  { id: 1, nome: "Pão de queijo" },
  { id: 3, nome: "Para fritar" },
  { id: 2, nome: "Assados" },
  { id: 4, nome: "Pães e roscas" },
  { id: 5, nome: "Biscoitos" },
  { id: 7, nome: "Alho em creme" },
  { id: 6, nome: "Salgados grandes" },
  { id: 8, nome: "Outros" },
  { id: 9, nome: "Outros" },
];

const COLUNAS =
  "id, name, category_id, is_package, weight, price_cpf_varejo, price_cpf_atacado, image_path, description, display_order, featured, is_launch, estoque_cigam, cigam_unit";

/** O que sobra depois dos pedidos do totem em aberto. Se falhar, vale o do CIGAM: o banco confere na confirmação. */
async function estoqueLivre(): Promise<Map<string, number> | null> {
  if (DEMO) return null; // a demonstração roda no banco que ainda não tem a função
  const { data, error } = await supabase.rpc("estoque_livre").abortSignal(AbortSignal.timeout(12_000));
  if (error || !Array.isArray(data)) return null;
  return new Map(data.map((l: { product_id: string; livre: number | string }) => [l.product_id, Number(l.livre)]));
}

/** Só o estoque, sem mexer em preço: para conferir a sacola no meio da compra. */
export async function atualizarEstoque(catalogo: Catalogo): Promise<Catalogo | null> {
  const livre = await estoqueLivre();
  if (!livre) return null;
  const familias = catalogo.familias.flatMap((f) => {
    const opcoes = f.opcoes
      .map((o) => ({ ...o, produto: { ...o.produto, estoque_cigam: livre.get(o.produto.id) ?? 0 } }))
      .filter((o) => maximoVendavel(o.produto) > 0);
    return opcoes.length ? [{ ...f, opcoes }] : [];
  });
  return { ...catalogo, familias };
}

export async function carregarCatalogo(): Promise<Catalogo> {
  const limite = AbortSignal.timeout(12_000);
  const [produtos, pesos, avisos, config, livre] = await Promise.all([
    supabase.from("products").select(COLUNAS).eq("active", true).eq("in_stock", true).gt("estoque_cigam", 0).abortSignal(limite),
    supabase.from("weight").select("product_id, weight").abortSignal(limite),
    supabase.from("notices").select("id, title, body, image_url").eq("is_published", true).order("created_at", { ascending: false }).abortSignal(limite),
    supabase.from("totem_config").select("tema, leve_outro").limit(1).abortSignal(limite),
    estoqueLivre(),
  ]);
  // Sem os pesos o preço sairia errado; sem os avisos só falta a vitrine, e sem
  // as escolhas da loja vale o padrão (o banco confere o total de qualquer jeito).
  if (produtos.error) throw new Error(mensagemDe(produtos.error));
  if (pesos.error) throw new Error(mensagemDe(pesos.error));

  const pesoDe = new Map(pesos.data.map((p) => [p.product_id, Number(p.weight)]));
  const lista = produtos.data
    .map((p): Produto => ({
      ...p,
      weight: pesoDe.get(p.id) ?? Number(p.weight ?? 0),
      price_cpf_varejo: Number(p.price_cpf_varejo ?? 0),
      price_cpf_atacado: Number(p.price_cpf_atacado ?? 0),
      display_order: Number(p.display_order ?? 999999),
      estoque_cigam: livre ? livre.get(p.id) ?? 0 : Number(p.estoque_cigam ?? 0),
    }))
    .filter((p) => p.price_cpf_varejo > 0 && maximoVendavel(p) > 0);
  if (!lista.length) throw new Error("O catálogo veio vazio.");

  return {
    familias: agruparFamilias(lista),
    avisos: ((avisos.data ?? []) as Aviso[]).filter((a) => a.image_url),
    config: config.data?.[0] ? { tema: config.data[0].tema, leveOutro: config.data[0].leve_outro } : CONFIG_PADRAO,
    carregadoEm: Date.now(),
  };
}

/** Escolhidos no admin; sem nenhum, os que mais vendem no caixa. */
export function destaques(familias: Familia[]): Familia[] {
  const escolhidos = familias.filter((f) => f.destaque || f.lancamento);
  if (escolhidos.length) return escolhidos;
  const vendidas = maisVendidas(familias);
  return vendidas.length ? vendidas : CATEGORIAS.flatMap((c) => familias.filter((f) => f.categoria === c.id).slice(0, 2));
}
