'use client';

import { useEffect, useState } from 'react';
import type { Order } from '@/domain/types';
import type { Demo } from './demo-context';

/** Pedidos que o perfil atual pode ver na loja atual; null enquanto carrega. */
export function useOrders({ repo, shop, role, revision }: Demo): Order[] | null {
  const key = `${shop.id}:${role}`;
  const [loaded, setLoaded] = useState<{ key: string; orders: Order[] } | null>(null);

  useEffect(() => {
    let active = true;
    void repo.listOrders(shop.id, role).then((orders) => {
      if (active) setLoaded({ key, orders });
    });
    return () => {
      active = false;
    };
  }, [repo, shop.id, role, revision, key]);

  // nunca mostra, nem por um instante, a lista de outra loja ou de outro perfil
  return loaded?.key === key ? loaded.orders : null;
}
