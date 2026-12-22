import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@/data/catalog';
import { buildDemoOrders, noteOptions } from '@/data/demo-orders';
import type { ArtKind, FulfillmentMode } from '@/domain/types';

const catalog = buildCatalog();
const orders = buildDemoOrders(catalog, new Date('2026-03-04T19:00:00-03:00'));
const noted = orders.flatMap((order) =>
  order.items
    .filter((item) => item.note)
    .map((item) => ({
      note: item.note,
      mode: order.mode,
      shop: catalog.shops.find((s) => s.id === order.shopId)!.slug,
      art: catalog.products.find((p) => p.id === item.productId)!.art,
    })),
);

// o que não faz sentido em cada modalidade, em cada loja e em cada produto
const WRONG_MODE: Record<FulfillmentMode, RegExp> = {
  delivery: /retirar|retirada|balcão/i,
  pickup: /portaria|interfone|campainha|entreg/i,
};
const WRONG_SHOP: Record<string, RegExp> = {
  'doce-exemplo': /cebola|molho|\bsal\b|sequinhos/i,
  'lanches-modelo': /aniversário|festa|cobertura|presente/i,
};
const ONLY_FOR: [word: RegExp, arts: ArtKind[]][] = [
  [/cebola|molho/i, ['burger', 'chicken-burger', 'veggie-burger']],
  [/\bsal\b/i, ['fries']],
  [/açúcar/i, ['coffee', 'juice', 'juice-natural']],
  [/gelo|gelad/i, ['juice', 'juice-natural', 'soda', 'water']],
];

describe('observações dos pedidos de exemplo', () => {
  it('aparecem nas duas modalidades e nas duas lojas', () => {
    expect(new Set(noted.map((n) => `${n.shop} ${n.mode}`)).size).toBe(4);
  });

  it('combinam com a modalidade e com a loja', () => {
    for (const { note, mode, shop } of noted) {
      expect(note, `${shop}, ${mode}`).not.toMatch(WRONG_MODE[mode]);
      expect(note, `${shop}, ${mode}`).not.toMatch(WRONG_SHOP[shop]!);
    }
  });

  it('só usam opções coerentes para cada produto do cardápio', () => {
    for (const product of catalog.products) {
      const shop = catalog.shops.find((s) => s.id === product.shopId)!.slug;
      for (const mode of ['pickup', 'delivery'] as const) {
        for (const note of noteOptions(product.art, mode)) {
          expect(note, `${product.name}, ${mode}`).not.toMatch(WRONG_MODE[mode]);
          expect(note, `${product.name}, ${mode}`).not.toMatch(WRONG_SHOP[shop]!);
          for (const [word, arts] of ONLY_FOR) {
            if (word.test(note)) expect(arts, `${product.name}: ${note}`).toContain(product.art);
          }
        }
      }
    }
  });

  it('vêm das opções do produto e da modalidade', () => {
    for (const { note, art, mode } of noted) {
      expect(noteOptions(art, mode)).toContain(note);
    }
  });
});
