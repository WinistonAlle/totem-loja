import leves from "./fotos-leves.json";

const disponiveis = new Set<string>(leves);

/** Mesmo cálculo de scripts/gerar-fotos.mjs. */
function chave(url: string): string {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function fotoLeve(url: string | null, grande = false): string | null {
  if (!url) return null;
  const k = chave(url);
  return disponiveis.has(k) ? `/fotos/${k}${grande ? "-g" : ""}.webp` : url;
}
