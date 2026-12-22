import type { NewOrderInput, OrderStatus } from '@/domain/types';
import type { SqlRunner } from './setup';

export interface CreateOrderRow {
  order_id: string;
  total_cents: number;
  status: OrderStatus;
  duplicated: boolean;
}

/** Chama a função SQL. `rawItems` permite aos testes enviar campos a mais (preço adulterado). */
export async function callCreateOrder(
  db: SqlRunner,
  input: NewOrderInput,
  rawItems?: unknown[],
): Promise<CreateOrderRow> {
  const items =
    rawItems ??
    input.items.map((i) => ({
      product_id: i.productId, qty: i.qty, option_ids: i.optionIds, note: i.note,
    }));
  const { rows } = await db.query<{ result: CreateOrderRow }>(
    `select public.create_order($1, $2, $3, $4, $5, $6, $7, $8, $9::text::jsonb) as result`,
    [
      input.shopId, input.clientOrderId, input.customerName, input.phone, input.mode,
      input.zoneId, input.address, input.paymentMethod, JSON.stringify(items),
    ],
  );
  return rows[0]!.result;
}
