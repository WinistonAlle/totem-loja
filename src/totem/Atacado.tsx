import { ArrowLeft, Check } from "lucide-react";
import { useMemo } from "react";
import type { Familia } from "../dominio/familias";
import { META_GRAMAS, precoUnitario, quilos, reais } from "../dominio/preco";
import type { Soma } from "../dominio/sacola";
import atacado from "../imagens/inicio-coxinha.webp";
import varejo from "../imagens/inicio-pao-de-queijo.webp";

export type Modo = "varejo" | "atacado";

/** A pergunta logo depois do "Toque para pedir". */
export function Escolha({ familias, aoEscolher, aoVoltar }: { familias: Familia[]; aoEscolher: (m: Modo) => void; aoVoltar: () => void }) {
  // O desconto é a média do cadastro de hoje, para nunca prometer o que não existe.
  const desconto = useMemo(() => {
    const d = familias.flatMap((f) => f.opcoes.map((o) => 1 - precoUnitario(o.produto, true) / precoUnitario(o.produto, false)));
    return Math.floor((100 * d.reduce((a, b) => a + b, 0)) / Math.max(1, d.length));
  }, [familias]);
  return (
    <main className="escolha">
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
          {desconto >= 5 && <b>Em média {desconto}% mais barato</b>}
          <span className="regua" aria-hidden="true"><i /></span>
          <small>20 pacotes de salgado de festa ou 10 pacotes de 1 kg já dão {quilos(META_GRAMAS)}</small>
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
