import { formatCents } from './money';
import type { FulfillmentMode, OrderItem, PaymentMethod } from './types';

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  card: 'Cartão na entrega ou retirada',
  cash: 'Dinheiro',
};

export const MODE_LABELS: Record<FulfillmentMode, string> = {
  pickup: 'Retirada',
  delivery: 'Entrega',
};

export interface Receipt {
  orderId: string;
  code: string;
  shopId: string;
  shopName: string;
  customerName: string;
  mode: FulfillmentMode;
  zoneName: string | null;
  address: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  deliveryFeeCents: number;
  totalCents: number;
}

export const orderCode = (orderId: string) => orderId.replace(/-/g, '').slice(-6).toUpperCase();

export const describeOptions = (item: OrderItem) => item.options.map((o) => o.name).join(', ');

/** Texto para copiar ou compartilhar. Não inclui telefone nem link com número. */
export function receiptText(receipt: Receipt): string {
  const lines = [`${receipt.shopName} - pedido #${receipt.code}`, ''];
  for (const item of receipt.items) {
    lines.push(`${item.qty}x ${item.name} - ${formatCents(item.unitPriceCents * item.qty)}`);
    if (item.options.length) lines.push(`   ${describeOptions(item)}`);
    if (item.note) lines.push(`   Obs.: ${item.note}`);
  }
  lines.push('');
  if (receipt.mode === 'delivery') {
    lines.push(`Entrega (${receipt.zoneName}): ${formatCents(receipt.deliveryFeeCents)}`);
    lines.push(`Endereço: ${receipt.address}`);
  } else {
    lines.push('Retirada no balcão');
  }
  lines.push(`Total: ${formatCents(receipt.totalCents)}`);
  lines.push(`Pagamento: ${PAYMENT_LABELS[receipt.paymentMethod]}`);
  lines.push(`Nome: ${receipt.customerName}`);
  return lines.join('\n');
}
