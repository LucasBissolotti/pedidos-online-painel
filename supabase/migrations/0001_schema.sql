-- Estrutura de dados. Todos os valores em centavos inteiros.
-- As chaves estrangeiras compostas (shop_id, ...) impedem que um registro
-- de uma loja aponte para um registro de outra, mesmo para quem ignora a RLS.

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text not null default '',
  timezone text not null default 'America/Sao_Paulo'
);

create table public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  primary key (shop_id, user_id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null,
  position int not null default 0,
  unique (shop_id, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  category_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  art text not null default 'box',
  price_cents int not null check (price_cents between 1 and 10000000),
  active boolean not null default true,
  position int not null default 0,
  unique (shop_id, id),
  foreign key (shop_id, category_id) references public.categories (shop_id, id)
);

-- Dois produtos com o mesmo nome confundem o pedido e o relatório.
create unique index products_shop_name_idx on public.products (shop_id, lower(btrim(name)));

create table public.option_groups (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  product_id uuid not null,
  name text not null,
  min_select int not null default 0 check (min_select >= 0),
  max_select int not null default 1 check (max_select >= 1),
  position int not null default 0,
  check (min_select <= max_select),
  unique (shop_id, id),
  foreign key (shop_id, product_id) references public.products (shop_id, id) on delete cascade
);

create table public.options (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  group_id uuid not null,
  name text not null,
  price_delta_cents int not null default 0 check (price_delta_cents >= 0),
  position int not null default 0,
  foreign key (shop_id, group_id) references public.option_groups (shop_id, id) on delete cascade
);

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null,
  fee_cents int not null check (fee_cents >= 0),
  unique (shop_id, id)
);

-- weekday: 0 = domingo ... 6 = sábado. Se closes <= opens, o turno atravessa a meia-noite.
create table public.opening_hours (
  shop_id uuid not null references public.shops (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null,
  primary key (shop_id, weekday, opens)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  client_order_id uuid not null,
  customer_name text not null,
  phone text not null,
  mode text not null check (mode in ('pickup', 'delivery')),
  zone_id uuid,
  address text not null default '',
  payment_method text not null check (payment_method in ('pix', 'card', 'cash')),
  delivery_fee_cents int not null default 0 check (delivery_fee_cents >= 0),
  total_cents int not null check (total_cents >= 0),
  status text not null default 'new'
    check (status in ('new', 'preparing', 'ready', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  status_changed_at timestamptz not null default now(),
  unique (shop_id, client_order_id),
  unique (shop_id, id),
  foreign key (shop_id, zone_id) references public.delivery_zones (shop_id, id)
);

create index orders_shop_created_idx on public.orders (shop_id, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  order_id uuid not null,
  product_id uuid not null,
  name_snapshot text not null,
  unit_price_cents int not null check (unit_price_cents >= 0),
  qty int not null check (qty between 1 and 50),
  options_json jsonb not null default '[]'::jsonb,
  note text not null default '',
  position int not null default 0,
  foreign key (shop_id, order_id) references public.orders (shop_id, id) on delete cascade,
  foreign key (shop_id, product_id) references public.products (shop_id, id)
);

create index order_items_order_idx on public.order_items (order_id);
