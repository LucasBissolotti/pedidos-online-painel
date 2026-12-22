'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { formatCents } from '@/domain/money';
import { describeOptions, MODE_LABELS, PAYMENT_LABELS, receiptText } from '@/domain/summary';
import { useDemo } from '@/lib/demo-context';
import { Loading } from './Chrome';
import { Icon } from './Icon';

// quem usa teclado ou leitor de tela cai direto no resultado do envio
const focusOnMount = (element: HTMLElement | null) => element?.focus();

export function Confirmation() {
  const demo = useDemo();
  const orderId = useSearchParams().get('id') ?? '';
  if (!demo) return <Loading />;

  const receipt = demo.findReceipt(orderId);
  if (!receipt) {
    return (
      <div className="empty">
        <h1>Pedido não encontrado</h1>
        <p className="muted">O resumo fica salvo só no navegador que enviou o pedido.</p>
        <Link className="button primary" href="/">
          Ir para a vitrine
        </Link>
      </div>
    );
  }

  const text = receiptText(receipt);
  const canShare = typeof navigator.share === 'function';

  return (
    <div className="confirmation">
      <span className="success-mark" aria-hidden="true">
        <Icon name="check" />
      </span>
      <h1 ref={focusOnMount} tabIndex={-1}>
        Pedido #{receipt.code} enviado
      </h1>
      <p className="muted">
        {receipt.shopName} já recebeu o pedido no painel desta demonstração.
      </p>

      <section className="panel receipt" aria-label="Resumo do pedido">
        <ul>
          {receipt.items.map((item, index) => (
            <li key={index}>
              <span>
                {item.qty}x {item.name}
                {item.options.length > 0 && <small>{describeOptions(item)}</small>}
                {item.note && <small>Obs.: {item.note}</small>}
              </span>
              <span>{formatCents(item.unitPriceCents * item.qty)}</span>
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

      <div className="button-row">
        <button
          type="button"
          className="button primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              demo.announce('Resumo copiado.');
            } catch {
              demo.announce('Não foi possível copiar neste navegador.');
            }
          }}
        >
          <Icon name="copy" />
          Copiar resumo
        </button>
        {canShare && (
          <button
            type="button"
            className="button"
            // o navegador rejeita a promessa quando a pessoa fecha o compartilhamento
            onClick={() => navigator.share({ text }).catch(() => undefined)}
          >
            <Icon name="share" />
            Compartilhar
          </button>
        )}
        <Link className="button" href="/painel/">
          Ver no painel
        </Link>
      </div>
    </div>
  );
}
