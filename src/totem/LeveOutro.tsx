import { Gift, X } from "lucide-react";
import { useState } from "react";
import { maximoVendavel, type Familia, type Opcao } from "../dominio/familias";
import { reais } from "../dominio/preco";
import { definirQuantidade, linhasDaSacola, somar, type Sacola } from "../dominio/sacola";
import { Contador, Foto } from "./pecas";

/** "Alho em Creme com Ervas Finas" -> "Ervas Finas": o que muda entre um pote e outro. */
export const sabor = (f: Familia) => f.nome.replace(/^Alho em Creme\s*(com )?/i, "");

/**
 * Folha do "compre 1, leve outro": os dois potes lado a lado, e o cliente
 * escolhe o sabor de cada um. Se já existe um pote sem par na sacola, só falta
 * o de graça e a folha pergunta um sabor só.
 */
export function LeveOutro({ potes, inicial, familias, sacola, falta, aoFechar, aoLevar }: {
  potes: Familia[]; inicial: Familia; familias: Familia[]; sacola: Sacola; falta: boolean;
  aoFechar: () => void; aoLevar: (s: Sacola) => void;
}) {
  const cabe = (o: Opcao) => maximoVendavel(o.produto) - (sacola[o.produto.id] ?? 0);
  const [primeiro, setPrimeiro] = useState(inicial);
  const [segundo, setSegundo] = useState(inicial);
  const [pares, setPares] = useState(1);
  const levando = (falta ? [segundo] : [primeiro, segundo]).map((f) => f.opcoes[0]);
  const maximo = falta ? 1 : Math.max(1, Math.min(20, ...levando.map((o) => Math.floor(cabe(o) / levando.filter((x) => x === o).length))));
  const vezes = Math.min(pares, maximo);

  const nova = levando.reduce((s, o) => definirQuantidade(s, o, (s[o.produto.id] ?? 0) + vezes), sacola);
  const total = (s: Sacola) => somar(linhasDaSacola(s, familias)).total;
  const aPagar = total(nova) - total(sacola);
  const coube = Object.values(nova).reduce((a, b) => a + b, 0) - Object.values(sacola).reduce((a, b) => a + b, 0) === levando.length * vezes;

  const escolha = (titulo: string, valor: Familia, mudar: (f: Familia) => void) => (
    <fieldset>
      <legend>{titulo}</legend>
      <div className="sabores">
        {potes.map((f) => (
          <button key={f.id} aria-pressed={f === valor} disabled={cabe(f.opcoes[0]) < 1} onClick={() => mudar(f)}>
            <Foto url={f.foto} /><span>{sabor(f)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="veu" role="dialog" aria-modal="true" aria-labelledby="leve-titulo" onClick={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className="folha leve">
        <button className="redondo folha-fechar" aria-label="Fechar" autoFocus onClick={aoFechar}><X /></button>
        <div className="leve-palco">
          <h2 id="leve-titulo">{falta ? "Falta o seu pote de graça" : "Compre 1, leve outro"}</h2>
          <div className="leve-potes" data-um={falta}>
            {!falta && <figure key={`a${primeiro.id}`}><Foto url={primeiro.foto} /><figcaption>Você paga</figcaption></figure>}
            {!falta && <b aria-hidden="true">+</b>}
            <figure className="de-graca" key={`b${segundo.id}`}><Foto url={segundo.foto} /><figcaption><Gift aria-hidden="true" />Por nossa conta</figcaption></figure>
          </div>
        </div>
        <div className="folha-corpo">
          {!falta && escolha("Escolha o primeiro sabor", primeiro, setPrimeiro)}
          {escolha(falta ? "Qual sabor você quer?" : "E o que vai de graça", segundo, setSegundo)}
        </div>
        <div className="folha-pe">
          {!falta && <Contador nome="pares de potes" quantidade={vezes} maximo={maximo} aoMudar={setPares} />}
          <button className="botao" disabled={!coube} onClick={() => aoLevar(nova)}>
            <span>{falta ? "Levar de graça" : `Levar ${levando.length * vezes} potes`}</span><strong>{reais(aPagar)}</strong>
          </button>
        </div>
      </div>
    </div>
  );
}
