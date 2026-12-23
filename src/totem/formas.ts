import type { Forma } from "../dominio/temas";

/**
 * Enfeites desenhados à mão num quadro de 40 x 40, pendurados pelo topo. São só
 * caminhos: servem igual para o SVG da tela e para o canvas do confete.
 * O tom "cor" é a cor da peça; "claro" e "escuro" são brilho e sombra.
 */
export type Camada = [caminho: string, tom: string];
export const TONS: Record<string, string> = { claro: "rgb(255 255 255 / 0.45)", escuro: "rgb(0 0 0 / 0.16)" };

const n = (x: number) => x.toFixed(1);
const circulo = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const gira = (graus: number, r: number, x = 20, y = 20) => [x + r * Math.sin((graus * Math.PI) / 180), y - r * Math.cos((graus * Math.PI) / 180)] as const;
function barra(graus: number, de: number, ate: number, largura: number, x = 20, y = 20) {
  const [ax, ay] = gira(graus, de, x, y), [bx, by] = gira(graus, ate, x, y), [lx, ly] = gira(graus + 90, largura / 2, 0, 0);
  return `M${n(ax + lx)} ${n(ay + ly)}L${n(bx + lx)} ${n(by + ly)}L${n(bx - lx)} ${n(by - ly)}L${n(ax - lx)} ${n(ay - ly)}Z`;
}
const volta = (quantos: number, f: (graus: number) => string) => Array.from({ length: quantos }, (_, i) => f((360 / quantos) * i)).join("");
const estrela = `M${Array.from({ length: 10 }, (_, i) => gira(i * 36, i % 2 ? 8.5 : 18, 20, 21).map(n).join(" ")).join("L")}Z`;

export const FORMAS: Record<Forma, Camada[]> = {
  bandeira: [["M3 0H37V38L20 27L3 38Z", "cor"], ["M3 0H37V6H3Z", "escuro"]],
  bola: [["M16 1h8v8h-8z", "#d9a93a"], [circulo(20, 23, 14), "cor"], ["M10.5 20a10 10 0 0 1 8-8a1.6 1.6 0 0 1 .4 3.2a6.8 6.8 0 0 0-5.3 5.4a1.6 1.6 0 0 1-3.1-.6", "claro"]],
  estrela: [[estrela, "cor"], [`M${[[20, 3], [20, 21], [14.9, 14.1]].map((p) => p.map(n).join(" ")).join("L")}Z`, "claro"]],
  ovo: [["M20 3C29 3 35 16 35 25A15 14 0 0 1 5 25C5 16 11 3 20 3Z", "cor"], ["M5.6 21L11 16.5L15.5 21L20 16.5L24.5 21L29 16.5L34.4 21L35 27L29 22L24.5 26.5L20 22L15.5 26.5L11 22L5 27Z", "claro"], [circulo(14, 33, 1.8) + circulo(20, 34, 1.8) + circulo(26, 33, 1.8), "claro"]],
  flor: [[volta(5, (g) => circulo(...gira(g, 9.5), 8)), "cor"], [circulo(20, 20, 5.5), "#ffc83d"]],
  balao: [["M20 1C29 1 34 8 34 15C34 24 26 30 21.5 32L24 36H16L18.500 32C14 30 6 24 6 15C6 8 11 1 20 1Z", "cor"], ["M10.500 14a9 9 0 0 1 7-8a1.6 1.6 0 0 1 .5 3.200a6 6 0 0 0-4.400 5.200a1.6 1.6 0 0 1-3.100-.4", "claro"]],
  floco: [[volta(6, (g) => barra(g, 0, 18, 2.6) + [-1, 1].map((l) => barra(g + l * 60, 0, 6, 2.2, ...gira(g, 9.5))).join("")), "cor"]],
  faisca: [["M20 1Q21.500 18.500 39 20Q21.500 21.500 20 39Q18.500 21.500 1 20Q18.500 18.500 20 1Z", "cor"]],
  papel: [["M8 12H32V28H8Z", "cor"]],
  etiqueta: [["M20 1L35 13V36a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V13Z", "cor"], [circulo(20, 9, 2.4), "escuro"], [circulo(14.5, 21, 3.6) + circulo(25.500, 31, 3.6) + barra(36, -9, 9, 2.6, 20, 26), "#17130f"]],
  folha: [["M20 1C33 11 33 28 20 39C7 28 7 11 20 1Z", "cor"], [barra(0, -17, 14, 1.8), "escuro"]],
  fogo: [[volta(12, (g) => barra(g, 6, g % 60 ? 13 : 16, 1.5) + circulo(...gira(g, g % 60 ? 16 : 19), 0.9)), "cor"]],
};
