import { memo } from "react";
import type { Forma, Tema } from "../dominio/temas";
import { FORMAS, TONS } from "./formas";

const Peca = ({ forma, cor }: { forma: Forma; cor: string }) => (
  <svg viewBox="0 0 40 40" aria-hidden="true">{FORMAS[forma].map(([d, tom], i) => <path key={i} d={d} fill={tom === "cor" ? cor : TONS[tom] ?? tom} />)}</svg>
);

/** Sorteio que dá sempre o mesmo resultado: o enfeite não pula de lugar a cada desenho. */
const sorte = (i: number, sal: number) => { const x = Math.sin(i * 127.1 + sal * 311.7) * 43758.5; return x - Math.floor(x); };

const POR_ARCO = 7;

/** Varal de dois arcos preso no topo da tela, balançando de leve. */
export const Varal = memo(function Varal({ tema }: { tema: Tema }) {
  if (!tema.varal.length) return null;
  return (
    <div className="varal" aria-hidden="true">
      <svg className="varal-fio" viewBox="0 0 200 20" preserveAspectRatio="none"><path d="M0 0Q50 38 100 0Q150 38 200 0" /></svg>
      {Array.from({ length: POR_ARCO * 2 }, (_, i) => {
        const x = ((i % POR_ARCO) + 0.5) / POR_ARCO;
        return (
          <i key={i} style={{ left: `${(Math.floor(i / POR_ARCO) + x) * 50}%`, top: `${4 * x * (1 - x) * 95}%`, animationDelay: `${-sorte(i, 1) * 4}s` }}>
            <Peca forma={tema.varal[i % tema.varal.length]} cor={tema.festa[i % tema.festa.length]} />
          </i>
        );
      })}
    </div>
  );
});

/** O que passa no ar na tela de início: neve, fagulha da fogueira, pétala, balão. */
export const Ar = memo(function Ar({ tema }: { tema: Tema }) {
  if (!tema.ar) return null;
  const { forma, jeito } = tema.ar;
  const quantos = jeito === "pisca" ? 9 : 18;
  const cores = forma === "floco" ? ["#ffffff"] : forma === "faisca" && jeito === "sobe" ? ["#ffb733", "#ff7a1a", "#ffe08a"] : tema.festa;
  return (
    <div className={`ar ${jeito}`} aria-hidden="true">
      {Array.from({ length: quantos }, (_, i) => {
        const tempo = jeito === "pisca" ? 2.6 + sorte(i, 3) * 1.8 : 8 + sorte(i, 3) * 8;
        const tamanho = { fogo: 9, balao: 5, flor: 2.4, floco: 1.6, papel: 1.3, faisca: jeito === "sobe" ? 0.9 : 2.6 }[forma as string] ?? 2;
        return (
          <i key={i} style={{
            left: `${((i + sorte(i, 1)) / quantos) * 100}%`, top: jeito === "pisca" ? `${10 + sorte(i, 2) * 42}%` : undefined,
            width: `${tamanho * (0.7 + sorte(i, 4) * 0.8)}rem`, animationDuration: `${tempo}s`, animationDelay: `${-sorte(i, 5) * tempo}s`,
          }}>
            <Peca forma={forma} cor={cores[i % cores.length]} />
          </i>
        );
      })}
    </div>
  );
});
