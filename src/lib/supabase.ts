import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !chave) throw new Error("Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env");

export const supabase = createClient(url, chave, {
  // A sessão é só do admin e morre com a aba: o totem é um aparelho público.
  auth: { storage: window.sessionStorage, storageKey: "totem-admin" },
});

export const mensagemDe = (e: unknown) => String((e as { message?: string })?.message ?? e ?? "erro desconhecido");
