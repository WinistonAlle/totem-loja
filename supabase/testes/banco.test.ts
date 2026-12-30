/**
 * Roda a migração num Postgres de verdade (PGlite) por cima do esquema antigo e
 * confere o que importa: ninguém de fora escreve, e o preço da tela é o do banco.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { maximoVendavel } from "../../src/dominio/familias";
import { ehAtacado as chegou, ehPacoteDe50, gramasAtacado, pacotesParaAtacado, precoUnitario } from "../../src/dominio/preco";
import { brindes, ehPote } from "../../src/dominio/promocao";

const catalogo = JSON.parse(readFileSync("supabase/testes/catalogo.json", "utf8")) as any[];
const db = new PGlite();
const vendaveis = catalogo.filter((p) => p.estoque_cigam > 0);
const uuid = () => crypto.randomUUID();

async function como<T>(papel: "anon" | "authenticated" | "service_role", claims: object, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${papel}; select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false);`);
  try { return await fn(); } finally { await db.exec("reset role"); }
}
const anon = <T,>(fn: () => Promise<T>) => como("anon", {}, fn);
const pedir = (itens: Array<[string, number]>, total: number, id = uuid(), nome = "Maria") =>
  anon(async () => (await db.query<{ senha: number; total_cents: number }>(
    "select * from public.criar_pedido_totem($1,$2,$3,$4::jsonb)",
    [id, nome, total, JSON.stringify(itens.map(([product_id, quantity]) => ({ product_id, quantity })))]
  )).rows[0]);
const totalEm = (itens: Array<[any, number]>, atacado: boolean, leveOutro: boolean) => {
  const preco = (p: any) => precoUnitario(p, atacado);
  const gratis = brindes(leveOutro ? itens.filter(([p]) => ehPote(p)).map(([p, quantidade]) => ({ id: p.id, preco: preco(p), quantidade })) : []);
  return itens.reduce((s, [p, q]) => s + preco(p) * (q - (gratis.get(p.id) ?? 0)), 0);
};
const ehAtacado = (itens: Array<[any, number]>, leveOutro = true) => chegou({
  gramas: itens.reduce((s, [p, q]) => s + gramasAtacado(p) * q, 0), varejo: totalEm(itens, false, leveOutro), so50: itens.every(([p]) => ehPacoteDe50(p)),
});
const total = (itens: Array<[any, number]>, leveOutro = true) => totalEm(itens, ehAtacado(itens, leveOutro), leveOutro);
const limpar = () => db.exec("delete from public.orders");

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    grant all on storage.objects to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  await db.exec(readFileSync("supabase/base.sql", "utf8").replace(/create extension[^;]*;/i, ""));
  await db.exec(readFileSync("supabase/migrations/2026-09-03-pdv-sync-columns.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/2026-09-28-estoque-cigam.sql", "utf8"));
  for (const p of catalogo) {
    await db.query(
      `insert into public.products (id, old_id, name, category_id, is_package, weight, price_cpf_varejo, price_cpf_atacado, estoque_cigam, in_stock)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [p.id, p.old_id, p.name, p.category_id, p.is_package, p.weight, p.price_cpf_varejo, p.price_cpf_atacado, p.estoque_cigam, p.in_stock]
    );
  }
  await db.exec("update public.products set estoque_cigam = 99999, in_stock = true where estoque_cigam > 0");
  const migracao = readFileSync("supabase/migrations/2026-12-23-totem-seguro.sql", "utf8");
  await db.exec(migracao);
  await db.exec(migracao.replace(/^/, "")).catch((e) => { throw new Error(`a migração precisa poder rodar duas vezes: ${e.message}`); });
}, 60_000);

describe("permissões", () => {
  it("o público lê o catálogo", async () => {
    const r = await anon(() => db.query("select id from public.products"));
    expect(r.rows).toHaveLength(catalogo.length);
  });

  it.each([
    ["criar produto", "insert into public.products (name) values ('x')"],
    ["mudar preço", "update public.products set price_cpf_varejo = 0.01"],
    ["apagar produto", "delete from public.products"],
    ["ler pedidos", "select * from public.orders"],
    ["criar pedido direto", "insert into public.orders (customer_name) values ('x')"],
    ["ler funcionários", "select * from public.employees"],
    ["ler clientes", "select * from public.customers"],
    ["criar aviso", "insert into public.notices (title, body) values ('x','x')"],
    ["ler eventos", "select * from public.app_events"],
    ["pedido pela função antiga", "select * from public.create_order_v1()"],
    ["consultar CPF", "select * from public.get_employee_by_cpf('1')"],
    ["enviar foto", "insert into storage.objects (bucket_id, name) values ('product-images','x')"],
  ])("o público não consegue %s", async (_n, sql) => {
    await expect(anon(() => db.query(sql))).rejects.toThrow(/permission denied|row-level security/);
  });

  it("logado sem ser admin não altera nada", async () => {
    const r = await como("authenticated", { user_metadata: { role: "admin" } }, () =>
      db.query("update public.products set name = 'x' returning id"));
    expect(r.rows).toHaveLength(0);
  });

  it("admin altera produto e vê pedido", async () => {
    await como("authenticated", { app_metadata: { role: "admin" } }, async () => {
      const r = await db.query("update public.products set featured = false where id = $1 returning id", [catalogo[0].id]);
      expect(r.rows).toHaveLength(1);
      await db.query("select * from public.orders");
    });
  });

  it("o totem registra evento, mas não gigante", async () => {
    const ev = (m: string) => anon(() => db.query("insert into public.app_events (event_name, message, source) values ('x', $1, 'totem')", [m]));
    await ev("ok");
    await expect(ev("a".repeat(501))).rejects.toThrow();
  });
});

describe("criar_pedido_totem", () => {
  it("cobra o mesmo que a tela em todo o catálogo, varejo e atacado", async () => {
    // Lotes de 90 passam dos 10 kg; de 1 em 1, o mesmo produto fica dos dois lados da linha.
    for (const lote of [90, 7]) for (const q of [1, 2, 3]) {
      for (let i = 0; i < vendaveis.length; i += lote) {
        const itens = vendaveis.slice(i, i + lote).map((p) => [p, q] as [any, number]);
        const r = await pedir(itens.map(([p, n]) => [p.id, n]), total(itens));
        expect(r.total_cents).toBe(total(itens));
      }
      await limpar();
    }
  });

  it("vira atacado exatamente na meta de cada produto e marca o pedido", async () => {
    await limpar();
    for (const p of vendaveis.filter((p, i) => i % 8 === 0 && !ehPote(p))) {
      const n = pacotesParaAtacado({ gramas: 0, varejo: 0, so50: true }, p);
      for (const q of [n - 1, n].filter((x) => x > 0)) {
        const id = uuid();
        const r = await pedir([[p.id, q]], precoUnitario(p, q === n) * q, id);
        expect(r.total_cents).toBe(precoUnitario(p, q === n) * q);
        expect((await db.query<any>("select atacado from public.orders where request_id = $1", [id])).rows[0].atacado).toBe(q === n);
        await limpar();
      }
    }
  });

  it("no pedido misturado, banco e tela viram no mesmo pacote", async () => {
    await limpar();
    const de50 = vendaveis.filter(ehPacoteDe50), outros = vendaveis.filter((p) => !ehPacoteDe50(p) && !ehPote(p));
    const vistos = new Set<boolean>();
    for (let i = 0; i < 24; i++) for (const q of [10, 13, 14, 15]) {
      const itens = [[de50[i % de50.length], q], [outros[(i * 5) % outros.length], 1]] as Array<[any, number]>;
      const id = uuid();
      expect((await pedir(itens.map(([p, n]) => [p.id, n]), total(itens), id)).total_cents).toBe(total(itens));
      const { atacado } = (await db.query<any>("select atacado from public.orders where request_id = $1", [id])).rows[0];
      expect(atacado).toBe(ehAtacado(itens));
      vistos.add(atacado);
      await limpar();
    }
    expect(vistos.size).toBe(2);
  });

  it("compre 1, leve outro: a cada dois potes um é brinde, com preço cheio guardado", async () => {
    await limpar();
    const potes = catalogo.filter(ehPote);
    expect(potes.length).toBeGreaterThanOrEqual(3);
    // Preços diferentes, para o banco e a tela terem de escolher o mesmo brinde.
    for (const [i, p] of potes.entries()) {
      Object.assign(p, { price_cpf_varejo: 12 + (i % 2), price_cpf_atacado: 12, estoque_cigam: 500 });
      await db.query("update public.products set price_cpf_varejo = $2, price_cpf_atacado = 12, estoque_cigam = 500 where id = $1", [p.id, p.price_cpf_varejo]);
    }
    const outro = vendaveis.find((p) => !ehPote(p));
    for (let n = 1; n < 28; n++) {
      const itens = potes.map((p, i) => [p, Math.floor(n / 3 ** i) % 3] as [any, number]).filter(([, q]) => q);
      if (n % 2) itens.push([outro, 1]);
      if (n % 9 === 0) itens.push([potes[0], 60 - n]); // 48 potes pagos ou menos: perto dos R$ 300
      if (n % 5 === 0) itens.push([potes[0], 46 + n % 7]); // passa dos 10 kg só com pote
      const juntos = [...new Map(itens.map(([p, q]) => [p.id, [p, q] as [any, number]])).values()];
      const id = uuid();
      expect((await pedir(juntos.map(([p, q]) => [p.id, q]), total(juntos), id)).total_cents).toBe(total(juntos));
      const linhas = (await db.query<any>("select i.quantity, i.brinde, i.unit_price_cents, i.product_name from public.order_items i join public.orders o on o.id = i.order_id where o.request_id = $1", [id])).rows;
      const soma = (f: (l: any) => boolean) => linhas.filter(f).reduce((s, l) => s + Number(l.quantity), 0);
      const levou = juntos.filter(([p]) => ehPote(p)).reduce((s, [, q]) => s + q, 0);
      expect(soma((l) => l.brinde)).toBe(Math.floor(levou / 2));
      expect(soma((l) => /pote/i.test(l.product_name))).toBe(levou);
      expect(linhas.every((l) => l.unit_price_cents > 0)).toBe(true);
      await limpar();
    }
  });

  it("com a promoção desligada no admin, cobra todos os potes", async () => {
    const p = catalogo.find(ehPote);
    await expect(anon(() => db.query("update public.totem_config set leve_outro = false"))).rejects.toThrow(/permission denied/);
    await como("authenticated", { app_metadata: { role: "admin" } }, () => db.query("update public.totem_config set leve_outro = false"));
    await expect(pedir([[p.id, 2]], total([[p, 2]]))).rejects.toThrow("PRECO_MUDOU");
    expect((await pedir([[p.id, 2]], total([[p, 2]], false))).total_cents).toBe(p.price_cpf_varejo * 200);
    await db.exec("update public.totem_config set leve_outro = true");
  });

  it("senha cresce, e reenviar o mesmo pedido não duplica", async () => {
    await limpar();
    const p = vendaveis[0];
    const id = uuid();
    const a = await pedir([[p.id, 1]], total([[p, 1]]), id);
    const repetido = await pedir([[p.id, 1]], total([[p, 1]]), id);
    const b = await pedir([[p.id, 1]], total([[p, 1]]));
    expect([a.senha, repetido.senha, b.senha]).toEqual([1, 1, 2]);
    expect((await db.query("select id from public.orders")).rows).toHaveLength(2);
  });

  it("depois da 999 volta para a 1", async () => {
    await db.exec("update public.orders set senha = 999 where senha = 2");
    const p = vendaveis[0];
    expect((await pedir([[p.id, 1]], total([[p, 1]]))).senha).toBe(1);
  });

  it("recusa o que não deve passar", async () => {
    await limpar();
    const p = vendaveis[0];
    const esgotado = catalogo.find((x) => x.estoque_cigam <= 0);
    await expect(pedir([[p.id, 1]], 1)).rejects.toThrow("PRECO_MUDOU");
    await expect(pedir([[esgotado.id, 1]], 1)).rejects.toThrow("SEM_ESTOQUE");
    await expect(pedir([[uuid(), 1]], 1)).rejects.toThrow("SEM_ESTOQUE");
    await expect(pedir([[p.id, 0]], 0)).rejects.toThrow("PEDIDO_INVALIDO");
    await expect(pedir([[p.id, 1], [p.id, 1]], 1)).rejects.toThrow("PEDIDO_INVALIDO");
    await expect(pedir([], 0)).rejects.toThrow("PEDIDO_INVALIDO");
    await expect(pedir([[p.id, 1]], total([[p, 1]]), uuid(), "   ")).rejects.toThrow("NOME_VAZIO");
    expect((await db.query("select id from public.orders")).rows).toHaveLength(0);
  });

  describe("estoque", () => {
    const p = vendaveis.find((x) => !ehPote(x) && x.weight > 1)!;
    const q = (n: number) => pedir([[p.id, n]], total([[p, n]]));
    const estoque = (valor: number, unidade: string) => db.query("update public.products set estoque_cigam = $2, cigam_unit = $3 where id = $1", [p.id, valor, unidade]);
    const livre = async () => Number((await anon(() => db.query<any>("select livre from public.estoque_livre() where product_id = $1", [p.id]))).rows[0].livre);
    const naTela = async () => maximoVendavel({ ...p, estoque_cigam: await livre(), cigam_unit: (await db.query<any>("select cigam_unit from public.products where id = $1", [p.id])).rows[0].cigam_unit });
    afterAll(async () => { await limpar(); await estoque(99999, "PCT"); });

    it.each(["PCT", "KG"])("não vende mais do que tem, e o pedido aberto segura (%s)", async (un) => {
      await limpar();
      await estoque(3 * (un === "KG" ? p.weight : 1), un);
      expect(await naTela()).toBe(3);
      await expect(q(4)).rejects.toThrow("SEM_ESTOQUE");
      await q(2);
      expect(await naTela()).toBe(1);
      await expect(q(2)).rejects.toThrow("SEM_ESTOQUE");
      await q(1);
      expect(await naTela()).toBe(0);
      await expect(q(1)).rejects.toThrow("SEM_ESTOQUE");
    });

    it("diz qual item faltou", async () => {
      await limpar();
      await estoque(1, "PCT");
      const outro = vendaveis.find((x) => x.id !== p.id && !ehPote(x))!;
      const erro: any = await pedir([[outro.id, 1], [p.id, 2]], 1).catch((e) => e);
      expect(erro.message).toContain("SEM_ESTOQUE");
      expect(JSON.parse(erro.detail)).toEqual([p.id]);
    });

    it("libera ao cancelar, ao vencer os 30 minutos e depois de pago", async () => {
      await estoque(5, "PCT");
      for (const [sql, sobra] of [
        ["update public.orders set status = 'cancelado'", 5],
        ["update public.orders set created_at = now() - interval '29 minutes'", 3],
        ["update public.orders set created_at = now() - interval '31 minutes'", 5],
        ["update public.orders set paid_at = now()", 3],
        ["update public.orders set paid_at = now() - interval '2 minutes'", 5],
      ] as Array<[string, number]>) {
        await limpar();
        await q(2);
        expect(await naTela()).toBe(3);
        await db.exec(sql);
        expect(await naTela()).toBe(sobra);
      }
    });

    it("reenviar o mesmo pedido funciona mesmo sem sobrar estoque", async () => {
      await limpar();
      await estoque(2, "PCT");
      const id = uuid();
      const a = await pedir([[p.id, 2]], total([[p, 2]]), id);
      expect(await pedir([[p.id, 2]], total([[p, 2]]), id)).toEqual(a);
    });
  });

  it("segura enxurrada de pedidos", async () => {
    await limpar();
    const p = vendaveis[0];
    for (let i = 0; i < 30; i++) await pedir([[p.id, 1]], total([[p, 1]]));
    await expect(pedir([[p.id, 1]], total([[p, 1]]))).rejects.toThrow("MUITOS_PEDIDOS");
  });
});
