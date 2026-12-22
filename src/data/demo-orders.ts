import { priceItem, subtotalOf } from '@/domain/pricing';
import type { ArtKind, Catalog, FulfillmentMode, ItemSelection, Order, OrderStatus, Shop } from '@/domain/types';
import { fixedId } from './catalog';
import { createRandom, shuffled, type Random } from './random';

const NAMES = [
  'Ana P.', 'Bruno S.', 'Carla M.', 'Diego R.', 'Elisa T.', 'Fábio L.', 'Gabi N.', 'Heitor C.',
  'Íris V.', 'João B.', 'Lívia F.', 'Mauro D.', 'Nina A.', 'Otávio G.', 'Paula E.', 'Rafa O.',
];
const STREETS = ['Rua Exemplo', 'Rua das Amostras', 'Avenida Modelo', 'Travessa Fictícia'];
// observações por tipo de produto (cada loja tem os seus) e por modalidade
const PRODUCT_NOTES: Record<ArtKind, string[]> = {
  cake: ['É para um aniversário'],
  'carrot-cake': ['Pouca cobertura, por favor'],
  pie: ['É para um aniversário'],
  candy: ['É para uma festa'],
  cupcake: ['É para uma festa'],
  brownie: ['É para presente'],
  coffee: ['Pouco açúcar'],
  juice: ['Pouco açúcar', 'Sem gelo'],
  'juice-natural': ['Pouco açúcar', 'Sem gelo'],
  pudding: ['É para uma festa'],
  'hot-dog': ['Molho à parte'],
  cheesecake: ['É para um aniversário'],
  donut: ['É para uma festa'],
  milkshake: ['Bem gelado, por favor'],
  combo: ['Molho à parte'],
  burger: ['Sem cebola, por favor', 'Molho à parte'],
  'chicken-burger': ['Sem cebola, por favor', 'Molho à parte'],
  'veggie-burger': ['Sem cebola, por favor', 'Molho à parte'],
  fries: ['Pouco sal, por favor'],
  rings: ['Bem sequinhos, por favor'],
  soda: ['Bem gelado, por favor'],
  water: ['Sem gelo'],
  box: [],
};
const MODE_NOTES: Record<FulfillmentMode, string[]> = {
  delivery: ['Entregar na portaria', 'Tocar o interfone'],
  pickup: ['Outra pessoa vai retirar'],
};

export const noteOptions = (art: ArtKind, mode: FulfillmentMode): string[] => [
  ...PRODUCT_NOTES[art],
  ...MODE_NOTES[mode],
  'Caprichar na embalagem',
];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function randomSelection(catalog: Catalog, productId: string, random: Random): ItemSelection {
  const optionIds = catalog.optionGroups
    .filter((g) => g.productId === productId)
    .flatMap((group) => {
      const all = catalog.options.filter((o) => o.groupId === group.id);
      const count = group.minSelect || (random.next() < 0.3 ? 1 : 0);
      return shuffled(all, random).slice(0, count).map((o) => o.id);
    });
  return { productId, optionIds, qty: random.next() < 0.75 ? 1 : random.int(2, 3), note: '' };
}

function makeOrder(
  catalog: Catalog,
  shop: Shop,
  random: Random,
  sequence: number,
  status: OrderStatus,
  createdAt: number,
  statusChangedAt: number,
): Order {
  const products = catalog.products.filter((p) => p.shopId === shop.id && p.active);
  const zones = catalog.zones.filter((z) => z.shopId === shop.id);
  const itemCount = random.next() < 0.55 ? 1 : random.int(2, 3);
  const available = [...products];
  const items = Array.from({ length: itemCount }, () => {
    // favorece o começo do cardápio, para o "mais pedidos" ter o que mostrar; sem repetir produto
    const [product] = available.splice(Math.floor(random.next() ** 1.7 * available.length), 1);
    return priceItem(catalog, shop.id, randomSelection(catalog, product!.id, random));
  });
  // sorteada antes da modalidade, para o resto do exemplo não mudar; o texto depende dela
  const noteDraw = random.next() < 0.2 ? random.next() : null;
  const delivery = random.next() < 0.6;
  if (noteDraw !== null) {
    const { art } = products.find((p) => p.id === items[0]!.productId)!;
    const notes = noteOptions(art, delivery ? 'delivery' : 'pickup');
    items[0]!.note = notes[Math.floor(noteDraw * notes.length)]!;
  }
  const zone = delivery ? random.pick(zones) : null;
  const fee = zone?.feeCents ?? 0;
  const id = fixedId(7, sequence);

  return {
    id: `${id.slice(0, -6)}${Math.floor(random.next() * 0xffffff).toString(16).padStart(6, '0')}`,
    shopId: shop.id,
    clientOrderId: fixedId(8, sequence),
    customerName: random.pick(NAMES),
    phone: `(00) 90000-${String(random.int(0, 9999)).padStart(4, '0')}`,
    mode: delivery ? 'delivery' : 'pickup',
    zoneId: zone?.id ?? null,
    address: delivery ? `${random.pick(STREETS)}, ${random.int(10, 900)}` : '',
    paymentMethod: random.pick(['pix', 'pix', 'card', 'cash'] as const),
    deliveryFeeCents: fee,
    totalCents: subtotalOf(items) + fee,
    status,
    createdAt: new Date(createdAt).toISOString(),
    statusChangedAt: new Date(statusChangedAt).toISOString(),
    items,
  };
}

/** Pedidos de exemplo relativos a "agora": o quadro do turno e 29 dias de histórico. */
export function buildDemoOrders(catalog: Catalog, now: Date): Order[] {
  const orders: Order[] = [];
  const end = now.getTime();
  let sequence = 0;

  catalog.shops.forEach((shop, shopIndex) => {
    const random = createRandom(2024 + shopIndex);
    const add = (status: OrderStatus, createdAt: number, changedAt: number) => {
      sequence += 1;
      orders.push(makeOrder(catalog, shop, random, sequence, status, createdAt, changedAt));
    };

    for (let day = 29; day >= 1; day--) {
      const count = random.int(4, 9);
      for (let i = 0; i < count; i++) {
        const createdAt = end - day * DAY - random.int(0, 5 * 60) * 60_000;
        add(random.next() < 0.07 ? 'cancelled' : 'delivered', createdAt, createdAt + HOUR);
      }
    }

    const today: [OrderStatus, number, number][] = [
      ['delivered', 190, 140], ['delivered', 150, 100], ['delivered', 120, 75],
      ['cancelled', 95, 90], ['delivered', 80, 30],
      ['ready', 42, 6], ['preparing', 31, 24], ['preparing', 22, 15], ['new', 9, 9], ['new', 3, 3],
    ];
    for (const [status, created, changed] of today) {
      add(status, end - created * 60_000, end - changed * 60_000);
    }
  });

  return orders;
}
