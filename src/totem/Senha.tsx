import { useEffect } from "react";
import { DEMO } from "../dominio/pedido";
import { reais } from "../dominio/preco";
import type { Tema } from "../dominio/temas";
import { Varal } from "./Enfeites";

const SEGUNDOS = 25;

export function Senha({ tema, nome, senha, total, aoTerminar }: { tema: Tema; nome: string; senha: number; total: number; aoTerminar: () => void }) {
  useEffect(() => {
    const t = setTimeout(aoTerminar, SEGUNDOS * 1000);
    return () => clearTimeout(t);
  }, [aoTerminar]);
  return (
    <main className="senha">
      <Varal tema={tema} />
      <p className="senha-nome">{nome}, sua senha é</p>
      <p className="senha-numero" aria-live="assertive">{String(senha).padStart(3, "0")}</p>
      <h1>Agora é só ir até o caixa</h1>
      {DEMO && <p className="senha-demo">Demonstração: este pedido não foi enviado para a loja.</p>}
      <p className="senha-texto">Diga sua senha ou seu nome para pagar <strong>{reais(total)}</strong> e retirar o pedido.</p>
      <button className="botao claro" onClick={aoTerminar}><i style={{ animationDuration: `${SEGUNDOS}s` }} /><span>Terminar</span></button>
    </main>
  );
}
