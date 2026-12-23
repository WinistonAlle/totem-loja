import { describe, expect, it } from "vitest";
import { calendario, hojeEmBrasilia, pascoa, proximas, temaAtual, TEMAS, temaDoDia } from "./temas";

const em = (s: string) => Date.parse(`${s}T00:00:00Z`);
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);

describe("calendário dos temas", () => {
  it.each([
    ["2026-12-23", "natal"], ["2026-12-25", "natal"], ["2026-12-26", "anonovo"], ["2027-01-06", "anonovo"], ["2027-01-07", "padrao"],
    ["2027-02-09", "carnaval"], ["2027-02-10", "carnaval"], ["2027-02-11", "padrao"], ["2027-03-28", "pascoa"], ["2027-03-29", "padrao"],
    ["2027-05-09", "maes"], ["2027-05-10", "padrao"], ["2027-06-24", "junina"], ["2027-07-16", "padrao"], ["2027-09-07", "brasil"],
    ["2027-10-12", "criancas"], ["2027-11-26", "blackfriday"], ["2027-11-29", "padrao"],
  ])("%s é %s", (data, tema) => expect(temaDoDia(em(data)).id).toBe(tema));

  it("a Páscoa cai no dia certo", () => {
    expect([2025, 2026, 2027, 2028].map((a) => iso(pascoa(a)))).toEqual(["2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16"]);
  });
  it("nenhuma época atropela outra até 2045", () => {
    for (let a = 2026; a <= 2045; a++) {
      const c = calendario(a);
      c.forEach((e, i) => { expect(e.fim).toBeGreaterThanOrEqual(e.inicio); if (i) expect(e.inicio, `${a} ${e.tema}`).toBeGreaterThan(c[i - 1].fim); });
    }
  });
  it("vira à meia-noite de Brasília, não de Londres", () => {
    expect(iso(hojeEmBrasilia(new Date("2026-12-26T02:59:00Z")))).toBe("2026-12-25");
    expect(iso(hojeEmBrasilia(new Date("2026-12-26T03:00:00Z")))).toBe("2026-12-26");
  });
  it("o admin manda no calendário, e id estranho não quebra", () => {
    expect(temaAtual("junina", em("2026-12-23")).id).toBe("junina");
    expect(temaAtual("auto", em("2026-12-23")).id).toBe("natal");
    expect(temaAtual("xyz", em("2026-12-23")).id).toBe("natal");
    expect(proximas(em("2026-12-23"), 2).map((e) => e.tema)).toEqual(["anonovo", "carnaval"]);
  });
});

describe("cores dos temas", () => {
  const luz = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a: string, b: string) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  it.each(TEMAS.map((t) => [t.nome, t] as const))("%s é legível em tudo", (_n, { cores: [forte, , vivo, claro, tinta, suave], titulo }) => {
    expect(contraste("#ffffff", forte)).toBeGreaterThan(4.5);
    expect(contraste(tinta, vivo)).toBeGreaterThan(4.5);
    expect(contraste(suave, claro)).toBeGreaterThan(4.5);
    expect(contraste(vivo, forte)).toBeGreaterThan(3); // só título grande
    expect(titulo.every((l) => l.length <= 9)).toBe(true);
  });
});
