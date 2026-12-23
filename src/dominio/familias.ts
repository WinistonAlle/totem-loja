/**
 * O cadastro tem uma linha por gramatura e por pacote ("Pão de Queijo Premium
 * 30g – Pacote 5kg"). Para o cliente isso é UM produto com opções. Aqui o nome
 * vira família + opção, só para exibir: o pedido, o PDV e o CIGAM continuam
 * recebendo o produto original.
 */
import dados from "./combinacoes.json";
import { precoUnitario, type Precificavel } from "./preco";

export type Produto = Precificavel & {
  id: string;
  category_id: number | null;
  image_path: string | null;
  description: string | null;
  display_order: number;
  featured: boolean;
  is_launch: boolean;
  estoque_cigam: number;
  cigam_unit: string | null;
};

/** Quantos pacotes dá para vender com o estoque do CIGAM (que é em kg para item KG). */
export function maximoVendavel(p: Produto): number {
  const porKg = p.cigam_unit?.trim().toUpperCase() === "KG" && p.weight > 0;
  return Math.min(999, Math.max(0, Math.floor(p.estoque_cigam / (porKg ? p.weight : 1) + 1e-6)));
}

export type Opcao = { produto: Produto; tamanho: string; pacote: string };

export type Familia = {
  id: string;
  /** Nome dentro da seção: "Coxinha". */
  nome: string;
  /** Nome fora dela: "Coxinha (festa)". */
  nomeCompleto: string;
  secao: string;
  categoria: number;
  foto: string | null;
  descricao: string | null;
  destaque: boolean;
  lancamento: boolean;
  opcoes: Opcao[];
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const CORRECOES: Array<[RegExp, string]> = [
  [/\bEnr\b\.?/gi, "Enroladinho"],
  [/\bBisc\b\.?/gi, "Biscoito"],
  [/\bSals\b\.?/gi, "Salsicha"],
  [/\bC\/\s*queijo/gi, "com Queijo"],
  [/\bPastelao\b/gi, "Pastelão"],
  [/\bLinguica\b/gi, "Linguiça"],
  [/\bOMG\b/g, ""],
  [/\bEnroladinho (?!de )/g, "Enroladinho de "],
  [/\b4 Queijo\b/gi, "4 Queijos"],
];

const SECOES_SALGADOS: Array<{ comeca: RegExp; secao: string; sufixo: string }> = [
  { comeca: /^salgado festa\s+/i, secao: "Salgados de festa", sufixo: "(festa)" },
  { comeca: /^salgado grande\s+(frito\s+)?/i, secao: "Salgados grandes", sufixo: "(grande)" },
  { comeca: /^salgado\s+/i, secao: "Salgados de festa", sufixo: "(festa)" },
];

const MINUSCULAS = new Set(["de", "do", "da", "com", "e", "em", "para"]);

function arrumarNome(bruto: string): string {
  let s = bruto;
  for (const [de, para] of CORRECOES) s = s.replace(de, para);
  return s
    .replace(/[\s–-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((p, i) => (i > 0 && MINUSCULAS.has(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

export type NomeSeparado = { base: string; tamanho: string; pacote: string };

export function separarNome(nome: string): NomeSeparado {
  let resto = nome.replace(/\s+/g, " ").trim();
  let pacote = "";

  const mPacote = resto.match(
    /[\s–-]*(?:[–-]\s*pacote\s+(?:com\s+)?|[–-]\s*|\s)(\d+(?:,\d+)?)\s*(kg|unidades?|unid|und)\.?$/i
  ) ?? resto.match(/[\s–-]*[–-]\s*(?:pacote\s+)?(\d+(?:,\d+)?)\s*(g)$/i);
  if (mPacote) {
    const unidade = mPacote[2].toLowerCase();
    // "1,01kg" é o peso fiscal da caixa de bisnagas; ninguém pede 1,01 kg.
    const numero = mPacote[1] === "1,01" ? "1" : mPacote[1];
    pacote = unidade.startsWith("un") ? `${numero} unidades` : `${numero} ${unidade}`;
    resto = resto.slice(0, mPacote.index);
  }

  const partes: string[] = [];
  const mHoras = resto.match(/\b0?(\d+)\s*horas\b/i);
  if (mHoras) {
    partes.push(`${mHoras[1]} horas`);
    resto = resto.replace(mHoras[0], " ");
  }
  const mGramas = resto.match(/\b(\d+)\s*gr?\b/i);
  if (mGramas) {
    partes.push(`${mGramas[1]} g`);
    resto = resto.replace(mGramas[0], " ");
  }
  return { base: arrumarNome(resto), tamanho: partes.join(", "), pacote };
}

/** "Recheado Gourmet de Frango" e "Recheado Gourmet Frango" são o mesmo pão. */
function chave(base: string): string {
  return semAcento(base).split(" ").filter((p) => !["de", "do", "da", "com", "tipo"].includes(p)).join(" ");
}

const numero = (s: string) => Number(s.replace(",", ".").match(/[\d.]+/)?.[0] ?? 0);
const gramasDoPacote = (s: string) => (/kg/.test(s) ? numero(s) * 1000 : numero(s));

const vendida = (f: { id: string }) => Number((dados.familias as unknown as Record<string, [number, string]>)[f.id]?.[0] ?? 0);

export function agruparFamilias(produtos: Produto[]): Familia[] {
  const grupos = new Map<string, Familia & { ordem: number; giro: number }>();

  for (const produto of produtos) {
    const categoria = Number(produto.category_id ?? 9);
    const separado = separarNome(produto.name);
    const { pacote } = separado;
    let { base, tamanho } = separado;
    // Na seção "Assados" repetir "Assado" em todo nome só atrapalha a leitura.
    if (categoria === 2) base = base.replace(/ Assado\b/i, "").replace(/ G$/, " (grande)");
    if (categoria === 7) {
      const embalagem = base.match(/ (Pote|Bisnaga)$/);
      if (embalagem) {
        tamanho = embalagem[1];
        base = base.slice(0, embalagem.index);
      }
    }

    let nome = base;
    let nomeCompleto = base;
    let secao = "";
    if (categoria === 3 && pacote === "3 kg") {
      secao = "Pacotão de 3 kg";
      nome = arrumarNome(base.replace(/gostinho gostoso/i, ""));
      nomeCompleto = `${nome} (3 kg)`;
    } else if (categoria === 2) {
      // Grande vem em pacote de 10, pequeno em pacote de 50.
      const grande = parseInt(pacote) <= 10;
      secao = grande ? "Assados grandes" : "Assados pequenos";
      nome = base.replace(/ \(grande\)$/, "");
      nomeCompleto = grande && !/pastel|burg/i.test(nome) ? `${nome} (grande)` : nome;
    } else if (categoria === 3) {
      secao = /^(mini )?pastel/i.test(base) ? "Pastéis" : "Mais salgados";
      const regra = SECOES_SALGADOS.find((r) => r.comeca.test(base));
      if (regra) {
        secao = regra.secao;
        nome = arrumarNome(base.replace(regra.comeca, ""));
        nomeCompleto = `${nome} ${regra.sufixo}`.trim();
      }
    }

    const id = `${categoria}|${secao}|${chave(nome)}`;
    let familia = grupos.get(id);
    if (!familia) {
      familia = {
        id, nome, nomeCompleto, secao, categoria,
        foto: null, descricao: null, destaque: false, lancamento: false,
        opcoes: [], ordem: Infinity, giro: 0,
      };
      grupos.set(id, familia);
    }
    familia.opcoes.push({ produto, tamanho, pacote });
    familia.foto ??= produto.image_path;
    familia.descricao ??= produto.description;
    familia.destaque ||= produto.featured;
    familia.lancamento ||= produto.is_launch;
    familia.ordem = Math.min(familia.ordem, produto.display_order);
    familia.giro += produto.estoque_cigam;
  }

  const ordemSecao = ["", "Salgados de festa", "Pastéis", "Salgados grandes", "Mais salgados", "Pacotão de 3 kg", "Assados grandes", "Assados pequenos"];
  return [...grupos.values()]
    .map((f) => {
      f.opcoes.sort(
        (a, b) => numero(a.tamanho) - numero(b.tamanho) || a.tamanho.localeCompare(b.tamanho, "pt-BR", { numeric: true })
          || gramasDoPacote(a.pacote) - gramasDoPacote(b.pacote)
      );
      return f;
    })
    // Sem ordem definida no admin, vem primeiro o que mais vende no caixa.
    .sort((a, b) =>
      ordemSecao.indexOf(a.secao) - ordemSecao.indexOf(b.secao) || a.ordem - b.ordem || vendida(b) - vendida(a) || b.giro - a.giro
    );
}

export const precoInicial = (f: Familia, atacado = false) => Math.min(...f.opcoes.map((o) => precoUnitario(o.produto, atacado)));

export function rotuloOpcao(o: Opcao): string {
  if (/^(Pote|Bisnaga)$/.test(o.tamanho)) return `${o.tamanho} de ${o.pacote}`;
  return `Pacote de ${o.pacote}${o.tamanho ? `, ${o.tamanho} cada`.replace("horas cada", "horas") : ""}`;
}

export function buscarFamilias(familias: Familia[], termo: string): Familia[] {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];
  return familias.filter((f) => {
    const alvo = semAcento([f.nomeCompleto, f.secao, ...f.opcoes.map((o) => o.produto.name)].join(" "));
    return palavras.every((p) => alvo.includes(p));
  });
}

/**
 * Produtos de que um texto fala, pelo nome: "Pão Pizza e Hamburgão" acha os
 * dois. Só o nome mais completo vale ("Coxinha com Catupiry" não traz também a
 * "Coxinha"). Sem produto, vale a categoria: "Alho em creme" traz todos os potes.
 */
export function familiasCitadas(texto: string, familias: Familia[], categorias: Array<{ id: number; nome: string }>): Familia[] {
  const limpo = (s: string) => ` ${semAcento(s).replace(/\(.*?\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim()} `;
  const alvo = limpo(texto);
  const citadas = familias.filter((f) => alvo.includes(limpo(f.nome)));
  if (citadas.length) {
    return citadas.filter((f) => !citadas.some((g) => limpo(g.nome).length > limpo(f.nome).length && limpo(g.nome).includes(limpo(f.nome))));
  }
  const ids = categorias.filter((c) => alvo.includes(limpo(c.nome))).map((c) => c.id);
  return familias.filter((f) => ids.includes(f.categoria));
}
