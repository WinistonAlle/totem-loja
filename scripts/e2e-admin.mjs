/** Percorre o admin com login e banco simulados. Nada é gravado de verdade. */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { acessivel } from "./acessivel.mjs";

const produtos = JSON.parse(readFileSync("supabase/testes/catalogo.json", "utf8")).map((p) => ({ in_stock: true, active: true, ...p }));
const agora = Date.now();
const item = (id, product_name, quantity, unit_price_cents) => ({ id, product_name, quantity, unit_price_cents });
const pedidos = [
  { id: "a", senha: 43, customer_name: "João", status: "aguardando", created_at: new Date(agora).toISOString(), total_cents: 2015, pdv_sync_status: "ERROR", pdv_sync_error: "Produto sem código CIGAM: Coxinha", pdv_order_number: null, pdv_nota_fiscal: null, paid_at: null, order_items: [item("1", "Coxinha (festa)", 1, 2015)] },
  { id: "b", senha: 42, customer_name: "Maria Clara", status: "aguardando", created_at: new Date(agora - 6e5).toISOString(), total_cents: 15300, pdv_sync_status: "SENT", pdv_sync_error: null, pdv_order_number: "015046", pdv_nota_fiscal: "56789", paid_at: new Date(agora).toISOString(), order_items: [item("2", "Pão de Queijo Premium 55g – Pacote 5kg", 2, 7650)] },
];
const servidor = await preview({ preview: { port: 4198, strictPort: true, host: "127.0.0.1" }, logLevel: "error" });
const navegador = await chromium.launch();
const pasta = process.env.FOTOS;
const exigir = (c, m) => { if (!c) throw new Error(m); };

async function rodar(nome, viewport, papel) {
  const ctx = await navegador.newContext({ viewport, serviceWorkers: "block" });
  const pg = await ctx.newPage();
  const gravou = [], erros = [];
  pg.on("pageerror", (e) => erros.push(e.message));
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await pg.route(/\/(rest|auth|storage)\/v1\//, (rota) => {
    const r = rota.request(), u = new URL(r.url()), m = r.method();
    const json = (b, status = 200) => rota.fulfill({ status, headers: cab, contentType: "application/json", body: JSON.stringify(b) });
    if (m === "OPTIONS") return json({});
    if (u.pathname.includes("/object/public/")) return rota.fulfill({ status: 404, headers: cab });
    if (u.pathname.endsWith("/token")) {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const user = { id: "u", aud: "authenticated", email: "loja@teste.local", app_metadata: papel ? { role: papel } : {}, user_metadata: {} };
      return json({ access_token: `${b64({ alg: "HS256" })}.${b64({ sub: "u", exp: agora / 1000 + 3600 | 0 })}.x`, token_type: "bearer", expires_in: 3600, refresh_token: "r", user });
    }
    if (u.pathname.endsWith("/logout")) return rota.fulfill({ status: 204, headers: cab });
    const tabela = u.pathname.split("/v1/")[1];
    if (m !== "GET") { gravou.push({ m, tabela, corpo: r.postDataJSON(), filtro: u.search }); return json([{ id: "a" }]); }
    if (tabela === "orders") return json(pedidos);
    if (tabela === "products") return json(produtos);
    if (tabela === "totem_config") return json([{ tema: "auto", leve_outro: true }]);
    if (tabela === "notices") return json([{ id: "n", title: "Compre 1, leve outro", image_url: null, is_published: true }]);
    if (tabela === "app_events") return json([{ id: "e", event_name: "order_failure", severity: "error", message: "SEM_PRECO", created_at: new Date(agora).toISOString() }]);
    return json([]);
  });
  const b = (name, exact = true) => pg.getByRole("button", { name, exact });
  const foto = async (t) => {
    await pg.waitForTimeout(350);
    if (pasta) await pg.screenshot({ path: `${pasta}/admin-${nome}-${t}.png` });
    exigir(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}/${t}: página mais larga que a tela`);
    await acessivel(pg, `${nome}/${t}`);
  };
  await pg.goto("http://127.0.0.1:4198/admin");
  await pg.getByLabel("E-mail").fill("loja@teste.local");
  await pg.getByLabel("Senha").fill("x");
  await foto("1-entrar");
  await b("Entrar").click();
  if (!papel) {
    await pg.getByText("Este usuário não administra o totem.").waitFor();
    return ctx.close();
  }
  await pg.getByText("1 de 5").waitFor();
  await foto("2-tour");
  const [luz, alvo] = await Promise.all([".tour-luz", '[data-tour="pedidos"]'].map((s) => pg.locator(s).boundingBox()));
  exigir(Math.abs(luz.y + 6 - alvo.y) < 3, "a luz do tour não está sobre o botão");
  for (let i = 0; i < 4; i++) await b("Próximo").click();
  await b("Entendi").click();
  await b("Pedidos").click();
  await pg.getByText("Não chegou ao caixa").click();
  await foto("3-pedidos");
  await b("Enviar ao caixa agora").click();
  await b("Cancelar pedido").click();
  await b("Sim, cancelar o pedido").click();
  await pg.waitForTimeout(200);
  exigir(gravou[0]?.corpo.pdv_sync_status === null && gravou[1]?.corpo.status === "cancelado", "reenviar ou cancelar gravou errado");
  await b("Produtos").click();
  await pg.getByLabel("Buscar produto").fill("premium 30g 5kg");
  await foto("4-produtos");
  await pg.locator(".registro").first().click();
  await pg.getByLabel("Varejo (R$)").fill("1.126,50");
  await pg.getByLabel("Esgotado agora").check();
  await foto("5-editor");
  await b("Salvar produto").click();
  await pg.locator("dialog").waitFor({ state: "detached" });
  const p = gravou.find((g) => g.tabela === "products");
  exigir(p?.m === "PATCH" && p.corpo.price_cpf_varejo === 1126.5 && p.corpo.in_stock === false, `produto gravou errado: ${JSON.stringify(p)}`);
  await b("Banners").click();
  await b("Esconder").click();
  await foto("6-banners");
  await b("Temas").click();
  await pg.getByText("Trocar de tema sozinho").waitFor();
  await foto("6-temas");
  await b("Festa Junina", false).click();
  await b("Desligar promoção").click();
  await pg.waitForTimeout(200);
  const c = gravou.filter((g) => g.tabela === "totem_config").map((g) => g.corpo);
  exigir(c[0]?.tema === "junina" && c[1]?.leve_outro === false, `tema ou promoção gravou errado: ${JSON.stringify(c)}`);
  await b("Saúde").click();
  await pg.getByText("Pedido falhou").waitFor();
  await b("Tema claro").click();
  await foto("7-saude-claro");
  exigir(!erros.length, erros.join("; "));
  await b("Sair").click();
  await pg.getByLabel("Senha").waitFor();
  await ctx.close();
}

let falhas = 0;
await Promise.all([
  ["admin no computador", ["pc", { width: 1366, height: 850 }, "admin"]],
  ["admin no celular", ["cel", { width: 390, height: 844 }, "admin"]],
  ["usuário sem papel de admin não entra", ["sem", { width: 1366, height: 850 }, null]],
].map(async ([nome, args]) => {
  try { await rodar(...args); console.log(`ok     ${nome}`); }
  catch (e) { falhas++; console.log(`FALHOU ${nome}\n       ${String(e.message).split("\n").slice(0, 8).join("\n       ")}`); }
}));
await navegador.close();
await new Promise((r) => servidor.httpServer.close(r));
process.exit(falhas ? 1 : 0);
