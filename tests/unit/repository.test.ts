import { describe, expect, it } from 'vitest';
import { LocalDemoRepository, STORAGE_KEY, type KeyValueStore } from '@/data/local-repository';
import { buildReport } from '@/domain/report';
import type { NewOrderInput } from '@/domain/types';

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

async function setup(time = '2026-03-04T19:00:00-03:00') {
  const clock = { now: new Date(time) };
  const store = memoryStore();
  const repo = new LocalDemoRepository(store, () => clock.now);
  const catalog = await repo.loadCatalog();
  const shop = catalog.shops[0]!;
  const product = catalog.products.find((p) => p.name === 'Cupcake de baunilha')!;
  const input: NewOrderInput = {
    shopId: shop.id, clientOrderId: 'pedido-1', customerName: 'Cliente Teste',
    phone: '(00) 90000-0000', mode: 'pickup', zoneId: null, address: '', paymentMethod: 'pix',
    items: [{ productId: product.id, qty: 3, optionIds: [], note: '' }],
  };
  return { repo, store, clock, catalog, shop, product, input };
}

describe('repositório de demonstração', () => {
  it('recalcula o total e ignora qualquer preço enviado junto', async () => {
    const { repo, input } = await setup();
    const tampered = {
      ...input,
      totalCents: 1,
      items: [{ ...input.items[0]!, unitPriceCents: 1 }],
    };
    const { receipt } = await repo.createOrder(tampered);
    expect(receipt.totalCents).toBe(3 * 950);
  });

  it('não duplica o pedido repetido', async () => {
    const { repo, shop, input } = await setup();
    const before = (await repo.listOrders(shop.id, 'owner')).length;
    const first = await repo.createOrder(input);
    const second = await repo.createOrder(input);
    expect(second.duplicated).toBe(true);
    expect(second.receipt.orderId).toBe(first.receipt.orderId);
    expect(await repo.listOrders(shop.id, 'owner')).toHaveLength(before + 1);
  });

  it('aplica as transições e os limites do atendente', async () => {
    const { repo, shop, product, input } = await setup();
    const { receipt } = await repo.createOrder(input);
    await expect(repo.updateStatus(shop.id, receipt.orderId, 'delivered', 'staff')).rejects.toThrow(
      'não é permitida',
    );
    await repo.updateStatus(shop.id, receipt.orderId, 'preparing', 'staff');
    await expect(
      repo.saveProduct(shop.id, { ...product, priceCents: 1 }, 'staff'),
    ).rejects.toThrow('permissão');
  });

  it('não mexe em pedido ou produto de outra loja', async () => {
    const { repo, catalog, product, input } = await setup();
    const { receipt } = await repo.createOrder(input);
    const other = catalog.shops[1]!.id;
    await expect(repo.updateStatus(other, receipt.orderId, 'preparing', 'owner')).rejects.toThrow();
    await expect(repo.saveProduct(other, product, 'owner')).rejects.toThrow();
  });

  it('salva, pausa e restaura produtos', async () => {
    const { repo, shop, product, input } = await setup();
    await repo.saveProduct(shop.id, { ...product, active: false }, 'owner');
    await expect(repo.createOrder(input)).rejects.toThrow('indisponível');
    await repo.saveProduct(
      shop.id,
      { categoryId: product.categoryId, name: 'Pudim', description: '', priceCents: 1500, active: true },
      'owner',
    );
    expect((await repo.loadCatalog()).products.some((p) => p.name === 'Pudim')).toBe(true);
    await repo.restore();
    const restored = await repo.loadCatalog();
    expect(restored.products.some((p) => p.name === 'Pudim')).toBe(false);
    expect(restored.products.every((p) => p.active)).toBe(true);
  });

  it('recusa nome de produto repetido na loja e preço zero', async () => {
    const { repo, shop, product } = await setup();
    const draft = {
      categoryId: product.categoryId, name: ' torta de LIMÃO ', description: '',
      priceCents: 100, active: true,
    };
    await expect(repo.saveProduct(shop.id, draft, 'owner')).rejects.toThrow('Já existe um produto');
    await expect(
      repo.saveProduct(shop.id, { ...draft, name: 'Grátis', priceCents: 0 }, 'owner'),
    ).rejects.toThrow('maior que zero');
    // salvar o próprio produto de novo não conta como repetido
    await repo.saveProduct(shop.id, { ...product, priceCents: 1000 }, 'owner');
  });

  it('o relatório separa produtos diferentes que já tiveram o mesmo nome', async () => {
    const { repo, shop, product, input } = await setup();
    await repo.createOrder({ ...input, items: [{ ...input.items[0]!, qty: 50 }] });
    await repo.saveProduct(shop.id, { ...product, name: 'Cupcake antigo' }, 'owner');
    await repo.saveProduct(
      shop.id,
      { categoryId: product.categoryId, name: product.name, description: '', priceCents: 1, active: true },
      'owner',
    );
    const copy = (await repo.loadCatalog()).products.find((p) => p.priceCents === 1)!;
    await repo.createOrder({
      ...input,
      clientOrderId: 'pedido-2',
      items: [{ productId: copy.id, qty: 50, optionIds: [], note: '' }],
    });
    const report = buildReport(await repo.listOrders(shop.id, 'owner'), {
      now: new Date('2026-03-04T19:00:00-03:00'), days: 1, timeZone: shop.timeZone,
    });
    const same = report.topProducts.filter((p) => p.name === product.name);
    expect(same).toHaveLength(2);
    expect(new Set(report.topProducts.map((p) => p.productId)).size).toBe(report.topProducts.length);
  });

  it('renova dados intocados e antigos, mas preserva o que o visitante mudou', async () => {
    const { repo, store, clock, input } = await setup();
    const seededAt = () => (JSON.parse(store.getItem(STORAGE_KEY)!) as { seededAt: number }).seededAt;
    const first = seededAt();
    clock.now = new Date(clock.now.getTime() + 24 * 3600_000);
    await repo.loadCatalog();
    expect(seededAt()).toBeGreaterThan(first);

    await repo.createOrder(input);
    const afterChange = seededAt();
    clock.now = new Date(clock.now.getTime() + 24 * 3600_000);
    await repo.loadCatalog();
    expect(seededAt()).toBe(afterChange);

    // dias sem mexer: o exemplo volta a ser relativo à data atual
    clock.now = new Date(clock.now.getTime() + 25 * 3600_000);
    await repo.loadCatalog();
    expect(seededAt()).toBe(clock.now.getTime());
  });

  it('simular loja aberta não impede a renovação dos dados', async () => {
    const { repo, shop, store, clock } = await setup();
    await repo.setIgnoreHours(shop.id, true);
    expect(await repo.isIgnoringHours(shop.id)).toBe(true);
    clock.now = new Date(clock.now.getTime() + 13 * 3600_000);
    await repo.loadCatalog();
    expect((JSON.parse(store.getItem(STORAGE_KEY)!) as { seededAt: number }).seededAt).toBe(
      clock.now.getTime(),
    );
  });

  it('recomeça quando o armazenamento está corrompido', async () => {
    const { repo, store } = await setup();
    store.setItem(STORAGE_KEY, '{quebrado');
    expect((await repo.loadCatalog()).shops).toHaveLength(2);
  });
});
