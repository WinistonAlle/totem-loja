import { supabase } from "./supabase";

/**
 * Diário do totem (app_events). "order_failure" é o nome que o vigia
 * (automation/pdv-sync/vigia.ts) procura para avisar a equipe: não renomear.
 * Nunca lança: registrar não pode atrapalhar o cliente.
 */
export async function registrar(
  event_name: "app_boot" | "app_crash" | "catalog_load_failure" | "order_success" | "order_failure" | "order_adjusted",
  severity: "info" | "warning" | "error",
  message: string,
  payload?: Record<string, unknown>
): Promise<void> {
  try {
    await supabase.from("app_events").insert({ event_name, severity, message: message.slice(0, 500), payload: payload ?? null, source: "totem" });
  } catch { /* sem rede: segue o atendimento */ }
}
