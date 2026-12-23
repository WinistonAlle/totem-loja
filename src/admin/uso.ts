import { useCallback, useEffect, useState } from "react";
import { mensagemDe, supabase } from "../lib/supabase";

/** Carrega, guarda o erro em português e permite recarregar. */
export function useCarga<T>(buscar: () => Promise<T>, repetirMs?: number) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const recarregar = useCallback(async () => {
    try { setDados(await buscar()); setErro(""); }
    catch (e) { setErro(`Não foi possível carregar: ${mensagemDe(e)}`); }
  }, [buscar]);
  useEffect(() => {
    void recarregar();
    if (!repetirMs) return;
    const t = setInterval(recarregar, repetirMs);
    return () => clearInterval(t);
  }, [recarregar, repetirMs]);
  return { dados, erro, recarregar };
}

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Reduz no navegador antes de enviar: foto de câmera tem 24 MP e trava o totem. */
export async function enviarImagem(bucket: "product-images" | "notices", pasta: string, arquivo: File, maior: number): Promise<string> {
  const bitmap = await createImageBitmap(arquivo).catch(() => { throw new Error("Este arquivo não é uma imagem que o navegador consiga abrir."); });
  const escala = Math.min(1, maior / Math.max(bitmap.width, bitmap.height));
  const tela = document.createElement("canvas");
  tela.width = Math.round(bitmap.width * escala);
  tela.height = Math.round(bitmap.height * escala);
  const ctx = tela.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(bitmap, 0, 0, tela.width, tela.height);
  const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("Não foi possível preparar a imagem.");
  const caminho = `${pasta}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(caminho, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(caminho).data.publicUrl;
}
