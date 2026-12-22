import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomSelection } from '@/data/demo-orders';
import { createRandom } from '@/data/random';
import { callCreateOrder } from '@/db/create-order';
import { actingAs } from '@/db/setup';
import { DomainError } from '@/domain/errors';
import { isOpenAt } from '@/domain/hours';
import { validateOrder } from '@/domain/pricing';
import type { NewOrderInput, OpeningHour } from '@/domain/types';
import { createTestDatabase, type TestDatabase } from './helpers';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});

afterAll(async () => {
  await t.pglite.close();
});

/** Envia o mesmo pedido às duas camadas e devolve o total ou o código do erro de cada uma. */
async function bothSides(input: NewOrderInput) {
  let typescript: { total: number } | { error: string };
  try {
    // no banco a loja está aberta o dia todo (openAllDay); o horário é comparado em outro teste
    const quote = validateOrder(t.catalog, input, new Date(), { ignoreHours: true });
    typescript = { total: quote.totalCents };
  } catch (error) {
    typescript = { error: (error as DomainError).code };
  }

  let sql: { total: number } | { error: string };
  try {
    const row = await actingAs(t.db, { role: 'anon' }, (tx) => callCreateOrder(tx, input));
    sql = { total: row.total_cents };
  } catch (error) {
    sql = { error: (error as Error).message };
  }
  return { typescript, sql };
}

// todos os caracteres que o trim() do JavaScript remove
const BLANKS =
  '\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';

describe('Paridade entre TypeScript e SQL', () => {
  it('a lista de caracteres em branco é a mesma nos dois lados', async () => {
    expect(BLANKS.trim()).toBe('');
    // todo caractere que o JavaScript considera branco, não só os listados acima
    const all = Array.from({ length: 0x10000 }, (_, code) => String.fromCharCode(code)).filter(
      (c) => c.trim() === '',
    );
    expect(all.join('')).toHaveLength(BLANKS.length);
    for (const blank of all) {
      const { rows } = await t.db.query<{ trimmed: string }>(
        'select private.trim_blank($1) as trimmed',
        [`${blank}a${blank}`],
      );
      expect(rows[0]!.trimmed).toBe('a');
    }
  });

  it('casos de borda dos dados do cliente dão o mesmo erro nos dois lados', async () => {
    const product = t.catalog.products.find((p) => p.name === 'Cupcake de baunilha')!;
    const zone = t.catalog.zones.find((z) => z.shopId === t.doce.id)!;
    const base: NewOrderInput = {
      shopId: t.doce.id,
      clientOrderId: '',
      customerName: 'Cliente Paridade',
      phone: '(00) 90000-0000',
      mode: 'delivery',
      zoneId: zone.id,
      address: 'Rua Exemplo, 100',
      paymentMethod: 'pix',
      items: [{ productId: product.id, qty: 1, optionIds: [], note: '' }],
    };
    const cases: [change: Partial<NewOrderInput>, error: string | null][] = [
      [{ customerName: BLANKS }, 'invalid_name'],
      [{ customerName: '\n\n' }, 'invalid_name'],
      [{ customerName: '\u00a0\u00a0' }, 'invalid_name'],
      [{ customerName: '\ta\t' }, 'invalid_name'],
      [{ customerName: 'ab' }, null],
      [{ customerName: '😀' }, 'invalid_name'],
      [{ customerName: 'a'.repeat(81) }, 'invalid_name'],
      [{ phone: '((((((((' }, 'invalid_phone'],
      [{ phone: '--------' }, 'invalid_phone'],
      [{ phone: '1234567' }, 'invalid_phone'],
      [{ phone: '\n12345678\t' }, null],
      [{ phone: '1234\n5678' }, 'invalid_phone'],
      [{ phone: '١٢٣٤٥٦٧٨' }, 'invalid_phone'],
      [{ address: '\n\n\n\n\n\n' }, 'invalid_address'],
      [{ address: BLANKS }, 'invalid_address'],
      [{ address: 'a'.repeat(161) }, 'invalid_address'],
      [{ items: [{ ...base.items[0]!, note: 'a'.repeat(201) }] }, 'invalid_note'],
      [{ items: [{ ...base.items[0]!, note: `\n${'a'.repeat(200)}\n` }] }, null],
    ];

    for (const [n, [change, error]] of cases.entries()) {
      const input = {
        ...base,
        ...change,
        clientOrderId: `cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`,
      };
      const { typescript, sql } = await bothSides(input);
      const label = `caso ${n}: ${JSON.stringify(change).slice(0, 60)}`;
      expect(sql, label).toEqual(typescript);
      expect('error' in typescript ? typescript.error : null, label).toBe(error);
    }
  });

  it('200 pedidos sorteados têm o mesmo total ou o mesmo erro nos dois lados', async () => {
    const random = createRandom(99);
    let accepted = 0;
    let refused = 0;
    const errors = new Set<string>();

    for (let n = 0; n < 200; n++) {
      const shop = random.pick(t.catalog.shops);
      const products = t.catalog.products.filter((p) => p.shopId === shop.id);
      const delivery = random.next() < 0.5;
      const input: NewOrderInput = {
        shopId: shop.id,
        clientOrderId: `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, '0')}`,
        customerName: 'Cliente Paridade',
        phone: '(00) 90000-0000',
        mode: delivery ? 'delivery' : 'pickup',
        zoneId: delivery ? random.pick(t.catalog.zones.filter((z) => z.shopId === shop.id)).id : null,
        address: delivery ? 'Rua Exemplo, 100' : '',
        paymentMethod: random.pick(['pix', 'card', 'cash'] as const),
        items: Array.from({ length: random.int(1, 5) }, () =>
          randomSelection(t.catalog, random.pick(products).id, random),
        ),
      };
      // uma parte dos pedidos sai propositalmente errada
      if (random.next() < 0.1) input.items[0]!.optionIds = [];
      if (random.next() < 0.05) input.items[0]!.qty = 51;
      if (random.next() < 0.04) input.customerName = random.pick(['\n\n', ' a ', 'x'.repeat(81)]);
      if (random.next() < 0.04) input.phone = random.pick(['((((((((', '1234567', 'abc']);
      if (random.next() < 0.04) input.address = random.pick(['\t\t\t\t\t', 'Rua', 'x'.repeat(161)]);
      if (random.next() < 0.03) input.items[0]!.note = 'x'.repeat(201);
      if (random.next() < 0.05) {
        // uma opção a mais em um grupo de escolha única
        const extra = t.catalog.options.find((o) => {
          const group = t.catalog.optionGroups.find((g) => g.id === o.groupId)!;
          return (
            group.productId === input.items[0]!.productId &&
            group.maxSelect === 1 &&
            !input.items[0]!.optionIds.includes(o.id)
          );
        });
        if (extra) input.items[0]!.optionIds.push(extra.id);
      }

      const { typescript, sql } = await bothSides(input);
      expect(sql).toEqual(typescript);
      if ('total' in typescript) accepted += 1;
      else {
        refused += 1;
        errors.add(typescript.error);
      }
    }

    expect(accepted).toBeGreaterThan(100);
    expect([...errors].sort()).toEqual([
      'invalid_address',
      'invalid_name',
      'invalid_note',
      'invalid_phone',
      'invalid_quantity',
      'option_count',
    ]);
    expect(refused).toBeGreaterThan(20);
  });

  it('a regra de aberto ou fechado, inclusive após a meia-noite, coincide', async () => {
    const shopId = t.lanches.id;
    const hours: OpeningHour[] = [
      { shopId, weekday: 5, opens: '18:00', closes: '02:00' },
      { shopId, weekday: 6, opens: '11:00', closes: '15:00' },
      { shopId, weekday: 0, opens: '22:30', closes: '00:30' },
    ];
    await t.db.query('delete from public.opening_hours where shop_id = $1', [shopId]);
    for (const h of hours) {
      await t.db.query('insert into public.opening_hours values ($1, $2, $3, $4)', [
        shopId, h.weekday, h.opens, h.closes,
      ]);
    }

    // uma semana inteira, de 15 em 15 minutos
    const start = Date.parse('2026-03-01T00:00:00-03:00');
    const instants = Array.from({ length: 7 * 96 }, (_, i) =>
      new Date(start + i * 15 * 60_000).toISOString(),
    );
    const { rows } = await t.db.query<{ at: string; open: boolean }>(
      `select x.at, private.is_open($1, x.at::timestamptz) as open
       from jsonb_array_elements_text($2::text::jsonb) with ordinality as x(at, i)
       order by x.i`,
      [shopId, JSON.stringify(instants)],
    );
    const typescript = instants.map((at) => ({
      at, open: isOpenAt(hours, new Date(at), 'America/Sao_Paulo'),
    }));
    expect(rows).toEqual(typescript);
    expect(rows.filter((r) => r.open).length).toBeGreaterThan(40);
  });
});
