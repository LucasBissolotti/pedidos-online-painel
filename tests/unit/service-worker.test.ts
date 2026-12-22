import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const scope = 'https://exemplo.test/pedidos-online-painel/';
const source = readFileSync(join(import.meta.dirname, '..', '..', 'public', 'sw.js'), 'utf8');

/** Executa o sw.js com um `self` e um `caches` de mentira e devolve o que a instalação pediu. */
async function install(precache: string[]) {
  const listeners = new Map<string, (event: { waitUntil(p: Promise<unknown>): void }) => void>();
  const requested: Request[] = [];
  const self = {
    registration: { scope },
    addEventListener: (type: string, listener: never) => listeners.set(type, listener),
    skipWaiting: async () => undefined,
  };
  const caches = {
    open: async () => ({ addAll: async (requests: Request[]) => void requested.push(...requests) }),
  };
  const code = source.replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(precache)};`);
  new Function('self', 'caches', code)(self, caches);

  let done: Promise<unknown> = Promise.resolve();
  listeners.get('install')!({ waitUntil: (promise) => (done = promise) });
  await done;
  return requested;
}

describe('service worker', () => {
  it('na instalação, confere cada arquivo com o servidor em vez de usar o cache do navegador', async () => {
    const requests = await install(['./', './painel/', './index.txt']);
    expect(requests.map((r) => r.url)).toEqual([scope, `${scope}painel/`, `${scope}index.txt`]);
    expect(requests.map((r) => r.cache)).toEqual(['no-cache', 'no-cache', 'no-cache']);
  });
});
