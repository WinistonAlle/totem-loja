import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { atualizarEstoque, carregarCatalogo, type Catalogo } from "../dominio/catalogo";
import type { Familia, Opcao } from "../dominio/familias";
import { fotoLeve } from "../dominio/foto";
import { DEMO, enviarPedido } from "../dominio/pedido";
import { ehPote } from "../dominio/promocao";
import { ajustarAoCatalogo, definirQuantidade, faltaPote, faltas, linhasDaSacola, somar, type Sacola } from "../dominio/sacola";
import { temaAtual, variaveis } from "../dominio/temas";
import { mensagemDe } from "../lib/supabase";
import { registrar } from "../lib/eventos";
import { ligarArrasto } from "./arrastar";
import { Escolha, type Modo } from "./Atacado";
import { Cardapio } from "./Cardapio";
import { Festa } from "./Festa";
import { Inatividade } from "./Inatividade";
import { Inicio } from "./Inicio";
import { LeveOutro } from "./LeveOutro";
import { Nome } from "./Nome";
import { Produto } from "./Produto";
import { Revisao } from "./Revisao";
import { Senha } from "./Senha";
import "./totem.css";

type Tela = "inicio" | "escolha" | "cardapio" | "sacola" | "nome" | "senha";

/** Só na demonstração: /?tema=junina mostra qualquer época. */
const TEMA_DA_DEMO = DEMO ? new URLSearchParams(location.search).get("tema") : null;

const RECARREGAR_CATALOGO_MS = 2 * 60_000;

export default function Totem() {
  const [tela, setTela] = useState<Tela>("inicio");
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [semConexao, setSemConexao] = useState(false);
  const [modo, setModo] = useState<Modo>("varejo");
  const [sacola, setSacola] = useState<Sacola>({});
  const [aberta, setAberta] = useState<Familia | null>(null);
  const [nome, setNome] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [recado, setRecado] = useState<{ titulo: string; texto: string } | null>(null);
  const [recibo, setRecibo] = useState<{ senha: number; total: number } | null>(null);
  // Uma festa por pedido: tirar e pôr o mesmo pacote não repete.
  const [festa, setFesta] = useState<"antes" | "agora" | "depois">("antes");
  const requestId = useRef(crypto.randomUUID());
  const enviandoRef = useRef(false);

  useEffect(ligarArrasto, []);

  const recarregar = useCallback(async () => {
    try {
      const novo = await carregarCatalogo();
      setCatalogo(novo);
      setSemConexao(false);
      return novo;
    } catch (e) {
      setSemConexao(true);
      void registrar("catalog_load_failure", "error", mensagemDe(e));
      return null;
    }
  }, []);

  useEffect(() => {
    void registrar("app_boot", "info", "Totem iniciado.");
    void recarregar();
  }, [recarregar]);

  // Atualiza só na tela de início (ou quando ainda não carregou): trocar preço
  // no meio da escolha confunde, e o banco confere tudo na confirmação.
  useEffect(() => {
    if (tela !== "inicio" && catalogo) return;
    const t = setInterval(recarregar, catalogo && !semConexao ? RECARREGAR_CATALOGO_MS : 10_000);
    return () => clearInterval(t);
  }, [tela, catalogo, semConexao, recarregar]);

  // Baixa as fotos enquanto a tela de início espera: o cardápio abre já pronto.
  const fotos = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    for (const url of [...(catalogo?.avisos ?? []).map((a) => a.image_url), ...(catalogo?.familias ?? []).map((f) => fotoLeve(f.foto))]) {
      if (!url || fotos.current.has(url)) continue;
      const img = new Image();
      img.src = url;
      fotos.current.set(url, img);
    }
  }, [catalogo]);

  const familias = useMemo(() => catalogo?.familias ?? [], [catalogo]);
  // Recalcula quando o cardápio recarrega na tela de início: à meia-noite o tema vira sozinho.
  const tema = useMemo(() => temaAtual(TEMA_DA_DEMO ?? catalogo?.config.tema ?? "auto"), [catalogo]);
  const leveOutro = catalogo?.config.leveOutro ?? true;
  const potes = useMemo(() => (leveOutro ? familias.filter((f) => f.opcoes.every((o) => ehPote(o.produto))) : []), [familias, leveOutro]);
  const falta = potes.length > 0 && faltaPote(linhasDaSacola(sacola, familias));
  const linhas = useMemo(() => linhasDaSacola(sacola, familias, leveOutro), [sacola, familias, leveOutro]);
  const soma = useMemo(() => somar(linhas), [linhas]);

  useEffect(() => { if (soma.atacado) setFesta((f) => (f === "antes" ? "agora" : f)); }, [soma.atacado]);
  const acabarFesta = useCallback(() => setFesta("depois"), []);

  // Outro conteúdo é outro pedido; o mesmo conteúdo reenviado não duplica.
  useEffect(() => { requestId.current = crypto.randomUUID(); }, [sacola, nome]);

  const mudar = useCallback((opcao: Opcao, quantidade: number) => {
    setSacola((s) => definirQuantidade(s, opcao, quantidade));
  }, []);

  const recomecar = useCallback(() => {
    if (enviandoRef.current) return;
    setTela("inicio");
    setSacola({});
    setNome("");
    setAberta(null);
    setRecado(null);
    setRecibo(null);
    setFesta("antes");
    void recarregar();
  }, [recarregar]);

  // Ao abrir a sacola, confere se ainda tem tudo: melhor avisar aqui do que na hora de confirmar.
  const sacolaRef = useRef(sacola);
  sacolaRef.current = sacola;
  const conferir = useRef<() => Promise<void>>(async () => {});
  conferir.current = async () => {
    if (!catalogo || !linhas.length) return;
    const novo = await atualizarEstoque(catalogo).catch(() => null);
    if (!novo) return;
    // A pessoa pode ter mexido (ou desistido) enquanto a resposta vinha.
    if (enviandoRef.current || !Object.keys(sacolaRef.current).length) return;
    setCatalogo(novo);
    const nova = ajustarAoCatalogo(sacolaRef.current, novo.familias);
    const mudou = faltas(sacolaRef.current, nova, familias);
    if (!mudou.length) return;
    setSacola(nova);
    setRecado({ titulo: "O estoque mudou agora", texto: `${mudou.join(" ")} Confira sua sacola.` });
  };
  useEffect(() => { if (tela === "sacola") void conferir.current(); }, [tela]);

  async function confirmar() {
    if (enviandoRef.current || !linhas.length) return;
    enviandoRef.current = true;
    setEnviando(true);
    try {
      const r = await enviarPedido(requestId.current, nome.trim(), linhas);
      if (r.tipo === "ok") {
        setRecibo({ senha: r.senha, total: r.total });
        setTela("senha");
        return;
      }
      if (r.tipo === "falha") {
        setRecado({ titulo: "Não conseguimos enviar o pedido", texto: "Sua sacola está guardada. Toque em confirmar de novo ou chame alguém da loja." });
        return;
      }
      const novo = await recarregar();
      let nova = ajustarAoCatalogo(sacola, novo?.familias ?? familias);
      // O cardápio não recarregou: tira o que o banco recusou, para não travar no mesmo erro.
      if (r.tipo === "sem-estoque" && !faltas(sacola, nova, familias).length) {
        nova = Object.fromEntries(Object.entries(nova).filter(([id]) => !r.ids.includes(id)));
      }
      const mudou = faltas(sacola, nova, familias);
      setSacola(nova);
      setRecado(
        r.tipo === "preco-mudou"
          ? { titulo: "Um preço acabou de mudar", texto: "Atualizamos sua sacola. Confira o total e confirme de novo." }
          : { titulo: "O estoque mudou agora", texto: `${mudou.join(" ") || "Um dos itens acabou."} Confira e confirme de novo.` }
      );
      setTela("sacola");
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  return (
    <div className="totem" data-tela={tela} data-tema={tema.id} style={variaveis(tema) as CSSProperties} onContextMenu={(e) => e.preventDefault()}>
      {tela === "inicio" && (
        <Inicio tema={tema} pronto={!!catalogo} semConexao={semConexao} aoComecar={() => { setSacola({}); setTela("escolha"); }} />
      )}
      {tela === "escolha" && <Escolha tema={tema} aoVoltar={recomecar} aoEscolher={(m) => { setModo(m); setTela("cardapio"); }} />}
      {tela === "cardapio" && catalogo && (
        <Cardapio
          tema={tema} catalogo={catalogo} potes={potes} sacola={sacola} soma={soma} modo={modo}
          aoTrocarModo={() => setModo((m) => (m === "atacado" ? "varejo" : "atacado"))}
          aoAbrir={setAberta} aoMudar={mudar} aoVerSacola={() => setTela("sacola")} aoCancelar={recomecar}
        />
      )}
      {tela === "sacola" && (
        <Revisao
          linhas={linhas} soma={soma} modo={modo} familias={familias} potes={potes} falta={falta} aoMudar={mudar} aoAbrir={setAberta}
          aoVoltar={() => setTela("cardapio")} aoContinuar={() => setTela("nome")}
        />
      )}
      {tela === "nome" && (
        <Nome nome={nome} total={soma.total} enviando={enviando} aoMudar={setNome} aoVoltar={() => setTela("sacola")} aoConfirmar={confirmar} />
      )}
      {tela === "senha" && recibo && <Senha tema={tema} nome={nome.trim()} senha={recibo.senha} total={recibo.total} aoTerminar={recomecar} />}

      {aberta && potes.includes(aberta) && (
        <LeveOutro
          potes={potes} inicial={aberta} familias={familias} sacola={sacola} falta={falta}
          aoFechar={() => setAberta(null)} aoLevar={(s) => { setSacola(s); setAberta(null); }}
        />
      )}
      {aberta && !potes.includes(aberta) && (
        <Produto
          key={aberta.id} familia={aberta} sacola={sacola} soma={soma}
          aoFechar={() => setAberta(null)}
          aoAdicionar={(opcao, quantidade) => { mudar(opcao, (sacola[opcao.produto.id] ?? 0) + quantidade); setAberta(null); }}
        />
      )}
      {festa === "agora" && <Festa tema={tema} economia={soma.economia} aoFim={acabarFesta} />}
      {recado && (
        <div className="veu centro" role="alertdialog" aria-modal="true" aria-labelledby="recado-titulo">
          <div className="caixa">
            <h2 id="recado-titulo">{recado.titulo}</h2>
            <p>{recado.texto}</p>
            <button className="botao" autoFocus onClick={() => setRecado(null)}>Entendi</button>
          </div>
        </div>
      )}
      {tela !== "inicio" && tela !== "senha" && !enviando && <Inatividade aoSair={recomecar} />}
    </div>
  );
}
