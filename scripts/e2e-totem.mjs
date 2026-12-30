/**
 * Passa pelo totem inteiro num navegador de verdade, com o banco simulado:
 * nenhum pedido sai daqui. Precisa do build pronto (npm run build).
 *   npm run test:e2e             roda tudo
 *   FOTOS=/pasta npm run test:e2e  também salva um print de cada tela
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { acessivel } from "./acessivel.mjs";

const produtos = JSON.parse(readFileSync("supabase/testes/catalogo.json", "utf8")).filter((p) => p.estoque_cigam > 0 && !/OMG Bisnaga/.test(p.name)); // a loja só vende o pote
const servidor = await preview({ preview: { port: 4199, strictPort: true, host: "127.0.0.1" }, logLevel: "error" });
const navegador = await chromium.launch();
const pasta = process.env.FOTOS;
const falhas = [];

async function abrir(tela, rpc, extra = {}) {
  const ctx = await navegador.newContext({ viewport: tela, serviceWorkers: "block", hasTouch: true, ...extra.contexto });
  const pg = await ctx.newPage();
  const estado = { pedidos: [], eventos: [], erros: [], produtos: extra.produtos ?? produtos };
  pg.on("pageerror", (e) => estado.erros.push(e.message));
  await pg.route("**/rest/v1/**", async (rota) => {
    const req = rota.request();
    const json = (body, status = 200) => rota.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return json({});
    const caminho = new URL(req.url()).pathname.split("/v1/")[1];
    if (caminho === "products") return estado.produtos ? json(estado.produtos) : rota.abort();
    if (caminho === "weight") return json([]);
    if (caminho === "totem_config") return json([{ tema: "padrao", leve_outro: true, ...extra.config }]);
    if (caminho === "notices") return process.env.AVISOS ? rota.continue() : json([]);
    if (caminho === "app_events") { estado.eventos.push(req.postDataJSON()); return json(null, 201); }
    if (caminho === "rpc/estoque_livre") return !estado.produtos ? rota.abort() : json(estado.produtos.map((p) => ({ product_id: p.id, livre: estado.livre?.[p.id] ?? p.estoque_cigam })));
    if (caminho === "rpc/criar_pedido_totem") { estado.pedidos.push(req.postDataJSON()); return rpc(json, estado, rota); }
    return json({ message: `rota inesperada: ${caminho}` }, 500);
  });
  if (extra.relogio) await pg.clock.install();
  await pg.goto("http://127.0.0.1:4199/");
  return { pg, estado, fechar: () => ctx.close() };
}
const ok = (json, e) => json([{ senha: 42, total_cents: e.pedidos.at(-1).p_total_cents }]);
const exigir = (cond, msg) => { if (!cond) throw new Error(msg); };
const botao = (pg, name, exact = false) => pg.getByRole("button", { name, exact });
async function comecar(pg, modo = "Varejo") {
  await botao(pg, "Começar meu pedido").click();
  await botao(pg, new RegExp(`^${modo}`)).click();
}

async function semEstouro(pg, onde) {
  const ruins = await pg.evaluate(() => {
    const W = innerWidth, H = innerHeight, achados = [];
    if (document.documentElement.scrollWidth > W) achados.push("página mais larga que a tela");
    for (const b of document.querySelectorAll("button, h1, h2, .cartao-nome, .total strong")) {
      const r = b.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > H) continue;
      if (b.closest(".avisos")) continue;
      if (r.right > W + 1 || r.left < -1) achados.push(`fora da tela: ${b.textContent.slice(0, 40)}`);
      if (b.scrollWidth > b.clientWidth + 2 && getComputedStyle(b).display !== "inline" && !b.matches(".inicio")) achados.push(`texto vazando: ${b.textContent.slice(0, 40)}`);
    }
    return achados;
  });
  exigir(!ruins.length, `${onde}: ${ruins.join("; ")}`);
}

async function montarSacola(pg) {
  await comecar(pg);
  await botao(pg, "Pão de queijo", true).click();
  await botao(pg, /^Pão de Queijo Premium/).first().click();
  await botao(pg, "55 g").click();
  await botao(pg, /^Adicionar R\$/).click();
  await botao(pg, "Para fritar", true).click();
  await botao(pg, "Adicionar Coxinha", true).first().click();
}

const TELAS = {
  "totem em pé": { width: 1080, height: 1920 },
  "totem deitado": { width: 1920, height: 1080 },
  "tela antiga": { width: 768, height: 1366 },
  "notebook": { width: 1366, height: 768 },
  "celular": { width: 390, height: 844 },
};

const testes = Object.entries(TELAS).map(([nome, tela]) => [`compra completa, ${nome}`, async () => {
  const { pg, estado, fechar } = await abrir(tela, ok);
  let n = 0;
  const foto = async (t) => {
    await pg.waitForTimeout(550);
    if (pasta) await pg.screenshot({ path: `${pasta}/${nome.replace(/ /g, "-")}-${++n}-${t}.png` });
    await semEstouro(pg, `${nome}/${t}`);
    await acessivel(pg, `${nome}/${t}`);
  };
  await botao(pg, "Começar meu pedido").and(pg.locator(":enabled")).waitFor();
  await foto("inicio");
  const [t, c] = await Promise.all([".inicio-titulo", ".inicio-palco"].map((s) => pg.locator(s).boundingBox()));
  const sobra = Math.min(t.y + t.height, c.y + c.height) - Math.max(t.y, c.y);
  const lado = Math.min(t.x + t.width, c.x + c.width) - Math.max(t.x, c.x);
  exigir(sobra <= t.height * 0.08 || lado <= t.width * 0.08, `${nome}: a foto cobre o título`);
  await botao(pg, "Começar meu pedido").click();
  await foto("escolha");
  await botao(pg, /^Atacado/).click();
  await foto("destaques");
  await botao(pg, "Pão de queijo", true).click();
  await foto("categoria");
  await botao(pg, /^Pão de Queijo Premium/).first().click();
  await foto("produto");
  await botao(pg, "55 g").click();
  exigir(await pg.getByText("R$ 126,50").count(), "preço do pacote de 5 kg errado");
  await botao(pg, /^Adicionar R\$/).click();
  await botao(pg, "Para fritar", true).click();
  await botao(pg, "Adicionar Coxinha", true).first().click();
  await foto("fritar");
  await botao(pg, "Buscar produto").click();
  for (const t of "KIBE") await botao(pg, t, true).click();
  await foto("busca");
  await botao(pg, "Fechar busca").click();
  await botao(pg, /Ver sacola/).click();
  await foto("sacola");
  await botao(pg, "Continuar").click();
  await pg.getByRole("heading", { name: /^Faltam 4,5 kg ou R\$\s153,35 para o atacado$/ }).waitFor();
  await foto("falta");
  await botao(pg, "Completar o pedido").click();
  await botao(pg, "Pão de queijo", true).click();
  await botao(pg, /^Pão de Queijo Premium/).first().click();
  await botao(pg, "55 g").click();
  await foto("quase");
  await botao(pg, /^Levar 1 e pagar atacado|^Adicionar R\$/).last().click();
  await pg.getByText("Preço de atacado liberado").waitFor();
  await foto("liberado");
  await botao(pg, /Ver sacola/).click();
  await pg.getByText("Você economizou R$ 104,95").waitFor();
  await foto("sacola-atacado");
  await botao(pg, "Continuar").click();
  exigir(await botao(pg, "Confirmar pedido").isDisabled(), "deixou confirmar sem nome");
  for (const t of "MARIA") await botao(pg, t, true).click();
  await foto("nome");
  await botao(pg, "Confirmar pedido").click();
  await pg.getByText("042").waitFor();
  await foto("senha");
  const p = estado.pedidos[0];
  exigir(estado.pedidos.length === 1 && p.p_nome === "Maria" && p.p_itens.length === 2, "pedido enviado errado");
  exigir(p.p_total_cents === 7650 * 2 + 1520, `total errado: ${p.p_total_cents}`);
  exigir(!estado.erros.length, estado.erros.join("; "));
  await botao(pg, "Terminar").click();
  await comecar(pg);
  await pg.getByText("Sua sacola está vazia").waitFor();
  await fechar();
}]);

async function ateConfirmar(pg) {
  await montarSacola(pg);
  await botao(pg, /Ver sacola/).click();
  await botao(pg, "Continuar").click();
  await pg.keyboard.type("jo");
  await botao(pg, "Confirmar pedido").click();
}

testes.push(
  ["varejo: vira atacado sozinho aos 10 kg; troca de preço na tela", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], ok);
    await comecar(pg);
    await botao(pg, "Para fritar", true).click();
    exigir(!(await pg.locator(".de-varejo").count()), "varejo mostrou preço de atacado");
    await botao(pg, "Ver atacado").click();
    exigir(await pg.locator(".de-varejo").count() > 5, "não trocou para o atacado");
    await botao(pg, "Ver varejo").click();
    await pg.locator(".cartao-abrir", { hasText: "Coxinha" }).first().click();
    await botao(pg, "Levar 20 e pagar atacado").click();
    await botao(pg, /^Adicionar R\$\s304,00/).click();
    await pg.locator(".festa").waitFor();
    // A comemoração não pode segurar o cliente: o botão tem que responder com ela na tela.
    await pg.locator(".faixa", { hasText: "Você economiza R$ 99,00" }).waitFor();
    await botao(pg, /Ver sacola/).click();
    await botao(pg, "Diminuir").click();
    await pg.getByText("Falta 1 pacote").waitFor();
    await pg.locator(".festa").waitFor({ state: "detached" });
    await botao(pg, "Aumentar").click();
    await pg.getByText("Preço de atacado liberado").waitFor();
    exigir(!(await pg.locator(".festa").count()), "a festa repetiu no mesmo pedido");
    await botao(pg, "Diminuir").click();
    await botao(pg, "Continuar").click();
    await pg.getByText("nome").first().waitFor();
    exigir(await botao(pg, "Confirmar pedido").count(), "varejo travou no aviso de atacado");
    await fechar();
  }],
  ["compre 1, leve outro: escolhe os dois sabores, cobra um, e avisa se faltar o par", async () => {
    const { pg, estado, fechar } = await abrir(TELAS["totem em pé"], ok);
    const foto = async (t) => { await pg.waitForTimeout(600); if (pasta) await pg.screenshot({ path: `${pasta}/leve-${t}.png` }); await semEstouro(pg, t); await acessivel(pg, t); };
    await comecar(pg);
    await botao(pg, "Alho em creme", true).click();
    await foto("1-categoria");
    await pg.locator(".cartao-mais").first().click();
    await pg.getByRole("heading", { name: "Compre 1, leve outro" }).waitFor();
    await pg.locator("fieldset").nth(1).locator(".sabores button").last().click();
    await foto("2-folha");
    await botao(pg, /^Levar 2 potes/).click();
    await botao(pg, /Ver sacola/).click();
    await pg.getByText("1 por nossa conta").waitFor();
    exigir((await pg.locator(".total strong").innerText()).includes("12,00"), "não cobrou um pote só");
    exigir(!(await pg.locator(".chamada").count()), "pediu pote com o par completo");
    await botao(pg, /^Tirar/).last().click();
    await pg.getByText("Falta escolher seu outro pote").waitFor();
    await foto("3-falta");
    await botao(pg, "Escolher o sabor").click();
    await foto("4-de-graca");
    await botao(pg, /^Levar de graça/).click();
    await pg.getByText("por nossa conta").first().waitFor();
    await botao(pg, "Continuar").click();
    await pg.keyboard.type("jo");
    await botao(pg, "Confirmar pedido").click();
    await pg.getByText("042").waitFor();
    exigir(estado.pedidos[0].p_total_cents === 1200, `total errado: ${estado.pedidos[0].p_total_cents}`);
    exigir(estado.pedidos[0].p_itens.reduce((s, i) => s + i.quantity, 0) === 2, "não mandou os dois potes");
    await fechar();
  }],
  ["promoção desligada: pote vira produto comum", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], ok, { config: { leve_outro: false } });
    await comecar(pg);
    await botao(pg, "Alho em creme", true).click();
    exigir(!(await pg.locator(".fita").count()), "anunciou a promoção desligada");
    await pg.locator(".cartao-mais").first().click();
    await pg.locator(".cartao-mais").first().click();
    await botao(pg, /Ver sacola/).click();
    exigir((await pg.locator(".total strong").innerText()).includes("24,00"), "não cobrou os dois");
    await fechar();
  }],
  ["sugestões: um toque adiciona, e perto dos 10 kg oferece completar", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], ok);
    const foto = async (t) => { await pg.waitForTimeout(600); if (pasta) await pg.screenshot({ path: `${pasta}/sug-${t}.png` }); await semEstouro(pg, t); await acessivel(pg, t); };
    await comecar(pg);
    await botao(pg, "Para fritar", true).click();
    await botao(pg, "Adicionar Coxinha com Requeijão", true).click();
    await botao(pg, /Ver sacola/).click();
    await pg.getByText("6 em cada 10 levam com Coxinha com Requeijão").waitFor();
    await foto("1-sacola");
    await botao(pg, "Adicionar Croquete de Queijo (festa)").click();
    exigir(await pg.locator(".linha").count() === 2, "a sugestão não entrou na sacola");
    for (let i = 0; i < 15; i++) await botao(pg, "Aumentar").first().click();
    await pg.locator(".chamada").waitFor();
    await foto("2-completar");
    const antes = await pg.locator(".chamada strong").innerText();
    await pg.locator(".chamada .botao").click();
    await pg.getByText("Preço de atacado liberado").waitFor();
    exigir(/Leve mais e pague menos|Por mais R\$/.test(antes), antes);
    await fechar();
  }],
  ...["anonovo", "carnaval", "pascoa", "maes", "junina", "brasil", "criancas", "blackfriday", "natal"].map((tema) => [`tema ${tema}: legível e sem estouro`, async () => {
    const { pg, estado, fechar } = await abrir(TELAS[tema === "natal" ? "celular" : tema === "junina" ? "totem deitado" : "totem em pé"], ok, { config: { tema } });
    const foto = async (t) => { await pg.waitForTimeout(700); if (pasta) await pg.screenshot({ path: `${pasta}/tema-${tema}-${t}.png` }); await semEstouro(pg, `${tema}/${t}`); await acessivel(pg, `${tema}/${t}`); };
    await pg.locator(`.totem[data-tema="${tema}"]`).waitFor();
    await foto("1");
    await botao(pg, "Começar meu pedido").click();
    await foto("2");
    await botao(pg, /^Atacado/).click();
    await foto("3");
    exigir(!estado.erros.length, estado.erros.join("; "));
    await fechar();
  }]),
  ["rola com a roda e arrastando com o mouse, sem abrir produto; banner passa", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], ok, { contexto: { hasTouch: false } });
    await pg.route("**/rest/v1/notices**", (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify([1, 2].map((n) => ({ id: `${n}`, title: `Banner ${n}`, body: n === 1 ? "Coxinha com Requeijão" : "Alho em creme", image_url: "/pwa-512x512.png" }))) }));
    await pg.reload();
    await comecar(pg);
    const topo = () => pg.locator(".lista").evaluate((e) => e.scrollTop);
    const b = await pg.locator(".avisos-janela").boundingBox();
    const y = b.y + b.height / 2;
    await pg.mouse.move(b.x + b.width * 0.8, y); await pg.mouse.down();
    await pg.mouse.move(b.x + b.width * 0.3, y, { steps: 8 }); await pg.mouse.up();
    await pg.locator('[aria-label="Promoção 2 de 2"][aria-current="true"]').waitFor();
    exigir(!(await pg.locator(".folha").count()), "arrastar o banner abriu o produto");
    await pg.waitForTimeout(600);
    await botao(pg, "Banner 2").click();
    await pg.getByRole("heading", { name: "Banner 2" }).waitFor();
    exigir((await pg.locator(".cartao").count()) === (await pg.locator(".cartao-nome", { hasText: "Alho" }).count()), "o banner trouxe produto errado");
    await botao(pg, "Destaques", true).click();
    await botao(pg, "Banner 1").click();
    await pg.locator(".folha h2", { hasText: "Coxinha com Requeijão" }).waitFor();
    await botao(pg, "Fechar", true).click();
    await pg.mouse.move(700, 1500); await pg.mouse.down();
    await pg.mouse.move(700, 900, { steps: 10 }); await pg.mouse.up();
    const arrastou = await topo();
    exigir(arrastou > 400, `arrastar não rolou: ${arrastou}`);
    exigir(!(await pg.locator(".folha").count()), "arrastar abriu o produto");
    await pg.waitForTimeout(900);
    await pg.locator(".lista").evaluate((e) => { e.scrollTop = 0; });
    await pg.mouse.wheel(0, 500); await pg.waitForTimeout(300);
    exigir(await topo() > 300, "a roda do mouse não rolou");
    await pg.locator(".cartao-abrir").nth(4).click();
    await pg.locator(".folha").waitFor();
    await fechar();
  }],
  ["rede cai na confirmação: insiste com o mesmo pedido", async () => {
    let n = 0;
    const { pg, estado, fechar } = await abrir(TELAS["totem em pé"], (json, e, rota) => (++n === 1 ? rota.abort() : ok(json, e)));
    await ateConfirmar(pg);
    await pg.getByText("042").waitFor();
    exigir(estado.pedidos.length === 2 && estado.pedidos[0].p_request_id === estado.pedidos[1].p_request_id, "trocou o número da tentativa");
    await fechar();
  }],
  ["banco recusa: avisa, guarda a sacola e chama o vigia", async () => {
    const { pg, estado, fechar } = await abrir(TELAS["totem em pé"], (json) => json({ code: "P0001", message: "SEM_PRECO" }, 400));
    await ateConfirmar(pg);
    await pg.getByText("Não conseguimos enviar o pedido").waitFor();
    await botao(pg, "Entendi").click();
    exigir(await botao(pg, "Confirmar pedido").isEnabled(), "não deixou tentar de novo");
    exigir(estado.eventos.some((e) => e.event_name === "order_failure"), "não registrou order_failure");
    await fechar();
  }],
  ["item acaba na hora: sai da sacola e explica", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], (json, e) => {
      const id = e.pedidos[0].p_itens[1].product_id;
      e.produtos = produtos.filter((p) => p.id !== id);
      return e.pedidos.length === 1 ? json({ code: "P0001", message: "SEM_ESTOQUE", details: JSON.stringify([id]) }, 400) : ok(json, e);
    });
    await ateConfirmar(pg);
    await pg.getByText("Coxinha (festa) acabou e saiu da sua sacola").waitFor();
    await botao(pg, "Entendi").click();
    exigir(await pg.locator(".linha").count() === 1, "a sacola não foi ajustada");
    await botao(pg, "Continuar").click();
    await botao(pg, "Confirmar pedido").click();
    await pg.getByText("042").waitFor();
    await fechar();
  }],
  ["outro cliente levou parte: avisa ao abrir a sacola e baixa a quantidade", async () => {
    const { pg, estado, fechar } = await abrir(TELAS["totem em pé"], ok);
    await montarSacola(pg);
    await botao(pg, /Ver sacola/).click();
    for (let i = 0; i < 4; i++) await botao(pg, "Aumentar").last().click();
    await botao(pg, "Voltar ao cardápio").click();
    const coxinha = estado.produtos.filter((p) => /coxinha/i.test(p.name));
    estado.livre = Object.fromEntries(coxinha.map((p) => [p.id, 2 * (p.cigam_unit === "KG" ? p.weight : 1)]));
    await botao(pg, /Ver sacola/).click();
    await pg.getByText("Coxinha (festa): só temos 2 pacotes.").waitFor();
    if (pasta) await pg.screenshot({ path: `${pasta}/estoque-mudou.png` });
    await botao(pg, "Entendi").click();
    exigir(await botao(pg, "Aumentar").last().isDisabled(), "deixou passar do que tem");
    await botao(pg, "Continuar").click();
    await pg.keyboard.type("jo");
    await botao(pg, "Confirmar pedido").click();
    await pg.getByText("042").waitFor();
    exigir(estado.pedidos[0].p_itens[1].quantity === 2, "mandou mais do que tem");
    await fechar();
  }],
  ["preço muda na hora: mostra o novo total", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], (json, e) => {
      e.produtos = produtos.map((p) => ({ ...p, price_cpf_varejo: p.price_cpf_varejo + 1 }));
      return json({ code: "P0001", message: "PRECO_MUDOU" }, 400);
    });
    await ateConfirmar(pg);
    await pg.getByText("Um preço acabou de mudar").waitFor();
    await botao(pg, "Entendi").click();
    await pg.getByText("R$ 131,50").first().waitFor();
    await fechar();
  }],
  ["cliente vai embora: avisa e limpa para o próximo", async () => {
    const { pg, fechar } = await abrir(TELAS["totem em pé"], ok, { relogio: true });
    await montarSacola(pg);
    await pg.clock.runFor(46_000);
    await pg.getByText("Você ainda está aí?").waitFor();
    for (let i = 0; i < 16; i++) await pg.clock.runFor(1000);
    await comecar(pg);
    await pg.getByText("Sua sacola está vazia").waitFor();
    await fechar();
  }],
  ["sem rede ao ligar: explica e volta sozinho", async () => {
    const { pg, estado, fechar } = await abrir(TELAS["totem em pé"], ok, { relogio: true, produtos: null });
    estado.produtos = null;
    await pg.reload();
    await pg.getByText("Estamos sem conexão").waitFor();
    estado.produtos = produtos;
    await pg.clock.runFor(11_000);
    await pg.getByText("Toque para pedir").waitFor();
    await fechar();
  }],
);

// Oito por vez: mais que isso disputa a máquina e as animações atrasam.
const fila = [...testes];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let t; (t = fila.shift());) {
    const [nome, rodar] = t;
    try { await rodar(); console.log(`ok     ${nome}`); }
    catch (e) { falhas.push(nome); console.log(`FALHOU ${nome}\n       ${String(e.message).split("\n").slice(0, 6).join("\n       ")}`); }
  }
}));
await navegador.close();
await new Promise((r) => servidor.httpServer.close(r));
console.log(`${testes.length - falhas.length} de ${testes.length} passaram`);
process.exit(falhas.length ? 1 : 0);
