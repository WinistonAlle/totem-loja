/**
 * Baixa a foto de cada produto e gera uma versão leve em public/fotos.
 * As originais chegam a 4000x6000 px, o que trava o aparelho do totem. O app
 * procura a versão leve pelo nome (src/dominio/foto.ts) e só usa a original se
 * ela não existir. Rodar de novo quando trocar fotos: npm run fotos
 *
 * Saem duas: a quadrada do cardápio (nome.webp) e a deitada da tela do produto
 * (nome-g.webp). O enquadramento de cada uma está em scripts/fotos-foco.json:
 * [centro x, centro y, lado], em fração da foto; "recorte" é produto em fundo
 * branco, que entra inteiro e centralizado. Sem linha lá, usa o centro.
 * Depois de mudar um enquadramento: npm run fotos -- --tudo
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

const foco = JSON.parse(await readFile("scripts/fotos-foco.json", "utf8"));
const refazer = process.argv.includes("--tudo");
const preso = (v, min, max) => Math.round(Math.max(min, Math.min(max, v)));

async function gerar(nome, original) {
  // Uma leitura só: abrir de novo um PNG de 24 MP para cada tamanho é o que demora.
  const { data, info } = await sharp(original).rotate().flatten({ background: "#fff" })
    .resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  const base = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
  const f = foco[nome] ?? [0.5, 0.5];
  const saida = (img, w, h, sufixo, qualidade) => img.resize(w, h).sharpen({ sigma: 0.6 }).webp({ quality: qualidade }).toFile(`public/fotos/${nome}${sufixo}.webp`);

  if (f === "recorte") {
    const produto = await base().trim({ background: "#fff", threshold: 14 }).png().toBuffer();
    for (const [w, h, sufixo] of [[600, 600, ""], [1200, 800, "-g"]]) {
      const cabe = await sharp(produto).resize(Math.round(w * 0.82), Math.round(h * 0.82), { fit: "inside" }).toBuffer();
      await sharp({ create: { width: w, height: h, channels: 3, background: "#fff" } }).composite([{ input: cabe }]).webp({ quality: 82 }).toFile(`public/fotos/${nome}${sufixo}.webp`);
    }
    return;
  }
  const [cx, cy, parte = 1] = f, { width: W, height: H } = info;
  const lado = Math.floor(Math.min(W, H) * parte);
  await saida(base().extract({ left: preso(W * cx - lado / 2, 0, W - lado), top: preso(H * cy - lado / 2, 0, H - lado), width: lado, height: lado }), 600, 600, "", 80);
  const w = Math.min(W, Math.floor(H * 1.5)), h = Math.floor(w / 1.5);
  await saida(base().extract({ left: preso(W * cx - w / 2, 0, W - w), top: preso(H * cy - h / 2, 0, H - h), width: w, height: h }), 1200, 800, "-g", 78);
}

const existentes = new Set(await readdir("public/fotos"));
let novas = 0;
const falhas = [];
const fila = [...chaves];
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let item; (item = fila.pop()); ) {
    const [nome, url] = item;
    if (!refazer && existentes.has(`${nome}.webp`) && existentes.has(`${nome}-g.webp`)) continue;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await gerar(nome, Buffer.from(await r.arrayBuffer()));
      novas++;
    } catch (e) { falhas.push(`${url}: ${e.message}`); }
  }
}));
const sobrando = [...existentes].filter((f) => f.endsWith(".webp") && !chaves.has(f.replace(/(-g)?\.webp$/, "")));
await Promise.all(sobrando.map((f) => rm(`public/fotos/${f}`)));
await writeFile("src/dominio/fotos-leves.json", JSON.stringify([...chaves.keys()].filter((k) => !falhas.some((f) => f.startsWith(chaves.get(k)))).sort()) + "\n");
console.log(`${urls.length} fotos, ${novas} geradas, ${sobrando.length} removidas, ${falhas.length} falhas`);
if (falhas.length) { console.error(falhas.join("\n")); process.exit(1); }
