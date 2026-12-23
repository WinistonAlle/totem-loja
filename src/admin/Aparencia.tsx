import { useCallback, useState } from "react";
import { CONFIG_PADRAO, type Config } from "../dominio/catalogo";
import { calendario, hojeEmBrasilia, proximas, TEMAS, temaDoDia, variaveis, type Epoca } from "../dominio/temas";
import { mensagemDe, supabase } from "../lib/supabase";
import { Varal } from "../totem/Enfeites";
import { useCarga } from "./uso";

async function buscar(): Promise<Config> {
  const { data, error } = await supabase.from("totem_config").select("tema, leve_outro").limit(1);
  if (error) throw error;
  return data[0] ? { tema: data[0].tema, leveOutro: data[0].leve_outro } : CONFIG_PADRAO;
}

const curta = (n: number) => new Date(n).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const nomeDe = (id: string) => TEMAS.find((t) => t.id === id)?.nome ?? id;

export function Aparencia() {
  const { dados, erro, recarregar } = useCarga(useCallback(buscar, []));
  const [falha, setFalha] = useState("");
  const hoje = hojeEmBrasilia();
  const ano = new Date(hoje).getUTCFullYear();
  const datas = (id: string): Epoca | undefined => {
    const todas = [...calendario(ano), ...calendario(ano + 1)], i = todas.findIndex((e) => e.tema === id && e.fim >= hoje);
    // O Ano Novo atravessa a virada: são dois pedaços seguidos da mesma época.
    return todas[i] && todas[i + 1]?.tema === id ? { ...todas[i], fim: todas[i + 1].fim } : todas[i];
  };

  async function salvar(campos: { tema?: string; leve_outro?: boolean }) {
    const { error } = await supabase.from("totem_config").update(campos).eq("id", 1);
    setFalha(error ? `Não foi possível salvar: ${mensagemDe(error)}` : "");
    void recarregar();
  }

  if (!dados) return erro ? <p className="erro" role="alert">{erro}</p> : <p className="vazio-admin">Carregando…</p>;
  const auto = !TEMAS.some((t) => t.id === dados.tema);
  return (
    <>
      {(erro || falha) && <p className="erro" role="alert">{erro || falha}</p>}
      <section className="ajuste">
        <div>
          <h2>Trocar de tema sozinho</h2>
          <p>{auto ? `Hoje: ${temaDoDia(hoje).nome}. Depois: ${proximas(hoje, 3).map((e) => `${nomeDe(e.tema)} em ${curta(e.inicio)}`).join(", ")}.` : `Desligado: o totem fica em ${nomeDe(dados.tema)} até você mudar.`}</p>
        </div>
        <button className={auto ? "" : "principal"} disabled={auto} onClick={() => salvar({ tema: "auto" })}>{auto ? "Ligado" : "Voltar ao automático"}</button>
      </section>
      <ul className="temas">
        {TEMAS.map((t) => {
          const e = datas(t.id), usado = dados.tema === t.id;
          return (
            <li key={t.id}>
              <button aria-pressed={usado} onClick={() => salvar({ tema: usado ? "auto" : t.id })}>
                <span className="tema-amostra" style={variaveis(t)}><Varal tema={t} /><b>{t.titulo[0] ? t.titulo.join(" ") : "Pão de queijo"}</b><i /></span>
                <strong>{t.nome}</strong>
                <small>{usado ? "Fixo no totem agora" : e ? `${curta(e.inicio)} a ${curta(e.fim)}` : "No resto do ano"}</small>
              </button>
            </li>
          );
        })}
      </ul>
      <section className="ajuste">
        <div>
          <h2>Compre 1, leve outro</h2>
          <p>{dados.leveOutro ? "Ligado. A cada dois potes de alho em creme, um sai de graça e vai para o caixa como brinde." : "Desligado. Os potes de alho em creme são cobrados normalmente."} Ao ligar ou desligar, esconda ou mostre também o banner da promoção.</p>
        </div>
        <button onClick={() => salvar({ leve_outro: !dados.leveOutro })}>{dados.leveOutro ? "Desligar promoção" : "Ligar promoção"}</button>
      </section>
    </>
  );
}
