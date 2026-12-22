'use client';

import { useEffect, useRef, useState } from 'react';
import { DomainError } from '@/domain/errors';
import { formatCents } from '@/domain/money';
import { priceItem } from '@/domain/pricing';
import type { Catalog, ItemSelection, Product } from '@/domain/types';
import { ProductPhoto } from './ProductPhoto';
import { Stepper } from './Stepper';

interface Props {
  catalog: Catalog;
  product: Product;
  onClose(): void;
  onAdd(selection: ItemSelection): void;
}

export function ProductDialog({ catalog, product, onClose, onAdd }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const groups = catalog.optionGroups
    .filter((g) => g.productId === product.id)
    .sort((a, b) => a.position - b.position);
  const optionsOf = (groupId: string) =>
    catalog.options.filter((o) => o.groupId === groupId).sort((a, b) => a.position - b.position);

  // escolhas obrigatórias já começam com a primeira opção marcada
  const [chosen, setChosen] = useState<string[]>(() =>
    groups.flatMap((g) => optionsOf(g.id).slice(0, g.minSelect).map((o) => o.id)),
  );
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const selection: ItemSelection = { productId: product.id, qty, optionIds: chosen, note: note.trim() };
  let totalCents: number | null = null;
  let problem = '';
  try {
    const item = priceItem(catalog, product.shopId, selection);
    totalCents = item.unitPriceCents * item.qty;
  } catch (error) {
    problem = (error as DomainError).message;
  }

  const close = () => ref.current?.close();
  const shopSlug = catalog.shops.find((s) => s.id === product.shopId)!.slug;

  return (
    <dialog
      ref={ref}
      className="dialog product-dialog"
      aria-labelledby="product-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && close()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (totalCents === null) return;
          onAdd(selection);
          close();
        }}
      >
        {/* fora da área que rola: continua à mão no fim das opções */}
        <button type="button" className="dialog-close" onClick={close}>
          Fechar
        </button>
        <div className="dialog-body">
          <div className="dialog-side">
            <ProductPhoto product={product} shopSlug={shopSlug} eager />
            <div className="dialog-heading">
              <h2 id="product-title">{product.name}</h2>
              <p>{product.description}</p>
              <p className="price">{formatCents(product.priceCents)}</p>
            </div>
          </div>
          <div className="dialog-options">
            {groups.map((group) => {
              const radio = group.minSelect === 1 && group.maxSelect === 1;
              const inGroup = optionsOf(group.id);
              const count = inGroup.filter((o) => chosen.includes(o.id)).length;
              return (
                <fieldset key={group.id} className="option-group">
                  <legend>
                    {group.name}{' '}
                    <span className="tag">{group.minSelect > 0 ? 'obrigatório' : 'opcional'}</span>
                  </legend>
                  {inGroup.map((option) => {
                    const checked = chosen.includes(option.id);
                    return (
                      <label key={option.id} className="choice">
                        <input
                          type={radio ? 'radio' : 'checkbox'}
                          name={group.id}
                          checked={checked}
                          disabled={!radio && !checked && count >= group.maxSelect}
                          onChange={() =>
                            setChosen((current) => {
                              if (radio) {
                                const others = current.filter((id) => !inGroup.some((o) => o.id === id));
                                return [...others, option.id];
                              }
                              return checked
                                ? current.filter((id) => id !== option.id)
                                : [...current, option.id];
                            })
                          }
                        />
                        <span className="choice-name">
                          <span>{option.name}</span>
                          {/* reforço visual da caixa marcada; o leitor de tela já anuncia o estado */}
                          {!radio && checked && (
                            <span className="choice-state" aria-hidden="true">
                              adicionado
                            </span>
                          )}
                        </span>
                        <span className="choice-price">
                          {option.priceDeltaCents > 0 ? `+ ${formatCents(option.priceDeltaCents)}` : ''}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              );
            })}

            <label className="field">
              <span>Observação (opcional)</span>
              <textarea
                rows={2}
                maxLength={200}
                value={note}
                placeholder="Ex.: sem cebola"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="dialog-footer">
          <Stepper value={qty} label={product.name} onChange={setQty} />
          <button type="submit" className="button primary grow" disabled={totalCents === null}>
            {totalCents === null ? problem : `Adicionar · ${formatCents(totalCents)}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}
