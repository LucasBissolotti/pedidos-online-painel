'use client';

import { Fragment, useRef, useState } from 'react';
import { buildCatalog } from '@/data/catalog';
import { buildDemoOrders } from '@/data/demo-orders';
import { demoUsers, type DemoUser } from '@/db/demo-users';
import { actingAs, setupDatabase, type SqlFile, type TransactionalRunner } from '@/db/setup';
import { ROLE_LABELS } from '@/domain/access';
import { formatCents } from '@/domain/money';
import { Select } from './Select';

interface Attempt {
  label: string;
  sql: string;
}

const catalog = buildCatalog();
const users = demoUsers(catalog);
const [doce, lanches] = catalog.shops as [
  (typeof catalog.shops)[number],
  (typeof catalog.shops)[number],
];
const lanchesProduct = catalog.products.find((p) => p.shopId === lanches.id)!;

const ATTEMPTS: Attempt[] = [
  {
    label: 'Ler pedidos da Lanches Modelo',
    sql: `select customer_name, status, total_cents\nfrom public.orders\nwhere shop_id = '${lanches.id}'\norder by created_at desc limit 5;`,
  },
  {
    label: 'Ler pedidos da Confeitaria Doce Exemplo',
    sql: `select customer_name, status, total_cents\nfrom public.orders\nwhere shop_id = '${doce.id}'\norder by created_at desc limit 5;`,
  },
  {
    label: 'Baixar preço na Lanches Modelo',
    sql: `update public.products set price_cents = 1\nwhere id = '${lanchesProduct.id}'\nreturning name, price_cents;`,
  },
  {
    label: 'Alterar o total de pedidos',
    sql: `update public.orders set total_cents = 1\nreturning id, total_cents;`,
  },
  {
    label: 'Ver faturamento da Lanches Modelo',
    sql: `select * from public.sales_by_day('${lanches.id}', 7);`,
  },
];

// produto sem escolha obrigatória, para o pedido adulterado passar pela validação
const plainProduct = catalog.products.find(
  (p) =>
    p.shopId === lanches.id &&
    !catalog.optionGroups.some((g) => g.productId === p.id && g.minSelect > 0),
)!;

ATTEMPTS.push({
  label: 'Pedido com preço de R$ 0,01',
  sql: `-- ${plainProduct.name}: o preço real é ${formatCents(plainProduct.priceCents)}
select public.create_order(
  '${lanches.id}', gen_random_uuid(),
  'Visitante', '(00) 90000-0000', 'pickup', null, '', 'pix',
  '[{"product_id": "${plainProduct.id}", "qty": 1, "price_cents": 1}]'::jsonb
) as resposta;`,
});

// a quebra de linha da resposta em JSON cai depois das vírgulas, não no meio das palavras
const jsonCell = (value: unknown) =>
  JSON.stringify(value)
    .split(',')
    .map((part, i) => (
      <Fragment key={i}>
        {i > 0 && (
          <>
            ,<wbr />
          </>
        )}
        {part}
      </Fragment>
    ));

const userLabel = (user: DemoUser) => `${ROLE_LABELS[user.role]} da ${user.shopName}`;

// o botão de carregar some: se o foco estava nele, vai para o primeiro controle do banco
// (quem já saiu para outro ponto da página durante o carregamento não é puxado de volta)
const focusIfLost = (element: HTMLSelectElement | null) => {
  if (document.activeElement === document.body) element?.focus();
};

type Outcome =
  | { kind: 'rows'; rows: Record<string, unknown>[] }
  | { kind: 'error'; message: string };

export function RlsPlayground({ stub, migrations }: { stub: string; migrations: SqlFile[] }) {
  const db = useRef<TransactionalRunner | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const [who, setWho] = useState(users[1]!.id);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function load() {
    if (status === 'loading') return;
    setStatus('loading');
    try {
      const { PGlite } = await import('@electric-sql/pglite');
      const instance = new PGlite() as unknown as TransactionalRunner;
      await setupDatabase(instance, { stub, migrations }, catalog, buildDemoOrders(catalog, new Date()));
      // deixa a loja aberta, para o teste de pedido funcionar a qualquer hora
      await instance.exec(`
        delete from public.opening_hours;
        insert into public.opening_hours
        select s.id, d, '00:00', '00:00' from public.shops s, generate_series(0, 6) d;
      `);
      db.current = instance;
      setStatus('ready');
    } catch (error) {
      console.error(error);
      setStatus('failed');
    }
  }

  async function execute() {
    if (!db.current) return;
    const sql = ATTEMPTS[attempt]!.sql;
    try {
      const rows = await actingAs(
        db.current,
        who === 'anon' ? { role: 'anon' } : { role: 'authenticated', userId: who },
        async (tx) => (await tx.query<Record<string, unknown>>(sql)).rows,
      );
      setOutcome({ kind: 'rows', rows });
    } catch (error) {
      setOutcome({ kind: 'error', message: (error as Error).message });
    }
  }

  if (status !== 'ready') {
    return (
      <div className="playground-start">
        <p>
          Carrega um PostgreSQL (PGlite) dentro do seu navegador, aplica as mesmas migrações e os
          dados de exemplo, e deixa você tentar furar as regras. O download tem alguns megabytes.
        </p>
        {/* aria-disabled: o foco fica no botão enquanto o banco carrega */}
        <button type="button" className="button primary" aria-disabled={status === 'loading'} onClick={load}>
          {status === 'loading' ? 'Carregando o banco…' : 'Carregar banco no navegador'}
        </button>
        {status === 'failed' && (
          <p className="alert" role="alert">
            Não foi possível iniciar o banco neste navegador. Os resultados dos testes acima
            continuam valendo.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="playground">
      <div className="playground-controls">
        <label className="field">
          <span>
            Quem está perguntando{' '}
            <span className="tag" aria-hidden="true">
              escolha na lista
            </span>
          </span>
          <Select ref={focusIfLost} value={who} onChange={(e) => { setWho(e.target.value); setOutcome(null); }}>
            <option value="anon">Visitante anônimo</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {userLabel(u)}
              </option>
            ))}
          </Select>
        </label>
        <label className="field">
          <span>
            O que tentar{' '}
            <span className="tag" aria-hidden="true">
              escolha na lista
            </span>
          </span>
          <Select value={attempt} onChange={(e) => { setAttempt(Number(e.target.value)); setOutcome(null); }}>
            {ATTEMPTS.map((a, i) => (
              <option key={a.label} value={i}>
                {a.label}
              </option>
            ))}
          </Select>
        </label>
        <button type="button" className="button primary" onClick={execute}>
          Executar
        </button>
      </div>
      <pre className="code" tabIndex={0} aria-label="SQL que será executado">
        {ATTEMPTS[attempt]!.sql}
      </pre>
      <div role="status" className="playground-result">
        {outcome?.kind === 'error' && (
          <p className="alert">
            <strong>O banco recusou:</strong> {outcome.message}
          </p>
        )}
        {outcome?.kind === 'rows' && outcome.rows.length === 0 && (
          <p className="notice">
            <strong>0 linhas.</strong> A regra de acesso não deixou este perfil ver nem alterar nada.
          </p>
        )}
        {outcome?.kind === 'rows' && outcome.rows.length > 0 && (
          <>
            <p>
              <strong>
                {outcome.rows.length} {outcome.rows.length === 1 ? 'linha' : 'linhas'}
              </strong>
            </p>
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Resultado">
              <table>
                <thead>
                  <tr>
                    {Object.keys(outcome.rows[0]!).map((key) => (
                      <th key={key} scope="col">
                        {key}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {outcome.rows.map((row, i) => (
                    <tr key={i}>
                      {Object.values(row).map((value, j) => (
                        <td key={j}>
                          {value instanceof Date
                            ? value.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
                            : typeof value === 'object'
                              ? jsonCell(value)
                              : String(value)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
