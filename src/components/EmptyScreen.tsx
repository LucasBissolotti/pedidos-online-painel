'use client';

import Link from 'next/link';
import { coverOf } from '@/data/photos';
import { useDemo } from '@/lib/demo-context';

/** Tela sem conteúdo: a capa da loja, o que aconteceu e o que fazer em seguida. */
export function EmptyScreen({
  title,
  titleRef,
  action,
  children,
}: {
  title: string;
  titleRef?: React.Ref<HTMLHeadingElement>;
  /** sem ação própria, o caminho é voltar ao cardápio */
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const cover = coverOf(useDemo()?.shop.slug ?? 'doce-exemplo');
  return (
    <div className="wrap empty-screen">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover.src} alt={cover.alt} width={960} height={600} />
      <div>
        <h1 ref={titleRef} tabIndex={-1}>
          {title}
        </h1>
        {children && <p className="lead">{children}</p>}
        {action ?? (
          <Link className="button primary" href="/">
            Ir para a vitrine
          </Link>
        )}
      </div>
    </div>
  );
}
