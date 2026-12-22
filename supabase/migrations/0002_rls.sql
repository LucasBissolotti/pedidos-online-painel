-- Regras de acesso: primeiro os privilégios (o que cada papel pode tentar),
-- depois a RLS (em quais linhas).

create schema if not exists private;

-- O Supabase concede tudo a anon e authenticated por padrão. Começamos do zero.
revoke all on all tables in schema public from anon, authenticated;

-- security definer para consultar shop_members sem recursão de políticas.
create function private.has_role(p_shop_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members m
    where m.shop_id = p_shop_id
      and m.user_id = auth.uid()
      and m.role = any (p_roles)
  );
$$;

revoke all on function private.has_role(uuid, text[]) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_role(uuid, text[]) to authenticated;

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.option_groups enable row level security;
alter table public.options enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.opening_hours enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Catálogo: leitura para visitantes, sempre só do que está ativo.
grant select on public.shops, public.categories, public.products, public.option_groups,
  public.options, public.delivery_zones, public.opening_hours to anon, authenticated;

create policy "vitrine lê lojas" on public.shops
  for select to anon, authenticated using (true);

create policy "vitrine lê categorias" on public.categories
  for select to anon, authenticated using (true);

create policy "vitrine lê produtos ativos" on public.products
  for select to anon, authenticated using (active);

create policy "equipe lê todos os produtos da loja" on public.products
  for select to authenticated
  using (private.has_role(shop_id, array['owner', 'staff']));

-- A subconsulta passa pela RLS de products: opção de produto pausado não aparece.
create policy "vitrine lê grupos de produtos visíveis" on public.option_groups
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));

create policy "vitrine lê opções de grupos visíveis" on public.options
  for select to anon, authenticated
  using (exists (select 1 from public.option_groups g where g.id = group_id));

create policy "vitrine lê bairros atendidos" on public.delivery_zones
  for select to anon, authenticated using (true);

create policy "vitrine lê horários" on public.opening_hours
  for select to anon, authenticated using (true);

-- Vínculos: cada pessoa vê apenas os próprios. Ninguém se promove pela API.
grant select on public.shop_members to authenticated;

create policy "membro lê o próprio vínculo" on public.shop_members
  for select to authenticated using (user_id = (select auth.uid()));

-- Produtos: só o dono cria e edita (inclusive pausar e mudar preço).
grant insert, update on public.products to authenticated;

create policy "dono cria produto" on public.products
  for insert to authenticated
  with check (private.has_role(shop_id, array['owner']));

create policy "dono edita produto" on public.products
  for update to authenticated
  using (private.has_role(shop_id, array['owner']))
  with check (private.has_role(shop_id, array['owner']));

-- Pedidos: nenhum acesso para anon. Não existe insert direto: só create_order.
grant select on public.orders, public.order_items to authenticated;

-- O dono vê tudo da loja. O atendente vê os pedidos em aberto e os encerrados
-- nas últimas 12 horas (um turno): o bastante para operar, sem o histórico.
create policy "equipe lê pedidos da própria loja" on public.orders
  for select to authenticated
  using (
    private.has_role(shop_id, array['owner'])
    or (
      private.has_role(shop_id, array['staff'])
      and (
        status in ('new', 'preparing', 'ready')
        or status_changed_at >= now() - interval '12 hours'
      )
    )
  );

-- Vale a mesma visibilidade do pedido (a subconsulta passa pela RLS de orders).
create policy "equipe lê itens dos pedidos visíveis" on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- Privilégio por coluna: pela API só o status pode mudar, nunca o total.
grant update (status) on public.orders to authenticated;

create policy "equipe muda status na própria loja" on public.orders
  for update to authenticated
  using (private.has_role(shop_id, array['owner', 'staff']))
  with check (private.has_role(shop_id, array['owner', 'staff']));

-- Transições válidas, para qualquer papel. Também registra quando o status mudou.
create function private.check_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'new' and new.status in ('preparing', 'cancelled'))
    or (old.status = 'preparing' and new.status in ('ready', 'cancelled'))
    or (old.status = 'ready' and new.status in ('delivered', 'cancelled'))
  ) then
    raise exception 'invalid_transition: % -> %', old.status, new.status
      using errcode = 'check_violation';
  end if;
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger orders_status_transition
  before update of status on public.orders
  for each row execute function private.check_status_transition();
