import { ArrowLeft } from "lucide-react";
import { reais } from "../dominio/preco";
import { Teclado } from "./Teclado";

export function Nome({ nome, total, enviando, aoMudar, aoVoltar, aoConfirmar }: {
  nome: string; total: number; enviando: boolean; aoMudar: (n: string) => void; aoVoltar: () => void; aoConfirmar: () => void;
}) {
  const pronto = nome.trim().length >= 2;
  const teclar = (t: string) => {
    if (enviando || nome.length >= 30) return;
    if (t === " " && (!nome || nome.endsWith(" "))) return;
    // O teclado é todo maiúsculo, mas o caixa lê melhor "Maria Clara".
    aoMudar(nome + (!nome || nome.endsWith(" ") ? t : t.toLowerCase()));
  };
  return (
    <main className="passo">
      <header className="passo-topo">
        <button className="redondo" aria-label="Voltar para a sacola" disabled={enviando} onClick={aoVoltar}><ArrowLeft /></button>
        <h1>Quase lá</h1>
      </header>
      <div className="passo-corpo nome-corpo">
        <label className="nome-pergunta" id="nome-rotulo">Qual é o seu nome?</label>
        <p>O caixa vai chamar por ele.</p>
        <div className="nome-campo" role="textbox" aria-labelledby="nome-rotulo" aria-readonly="true">{nome}<i /></div>
        <Teclado acentos aoTeclar={teclar} aoApagar={() => !enviando && aoMudar(nome.slice(0, -1))} />
      </div>
      <footer className="passo-pe">
        <div className="total"><span>Total</span><strong>{reais(total)}</strong><em className="neutro">Você paga no caixa</em></div>
        <button className="botao" disabled={!pronto || enviando} onClick={aoConfirmar}>{enviando ? "Enviando seu pedido…" : "Confirmar pedido"}</button>
      </footer>
    </main>
  );
}
