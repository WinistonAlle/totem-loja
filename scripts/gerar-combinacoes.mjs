/**
 * Refaz src/dominio/combinacoes.json: o que mais sai e o que sai junto, medido
 * nas vendas do PDV. Só lê. Vale rodar a cada dois ou três meses, ou quando o
 * mix mudar:
 *   npm run combinacoes            últimos 120 dias, direto do PDV (.env do servidor)
 *   npm run combinacoes -- arq.json  vendas já baixadas: [{ i: [[codigo, nome, qtd, brinde]] }]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import "dotenv/config";
import { buildSync } from "esbuild";

const saida = join(tmpdir(), `familias-${process.pid}.mjs`);
buildSync({ entryPoints: ["src/dominio/familias.ts"], bundle: true, format: "esm", platform: "node", outfile: saida });
const { agruparFamilias } = await import(saida);

async function tudo(consulta) {
  const linhas = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta().order("id").range(i, i + 999);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

async function vendasDoPdv() {
  const pdv = createClient(process.env.PDV_SUPABASE_URL, process.env.PDV_SUPABASE_SERVICE_ROLE_KEY);
  const desde = new Date(Date.now() - 120 * 86400_000).toISOString();
  const pedidos = await tudo(() => pdv.from("orders").select("id").eq("status", "PAID").gte("created_at", desde).in("price_table", ["002", "003", "004"]));
  const de = new Map(pedidos.map((p) => [p.id, { i: [] }]));
  for (const i of await tudo(() => pdv.from("order_items").select("id, order_id, cigam_code, product_name, quantity, bonificacao").gte("created_at", desde)))
    de.get(i.order_id)?.i.push([i.cigam_code, i.product_name, Number(i.quantity), i.bonificacao ? 1 : 0]);
  return [...de.values()];
}

const totem = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY);
const { data: produtos, error } = await totem.from("products").select("*").eq("active", true);
if (error) throw error;
const familiaDe = new Map();
for (const f of agruparFamilias(produtos.map((p) => ({ ...p, estoque_cigam: Number(p.estoque_cigam ?? 0) }))))
  for (const o of f.opcoes) if (o.produto.cigam_code) familiaDe.set(o.produto.cigam_code.trim(), { f: f.id, p: o.produto.id });

const arquivo = process.argv[2];
const vendas = arquivo ? JSON.parse(readFileSync(arquivo, "utf8")) : await vendasDoPdv();
const cestas = vendas
  .map((v) => v.i.filter((i) => !i[3]).map((i) => familiaDe.get(String(i[0]).trim())).filter(Boolean))
  .filter((c) => c.length);

const mais = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
const sozinho = new Map(), junto = new Map(), opcoes = new Map();
for (const c of cestas) {
  const fs = [...new Set(c.map((x) => x.f))];
  for (const x of new Set(c)) mais(opcoes.get(x.f) ?? opcoes.set(x.f, new Map()).get(x.f), x.p);
  for (const a of fs) {
    mais(sozinho, a);
    for (const b of fs) if (a !== b) mais(junto.get(a) ?? junto.set(a, new Map()).get(a), b);
  }
}
const tres = (n) => Math.round(n * 1000) / 1000;
const ordenado = [...sozinho].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const dados = {
  vendas: cestas.length,
  // família -> [parte das vendas em que aparece, produto (pacote) mais levado dela]
  familias: Object.fromEntries(ordenado.map(([f, n]) => [f, [tres(n / cestas.length), [...opcoes.get(f)].sort((a, b) => b[1] - a[1])[0][0]]])),
  // família -> quem mais sai com ela: [família, parte de quem leva a primeira e também leva esta]
  juntos: Object.fromEntries(ordenado.filter(([, n]) => n >= 20).map(([f, n]) => [
    f, [...(junto.get(f) ?? [])].filter(([, q]) => q >= 6 && q / n >= 0.04).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([b, q]) => [b, tres(q / n)]),
  ])),
};
writeFileSync("src/dominio/combinacoes.json", `${JSON.stringify(dados)}\n`);
console.log(`${cestas.length} vendas, ${ordenado.length} famílias, ${Object.keys(dados.juntos).length} com combinação`);
