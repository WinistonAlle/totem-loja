import { useEffect, useRef } from "react";
import { reais } from "../dominio/preco";
import type { Tema } from "../dominio/temas";
import { FORMAS, TONS } from "./formas";

const DURA_MS = 2800;

type Pedaco = { x: number; y: number; vx: number; vy: number; giro: number; vgiro: number; tam: number; cor: string; pao: boolean; enfeite: boolean; fase: number };

/**
 * Comemora a chegada ao atacado: papel picado e pãezinhos de queijo saem dos
 * dois cantos de baixo, onde a barra acabou de encher. Não pega toque, então
 * ninguém precisa esperar acabar. É canvas 2D, e não WebGPU, porque o aparelho
 * do totem pode ser simples: são 110 desenhos por quadro, por menos de 3 s.
 */
export function Festa({ tema, economia, aoFim }: { tema: Tema; economia: number; aoFim: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const fim = setTimeout(aoFim, DURA_MS);
    const c = tela.current, ctx = c?.getContext("2d");
    if (!c || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => clearTimeout(fim);

    const L = (c.width = c.clientWidth), A = (c.height = c.clientHeight), u = Math.min(L, A) / 1080;
    // Na época, parte do papel picado vira o enfeite dela (bandeirinha, estrela, flor).
    const enfeites = tema.varal.map((f) => FORMAS[f].map(([d, tom]) => [new Path2D(d), TONS[tom] ?? tom] as const));
    const pedacos = Array.from({ length: 110 }, (_, i): Pedaco => {
      const esquerda = i % 2 === 0;
      // Sobe até perto do topo em qualquer tamanho de tela.
      const forca = Math.sqrt(2 * 1.5 * A * A) * (0.45 + Math.random() * 0.5);
      const angulo = (esquerda ? -1 : 1) * (0.08 + Math.random() * 0.5) * Math.min(1, (L / A) * 1.5);
      return {
        x: esquerda ? 0 : L, y: A * 0.88, vx: -Math.sin(angulo) * forca, vy: -Math.cos(angulo) * forca,
        giro: Math.random() * 6, vgiro: (Math.random() - 0.5) * 14, tam: (16 + Math.random() * 16) * u + 4,
        cor: tema.festa[i % tema.festa.length], pao: i % 7 === 0, enfeite: enfeites.length > 0 && i % 3 === 0, fase: Math.random() * 6,
      };
    });

    let quadro = 0, antes = performance.now();
    const inicio = antes;
    const desenha = (agora: number) => {
      const dt = Math.min(0.04, (agora - antes) / 1000), t = agora - inicio;
      antes = agora;
      ctx.clearRect(0, 0, L, A);
      ctx.globalAlpha = Math.min(1, Math.max(0, (DURA_MS - t) / 500));
      for (const p of pedacos) {
        p.vy += 1.5 * A * dt;
        // Papel não despenca: o ar segura a queda.
        p.vy = Math.min(p.vy, A * (p.pao ? 0.7 : 0.42));
        p.vx *= Math.pow(0.35, dt);
        p.x += (p.vx + (p.pao ? 0 : Math.sin(t / 260 + p.fase) * 70 * u)) * dt;
        p.y += p.vy * dt;
        p.giro += p.vgiro * dt;
        if (p.y > A + 40) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        if (p.pao) {
          const r = p.tam * 0.95;
          ctx.fillStyle = "#e9a93c"; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.82, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#f8d78a"; ctx.beginPath(); ctx.ellipse(-r * 0.18, -r * 0.2, r * 0.66, r * 0.48, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#c47a22";
          for (const [x, y] of [[0.35, 0.2], [-0.3, 0.38], [0.12, -0.42]]) { ctx.beginPath(); ctx.arc(x * r, y * r, r * 0.09, 0, 7); ctx.fill(); }
        } else if (p.enfeite) {
          const e = p.tam / 17;
          ctx.scale(e, e);
          ctx.translate(-20, -20);
          for (const [d, tom] of enfeites[Math.floor(p.fase) % enfeites.length]) { ctx.fillStyle = tom === "cor" ? p.cor : tom; ctx.fill(d); }
        } else {
          // Achatar no eixo faz o papel parecer virar no ar.
          ctx.scale(1, Math.cos(t / 130 + p.fase));
          ctx.fillStyle = p.cor;
          ctx.fillRect(-p.tam / 2, -p.tam * 0.3, p.tam, p.tam * 0.6);
        }
        ctx.restore();
      }
      if (t < DURA_MS) quadro = requestAnimationFrame(desenha);
    };
    quadro = requestAnimationFrame(desenha);
    return () => { clearTimeout(fim); cancelAnimationFrame(quadro); };
  }, [aoFim, tema]);

  return (
    <div className="festa" aria-hidden="true">
      <canvas ref={tela} />
      <p className="festa-carimbo"><strong>Atacado liberado!</strong>{economia > 0 && <span>Você economiza {reais(economia)}</span>}</p>
    </div>
  );
}
