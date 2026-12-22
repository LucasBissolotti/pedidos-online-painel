'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROLE_LABELS } from '@/domain/access';
import type { Role } from '@/domain/types';
import { useDemo } from '@/lib/demo-context';

const TABS = [
  { href: '/painel/', label: 'Pedidos', showsOrders: true },
  { href: '/painel/produtos/', label: 'Produtos', showsOrders: false },
  { href: '/painel/relatorio/', label: 'Relatório', showsOrders: true },
];

export function PanelShell({ children }: { children: React.ReactNode }) {
  const demo = useDemo();
  const pathname = usePathname();
  const current = TABS.find((tab) => tab.href === `${pathname.replace(/\/$/, '')}/`);

  return (
    <div className={`panel-page ${current?.href === '/painel/' ? 'is-kitchen' : ''}`}>
      <div className="panel-bar">
        <div className="wrap wide panel-bar-inner">
          {/* o nome da loja já está no cabeçalho, logo acima */}
          <p className="panel-title">Painel de pedidos</p>
          <nav aria-label="Painel">
            <ul className="tabs">
              {TABS.map((tab) => (
                <li key={tab.href}>
                  <Link href={tab.href} aria-current={tab === current ? 'page' : undefined}>
                    {tab.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <fieldset className="segmented role-switcher">
            <legend>Perfil (login simulado)</legend>
            {(['owner', 'staff'] as Role[]).map((role) => (
              <label key={role}>
                <input
                  type="radio"
                  name="role"
                  checked={demo?.role === role}
                  disabled={!demo}
                  onChange={() => {
                    demo?.setRole(role);
                    demo?.announce(`Perfil: ${ROLE_LABELS[role]} (login simulado).`);
                  }}
                />
                <span>{ROLE_LABELS[role]}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </div>
      <div className="wrap wide panel-body">
        {children}
        {current?.showsOrders && (
          <p className="hint demo-note">
            Pedidos de exemplo fictícios, gerados a partir da hora atual, mesmo com a loja fechada.
          </p>
        )}
      </div>
    </div>
  );
}
