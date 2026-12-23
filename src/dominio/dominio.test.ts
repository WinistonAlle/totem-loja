import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agruparFamilias, buscarFamilias, familiasCitadas, separarNome, type Produto } from "./familias";
import { gramasAtacado, precoUnitario } from "./preco";
import { linhasDaSacola, somar } from "./sacola";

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
  const citadas = (t: string) => familiasCitadas(t, familias, [{ id: 7, nome: "Alho em creme" }, { id: 2, nome: "Assados" }]).map((f) => f.nome).sort();
  it("acha pelo nome, sem trazer parecidos", () => {
    expect(citadas("Conheça nossos novos produtos. Pão Pizza e Hamburgão.")).toEqual(["Hamburgão", "Pão Pizza (grande)"]);
    expect(citadas("Coxinha com catupiry em dobro")).toEqual(["Coxinha com Catupiry"]);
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
  it("o pedido inteiro vira atacado aos 10 kg, misturando", () => {
    expect(soma({ k: 19 })).toMatchObject({ atacado: false, gramas: 9500, total: 19 * 2015, economia: 0, aEconomizar: 19 * 495 });
    expect(soma({ k: 20 })).toMatchObject({ atacado: true, total: 20 * 1520, economia: 20 * 495, aEconomizar: 0 });
    expect(soma({ x: 1, g: 2, k: 2 })).toMatchObject({ atacado: true, total: 7650 + 2 * 4600 + 2 * 1520 });
  });
});

it("busca ignora acento e ordem", () => {
  expect(buscarFamilias(familias, "queijo pao").length).toBeGreaterThan(3);
  expect(buscarFamilias(familias, "KIBE").length).toBeGreaterThan(1);
  expect(buscarFamilias(familias, "  ")).toEqual([]);
});
