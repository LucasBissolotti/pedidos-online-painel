-- Faturamento por dia: somente o dono da loja.
create function public.sales_by_day(p_shop_id uuid, p_days int default 30)
returns table (day date, orders_count bigint, total_cents bigint)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not private.has_role(p_shop_id, array['owner']) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  return query
    select (o.created_at at time zone s.timezone)::date,
           count(*),
           sum(o.total_cents)::bigint
    from public.orders o
    join public.shops s on s.id = o.shop_id
    where o.shop_id = p_shop_id
      and o.status <> 'cancelled'
      and (o.created_at at time zone s.timezone)::date
          > (now() at time zone s.timezone)::date - p_days
    group by 1
    order by 1;
end;
$$;

revoke all on function public.sales_by_day(uuid, int) from public, anon, authenticated;
grant execute on function public.sales_by_day(uuid, int) to authenticated;
