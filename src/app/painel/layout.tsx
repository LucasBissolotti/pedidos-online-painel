import { PanelShell } from '@/components/PanelShell';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PanelShell>{children}</PanelShell>;
}
