import { Accessibility, Plus, Search, ShoppingBag, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIAS, destaques, type Aviso, type Catalogo } from "../dominio/catalogo";
import { buscarFamilias, familiasCitadas, precoInicial, rotuloOpcao, type Familia, type Opcao } from "../dominio/familias";
import { reais } from "../dominio/preco";
import type { Sacola, Soma } from "../dominio/sacola";
import logo from "../imagens/logo.webp";
import { Faixa, type Modo } from "./Atacado";
import { Banners } from "./Banners";
import { Foto } from "./pecas";
import { Teclado } from "./Teclado";

type Props = {
  catalogo: Catalogo; sacola: Sacola; soma: Soma; alcance: boolean; modo: Modo; aoTrocarModo: () => void;
  aoAlternarAlcance: () => void; aoAbrir: (f: Familia) => void; aoMudar: (o: Opcao, q: number) => void;
  aoVerSacola: () => void; aoCancelar: () => void;
};

export function Cardapio({ catalogo, sacola, soma, alcance, modo, aoTrocarModo, aoAlternarAlcance, aoAbrir, aoMudar, aoVerSacola, aoCancelar }: Props) {
  const [categoria, setCategoria] = useState(0);
  const [busca, setBusca] = useState<string | null>(null);
  const [promocao, setPromocao] = useState<{ nome: string; familias: Familia[] } | null>(null);
  const [confirmaSaida, setConfirmaSaida] = useState(false);
  const lista = useRef<HTMLDivElement>(null);

  const abas = useMemo(() => {
    const comItens = CATEGORIAS.map((c) => ({ ...c, familias: catalogo.familias.filter((f) => f.categoria === c.id) })).filter((c) => c.familias.length);
    return [{ id: 0, nome: "Destaques", familias: destaques(catalogo.familias) }, ...comItens];
  }, [catalogo]);
  const atual = promocao ? { id: -1, ...promocao } : abas.find((a) => a.id === categoria) ?? abas[0];

  /** Um produto abre direto; vários viram uma lista só deles; banner sem produto não é botão. */
  const abrirAviso = useMemo(() => {
    const citadas = new Map(catalogo.avisos.map((a) => [a.id, familiasCitadas(`${a.title}. ${a.body ?? ""}`, catalogo.familias, CATEGORIAS)]));
    return (a: Aviso) => {
      const familias = citadas.get(a.id) ?? [];
      if (!familias.length) return null;
      return () => (familias.length === 1 ? aoAbrir(familias[0]) : setPromocao({ nome: a.title, familias }));
    };
  }, [catalogo, aoAbrir]);

  useEffect(() => { lista.current?.scrollTo({ top: 0 }); }, [categoria, busca, promocao]);

  const achados = busca !== null ? buscarFamilias(catalogo.familias, busca) : [];
  const secoes = useMemo(() => {
    const m = new Map<string, Familia[]>();
    for (const f of atual.familias) {
      const s = atual.id <= 0 ? "" : f.secao;
      m.set(s, [...(m.get(s) ?? []), f]);
    }
    return [...m];
  }, [atual]);

  // Quem chega aos 10 kg pelo varejo também passa a ver o preço que vai pagar.
  const noAtacado = modo === "atacado" || soma.atacado;
  const cartao = (f: Familia, completo: boolean) => {
    const naSacola = f.opcoes.reduce((s, o) => s + (sacola[o.produto.id] ?? 0), 0);
    const unica = f.opcoes.length === 1 ? f.opcoes[0] : null;
    const nome = completo ? f.nomeCompleto : f.nome;
    return (
      <li key={f.id} className="cartao">
        <button className="cartao-abrir" onClick={() => aoAbrir(f)}>
          <span className="cartao-foto">
            <Foto url={f.foto} />
            {f.lancamento && <span className="fita">Novidade</span>}
          </span>
          <span className="cartao-nome">{nome}</span>
          <span className="cartao-info">{unica ? rotuloOpcao({ ...unica, tamanho: unica.tamanho === "Pote" ? "Pote" : "" }) : `${f.opcoes.length} opções de pacote`}</span>
          <span className="cartao-preco" key={String(noAtacado)}>
            {!unica && <small>a partir de</small>}{reais(precoInicial(f, noAtacado))}
            {noAtacado && precoInicial(f, true) < precoInicial(f) && <small className="de-varejo">Varejo {reais(precoInicial(f))}</small>}
          </span>
        </button>
        <button
          className={`cartao-mais ${naSacola ? "tem" : ""}`} key={naSacola}
          aria-label={naSacola ? `${nome}: ${naSacola} na sacola. Adicionar mais` : `Adicionar ${nome}`}
          onClick={() => (unica ? aoMudar(unica, naSacola + 1) : aoAbrir(f))}
        >
          {naSacola || <Plus strokeWidth={3} />}
        </button>
      </li>
    );
  };

  return (
    <main className="cardapio">
      <nav className="trilho" aria-label="Categorias">
        <img className="trilho-logo" src={logo} alt="Gostinho Mineiro" />
        <div className="trilho-lista">
          {abas.map((a) => (
            <button key={a.id} className="aba" aria-current={busca === null && a.id === atual.id} onClick={() => { setBusca(null); setPromocao(null); setCategoria(a.id); }}>
              <Foto url={(a.id === 0 && a.familias[1] ? a.familias[1] : a.familias[0])?.foto ?? null} />
              <span>{a.nome}</span>
            </button>
          ))}
        </div>
      </nav>

      <section className="vitrine">
        <header className="topo">
          {busca === null ? (
            <>
              <h1>{atual.nome}</h1>
              <button className="redondo" aria-label="Buscar produto" onClick={() => setBusca("")}><Search /></button>
              <button className="redondo so-em-pe" aria-label="Trazer a tela para baixo" aria-pressed={alcance} onClick={aoAlternarAlcance}><Accessibility /></button>
            </>
          ) : (
            <>
              <div className="campo" role="textbox" aria-label="Busca" aria-readonly="true">
                <Search />{busca ? <strong>{busca}</strong> : <span>O que você procura?</span>}
              </div>
              <button className="redondo" aria-label="Fechar busca" onClick={() => setBusca(null)}><X /></button>
            </>
          )}
        </header>

        <div className="lista" ref={lista} key={busca === null ? atual.id : "busca"}>
          {busca !== null ? (
            busca && !achados.length
              ? <p className="vazio">Não achamos “{busca.toLowerCase()}”. Tente só o começo do nome.</p>
              : <ul className="grade">{(busca ? achados : destaques(catalogo.familias)).map((f) => cartao(f, true))}</ul>
          ) : (
            <>
              {atual.id === 0 && catalogo.avisos.length > 0 && (
                <Banners avisos={catalogo.avisos} aoTocar={abrirAviso} />
              )}
              {secoes.map(([secao, familias]) => (
                <div key={secao}>
                  {secao && <h2 className="secao">{secao}</h2>}
                  <ul className="grade">{familias.map((f) => cartao(f, atual.id <= 0))}</ul>
                </div>
              ))}
            </>
          )}
        </div>
        {busca !== null && <Teclado numeros aoTeclar={(t) => setBusca((b) => ((b ?? "") + t).slice(0, 30))} aoApagar={() => setBusca((b) => (b ?? "").slice(0, -1))} />}
      </section>

      <footer className="rodape">
        <Faixa soma={soma} modo={modo} aoTrocar={aoTrocarModo} />
        <div className="barra">
        <button className="botao vazado" onClick={() => (soma.pacotes ? setConfirmaSaida(true) : aoCancelar())}>Cancelar</button>
        <button className="botao barra-sacola" disabled={!soma.pacotes} onClick={aoVerSacola}>
          <span className="barra-icone" key={soma.pacotes}><ShoppingBag />{soma.pacotes > 0 && <b>{soma.pacotes}</b>}</span>
          <span>{soma.pacotes ? "Ver sacola" : "Sua sacola está vazia"}</span>
          {soma.pacotes > 0 && <strong>{reais(soma.total)}</strong>}
        </button>
        </div>
      </footer>

      {confirmaSaida && (
        <div className="veu centro" role="alertdialog" aria-modal="true" aria-labelledby="sair-titulo">
          <div className="caixa">
            <h2 id="sair-titulo">Cancelar o pedido?</h2>
            <p>Os itens da sua sacola serão apagados.</p>
            <button className="botao" onClick={() => setConfirmaSaida(false)}>Continuar pedindo</button>
            <button className="botao vazado" onClick={aoCancelar}>Sim, cancelar</button>
          </div>
        </div>
      )}
    </main>
  );
}
