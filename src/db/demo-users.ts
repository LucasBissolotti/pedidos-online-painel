import { fixedId } from '@/data/catalog';
import type { Catalog, Role } from '@/domain/types';

export interface DemoUser {
  id: string;
  shopId: string;
  shopName: string;
  role: Role;
}

/** Um dono e um atendente por loja. Contas fictícias, usadas só no PGlite. */
export function demoUsers(catalog: Catalog): DemoUser[] {
  return catalog.shops.flatMap((shop, index) =>
    (['owner', 'staff'] as const).map((role, r) => ({
      id: fixedId(9, index * 2 + r + 1),
      shopId: shop.id,
      shopName: shop.name,
      role,
    })),
  );
}
