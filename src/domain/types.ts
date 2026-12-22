export interface Shop {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  timeZone: string;
}

export interface Category {
  id: string;
  shopId: string;
  name: string;
  position: number;
}

export type ArtKind =
  | 'cake' | 'carrot-cake' | 'pie' | 'candy' | 'cupcake' | 'brownie' | 'coffee' | 'juice'
  | 'burger' | 'chicken-burger' | 'veggie-burger' | 'fries' | 'rings' | 'soda' | 'juice-natural'
  | 'water' | 'pudding' | 'hot-dog'
  // fotos de reserva para produtos criados no painel
  | 'cheesecake' | 'donut' | 'milkshake' | 'combo' | 'box';

export interface Product {
  id: string;
  shopId: string;
  categoryId: string;
  name: string;
  description: string;
  art: ArtKind;
  priceCents: number;
  active: boolean;
  position: number;
}

export interface OptionGroup {
  id: string;
  shopId: string;
  productId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  position: number;
}

export interface ProductOption {
  id: string;
  shopId: string;
  groupId: string;
  name: string;
  priceDeltaCents: number;
  position: number;
}

export interface DeliveryZone {
  id: string;
  shopId: string;
  name: string;
  feeCents: number;
}

export interface OpeningHour {
  shopId: string;
  /** 0 = domingo ... 6 = sábado */
  weekday: number;
  /** "HH:MM". Se closes <= opens, o turno atravessa a meia-noite. */
  opens: string;
  closes: string;
}

export interface Catalog {
  shops: Shop[];
  categories: Category[];
  products: Product[];
  optionGroups: OptionGroup[];
  options: ProductOption[];
  zones: DeliveryZone[];
  hours: OpeningHour[];
}

export type FulfillmentMode = 'pickup' | 'delivery';
export type PaymentMethod = 'pix' | 'card' | 'cash';
export type OrderStatus = 'new' | 'preparing' | 'ready' | 'delivered' | 'cancelled';
export type Role = 'owner' | 'staff';

/** O que o navegador envia: escolhas, nunca preços. */
export interface ItemSelection {
  productId: string;
  qty: number;
  optionIds: string[];
  note: string;
}

export interface NewOrderInput {
  shopId: string;
  clientOrderId: string;
  customerName: string;
  phone: string;
  mode: FulfillmentMode;
  zoneId: string | null;
  address: string;
  paymentMethod: PaymentMethod;
  items: ItemSelection[];
}

export interface OrderItemOption {
  group: string;
  name: string;
  priceDeltaCents: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  unitPriceCents: number;
  qty: number;
  options: OrderItemOption[];
  note: string;
}

export interface Order {
  id: string;
  shopId: string;
  clientOrderId: string;
  customerName: string;
  phone: string;
  mode: FulfillmentMode;
  zoneId: string | null;
  address: string;
  paymentMethod: PaymentMethod;
  deliveryFeeCents: number;
  totalCents: number;
  status: OrderStatus;
  createdAt: string;
  statusChangedAt: string;
  items: OrderItem[];
}
