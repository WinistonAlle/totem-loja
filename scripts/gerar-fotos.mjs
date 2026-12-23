/**
 * Baixa a foto de cada produto e gera uma versão leve em public/fotos.
 * As originais chegam a 4000x6000 px, o que trava o aparelho do totem. O app
 * procura a versão leve pelo nome (src/dominio/foto.ts) e só usa a original se
 * ela não existir. Rodar de novo quando trocar fotos: npm run fotos
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";

const env = Object.fromEntries(
  (await readFile(".env", "utf8")).split("\n").filter((l) => l.startsWith("VITE_"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")])
);
// Mesmo cálculo de src/dominio/foto.ts
const chave = (url) => {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

const resposta = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/products?select=image_path&active=eq.true`, {
  headers: { apikey: env.VITE_SUPABASE_ANON_KEY },
});
if (!resposta.ok) throw new Error(`Catálogo não respondeu: HTTP ${resposta.status}`);
const urls = [...new Set((await resposta.json()).map((p) => p.image_path).filter(Boolean))];

await mkdir("public/fotos", { recursive: true });
const chaves = new Map(urls.map((u) => [chave(u), u]));
if (chaves.size !== urls.length) throw new Error("Duas fotos com a mesma chave");

const existentes = new Set(await readdir("public/fotos"));
let novas = 0;
const falhas = [];
const fila = [...chaves];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let item; (item = fila.pop()); ) {
    const [nome, url] = item;
    if (existentes.has(`${nome}.webp`)) continue;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const webp = await sharp(Buffer.from(await r.arrayBuffer())).rotate()
        .resize(720, 720, { fit: "cover", position: "attention" }).flatten({ background: "#fff" })
        .webp({ quality: 78 }).toBuffer();
      await writeFile(`public/fotos/${nome}.webp`, webp);
      novas++;
    } catch (e) { falhas.push(`${url}: ${e.message}`); }
  }
}));
const sobrando = [...existentes].filter((f) => f.endsWith(".webp") && !chaves.has(f.replace(".webp", "")));
await Promise.all(sobrando.map((f) => rm(`public/fotos/${f}`)));
await writeFile("src/dominio/fotos-leves.json", JSON.stringify([...chaves.keys()].filter((k) => !falhas.some((f) => f.startsWith(chaves.get(k)))).sort()) + "\n");
console.log(`${urls.length} fotos, ${novas} geradas, ${sobrando.length} removidas, ${falhas.length} falhas`);
if (falhas.length) { console.error(falhas.join("\n")); process.exit(1); }
