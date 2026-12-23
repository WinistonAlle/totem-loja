import { useEffect, useState } from "react";

const PARADO_MS = 45_000;
const AVISO_S = 15;

/** Cliente foi embora: avisa, espera e limpa tudo para o próximo. */
export function Inatividade({ aoSair }: { aoSair: () => void }) {
  const [restam, setRestam] = useState<number | null>(null);
  const avisando = restam !== null;

  useEffect(() => {
    if (avisando) return;
    let t = setTimeout(() => setRestam(AVISO_S), PARADO_MS);
    const mexeu = () => { clearTimeout(t); t = setTimeout(() => setRestam(AVISO_S), PARADO_MS); };
    const eventos = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    eventos.forEach((e) => window.addEventListener(e, mexeu, { passive: true }));
    return () => { clearTimeout(t); eventos.forEach((e) => window.removeEventListener(e, mexeu)); };
  }, [avisando]);

  useEffect(() => {
    if (restam === null) return;
    if (restam <= 0) { aoSair(); return; }
    const t = setTimeout(() => setRestam(restam - 1), 1000);
    return () => clearTimeout(t);
  }, [restam, aoSair]);

  if (!avisando) return null;
  return (
    <div className="veu centro por-cima" role="alertdialog" aria-modal="true" aria-labelledby="parado-titulo">
      <div className="caixa">
        <span className="regressiva">{restam}</span>
        <h2 id="parado-titulo">Você ainda está aí?</h2>
        <p>Se não tocar na tela, o pedido será apagado.</p>
        <button className="botao" autoFocus onClick={() => setRestam(null)}>Continuar pedindo</button>
        <button className="botao vazado" onClick={aoSair}>Encerrar</button>
      </div>
    </div>
  );
}
