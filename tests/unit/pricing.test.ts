import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@/data/catalog';
import { DomainError } from '@/domain/errors';
import { priceItem, validateOrder } from '@/domain/pricing';
import type { NewOrderInput } from '@/domain/types';

const catalog = buildCatalog();
const [doce, lanches] = catalog.shops;
const product = (name: string) => catalog.products.find((p) => p.name === name)!;
const option = (productName: string, name: string) => {
  const groups = catalog.optionGroups.filter((g) => g.productId === product(productName).id);
  return catalog.options.find((o) => o.name === name && groups.some((g) => g.id === o.groupId))!.id;
};

// 4 de março de 2026 é uma quarta-feira
const open = new Date('2026-03-04T19:00:00-03:00');
const closed = new Date('2026-03-04T22:00:00-03:00');

const base: NewOrderInput = {
  shopId: doce!.id,
  clientOrderId: 'c1',
  customerName: 'Cliente Teste',
  phone: '(00) 90000-0000',
  mode: 'pickup',
  zoneId: null,
  address: '',
  paymentMethod: 'pix',
  items: [
    {
      productId: product('Bolo de chocolate').id,
      qty: 2,
      optionIds: [
        option('Bolo de chocolate', '2 kg'),
        option('Bolo de chocolate', 'Morangos'),
        option('Bolo de chocolate', 'Velinha'),
      ],
      note: '  Escrever parabéns  ',
    },
  ],
};

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as DomainError).code;
  }
  return null;
};

describe('preço', () => {
  it('soma variação e adicionais ao preço base e multiplica pela quantidade', () => {
    const quote = validateOrder(catalog, base, open);
    expect(quote.items[0]!.unitPriceCents).toBe(6800 + 5500 + 900 + 300);
    expect(quote.totalCents).toBe(2 * 13500);
    expect(quote.items[0]!.note).toBe('Escrever parabéns');
  });

  it('cobra a taxa do bairro apenas na entrega', () => {
    const zone = catalog.zones.find((z) => z.name === 'Vila Nova')!;
    const delivery = validateOrder(
      catalog,
      { ...base, mode: 'delivery', zoneId: zone.id, address: 'Rua Exemplo, 10' },
      open,
    );
    expect(delivery.deliveryFeeCents).toBe(1200);
    expect(delivery.totalCents).toBe(delivery.subtotalCents + 1200);
    expect(validateOrder(catalog, { ...base, zoneId: zone.id }, open).deliveryFeeCents).toBe(0);
  });

  it('não aceita bairro de outra loja', () => {
    const zone = catalog.zones.find((z) => z.shopId === lanches!.id)!;
    expect(
      codeOf(() =>
        validateOrder(catalog, { ...base, mode: 'delivery', zoneId: zone.id, address: 'Rua 1234' }, open),
      ),
    ).toBe('invalid_zone');
  });

  it('exige a escolha obrigatória e respeita o máximo do grupo', () => {
    const bolo = product('Bolo de chocolate').id;
    const price = (optionIds: string[]) => () =>
      priceItem(catalog, doce!.id, { productId: bolo, qty: 1, optionIds, note: '' });
    expect(codeOf(price([]))).toBe('option_count');
    expect(
      codeOf(price([option('Bolo de chocolate', '1 kg'), option('Bolo de chocolate', '2 kg')])),
    ).toBe('option_count');
    expect(codeOf(price([option('Burger clássico', 'Bacon')]))).toBe('invalid_option');
  });

  it('recusa quantidade fora do limite, produto pausado e loja fechada', () => {
    const item = base.items[0]!;
    expect(codeOf(() => priceItem(catalog, doce!.id, { ...item, qty: 0 }))).toBe('invalid_quantity');
    expect(codeOf(() => priceItem(catalog, doce!.id, { ...item, qty: 1.5 }))).toBe('invalid_quantity');
    const paused = {
      ...catalog,
      products: catalog.products.map((p) => (p.id === item.productId ? { ...p, active: false } : p)),
    };
    expect(codeOf(() => priceItem(paused, doce!.id, item))).toBe('product_unavailable');
    expect(codeOf(() => validateOrder(catalog, base, closed))).toBe('shop_closed');
    expect(codeOf(() => validateOrder(catalog, base, closed, { ignoreHours: true }))).toBeNull();
  });

  it('não aceita nome ou endereço em branco nem telefone sem dígitos', () => {
    const zone = catalog.zones.find((z) => z.shopId === doce!.id)!;
    const delivery = { ...base, mode: 'delivery' as const, zoneId: zone.id, address: 'Rua Exemplo, 1' };
    const code = (change: Partial<NewOrderInput>) =>
      codeOf(() => validateOrder(catalog, { ...delivery, ...change }, open));
    expect(code({})).toBeNull();
    expect(code({ customerName: '\n\t\u00a0' })).toBe('invalid_name');
    expect(code({ address: '\n\n\n\n\n\n' })).toBe('invalid_address');
    for (const phone of ['((((((((', '--------', '(00) 123-45']) {
      expect(code({ phone })).toBe('invalid_phone');
    }
    expect(code({ phone: '12345678' })).toBeNull();
  });

  it('valida os dados de quem pede', () => {
    expect(codeOf(() => validateOrder(catalog, { ...base, customerName: ' ' }, open))).toBe('invalid_name');
    expect(codeOf(() => validateOrder(catalog, { ...base, phone: 'abc' }, open))).toBe('invalid_phone');
    expect(codeOf(() => validateOrder(catalog, { ...base, items: [] }, open))).toBe('invalid_items');
  });
});
