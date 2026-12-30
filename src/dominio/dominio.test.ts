import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agruparFamilias, buscarFamilias, familiasCitadas, separarNome, type Produto } from "./familias";
import { gramasAtacado, pacotesParaAtacado, precoUnitario, quantoFalta } from "./preco";
import { ehPote } from "./promocao";
import { faltaPote, linhasDaSacola, somar } from "./sacola";
import { completarAtacado, maisVendidas, sugerir } from "./sugestoes";

const produtos: Produto[] = JSON.parse(readFileSync("supabase/testes/catalogo.json", "utf8"));
const familias = agruparFamilias(produtos);

describe("separarNome", () => {
  it.each([
    ["Pão de Queijo Premium 30g – Pacote 5kg", "Pão de Queijo Premium", "30 g", "5 kg"],
    ["Pão de Queijo Premium 100gr – Pacote 5kg", "Pão de Queijo Premium", "100 g", "5 kg"],
    ["Pão Francês Integral 06 Horas 70g – Pacote 1kg", "Pão Francês Integral", "6 horas, 70 g", "1 kg"],
    ["Rosca Húngara 70g – Pacote 3,5kg", "Rosca Húngara", "70 g", "3,5 kg"],
    ["Pão de Queijo Recheado com Linguica Apimentada -1kg", "Pão de Queijo Recheado com Linguiça Apimentada", "", "1 kg"],
    ["Coxinha G – Pacote com 10 unidades", "Coxinha G", "", "10 unidades"],
    ["Churros de Chocolate – 50 und", "Churros de Chocolate", "", "50 unidades"],
    ["Salgado Festa Carne Seca com Abóbora 50 Unid", "Salgado Festa Carne Seca com Abóbora", "", "50 unidades"],
    ["Alho Em Creme com Cebola OMG Pote – 200g", "Alho em Creme com Cebola Pote", "", "200 g"],
    ["Biscoito 4 Queijo Comprido - 1kg", "Biscoito 4 Queijos Comprido", "", "1 kg"],
    ["Mini Enr de Queijo Assado – Pacote com 50 unidades", "Mini Enroladinho de Queijo Assado", "", "50 unidades"],
    ["Pastelao de Apresuntado C/queijo – Pacote com 10 unidades", "Pastelão de Apresuntado com Queijo", "", "10 unidades"],
  ])("%s", (nome, base, tamanho, pacote) => {
    expect(separarNome(nome)).toEqual({ base, tamanho, pacote });
  });
});

describe("famílias do catálogo real", () => {
  it("não perde nem repete produto", () => {
    const ids = familias.flatMap((f) => f.opcoes.map((o) => o.produto.id));
    expect(new Set(ids).size).toBe(produtos.length);
    expect(ids).toHaveLength(produtos.length);
  });

  it("toda opção de uma família é diferente das outras", () => {
    for (const f of familias) {
      const rotulos = f.opcoes.map((o) => `${o.tamanho}|${o.pacote}`);
      expect(new Set(rotulos).size, f.nomeCompleto).toBe(rotulos.length);
    }
  });

  it("todo produto tem pacote legível", () => {
    for (const f of familias) for (const o of f.opcoes) expect(o.pacote, o.produto.name).not.toBe("");
  });

  it("junta as gramaturas do mesmo pão de queijo", () => {
    const pq = familias.filter((f) => f.categoria === 1);
    expect(pq.length).toBeLessThan(20);
    expect(pq.find((f) => f.nome === "Pão de Queijo Premium")!.opcoes.length).toBeGreaterThan(5);
  });
});

describe("produtos citados no banner", () => {
  const p = (name: string, category_id: number) => ({ id: name, name, category_id, is_package: true, weight: 1, price_cpf_varejo: 1, price_cpf_atacado: 1, image_path: null, description: null, display_order: 1, featured: false, is_launch: false, estoque_cigam: 9, cigam_unit: "PCT" }) as Produto;
  const familias = agruparFamilias([
    p("Pão Pizza Assado G – Pacote com 10 unidades", 2), p("Mini Pão Pizza Assado – Pacote com 50 unidades", 2), p("Hamburgão – Pacote com 10 unidades", 2),
    p("Salgado Festa Coxinha – Pacote com 50 unidades", 3), p("Salgado Festa Coxinha com Catupiry – Pacote com 50 unidades", 3),
    p("Alho Em Creme Tradicional OMG Pote – 200g", 7), p("Alho Em Creme com Cebola OMG Pote – 200g", 7),
  ]);
  const citadas = (t: string) => familiasCitadas(t, familias, [{ id: 7, nome: "Alho em creme" }, { id: 2, nome: "Assados" }]).map((f) => f.nomeCompleto).sort();
  it("acha pelo nome, sem trazer parecidos", () => {
    expect(citadas("Conheça nossos novos produtos. Pão Pizza e Hamburgão.")).toEqual(["Hamburgão", "Pão Pizza (grande)"]);
    expect(citadas("Coxinha com catupiry em dobro")).toEqual(["Coxinha com Catupiry (festa)"]);
  });
  it("sem produto, usa a categoria; sem nada, fica vazio", () => {
    expect(citadas("Oh My Garlic! Alho em Creme.")).toHaveLength(2);
    expect(citadas("Boas festas")).toEqual([]);
  });
});

describe("preço", () => {
  const p = (extra: Partial<Produto>) =>
    ({ id: "x", name: "Pão de Queijo Premium 30g – Pacote 5kg", category_id: 1, is_package: false, weight: 5, price_cpf_varejo: 25.3, price_cpf_atacado: 15.3, estoque_cigam: 9999, cigam_unit: "PCT", display_order: 1, ...extra }) as Produto;
  const kibe = p({ id: "k", name: "Salgado Festa Kibe – Pacote com 50 unidades", category_id: 3, is_package: true, weight: 1, price_cpf_varejo: 20.15, price_cpf_atacado: 15.2 });
  const grande = p({ id: "g", name: "Hamburgão – Pacote com 10 unidades", category_id: 2, is_package: true, weight: 1, price_cpf_varejo: 56.65, price_cpf_atacado: 46 });
  const soma = (s: Record<string, number>) => somar(linhasDaSacola(s, agruparFamilias([p({}), kibe, grande])));

  it("multiplica o kg pelo peso", () => {
    expect(precoUnitario(p({}), false)).toBe(12650);
    expect(precoUnitario(p({}), true)).toBe(7650);
  });
  it("meio centavo arredonda para cima, como no banco", () => {
    expect(precoUnitario(p({ weight: 3.5, price_cpf_varejo: 14.25 }), false)).toBe(4988);
  });
  it("atacado sem preço ou mais caro não prejudica ninguém", () => {
    expect(precoUnitario(p({ price_cpf_atacado: 0 }), true)).toBe(12650);
    expect(precoUnitario(p({ price_cpf_atacado: 99 }), true)).toBe(12650);
  });
  it("pacote de 50 vale meio quilo e o de 10 grandes vale 2 kg", () => {
    expect([p({}), kibe, grande].map(gramasAtacado)).toEqual([5000, 500, 2000]);
  });
  it("vira nos R$ 300 de varejo, mas só com pacotes de 50 precisa de 20", () => {
    expect(soma({ g: 5 }).atacado).toBe(true); // 10 kg, R$ 283
    expect(soma({ x: 1, k: 8 })).toMatchObject({ atacado: false, varejo: 12650 + 8 * 2015 }); // 9 kg, R$ 287,70
    expect(soma({ k: 19 })).toMatchObject({ atacado: false, varejo: 38285, so50: true }); // R$ 382, só pacote de 50
    expect(soma({ g: 1, k: 13 })).toMatchObject({ atacado: true, gramas: 8500 }); // R$ 318, misturado
    expect(soma({ g: 1, k: 12 }).atacado).toBe(false); // R$ 298, e segue varejo
  });
  it("diz quanto falta e quantos pacotes fecham", () => {
    expect(quantoFalta(soma({ k: 14 }))).toBe("Faltam 6 pacotes");
    expect(quantoFalta(soma({ k: 19 }))).toBe("Falta 1 pacote");
    expect(quantoFalta(soma({ x: 1 })).replace(/\s/g, " ")).toBe("Faltam 5 kg ou R$ 173,50");
    expect([kibe, p({}), grande].map((x) => pacotesParaAtacado(soma({}), x))).toEqual([20, 2, 5]);
    expect(pacotesParaAtacado(soma({ k: 14 }), grande)).toBe(1); // R$ 282 + 56,65
    expect(pacotesParaAtacado(soma({ k: 16 }), p({ weight: 0.4, price_cpf_varejo: 9 }))).toBe(1); // o valor já passou
  });
  it("o pedido inteiro vira atacado aos 10 kg, misturando", () => {
    expect(soma({ k: 19 })).toMatchObject({ atacado: false, gramas: 9500, total: 19 * 2015, economia: 0, aEconomizar: 19 * 495 });
    expect(soma({ k: 20 })).toMatchObject({ atacado: true, total: 20 * 1520, economia: 20 * 495, aEconomizar: 0 });
    expect(soma({ x: 1, g: 2, k: 2 })).toMatchObject({ atacado: true, total: 7650 + 2 * 4600 + 2 * 1520 });
  });
});

describe("compre 1, leve outro", () => {
  const potes = familias.flatMap((f) => f.opcoes).filter((o) => ehPote(o.produto)).slice(0, 2).map((o, i) => ({ ...o.produto, price_cpf_varejo: 12 + i, price_cpf_atacado: 12, estoque_cigam: 99 }));
  const linhas = (a: number, b: number, vale = true) => linhasDaSacola({ [potes[0].id]: a, [potes[1].id]: b }, agruparFamilias(potes), vale);
  it("cobra o mais barato do par, misturando sabores", () => {
    expect(somar(linhas(1, 1))).toMatchObject({ total: 1200, presente: 1300, pacotes: 2 });
    expect(somar(linhas(2, 0))).toMatchObject({ total: 1200, presente: 1200 });
    expect(somar(linhas(1, 2))).toMatchObject({ total: 2500, presente: 1300 });
    expect(somar(linhas(1, 1, false))).toMatchObject({ total: 2500, presente: 0 });
  });
  it("sabe quando falta escolher o de graça", () => {
    expect([linhas(1, 0), linhas(1, 1), linhas(2, 1)].map(faltaPote)).toEqual([true, false, true]);
  });
});

describe("sugestões pelas vendas reais", () => {
  const acha = (nome: string) => familias.find((f) => f.nomeCompleto === nome)!;
  const sacola = (...nomes: string[]) => linhasDaSacola(Object.fromEntries(nomes.map((n) => [acha(n).opcoes[0].produto.id, 1])), familias);
  it("festa puxa festa, e nunca repete o que já está na sacola", () => {
    const l = sacola("Coxinha com Requeijão (festa)");
    const s = sugerir(l, familias);
    expect(s).toHaveLength(4);
    expect(s[0].familia.nomeCompleto).toBe("Croquete de Queijo (festa)");
    expect(s[0].motivo).toMatch(/^6 em cada 10 levam com Coxinha com Requeijão$/);
    expect(s.map((x) => x.familia.id)).not.toContain(l[0].familia.id);
    for (const secao of new Set(s.map((x) => x.familia.secao + x.familia.categoria))) expect(s.filter((x) => x.familia.secao + x.familia.categoria === secao).length).toBeLessThanOrEqual(2);
  });
  it("todo produto do cardápio recebe quatro sugestões vendáveis", () => {
    for (const f of familias) {
      const s = sugerir(sacola(f.nomeCompleto), familias);
      expect(s.length, f.nomeCompleto).toBe(4);
      expect(s.every((x) => x.familia.opcoes.includes(x.opcao))).toBe(true);
    }
  });
  it("perto dos 10 kg mostra o jeito mais barato de completar, com a conta certa", () => {
    const f = acha("Coxinha (festa)"), id = f.opcoes[0].produto.id;
    const base = { [id]: 18 }, l = linhasDaSacola(base, familias), soma = somar(l);
    const c = completarAtacado(l, soma, [])!;
    const depois = somar(linhasDaSacola({ [id]: 18 + c.quantidade }, familias));
    expect(c.quantidade).toBe(2);
    expect(depois.atacado).toBe(true);
    expect(depois.total - soma.total).toBe(c.aMais);
    expect(completarAtacado(linhasDaSacola({ [id]: 4 }, familias), somar(linhasDaSacola({ [id]: 4 }, familias)), [])).toBeNull();
  });
  it("destaques são os mais vendidos, sem deixar uma categoria tomar conta", () => {
    const d = maisVendidas(familias);
    expect(d[0].nome).toBe("Pão de Queijo Premium");
    expect(Math.max(...[1, 2, 3, 4, 5].map((c) => d.filter((f) => f.categoria === c).length))).toBeLessThanOrEqual(3);
  });
});

it("busca ignora acento e ordem", () => {
  expect(buscarFamilias(familias, "queijo pao").length).toBeGreaterThan(3);
  expect(buscarFamilias(familias, "KIBE").length).toBeGreaterThan(1);
  expect(buscarFamilias(familias, "  ")).toEqual([]);
});
