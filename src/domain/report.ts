import { localParts } from './hours';
import type { Order } from './types';

export interface DaySales {
  date: string;
  orders: number;
  totalCents: number;
}

export interface TopProduct {
  productId: string;
  name: string;
  qty: number;
  totalCents: number;
}

export interface SalesReport {
  days: DaySales[];
  orderCount: number;
  totalCents: number;
  averageTicketCents: number;
  topProducts: TopProduct[];
  orders: Order[];
}

function shiftDate(dateKey: string, delta: number): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Vendas = pedidos não cancelados, agrupados pelo dia no fuso da loja. */
export function buildReport(
  orders: Order[],
  { now, days, timeZone }: { now: Date; days: number; timeZone: string },
): SalesReport {
  const today = localParts(now, timeZone).dateKey;
  const byDay = new Map<string, DaySales>();
  for (let i = days - 1; i >= 0; i--) {
    const date = shiftDate(today, -i);
    byDay.set(date, { date, orders: 0, totalCents: 0 });
  }

  const sold: Order[] = [];
  const products = new Map<string, TopProduct>();
  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const day = byDay.get(localParts(new Date(order.createdAt), timeZone).dateKey);
    if (!day) continue;
    day.orders += 1;
    day.totalCents += order.totalCents;
    sold.push(order);
    for (const item of order.items) {
      const entry = products.get(item.productId) ?? {
        productId: item.productId, name: item.name, qty: 0, totalCents: 0,
      };
      entry.qty += item.qty;
      entry.totalCents += item.qty * item.unitPriceCents;
      products.set(item.productId, entry);
    }
  }

  const totalCents = sold.reduce((sum, o) => sum + o.totalCents, 0);
  return {
    days: [...byDay.values()],
    orderCount: sold.length,
    totalCents,
    averageTicketCents: sold.length ? Math.round(totalCents / sold.length) : 0,
    topProducts: [...products.values()]
      .sort((a, b) => b.qty - a.qty || b.totalCents - a.totalCents || a.name.localeCompare(b.name))
      .slice(0, 5),
    orders: sold.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}
