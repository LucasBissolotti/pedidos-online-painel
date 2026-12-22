'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { formatCents } from '@/domain/money';
import { describeOptions, MODE_LABELS, PAYMENT_LABELS, receiptText } from '@/domain/summary';
import { useDemo } from '@/lib/demo-context';
import { Loading } from './Chrome';
import { EmptyScreen } from './EmptyScreen';
import { ProductPhoto } from './ProductPhoto';

// quem usa teclado ou leitor de tela cai direto no resultado do envio
const focusOnMount = (element: HTMLElement | null) => element?.focus();

export function Confirmation() {
  const demo = useDemo();
  const orderId = useSearchParams().get('id') ?? '';
  if (!demo) return <Loading />;

  const receipt = demo.findReceipt(orderId);
  if (!receipt) {
    return (
      <EmptyScreen title="Pedido não encontrado">
        O resumo fica salvo só no navegador que enviou o pedido.
      </EmptyScreen>
    );
  }

  const text = receiptText(receipt);
  const canShare = typeof navigator.share === 'function';
  const shopSlug = demo.catalog.shops.find((s) => s.id === receipt.shopId)?.slug ?? demo.shop.slug;

  return (
    <div className="wrap page confirmation">
      <div className="confirmation-head">
        <h1 ref={focusOnMount} tabIndex={-1}>
          Pedido <span>#{receipt.code}</span> enviado
        </h1>
        <p>{receipt.shopName} já recebeu o pedido no painel desta demonstração.</p>
        <div className="button-row">
          <button
            type="button"
            className="button pop"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                demo.announce('Resumo copiado.');
              } catch {
                demo.announce('Não foi possível copiar neste navegador.');
              }
            }}
          >
            Copiar resumo
          </button>
          {canShare && (
            <button
              type="button"
              className="button ghost"
              // o navegador rejeita a promessa quando a pessoa fecha o compartilhamento
              onClick={() => navigator.share({ text }).catch(() => undefined)}
            >
              Compartilhar
            </button>
          )}
          <Link className="button ghost" href="/painel/">
            Ver no painel
          </Link>
        </div>
      </div>

      <section className="slip receipt" aria-label="Resumo do pedido">
        <ul>
          {receipt.items.map((item, index) => (
            <li key={index}>
              <ProductPhoto
                product={demo.catalog.products.find((p) => p.id === item.productId)}
                shopSlug={shopSlug}
                decorative
              />
              <span className="receipt-item">
                {item.qty}x {item.name}
                {item.options.length > 0 && <small>{describeOptions(item)}</small>}
                {item.note && <small>Obs.: {item.note}</small>}
              </span>
              <span className="receipt-price">{formatCents(item.unitPriceCents * item.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className="totals">
          <div>
            <dt>{MODE_LABELS[receipt.mode]}</dt>
            <dd>
              {receipt.mode === 'delivery'
                ? `${receipt.zoneName}: ${formatCents(receipt.deliveryFeeCents)}`
                : 'sem taxa'}
            </dd>
          </div>
          <div>
            <dt>Pagamento</dt>
            <dd>{PAYMENT_LABELS[receipt.paymentMethod]}</dd>
          </div>
          <div className="total">
            <dt>Total</dt>
            <dd>{formatCents(receipt.totalCents)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
