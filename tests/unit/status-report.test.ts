import { describe, expect, it } from 'vitest';
import { visibleOrders } from '@/domain/access';
import { csvCell, ordersToCsv } from '@/domain/csv';
import { formatCents, parsePriceToCents } from '@/domain/money';
import { buildReport } from '@/domain/report';
import { canTransition, STATUSES } from '@/domain/status';
import { receiptText } from '@/domain/summary';
import type { Order, OrderStatus } from '@/domain/types';

const tz = 'America/Sao_Paulo';
const now = new Date('2026-03-10T15:00:00-03:00');

const order = (
  id: string,
  status: OrderStatus,
  createdAt: string,
  totalCents: number,
  qty = 1,
): Order => ({
  id,
  shopId: 's',
  clientOrderId: id,
  customerName: 'Cliente Teste',
  phone: '(00) 90000-0000',
  mode: 'pickup',
  zoneId: null,
  address: '',
  paymentMethod: 'pix',
  deliveryFeeCents: 0,
  totalCents,
  status,
  createdAt,
  statusChangedAt: createdAt,
  items: [{ productId: 'p1', name: 'Brownie', unitPriceCents: totalCents / qty, qty, options: [], note: '' }],
});

const orders = [
  order('a', 'delivered', '2026-03-10T10:00:00-03:00', 2000, 2),
  order('b', 'new', '2026-03-10T14:50:00-03:00', 1000),
  order('c', 'cancelled', '2026-03-10T11:00:00-03:00', 9000),
  order('d', 'delivered', '2026-03-09T23:30:00-03:00', 3000, 3),
  order('e', 'delivered', '2026-02-01T12:00:00-03:00', 5000),
];

describe('transições de status', () => {
  it('só permite avançar um passo ou cancelar o que está em aberto', () => {
    const allowed = STATUSES.flatMap((from) =>
      STATUSES.filter((to) => canTransition(from, to)).map((to) => `${from}>${to}`),
    );
    expect(allowed).toEqual([
      'new>preparing', 'new>cancelled', 'preparing>ready', 'preparing>cancelled',
      'ready>delivered', 'ready>cancelled',
    ]);
  });
});

describe('visibilidade por perfil', () => {
  it('o atendente não recebe o histórico encerrado', () => {
    expect(visibleOrders(orders, 'owner', now)).toHaveLength(5);
    expect(visibleOrders(orders, 'staff', now).map((o) => o.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('relatório', () => {
  const report = buildReport(orders, { now, days: 7, timeZone: tz });

  it('soma por dia local, sem cancelados nem pedidos fora do período', () => {
    expect(report.days).toHaveLength(7);
    expect(report.days.at(-1)).toEqual({ date: '2026-03-10', orders: 2, totalCents: 3000 });
    expect(report.days.at(-2)).toEqual({ date: '2026-03-09', orders: 1, totalCents: 3000 });
    expect(report.days[0]).toEqual({ date: '2026-03-04', orders: 0, totalCents: 0 });
    expect(report.totalCents).toBe(6000);
    expect(report.averageTicketCents).toBe(2000);
    expect(report.topProducts).toEqual([{ productId: 'p1', name: 'Brownie', qty: 6, totalCents: 6000 }]);
  });

  it('tem ticket médio zero quando não há vendas', () => {
    expect(buildReport([], { now, days: 7, timeZone: tz }).averageTicketCents).toBe(0);
  });

  it('gera CSV para planilha em português, sem dados pessoais', () => {
    const csv = ordersToCsv(report.orders, tz);
    expect(csv.startsWith('\ufeffdata;hora;pedido;status')).toBe(true);
    expect(csv).toContain('09/03/2026;23:30;D;Entregue;Retirada;3x Brownie;0,00;30,00');
    expect(csv).not.toContain('Cliente Teste');
    expect(csv).not.toContain('90000');
  });

  it('neutraliza fórmulas e escapa separadores no CSV', () => {
    expect(csvCell('=SOMA(A1)')).toBe("'=SOMA(A1)");
    expect(csvCell('a;b "c"')).toBe('"a;b ""c"""');
  });
});

describe('dinheiro e resumo', () => {
  it('lê preços digitados em português', () => {
    expect(parsePriceToCents('12,5')).toBe(1250);
    expect(parsePriceToCents('R$ 1.234,56')).toBe(123456);
    expect(parsePriceToCents('9')).toBe(900);
    expect(parsePriceToCents('9.50')).toBeNull();
    expect(parsePriceToCents('-1')).toBeNull();
    expect(formatCents(123456)).toBe('R$ 1.234,56');
  });

  it('monta o resumo do pedido sem telefone', () => {
    const text = receiptText({
      orderId: 'x', code: 'ABC123', shopId: 's', shopName: 'Lanches Modelo',
      customerName: 'Cliente Teste', mode: 'delivery', zoneName: 'Centro',
      address: 'Rua Exemplo, 1', paymentMethod: 'cash', items: orders[0]!.items,
      deliveryFeeCents: 500, totalCents: 2500,
    });
    expect(text).toContain('pedido #ABC123');
    expect(text).toContain('Entrega (Centro): R$ 5,00');
    expect(text).toContain('Total: R$ 25,00');
    expect(text).not.toContain('90000');
  });
});
