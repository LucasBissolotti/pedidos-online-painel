import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { buildCatalog } from '@/data/catalog';
import { buildDemoOrders } from '@/data/demo-orders';
import { demoUsers } from '@/db/demo-users';
import { setupDatabase, type Actor, type TransactionalRunner } from '@/db/setup';
import type { NewOrderInput, Role } from '@/domain/types';

const root = join(import.meta.dirname, '..', '..', 'supabase');

export const sqlFiles = {
  stub: readFileSync(join(root, 'testing', 'supabase_stub.sql'), 'utf8'),
  migrations: readdirSync(join(root, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(root, 'migrations', name), 'utf8') })),
};

export async function createTestDatabase() {
  const pglite = new PGlite();
  const db = pglite as unknown as TransactionalRunner;
  const catalog = buildCatalog();
  const orders = buildDemoOrders(catalog, new Date());
  await setupDatabase(db, sqlFiles, catalog, orders);
  // Loja sempre aberta: assim os testes de pedido não dependem da hora em que rodam.
  await openAllDay(db);

  const [doce, lanches] = catalog.shops as [
    (typeof catalog.shops)[number], (typeof catalog.shops)[number],
  ];
  const users = demoUsers(catalog);
  const as = (shopId: string, role: Role): Actor => ({
    role: 'authenticated',
    userId: users.find((u) => u.shopId === shopId && u.role === role)!.id,
  });

  return { pglite, db, catalog, orders, doce, lanches, as };
}

export async function openAllDay(db: TransactionalRunner) {
  await db.exec(`
    delete from public.opening_hours;
    insert into public.opening_hours (shop_id, weekday, opens, closes)
    select s.id, d, '00:00', '00:00' from public.shops s, generate_series(0, 6) d;
  `);
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;

/** Um pedido válido simples: um produto sem opções obrigatórias, para retirada. */
export function simpleOrder(t: TestDatabase, shopId: string, clientOrderId: string): NewOrderInput {
  const product = t.catalog.products.find(
    (p) =>
      p.shopId === shopId &&
      !t.catalog.optionGroups.some((g) => g.productId === p.id && g.minSelect > 0),
  )!;
  return {
    shopId,
    clientOrderId,
    customerName: 'Cliente Teste',
    phone: '(00) 90000-0000',
    mode: 'pickup',
    zoneId: null,
    address: '',
    paymentMethod: 'pix',
    items: [{ productId: product.id, qty: 2, optionIds: [], note: '' }],
  };
}
