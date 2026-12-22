import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { callCreateOrder } from '@/db/create-order';
import { actingAs, type Actor } from '@/db/setup';
import type { NewOrderInput } from '@/domain/types';
import { createTestDatabase, openAllDay, simpleOrder, type TestDatabase } from './helpers';

let t: TestDatabase;
const anon: Actor = { role: 'anon' };

beforeAll(async () => {
  t = await createTestDatabase();
});

afterAll(async () => {
  await t.pglite.close();
});

/** Consulta como superusuário, para conferir o que de fato ficou gravado. */
async function truth<T>(sql: string, params: unknown[] = []) {
  return (await t.db.query<T>(sql, params)).rows;
}

const run = <T = Record<string, unknown>>(actor: Actor, sql: string, params: unknown[] = []) =>
  actingAs(t.db, actor, async (tx) => (await tx.query<T>(sql, params)).rows);

describe('Preparação', () => {
  it('os testes rodam como anon e authenticated, não como superusuário', async () => {
    const who = `select current_user as name, rolsuper from pg_roles where rolname = current_user`;
    expect(await run(anon, who)).toEqual([{ name: 'anon', rolsuper: false }]);
    expect(await run(t.as(t.doce.id, 'owner'), who)).toEqual([
      { name: 'authenticated', rolsuper: false },
    ]);
  });

  it('todas as tabelas públicas têm RLS ligada', async () => {
    const tables = await truth<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(tables).toHaveLength(10);
    expect(tables.filter((r) => !r.relrowsecurity)).toEqual([]);
  });

  it('toda função security definer fixa o search_path', async () => {
    const functions = await truth<{ proname: string; proconfig: string[] | null }>(
      `select p.proname, p.proconfig from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.prosecdef`,
    );
    expect(functions.map((f) => f.proname).sort()).toEqual(['create_order', 'has_role']);
    for (const f of functions) {
      expect(f.proconfig?.some((c) => c.startsWith('search_path='))).toBe(true);
    }
  });
});

describe('Visitante anônimo', () => {
  it('lê o catálogo ativo e não vê produtos pausados nem as opções deles', async () => {
    const product = t.catalog.optionGroups[0]!.productId;
    await truth(`update public.products set active = false where id = $1`, [product]);
    const [counts] = await run<{ products: number; groups: number }>(
      anon,
      `select (select count(*)::int from public.products where id = $1) as products,
              (select count(*)::int from public.option_groups where product_id = $1) as groups`,
      [product],
    );
    expect(counts).toEqual({ products: 0, groups: 0 });
    const [active] = await run<{ n: number }>(anon, 'select count(*)::int as n from public.products');
    expect(active!.n).toBe(t.catalog.products.length - 1);
    await truth(`update public.products set active = true where id = $1`, [product]);
  });

  it.each(['orders', 'order_items', 'shop_members'])('não lê %s', async (table) => {
    await expect(run(anon, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
  });

  it('continua sem ver pedidos mesmo que alguém conceda SELECT por engano (RLS)', async () => {
    await t.db.exec('grant select on public.orders to anon');
    try {
      expect(await run(anon, 'select id from public.orders')).toEqual([]);
    } finally {
      await t.db.exec('revoke select on public.orders from anon');
    }
  });

  it('não insere pedido direto na tabela, apenas pela função create_order', async () => {
    await expect(
      run(
        anon,
        `insert into public.orders (shop_id, client_order_id, customer_name, phone, mode,
           payment_method, total_cents)
         values ($1, gen_random_uuid(), 'x', '00000000', 'pickup', 'pix', 1)`,
        [t.doce.id],
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('não altera preço nem chama o relatório de vendas', async () => {
    await expect(run(anon, 'update public.products set price_cents = 1')).rejects.toThrow(
      /permission denied/,
    );
    await expect(run(anon, 'select * from public.sales_by_day($1)', [t.doce.id])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('Isolamento entre lojas', () => {
  it.each(['owner', 'staff'] as const)('%s da Confeitaria não lê pedidos da Lanches', async (role) => {
    const shops = await run<{ shop_id: string }>(
      t.as(t.doce.id, role),
      'select distinct shop_id from public.orders',
    );
    expect(shops).toEqual([{ shop_id: t.doce.id }]);
    const items = await run<{ shop_id: string }>(
      t.as(t.doce.id, role),
      'select distinct shop_id from public.order_items',
    );
    expect(items).toEqual([{ shop_id: t.doce.id }]);
  });

  it('dono não altera pedidos da outra loja', async () => {
    const [order] = await truth<{ id: string }>(
      `select id from public.orders where shop_id = $1 and status = 'new' limit 1`,
      [t.lanches.id],
    );
    const updated = await run(
      t.as(t.doce.id, 'owner'),
      `update public.orders set status = 'preparing' where id = $1 returning id`,
      [order!.id],
    );
    expect(updated).toEqual([]);
    expect(await truth('select status from public.orders where id = $1', [order!.id])).toEqual([
      { status: 'new' },
    ]);
  });

  it('dono não cria nem edita produtos na outra loja', async () => {
    const owner = t.as(t.doce.id, 'owner');
    const category = t.catalog.categories.find((c) => c.shopId === t.lanches.id)!;
    await expect(
      run(
        owner,
        `insert into public.products (shop_id, category_id, name, price_cents)
         values ($1, $2, 'Intruso', 1)`,
        [t.lanches.id, category.id],
      ),
    ).rejects.toThrow(/row-level security/);
    const updated = await run(
      owner,
      'update public.products set price_cents = 1 where shop_id = $1 returning id',
      [t.lanches.id],
    );
    expect(updated).toEqual([]);
  });

  it('dono não transfere um produto seu para a outra loja', async () => {
    const product = t.catalog.products.find((p) => p.shopId === t.doce.id)!;
    await expect(
      run(t.as(t.doce.id, 'owner'), 'update public.products set shop_id = $1 where id = $2', [
        t.lanches.id,
        product.id,
      ]),
    ).rejects.toThrow(/row-level security|foreign key/);
  });

  it('a regra de UPDATE de pedidos barra a outra loja mesmo se a de leitura falhar', async () => {
    const [order] = await truth<{ id: string }>(
      `select id from public.orders where shop_id = $1 and status = 'new' limit 1`,
      [t.lanches.id],
    );
    // sem esta política temporária, a de SELECT já esconderia a linha
    await t.db.exec('create policy "teste" on public.orders for select to authenticated using (true)');
    try {
      const updated = await run(
        t.as(t.doce.id, 'owner'),
        `update public.orders set status = 'preparing' where id = $1 returning id`,
        [order!.id],
      );
      expect(updated).toEqual([]);
    } finally {
      await t.db.exec('drop policy "teste" on public.orders');
    }
  });

  it('a regra de UPDATE de produtos impede mandar um produto para a outra loja', async () => {
    // produto sem opções nem pedidos e com a categoria de destino: nenhuma chave estrangeira barra
    const [own] = await truth<{ id: string }>(
      `insert into public.products (shop_id, category_id, name, price_cents)
       values ($1, $2, 'Sem vínculos', 100) returning id`,
      [t.doce.id, t.catalog.categories.find((c) => c.shopId === t.doce.id)!.id],
    );
    const category = t.catalog.categories.find((c) => c.shopId === t.lanches.id)!;
    try {
      await expect(
        run(
          t.as(t.doce.id, 'owner'),
          'update public.products set shop_id = $1, category_id = $2 where id = $3',
          [t.lanches.id, category.id, own!.id],
        ),
      ).rejects.toThrow(/row-level security/);
    } finally {
      await truth('delete from public.products where id = $1', [own!.id]);
    }
  });

  it('usuário autenticado sem vínculo não vê pedido algum', async () => {
    const stranger: Actor = { role: 'authenticated', userId: '00000000-0000-4000-8000-00000000abcd' };
    expect(await run(stranger, 'select id from public.orders')).toEqual([]);
  });

  it('ninguém se adiciona como membro de uma loja', async () => {
    const staff = t.as(t.doce.id, 'staff');
    const userId = staff.role === 'authenticated' ? staff.userId : '';
    await expect(
      run(staff, `insert into public.shop_members values ($1, $2, 'owner')`, [t.lanches.id, userId]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      run(staff, `update public.shop_members set role = 'owner' where user_id = $1`, [userId]),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('Atendente', () => {
  const staff = () => t.as(t.doce.id, 'staff');

  it('muda o status de um pedido da própria loja', async () => {
    const [order] = await truth<{ id: string }>(
      `select id from public.orders where shop_id = $1 and status = 'new' limit 1`,
      [t.doce.id],
    );
    const updated = await run(
      staff(),
      `update public.orders set status = 'preparing' where id = $1 returning status`,
      [order!.id],
    );
    expect(updated).toEqual([{ status: 'preparing' }]);
  });

  it('não altera o total de um pedido (nem o dono altera)', async () => {
    for (const role of ['staff', 'owner'] as const) {
      await expect(
        run(t.as(t.doce.id, role), 'update public.orders set total_cents = 1'),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it('não altera preço, não pausa e não cria produto', async () => {
    const before = await truth('select id, price_cents, active from public.products order by id');
    await run(staff(), 'update public.products set price_cents = 1, active = false');
    expect(await truth('select id, price_cents, active from public.products order by id')).toEqual(
      before,
    );
    const category = t.catalog.categories[0]!;
    await expect(
      run(
        staff(),
        `insert into public.products (shop_id, category_id, name, price_cents)
         values ($1, $2, 'x', 1)`,
        [category.shopId, category.id],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('não vê o histórico: só pedidos em aberto e os encerrados no turno', async () => {
    const [old] = await run<{ n: number }>(
      staff(),
      `select count(*)::int as n from public.orders
       where status in ('delivered', 'cancelled') and status_changed_at < now() - interval '12 hours'`,
    );
    expect(old!.n).toBe(0);
    const [ownerOld] = await run<{ n: number }>(
      t.as(t.doce.id, 'owner'),
      `select count(*)::int as n from public.orders
       where status_changed_at < now() - interval '12 hours'`,
    );
    expect(ownerOld!.n).toBeGreaterThan(50);
  });

  it('não acessa o relatório de faturamento; o dono acessa', async () => {
    await expect(run(staff(), 'select * from public.sales_by_day($1)', [t.doce.id])).rejects.toThrow(
      /forbidden/,
    );
    const rows = await run(t.as(t.doce.id, 'owner'), 'select * from public.sales_by_day($1)', [
      t.doce.id,
    ]);
    expect(rows.length).toBeGreaterThan(20);
  });

  it('o faturamento não conta pedido cancelado', async () => {
    const owner = t.as(t.doce.id, 'owner');
    const sales = async () => {
      const [row] = await run<{ orders: number; total: number }>(
        owner,
        `select sum(orders_count)::int as orders, sum(total_cents)::int as total
         from public.sales_by_day($1)`,
        [t.doce.id],
      );
      return row!;
    };
    const before = await sales();
    const input = simpleOrder(t, t.doce.id, 'aaaaaaaa-0000-4000-8000-0000000000c1');
    const created = await actingAs(t.db, anon, (tx) => callCreateOrder(tx, input));
    expect(await sales()).toEqual({
      orders: before.orders + 1,
      total: before.total + created.total_cents,
    });
    await run(owner, `update public.orders set status = 'cancelled' where id = $1`, [
      created.order_id,
    ]);
    expect(await sales()).toEqual(before);
  });

  it('dono não acessa o faturamento da outra loja', async () => {
    await expect(
      run(t.as(t.doce.id, 'owner'), 'select * from public.sales_by_day($1)', [t.lanches.id]),
    ).rejects.toThrow(/forbidden/);
  });
});

describe('Cadastro de produtos', () => {
  const insert = (name: string, price: number) => {
    const category = t.catalog.categories.find((c) => c.shopId === t.doce.id)!;
    return run(
      t.as(t.doce.id, 'owner'),
      `insert into public.products (shop_id, category_id, name, price_cents)
       values ($1, $2, $3, $4)`,
      [t.doce.id, category.id, name, price],
    );
  };

  it('recusa nome repetido na mesma loja, mesmo com outra caixa', async () => {
    await expect(insert('TORTA DE LIMÃO', 100)).rejects.toThrow(/products_shop_name_idx/);
  });

  it('recusa preço zero', async () => {
    await expect(insert('Grátis', 0)).rejects.toThrow(/check constraint/);
  });
});

describe('Transições de status', () => {
  it.each([
    ['new', 'ready'],
    ['new', 'delivered'],
    ['ready', 'preparing'],
    ['delivered', 'new'],
    ['cancelled', 'preparing'],
  ])('recusa %s -> %s', async (from, to) => {
    const [order] = await truth<{ id: string }>(
      'select id from public.orders where shop_id = $1 and status = $2 limit 1',
      [t.lanches.id, from],
    );
    await expect(
      run(t.as(t.lanches.id, 'owner'), 'update public.orders set status = $1 where id = $2', [
        to,
        order!.id,
      ]),
    ).rejects.toThrow(/invalid_transition/);
  });
});

describe('create_order', () => {
  const order = (suffix: string, shopId = t.doce.id) =>
    simpleOrder(t, shopId, `aaaaaaaa-0000-4000-8000-${suffix.padStart(12, '0')}`);

  it('ignora preço e total adulterados enviados pelo navegador', async () => {
    const input = order('1');
    const product = t.catalog.products.find((p) => p.id === input.items[0]!.productId)!;
    const result = await actingAs(t.db, anon, (tx) =>
      callCreateOrder(tx, input, [
        {
          product_id: product.id, qty: 2, option_ids: [], price_cents: 1, unit_price_cents: 1,
          total_cents: 1,
        },
      ]),
    );
    expect(result.total_cents).toBe(product.priceCents * 2);
    expect(await truth('select unit_price_cents from public.order_items where order_id = $1', [
      result.order_id,
    ])).toEqual([{ unit_price_cents: product.priceCents }]);
  });

  it('não duplica quando o mesmo client_order_id é enviado de novo', async () => {
    const input = order('2');
    const first = await actingAs(t.db, anon, (tx) => callCreateOrder(tx, input));
    const again = await actingAs(t.db, anon, (tx) => callCreateOrder(tx, input));
    expect(first.duplicated).toBe(false);
    expect(again).toMatchObject({ duplicated: true, order_id: first.order_id });
    expect(
      await truth('select count(*)::int as n from public.orders where client_order_id = $1', [
        input.clientOrderId,
      ]),
    ).toEqual([{ n: 1 }]);
    expect(
      await truth('select count(*)::int as n from public.order_items where order_id = $1', [
        first.order_id,
      ]),
    ).toEqual([{ n: 1 }]);
  });

  it.each([
    ['produto de outra loja', 'product_unavailable'],
    ['bairro de outra loja', 'invalid_zone'],
    ['opção de outro produto', 'invalid_option'],
    ['quantidade negativa', 'invalid_quantity'],
    ['carrinho vazio', 'invalid_items'],
  ])('recusa %s', async (scenario, code) => {
    const input = order('3');
    if (scenario === 'produto de outra loja') {
      input.items[0]!.productId = order('3', t.lanches.id).items[0]!.productId;
    } else if (scenario === 'bairro de outra loja') {
      input.mode = 'delivery';
      input.address = 'Rua Exemplo, 100';
      input.zoneId = t.catalog.zones.find((z) => z.shopId === t.lanches.id)!.id;
    } else if (scenario === 'opção de outro produto') {
      input.items[0]!.optionIds = [t.catalog.options[0]!.id];
    } else if (scenario === 'quantidade negativa') {
      input.items[0]!.qty = -3;
    } else {
      input.items = [];
    }
    await expect(actingAs(t.db, anon, (tx) => callCreateOrder(tx, input))).rejects.toThrow(code);
  });

  const send = (input: NewOrderInput) => actingAs(t.db, anon, (tx) => callCreateOrder(tx, input));
  const delivery = (suffix: string, address: string): NewOrderInput => ({
    ...order(suffix),
    mode: 'delivery',
    zoneId: t.catalog.zones.find((z) => z.shopId === t.doce.id)!.id,
    address,
  });
  const withNote = (suffix: string, note: string) => {
    const input = order(suffix);
    input.items[0]!.note = note;
    return input;
  };

  it.each<[scenario: string, code: string, change: Record<string, unknown>]>([
    ['pedido sem identificador', 'invalid_order_id', { clientOrderId: null }],
    ['loja inexistente', 'invalid_shop', { shopId: '00000001-0000-4000-8000-000000000999' }],
    ['modalidade desconhecida', 'invalid_mode', { mode: 'drone' }],
    ['forma de pagamento desconhecida', 'invalid_payment', { paymentMethod: 'fiado' }],
  ])('recusa %s', async (_scenario, code, change) => {
    await expect(send({ ...order('8'), ...change } as NewOrderInput)).rejects.toThrow(code);
  });

  it('recusa carrinho com 31 itens', async () => {
    const input = order('8');
    input.items = Array.from({ length: 31 }, () => input.items[0]!);
    await expect(send(input)).rejects.toThrow('invalid_items');
  });

  it('recusa a mesma opção enviada duas vezes', async () => {
    const group = t.catalog.optionGroups.find((g) => g.shopId === t.doce.id && g.maxSelect > 1)!;
    const option = t.catalog.options.find((o) => o.groupId === group.id)!;
    const input = order('8');
    input.items = [
      { productId: group.productId, qty: 1, optionIds: [option.id, option.id], note: '' },
    ];
    await expect(send(input)).rejects.toThrow('invalid_option');
  });

  it.each([
    ['vazio', ''],
    ['de uma letra', 'a'],
    ['com 81 caracteres', 'a'.repeat(81)],
    ['só com quebras de linha', '\n\n'],
    ['só com tabulações', '\t\t'],
    ['só com espaços não separáveis', '\u00a0\u00a0'],
  ])('recusa nome %s', async (_label, customerName) => {
    await expect(send({ ...order('6'), customerName })).rejects.toThrow('invalid_name');
  });

  it.each([
    ['com letras', 'telefone123'],
    ['com 7 dígitos', '1234567'],
    ['só de parênteses', '(((((((('],
    ['só de traços', '--------'],
    ['com 7 dígitos e pontuação', '(00) 123-45'],
    ['com 21 caracteres', '1'.repeat(21)],
  ])('recusa telefone %s', async (_label, phone) => {
    await expect(send({ ...order('6'), phone })).rejects.toThrow('invalid_phone');
  });

  it.each([
    ['curto', 'Rua1'],
    ['com 161 caracteres', 'a'.repeat(161)],
    ['só com quebras de linha', '\n\n\n\n\n\n'],
    ['só com espaços Unicode', '\u2003'.repeat(8)],
  ])('recusa endereço de entrega %s', async (_label, address) => {
    await expect(send(delivery('6', address))).rejects.toThrow('invalid_address');
  });

  it('recusa observação com 201 caracteres', async () => {
    await expect(send(withNote('6', 'a'.repeat(201)))).rejects.toThrow('invalid_note');
  });

  it('recusa mais opções do que o grupo permite', async () => {
    const group = t.catalog.optionGroups.find((g) => g.shopId === t.doce.id && g.maxSelect === 1)!;
    const two = t.catalog.options.filter((o) => o.groupId === group.id).slice(0, 2);
    const input = order('6');
    input.items = [
      { productId: group.productId, qty: 1, optionIds: two.map((o) => o.id), note: '' },
    ];
    await expect(send(input)).rejects.toThrow('option_count');
  });

  it('aceita os valores no limite e grava sem os espaços das pontas', async () => {
    const input: NewOrderInput = {
      ...delivery('7', `\n${'a'.repeat(160)}\u00a0`),
      customerName: `\t${'b'.repeat(80)}\n`,
      phone: '\u00a012345678\n',
    };
    input.items[0]!.note = `\u00a0${'c'.repeat(200)}\n`;
    const result = await send(input);
    expect(
      await truth(
        `select o.customer_name, o.phone, o.address, i.note
         from public.orders o join public.order_items i on i.order_id = o.id where o.id = $1`,
        [result.order_id],
      ),
    ).toEqual([
      {
        customer_name: 'b'.repeat(80),
        phone: '12345678',
        address: 'a'.repeat(160),
        note: 'c'.repeat(200),
      },
    ]);
  });

  it('recusa produto pausado', async () => {
    const input = order('4');
    const id = input.items[0]!.productId;
    await truth('update public.products set active = false where id = $1', [id]);
    try {
      await expect(actingAs(t.db, anon, (tx) => callCreateOrder(tx, input))).rejects.toThrow(
        'product_unavailable',
      );
    } finally {
      await truth('update public.products set active = true where id = $1', [id]);
    }
  });

  it('recusa pedido com a loja fechada', async () => {
    await t.db.exec('delete from public.opening_hours');
    try {
      await expect(
        actingAs(t.db, anon, (tx) => callCreateOrder(tx, order('5'))),
      ).rejects.toThrow('shop_closed');
    } finally {
      await openAllDay(t.db);
    }
  });
});
