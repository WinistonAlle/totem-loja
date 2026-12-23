/**
 * Temas de época. No automático o totem troca sozinho pelo calendário; no admin
 * dá para fixar um. Cada tema é só dado: cores, formas penduradas no varal, o
 * que passa no ar e o título da tela de início. A logo nunca muda.
 */
export type Forma = "bandeira" | "bola" | "estrela" | "ovo" | "flor" | "balao" | "floco" | "faisca" | "papel" | "etiqueta" | "folha" | "fogo";

export type Tema = {
  id: string;
  nome: string;
  /** Principal (fundo, título, botão), escuro dele, segunda cor, clara dela, texto, texto suave, linhas. */
  cores: [string, string, string, string, string, string, string];
  /** Enfeites e confete. */
  festa: string[];
  varal: Forma[];
  ar: { forma: Forma; jeito: "cai" | "sobe" | "pisca" } | null;
  titulo: [string, string];
  imagem: "pao" | "coxinha" | "biscoito" | "frances";
};

export const TEMAS: Tema[] = [
  {
    id: "padrao", nome: "Padrão da loja", cores: ["#d3160f", "#a80d08", "#ffc928", "#fff0bf", "#3b0b07", "#7a4a42", "#f0dfc4"],
    festa: ["#d3160f", "#ffc928", "#ffffff", "#17713a", "#ff7a1a"], varal: [], ar: null, titulo: ["", ""], imagem: "pao",
  },
  {
    id: "anonovo", nome: "Ano Novo", cores: ["#141d5c", "#0c1240", "#f5cf72", "#fcf2d6", "#10163d", "#525a80", "#e8dfc6"],
    festa: ["#f5cf72", "#ffffff", "#c9a13b", "#8fa2ff"], varal: ["estrela", "bola"], ar: { forma: "fogo", jeito: "pisca" }, titulo: ["Feliz", "ano novo"], imagem: "biscoito",
  },
  {
    id: "carnaval", nome: "Carnaval", cores: ["#6d1b9b", "#4d0f70", "#ffd02e", "#fdf0c4", "#2e0a45", "#6c4d80", "#ecdcf2"],
    festa: ["#ffd02e", "#ff4f9a", "#19b7c9", "#ff7a1a", "#7ed957"], varal: ["bandeira", "estrela"], ar: { forma: "papel", jeito: "cai" }, titulo: ["É", "carnaval"], imagem: "coxinha",
  },
  {
    id: "pascoa", nome: "Páscoa", cores: ["#6a3519", "#4b230e", "#ffc9d6", "#fff0f3", "#3c1d0d", "#7d5a49", "#f1dcd6"],
    festa: ["#ff9fb8", "#ffe08a", "#a9dcc3", "#bfaef0", "#ffffff"], varal: ["ovo"], ar: { forma: "flor", jeito: "cai" }, titulo: ["Feliz", "Páscoa"], imagem: "pao",
  },
  {
    id: "maes", nome: "Dia das Mães", cores: ["#b0134f", "#850b39", "#ffc4d3", "#fff0f4", "#47081f", "#81505f", "#f5d9e0"],
    festa: ["#ff7aa2", "#ffffff", "#ffd6e0", "#ffcf5c"], varal: ["flor", "folha"], ar: { forma: "flor", jeito: "cai" }, titulo: ["Feliz dia", "das mães"], imagem: "biscoito",
  },
  {
    id: "junina", nome: "Festa Junina", cores: ["#233a94", "#172868", "#ffb733", "#fff0d1", "#1b1f4b", "#585d87", "#f2e0c0"],
    festa: ["#e8321f", "#ffb733", "#2fa35b", "#ff7fb0", "#ffffff"], varal: ["bandeira"], ar: { forma: "faisca", jeito: "sobe" }, titulo: ["Arraiá", "mineiro"], imagem: "biscoito",
  },
  {
    id: "brasil", nome: "Brasil", cores: ["#0a7438", "#065226", "#ffd92e", "#fff8cc", "#0b2f1c", "#47654f", "#dfe8c9"],
    festa: ["#ffd92e", "#1d4fb8", "#ffffff", "#2fae5f"], varal: ["bandeira", "bola"], ar: { forma: "papel", jeito: "cai" }, titulo: ["Sabor", "do Brasil"], imagem: "pao",
  },
  {
    id: "criancas", nome: "Dia das Crianças", cores: ["#0868ad", "#054a7d", "#ffd83a", "#fff7cf", "#08304f", "#4a6b84", "#dbe8f1"],
    festa: ["#ff5a5f", "#ffd83a", "#3ecf8e", "#ff9f1c", "#b68cff"], varal: ["balao", "estrela"], ar: { forma: "balao", jeito: "sobe" }, titulo: ["Dia das", "crianças"], imagem: "coxinha",
  },
  {
    id: "blackfriday", nome: "Black Friday", cores: ["#17130f", "#000000", "#ffc928", "#fff3cc", "#17130f", "#6a6258", "#e9e0cf"],
    festa: ["#ffc928", "#ffffff", "#d3160f"], varal: ["etiqueta"], ar: { forma: "faisca", jeito: "pisca" }, titulo: ["Black", "Friday"], imagem: "coxinha",
  },
  {
    id: "natal", nome: "Natal", cores: ["#0b5239", "#073826", "#ffce4a", "#fff3d0", "#0d2f22", "#4d6a5d", "#e6e3c8"],
    festa: ["#e02b20", "#ffce4a", "#ffffff", "#3aa873"], varal: ["bola", "estrela", "bola"], ar: { forma: "floco", jeito: "cai" }, titulo: ["Feliz", "Natal"], imagem: "pao",
  },
];

const dia = (ano: number, mes: number, d: number) => Date.UTC(ano, mes - 1, d);
const DIA = 86400_000;

/** Domingo de Páscoa (Meeus/Jones/Butcher). */
export function pascoa(ano: number): number {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const t = h + l - 7 * m + 114;
  return dia(ano, Math.floor(t / 31), (t % 31) + 1);
}

/** O enésimo dia da semana do mês (0 = domingo). */
function enesimo(ano: number, mes: number, semana: number, n: number): number {
  const primeiro = new Date(dia(ano, mes, 1)).getUTCDay();
  return dia(ano, mes, 1 + ((semana - primeiro + 7) % 7) + (n - 1) * 7);
}

export type Epoca = { tema: string; inicio: number; fim: number };

/** Quando cada tema entra no ar, dia inicial e final inclusos. */
export function calendario(ano: number): Epoca[] {
  const p = pascoa(ano), maes = enesimo(ano, 5, 0, 2), black = enesimo(ano, 11, 4, 4) + DIA;
  return [
    { tema: "anonovo", inicio: dia(ano, 1, 1), fim: dia(ano, 1, 6) },
    { tema: "carnaval", inicio: p - 57 * DIA, fim: p - 46 * DIA },
    { tema: "pascoa", inicio: p - 21 * DIA, fim: p },
    { tema: "maes", inicio: maes - 13 * DIA, fim: maes },
    { tema: "junina", inicio: dia(ano, 6, 1), fim: dia(ano, 7, 15) },
    { tema: "brasil", inicio: dia(ano, 9, 1), fim: dia(ano, 9, 7) },
    { tema: "criancas", inicio: dia(ano, 10, 1), fim: dia(ano, 10, 12) },
    { tema: "blackfriday", inicio: black - 11 * DIA, fim: Math.min(black + 2 * DIA, dia(ano, 11, 30)) },
    { tema: "natal", inicio: dia(ano, 12, 1), fim: dia(ano, 12, 25) },
    { tema: "anonovo", inicio: dia(ano, 12, 26), fim: dia(ano, 12, 31) },
  ];
}

/** O dia de hoje em Brasília, seja qual for o relógio do aparelho. */
export function hojeEmBrasilia(agora = new Date()): number {
  return Date.parse(`${agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}T00:00:00Z`);
}

const acha = (id: string) => TEMAS.find((t) => t.id === id);

export function temaDoDia(hoje = hojeEmBrasilia()): Tema {
  const epoca = calendario(new Date(hoje).getUTCFullYear()).find((e) => hoje >= e.inicio && hoje <= e.fim);
  return acha(epoca?.tema ?? "padrao")!;
}

/** `escolha` vem do admin: "auto" ou o id de um tema. Id desconhecido vira automático. */
export const temaAtual = (escolha: string, hoje?: number): Tema => acha(escolha) ?? temaDoDia(hoje);

/** As próximas trocas, a partir de amanhã. O Ano Novo atravessa a virada, mas conta uma vez. */
export function proximas(hoje = hojeEmBrasilia(), quantas = 5): Epoca[] {
  const ano = new Date(hoje).getUTCFullYear();
  return [...calendario(ano), ...calendario(ano + 1)].filter((e, i, todas) => e.inicio > hoje && e.tema !== todas[i - 1]?.tema).slice(0, quantas);
}

export function variaveis(t: Tema): Record<string, string> {
  const nomes = ["vermelho", "vermelho-fundo", "amarelo", "amarelo-claro", "tinta", "tinta-suave", "linha"];
  return Object.fromEntries(nomes.map((n, i) => [`--${n}`, t.cores[i]]));
}
