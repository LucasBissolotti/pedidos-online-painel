'use client';

import { useEffect, useRef, useState } from 'react';
import { photoLibrary, photoOf } from '@/data/photos';
import type { ProductDraft } from '@/data/repository';
import { canEditProducts } from '@/domain/access';
import { DomainError } from '@/domain/errors';
import { centsToInput, formatCents, parsePriceToCents } from '@/domain/money';
import type { Product } from '@/domain/types';
import { useDemo, type Demo } from '@/lib/demo-context';
import { Loading } from './Chrome';
import { ProductPhoto } from './ProductPhoto';
import { Select } from './Select';

export function ProductsManager() {
  const demo = useDemo();
  if (!demo) return <Loading />;
  return <Manager key={demo.shop.id} demo={demo} />;
}

function Manager({ demo }: { demo: Demo }) {
  const { catalog, shop, role } = demo;
  // undefined = formulário fechado; null = produto novo
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  // cada abertura monta um formulário novo: o "close" atrasado do anterior não fecha este
  const [opening, setOpening] = useState(0);
  const openForm = (product: Product | null) => {
    setEditing(product);
    setOpening((n) => n + 1);
  };
  const editable = canEditProducts(role);
  const categories = catalog.categories
    .filter((c) => c.shopId === shop.id)
    .sort((a, b) => a.position - b.position);
  const products = catalog.products.filter((p) => p.shopId === shop.id);

  async function save(draft: ProductDraft, message: string) {
    await demo.repo.saveProduct(shop.id, draft, role);
    await demo.refresh();
    demo.announce(message);
  }

  return (
    <>
      <div className="page-title">
        <h1>Produtos</h1>
        {editable && (
          <button type="button" className="button primary" onClick={() => openForm(null)}>
            Novo produto
          </button>
        )}
      </div>
      {!editable && (
        <p className="notice">
          O atendente vê os produtos, mas não cria, não edita, não pausa e não muda preço.
        </p>
      )}

      {categories.map((category) => (
        <section key={category.id} className="shelf" aria-labelledby={`p-${category.id}`}>
          <h2 id={`p-${category.id}`}>{category.name}</h2>
          <ul className="product-rows">
            {products
              .filter((p) => p.categoryId === category.id)
              .map((product) => (
                <li key={product.id} data-product={product.name} className={product.active ? '' : 'is-paused'}>
                  <ProductPhoto product={product} shopSlug={shop.slug} decorative />
                  <div className="product-row-info">
                    <h3>{product.name}</h3>
                    <p className="row-price">{formatCents(product.priceCents)}</p>
                  </div>
                  <span className={`status-pill ${product.active ? 'is-open' : 'is-closed'}`}>
                    {product.active ? 'Ativo' : 'Pausado'}
                  </span>
                  {editable && (
                    <div className="row-actions">
                      <button type="button" className="button small" onClick={() => openForm(product)}>
                        Editar<span className="sr-only"> {product.name}</span>
                      </button>
                      <button
                        type="button"
                        className="button small"
                        onClick={() =>
                          void save(
                            { ...product, active: !product.active },
                            `${product.name} ${product.active ? 'pausado' : 'reativado'}.`,
                          )
                        }
                      >
                        {product.active ? 'Pausar' : 'Reativar'}
                        <span className="sr-only"> {product.name}</span>
                      </button>
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}

      {editing !== undefined && editable && (
        <ProductForm
          key={opening}
          product={editing}
          others={products.filter((p) => p.id !== editing?.id)}
          shopSlug={shop.slug}
          categories={categories}
          onClose={() => setEditing(undefined)}
          onSave={(draft) => save(draft, `${draft.name} salvo.`)}
        />
      )}
    </>
  );
}

function ProductForm({
  product,
  others,
  shopSlug,
  categories,
  onClose,
  onSave,
}: {
  product: Product | null;
  /** os outros produtos da loja, para a mesma foto não se repetir */
  others: Product[];
  shopSlug: string;
  categories: { id: string; name: string }[];
  onClose(): void;
  onSave(draft: ProductDraft): Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? '');
  const [price, setPrice] = useState(product ? centsToInput(product.priceCents) : '');
  const [active, setActive] = useState(product?.active ?? true);
  const [art, setArt] = useState(product?.art ?? 'box');
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const priceCents = parsePriceToCents(price);
    if (priceCents === null) return setError('Informe o preço como 12,50.');
    try {
      await onSave({ id: product?.id, categoryId, name: name.trim(), description, priceCents, active, art });
      ref.current?.close();
    } catch (failure) {
      setError(failure instanceof DomainError ? failure.message : 'Não foi possível salvar.');
    }
  }

  return (
    <dialog ref={ref} className="dialog form-dialog" aria-labelledby="form-product-title" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog-body">
          <h2 id="form-product-title">{product ? 'Editar produto' : 'Novo produto'}</h2>
          <label className="field">
            <span>Nome</span>
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Descrição</span>
            <textarea rows={2} maxLength={240} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="field">
            <span>
              Categoria{' '}
              <span className="tag" aria-hidden="true">
                escolha na lista
              </span>
            </span>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>Preço base (R$)</span>
            <input value={price} inputMode="decimal" placeholder="0,00" onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label className="choice">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>Ativo na vitrine</span>
            <span className="choice-price" aria-hidden="true">
              {active ? 'Sim' : 'Não'}
            </span>
          </label>
          <fieldset className="photo-picker">
            <legend>Foto</legend>
            <div>
              {photoLibrary(shopSlug).map((key) => {
                // "sem foto" pode repetir: a imagem leva o nome de cada produto
                const usedBy = key === 'box' ? undefined : others.find((p) => p.art === key);
                return (
                  <label key={key} className={usedBy ? 'is-used' : undefined}>
                    <input
                      type="radio"
                      name="art"
                      checked={art === key}
                      disabled={Boolean(usedBy) && art !== key}
                      onChange={() => setArt(key)}
                    />
                    <ProductPhoto product={{ art: key, name: name.trim() }} shopSlug={shopSlug} decorative />
                    <span>{photoOf(key, shopSlug).label}</span>
                    {usedBy && <small>em uso em {usedBy.name}</small>}
                  </label>
                );
              })}
            </div>
          </fieldset>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="dialog-footer">
          <button type="button" className="button" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="button primary grow">
            Salvar
          </button>
        </div>
      </form>
    </dialog>
  );
}
