'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { coverOf } from '@/data/photos';
import { isOpenAt, openingLabel } from '@/domain/hours';
import { formatCents } from '@/domain/money';
import { priceItem } from '@/domain/pricing';
import type { Product } from '@/domain/types';
import { useDemo, type Demo } from '@/lib/demo-context';
import { Loading } from './Chrome';
import { ProductDialog } from './ProductDialog';
import { ProductPhoto } from './ProductPhoto';

const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function Storefront() {
  const demo = useDemo();
  if (!demo) return <Loading />;
  // a chave zera busca e filtro ao trocar de loja
  return <ShopWindow key={demo.shop.id} demo={demo} />;
}

export function cartTotals(demo: Demo) {
  return demo.cart.reduce(
    (totals, line) => {
      try {
        const item = priceItem(demo.catalog, demo.shop.id, line);
        totals.count += item.qty;
        totals.cents += item.qty * item.unitPriceCents;
      } catch {
        // item indisponível: aparece sinalizado no carrinho
      }
      return totals;
    },
    { count: 0, cents: 0 },
  );
}

function ShopWindow({ demo }: { demo: Demo }) {
  const { catalog, shop, now } = demo;
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  // cada abertura monta um diálogo novo: o "close" atrasado do anterior não fecha este
  const [opening, setOpening] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const hours = catalog.hours.filter((h) => h.shopId === shop.id);
  const open = isOpenAt(hours, now, shop.timeZone);
  const accepting = open || demo.ignoreHours;
  const categories = catalog.categories
    .filter((c) => c.shopId === shop.id)
    .sort((a, b) => a.position - b.position);
  const fees = catalog.zones.filter((z) => z.shopId === shop.id).map((z) => z.feeCents);
  const needle = fold(query.trim());
  const visible = catalog.products
    .filter((p) => p.shopId === shop.id && p.active)
    .filter((p) => !categoryId || p.categoryId === categoryId)
    .filter((p) => !needle || fold(`${p.name} ${p.description}`).includes(needle))
    .sort((a, b) => a.position - b.position);
  const totals = cartTotals(demo);
  const cover = coverOf(shop.slug);
  const inCart = [...new Set(demo.cart.map((line) => line.productId))]
    .slice(0, 3)
    .map((id) => catalog.products.find((p) => p.id === id));

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <div className="hero-title">
            <h1>{shop.name}</h1>
            <p className="hero-tagline">{shop.tagline}</p>
          </div>
          <div className="shop-meta">
            <span className={`status-pill ${accepting ? 'is-open' : 'is-closed'}`}>
              {demo.ignoreHours && !open ? 'Aberto (simulação)' : openingLabel(hours, now, shop.timeZone)}
            </span>
            <span>
              Retirada sem taxa · Entrega a partir de{' '}
              <span className="nowrap">{formatCents(Math.min(...fees))}</span>
            </span>
            {!open && (
              <button
                type="button"
                className="button pop small"
                onClick={async () => {
                  await demo.repo.setIgnoreHours(shop.id, !demo.ignoreHours);
                  await demo.refresh();
                }}
              >
                {demo.ignoreHours ? 'Voltar ao horário real' : 'Simular loja aberta'}
              </button>
            )}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hero-photo" src={cover.src} alt={cover.alt} width={960} height={600} fetchPriority="high" />
      </section>

      <div className="filters">
        <div className="wrap filters-inner">
          <div className="chips" role="group" aria-label="Categorias">
            {[{ id: '', name: 'Tudo' }, ...categories].map((c) => (
              <button
                key={c.id}
                type="button"
                className="chip"
                aria-pressed={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="search">
            <label>
              <span>Buscar</span>
              <span className="sr-only"> no cardápio</span>
              <input
                ref={searchRef}
                type="search"
                value={query}
                placeholder="no cardápio"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {query && (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                Limpar<span className="sr-only"> a busca</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="wrap menu">
        <p className="sr-only" role="status">
          {needle ? `${visible.length} produtos encontrados` : ''}
        </p>

        {visible.length === 0 && (
          <div className="empty">
            <p className="empty-title">
              Nada encontrado{query.trim() ? ` para “${query.trim()}”` : ' nesta categoria'}.
            </p>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                setQuery('');
                setCategoryId('');
                // o botão some junto com o aviso: o foco vai para a busca
                searchRef.current?.focus();
              }}
            >
              Ver o cardápio completo
            </button>
          </div>
        )}

        {categories.map((category, categoryIndex) => {
          const products = visible.filter((p) => p.categoryId === category.id);
          if (!products.length) return null;
          return (
            <section key={category.id} aria-labelledby={`cat-${category.id}`}>
              <h2 id={`cat-${category.id}`} className="category-title">
                {category.name}
              </h2>
              <ul className="product-grid">
                {products.map((product) => {
                  const varies = catalog.optionGroups.some(
                    (g) =>
                      g.productId === product.id &&
                      g.minSelect > 0 &&
                      catalog.options.some((o) => o.groupId === g.id && o.priceDeltaCents > 0),
                  );
                  return (
                    <li key={product.id} className="product-card">
                      <span className="card-photo">
                        <ProductPhoto product={product} shopSlug={shop.slug} eager={categoryIndex === 0} />
                      </span>
                      <div className="product-info">
                        <h3>
                          {/* o botão cobre o cartão inteiro (ver .stretched) */}
                          <button
                            type="button"
                            className="stretched"
                            onClick={() => {
                              setSelected(product);
                              setOpening((n) => n + 1);
                            }}
                          >
                            {product.name}
                          </button>
                        </h3>
                        <p className="muted">{product.description}</p>
                      </div>
                      <p className="price-tag">
                        {varies && <span className="from">a partir de </span>}
                        <span>{formatCents(product.priceCents)}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {totals.count > 0 && (
          <Link className="cart-bar" href="/carrinho/">
            <span className="cart-thumbs" aria-hidden="true">
              {inCart.map((product, i) => (
                <ProductPhoto key={i} product={product} shopSlug={shop.slug} decorative />
              ))}
            </span>
            <span className="cart-bar-label">
              Ver carrinho{' '}
              <span className="nowrap">
                ({totals.count} {totals.count === 1 ? 'item' : 'itens'})
              </span>
            </span>
            <strong>{formatCents(totals.cents)}</strong>
          </Link>
        )}
      </div>

      {selected && (
        <ProductDialog
          key={opening}
          catalog={catalog}
          product={selected}
          onClose={() => setSelected(null)}
          onAdd={(selection) => {
            demo.addToCart(selection);
            demo.announce(`${selection.qty}x ${selected.name} adicionado ao carrinho.`);
          }}
        />
      )}
    </>
  );
}
