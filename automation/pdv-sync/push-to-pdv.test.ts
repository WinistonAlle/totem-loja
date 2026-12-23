import { describe, it, expect, vi } from "vitest";
import { buildTotemOrderPayload, pushPendingOrders } from "./push-to-pdv";

describe("buildTotemOrderPayload", () => {
  it("monta os itens em unidade (não KG) direto, sem conversão", () => {
    const order = {
      id: "totem-uuid-1",
      order_number: "GM-20260903-000001",
      customer_name: "Fulano da Silva",
      customer_document: "11122233344",
      order_items: [
        {
          product_name: "Alho Em Creme Tradicional OMG Pote – 200g",
          quantity: 2,
          unit_price_cents: 1200,
          products: { cigam_code: "002001000008", cigam_unit: "UN", weight: 0.2 }
        }
      ]
    };

    const payload = buildTotemOrderPayload(order as any);

    expect(payload.totem_order_id).toBe("totem-uuid-1");
    expect(payload.totem_order_number).toBe("GM-20260903-000001");
    expect(payload.customer_name).toBe("Fulano da Silva");
    expect(payload.price_table).toBe("002");
    expect(payload.items_json).toEqual([
      {
        cigamCode: "002001000008",
        productName: "Alho Em Creme Tradicional OMG Pote – 200g",
        unit: "UN",
        quantity: 2,
        unitPrice: 12
      }
    ]);
  });

  it("pote de brinde vai como bonificação, com o preço cheio", () => {
    const pote = (brinde: boolean) => ({ product_name: "Pote", quantity: 1, unit_price_cents: 1300, brinde, products: { cigam_code: "002001000002", cigam_unit: "UN", weight: 0.2 } });
    const { items_json } = buildTotemOrderPayload({ id: "1", order_number: "GM-1", order_items: [pote(false), pote(true)] } as any);
    expect(items_json.map((i) => [i.unitPrice, i.bonificacao])).toEqual([[13, undefined], [13, true]]);
  });

  it("pedido de atacado vai com a tabela de atacado", () => {
    expect(buildTotemOrderPayload({ id: "1", order_number: "GM-1", atacado: true, order_items: [] } as any).price_table).toBe("003");
  });

  it("item por KG vai em R$/kg, para o caixa cobrar o mesmo que o totem mostrou", () => {
    const order = {
      id: "totem-uuid-3",
      order_number: "GM-20260928-000003",
      customer_name: "Fulana",
      customer_document: "TOTEM-CONSUMIDOR",
      order_items: [
        {
          product_name: "Gostinho Gostoso Coxinha de Frango 30g – Pacote 3kg",
          quantity: 4,
          unit_price_cents: 8085,
          products: { cigam_code: "002003000031", cigam_unit: "KG", weight: 3 }
        }
      ]
    };

    const [item] = buildTotemOrderPayload(order as any).items_json;
    expect(item.unitPrice).toBe(26.95);
    expect(item.packageWeightKg).toBe(3);
    // lineTotal do PDV: quantidade × R$/kg × peso do pacote
    expect(Number((item.quantity * item.unitPrice * item.packageWeightKg!).toFixed(2))).toBe(323.4);
  });

  it("marca packageWeightKg para item vendido por KG", () => {
    const order = {
      id: "totem-uuid-2",
      order_number: "GM-20260903-000002",
      customer_name: "Ciclana",
      customer_document: "22233344455",
      order_items: [
        {
          product_name: "Pão de Queijo Forno Quente 25g – Pacote 800g",
          quantity: 1,
          unit_price_cents: 1500,
          products: { cigam_code: "002005000004", cigam_unit: "KG", weight: 0.8 }
        }
      ]
    };

    const payload = buildTotemOrderPayload(order as any);

    expect(payload.items_json).toEqual([
      {
        cigamCode: "002005000004",
        productName: "Pão de Queijo Forno Quente 25g – Pacote 800g",
        unit: "KG",
        quantity: 1,
        unitPrice: 18.75,
        packageWeightKg: 0.8
      }
    ]);
  });

  it("lança erro se algum item não tem cigam_code", () => {
    const order = {
      id: "totem-uuid-3",
      order_number: "GM-20260903-000003",
      customer_name: "Beltrano",
      customer_document: "33344455566",
      order_items: [
        { product_name: "Produto sem código", quantity: 1, unit_price_cents: 500, products: { cigam_code: null, cigam_unit: "UN", weight: null } }
      ]
    };

    expect(() => buildTotemOrderPayload(order as any)).toThrow(/sem código CIGAM/);
  });
});

describe("pushPendingOrders", () => {
  const pedido = {
    id: "u1", order_number: "GM-1", senha: 42, customer_name: "Maria", customer_document: null,
    order_items: [{ product_name: "Coxinha", quantity: 1, unit_price_cents: 2015, products: { cigam_code: "1", cigam_unit: "PCT", weight: 1 } }]
  };
  function totem() {
    const consulta: any = {};
    for (const m of ["select", "or", "is", "neq", "order"]) consulta[m] = vi.fn(() => consulta);
    consulta.limit = vi.fn().mockResolvedValue({ data: [pedido], error: null });
    const eq = vi.fn().mockResolvedValue({ error: null });
    consulta.update = vi.fn(() => ({ eq }));
    return { client: { from: () => consulta } as any, consulta };
  }

  it("leva a senha junto do nome e nunca busca pedido cancelado", async () => {
    const { client, consulta } = totem();
    const insert = vi.fn().mockResolvedValue({ error: null });
    expect(await pushPendingOrders(client, { from: () => ({ insert }) } as any)).toEqual({ enviados: 1, erros: 0 });
    expect(insert.mock.calls[0][0].customer_name).toBe("Maria (senha 042)");
    expect(consulta.neq).toHaveBeenCalledWith("status", "cancelado");
  });

  it("falha no PDV vira ERROR para tentar de novo", async () => {
    const { client, consulta } = totem();
    const insert = vi.fn().mockResolvedValue({ error: { message: "fora do ar" } });
    expect(await pushPendingOrders(client, { from: () => ({ insert }) } as any)).toEqual({ enviados: 0, erros: 1 });
    expect(consulta.update).toHaveBeenCalledWith(expect.objectContaining({ pdv_sync_status: "ERROR", pdv_sync_error: "fora do ar" }));
  });
});
