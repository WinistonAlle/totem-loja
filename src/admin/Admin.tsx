import { Activity, HelpCircle, Image, LogOut, Moon, Package, Palette, ReceiptText, Sun } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { mensagemDe, supabase } from "../lib/supabase";
import logo from "../imagens/logo.webp";
import { Aparencia } from "./Aparencia";
import { Avisos } from "./Avisos";
import { Pedidos } from "./Pedidos";
import { Produtos } from "./Produtos";
import { Saude } from "./Saude";
import { Tour } from "./Tour";
import "./admin.css";

const ABAS = [
  { id: "pedidos", nome: "Pedidos", Icone: ReceiptText, Tela: Pedidos },
  { id: "produtos", nome: "Produtos", Icone: Package, Tela: Produtos },
  { id: "avisos", nome: "Banners", Icone: Image, Tela: Avisos },
  { id: "aparencia", nome: "Temas", Icone: Palette, Tela: Aparencia },
  { id: "saude", nome: "Saúde", Icone: Activity, Tela: Saude },
] as const;

type Sessao = "carregando" | "fora" | "dentro";

export default function Admin() {
  const [sessao, setSessao] = useState<Sessao>("carregando");
  const [email, setEmail] = useState("");
  const [aba, setAba] = useState<(typeof ABAS)[number]["id"]>("pedidos");
  const [claro, setClaro] = useState(() => sessionStorage.getItem("admin-claro") === "1");
  const [tour, setTour] = useState(() => localStorage.getItem("admin-tour-visto") !== "1");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      // Só esconde a tela; quem protege os dados são as políticas do banco.
      setSessao(s?.user.app_metadata.role === "admin" ? "dentro" : "fora");
      setEmail(s?.user.email ?? "");
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const fecharTour = useCallback(() => { localStorage.setItem("admin-tour-visto", "1"); setTour(false); }, []);
  const irPara = useCallback((id: string) => setAba(id as typeof aba), []);
  const classe = `admin ${claro ? "claro" : ""}`;

  if (sessao === "carregando") return <div className={classe} />;
  if (sessao === "fora") return <div className={classe}><Entrar /></div>;

  const { Tela, nome } = ABAS.find((a) => a.id === aba)!;
  return (
    <div className={classe}>
      <aside className="menu">
        <img src={logo} alt="Gostinho Mineiro" />
        <nav aria-label="Seções">
          {ABAS.map(({ id, nome, Icone }) => (
            <button key={id} data-tour={id} aria-current={id === aba ? "page" : undefined} onClick={() => setAba(id)}><Icone />{nome}</button>
          ))}
        </nav>
        <div className="menu-pe">
          <button onClick={() => setTour(true)}><HelpCircle />Como usar</button>
          <button onClick={() => { sessionStorage.setItem("admin-claro", claro ? "0" : "1"); setClaro(!claro); }}>{claro ? <Moon /> : <Sun />}{claro ? "Tema escuro" : "Tema claro"}</button>
          <button onClick={() => supabase.auth.signOut()}><LogOut />Sair</button>
          <small>{email}</small>
        </div>
      </aside>
      <main><h1>{nome}</h1><Tela /></main>
      {tour && <Tour aoIr={irPara} aoFechar={fecharTour} />}
    </div>
  );
}

function Entrar() {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true);
    setErro("");
    const { data, error } = await supabase.auth.signInWithPassword({ email: String(f.get("email")).trim(), password: String(f.get("senha")) });
    setOcupado(false);
    if (error) setErro(/invalid/i.test(mensagemDe(error)) ? "E-mail ou senha não conferem." : `Não foi possível entrar: ${mensagemDe(error)}`);
    else if (data.user.app_metadata.role !== "admin") {
      await supabase.auth.signOut();
      setErro("Este usuário não administra o totem.");
    }
  }

  return (
    <form className="entrar" onSubmit={entrar}>
      <img src={logo} alt="Gostinho Mineiro" />
      <h1>Administração do totem</h1>
      <label>E-mail<input name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label>Senha<input name="senha" type="password" autoComplete="current-password" required /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="principal" disabled={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
      <a href="/">Voltar ao totem</a>
    </form>
  );
}
