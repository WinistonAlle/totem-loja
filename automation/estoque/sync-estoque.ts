/**
 * O que o totem pode vender, com a mesma conta que o caixa usa para aceitar a
 * venda (pdv-gm: getDisponivelParaVenda e checkStockAvailability):
 *
 *   físico da 001 − reservado na 001 − vendas do caixa que o CIGAM ainda não
 *   mostrava na leitura, sem passar do saldo da empresa que emite a nota (100).
 *
 * Até 30/12/2026 valia só o físico da 001, que não baixa durante o dia: a venda
 * de balcão entra como reserva e só vira baixa no fechamento.
 *
 * - `ler` passa por todos os produtos no CIGAM (perto de um minuto, a cada 5);
 * - `publicar` desconta as vendas do caixa e grava, a cada 15 segundos.
 *
 * Leitura que falha (o CIGAM devolve resposta vazia de forma intermitente) NÃO
 * apaga o último valor bom. Grava em products.estoque_cigam, e não em in_stock:
 * in_stock é o "esgotado" manual do admin. O que está em pedido do próprio totem
 * sai na função estoque_livre, no banco.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CigamClient, SaldosDoMaterial } from "../cigam/client";

/**
 * Potes de OMG: o saldo deles na 001 não acompanha a loja, e o caixa vende sem
 * olhar para ele (decisão de 07/10/2026). Vale só o da empresa que emite a nota.
 * Mesma lista de pdv-gm/server/src/cigam/semTetoDeEstoque.ts.
 */
const SEM_TETO_NA_001 = new Set(["002001000002", "002001000004", "002001000006", "002001000008"]);

/** Venda que nunca chegou ao CIGAM não segura estoque para sempre. */
const VALIDADE_MS = 20 * 60_000;
/** Do pedido gravado até a reserva aparecer na 001 (transferência interna). */
const FOLGA_MS = 3 * 60_000;
/** Produto que o CIGAM parou de responder não pode puxar o histórico inteiro de vendas. */
const JANELA_MAXIMA_MS = 24 * 60 * 60_000;

/** `null` = não deu para saber; mantém o valor que já estava. */
export function saldoVendavel(codigo: string, s: SaldosDoMaterial): number | null {
  if (SEM_TETO_NA_001.has(codigo)) return s.naNota;
  if (s.fisico === null) return null;
  return Number(Math.min(s.fisico - s.reservado, s.naNota ?? Infinity).toFixed(3));
}

export type VendaDoCaixa = {
  created_at: string;
  erp_synced_at: string | null;
  order_items: Array<{ cigam_code: string; quantity: number | string; package_weight_kg: number | string | null }>;
};

/** Quanto o caixa vendeu deste material e a leitura feita em `lidoEm` pode não ter visto. */
export function vendidoDepoisDaLeitura(vendas: VendaDoCaixa[], codigo: string, lidoEm: number, agora = Date.now()): number {
  let total = 0;
  for (const v of vendas) {
    const conta = v.erp_synced_at
      ? Date.parse(v.erp_synced_at) + FOLGA_MS >= lidoEm
      : agora - Date.parse(v.created_at) < VALIDADE_MS;
    if (!conta) continue;
    for (const i of v.order_items) {
      if (i.cigam_code.trim() === codigo) total += Number(i.quantity) * (Number(i.package_weight_kg) || 1);
    }
  }
  return Number(total.toFixed(3));
}

type Produto = { id: string; codigo: string; gravado: number | null };

export class EstoqueDoTotem {
  private produtos: Produto[] = [];
  private leituras = new Map<string, { lidoEm: number; saldo: number }>();
  private publicando: Promise<number> | null = null;

  constructor(
    private totem: SupabaseClient,
    private pdv: SupabaseClient,
    private cigam: Pick<CigamClient, "lerSaldos">,
    private empresaEstoque = process.env.CIGAM_ESTOQUE_UNIDADE_NEGOCIO ?? "001",
    private empresaNota = process.env.CIGAM_NOTA_UNIDADE_NEGOCIO ?? "100"
  ) {}

  async ler(): Promise<{ lidos: number; falhas: number; semEstoque: number }> {
    const { data, error } = await this.totem
      .from("products")
      .select("id, cigam_code, estoque_cigam")
      .eq("active", true)
      .not("cigam_code", "is", null);
    if (error) throw new Error(`Falha ao listar produtos para o estoque: ${error.message}`);
    this.produtos = (data ?? [])
      .map((p) => ({ id: p.id, codigo: String(p.cigam_code).trim(), gravado: p.estoque_cigam === null ? null : Number(p.estoque_cigam) }))
      .filter((p) => p.codigo);

    // Um de cada vez, como o PDV: em paralelo o CIGAM devolve mais leituras vazias.
    let lidos = 0, falhas = 0, semEstoque = 0;
    const codigos = new Set(this.produtos.map((p) => p.codigo));
    for (const codigo of this.leituras.keys()) if (!codigos.has(codigo)) this.leituras.delete(codigo);
    for (const codigo of codigos) {
      const lidoEm = Date.now();
      let saldo: number | null = null;
      try {
        saldo = saldoVendavel(codigo, await this.cigam.lerSaldos(codigo, this.empresaEstoque, this.empresaNota));
      } catch (err) {
        if (falhas < 3) console.error(`[estoque] falha ao ler ${codigo}:`, err instanceof Error ? err.message : err);
      }
      if (saldo === null || !Number.isFinite(saldo)) { falhas++; continue; }
      lidos++;
      if (saldo <= 0) semEstoque++;
      this.leituras.set(codigo, { lidoEm, saldo });
    }
    return { lidos, falhas, semEstoque };
  }

  /** Grava só o que mudou. Chamada em cima de outra espera a mesma. */
  publicar(): Promise<number> {
    this.publicando ??= this.gravar().finally(() => { this.publicando = null; });
    return this.publicando;
  }

  private async gravar(): Promise<number> {
    if (!this.leituras.size) return 0;
    const agora = Date.now();
    const maisAntiga = Math.min(agora, ...[...this.leituras.values()].map((l) => l.lidoEm));
    // Sem as vendas o número sairia maior que o real: melhor falhar e manter o anterior.
    const { data, error } = await this.pdv
      .from("orders")
      .select("created_at, erp_synced_at, order_items(cigam_code, quantity, package_weight_kg)")
      .gte("created_at", new Date(Math.max(maisAntiga - VALIDADE_MS - FOLGA_MS, agora - JANELA_MAXIMA_MS)).toISOString());
    if (error) throw new Error(`Falha ao ler as vendas do caixa: ${error.message}`);
    const vendas = (data ?? []) as VendaDoCaixa[];

    let gravados = 0;
    for (const p of this.produtos) {
      const leitura = this.leituras.get(p.codigo);
      if (!leitura) continue;
      const valor = Number((leitura.saldo - vendidoDepoisDaLeitura(vendas, p.codigo, leitura.lidoEm, agora)).toFixed(3));
      if (p.gravado !== null && Math.abs(p.gravado - valor) < 0.0005) continue;
      const { error: erro } = await this.totem
        .from("products")
        .update({ estoque_cigam: valor, estoque_cigam_atualizado_em: new Date().toISOString() })
        .eq("id", p.id);
      if (erro) { console.error(`[estoque] falha ao gravar o estoque do produto ${p.id}: ${erro.message}`); continue; }
      p.gravado = valor;
      gravados++;
    }
    return gravados;
  }
}
