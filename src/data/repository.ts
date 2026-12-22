import type { ArtKind, Catalog, NewOrderInput, Order, OrderStatus, Role } from '@/domain/types';
import type { Receipt } from '@/domain/summary';

export interface ProductDraft {
  /** ausente = produto novo */
  id?: string;
  categoryId: string;
  name: string;
  description: string;
  priceCents: number;
  active: boolean;
  /** foto escolhida no painel; ausente mantém a atual (ou fica sem foto, se for novo) */
  art?: ArtKind;
}

export interface CreateOrderResult {
  receipt: Receipt;
  duplicated: boolean;
}

/**
 * Contrato entre as telas e o armazenamento. Hoje só existe a implementação de
 * demonstração (localStorage); um adaptador para Supabase ainda não foi escrito.
 */
export interface OrderRepository {
  loadCatalog(): Promise<Catalog>;
  createOrder(input: NewOrderInput): Promise<CreateOrderResult>;
  listOrders(shopId: string, role: Role): Promise<Order[]>;
  updateStatus(shopId: string, orderId: string, next: OrderStatus, role: Role): Promise<void>;
  saveProduct(shopId: string, draft: ProductDraft, role: Role): Promise<void>;
  /** Somente demonstração: aceita pedidos fora do horário. */
  setIgnoreHours(shopId: string, value: boolean): Promise<void>;
  isIgnoringHours(shopId: string): Promise<boolean>;
  restore(): Promise<void>;
}
