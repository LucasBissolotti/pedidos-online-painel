// Depois do `next build`: ajusta a exportação e injeta no service worker a lista de arquivos.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const out = 'out';
// o banco da tela Segurança (vários megabytes) só é baixado se a pessoa pedir
const MAX_BYTES = 1_000_000;

const listFiles = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

// No Windows, o Next grava os segmentos como pastas (__next.painel/__PAGE__.txt), mas o
// navegador pede __next.painel.__PAGE__.txt. No Linux os nomes já saem certos.
for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
  if (!entry.isDirectory() || !entry.name.startsWith('__next.')) continue;
  const dir = join(entry.parentPath, entry.name);
  for (const file of listFiles(dir)) {
    renameSync(file, `${dir}.${relative(dir, file).split(sep).join('.')}`);
  }
  rmSync(dir, { recursive: true });
}

const files = listFiles(out)
  .filter((file) => statSync(file).size <= MAX_BYTES)
  .map((file) => ({ file, url: relative(out, file).split(sep).join('/') }))
  .filter(({ url }) => url !== 'sw.js' && !url.startsWith('404') && !url.startsWith('_not-found'))
  .sort((a, b) => a.url.localeCompare(b.url));

const hash = createHash('sha256');
for (const { file, url } of files) hash.update(url).update(readFileSync(file));

const urls = files.map(({ url }) => `./${url.replace(/(^|\/)index\.html$/, '$1')}`);
const target = join(out, 'sw.js');
const source = readFileSync(target, 'utf8')
  .replace("const VERSION = 'dev';", `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
  .replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(urls)};`);
writeFileSync(target, source);
console.log(`Service worker: ${urls.length} arquivos para uso offline.`);
