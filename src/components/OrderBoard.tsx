'use client';

import { useEffect, useRef, useState } from 'react';
import { isRecent } from '@/domain/access';
import { DomainError } from '@/domain/errors';
import { formatCents } from '@/domain/money';
import { isOpenStatus, STATUS_LABELS, STATUSES } from '@/domain/status';
import { describeOptions, orderCode, PAYMENT_LABELS } from '@/domain/summary';
import type { Order, OrderStatus } from '@/domain/types';
import { useDemo, type Demo } from '@/lib/demo-context';
import { useOrders } from '@/lib/use-orders';
import { Loading } from './Chrome';

const ADVANCE_LABELS: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: 'preparing', label: 'Iniciar preparo' },
  preparing: { to: 'ready', label: 'Marcar pronto' },
  ready: { to: 'delivered', label: 'Marcar entregue' },
};

function timeAgo(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 48 * 60) return `há ${Math.floor(minutes / 60)} h`;
  return `há ${Math.floor(minutes / 1440)} dias`;
}

export function OrderBoard() {
  const demo = useDemo();
  if (!demo) return <Loading />;
  return <Board demo={demo} />;
}

function Board({ demo }: { demo: Demo }) {
  const all = useOrders(demo);
  const pendingFocus = useRef('');
  const board = useRef<HTMLDivElement>(null);
  // no celular, Entregue e Cancelado começam recolhidas
  const [expanded, setExpanded] = useState<OrderStatus[]>([]);
  const expand = (status: OrderStatus) =>
    setExpanded((current) => (current.includes(status) ? current : [...current, status]));

  // o cartão muda de coluna: o foco do teclado vai junto
  useEffect(() => {
    if (!pendingFocus.current) return;
    const card = board.current?.querySelector<HTMLElement>(`[data-order="${pendingFocus.current}"] h3`);
    if (!card) return;
    pendingFocus.current = '';
    card.focus();
  }, [all]);

  if (!all) return <Loading />;
  const orders = all.filter((order) => isRecent(order, demo.now));

  async function move(order: Order, to: OrderStatus) {
    try {
      await demo.repo.updateStatus(demo.shop.id, order.id, to, demo.role);
      pendingFocus.current = order.id;
      // o cartão precisa estar visível para receber o foco
      expand(to);
      await demo.refresh();
      demo.announce(`Pedido #${orderCode(order.id)} movido para ${STATUS_LABELS[to]}.`);
    } catch (error) {
      demo.announce(error instanceof DomainError ? error.message : 'Não foi possível mudar o status.');
    }
  }

  function jumpTo(status: OrderStatus) {
    if (!isOpenStatus(status)) expand(status);
    const title = document.getElementById(`col-${status}`);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start' });
  }

  const columns = STATUSES.map((status) => ({
    status,
    column: orders
      .filter((o) => o.status === status)
      .sort((a, b) =>
        isOpenStatus(status)
          ? a.createdAt.localeCompare(b.createdAt)
          : b.statusChangedAt.localeCompare(a.statusChangedAt),
      ),
  }));

  return (
    <>
      <h1 className="sr-only">Pedidos</h1>
      {/* só no celular, onde as colunas ficam empilhadas */}
      <nav className="board-jump" aria-label="Colunas do quadro">
        {columns.map(({ status, column }) => (
          <button key={status} type="button" data-status={status} onClick={() => jumpTo(status)}>
            <strong>{column.length}</strong> <span>{STATUS_LABELS[status]}</span>
          </button>
        ))}
      </nav>
      <div className="board" ref={board}>
        {columns.map(({ status, column }) => {
          const collapsible = !isOpenStatus(status) && column.length > 0;
          const collapsed = collapsible && !expanded.includes(status);
          return (
            <section
              key={status}
              className={`column ${collapsed ? 'is-collapsed' : ''}`}
              data-status={status}
              aria-labelledby={`col-${status}`}
            >
              <h2 id={`col-${status}`} tabIndex={-1}>
                <span>{STATUS_LABELS[status]}</span> <span className="count">{column.length}</span>
              </h2>
              {collapsible && (
                <button
                  type="button"
                  className="column-toggle"
                  aria-expanded={!collapsed}
                  onClick={() =>
                    setExpanded((current) =>
                      collapsed ? [...current, status] : current.filter((s) => s !== status),
                    )
                  }
                >
                  {collapsed ? 'Mostrar' : 'Recolher'}
                  <span className="sr-only"> {STATUS_LABELS[status]}</span>
                </button>
              )}
              {column.length === 0 && <p className="column-empty">Nenhum pedido aqui.</p>}
              <ul>
                {column.map((order) => (
                  <li key={order.id}>
                    <OrderCard order={order} demo={demo} onMove={move} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="hint">
        Entregues e cancelados aparecem por 12 horas.{' '}
        {demo.role === 'owner'
          ? 'O histórico completo alimenta o Relatório.'
          : 'O atendente não acessa o histórico nem o faturamento.'}
      </p>
    </>
  );
}

function OrderCard({
  order,
  demo,
  onMove,
}: {
  order: Order;
  demo: Demo;
  onMove(order: Order, to: OrderStatus): Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wentBack = useRef(false);

  // "Voltar" some ao fechar a confirmação: o foco retorna para "Cancelar"
  useEffect(() => {
    if (confirming || !wentBack.current) return;
    wentBack.current = false;
    cancelRef.current?.focus();
  }, [confirming]);
  const code = orderCode(order.id);
  const next = ADVANCE_LABELS[order.status];
  const zone = demo.catalog.zones.find((z) => z.id === order.zoneId)?.name;

  return (
    <article className="order-card" data-order={order.id}>
      <header>
        <h3 tabIndex={-1}>#{code}</h3>
        <time dateTime={order.createdAt}>{timeAgo(order.createdAt, demo.now)}</time>
      </header>
      <p className="order-customer">
        <strong>{order.customerName}</strong>
        <span>{order.mode === 'delivery' ? `Entrega · ${zone ?? ''}` : 'Retirada'}</span>
      </p>
      <ul className="order-items">
        {order.items.map((item, index) => (
          <li key={index}>
            <span className="qty">{item.qty}x</span>{' '}
            <span>
              {item.name}
              {item.options.length > 0 && <small>{describeOptions(item)}</small>}
              {item.note && <small className="note">Obs.: {item.note}</small>}
            </span>
          </li>
        ))}
      </ul>
      {order.address && isOpenStatus(order.status) && <p className="order-address">{order.address}</p>}
      <p className="order-total">
        <span>{PAYMENT_LABELS[order.paymentMethod].split(' ')[0]}</span>
        <strong>{formatCents(order.totalCents)}</strong>
      </p>
      {next && !confirming && (
        <div className="order-actions">
          <button type="button" className="button primary small" onClick={() => onMove(order, next.to)}>
            {next.label}
            <span className="sr-only"> (pedido {code})</span>
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="link-button danger"
            onClick={() => setConfirming(true)}
          >
            Cancelar<span className="sr-only"> pedido {code}</span>
          </button>
        </div>
      )}
      {next && confirming && (
        <div className="order-actions" role="group" aria-label={`Cancelar o pedido ${code}?`}>
          <p>Cancelar este pedido?</p>
          <button type="button" className="button danger small" onClick={() => onMove(order, 'cancelled')}>
            Sim, cancelar
          </button>
          <button
            type="button"
            className="button small"
            autoFocus
            onClick={() => {
              wentBack.current = true;
              setConfirming(false);
            }}
          >
            Voltar
          </button>
        </div>
      )}
    </article>
  );
}
