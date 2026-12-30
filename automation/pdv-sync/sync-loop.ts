/**
 * Laço de sincronização totem↔PDV — roda em loop, chamando
 * pushPendingOrders e reconcilePaidOrders a cada PDV_SYNC_INTERVAL_MS.
 * Pensado para rodar como processo pm2 de longa duração
 * (totem-pdv-sync), substitui automation/cigam-sync-service.ts
 * (totem-loja-cigam): o totem não fala mais direto com o CIGAM, quem
 * faz isso agora é o PDV.
 */
import "dotenv/config";

import { createClient } from "@supabase/supabase-js";
import { pushPendingOrders } from "./push-to-pdv";
import { reconcilePaidOrders } from "./pull-from-pdv";
import { CigamClient } from "../cigam/client";
import { EstoqueDoTotem } from "../estoque/sync-estoque";
import { sincronizarPrecos } from "../estoque/sync-precos";
import { rodarVigia } from "./vigia";

// O cliente sai do totem e chega ao caixa em segundos: o pedido precisa chegar
// antes dele. Eram 60 s até 23/12/2026.
const INTERVAL_MS = Number(process.env.PDV_SYNC_INTERVAL_MS ?? 5000);
const FECHAMENTO_INTERVAL_MS = 60_000;
const ESTOQUE_INTERVAL_MS = Number(process.env.ESTOQUE_SYNC_INTERVAL_MS ?? 5 * 60_000);

const totemSupabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const pdvSupabase = createClient(process.env.PDV_SUPABASE_URL!, process.env.PDV_SUPABASE_SERVICE_ROLE_KEY!);

let cicloRodando = false;
let ultimoFechamento = 0;
async function ciclo() {
  if (cicloRodando) return;
  cicloRodando = true;
  try {
    const push = await pushPendingOrders(totemSupabase, pdvSupabase);
    let pull = { fechados: 0, erros: 0 };
    if (Date.now() - ultimoFechamento >= FECHAMENTO_INTERVAL_MS) {
      ultimoFechamento = Date.now();
      pull = await reconcilePaidOrders(totemSupabase, pdvSupabase);
    }
    if (push.enviados || push.erros || pull.fechados || pull.erros) {
      console.log(
        `[pdv-sync] enviados=${push.enviados} erros_envio=${push.erros} fechados=${pull.fechados} erros_fechamento=${pull.erros}`
      );
    }
  } catch (err) {
    console.error("[pdv-sync] falha no ciclo:", err);
  } finally {
    cicloRodando = false;
  }
}

// Estoque do CIGAM para o catálogo (ver automation/estoque/sync-estoque.ts).
// Sessão própria (TOTEM.GM), então não disputa sessão com o PDV. Uma leitura
// de ~177 materiais, um por vez, leva perto de um minuto: a trava impede que
// um ciclo lento encavale no próximo.
const cigam = new CigamClient();
const estoque = new EstoqueDoTotem(totemSupabase, pdvSupabase, cigam);
let estoqueRodando = false;
async function cicloEstoque() {
  if (estoqueRodando) return;
  estoqueRodando = true;
  const inicio = Date.now();
  try {
    const r = await estoque.ler();
    console.log(
      `[estoque] lidos=${r.lidos} falhas=${r.falhas} sem_estoque=${r.semEstoque} em ${Math.round((Date.now() - inicio) / 1000)}s`
    );
    await estoque.publicar();
    ultimoEstoqueOk = new Date();
    const p = await sincronizarPrecos(totemSupabase, cigam);
    if (p.atualizados) console.log(`[preco] ${p.atualizados} produto(s) com preço atualizado do CIGAM`);
  } catch (err) {
    console.error("[estoque] falha no ciclo:", err instanceof Error ? err.message : err);
  } finally {
    estoqueRodando = false;
  }
}

// Venda do caixa sai do totem em segundos, sem esperar a próxima leitura do CIGAM.
const VENDAS_INTERVAL_MS = 15_000;
async function cicloVendas() {
  try {
    await estoque.publicar();
  } catch (err) {
    console.error("[estoque] falha ao descontar as vendas do caixa:", err instanceof Error ? err.message : err);
  }
}

let ultimoEstoqueOk: Date | null = null;
const VIGIA_INTERVAL_MS = Number(process.env.VIGIA_INTERVAL_MS ?? 10 * 60_000);
async function cicloVigia() {
  try {
    await rodarVigia(totemSupabase, pdvSupabase, ultimoEstoqueOk);
  } catch (err) {
    console.error("[vigia] falha:", err instanceof Error ? err.message : err);
  }
}

console.log(`🧩 sync totem↔PDV rodando — intervalo de ${INTERVAL_MS}ms; estoque a cada ${ESTOQUE_INTERVAL_MS}ms`);
ciclo();
setInterval(ciclo, INTERVAL_MS);
cicloEstoque();
setInterval(cicloEstoque, ESTOQUE_INTERVAL_MS);
setInterval(cicloVendas, VENDAS_INTERVAL_MS);
setTimeout(cicloVigia, 2 * 60_000);
setInterval(cicloVigia, VIGIA_INTERVAL_MS);
