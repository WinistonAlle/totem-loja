import { Pointer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Tema } from "../dominio/temas";
import biscoito from "../imagens/inicio-biscoito.webp";
import coxinha from "../imagens/inicio-coxinha.webp";
import paoDeQueijo from "../imagens/inicio-pao-de-queijo.webp";
import paoFrances from "../imagens/inicio-pao-frances.webp";
import logo from "../imagens/logo.webp";
import { Ar, Varal } from "./Enfeites";

const IMAGENS = { pao: paoDeQueijo, coxinha, biscoito, frances: paoFrances };
const PRODUTOS = [
  { titulo: ["Pão de", "queijo"], imagem: paoDeQueijo },
  { titulo: ["Coxinha", "de festa"], imagem: coxinha },
  { titulo: ["Biscoito", "de queijo"], imagem: biscoito },
  { titulo: ["Pão", "francês"], imagem: paoFrances },
];

export function Inicio({ tema, pronto, semConexao, aoComecar }: { tema: Tema; pronto: boolean; semConexao: boolean; aoComecar: () => void }) {
  // Na época, a primeira cena é a dela; as outras seguem vendendo.
  const cenas = useMemo(() => {
    if (!tema.titulo[0]) return PRODUTOS;
    const imagem = IMAGENS[tema.imagem];
    return [{ titulo: tema.titulo as string[], imagem }, ...PRODUTOS.filter((c) => c.imagem !== imagem)];
  }, [tema]);
  const [cena, setCena] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setCena((c) => (c + 1) % cenas.length), 6000);
    return () => clearInterval(t);
  }, [cenas]);
  const anterior = (cena + cenas.length - 1) % cenas.length;
  let letra = 0;

  return (
    <button className="inicio" onClick={aoComecar} disabled={!pronto} aria-label="Começar meu pedido">
      <span className="inicio-titulo" key={cena} aria-hidden="true">
        {(cenas[cena] ?? cenas[0]).titulo.map((linha) => (
          <span key={linha}>{[...linha].map((l, i) => <i key={i} style={{ animationDelay: `${letra++ * 28}ms` }}>{l}</i>)}</span>
        ))}
      </span>
      <span className="inicio-palco">
        {cenas.map((c, i) => <img key={c.imagem} src={c.imagem} alt="" className={i === cena ? "atual" : i === anterior ? "anterior" : ""} />)}
      </span>
      <Varal tema={tema} />
      <Ar tema={tema} />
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
