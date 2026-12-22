// Roda os testes de banco e grava o resultado real que a tela Segurança mostra.
// Se algum teste falhar, o build para aqui.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const raw = 'src/generated/vitest-db.json';
mkdirSync('src/generated', { recursive: true });

const run = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'tests/db', '--reporter=default', '--reporter=json', `--outputFile.json=${raw}`],
  { stdio: 'inherit' },
);
if (run.status !== 0) process.exit(run.status ?? 1);

const result = JSON.parse(readFileSync(raw, 'utf8'));
const db = new PGlite();
const { rows } = await db.query('show server_version');
await db.close();

const tests = result.testResults
  .flatMap((file) => file.assertionResults)
  .map((t) => ({ group: t.ancestorTitles.join(' · '), name: t.title, passed: t.status === 'passed' }));

writeFileSync(
  'src/generated/security-report.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      postgres: rows[0].server_version,
      total: tests.length,
      passed: tests.filter((t) => t.passed).length,
      tests,
    },
    null,
    2,
  ),
);
rmSync(raw);
