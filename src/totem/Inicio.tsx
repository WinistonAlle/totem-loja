import { useEffect, useState } from "react";
import cestaPao from "../imagens/cesta-pao.webp";
import cestaQueijo from "../imagens/cesta-pao-de-queijo.webp";
import cestaSalgados from "../imagens/cesta-salgados.webp";
import logo from "../imagens/logo.webp";

const CENAS = [
  { titulo: ["Pão de", "queijo"], imagem: cestaQueijo },
  { titulo: ["Salgado", "de festa"], imagem: cestaSalgados },
  { titulo: ["Pão", "francês"], imagem: cestaPao },
];

export function Inicio({ pronto, semConexao, aoComecar }: { pronto: boolean; semConexao: boolean; aoComecar: () => void }) {
  const [cena, setCena] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setCena((c) => (c + 1) % CENAS.length), 5000);
    return () => clearInterval(t);
  }, []);
  const { titulo, imagem } = CENAS[cena];

  return (
    <button className="inicio" onClick={aoComecar} disabled={!pronto} aria-label="Começar meu pedido">
      <img className="inicio-logo" src={logo} alt="Gostinho Mineiro" />
      <span className="inicio-titulo" key={`t${cena}`} aria-hidden="true">
        {titulo.map((l) => <span key={l}>{l}</span>)}
      </span>
      <span className="inicio-sol" aria-hidden="true" />
      <img className="inicio-cesta" key={`c${cena}`} src={imagem} alt="" />
      {CENAS.map((c) => <link key={c.imagem} rel="preload" as="image" href={c.imagem} />)}
      <span className="inicio-pe">
        <span className="inicio-toque">{pronto ? "Toque para pedir" : semConexao ? "Voltamos já" : "Abrindo…"}</span>
        <span className="inicio-ajuda">
          {!pronto && semConexao ? "Estamos sem conexão. Faça seu pedido no caixa." : "Monte o pedido aqui, pegue sua senha e pague no caixa"}
        </span>
      </span>
    </button>
  );
}
