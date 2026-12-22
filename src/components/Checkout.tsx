'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { DomainError } from '@/domain/errors';
import { isOpenAt, openingLabel } from '@/domain/hours';
import { formatCents } from '@/domain/money';
import { priceItem, subtotalOf } from '@/domain/pricing';
import { describeOptions, MODE_LABELS, PAYMENT_LABELS } from '@/domain/summary';
import type { FulfillmentMode, OrderItem, PaymentMethod } from '@/domain/types';
import { useDemo, type Demo } from '@/lib/demo-context';
import { Loading } from './Chrome';
import { EmptyScreen } from './EmptyScreen';
import { ProductPhoto } from './ProductPhoto';
import { Select } from './Select';
import { Stepper } from './Stepper';

export function Checkout() {
  const demo = useDemo();
  if (!demo) return <Loading />;
  return <CheckoutForm key={demo.shop.id} demo={demo} />;
}

function CheckoutForm({ demo }: { demo: Demo }) {
  const { catalog, shop, cart } = demo;
  const router = useRouter();
  // o mesmo id vale para todas as tentativas desta tela: reenviar não duplica o pedido
  const [clientOrderId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [mode, setMode] = useState<FulfillmentMode>('pickup');
  const [zoneId, setZoneId] = useState('');
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState<PaymentMethod>('pix');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const itemsTitleRef = useRef<HTMLHeadingElement>(null);
  const emptyTitleRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const removed = useRef(false);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  // o botão "Remover" some com o item: o foco vai para o título da lista (ou do carrinho vazio)
  useEffect(() => {
    if (!removed.current) return;
    removed.current = false;
    (itemsTitleRef.current ?? emptyTitleRef.current)?.focus();
  }, [cart]);

  const zones = catalog.zones.filter((z) => z.shopId === shop.id);
  const zone = zones.find((z) => z.id === zoneId);
  const hours = catalog.hours.filter((h) => h.shopId === shop.id);
  const accepting = demo.ignoreHours || isOpenAt(hours, demo.now, shop.timeZone);

  const lines = cart.map((line) => {
    let item: OrderItem | null = null;
    try {
      item = priceItem(catalog, shop.id, line);
    } catch {
      item = null;
    }
    const product = catalog.products.find((p) => p.id === line.productId);
    return { line, item, product, name: item?.name ?? product?.name ?? 'Produto' };
  });
  const available = lines.every((l) => l.item);
  const subtotal = subtotalOf(lines.flatMap((l) => (l.item ? [l.item] : [])));
  const fee = mode === 'delivery' ? (zone?.feeCents ?? 0) : 0;

  if (!cart.length) {
    return (
      <EmptyScreen title="Seu carrinho está vazio" titleRef={emptyTitleRef}>
        Escolha algo no cardápio de {shop.name}.
      </EmptyScreen>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSending(true);
    try {
      const { receipt } = await demo.repo.createOrder({
        shopId: shop.id,
        clientOrderId,
        customerName: name,
        phone,
        mode,
        zoneId: mode === 'delivery' ? zoneId || null : null,
        address,
        paymentMethod: payment,
        items: cart.map(({ productId, qty, optionIds, note }) => ({ productId, qty, optionIds, note })),
      });
      demo.saveReceipt(receipt);
      await demo.refresh();
      router.push(`/pedido/?id=${receipt.orderId}`);
      demo.clearCart();
    } catch (failure) {
      setSending(false);
      setError(failure instanceof DomainError ? failure.message : 'Não foi possível enviar o pedido.');
    }
  }

  return (
    <div className="wrap page">
      <h1>Carrinho e fechamento</h1>
      <div className="checkout">
        <section className="cart" aria-labelledby="items-title">
          <h2 id="items-title" ref={itemsTitleRef} tabIndex={-1}>
            Seus itens
          </h2>
          <ul className="cart-lines">
            {lines.map(({ line, item, product, name: productName }) => (
              <li key={line.id}>
                <ProductPhoto product={product} shopSlug={shop.slug} decorative />
                <div className="cart-line-info">
                  <h3>{productName}</h3>
                  {item ? (
                    <>
                      {item.options.length > 0 && <p className="muted">{describeOptions(item)}</p>}
                      {item.note && <p className="muted">Obs.: {item.note}</p>}
                    </>
                  ) : (
                    <p className="error-text">Indisponível no momento. Remova para continuar.</p>
                  )}
                </div>
                <p className="price">{item ? formatCents(item.unitPriceCents * item.qty) : ''}</p>
                <div className="cart-line-actions">
                  <Stepper value={line.qty} label={productName} onChange={(q) => demo.setLineQty(line.id, q)} />
                  <button
                    type="button"
                    className="link-button danger"
                    onClick={() => {
                      removed.current = true;
                      demo.removeLine(line.id);
                      demo.announce(`${productName} removido do carrinho.`);
                    }}
                  >
                    Remover<span className="sr-only"> {productName}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/" className="more-link">
            Adicionar mais itens
          </Link>
        </section>

        <form className="slip" onSubmit={submit} aria-labelledby="form-title" noValidate>
          <h2 id="form-title">Seus dados</h2>
          <label className="field">
            <span>Nome</span>
            <input
              ref={nameRef}
              value={name}
              maxLength={80}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Telefone</span>
            <input
              value={phone}
              maxLength={20}
              inputMode="tel"
              autoComplete="off"
              placeholder="(00) 90000-0000"
              aria-describedby="phone-hint"
              onChange={(e) => setPhone(e.target.value)}
            />
            <small id="phone-hint">É uma demonstração: use um número inventado.</small>
          </label>

          <fieldset className="segmented">
            <legend>Como receber</legend>
            {(['pickup', 'delivery'] as const).map((value) => (
              <label key={value}>
                <input type="radio" name="mode" checked={mode === value} onChange={() => setMode(value)} />
                <span>{MODE_LABELS[value]}</span>
              </label>
            ))}
          </fieldset>

          {mode === 'delivery' && (
            <>
              <label className="field">
                <span>Bairro</span>
                <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                  <option value="">Escolha o bairro</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({formatCents(z.feeCents)})
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field">
                <span>Endereço</span>
                <input
                  value={address}
                  maxLength={160}
                  autoComplete="off"
                  placeholder="Rua, número e complemento"
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
            </>
          )}

          <fieldset className="option-group payment">
            <legend>Pagamento</legend>
            {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((value) => (
              <label key={value} className="choice">
                <input type="radio" name="payment" checked={payment === value} onChange={() => setPayment(value)} />
                <span>{PAYMENT_LABELS[value]}</span>
              </label>
            ))}
            <p className="hint">Apenas informativo: nada é cobrado por aqui.</p>
          </fieldset>

          <dl className="totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{formatCents(subtotal)}</dd>
            </div>
            {mode === 'delivery' && (
              <div>
                <dt>Taxa de entrega</dt>
                <dd>{zone ? formatCents(fee) : 'escolha o bairro'}</dd>
              </div>
            )}
            <div className="total">
              <dt>Total</dt>
              <dd>{formatCents(subtotal + fee)}</dd>
            </div>
          </dl>

          {error && (
            <p className="alert" role="alert" tabIndex={-1} ref={errorRef}>
              {error}
            </p>
          )}
          {!accepting && (
            <p className="alert">
              {openingLabel(hours, demo.now, shop.timeZone)}.{' '}
              <button
                type="button"
                className="link-button"
                onClick={async () => {
                  await demo.repo.setIgnoreHours(shop.id, true);
                  await demo.refresh();
                  // o aviso some com o botão: o foco volta para o formulário
                  nameRef.current?.focus();
                }}
              >
                Simular loja aberta
              </button>
            </p>
          )}
          <button type="submit" className="button primary block" disabled={!accepting || !available || sending}>
            Enviar pedido
          </button>
        </form>
      </div>
    </div>
  );
}
