import { DomainError } from './errors';
import { isOpenAt } from './hours';
import type {
  Catalog,
  FulfillmentMode,
  ItemSelection,
  NewOrderInput,
  OrderItem,
} from './types';

export interface Quote {
  items: OrderItem[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
}

const length = (text: string) => [...text].length;

/** Só dígitos, espaços, parênteses, + e -, com pelo menos 8 dígitos e até 20 caracteres. */
const isPhone = (text: string) =>
  /^[0-9 ()+-]{8,20}$/.test(text) && text.replace(/[^0-9]/g, '').length >= 8;

/** Calcula um item a partir do catálogo. Qualquer preço vindo de fora é irrelevante aqui. */
export function priceItem(catalog: Catalog, shopId: string, selection: ItemSelection): OrderItem {
  const { qty } = selection;
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw new DomainError('invalid_quantity');

  const note = selection.note.trim();
  if (length(note) > 200) throw new DomainError('invalid_note');

  const product = catalog.products.find(
    (p) => p.id === selection.productId && p.shopId === shopId && p.active,
  );
  if (!product) throw new DomainError('product_unavailable');

  const chosen = new Set(selection.optionIds);
  if (chosen.size !== selection.optionIds.length) throw new DomainError('invalid_option');

  const groups = catalog.optionGroups
    .filter((g) => g.productId === product.id)
    .sort((a, b) => a.position - b.position);

  const options = groups.flatMap((group) => {
    const picked = catalog.options
      .filter((o) => o.groupId === group.id && chosen.has(o.id))
      .sort((a, b) => a.position - b.position);
    return picked.map((o) => ({ group: group.name, name: o.name, priceDeltaCents: o.priceDeltaCents }));
  });
  if (options.length !== chosen.size) throw new DomainError('invalid_option');

  for (const group of groups) {
    const count = catalog.options.filter((o) => o.groupId === group.id && chosen.has(o.id)).length;
    if (count < group.minSelect || count > group.maxSelect) throw new DomainError('option_count');
  }

  const unitPriceCents = product.priceCents + options.reduce((sum, o) => sum + o.priceDeltaCents, 0);
  return { productId: product.id, name: product.name, unitPriceCents, qty, options, note };
}

export function deliveryFee(
  catalog: Catalog,
  shopId: string,
  mode: FulfillmentMode,
  zoneId: string | null,
): number {
  if (mode === 'pickup') return 0;
  const zone = catalog.zones.find((z) => z.id === zoneId && z.shopId === shopId);
  if (!zone) throw new DomainError('invalid_zone');
  return zone.feeCents;
}

export const subtotalOf = (items: OrderItem[]) =>
  items.reduce((sum, item) => sum + item.unitPriceCents * item.qty, 0);

/** Validação completa, na mesma ordem da função SQL create_order. */
export function validateOrder(
  catalog: Catalog,
  input: NewOrderInput,
  now: Date,
  options: { ignoreHours?: boolean } = {},
): Quote {
  const shop = catalog.shops.find((s) => s.id === input.shopId);
  if (!shop) throw new DomainError('invalid_shop');

  const name = input.customerName.trim();
  if (length(name) < 2 || length(name) > 80) throw new DomainError('invalid_name');
  if (!isPhone(input.phone.trim())) throw new DomainError('invalid_phone');
  if (input.mode !== 'pickup' && input.mode !== 'delivery') throw new DomainError('invalid_mode');
  if (!['pix', 'card', 'cash'].includes(input.paymentMethod)) throw new DomainError('invalid_payment');

  const hours = catalog.hours.filter((h) => h.shopId === shop.id);
  if (!options.ignoreHours && !isOpenAt(hours, now, shop.timeZone)) {
    throw new DomainError('shop_closed');
  }

  const deliveryFeeCents = deliveryFee(catalog, shop.id, input.mode, input.zoneId);
  if (input.mode === 'delivery') {
    const address = input.address.trim();
    if (length(address) < 5 || length(address) > 160) throw new DomainError('invalid_address');
  }

  if (input.items.length < 1 || input.items.length > 30) throw new DomainError('invalid_items');
  const items = input.items.map((item) => priceItem(catalog, shop.id, item));
  const subtotalCents = subtotalOf(items);
  return { items, subtotalCents, deliveryFeeCents, totalCents: subtotalCents + deliveryFeeCents };
}
