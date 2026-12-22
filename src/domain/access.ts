import { isOpenStatus } from './status';
import type { Order, Role } from './types';

/** Janela em que pedidos encerrados seguem visíveis para a operação (um turno). */
export const SHIFT_WINDOW_MS = 12 * 60 * 60 * 1000;

export const ROLE_LABELS: Record<Role, string> = { owner: 'Dono', staff: 'Atendente' };

export const canEditProducts = (role: Role) => role === 'owner';
export const canViewReports = (role: Role) => role === 'owner';

export const isRecent = (order: Order, now: Date) =>
  isOpenStatus(order.status) ||
  now.getTime() - new Date(order.statusChangedAt).getTime() <= SHIFT_WINDOW_MS;

/** Mesma regra da política de SELECT em orders. */
export const visibleOrders = (orders: Order[], role: Role, now: Date) =>
  role === 'owner' ? orders : orders.filter((order) => isRecent(order, now));
