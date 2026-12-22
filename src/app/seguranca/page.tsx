import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { RlsPlayground } from '@/components/RlsPlayground';
import report from '@/generated/security-report.json';

export const metadata: Metadata = { title: 'Segurança' };

// Lidos no build: são os mesmos arquivos que os testes executam.
const supabase = join(process.cwd(), 'supabase');
const migrations = readdirSync(join(supabase, 'migrations'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: readFileSync(join(supabase, 'migrations', name), 'utf8') }));
const stub = readFileSync(join(supabase, 'testing', 'supabase_stub.sql'), 'utf8');

const MATRIX: [action: string, visitor: string, staff: string, owner: string][] = [
  ['Ver o catálogo ativo', 'Sim', 'Sim', 'Sim'],
  ['Ver produtos pausados', 'Não', 'Sim', 'Sim'],
  ['Criar pedido (função create_order)', 'Sim', 'Sim', 'Sim'],
  ['Ler pedidos', 'Não', 'Abertos e últimas 12 h', 'Todos'],
  ['Mudar status do pedido', 'Não', 'Sim', 'Sim'],
  ['Alterar o total de um pedido', 'Não', 'Não', 'Não'],
  ['Criar, editar e pausar produtos', 'Não', 'Não', 'Sim'],
  ['Ver faturamento (sales_by_day)', 'Não', 'Não', 'Sim'],
  ['Qualquer dado privado de outra loja', 'Não', 'Não', 'Não'],
];

const groups = [...new Set(report.tests.map((t) => t.group))];
const generatedAt = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
}).format(new Date(report.generatedAt));

export default function Page() {
  return (
    <div className="wrap security">
      <header className="security-head">
        <h1>Segurança: quem pode ver o quê</h1>
        <div>
          <p className="lead">
            A regra mora no banco, não na tela. As migrações SQL usam privilégios e Row Level Security
            (RLS) do PostgreSQL, e o total de cada pedido é recalculado por uma função do banco.
          </p>
          <p className="notice">
            <span>
              <strong>O que é simulado aqui:</strong> esta página é estática. As telas de pedidos usam
              o armazenamento do navegador e o seletor de perfil é um login de mentira. A segurança
              real está nas migrações e é verificada pelos testes abaixo.
            </span>
          </p>
        </div>
      </header>

      <section className="chapter" aria-labelledby="matrix">
        <h2 id="matrix">Matriz de permissões</h2>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabela da matriz de permissões">
          <table className="matrix">
            <thead>
              <tr>
                <th scope="col">Ação</th>
                <th scope="col">Visitante</th>
                <th scope="col">Atendente</th>
                <th scope="col">Dono</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX.map(([action, ...cells]) => (
                <tr key={action}>
                  <th scope="row">{action}</th>
                  {cells.map((cell, i) => (
                    <td key={i} className={cell === 'Não' ? 'no' : 'yes'}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="chapter" aria-labelledby="results">
        <h2 id="results">Resultado dos testes de banco</h2>
        <div>
          <p className="test-summary">
            <strong>
              {report.passed} de {report.total} passaram
            </strong>{' '}
            <span className="muted">
              no PostgreSQL {report.postgres} (PGlite), executados em {generatedAt}, durante a geração
              desta versão do site.
            </span>
          </p>
          {groups.map((group) => {
            const tests = report.tests.filter((t) => t.group === group);
            return (
              <details key={group}>
                <summary>
                  <span>{group}</span> <span className="count">{tests.length}</span>
                </summary>
                <ul className="test-list">
                  {tests.map((t, i) => (
                    <li key={i} className={t.passed ? 'passed' : 'failed'}>
                      <span className="verdict">{t.passed ? 'passou' : 'falhou'}</span>{' '}
                      <span>{t.name}</span>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </section>

      <section className="chapter" aria-labelledby="try">
        <h2 id="try">Experimente furar as regras</h2>
        <RlsPlayground stub={stub} migrations={migrations} />
      </section>

      <section className="chapter" aria-labelledby="sql">
        <h2 id="sql">Políticas e funções</h2>
        <div>
          {migrations.map((m) => (
            <details key={m.name}>
              <summary>
                <span>{m.name}</span>
              </summary>
              <pre className="code" tabIndex={0}>
                {m.sql}
              </pre>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
