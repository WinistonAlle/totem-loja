import { registrar } from "../lib/eventos";
import { mensagemDe, supabase } from "../lib/supabase";
import type { Linha } from "./sacola";
import { somar } from "./sacola";

export type Resultado =
  | { tipo: "ok"; senha: number; total: number }
  | { tipo: "sem-estoque"; ids: string[] }
  | { tipo: "preco-mudou" }
  | { tipo: "falha" };

/** Build com VITE_DEMO=1: percorre tudo, mas nenhum pedido sai da tela. */
export const DEMO = import.meta.env.VITE_DEMO === "1";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * O mesmo requestId pode ser enviado quantas vezes for preciso: o banco devolve
 * o pedido que já existe em vez de criar outro. Por isso dá para insistir
 * sozinho quando a rede oscila.
 */
export async function enviarPedido(requestId: string, nome: string, linhas: Linha[]): Promise<Resultado> {
  const { total } = somar(linhas);
  if (DEMO) {
    await espera(900);
    return { tipo: "ok", senha: 1 + Math.floor(Math.random() * 99), total };
  }
  const inicio = Date.now();
  let ultimo = "";

  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const { data, error } = await supabase
      .rpc("criar_pedido_totem", {
        p_request_id: requestId,
        p_nome: nome,
        p_total_cents: total,
        p_itens: linhas.map((l) => ({ product_id: l.opcao.produto.id, quantity: l.quantidade })),
      })
      .abortSignal(AbortSignal.timeout(10_000));

    const linha = Array.isArray(data) ? data[0] : data;
    if (!error && linha?.senha) {
      void registrar("order_success", "info", "Pedido enviado pelo totem.", { senha: linha.senha, tentativa, ms: Date.now() - inicio });
      return { tipo: "ok", senha: linha.senha, total: linha.total_cents };
    }

    ultimo = mensagemDe(error ?? "resposta vazia");
    if (ultimo.includes("SEM_ESTOQUE")) {
      void registrar("order_adjusted", "warning", "Item acabou antes de confirmar.", { detalhe: error?.details });
      try { return { tipo: "sem-estoque", ids: JSON.parse(error?.details ?? "[]") }; } catch { return { tipo: "sem-estoque", ids: [] }; }
    }
    if (ultimo.includes("PRECO_MUDOU")) {
      void registrar("order_adjusted", "warning", "Preço mudou antes de confirmar.", { total });
      return { tipo: "preco-mudou" };
    }
    // Recusa do banco não melhora insistindo; falha de rede sim.
    if (error?.code) break;
    if (tentativa < 3) await espera(1500 * tentativa);
  }

  void registrar("order_failure", "error", ultimo || "Falha ao criar pedido.", { itens: linhas.length, ms: Date.now() - inicio });
  return { tipo: "falha" };
}
