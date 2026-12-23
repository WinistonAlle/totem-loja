import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { maximoVendavel, type Familia, type Opcao } from "../dominio/familias";
import { ofertaAtacado, precoUnitario, reais } from "../dominio/preco";
import type { Sacola } from "../dominio/sacola";
import { Contador, Foto } from "./pecas";

export function Produto({ familia, sacola, aoFechar, aoAdicionar }: {
  familia: Familia; sacola: Sacola; aoFechar: () => void; aoAdicionar: (o: Opcao, q: number) => void;
}) {
  const maisBarata = useMemo(
    () => [...familia.opcoes].sort((a, b) => precoUnitario(a.produto, 1) - precoUnitario(b.produto, 1))[0], [familia]);
  const [opcao, setOpcao] = useState(maisBarata);
  const [quantidade, setQuantidade] = useState(1);

  const tamanhos = [...new Set(familia.opcoes.map((o) => o.tamanho))].filter(Boolean);
  const doTamanho = familia.opcoes.filter((o) => o.tamanho === opcao.tamanho);
  const jaTem = sacola[opcao.produto.id] ?? 0;
  const disponivel = maximoVendavel(opcao.produto) - jaTem;
  const levar = Math.min(quantidade, Math.max(disponivel, 0));
  const unitario = precoUnitario(opcao.produto, jaTem + levar);
  const oferta = ofertaAtacado(opcao.produto);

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
                  <strong>{o.pacote}</strong><span>{reais(precoUnitario(o.produto, 1))}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {oferta && (
            <p className={`oferta ${jaTem + levar >= oferta.apartirDe ? "ativa" : ""}`}>
              {jaTem + levar >= oferta.apartirDe
                ? <>Preço de atacado: <strong>{reais(oferta.preco)}</strong> cada pacote</>
                : <>Levando {oferta.apartirDe} ou mais, cada pacote sai por <strong>{reais(oferta.preco)}</strong></>}
            </p>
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
