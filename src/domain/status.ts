import type { OrderStatus } from './types';

export const STATUSES: OrderStatus[] = ['new', 'preparing', 'ready', 'delivered', 'cancelled'];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Novo',
  preparing: 'Em preparo',
  ready: 'Pronto',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

/** Espelha o gatilho orders_status_transition do banco. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to);

export const isOpenStatus = (status: OrderStatus) => TRANSITIONS[status].length > 0;
