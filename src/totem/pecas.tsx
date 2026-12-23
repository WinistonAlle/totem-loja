import { Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { fotoLeve } from "../dominio/foto";
import logo from "../imagens/logo.webp";

export function Foto({ url, className = "", grande = false }: { url: string | null; className?: string; grande?: boolean }) {
  const [quebrou, setQuebrou] = useState(false);
  const src = fotoLeve(url, grande);
  return src && !quebrou
    ? <img className={`foto ${className}`} src={src} alt="" decoding="async" draggable={false} onError={() => setQuebrou(true)} />
    : <span className={`foto sem-foto ${className}`}><img src={logo} alt="" /></span>;
}

export function Contador({ quantidade, maximo, minimo = 1, nome, aoMudar }: {
  quantidade: number; maximo: number; minimo?: number; nome: string; aoMudar: (q: number) => void;
}) {
  const vaiRemover = minimo === 0 && quantidade === 1;
  return (
    <div className="contador" role="group" aria-label={`Quantidade de ${nome}`}>
      <button aria-label={vaiRemover ? `Tirar ${nome}` : "Diminuir"} disabled={quantidade <= minimo} onClick={() => aoMudar(quantidade - 1)}>
        {vaiRemover ? <Trash2 /> : <Minus />}
      </button>
      <span key={quantidade} aria-live="polite">{quantidade}</span>
      <button aria-label="Aumentar" disabled={quantidade >= maximo} onClick={() => aoMudar(quantidade + 1)}><Plus /></button>
    </div>
  );
}
