import { canEditProducts, visibleOrders } from '@/domain/access';
import { DomainError } from '@/domain/errors';
import { validateOrder } from '@/domain/pricing';
import { canTransition } from '@/domain/status';
import { orderCode, type Receipt } from '@/domain/summary';
import type { Catalog, NewOrderInput, Order, OrderStatus, Role } from '@/domain/types';
import { buildCatalog } from './catalog';
import { buildDemoOrders } from './demo-orders';
import type { CreateOrderResult, OrderRepository, ProductDraft } from './repository';

export const STORAGE_KEY = 'pedidos-demo:v1';
const HOUR_MS = 60 * 60 * 1000;
/** Dados de exemplo intocados são renovados logo; os alterados, só depois de dias parados. */
const STALE_AFTER_MS = 12 * HOUR_MS;
const STALE_AFTER_CHANGE_MS = 48 * HOUR_MS;

interface DemoState {
  version: 2;
  seededAt: number;
  /** última alteração em pedidos ou produtos; null enquanto os dados estão como vieram */
  changedAt: number | null;
  catalog: Catalog;
  orders: Order[];
  ignoreHours: Record<string, boolean>;
}

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class LocalDemoRepository implements OrderRepository {
  private readonly storage: KeyValueStore;
  private readonly clock: () => Date;

  constructor(storage: KeyValueStore, clock: () => Date = () => new Date()) {
    this.storage = storage;
    this.clock = clock;
  }

  private seed(): DemoState {
    const now = this.clock();
    const catalog = buildCatalog();
    const state: DemoState = {
      version: 2,
      seededAt: now.getTime(),
      changedAt: null,
      catalog,
      orders: buildDemoOrders(catalog, now),
      ignoreHours: {},
    };
    this.write(state);
    return state;
  }

  private read(): DemoState {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const state = JSON.parse(raw) as DemoState;
        const now = this.clock().getTime();
        const stale = state.changedAt
          ? now - state.changedAt > STALE_AFTER_CHANGE_MS
          : now - state.seededAt > STALE_AFTER_MS;
        if (state.version === 2 && !stale) return state;
      } catch {
        // conteúdo corrompido: recomeça com os dados de exemplo
      }
    }
    return this.seed();
  }

  private write(state: DemoState): void {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  private change<T>(mutate: (state: DemoState) => T): T {
    const state = this.read();
    const result = mutate(state);
    state.changedAt = this.clock().getTime();
    this.write(state);
    return result;
  }

  async loadCatalog(): Promise<Catalog> {
    return this.read().catalog;
  }

  async createOrder(input: NewOrderInput): Promise<CreateOrderResult> {
    return this.change((state) => {
      const existing = state.orders.find(
        (o) => o.shopId === input.shopId && o.clientOrderId === input.clientOrderId,
      );
      if (existing) return { receipt: toReceipt(state.catalog, existing), duplicated: true };

      const now = this.clock();
      const quote = validateOrder(state.catalog, input, now, {
        ignoreHours: state.ignoreHours[input.shopId] ?? false,
      });
      const delivery = input.mode === 'delivery';
      const order: Order = {
        id: crypto.randomUUID(),
        shopId: input.shopId,
        clientOrderId: input.clientOrderId,
        customerName: input.customerName.trim(),
        phone: input.phone.trim(),
        mode: input.mode,
        zoneId: delivery ? input.zoneId : null,
        address: delivery ? input.address.trim() : '',
        paymentMethod: input.paymentMethod,
        deliveryFeeCents: quote.deliveryFeeCents,
        totalCents: quote.totalCents,
        status: 'new',
        createdAt: now.toISOString(),
        statusChangedAt: now.toISOString(),
        items: quote.items,
      };
      state.orders.push(order);
      return { receipt: toReceipt(state.catalog, order), duplicated: false };
    });
  }

  async listOrders(shopId: string, role: Role): Promise<Order[]> {
    const orders = this.read().orders.filter((o) => o.shopId === shopId);
    return visibleOrders(orders, role, this.clock());
  }

  async updateStatus(shopId: string, orderId: string, next: OrderStatus, role: Role): Promise<void> {
    this.change((state) => {
      const now = this.clock();
      const order = visibleOrders(state.orders, role, now).find(
        (o) => o.id === orderId && o.shopId === shopId,
      );
      if (!order) throw new DomainError('forbidden');
      if (!canTransition(order.status, next)) throw new DomainError('invalid_transition');
      order.status = next;
      order.statusChangedAt = now.toISOString();
    });
  }

  async saveProduct(shopId: string, draft: ProductDraft, role: Role): Promise<void> {
    if (!canEditProducts(role)) throw new DomainError('forbidden');
    this.change((state) => {
      const name = draft.name.trim();
      const description = draft.description.trim();
      const category = state.catalog.categories.find(
        (c) => c.id === draft.categoryId && c.shopId === shopId,
      );
      const price = draft.priceCents;
      if (
        !category || name.length < 1 || name.length > 80 || description.length > 240 ||
        !Number.isInteger(price) || price < 1 || price > 10_000_000
      ) {
        throw new DomainError('invalid_product');
      }
      const sameName = (other: string) => other.trim().toLowerCase() === name.toLowerCase();
      if (
        state.catalog.products.some(
          (p) => p.shopId === shopId && p.id !== draft.id && sameName(p.name),
        )
      ) {
        throw new DomainError('duplicate_product');
      }
      const fields = {
        categoryId: draft.categoryId, name, description, priceCents: price, active: draft.active,
        ...(draft.art && { art: draft.art }),
      };
      if (draft.id) {
        const product = state.catalog.products.find((p) => p.id === draft.id && p.shopId === shopId);
        if (!product) throw new DomainError('forbidden');
        Object.assign(product, fields);
      } else {
        state.catalog.products.push({
          id: crypto.randomUUID(),
          shopId,
          art: 'box',
          position: state.catalog.products.length,
          ...fields,
        });
      }
    });
  }

  async setIgnoreHours(shopId: string, value: boolean): Promise<void> {
    // preferência de exibição, não é alteração de dados: não adia a renovação do exemplo
    const state = this.read();
    state.ignoreHours[shopId] = value;
    this.write(state);
  }

  async isIgnoringHours(shopId: string): Promise<boolean> {
    return this.read().ignoreHours[shopId] ?? false;
  }

  async restore(): Promise<void> {
    this.storage.removeItem(STORAGE_KEY);
    this.seed();
  }
}

export function toReceipt(catalog: Catalog, order: Order): Receipt {
  return {
    orderId: order.id,
    code: orderCode(order.id),
    shopId: order.shopId,
    shopName: catalog.shops.find((s) => s.id === order.shopId)?.name ?? '',
    customerName: order.customerName,
    mode: order.mode,
    zoneName: catalog.zones.find((z) => z.id === order.zoneId)?.name ?? null,
    address: order.address,
    paymentMethod: order.paymentMethod,
    items: order.items,
    deliveryFeeCents: order.deliveryFeeCents,
    totalCents: order.totalCents,
  };
}
