import { ArrowLeft, Check } from "lucide-react";
import { META_CENTAVOS, META_GRAMAS, parteDoAtacado, quantoFalta, quilos, reais, type Progresso } from "../dominio/preco";
import type { Soma } from "../dominio/sacola";
import type { Tema } from "../dominio/temas";
import atacado from "../imagens/inicio-coxinha.webp";
import varejo from "../imagens/inicio-pao-de-queijo.webp";
import { Varal } from "./Enfeites";

/** "10 kg ou R$ 300" */
const META = `${quilos(META_GRAMAS)} ou ${reais(META_CENTAVOS).replace(",00", "")}`;

export type Modo = "varejo" | "atacado";

/** A pergunta logo depois do "Toque para pedir". */
export function Escolha({ tema, aoEscolher, aoVoltar }: { tema: Tema; aoEscolher: (m: Modo) => void; aoVoltar: () => void }) {
  return (
    <main className="escolha">
      <Varal tema={tema} />
      <header>
        <button className="redondo" aria-label="Voltar ao início" onClick={aoVoltar}><ArrowLeft /></button>
        <h1>Como vai ser hoje?</h1>
      </header>
      <button className="modo" onClick={() => aoEscolher("varejo")}>
        <img src={varejo} alt="" />
        <span className="modo-texto">
          <strong>Varejo</strong>
          <span>Leve quanto quiser, a partir de 1 pacote</span>
        </span>
      </button>
      <button className="modo de-atacado" onClick={() => aoEscolher("atacado")}>
        <img src={atacado} alt="" />
        <span className="modo-texto">
          <strong>Atacado</strong>
          <span>A partir de {META}, misturando o que quiser. Se for só pacote de 50 unidades, são {META_GRAMAS / 500} pacotes</span>
          <span className="regua" aria-hidden="true"><i /></span>
        </span>
      </button>
    </main>
  );
}

/** Régua até o atacado. `depois` já inclui o que o cliente está prestes a adicionar. */
export function Regua({ agora, depois }: { agora: Progresso; depois?: Progresso }) {
  const antes = parteDoAtacado(agora), fim = depois ? parteDoAtacado(depois) : antes;
  return (
    <span
      className="regua" role="progressbar" aria-label="Quanto falta para o preço de atacado" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.floor(fim * 100)} data-cheia={fim >= 1}
    >
      {depois && <i className="somando" style={{ transform: `scaleX(${fim})` }} />}
      <i style={{ transform: `scaleX(${antes})` }} />
    </span>
  );
}

export function Faixa({ soma, modo, aoTrocar }: { soma: Soma; modo: Modo; aoTrocar?: () => void }) {
  return (
    <section className="faixa" data-cheia={soma.atacado} aria-label="Preço de atacado">
      <p key={String(soma.atacado)} aria-live="polite">
        {soma.atacado ? (
          <><Check strokeWidth={3.5} /><span><strong>Preço de atacado liberado.</strong>{soma.economia > 0 && <> Você economiza {reais(soma.economia)}</>}</span></>
        ) : soma.pacotes ? (
          <span><strong>{quantoFalta(soma)}</strong> para o atacado{soma.aEconomizar > 0 && <> e economizar {reais(soma.aEconomizar)}</>}</span>
        ) : (
          <span>{modo === "atacado" ? <><strong>Junte {META}</strong> misturando o que quiser</> : <><strong>Preços de varejo.</strong> Com {META} vira atacado</>}</span>
        )}
      </p>
      {aoTrocar && !soma.atacado && <button className="faixa-troca" onClick={aoTrocar}>{modo === "atacado" ? "Ver varejo" : "Ver atacado"}</button>}
      <Regua agora={soma} />
    </section>
  );
}
