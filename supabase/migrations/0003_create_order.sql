-- Única porta de entrada de pedidos. O navegador envia apenas o que o cliente
-- escolheu (ids e quantidades); preços, taxa e total vêm sempre do banco.

create function private.is_open(p_shop_id uuid, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  with local_now as (
    select p_at at time zone s.timezone as ts
    from public.shops s
    where s.id = p_shop_id
  )
  select exists (
    select 1
    from public.opening_hours h, local_now n
    where h.shop_id = p_shop_id
      and (
        (
          h.weekday = extract(dow from n.ts)::int
          and n.ts::time >= h.opens
          and (h.closes <= h.opens or n.ts::time < h.closes)
        )
        or (
          -- cauda do turno de ontem que passou da meia-noite
          h.weekday = extract(dow from n.ts - interval '1 day')::int
          and h.closes <= h.opens
          and n.ts::time < h.closes
        )
      )
  );
$$;

revoke all on function private.is_open(uuid, timestamptz) from public;

-- btrim() sozinho só tira espaços. Esta lista é a mesma do trim() do JavaScript
-- (tabulação, quebras de linha, espaço não separável e os demais espaços Unicode),
-- para que um nome ou endereço "em branco" seja recusado nos dois lados.
create function private.trim_blank(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    coalesce(p_text, ''),
    E'\u0009\u000A\u000B\u000C\u000D\u0020\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'
  );
$$;

revoke all on function private.trim_blank(text) from public;

create function public.create_order(
  p_shop_id uuid,
  p_client_order_id uuid,
  p_customer_name text,
  p_phone text,
  p_mode text,
  p_zone_id uuid,
  p_address text,
  p_payment_method text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item jsonb;
  v_position int := 0;
  v_product public.products%rowtype;
  v_qty int;
  v_note text;
  v_option_ids uuid[];
  v_options jsonb;
  v_delta int;
  v_found int;
  v_subtotal bigint := 0;
  v_fee int := 0;
  v_lines jsonb := '[]'::jsonb;
  v_name text := private.trim_blank(p_customer_name);
  v_phone text := private.trim_blank(p_phone);
  v_address text := private.trim_blank(p_address);
begin
  if p_client_order_id is null then
    raise exception 'invalid_order_id';
  end if;

  -- Idempotência: repetir o mesmo client_order_id devolve o pedido já criado.
  select * into v_order from public.orders o
    where o.shop_id = p_shop_id and o.client_order_id = p_client_order_id;
  if found then
    return jsonb_build_object('order_id', v_order.id, 'total_cents', v_order.total_cents,
      'status', v_order.status, 'duplicated', true);
  end if;

  if not exists (select 1 from public.shops s where s.id = p_shop_id) then
    raise exception 'invalid_shop';
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'invalid_name';
  end if;
  if v_phone !~ '^[0-9 ()+-]{8,20}$'
     or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 8 then
    raise exception 'invalid_phone';
  end if;
  if p_mode is null or p_mode not in ('pickup', 'delivery') then
    raise exception 'invalid_mode';
  end if;
  if p_payment_method is null or p_payment_method not in ('pix', 'card', 'cash') then
    raise exception 'invalid_payment';
  end if;
  if not private.is_open(p_shop_id, now()) then
    raise exception 'shop_closed';
  end if;

  if p_mode = 'delivery' then
    select z.fee_cents into v_fee from public.delivery_zones z
      where z.id = p_zone_id and z.shop_id = p_shop_id;
    if not found then
      raise exception 'invalid_zone';
    end if;
    if char_length(v_address) not between 5 and 160 then
      raise exception 'invalid_address';
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_items';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item ->> 'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'invalid_quantity';
    end if;
    v_qty := (v_item ->> 'qty')::int;
    if v_qty not between 1 and 50 then
      raise exception 'invalid_quantity';
    end if;

    v_note := private.trim_blank(v_item ->> 'note');
    if char_length(v_note) > 200 then
      raise exception 'invalid_note';
    end if;

    select * into v_product from public.products p
      where p.id = (v_item ->> 'product_id')::uuid and p.shop_id = p_shop_id and p.active;
    if not found then
      raise exception 'product_unavailable';
    end if;

    select coalesce(array_agg(value::uuid), '{}') into v_option_ids
      from jsonb_array_elements_text(coalesce(v_item -> 'option_ids', '[]'::jsonb));

    if cardinality(v_option_ids) <> (select count(distinct x) from unnest(v_option_ids) x) then
      raise exception 'invalid_option';
    end if;

    select count(*),
           coalesce(sum(o.price_delta_cents), 0),
           coalesce(jsonb_agg(jsonb_build_object(
             'group', g.name, 'name', o.name, 'price_delta_cents', o.price_delta_cents
           ) order by g.position, o.position), '[]'::jsonb)
      into v_found, v_delta, v_options
      from public.options o
      join public.option_groups g on g.id = o.group_id
      where o.id = any (v_option_ids) and g.product_id = v_product.id;

    if v_found <> cardinality(v_option_ids) then
      raise exception 'invalid_option';
    end if;

    if exists (
      select 1
      from public.option_groups g
      where g.product_id = v_product.id
        and (
          select count(*) from public.options o
          where o.group_id = g.id and o.id = any (v_option_ids)
        ) not between g.min_select and g.max_select
    ) then
      raise exception 'option_count';
    end if;

    v_subtotal := v_subtotal + (v_product.price_cents + v_delta)::bigint * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id, 'name', v_product.name,
      'unit_price_cents', v_product.price_cents + v_delta, 'qty', v_qty,
      'options', v_options, 'note', v_note, 'position', v_position);
    v_position := v_position + 1;
  end loop;

  insert into public.orders (
    shop_id, client_order_id, customer_name, phone, mode, zone_id, address,
    payment_method, delivery_fee_cents, total_cents
  ) values (
    p_shop_id, p_client_order_id, v_name, v_phone, p_mode,
    case when p_mode = 'delivery' then p_zone_id end,
    case when p_mode = 'delivery' then v_address else '' end,
    p_payment_method, v_fee, v_subtotal + v_fee
  )
  on conflict (shop_id, client_order_id) do nothing
  returning * into v_order;

  -- Duas chamadas simultâneas com o mesmo id: a segunda só lê o resultado.
  if v_order.id is null then
    select * into v_order from public.orders o
      where o.shop_id = p_shop_id and o.client_order_id = p_client_order_id;
    return jsonb_build_object('order_id', v_order.id, 'total_cents', v_order.total_cents,
      'status', v_order.status, 'duplicated', true);
  end if;

  insert into public.order_items (
    shop_id, order_id, product_id, name_snapshot, unit_price_cents, qty, options_json, note, position
  )
  select p_shop_id, v_order.id, (l ->> 'product_id')::uuid, l ->> 'name',
         (l ->> 'unit_price_cents')::int, (l ->> 'qty')::int, l -> 'options', l ->> 'note',
         (l ->> 'position')::int
  from jsonb_array_elements(v_lines) as l;

  return jsonb_build_object('order_id', v_order.id, 'total_cents', v_order.total_cents,
    'status', v_order.status, 'duplicated', false);
end;
$$;

revoke all on function public.create_order(uuid, uuid, text, text, text, uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_order(uuid, uuid, text, text, text, uuid, text, text, jsonb)
  to anon, authenticated;
