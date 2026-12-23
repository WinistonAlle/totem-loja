import { useCallback } from "react";
import { supabase } from "../lib/supabase";
import { dataHora, useCarga } from "./uso";

type Evento = { id: string; event_name: string; severity: string; message: string; created_at: string };

const NOMES: Record<string, string> = {
  app_boot: "Totem ligado", app_crash: "Tela travou e reiniciou", catalog_load_failure: "Cardápio não carregou",
  order_success: "Pedido enviado", order_failure: "Pedido falhou", order_adjusted: "Sacola ajustada na confirmação", health_alert: "Alerta do vigia",
};

async function buscar() {
  const [problemas, estoque, ligado] = await Promise.all([
    supabase.from("app_events").select("id, event_name, severity, message, created_at").neq("severity", "info").order("created_at", { ascending: false }).limit(60),
    supabase.from("products").select("estoque_cigam_atualizado_em").not("estoque_cigam_atualizado_em", "is", null).order("estoque_cigam_atualizado_em", { ascending: false }).limit(1),
    supabase.from("app_events").select("created_at").eq("event_name", "app_boot").order("created_at", { ascending: false }).limit(1),
  ]);
  if (problemas.error) throw problemas.error;
  if (estoque.error) throw estoque.error;
  return { problemas: problemas.data as Evento[], estoque: estoque.data[0]?.estoque_cigam_atualizado_em as string | undefined, ligado: ligado.data?.[0]?.created_at as string | undefined };
}

export function Saude() {
  const { dados, erro } = useCarga(useCallback(buscar, []), 30_000);
  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (!dados) return <p className="vazio-admin">Verificando…</p>;
  const umDia = Date.now() - 86_400_000;
  const recentes = dados.problemas.filter((e) => e.severity === "error" && new Date(e.created_at).getTime() > umDia).length;
  return (
    <>
      <dl className="numeros">
        <div><dt>Erros nas últimas 24 horas</dt><dd className={recentes ? "ruim" : ""}>{recentes}</dd></div>
        <div><dt>Última mudança de estoque vinda do CIGAM</dt><dd>{dados.estoque ? dataHora(dados.estoque) : "nunca"}</dd></div>
        <div><dt>Totem ligado pela última vez</dt><dd>{dados.ligado ? dataHora(dados.ligado) : "nunca"}</dd></div>
      </dl>
      <h2>Últimos problemas</h2>
      {!dados.problemas.length && <p className="vazio-admin">Nenhum problema registrado.</p>}
      <ul className="registros">
        {dados.problemas.map((e) => (
          <li key={e.id} className="registro">
            <span className={`situacao ${e.severity === "error" ? "ruim" : "meio"}`}>{NOMES[e.event_name] ?? e.event_name}</span>
            <span className="cresce">{e.message}<small>{dataHora(e.created_at)}</small></span>
          </li>
        ))}
      </ul>
    </>
  );
}
