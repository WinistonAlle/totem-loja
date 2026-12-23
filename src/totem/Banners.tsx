import { useEffect, useRef, useState, type PointerEvent, type SyntheticEvent } from "react";
import type { Aviso } from "../dominio/catalogo";

const TROCA_MS = 6000;

/** Arte quase no formato da moldura preenche tudo (corta até 5% de cada borda); as outras aparecem inteiras. */
function encaixar({ currentTarget: img }: SyntheticEvent<HTMLImageElement>) {
  const formato = img.naturalWidth / img.naturalHeight, moldura = img.clientWidth / img.clientHeight;
  img.style.objectFit = formato < moldura && formato / moldura > 0.9 ? "cover" : "contain";
}

/** Um banner por vez (dois na tela deitada). Troca sozinho, arrasta e tem bolinhas. */
export function Banners({ avisos, aoTocar }: { avisos: Aviso[]; aoTocar: (a: Aviso) => (() => void) | null }) {
  const visiveis = avisos.length > 1 && window.matchMedia("(min-aspect-ratio: 1/1)").matches ? 2 : 1;
  const paradas = avisos.length - visiveis + 1;
  const [atual, setAtual] = useState(0);
  const [arrasto, setArrasto] = useState<number | null>(null);
  const inicio = useRef<{ x: number; y: number } | null>(null);
  const arrastou = useRef(false);
  const i = Math.min(atual, paradas - 1);

  // Cada toque recomeça a contagem, para o banner não fugir de quem está lendo.
  useEffect(() => {
    if (paradas < 2 || arrasto !== null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setAtual((i + 1) % paradas), TROCA_MS);
    return () => clearTimeout(t);
  }, [i, paradas, arrasto]);

  function mover(e: PointerEvent<HTMLDivElement>) {
    if (!inicio.current) return;
    const dx = e.clientX - inicio.current.x, dy = e.clientY - inicio.current.y;
    if (arrasto === null) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      arrastou.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const naPonta = (i === 0 && dx > 0) || (i === paradas - 1 && dx < 0);
    setArrasto(naPonta ? dx / 4 : dx);
  }
  function soltar(e: PointerEvent<HTMLDivElement>) {
    inicio.current = null;
    if (arrasto === null) return;
    if (Math.abs(arrasto) > e.currentTarget.clientWidth * 0.12) setAtual(Math.max(0, Math.min(paradas - 1, i - Math.sign(arrasto))));
    setArrasto(null);
  }

  return (
    <section className="avisos" aria-label="Promoções">
      <div
        className="avisos-janela"
        onPointerDown={(e) => { arrastou.current = false; if (paradas > 1) inicio.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}
      >
        <div className="avisos-fila" data-solta={arrasto === null} style={{ transform: `translateX(calc(${(-100 / visiveis) * i}% + ${arrasto ?? 0}px))` }}>
          {avisos.map((a, n) => {
            const fora = n < i || n >= i + visiveis;
            const abrir = aoTocar(a);
            const arte = (
              <>
                {/* O fundo desfocado preenche a sobra: cada arte vem num formato. */}
                <img className="aviso-fundo" src={a.image_url} alt="" draggable={false} />
                <img src={a.image_url} alt={a.title} draggable={false} onLoad={encaixar} />
              </>
            );
            return (
              <div key={a.id} className="aviso" style={{ flexBasis: `${100 / visiveis}%` }} aria-hidden={fora}>
                {/* Quem arrastou para ver o próximo banner não quis abrir este. */}
                {abrir
                  ? <button className="aviso-arte" tabIndex={fora ? -1 : 0} onClick={() => { if (!arrastou.current) abrir(); }}>{arte}</button>
                  : <div className="aviso-arte">{arte}</div>}
              </div>
            );
          })}
        </div>
      </div>
      {paradas > 1 && (
        <div className="avisos-pontos">
          {Array.from({ length: paradas }, (_, n) => (
            <button key={n} aria-label={`Promoção ${n + 1} de ${paradas}`} aria-current={n === i} onClick={() => setAtual(n)}><i /></button>
          ))}
        </div>
      )}
    </section>
  );
}
