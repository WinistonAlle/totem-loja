import { ArrowLeft, Gift, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { maximoVendavel, precoInicial, rotuloOpcao, type Familia, type Opcao } from "../dominio/familias";
import { precoUnitario, quantoFalta, reais } from "../dominio/preco";
import type { Linha, Soma } from "../dominio/sacola";
import { completarAtacado, sugerir } from "../dominio/sugestoes";
import { Faixa, type Modo } from "./Atacado";
import { Contador, Foto } from "./pecas";

export function Revisao({ linhas, soma, modo, familias, potes, falta, aoMudar, aoAbrir, aoVoltar, aoContinuar }: {
  linhas: Linha[]; soma: Soma; modo: Modo; familias: Familia[]; potes: Familia[]; falta: boolean;
  aoMudar: (o: Opcao, q: number) => void; aoAbrir: (f: Familia) => void; aoVoltar: () => void; aoContinuar: () => void;
}) {
  const [aviso, setAviso] = useState(false);
  const temPote = linhas.some((l) => potes.includes(l.familia));
  const sugestoes = useMemo(() => (linhas.length ? sugerir(linhas, familias) : []), [linhas, familias]);
  const completar = useMemo(() => completarAtacado(linhas, soma, sugestoes), [linhas, soma, sugestoes]);
  const naSacola = (o: Opcao) => linhas.find((l) => l.opcao.produto.id === o.produto.id)?.quantidade ?? 0;
  const economia = soma.economia + soma.presente;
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
                <p className="linha-unitario">{reais(l.unitario)} cada{l.economia > 0 && <b>preço de atacado</b>}{l.brinde > 0 && <b>{l.brinde} por nossa conta</b>}</p>
              </div>
              <Contador nome={l.familia.nomeCompleto} quantidade={l.quantidade} minimo={0} maximo={maximoVendavel(l.opcao.produto)} aoMudar={(q) => aoMudar(l.opcao, q)} />
              <strong className="linha-total">{l.total ? reais(l.total) : "Grátis"}</strong>
            </li>
          ))}
        </ul>
        {falta && (
          <section className="chamada de-graca">
            <Gift aria-hidden="true" />
            <p><strong>Falta escolher seu outro pote</strong>Compre 1, leve outro: este é por nossa conta.</p>
            <button className="botao" onClick={() => aoAbrir(linhas.find((l) => potes.includes(l.familia))?.familia ?? potes[0])}>Escolher o sabor</button>
          </section>
        )}
        {completar && (
          <section className="chamada">
            <Foto url={completar.opcao.produto.image_path ?? completar.familia.foto} />
            <p>
              <strong>{completar.aMais <= 0 ? "Leve mais e pague menos" : `Por mais ${reais(completar.aMais)}, tudo vira atacado`}</strong>
              Com mais {completar.quantidade} {completar.familia.nomeCompleto} ({rotuloOpcao(completar.opcao).toLowerCase()}), {completar.aMais < 0 ? `o total cai ${reais(-completar.aMais)}` : "o pedido chega ao atacado"}.
            </p>
            <button className="botao" onClick={() => aoMudar(completar.opcao, naSacola(completar.opcao) + completar.quantidade)}>Quero {completar.quantidade}</button>
          </section>
        )}
        {linhas.length > 0 && <p className="combinado"><strong>Já tem preço combinado?</strong> Avise no caixa.</p>}
        {sugestoes.length > 0 && (
          <section className="sugestoes">
            <h2 className="secao">Combina com o seu pedido</h2>
            <ul>
              {!temPote && potes.length > 0 && (
                <li className="de-graca">
                  <button className="sugestao-abrir" onClick={() => aoAbrir(potes[0])}><Foto url={potes[0].foto} /><span><b>Alho em creme</b><small>Compre 1, leve outro grátis</small><strong>{reais(precoInicial(potes[0], soma.atacado))} os 2 potes</strong></span></button>
                  <button className="cartao-mais" aria-label="Escolher os 2 potes de alho em creme" onClick={() => aoAbrir(potes[0])}><Plus strokeWidth={3} /></button>
                </li>
              )}
              {sugestoes.slice(0, !temPote && potes.length ? 3 : 4).map(({ familia: f, opcao: o, motivo }) => (
                <li key={f.id}>
                  <button className="sugestao-abrir" onClick={() => aoAbrir(f)}><Foto url={o.produto.image_path ?? f.foto} /><span><b>{f.nomeCompleto}</b><small>{motivo}</small><strong>{reais(precoUnitario(o.produto, soma.atacado))} <i>{o.pacote}</i></strong></span></button>
                  <button className="cartao-mais" aria-label={`Adicionar ${f.nomeCompleto}`} onClick={() => aoMudar(o, 1)}><Plus strokeWidth={3} /></button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <footer className="passo-pe">
        <div className="total">
          <span>Total</span><strong>{reais(soma.total)}</strong>
          {economia > 0 && <em>Você economizou {reais(economia)}</em>}
        </div>
        <button className="botao vazado" onClick={aoVoltar}>Pedir mais</button>
        <button className="botao" disabled={!linhas.length} onClick={() => (modo === "atacado" && !soma.atacado ? setAviso(true) : aoContinuar())}>Continuar</button>
      </footer>
      {aviso && (
        <div className="veu centro" role="alertdialog" aria-modal="true" aria-labelledby="falta-titulo">
          <div className="caixa">
            <h2 id="falta-titulo">{quantoFalta(soma)} para o atacado</h2>
            <p>Completando, você economiza {reais(soma.aEconomizar)} no que já escolheu. Sem completar, o pedido fica no varejo, por {reais(soma.total)}.</p>
            <button className="botao" autoFocus onClick={aoVoltar}>Completar o pedido</button>
            <button className="botao vazado" onClick={aoContinuar}>Continuar no varejo</button>
          </div>
        </div>
      )}
    </main>
  );
}
