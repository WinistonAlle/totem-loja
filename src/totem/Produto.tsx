import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { maximoVendavel, type Familia, type Opcao } from "../dominio/familias";
import { ehAtacado, gramasAtacado, pacotesParaAtacado, precoUnitario, quantoFalta, quilos, reais, somarAoProgresso } from "../dominio/preco";
import type { Sacola, Soma } from "../dominio/sacola";
import { Regua } from "./Atacado";
import { Contador, Foto } from "./pecas";

export function Produto({ familia, sacola, soma, aoFechar, aoAdicionar }: {
  familia: Familia; sacola: Sacola; soma: Soma; aoFechar: () => void; aoAdicionar: (o: Opcao, q: number) => void;
}) {
  const maisBarata = useMemo(
    () => [...familia.opcoes].sort((a, b) => precoUnitario(a.produto, false) - precoUnitario(b.produto, false))[0], [familia]);
  const [opcao, setOpcao] = useState(maisBarata);
  const [quantidade, setQuantidade] = useState(1);

  const tamanhos = [...new Set(familia.opcoes.map((o) => o.tamanho))].filter(Boolean);
  const doTamanho = familia.opcoes.filter((o) => o.tamanho === opcao.tamanho);
  const jaTem = sacola[opcao.produto.id] ?? 0;
  const disponivel = maximoVendavel(opcao.produto) - jaTem;
  const levar = Math.min(quantidade, Math.max(disponivel, 0));
  const depois = somarAoProgresso(soma, opcao.produto, levar);
  const atacado = ehAtacado(depois);
  const varejo = precoUnitario(opcao.produto, false), deAtacado = precoUnitario(opcao.produto, true);
  const unitario = atacado ? deAtacado : varejo;
  // Quantos deste pacote fecham o atacado sozinhos, se couber no estoque.
  const fecha = pacotesParaAtacado(soma, opcao.produto);

  function escolherTamanho(t: string) {
    const opcoes = familia.opcoes.filter((o) => o.tamanho === t);
    setOpcao(opcoes.find((o) => o.pacote === opcao.pacote) ?? opcoes[0]);
    setQuantidade(1);
  }

  return (
    <div className="veu" role="dialog" aria-modal="true" aria-labelledby="produto-nome" onClick={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className="folha">
        <button className="redondo folha-fechar" aria-label="Fechar" autoFocus onClick={aoFechar}><X /></button>
        <Foto grande className="folha-foto" url={opcao.produto.image_path ?? familia.foto} key={opcao.produto.image_path} />
        <div className="folha-corpo">
          <h2 id="produto-nome">{familia.nomeCompleto}</h2>
          {familia.descricao && <p className="folha-descricao">{familia.descricao}</p>}

          {tamanhos.length > 1 && (
            <fieldset>
              <legend>{tamanhos.some((t) => t.includes("horas")) ? "Fermentação e peso" : /^\d/.test(tamanhos[0]) ? "Peso de cada um" : "Embalagem"}</legend>
              <div className="escolhas curtas">
                {tamanhos.map((t) => <button key={t} aria-pressed={t === opcao.tamanho} onClick={() => escolherTamanho(t)}>{t}</button>)}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend>{tamanhos.length === 1 && /^\d/.test(tamanhos[0]) ? `Pacote, com unidades de ${tamanhos[0]}` : opcao.tamanho === "Pote" ? "Pote" : "Pacote"}</legend>
            <div className="escolhas">
              {doTamanho.map((o) => (
                <button key={o.produto.id} aria-pressed={o === opcao} onClick={() => { setOpcao(o); setQuantidade(1); }}>
                  <strong>{o.pacote}</strong><span>{reais(precoUnitario(o.produto, atacado))}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {deAtacado < varejo && (
            <section className="precos" data-cheia={atacado} aria-label="Varejo e atacado">
              <div aria-current={!atacado}><span>Varejo</span><strong>{reais(varejo)}</strong></div>
              <div aria-current={atacado}><span>Atacado</span><strong>{reais(deAtacado)}</strong></div>
              <Regua agora={soma} depois={depois} />
              <p>{atacado ? <strong>Com este, o pedido todo fica no atacado</strong> : <><strong>{quantoFalta(depois)}</strong> para o atacado{depois.so50 ? ", misturando sabores" : `. Cada pacote deste vale ${quilos(gramasAtacado(opcao.produto))}`}</>}</p>
              {!atacado && fecha <= disponivel && (
                <button className="fechar-atacado" onClick={() => setQuantidade(fecha)}>Levar {fecha} e pagar atacado</button>
              )}
            </section>
          )}
          {disponivel <= 0 && <p className="oferta">Você já colocou na sacola tudo o que temos deste pacote.</p>}
          {disponivel > 0 && levar === disponivel && disponivel < 20 && <p className="oferta">Só temos {disponivel} deste pacote.</p>}
        </div>
        <div className="folha-pe">
          <Contador nome={familia.nomeCompleto} quantidade={levar || 1} maximo={Math.max(disponivel, 1)} aoMudar={setQuantidade} />
          <button className="botao" disabled={disponivel <= 0} onClick={() => aoAdicionar(opcao, levar)}>
            <span>Adicionar</span><strong>{reais(unitario * levar)}</strong>
          </button>
        </div>
      </div>
    </div>
  );
}
