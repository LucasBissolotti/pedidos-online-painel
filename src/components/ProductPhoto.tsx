import { photoOf } from '@/data/photos';
import type { Product } from '@/domain/types';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .slice(0, 2)
    .map((word) => [...word][0]!.toUpperCase())
    .join('');

/**
 * Foto do produto. Em miniaturas ao lado do nome, `decorative` evita repetir a informação.
 * Sem foto escolhida, a imagem da casa leva o nome do produto por cima, para dois itens
 * novos não ficarem iguais.
 */
export function ProductPhoto({
  product,
  shopSlug,
  decorative = false,
  eager = false,
}: {
  product: Pick<Product, 'art'> & { name?: string } | undefined;
  shopSlug: string;
  decorative?: boolean;
  eager?: boolean;
}) {
  const art = product?.art ?? 'box';
  const photo = photoOf(art, shopSlug);
  const named = art === 'box' && product?.name ? product.name : '';
  const image = (
    // exportação estática: os arquivos já saem dimensionados, sem o otimizador do Next
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={named ? undefined : 'photo'}
      src={photo.src}
      alt={decorative ? '' : photo.alt}
      width={640}
      height={480}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
  if (!named) return image;
  return (
    <span className="photo photo-named">
      {image}
      {/* o nome já está escrito ao lado: aqui ele só diferencia as imagens */}
      <span className="photo-name" aria-hidden="true">
        {named}
      </span>
      <span className="photo-initials" aria-hidden="true">
        {initials(named)}
      </span>
    </span>
  );
}
