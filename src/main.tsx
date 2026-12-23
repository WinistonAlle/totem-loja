import "@fontsource-variable/gabarito/index.css";
import { Component, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./base.css";
import { registrar } from "./lib/eventos";
import { watchServiceWorkerTakeover } from "./lib/recuperacao";
import { lazyRoute } from "./lib/rota";
import { mensagemDe } from "./lib/supabase";
import Totem from "./totem/Totem";

const Admin = lazyRoute(() => import("./admin/Admin"));

/** Se algo quebrar, o totem volta sozinho em vez de ficar numa tela morta. */
class Rede extends Component<{ children: ReactNode }, { caiu: boolean }> {
  state = { caiu: false };
  static getDerivedStateFromError() { return { caiu: true }; }
  componentDidCatch(erro: unknown) {
    void registrar("app_crash", "error", mensagemDe(erro));
    setTimeout(() => window.location.reload(), 4000);
  }
  render() {
    return this.state.caiu
      ? <p style={{ display: "grid", placeItems: "center", height: "100vh", margin: 0, fontSize: "2rem", textAlign: "center" }}>Só um instante, já voltamos.</p>
      : this.props.children;
  }
}

if (import.meta.env.PROD) watchServiceWorkerTakeover();

const noAdmin = window.location.pathname.startsWith("/admin");
createRoot(document.getElementById("root")!).render(
  <Rede>{noAdmin ? <Suspense fallback={null}><Admin /></Suspense> : <Totem />}</Rede>
);
