import { ArrowLeft, Check } from "lucide-react";
import { META_GRAMAS, quilos, reais } from "../dominio/preco";
import type { Soma } from "../dominio/sacola";
import type { Tema } from "../dominio/temas";
import atacado from "../imagens/inicio-coxinha.webp";
import varejo from "../imagens/inicio-pao-de-queijo.webp";
import { Varal } from "./Enfeites";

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
          <span>A partir de {quilos(META_GRAMAS)} no pedido, misturando o que quiser</span>
          <span className="regua" aria-hidden="true"><i /></span>
        </span>
      </button>
    </main>
  );
}

/** Régua até o atacado. `somando` é o que o cliente está prestes a adicionar. */
export function Regua({ gramas, somando = 0 }: { gramas: number; somando?: number }) {
  const parte = (g: number) => Math.min(1, g / META_GRAMAS);
  return (
    <span
      className="regua" role="progressbar" aria-label="Quanto falta para o preço de atacado" aria-valuemin={0} aria-valuemax={10}
      aria-valuenow={Math.min(10, (gramas + somando) / 1000)} data-cheia={gramas + somando >= META_GRAMAS}
    >
      {somando > 0 && <i className="somando" style={{ transform: `scaleX(${parte(gramas + somando)})` }} />}
      <i style={{ transform: `scaleX(${parte(gramas)})` }} />
    </span>
  );
}

export function Faixa({ soma, modo, aoTrocar }: { soma: Soma; modo: Modo; aoTrocar?: () => void }) {
  const falta = META_GRAMAS - soma.gramas;
  return (
    <section className="faixa" data-cheia={soma.atacado} aria-label="Preço de atacado">
      <p key={String(soma.atacado)} aria-live="polite">
        {soma.atacado ? (
          <><Check strokeWidth={3.5} /><span><strong>Preço de atacado liberado.</strong>{soma.economia > 0 && <> Você economiza {reais(soma.economia)}</>}</span></>
        ) : soma.gramas ? (
          <span><strong>Faltam {quilos(falta)}</strong> para o atacado{soma.aEconomizar > 0 && <> e economizar {reais(soma.aEconomizar)}</>}</span>
        ) : (
          <span>{modo === "atacado" ? <><strong>Junte {quilos(META_GRAMAS)}</strong> misturando o que quiser</> : <><strong>Preços de varejo.</strong> Com {quilos(META_GRAMAS)} vira atacado</>}</span>
        )}
      </p>
      {aoTrocar && !soma.atacado && <button className="faixa-troca" onClick={aoTrocar}>{modo === "atacado" ? "Ver varejo" : "Ver atacado"}</button>}
      <Regua gramas={soma.gramas} />
    </section>
  );
}
