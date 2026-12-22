'use client';

import { useRef, useState } from 'react';
import { canViewReports } from '@/domain/access';
import { ordersToCsv } from '@/domain/csv';
import { formatCents } from '@/domain/money';
import { buildReport, type DaySales } from '@/domain/report';
import { useDemo, type Demo } from '@/lib/demo-context';
import { useOrders } from '@/lib/use-orders';
import { Loading } from './Chrome';
import { EmptyScreen } from './EmptyScreen';
import { ProductPhoto } from './ProductPhoto';

export function Report() {
  const demo = useDemo();
  // o botão "Entrar como dono" some: o título do relatório recebe o foco
  const focusTitle = useRef(false);
  if (!demo) return <Loading />;

  if (!canViewReports(demo.role)) {
    return (
      <EmptyScreen
        title="Relatório restrito"
        action={
          <button
            type="button"
            className="button primary"
            onClick={() => {
              focusTitle.current = true;
              demo.setRole('owner');
            }}
          >
            Entrar como dono (login simulado)
          </button>
        }
      >
        O faturamento é visível somente para o dono da loja.
      </EmptyScreen>
    );
  }
  return (
    <Sales
      demo={demo}
      titleRef={(element) => {
        if (!element || !focusTitle.current) return;
        focusTitle.current = false;
        element.focus();
      }}
    />
  );
}

const dayLabel = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Sales({ demo, titleRef }: { demo: Demo; titleRef: React.Ref<HTMLHeadingElement> }) {
  const orders = useOrders(demo);
  const [days, setDays] = useState(7);
  if (!orders) return <Loading />;
  const report = buildReport(orders, { now: demo.now, days, timeZone: demo.shop.timeZone });
  const topQty = report.topProducts[0]?.qty ?? 1;

  return (
    <>
      <div className="page-title">
        <h1 ref={titleRef} tabIndex={-1}>
          Relatório de vendas
        </h1>
        <div className="chips" role="group" aria-label="Período">
          {[7, 30].map((n) => (
            <button key={n} type="button" className="chip" aria-pressed={days === n} onClick={() => setDays(n)}>
              {n} dias
            </button>
          ))}
        </div>
        <button
          type="button"
          className="button"
          disabled={!report.orderCount}
          onClick={() => download(`vendas-${demo.shop.slug}-${days}d.csv`, ordersToCsv(report.orders, demo.shop.timeZone))}
        >
          Baixar CSV
        </button>
      </div>
      <p className="hint">Considera todos os pedidos não cancelados do período.</p>

      <dl className="stats">
        <div>
          <dt>Vendas</dt>
          <dd>{formatCents(report.totalCents)}</dd>
        </div>
        <div>
          <dt>Pedidos</dt>
          <dd>{report.orderCount}</dd>
        </div>
        <div>
          <dt>Ticket médio</dt>
          <dd>{formatCents(report.averageTicketCents)}</dd>
        </div>
      </dl>

      {report.orderCount === 0 ? (
        <div className="empty">
          <p>Ainda não há vendas neste período.</p>
        </div>
      ) : (
        <div className="report-grid">
          <section className="report-block" aria-labelledby="by-day">
            <h2 id="by-day">Vendas por dia</h2>
            <BarChart days={report.days} />
          </section>
          <section className="report-block" aria-labelledby="top">
            <h2 id="top">Mais pedidos</h2>
            <ol className="top-products">
              {report.topProducts.map((p) => (
                <li key={p.productId}>
                  <ProductPhoto
                    product={demo.catalog.products.find((product) => product.id === p.productId)}
                    shopSlug={demo.shop.slug}
                    decorative
                  />
                  <span className="top-name">{p.name}</span>
                  <span className="muted">
                    {p.qty} un. · {formatCents(p.totalCents)}
                  </span>
                  <span className="meter" aria-hidden="true">
                    <span style={{ width: `${(p.qty / topQty) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </>
  );
}

function BarChart({ days }: { days: DaySales[] }) {
  const [active, setActive] = useState<DaySales | null>(null);
  const max = Math.max(...days.map((d) => d.totalCents), 1);
  const shown = active ?? days.at(-1)!;
  const every = days.length > 10 ? 5 : 1;

  return (
    <>
      <p className="chart-readout" aria-hidden="true">
        <strong>{formatCents(shown.totalCents)}</strong> em {dayLabel(shown.date)} · {shown.orders}{' '}
        {shown.orders === 1 ? 'pedido' : 'pedidos'}
      </p>
      <div className="chart" aria-hidden="true" onMouseLeave={() => setActive(null)}>
        {days.map((day, i) => (
          <div
            key={day.date}
            className={`chart-slot ${shown.date === day.date ? 'is-active' : ''}`}
            onMouseEnter={() => setActive(day)}
          >
            <span className="chart-track">
              <span className="chart-bar" style={{ height: `${(day.totalCents / max) * 100}%` }} />
            </span>
            <span className="chart-label">{(days.length - 1 - i) % every === 0 ? dayLabel(day.date) : ''}</span>
          </div>
        ))}
      </div>
      <details>
        <summary>Ver como tabela</summary>
        <table>
          <caption className="sr-only">Vendas por dia</caption>
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Pedidos</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{dayLabel(day.date)}</th>
                <td>{day.orders}</td>
                <td>{formatCents(day.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
