/**
 * Rolar arrastando também com mouse. O dedo já rola sozinho, mas há tela de
 * totem que se apresenta ao sistema como mouse, e nela nada rolaria.
 */
export function ligarArrasto(): () => void {
  let alvo: HTMLElement | null = null;
  let y = 0, topo = 0, vel = 0, quando = 0, ultimoY = 0, quadro = 0;
  let arrastando = false, engolirClique = false;

  const rolavel = (el: Element | null): HTMLElement | null => {
    for (; el instanceof Element; el = el.parentElement) {
      if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
    }
    return null;
  };
  const desceu = (e: PointerEvent) => {
    engolirClique = false;
    cancelAnimationFrame(quadro);
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    alvo = rolavel(e.target as Element);
    if (!alvo) return;
    y = ultimoY = e.clientY; topo = alvo.scrollTop; vel = 0; quando = e.timeStamp; arrastando = false;
  };
  const mexeu = (e: PointerEvent) => {
    if (!alvo || e.pointerType !== "mouse") return;
    if (!arrastando && Math.abs(e.clientY - y) < 8) return;
    arrastando = engolirClique = true;
    alvo.scrollTop = topo - (e.clientY - y);
    const dt = Math.max(1, e.timeStamp - quando);
    vel = 0.7 * ((ultimoY - e.clientY) / dt) + 0.3 * vel;
    ultimoY = e.clientY; quando = e.timeStamp;
  };
  const soltou = (e: PointerEvent) => {
    const el = alvo;
    alvo = null;
    if (!el || !arrastando || e.timeStamp - quando > 80) return;
    let antes = performance.now();
    const desliza = (agora: number) => {
      const dt = Math.min(50, agora - antes);
      antes = agora;
      el.scrollTop += vel * dt;
      vel *= Math.pow(0.996, dt);
      if (Math.abs(vel) > 0.02) quadro = requestAnimationFrame(desliza);
    };
    quadro = requestAnimationFrame(desliza);
  };
  // Quem arrastou por cima de um produto não quis abrir o produto.
  const clicou = (e: MouseEvent) => {
    if (!engolirClique) return;
    engolirClique = false;
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener("pointerdown", desceu);
  window.addEventListener("pointermove", mexeu);
  window.addEventListener("pointerup", soltou);
  window.addEventListener("click", clicou, true);
  return () => {
    cancelAnimationFrame(quadro);
    window.removeEventListener("pointerdown", desceu);
    window.removeEventListener("pointermove", mexeu);
    window.removeEventListener("pointerup", soltou);
    window.removeEventListener("click", clicou, true);
  };
}
