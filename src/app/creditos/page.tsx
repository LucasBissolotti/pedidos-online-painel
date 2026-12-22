import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Créditos das fotos' };

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// Lido no build: a lista do site é a mesma de CREDITOS.md, sem cópia para ficar desatualizada.
const credits = readFileSync(join(process.cwd(), 'CREDITOS.md'), 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.startsWith('| `'))
  .map((line) => {
    const [file, title, author, source, license] = line
      .slice(1, -1)
      .split(' | ')
      .map((cell) => cell.trim());
    const link = (cell = '') => /\((?:<(.+?)>|(.+?))\)$/.exec(cell);
    return {
      file: file!.replaceAll('`', ''),
      title: title!,
      author: author!,
      source: link(source)?.[1] ?? '',
      license: { name: /^\[(.+?)\]/.exec(license!)?.[1] ?? license!, url: link(license)?.[2] ?? '' },
    };
  });

export default function Page() {
  return (
    <div className="wrap page credits">
      <h1>Créditos das fotos</h1>
      <p className="lead">
        São fotos CC0, de domínio público ou sob a Unsplash License. Foram recortadas,
        redimensionadas, convertidas para WebP sem metadados e, em alguns casos, tiveram luz e cor
        ajustadas.
      </p>
      <ul className="credit-list">
        {credits.map((credit) => (
          <li key={credit.file}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${base}/fotos/${credit.file}`} alt="" width={640} height={480} loading="lazy" />
            <div>
              <h2>
                <a href={credit.source}>{credit.title}</a>
              </h2>
              <p>por {credit.author}</p>
              <p>
                Licença: <a href={credit.license.url}>{credit.license.name}</a>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
