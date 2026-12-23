import { Delete } from "lucide-react";
import { useEffect } from "react";

const LINHAS = ["QWERTYUIOP", "ASDFGHJKLÇ", "ZXCVBNM"];

export function Teclado({ aoTeclar, aoApagar, numeros, acentos }: {
  aoTeclar: (t: string) => void; aoApagar: () => void; numeros?: boolean; acentos?: boolean;
}) {
  // Aparelho com teclado de verdade ligado também funciona.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Backspace") { e.preventDefault(); aoApagar(); }
      else if (e.key.length === 1 && /[\p{L}\d ]/u.test(e.key)) { e.preventDefault(); aoTeclar(e.key.toUpperCase()); }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  });
  const linhas = [...(numeros ? ["1234567890"] : []), ...(acentos ? ["ÁÃÂÉÊÍÓÕÚ"] : []), ...LINHAS];
  return (
    <div className="teclado" aria-label="Teclado">
      {linhas.map((l) => (
        <div key={l} className={l === "ÁÃÂÉÊÍÓÕÚ" ? "acentos" : undefined}>
          {[...l].map((t) => <button key={t} onClick={() => aoTeclar(t)}>{t}</button>)}
          {l === "ZXCVBNM" && <button className="larga" aria-label="Apagar" onClick={aoApagar}><Delete /></button>}
        </div>
      ))}
      <div><button className="espaco" onClick={() => aoTeclar(" ")}>espaço</button></div>
    </div>
  );
}
