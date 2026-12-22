import type { Metadata } from 'next';
import { OrderBoard } from '@/components/OrderBoard';

export const metadata: Metadata = { title: 'Painel de pedidos' };

export default function Page() {
  return <OrderBoard />;
}
