import { describe, expect, it, vi } from "vitest";
import { interpretarSaldos } from "../cigam/client";
import { EstoqueDoTotem, saldoVendavel, vendidoDepoisDaLeitura, type VendaDoCaixa } from "./sync-estoque";

const MIN = 60_000;
const iso = (t: number) => new Date(t).toISOString();
const venda = (criada: number, gravada: number | null, codigo = "A", quantity: number | string = 2, package_weight_kg: number | null = null): VendaDoCaixa =>
  ({ created_at: iso(criada), erp_synced_at: gravada === null ? null : iso(gravada), order_items: [{ cigam_code: `${codigo}   `, quantity, package_weight_kg }] });

describe("interpretarSaldos", () => {
  it("separa físico, reservado até hoje e saldo de quem emite a nota", () => {
    const r = interpretarSaldos({
      EstoqueGeral: [
        { Campo6: "A  ", Campo4: "001", Campo133: 40 }, { Campo6: "A", Campo4: "001 ", Campo133: 7 },
        { Campo6: "A", Campo4: "100", Campo133: 90 }, { Campo6: "B", Campo4: "001", Campo133: 500 },
      ],
      DemandasGerais: [
        { CodigoMaterial: "A ", CodigoUnidadeNegocio: "001", QuantidadeSaldo: 30, DataProgramada: "2026-12-30T00:00:00" },
        { CodigoMaterial: "A", CodigoUnidadeNegocio: "001", QuantidadeSaldo: 5 },
        { CodigoMaterial: "A", CodigoUnidadeNegocio: "001", QuantidadeSaldo: 99, DataProgramada: "2026-12-31T00:00:00" },
        { CodigoMaterial: "A", CodigoUnidadeNegocio: "100", QuantidadeSaldo: 99 },
      ],
    }, "A", "001", "100", "2026-12-30");
    expect(r).toEqual({ fisico: 47, reservado: 35, naNota: 90 });
  });
  it("sem linha da empresa não é zero", () => {
    expect(interpretarSaldos({}, "A", "001", "100")).toEqual({ fisico: null, reservado: 0, naNota: null });
  });
});

describe("saldoVendavel", () => {
  it.each([
    ["desconta o reservado", { fisico: 10, reservado: 8, naNota: null }, 2],
    ["não passa do saldo de quem emite a nota", { fisico: 5, reservado: 0, naNota: 0 }, 0],
    ["reserva maior que o físico fica negativa", { fisico: 47, reservado: 55, naNota: 100 }, -8],
    ["sem leitura mantém o que tinha", { fisico: null, reservado: 3, naNota: 100 }, null],
  ])("%s", (_n, s, esperado) => expect(saldoVendavel("A", s)).toBe(esperado));

  it("pote de OMG olha só o saldo de quem emite a nota, como o caixa", () => {
    expect(saldoVendavel("002001000004", { fisico: 1, reservado: 0, naNota: 80 })).toBe(80);
  });
});

describe("vendidoDepoisDaLeitura", () => {
  const lido = 1_000 * MIN;
  it("conta o que o CIGAM não mostrava e larga o que já mostrava", () => {
    expect(vendidoDepoisDaLeitura([venda(lido + MIN, null)], "A", lido, lido + 2 * MIN)).toBe(2);
    expect(vendidoDepoisDaLeitura([venda(lido - 2 * MIN, lido - MIN)], "A", lido, lido + MIN)).toBe(2); // a reserva pode não ter chegado
    expect(vendidoDepoisDaLeitura([venda(lido - 9 * MIN, lido - 8 * MIN)], "A", lido, lido + MIN)).toBe(0);
  });
  it("venda por peso conta em kg, e venda que nunca chegou vence", () => {
    expect(vendidoDepoisDaLeitura([venda(lido, null, "A", "3", 1.5)], "A", lido, lido + MIN)).toBe(4.5);
    expect(vendidoDepoisDaLeitura([venda(lido, null)], "A", lido, lido + 21 * MIN)).toBe(0);
  });
});

describe("EstoqueDoTotem", () => {
  function montar(gravado: number | null) {
    const gravacoes: any[] = [];
    const resposta = { vendas: [] as VendaDoCaixa[], erro: null as null | { message: string } };
    const totem: any = { from: () => ({
      select: () => ({ eq: () => ({ not: async () => ({ data: [{ id: "p", cigam_code: "A  ", estoque_cigam: gravado }], error: null }) }) }),
      update: (v: any) => ({ eq: async (_c: string, id: string) => { gravacoes.push([id, v.estoque_cigam]); return { error: null }; } }),
    }) };
    const pdv: any = { from: () => ({ select: () => ({ gte: async () => ({ data: resposta.vendas, error: resposta.erro }) }) }) };
    const cigam = { lerSaldos: vi.fn(async () => ({ fisico: 10, reservado: 4, naNota: 100 as number | null }) as any) };
    return { e: new EstoqueDoTotem(totem, pdv, cigam, "001", "100"), gravacoes, resposta, cigam };
  }

  it("grava o disponível, desconta a venda do caixa e não regrava o que não mudou", async () => {
    const { e, gravacoes, resposta } = montar(10);
    await e.publicar();
    expect(gravacoes).toEqual([]); // antes da primeira leitura não inventa número
    expect(await e.ler()).toEqual({ lidos: 1, falhas: 0, semEstoque: 0 });
    await e.publicar();
    await e.publicar();
    resposta.vendas = [venda(Date.now(), null)];
    await e.publicar();
    expect(gravacoes).toEqual([["p", 6], ["p", 4]]);
  });

  it("leitura vazia ou com erro mantém o último valor bom", async () => {
    const { e, gravacoes, cigam } = montar(6);
    cigam.lerSaldos.mockResolvedValueOnce({ fisico: null, reservado: 0, naNota: null });
    expect((await e.ler()).falhas).toBe(1);
    cigam.lerSaldos.mockRejectedValueOnce(new Error("timeout"));
    expect((await e.ler()).falhas).toBe(1);
    await e.publicar();
    expect(gravacoes).toEqual([]);
  });

  it("sem conseguir ler as vendas do caixa, não grava", async () => {
    const { e, gravacoes, resposta } = montar(3);
    await e.ler();
    resposta.erro = { message: "fora do ar" };
    await expect(e.publicar()).rejects.toThrow("fora do ar");
    expect(gravacoes).toEqual([]);
  });
});
