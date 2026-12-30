-- 23/12/2026: fecha o banco do totem e troca a criação de pedido.
--
-- Antes, a chave pública do site podia criar, alterar e apagar produto, preço,
-- pedido e aviso (as políticas "local all ..." de desenvolvimento foram para a
-- produção). Agora:
--   * quem está no totem só LÊ o catálogo, registra evento e cria pedido pela
--     função criar_pedido_totem;
--   * quem administra entra com e-mail e senha (Supabase Auth) e precisa ter
--     app_metadata.role = 'admin', que só a service role consegue gravar;
--   * o totem-pdv-sync usa a service role e não é afetado.
--
-- Pode rodar mais de uma vez. Projeto: jsltcdtwdeemwchfyylk.

begin;

-- 1. Colunas novas do pedido ------------------------------------------------
alter table public.orders
  add column if not exists senha integer,
  add column if not exists request_id uuid;

create unique index if not exists orders_request_id_uidx
  on public.orders (request_id) where request_id is not null;

alter table public.orders add column if not exists atacado boolean not null default false;
comment on column public.orders.atacado is
  'Pedido chegou à meta de atacado: vai para o PDV com a tabela de atacado.';

alter table public.order_items add column if not exists brinde boolean not null default false;
comment on column public.order_items.brinde is
  'Compre 1, leve outro: tem preço (vai na bonificação do CIGAM), mas o cliente não paga.';

-- Escolhas da loja: tema da tela e promoção dos potes. Uma linha só.
create table if not exists public.totem_config (
  id smallint primary key default 1 check (id = 1),
  tema text not null default 'auto' check (tema ~ '^[a-z]{1,20}$'),
  leve_outro boolean not null default true
);
insert into public.totem_config (id) values (1) on conflict do nothing;

-- O total do pedido é o que o cliente paga: brinde fica de fora.
create or replace function public.refresh_order_totals(p_order_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.orders o
     set total_items = t.itens, total_cents = t.centavos, total_value = t.centavos::numeric / 100,
         updated_at = timezone('utc', now())
    from (
      select coalesce(sum(i.quantity), 0)::integer as itens,
             coalesce(sum(round(i.quantity * i.unit_price_cents)) filter (where not i.brinde), 0)::integer as centavos
        from public.order_items i where i.order_id = p_order_id
    ) t
   where o.id = p_order_id;
end;
$$;

comment on column public.orders.senha is
  'Senha do dia (1 a 999) que o cliente vê no totem e o caixa chama.';
comment on column public.orders.request_id is
  'Gerado pelo totem por tentativa de pedido: reenviar o mesmo não duplica.';

-- 2. Quem é administrador ---------------------------------------------------
create or replace function public.eh_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

-- 3. Políticas: apaga todas as antigas e cria só as necessárias --------------
do $$
declare
  t record;
  p record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
  for p in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;

grant select on public.products, public.categories, public.weight, public.notices, public.totem_config to anon, authenticated;
grant update on public.totem_config to authenticated;
grant insert on public.app_events to anon, authenticated;
grant insert, update, delete on public.products, public.categories, public.weight, public.notices to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items, public.app_events to authenticated;

create policy "catalogo: todos leem" on public.products for select to anon, authenticated using (true);
create policy "categorias: todos leem" on public.categories for select to anon, authenticated using (true);
create policy "pesos: todos leem" on public.weight for select to anon, authenticated using (true);
create policy "avisos: publicados" on public.notices for select to anon, authenticated
  using (is_published or (select public.eh_admin()));

create policy "config: todos leem" on public.totem_config for select to anon, authenticated using (true);
create policy "config: admin altera" on public.totem_config for update to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));

create policy "catalogo: admin" on public.products for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "categorias: admin" on public.categories for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "pesos: admin" on public.weight for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "avisos: admin" on public.notices for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));

create policy "pedidos: admin le" on public.orders for select to authenticated
  using ((select public.eh_admin()));
create policy "pedidos: admin altera" on public.orders for update to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "itens: admin le" on public.order_items for select to authenticated
  using ((select public.eh_admin()));

create policy "eventos: totem registra" on public.app_events for insert to anon, authenticated
  with check (
    source = 'totem'
    and length(event_name) <= 60
    and length(message) <= 500
    and (payload is null or pg_column_size(payload) <= 4096)
  );
create policy "eventos: admin le" on public.app_events for select to authenticated
  using ((select public.eh_admin()));

-- 4. Fotos: qualquer um vê pela URL pública, só admin envia -------------------
do $$
declare p record;
begin
  for p in
    select policyname from pg_policies
     where schemaname = 'storage' and tablename = 'objects'
       and (coalesce(qual, '') || coalesce(with_check, '') ~ 'product-images|notices'
            or coalesce(qual, 'true') = 'true' and coalesce(with_check, 'true') = 'true')
  loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

create policy "fotos do totem: admin" on storage.objects for all to authenticated
  using (bucket_id in ('product-images', 'notices') and (select public.eh_admin()))
  with check (bucket_id in ('product-images', 'notices') and (select public.eh_admin()));

-- 5. O que ainda dá para vender ----------------------------------------------
-- estoque_cigam já chega descontado do que está reservado no CIGAM e do que o
-- caixa vendeu (automation/estoque/sync-estoque.ts). Aqui sai também o que está
-- em pedido do totem: sem pagar, segura por 30 minutos; pago, mais um minuto,
-- até a venda do caixa entrar na conta. Mesma unidade do CIGAM (kg ou pacote).
create or replace function public.estoque_livre()
returns table (product_id uuid, livre numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(p.estoque_cigam, 0) - coalesce(sum(i.quantity), 0) * u.por_pacote
    from public.products p
    left join public.weight w on w.product_id = p.id
    cross join lateral (select coalesce(w.weight, p.weight, 0) as peso) c
    cross join lateral (select case when upper(btrim(p.cigam_unit)) = 'KG' and c.peso > 0 then c.peso else 1 end as por_pacote) u
    left join (public.order_items i join public.orders o on o.id = i.order_id
                and coalesce(o.status, '') <> 'cancelado'
                and ((o.paid_at is null and o.created_at > now() - interval '30 minutes') or o.paid_at > now() - interval '1 minute')
              ) on i.product_id = p.id
   where p.active and p.in_stock
   group by p.id, p.estoque_cigam, u.por_pacote;
$$;

-- 6. Criar pedido -----------------------------------------------------------
-- SECURITY DEFINER de propósito: o público não tem acesso a orders, e esta é a
-- única porta. O preço sai sempre do banco, com a MESMA regra do totem
-- (src/dominio/preco.ts). p_total_cents é o que o cliente viu na tela.
create or replace function public.criar_pedido_totem(
  p_request_id uuid,
  p_nome text,
  p_total_cents integer,
  p_itens jsonb
)
returns table (senha integer, total_cents integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := left(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')), 40);
  v_id uuid;
  v_senha integer;
  v_total integer;
  v_qtd integer;
  v_faltando jsonb;
  v_atacado boolean;
  v_hoje timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  if p_request_id is null then raise exception 'PEDIDO_INVALIDO'; end if;
  if v_nome = '' then raise exception 'NOME_VAZIO'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then raise exception 'PEDIDO_INVALIDO'; end if;
  v_qtd := jsonb_array_length(p_itens);
  if v_qtd < 1 or v_qtd > 100 then raise exception 'PEDIDO_INVALIDO'; end if;

  -- Um pedido por vez: protege a senha do dia e o reenvio simultâneo.
  perform pg_advisory_xact_lock(20261223);

  -- Reenvio da mesma tentativa (a resposta se perdeu): devolve o que já existe.
  return query
    select o.senha, o.total_cents from public.orders o where o.request_id = p_request_id;
  if found then return; end if;

  -- A função é pública. Um totem de verdade nunca chega perto disto.
  if (select count(*) from public.orders o where o.created_at > now() - interval '5 minutes') >= 30 then
    raise exception 'MUITOS_PEDIDOS';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_itens) as i(product_id uuid, quantity integer)
     where i.product_id is null or i.quantity is null or i.quantity < 1 or i.quantity > 999
  ) or (
    select count(distinct i.product_id) from jsonb_to_recordset(p_itens) as i(product_id uuid)
  ) <> v_qtd then
    raise exception 'PEDIDO_INVALIDO';
  end if;

  select jsonb_agg(i.product_id) into v_faltando
    from jsonb_to_recordset(p_itens) as i(product_id uuid, quantity integer)
    left join public.products p on p.id = i.product_id
    left join public.weight w on w.product_id = p.id
    left join public.estoque_livre() e on e.product_id = i.product_id
   where e.livre is null or e.livre + 0.000001 < i.quantity * case
     when upper(btrim(p.cigam_unit)) = 'KG' and coalesce(w.weight, p.weight, 0) > 0 then coalesce(w.weight, p.weight) else 1 end;
  if v_faltando is not null then
    raise exception 'SEM_ESTOQUE' using detail = v_faltando::text;
  end if;

  select coalesce((
    select o.senha from public.orders o
     where o.created_at >= v_hoje and o.senha is not null
     order by o.created_at desc, o.senha desc limit 1
  ), 0) % 999 + 1 into v_senha;

  -- Atacado é do pedido inteiro: 10 kg ou R$ 300 em preço de varejo (sem os
  -- brindes), o que vier primeiro. Só pacotes de 50: 20 pacotes, o valor não
  -- conta. Pacote de 50 conta 500 g e o de 10 grandes, 2 kg. Igual a
  -- src/dominio/preco.ts.
  with itens as (
    select p.id, p.name, i.quantity, p.name ~* '\m50 ?un' as de50, c.peso,
           round(p.price_cpf_varejo * case when p.is_package or c.peso <= 1 then 1 else c.peso end * 100)::integer as preco
      from jsonb_to_recordset(p_itens) as i(product_id uuid, quantity integer)
      join public.products p on p.id = i.product_id
      left join public.weight w on w.product_id = p.id
      cross join lateral (select coalesce(w.weight, p.weight, 0) as peso) c
  ), potes as (
    select t.preco, row_number() over (order by t.preco desc, t.id) as n, count(*) over () as todos
      from itens t cross join generate_series(1, t.quantity)
     where t.name ~* '\mOMG Pote\M' and (select c.leve_outro from public.totem_config c)
  )
  select coalesce(sum(t.quantity * case when t.de50 then 500 when t.name ~* '\m10 ?un' then 2000 else round(t.peso * 1000) end), 0) >= 10000
      or (not bool_and(t.de50)
          and sum(t.quantity * t.preco) - coalesce((select sum(x.preco) from potes x where x.n <= x.todos / 2), 0) >= 30000)
    into v_atacado
    from itens t;

  insert into public.orders (
    atacado, request_id, senha, customer_document, customer_name, payment_method, status, erp_status, created_at
  ) values (
    v_atacado, p_request_id, v_senha, 'TOTEM-CONSUMIDOR', v_nome, 'attendant', 'aguardando_atendimento', 'PENDING', clock_timestamp()
  ) returning id into v_id;

  -- Compre 1, leve outro: a cada dois potes, misturando sabores, o mais caro do
  -- par sai de graça. Igual a src/dominio/promocao.ts.
  with itens as (
    select p.id, p.old_id, p.name, i.quantity,
           round((case when v_atacado and p.price_cpf_atacado > 0 then least(p.price_cpf_atacado, p.price_cpf_varejo) else p.price_cpf_varejo end)
                 * case when p.is_package or c.peso <= 1 then 1 else c.peso end * 100)::integer as preco
      from jsonb_to_recordset(p_itens) as i(product_id uuid, quantity integer)
      join public.products p on p.id = i.product_id
      left join public.weight w on w.product_id = p.id
      cross join lateral (select coalesce(w.weight, p.weight, 0) as peso) c
  ), potes as (
    select t.id, row_number() over (order by t.preco desc, t.id) as n, count(*) over () as todos
      from itens t cross join generate_series(1, t.quantity)
     where t.name ~* '\mOMG Pote\M' and (select c.leve_outro from public.totem_config c)
  ), gratis as (
    select id, count(*)::integer as quantos from potes where n <= todos / 2 group by id
  )
  insert into public.order_items (order_id, product_id, product_old_id, product_name, quantity, unit_price_cents, brinde)
  select v_id, t.id, t.old_id::text, t.name, l.quantidade, t.preco, l.brinde
    from itens t
    left join gratis g on g.id = t.id
    cross join lateral (values (false, t.quantity - coalesce(g.quantos, 0)), (true, coalesce(g.quantos, 0))) as l(brinde, quantidade)
   where l.quantidade > 0;
  if (select count(distinct oi.product_id) from public.order_items oi where oi.order_id = v_id) <> v_qtd then raise exception 'PEDIDO_INVALIDO'; end if;

  if exists (select 1 from public.order_items oi where oi.order_id = v_id and oi.unit_price_cents <= 0) then
    raise exception 'SEM_PRECO';
  end if;

  perform public.refresh_order_totals(v_id);
  select o.total_cents into v_total from public.orders o where o.id = v_id;
  if v_total is distinct from p_total_cents then raise exception 'PRECO_MUDOU'; end if;
  update public.orders o set pay_on_pickup_cents = v_total where o.id = v_id;

  return query select v_senha, v_total;
end;
$$;

-- 7. Funções: nada é público além do necessário ------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.eh_admin() to anon, authenticated;
grant execute on function public.estoque_livre() to anon, authenticated;
grant execute on function public.criar_pedido_totem(uuid, text, integer, jsonb) to anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';
