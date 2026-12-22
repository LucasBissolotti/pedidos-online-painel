import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/Chrome';
import { Confirmation } from '@/components/Confirmation';

export const metadata: Metadata = { title: 'Pedido enviado' };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Confirmation />
    </Suspense>
  );
}
