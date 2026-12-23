import { useCallback, useState, type FormEvent } from "react";
import { mensagemDe, supabase } from "../lib/supabase";
import { enviarImagem, useCarga } from "./uso";

type Aviso = { id: string; title: string; body: string | null; image_url: string | null; is_published: boolean };

async function buscar(): Promise<Aviso[]> {
  const { data, error } = await supabase.from("notices").select("id, title, body, image_url, is_published").order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function Avisos() {
  const { dados, erro, recarregar } = useCarga(useCallback(buscar, []));
  const [falha, setFalha] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [apagando, setApagando] = useState<string | null>(null);

  async function tentar(acao: () => PromiseLike<{ error: unknown }>) {
    const { error } = await acao();
    setFalha(error ? `Não foi possível salvar: ${mensagemDe(error)}` : "");
    setApagando(null);
    void recarregar();
  }

  async function criar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const titulo = String(f.get("titulo")).trim();
    const produtos = String(f.get("produtos")).trim();
    setOcupado(true);
    try {
      const url = await enviarImagem("notices", "banners", f.get("imagem") as File, 1600);
      await tentar(() => supabase.from("notices").insert({ title: titulo, body: produtos || titulo, image_url: url, is_published: true }));
      form.reset();
    } catch (e) { setFalha(mensagemDe(e)); }
    setOcupado(false);
  }

  return (
    <>
      <form className="novo-aviso" onSubmit={criar}>
        <label>Do que é o banner?<input name="titulo" required maxLength={80} placeholder="Compre 1, leve outro" /></label>
        <label>Produtos que ele abre ao tocar<input name="produtos" maxLength={160} placeholder="Pão Pizza e Hamburgão" /></label>
        <label>Imagem deitada, 1600 x 900<input name="imagem" type="file" accept="image/*" required /></label>
        <button className="principal" disabled={ocupado}>{ocupado ? "Enviando…" : "Publicar banner"}</button>
      </form>
      {(erro || falha) && <p className="erro" role="alert">{erro || falha}</p>}
      {dados && !dados.length && <p className="vazio-admin">Nenhum banner. Os que você publicar aparecem no topo de Destaques.</p>}
      <ul className="banners">
        {(dados ?? []).map((a) => (
          <li key={a.id}>
            {a.image_url && <img src={a.image_url} alt="" />}
            <h2>{a.title}</h2>
            {a.body && a.body !== a.title && <p>{a.body}</p>}
            <span className={`situacao ${a.is_published ? "bom" : "apagado"}`}>{a.is_published ? "No totem" : "Escondido"}</span>
            <div className="acoes">
              <button onClick={() => tentar(() => supabase.from("notices").update({ is_published: !a.is_published }).eq("id", a.id))}>{a.is_published ? "Esconder" : "Mostrar no totem"}</button>
              {apagando === a.id
                ? <button className="perigo" onClick={() => tentar(() => supabase.from("notices").delete().eq("id", a.id))}>Apagar de vez</button>
                : <button onClick={() => setApagando(a.id)}>Apagar</button>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
