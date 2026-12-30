import { Plus, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CATEGORIAS } from "../dominio/catalogo";
import { fotoLeve } from "../dominio/foto";
import { precoUnitario, reais } from "../dominio/preco";
import { mensagemDe, supabase } from "../lib/supabase";
import { enviarImagem, useCarga } from "./uso";

type Item = {
  id: string; name: string; description: string | null; category_id: number | null; image_path: string | null;
  price_cpf_varejo: number; price_cpf_atacado: number; weight: number; is_package: boolean;
  cigam_code: string | null; cigam_unit: string | null; estoque_cigam: number | null;
  active: boolean; in_stock: boolean; featured: boolean; is_launch: boolean; display_order: number;
};
const COLUNAS = "id, name, description, category_id, image_path, price_cpf_varejo, price_cpf_atacado, weight, is_package, cigam_code, cigam_unit, estoque_cigam, active, in_stock, featured, is_launch, display_order";
const SEM_ORDEM = 999999;
const NOVO: Item = {
  id: "", name: "", description: null, category_id: 1, image_path: null, price_cpf_varejo: 0, price_cpf_atacado: 0, weight: 1, is_package: false,
  cigam_code: null, cigam_unit: "KG", estoque_cigam: null, active: true, in_stock: true, featured: false, is_launch: false, display_order: SEM_ORDEM,
};

async function buscar(): Promise<Item[]> {
  const [p, w] = await Promise.all([supabase.from("products").select(COLUNAS).order("name").limit(1000), supabase.from("weight").select("product_id, weight")]);
  if (p.error) throw p.error;
  if (w.error) throw w.error;
  const peso = new Map(w.data.map((x) => [x.product_id, Number(x.weight)]));
  return p.data.map((x) => ({ ...x, weight: peso.get(x.id) ?? Number(x.weight) })) as Item[];
}

function porQueNaoAparece(i: Item): string | null {
  if (!i.active) return "Desligado";
  if (!i.in_stock) return "Marcado como esgotado";
  if (!i.cigam_code) return "Sem código do CIGAM";
  if (!(Number(i.estoque_cigam) > 0)) return "Sem estoque no CIGAM";
  if (!(Number(i.price_cpf_varejo) > 0)) return "Sem preço";
  return null;
}

export function Produtos() {
  const { dados, erro, recarregar } = useCarga(useCallback(buscar, []));
  const [termo, setTermo] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "fora" | "destaques">("todos");
  const [editando, setEditando] = useState<Item | null>(null);

  const lista = useMemo(() => {
    const limpo = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const palavras = limpo(termo).split(/\s+/).filter(Boolean);
    return (dados ?? []).filter((i) =>
      palavras.every((p) => limpo(`${i.name} ${i.cigam_code ?? ""}`).includes(p)) &&
      (filtro === "todos" || (filtro === "fora" ? porQueNaoAparece(i) : i.featured || i.is_launch)));
  }, [dados, termo, filtro]);
  const fora = (dados ?? []).filter(porQueNaoAparece).length;

  return (
    <>
      <div className="filtros">
        <input type="search" aria-label="Buscar produto" placeholder="Nome ou código do CIGAM" value={termo} onChange={(e) => setTermo(e.target.value)} />
        <button aria-pressed={filtro === "todos"} onClick={() => setFiltro("todos")}>Todos</button>
        <button aria-pressed={filtro === "fora"} onClick={() => setFiltro("fora")}>Fora do totem ({fora})</button>
        <button aria-pressed={filtro === "destaques"} onClick={() => setFiltro("destaques")}>Destaques</button>
        <button className="principal" onClick={() => setEditando(NOVO)}><Plus />Novo produto</button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!dados && !erro && <p className="vazio-admin">Carregando produtos…</p>}
      {dados && !lista.length && <p className="vazio-admin">Nenhum produto com esse filtro.</p>}
      <ul className="registros">
        {lista.map((i) => {
          const motivo = porQueNaoAparece(i);
          return (
            <li key={i.id}>
              <button className="registro" onClick={() => setEditando(i)}>
                {i.image_path ? <img src={fotoLeve(i.image_path)!} alt="" loading="lazy" /> : <i className="semfoto">sem foto</i>}
                <span className="cresce">{i.name}<small>{CATEGORIAS.find((c) => c.id === Number(i.category_id))?.nome ?? "Sem categoria"}{i.cigam_code && `, CIGAM ${i.cigam_code}`}{i.estoque_cigam !== null && `, estoque ${Number(i.estoque_cigam).toLocaleString("pt-BR")} ${i.cigam_unit ?? ""}`}</small></span>
                {(i.featured || i.is_launch) && <Star className="estrela" aria-label="Destaque" />}
                <span className={`situacao ${motivo ? "apagado" : "bom"}`}>{motivo ?? "No totem"}</span>
                <strong>{reais(precoUnitario(i, false))}</strong>
              </button>
            </li>
          );
        })}
      </ul>
      {editando && <Editor item={editando} aoFechar={() => setEditando(null)} aoSalvar={() => { setEditando(null); void recarregar(); }} />}
    </>
  );
}

const numero = (f: FormData, k: string) => Number(String(f.get(k) ?? "").trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));

function Editor({ item, aoFechar, aoSalvar }: { item: Item; aoFechar: () => void; aoSalvar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);
  const [foto, setFoto] = useState(item.image_path);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");
  useEffect(() => { janela.current?.showModal(); }, []);

  async function trocarFoto(arquivo?: File) {
    if (!arquivo) return;
    setOcupado("Enviando a foto…");
    try { setFoto(await enviarImagem("product-images", item.id || "novos", arquivo, 1000)); setErro(""); }
    catch (e) { setErro(mensagemDe(e)); }
    setOcupado("");
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const peso = numero(f, "peso"), varejo = numero(f, "varejo"), atacado = numero(f, "atacado");
    const ordem = String(f.get("ordem")).trim() ? numero(f, "ordem") : SEM_ORDEM;
    if ([peso, varejo, atacado, ordem].some((n) => !Number.isFinite(n) || n < 0)) return setErro("Confira os números: use só algarismos e vírgula, como 25,30.");
    const campos = {
      name: String(f.get("nome")).trim(),
      description: String(f.get("descricao")).trim() || null,
      category_id: Number(f.get("categoria")),
      image_path: foto, images: [],
      price_cpf_varejo: varejo, price_cpf_atacado: atacado, weight: peso,
      is_package: f.get("venda") === "pacote",
      cigam_code: String(f.get("codigo")).trim() || null,
      cigam_unit: String(f.get("unidade")).trim().toUpperCase() || null,
      active: f.has("ativo"), in_stock: !f.has("esgotado"), featured: f.has("destaque"), is_launch: f.has("novidade"),
      display_order: Math.round(ordem),
    };
    setOcupado("Salvando…");
    try {
      const r = item.id
        ? await supabase.from("products").update(campos).eq("id", item.id).select("id")
        : await supabase.from("products").insert(campos).select("id");
      if (r.error) throw r.error;
      if (!r.data.length) throw new Error("O banco não aceitou a alteração. Entre de novo e tente outra vez.");
      const w = await supabase.from("weight").upsert({ product_id: r.data[0].id, weight: peso }, { onConflict: "product_id" });
      if (w.error) throw w.error;
      aoSalvar();
    } catch (e) { setErro(`Não foi possível salvar: ${mensagemDe(e)}`); }
    setOcupado("");
  }

  const caixa = (nome: string, rotulo: string, marcado: boolean) => <label className="marca"><input type="checkbox" name={nome} defaultChecked={marcado} />{rotulo}</label>;
  const br = (n: number) => String(n).replace(".", ",");
  const dinheiro = (n: number) => br(Number(n)).replace(/,(\d)$/, ",$10");
  return (
    <dialog ref={janela} className="editor" onClose={aoFechar} aria-labelledby="editor-titulo">
      <form onSubmit={salvar}>
        <h2 id="editor-titulo">{item.id ? "Editar produto" : "Novo produto"}</h2>
        <div className="editor-foto">
          {foto ? <img src={fotoLeve(foto)!} alt="Foto atual" /> : <i className="semfoto">sem foto</i>}
          <label className="arquivo">Trocar a foto<input type="file" accept="image/*" onChange={(e) => trocarFoto(e.target.files?.[0])} /></label>
        </div>
        <label>Nome<input name="nome" required defaultValue={item.name} /><small>Escreva no padrão “Pão de Queijo Premium 30g – Pacote 5kg”. É assim que o totem junta os tamanhos do mesmo produto.</small></label>
        <label>Descrição (opcional)<textarea name="descricao" rows={2} maxLength={240} defaultValue={item.description ?? ""} /></label>
        <div className="colunas">
          <label>Categoria<select name="categoria" defaultValue={item.category_id ?? 9}>{CATEGORIAS.filter((c) => c.id !== 8).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          <label>Posição na lista<input name="ordem" inputMode="numeric" placeholder="automática" defaultValue={item.display_order >= SEM_ORDEM ? "" : item.display_order} /></label>
        </div>
        <div className="colunas">
          <label>Preço por<select name="venda" defaultValue={item.is_package ? "pacote" : "kg"}><option value="kg">Quilo</option><option value="pacote">Pacote</option></select></label>
          <label>Peso do pacote (kg)<input name="peso" inputMode="decimal" required defaultValue={br(item.weight)} /></label>
          <label>Varejo (R$)<input name="varejo" inputMode="decimal" required defaultValue={dinheiro(item.price_cpf_varejo)} /></label>
          <label>Atacado (R$)<input name="atacado" inputMode="decimal" required defaultValue={dinheiro(item.price_cpf_atacado)} /></label>
        </div>
        <p className="nota">O CIGAM atualiza preço e estoque a cada 5 minutos, e a venda do caixa sai do estoque em segundos. O número já desconta o que está reservado. O que você digitar no preço só vale para produto que não está na tabela de lá.</p>
        <div className="colunas">
          <label>Código no CIGAM<input name="codigo" defaultValue={item.cigam_code ?? ""} /></label>
          <label>Unidade no CIGAM<input name="unidade" placeholder="KG, PCT ou UN" defaultValue={item.cigam_unit ?? ""} /></label>
        </div>
        <div className="marcas">
          {caixa("ativo", "Ligado no totem", item.active)}
          {caixa("esgotado", "Esgotado agora", !item.in_stock)}
          {caixa("destaque", "Mostrar em Destaques", item.featured)}
          {caixa("novidade", "Novidade", item.is_launch)}
        </div>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acoes fim">
          <button type="button" onClick={() => janela.current?.close()}>Fechar sem salvar</button>
          <button className="principal" disabled={!!ocupado}>{ocupado || "Salvar produto"}</button>
        </div>
      </form>
    </dialog>
  );
}
