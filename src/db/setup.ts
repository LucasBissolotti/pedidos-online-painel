import type { Catalog, Order } from '@/domain/types';
import { demoUsers } from './demo-users';

/** O mínimo que o PGlite oferece e que usamos aqui. */
export interface SqlRunner {
  exec(sql: string): Promise<unknown>;
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface SqlFile {
  name: string;
  sql: string;
}

/** Aplica o substituto do Supabase, as migrações e os dados de exemplo (como superusuário). */
export async function setupDatabase(
  db: SqlRunner,
  files: { stub: string; migrations: SqlFile[] },
  catalog: Catalog,
  orders: Order[],
): Promise<void> {
  await db.exec(files.stub);
  for (const migration of files.migrations) await db.exec(migration.sql);
  await seedDatabase(db, catalog, orders);
}

async function insert(db: SqlRunner, table: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  // jsonb_populate_recordset converte os tipos pela própria definição da tabela
  const columns = Object.keys(rows[0]!).join(', ');
  await db.query(
    `insert into ${table} (${columns})
     select ${columns} from jsonb_populate_recordset(null::${table}, $1::text::jsonb)`,
    [JSON.stringify(rows)],
  );
}

export async function seedDatabase(db: SqlRunner, catalog: Catalog, orders: Order[]): Promise<void> {
  const users = demoUsers(catalog);

  await insert(db, 'auth.users', users.map((u) => ({ id: u.id })));
  await insert(db, 'public.shops', catalog.shops.map((s) => ({
    id: s.id, slug: s.slug, name: s.name, tagline: s.tagline, timezone: s.timeZone,
  })));
  await insert(db, 'public.shop_members', users.map((u) => ({
    shop_id: u.shopId, user_id: u.id, role: u.role,
  })));
  await insert(db, 'public.categories', catalog.categories.map((c) => ({
    id: c.id, shop_id: c.shopId, name: c.name, position: c.position,
  })));
  await insert(db, 'public.products', catalog.products.map((p) => ({
    id: p.id, shop_id: p.shopId, category_id: p.categoryId, name: p.name,
    description: p.description, art: p.art, price_cents: p.priceCents, active: p.active,
    position: p.position,
  })));
  await insert(db, 'public.option_groups', catalog.optionGroups.map((g) => ({
    id: g.id, shop_id: g.shopId, product_id: g.productId, name: g.name,
    min_select: g.minSelect, max_select: g.maxSelect, position: g.position,
  })));
  await insert(db, 'public.options', catalog.options.map((o) => ({
    id: o.id, shop_id: o.shopId, group_id: o.groupId, name: o.name,
    price_delta_cents: o.priceDeltaCents, position: o.position,
  })));
  await insert(db, 'public.delivery_zones', catalog.zones.map((z) => ({
    id: z.id, shop_id: z.shopId, name: z.name, fee_cents: z.feeCents,
  })));
  await insert(db, 'public.opening_hours', catalog.hours.map((h) => ({
    shop_id: h.shopId, weekday: h.weekday, opens: h.opens, closes: h.closes,
  })));
  await insert(db, 'public.orders', orders.map((o) => ({
    id: o.id, shop_id: o.shopId, client_order_id: o.clientOrderId,
    customer_name: o.customerName, phone: o.phone, mode: o.mode, zone_id: o.zoneId,
    address: o.address, payment_method: o.paymentMethod,
    delivery_fee_cents: o.deliveryFeeCents, total_cents: o.totalCents, status: o.status,
    created_at: o.createdAt, status_changed_at: o.statusChangedAt,
  })));
  let itemId = 0;
  await insert(db, 'public.order_items', orders.flatMap((o) => o.items.map((item, position) => ({
    id: `00000010-0000-4000-8000-${String((itemId += 1)).padStart(12, '0')}`,
    shop_id: o.shopId, order_id: o.id, product_id: item.productId, name_snapshot: item.name,
    unit_price_cents: item.unitPriceCents, qty: item.qty,
    options_json: item.options.map((opt) => ({
      group: opt.group, name: opt.name, price_delta_cents: opt.priceDeltaCents,
    })),
    note: item.note, position,
  }))));
}

export type Actor = { role: 'anon' } | { role: 'authenticated'; userId: string };

export interface TransactionalRunner extends SqlRunner {
  transaction<T>(callback: (tx: SqlRunner) => Promise<T>): Promise<T>;
}

/**
 * Executa como um papel do Supabase. Sem SET ROLE o PGlite roda como superusuário,
 * a RLS é ignorada e qualquer teste de isolamento passaria em falso.
 */
export function actingAs<T>(
  db: TransactionalRunner,
  actor: Actor,
  callback: (tx: SqlRunner) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const userId = actor.role === 'authenticated' ? actor.userId : '';
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.exec(`set local role ${actor.role === 'anon' ? 'anon' : 'authenticated'}`);
    return callback(tx);
  });
}
