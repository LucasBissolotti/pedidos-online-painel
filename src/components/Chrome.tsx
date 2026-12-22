'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useDemo } from '@/lib/demo-context';
import { Icon } from './Icon';

const LINKS = [
  { href: '/', label: 'Vitrine', icon: 'store' },
  { href: '/carrinho/', label: 'Carrinho', icon: 'bag' },
  { href: '/painel/', label: 'Painel', icon: 'board' },
  { href: '/seguranca/', label: 'Segurança', icon: 'shield' },
] as const;

export function DemoBanner() {
  const demo = useDemo();
  return (
    <div className="demo-banner">
      <div className="container demo-banner-inner">
        <p>
          <strong>Demonstração fictícia:</strong> os pedidos ficam só neste navegador, sem banco de
          dados no servidor.
        </p>
        <button type="button" className="link-button" disabled={!demo} onClick={() => void demo?.restore()}>
          Restaurar dados
        </button>
      </div>
    </div>
  );
}

export function SiteHeader() {
  const demo = useDemo();
  const pathname = usePathname();
  const count = demo?.cart.reduce((sum, line) => sum + line.qty, 0) ?? 0;

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            {demo?.shop.name.charAt(0) ?? ''}
          </span>
          <label className="shop-switcher">
            <span>Loja de demonstração</span>
            <select
              value={demo?.shop.id ?? ''}
              disabled={!demo}
              onChange={(e) => {
                demo?.setShop(e.target.value);
                demo?.announce(
                  `Loja alterada para ${demo.catalog.shops.find((s) => s.id === e.target.value)?.name}.`,
                );
              }}
            >
              {demo?.catalog.shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <nav aria-label="Principal">
          <ul className="main-nav">
            {LINKS.map((link) => {
              const current =
                link.href === '/'
                  ? pathname === '/'
                  : `${pathname}/`.startsWith(link.href);
              return (
                <li key={link.href}>
                  <Link href={link.href} aria-current={current ? 'page' : undefined}>
                    <Icon name={link.icon} />
                    <span>{link.label}</span>
                    {link.icon === 'bag' && count > 0 && (
                      <span className="badge">
                        {count}
                        <span className="sr-only"> {count === 1 ? 'item' : 'itens'}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}

/**
 * Links como "Ver carrinho" somem junto com a tela em que estavam. Se o foco ficou
 * solto depois da navegação, ele vai para o conteúdo da nova tela.
 */
export function RouteFocus() {
  const pathname = usePathname();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (document.activeElement && document.activeElement !== document.body) return;
    document.getElementById('conteudo')?.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {
      // sem service worker o app continua funcionando, apenas não abre offline
    });
  }, []);
  return null;
}

export function Loading() {
  return (
    <p className="loading" aria-busy="true">
      Carregando a demonstração…
    </p>
  );
}
