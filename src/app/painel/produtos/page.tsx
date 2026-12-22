import type { Metadata } from 'next';
import { ProductsManager } from '@/components/ProductsManager';

export const metadata: Metadata = { title: 'Produtos' };

export default function Page() {
  return <ProductsManager />;
}
