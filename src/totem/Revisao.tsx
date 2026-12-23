import { ArrowLeft, Plus } from "lucide-react";
import { maximoVendavel, precoInicial, rotuloOpcao, type Familia, type Opcao } from "../dominio/familias";
import { reais } from "../dominio/preco";
import type { Linha } from "../dominio/sacola";
import { Contador, Foto } from "./pecas";

const ALHO = 7;

export function Revisao({ linhas, soma, familias, aoMudar, aoAbrir, aoVoltar, aoContinuar }: {
  linhas: Linha[]; soma: { total: number; economia: number; pacotes: number }; familias: Familia[];
  aoMudar: (o: Opcao, q: number) => void; aoAbrir: (f: Familia) => void; aoVoltar: () => void; aoContinuar: () => void;
}) {
  const sugestoes = linhas.some((l) => l.familia.categoria === ALHO) ? [] : familias.filter((f) => f.categoria === ALHO).slice(0, 3);
  return (
    <main className="passo">
      <header className="passo-topo">
        <button className="redondo" aria-label="Voltar ao cardápio" onClick={aoVoltar}><ArrowLeft /></button>
        <h1>Sua sacola</h1>
      </header>
      <div className="passo-corpo">
        {!linhas.length && <p className="vazio">Sua sacola está vazia.</p>}
        <ul className="linhas">
          {linhas.map((l) => (
            <li key={l.opcao.produto.id} className="linha">
              <Foto url={l.opcao.produto.image_path ?? l.familia.foto} />
              <div className="linha-texto">
                <h2>{l.familia.nomeCompleto}</h2>
                <p>{rotuloOpcao(l.opcao)}</p>
                <p className="linha-unitario">{reais(l.unitario)} cada pacote{l.economia > 0 && <b>preço de atacado</b>}</p>
              </div>
              <Contador nome={l.familia.nomeCompleto} quantidade={l.quantidade} minimo={0} maximo={maximoVendavel(l.opcao.produto)} aoMudar={(q) => aoMudar(l.opcao, q)} />
              <strong className="linha-total">{reais(l.total)}</strong>
              {l.dica && (
                <button className="dica" onClick={() => aoMudar(l.opcao, l.quantidade + l.dica!.faltam)}>
                  <Plus strokeWidth={3} />Leve mais {l.dica.faltam} e cada pacote sai por {reais(l.dica.preco)}
                </button>
              )}
            </li>
          ))}
        </ul>
        {linhas.length > 0 && sugestoes.length > 0 && (
          <section className="sugestoes">
            <h2 className="secao">Combina com o seu pedido</h2>
            <ul>
              {sugestoes.map((f) => (
                <li key={f.id}>
                  <button onClick={() => aoAbrir(f)}><Foto url={f.foto} /><span>{f.nomeCompleto}<strong>a partir de {reais(precoInicial(f))}</strong></span></button>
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
        <button className="botao" disabled={!linhas.length} onClick={aoContinuar}>Continuar</button>
      </footer>
    </main>
  );
}
