import { localParts } from './hours';
import { STATUS_LABELS } from './status';
import { MODE_LABELS, orderCode } from './summary';
import type { Order } from './types';

/** Protege contra injeção de fórmula em planilhas e escapa o separador. */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** Separador ";" e vírgula decimal, como o Excel em português espera. Sem dados pessoais. */
export function ordersToCsv(orders: Order[], timeZone: string): string {
  const header = ['data', 'hora', 'pedido', 'status', 'modalidade', 'itens', 'taxa_entrega', 'total'];
  const rows = orders.map((order) => {
    const local = localParts(new Date(order.createdAt), timeZone);
    const hh = String(Math.floor(local.minutes / 60)).padStart(2, '0');
    const mm = String(local.minutes % 60).padStart(2, '0');
    return [
      local.dateKey.split('-').reverse().join('/'),
      `${hh}:${mm}`,
      orderCode(order.id),
      STATUS_LABELS[order.status],
      MODE_LABELS[order.mode],
      order.items.map((i) => `${i.qty}x ${i.name}`).join(' | '),
      money(order.deliveryFeeCents),
      money(order.totalCents),
    ];
  });
  return `\ufeff${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
