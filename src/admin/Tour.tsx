import { useEffect, useLayoutEffect, useState } from "react";

const PASSOS = [
  { alvo: "pedidos", titulo: "Pedidos", texto: "Tudo o que os clientes montaram no totem, com a senha de cada um. Toque num pedido para ver os itens, reenviar ao caixa ou cancelar." },
  { alvo: "produtos", titulo: "Produtos", texto: "Troque foto, nome e categoria, marque o que acabou e escolha os destaques. Preço e estoque vêm do CIGAM sozinhos." },
  { alvo: "avisos", titulo: "Banners", texto: "As imagens que aparecem no topo de Destaques. Publique, esconda ou apague quando a promoção acabar." },
  { alvo: "aparencia", titulo: "Temas", texto: "O totem se veste sozinho para Natal, Festa Junina e outras datas. Aqui você fixa um tema se quiser, e liga ou desliga o compre 1, leve outro." },
  { alvo: "saude", titulo: "Saúde", texto: "Mostra se o totem está funcionando. Se algo falhar, o motivo aparece aqui." },
];

/** Escurece a tela e ilumina onde apertar, um passo por vez. */
export function Tour({ aoIr, aoFechar }: { aoIr: (aba: string) => void; aoFechar: () => void }) {
  const [n, setN] = useState(0);
  const [r, setR] = useState<DOMRect | null>(null);
  const passo = PASSOS[n];

  useLayoutEffect(() => {
    aoIr(passo.alvo);
    const medir = () => setR(document.querySelector(`[data-tour="${passo.alvo}"]`)?.getBoundingClientRect() ?? null);
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [passo, aoIr]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [aoFechar]);

  if (!r) return null;
  const aoLado = window.innerWidth > 800;
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-titulo">
      <div className="tour-luz" style={{ left: r.left - 6, top: r.top - 6, width: r.width + 12, height: r.height + 12 }} />
      <div className="tour-balao" style={aoLado ? { left: r.right + 24, top: r.top - 6 } : { left: 16, right: 16, top: r.bottom + 20 }}>
        <h2 id="tour-titulo">{passo.titulo}</h2>
        <p>{passo.texto}</p>
        <div className="acoes">
          <small>{n + 1} de {PASSOS.length}</small>
          <button onClick={aoFechar}>Pular</button>
          <button className="principal" autoFocus onClick={() => (n + 1 < PASSOS.length ? setN(n + 1) : aoFechar())}>{n + 1 < PASSOS.length ? "Próximo" : "Entendi"}</button>
        </div>
      </div>
    </div>
  );
}
