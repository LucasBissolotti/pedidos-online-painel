import type { Metadata } from 'next';
import { Report } from '@/components/Report';

export const metadata: Metadata = { title: 'Relatório' };

export default function Page() {
  return <Report />;
}
