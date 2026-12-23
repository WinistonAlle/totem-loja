import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { maximoVendavel, precoInicial, rotuloOpcao, type Familia, type Opcao } from "../dominio/familias";
import { META_GRAMAS, quilos, reais } from "../dominio/preco";
import type { Linha, Soma } from "../dominio/sacola";
import { Faixa, type Modo } from "./Atacado";
import { Contador, Foto } from "./pecas";

const ALHO = 7;

export function Revisao({ linhas, soma, modo, familias, aoMudar, aoAbrir, aoVoltar, aoContinuar }: {
  linhas: Linha[]; soma: Soma; modo: Modo; familias: Familia[];
  aoMudar: (o: Opcao, q: number) => void; aoAbrir: (f: Familia) => void; aoVoltar: () => void; aoContinuar: () => void;
}) {
  const [aviso, setAviso] = useState(false);
  const sugestoes = linhas.some((l) => l.familia.categoria === ALHO) ? [] : familias.filter((f) => f.categoria === ALHO).slice(0, 3);
  return (
    <main className="passo">
      <header className="passo-topo">
        <button className="redondo" aria-label="Voltar ao cardápio" onClick={aoVoltar}><ArrowLeft /></button>
        <h1>Sua sacola</h1>
      </header>
      <div className="passo-corpo">
        {linhas.length > 0 && <Faixa soma={soma} modo={modo} />}
        {!linhas.length && <p className="vazio">Sua sacola está vazia.</p>}
        <ul className="linhas">
          {linhas.map((l) => (
            <li key={l.opcao.produto.id} className="linha">
              <Foto url={l.opcao.produto.image_path ?? l.familia.foto} />
              <div className="linha-texto">
                <h2>{l.familia.nomeCompleto}</h2>
                <p>{rotuloOpcao(l.opcao)}</p>
                <p className="linha-unitario">{reais(l.unitario)} cada{l.economia > 0 && <b>preço de atacado</b>}</p>
              </div>
              <Contador nome={l.familia.nomeCompleto} quantidade={l.quantidade} minimo={0} maximo={maximoVendavel(l.opcao.produto)} aoMudar={(q) => aoMudar(l.opcao, q)} />
              <strong className="linha-total">{reais(l.total)}</strong>
            </li>
          ))}
        </ul>
        {linhas.length > 0 && sugestoes.length > 0 && (
          <section className="sugestoes">
            <h2 className="secao">Combina com o seu pedido</h2>
            <ul>
              {sugestoes.map((f) => (
                <li key={f.id}>
                  <button onClick={() => aoAbrir(f)}><Foto url={f.foto} /><span>{f.nomeCompleto}<strong>a partir de {reais(precoInicial(f, soma.atacado))}</strong></span></button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <footer className="passo-pe">
        <div className="total">
          <span>Total</span><strong>{reais(soma.total)}</strong>
          {soma.economia > 0 && <em>Você economizou {reais(soma.economia)}</em>}
        </div>
        <button className="botao vazado" onClick={aoVoltar}>Pedir mais</button>
        <button className="botao" disabled={!linhas.length} onClick={() => (modo === "atacado" && !soma.atacado ? setAviso(true) : aoContinuar())}>Continuar</button>
      </footer>
      {aviso && (
        <div className="veu centro" role="alertdialog" aria-modal="true" aria-labelledby="falta-titulo">
          <div className="caixa">
            <h2 id="falta-titulo">Faltam {quilos(META_GRAMAS - soma.gramas)} para o atacado</h2>
            <p>Completando, você economiza {reais(soma.aEconomizar)} no que já escolheu. Sem completar, o pedido fica no varejo, por {reais(soma.total)}.</p>
            <button className="botao" autoFocus onClick={aoVoltar}>Completar o pedido</button>
            <button className="botao vazado" onClick={aoContinuar}>Continuar no varejo</button>
          </div>
        </div>
      )}
    </main>
  );
}
