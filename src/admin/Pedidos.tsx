import { useCallback, useState } from "react";
import { reais } from "../dominio/preco";
import { mensagemDe, supabase } from "../lib/supabase";
import { dataHora, useCarga } from "./uso";

type Pedido = {
  id: string; senha: number | null; customer_name: string | null; status: string; created_at: string; total_cents: number;
  pdv_sync_status: string | null; pdv_sync_error: string | null; pdv_order_number: string | null; pdv_nota_fiscal: string | null; paid_at: string | null;
  order_items: Array<{ id: string; product_name: string; quantity: number; unit_price_cents: number; brinde?: boolean }>;
};

function situacao(p: Pedido): { texto: string; cor: string } {
  if (p.status === "cancelado") return { texto: "Cancelado", cor: "apagado" };
  if (p.paid_at) return { texto: "Pago", cor: "bom" };
  if (p.pdv_sync_status === "SENT") return { texto: "Esperando no caixa", cor: "meio" };
  if (p.pdv_sync_status === "ERROR") return { texto: "Não chegou ao caixa", cor: "ruim" };
  return { texto: "Enviando ao caixa", cor: "meio" };
}

export function Pedidos() {
  const [dias, setDias] = useState(1);
  const [aberto, setAberto] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [falha, setFalha] = useState("");

  const buscar = useCallback(async () => {
    const desde = new Date();
    desde.setHours(0, 0, 0, 0);
    desde.setDate(desde.getDate() - (dias - 1));
    const { data, error } = await supabase.from("orders")
      .select("id, senha, customer_name, status, created_at, total_cents, pdv_sync_status, pdv_sync_error, pdv_order_number, pdv_nota_fiscal, paid_at, order_items(id, product_name, quantity, unit_price_cents, brinde)")
      .gte("created_at", desde.toISOString()).order("created_at", { ascending: false }).limit(1000);
    if (error) throw error;
    return data as Pedido[];
  }, [dias]);
  const { dados, erro, recarregar } = useCarga(buscar, 15_000);

  async function alterar(id: string, campos: Record<string, unknown>) {
    const { error } = await supabase.from("orders").update(campos).eq("id", id);
    setFalha(error ? `Não foi possível alterar: ${mensagemDe(error)}` : "");
    setCancelando(null);
    void recarregar();
  }

  const validos = (dados ?? []).filter((p) => p.status !== "cancelado");
  const pagos = validos.filter((p) => p.paid_at);
  const vendido = pagos.reduce((s, p) => s + p.total_cents, 0);
  const porProduto = new Map<string, number>();
  for (const p of validos) for (const i of p.order_items) porProduto.set(i.product_name, (porProduto.get(i.product_name) ?? 0) + Number(i.quantity));
  const maisPedidos = [...porProduto].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <>
      <div className="filtros" role="group" aria-label="Período">
        {[[1, "Hoje"], [7, "7 dias"], [30, "30 dias"]].map(([d, n]) => <button key={d} aria-pressed={dias === d} onClick={() => setDias(Number(d))}>{n}</button>)}
      </div>
      {(erro || falha) && <p className="erro" role="alert">{erro || falha}</p>}
      {dados && (
        <>
          <dl className="numeros">
            <div><dt>Pedidos feitos no totem</dt><dd>{validos.length}</dd></div>
            <div><dt>Pagos no caixa</dt><dd>{pagos.length}</dd></div>
            <div><dt>Vendido (pagos)</dt><dd>{reais(vendido)}</dd></div>
            <div><dt>Valor médio por pedido pago</dt><dd>{pagos.length ? reais(Math.round(vendido / pagos.length)) : "sem vendas"}</dd></div>
          </dl>
          {maisPedidos.length > 0 && (
            <section className="mais-pedidos"><h2>Mais pedidos no período</h2><ol>{maisPedidos.map(([n, q]) => <li key={n}><span>{n}</span><b>{q} {q === 1 ? "pacote" : "pacotes"}</b></li>)}</ol></section>
          )}
          {!dados.length && <p className="vazio-admin">Nenhum pedido neste período. Eles aparecem aqui assim que um cliente confirma no totem.</p>}
          <ul className="registros">
            {dados.map((p) => {
              const s = situacao(p);
              return (
                <li key={p.id}>
                  <button className="registro" aria-expanded={aberto === p.id} onClick={() => setAberto(aberto === p.id ? null : p.id)}>
                    <b className="registro-senha">{p.senha ? String(p.senha).padStart(3, "0") : "sem senha"}</b>
                    <span className="cresce">{p.customer_name}<small>{dataHora(p.created_at)}{p.pdv_order_number && `, pedido ${p.pdv_order_number} no CIGAM`}</small></span>
                    <span className={`situacao ${s.cor}`}>{s.texto}</span>
                    <strong>{reais(p.total_cents)}</strong>
                  </button>
                  {aberto === p.id && (
                    <div className="detalhe">
                      <ul>{p.order_items.map((i) => <li key={i.id}><span>{Number(i.quantity)} x {i.product_name}</span><span>{i.brinde ? "Brinde" : reais(Number(i.quantity) * i.unit_price_cents)}</span></li>)}</ul>
                      {p.pdv_nota_fiscal && <p>Nota fiscal {p.pdv_nota_fiscal}</p>}
                      {p.pdv_sync_status === "ERROR" && <p className="erro">Motivo: {p.pdv_sync_error}. O sistema tenta de novo sozinho a cada minuto.</p>}
                      {!p.paid_at && p.status !== "cancelado" && (
                        <div className="acoes">
                          {p.pdv_sync_status === "ERROR" && <button onClick={() => alterar(p.id, { pdv_sync_status: null, pdv_sync_error: null })}>Enviar ao caixa agora</button>}
                          {cancelando === p.id
                            ? <><button className="perigo" onClick={() => alterar(p.id, { status: "cancelado", cancelled_at: new Date().toISOString() })}>Sim, cancelar o pedido</button><button onClick={() => setCancelando(null)}>Não cancelar</button></>
                            : <button onClick={() => setCancelando(p.id)}>Cancelar pedido</button>}
                          {cancelando === p.id && p.pdv_sync_status === "SENT" && <p>Ele já está na fila do PDV: descarte também na aba Totem do PDV.</p>}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {!dados && !erro && <p className="vazio-admin">Carregando pedidos…</p>}
    </>
  );
}
