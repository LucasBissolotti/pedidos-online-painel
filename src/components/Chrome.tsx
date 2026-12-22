'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useDemo } from '@/lib/demo-context';
import { Select } from './Select';

const LINKS = [
  { href: '/', label: 'Vitrine' },
  { href: '/carrinho/', label: 'Carrinho' },
  { href: '/painel/', label: 'Painel' },
  { href: '/seguranca/', label: 'Segurança' },
];

/** O painel usa a largura maior: aviso e cabeçalho acompanham, para as bordas alinharem. */
const useWrap = () => (usePathname().startsWith('/painel') ? 'wrap wide' : 'wrap');

export function DemoBanner() {
  const demo = useDemo();
  const wrap = useWrap();
  return (
    <aside className="demo-banner" aria-label="Aviso de demonstração">
      <div className={`${wrap} demo-banner-inner`}>
        <p>
          <strong>Demonstração fictícia:</strong> os pedidos ficam só neste navegador
          <span className="demo-detail">, sem banco de dados no servidor</span>.
        </p>
        <button type="button" className="link-button" disabled={!demo} onClick={() => void demo?.restore()}>
          Restaurar dados
        </button>
      </div>
    </aside>
  );
}

export function SiteHeader() {
  const demo = useDemo();
  const pathname = usePathname();
  const wrap = useWrap();
  const count = demo?.cart.reduce((sum, line) => sum + line.qty, 0) ?? 0;

  return (
    <header className="site-header">
      <div className={`${wrap} site-header-inner`}>
        <label className="shop-switcher">
          <span className="sr-only">Loja de demonstração</span>
          <Select
            hint="trocar loja"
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
          </Select>
        </label>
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
                    <span>{link.label}</span>
                    {link.href === '/carrinho/' && count > 0 && (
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

export function SiteFooter() {
  const wrap = useWrap();
  return (
    <footer className="site-footer">
      <div className={wrap}>
        <p>Projeto demonstrativo com dados fictícios. Login simulado, sem pagamento e sem envio de mensagens.</p>
        {/* nenhuma das licenças exige o crédito; ele fica à vista mesmo assim */}
        <Link href="/creditos/">Créditos das fotos</Link>
      </div>
    </footer>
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
    <p className="loading wrap" aria-busy="true">
      Carregando a demonstração…
    </p>
  );
}
