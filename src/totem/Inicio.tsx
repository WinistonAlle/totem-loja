import { Pointer } from "lucide-react";
import { useEffect, useState } from "react";
import biscoito from "../imagens/inicio-biscoito.webp";
import coxinha from "../imagens/inicio-coxinha.webp";
import paoDeQueijo from "../imagens/inicio-pao-de-queijo.webp";
import paoFrances from "../imagens/inicio-pao-frances.webp";
import logo from "../imagens/logo.webp";

const CENAS = [
  { titulo: ["Pão de", "queijo"], imagem: paoDeQueijo },
  { titulo: ["Coxinha", "de festa"], imagem: coxinha },
  { titulo: ["Biscoito", "de queijo"], imagem: biscoito },
  { titulo: ["Pão", "francês"], imagem: paoFrances },
];

export function Inicio({ pronto, semConexao, aoComecar }: { pronto: boolean; semConexao: boolean; aoComecar: () => void }) {
  const [cena, setCena] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setCena((c) => (c + 1) % CENAS.length), 6000);
    return () => clearInterval(t);
  }, []);
  const anterior = (cena + CENAS.length - 1) % CENAS.length;
  let letra = 0;

  return (
    <button className="inicio" onClick={aoComecar} disabled={!pronto} aria-label="Começar meu pedido">
      <span className="inicio-titulo" key={cena} aria-hidden="true">
        {CENAS[cena].titulo.map((linha) => (
          <span key={linha}>{[...linha].map((l, i) => <i key={i} style={{ animationDelay: `${letra++ * 28}ms` }}>{l}</i>)}</span>
        ))}
      </span>
      <span className="inicio-palco">
        {CENAS.map((c, i) => <img key={c.imagem} src={c.imagem} alt="" className={i === cena ? "atual" : i === anterior ? "anterior" : ""} />)}
      </span>
      <span className="inicio-marca"><img src={logo} alt="Gostinho Mineiro" /></span>
      <span className="inicio-pe">
        <span className="inicio-toque">{pronto && <Pointer aria-hidden="true" />}{pronto ? "Toque para pedir" : semConexao ? "Voltamos já" : "Abrindo…"}</span>
        <span className="inicio-ajuda">
          {!pronto && semConexao ? "Estamos sem conexão. Faça seu pedido no caixa." : "Monte o pedido aqui, pegue sua senha e pague no caixa"}
        </span>
      </span>
    </button>
  );
}
