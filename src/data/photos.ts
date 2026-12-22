import type { ArtKind } from '@/domain/types';

/** Fotografias em public/fotos. Autoria e licença de cada uma estão em CREDITOS.md. */
interface Photo {
  file: string;
  /** texto alternativo: o que a foto mostra */
  alt: string;
  /** nome curto na escolha de foto do painel */
  label: string;
}

const PHOTOS: Record<Exclude<ArtKind, 'box'>, Photo> = {
  cake: { file: 'bolo-chocolate', alt: 'Fatia de bolo de chocolate com cobertura cremosa num prato branco', label: 'Bolo de chocolate' },
  'carrot-cake': { file: 'bolo-cenoura', alt: 'Bolo de cenoura redondo com calda de chocolate escorrendo', label: 'Bolo de cenoura' },
  pie: { file: 'torta-limao', alt: 'Torta de limão com merengue maçaricado', label: 'Torta de limão' },
  candy: { file: 'brigadeiros', alt: 'Brigadeiros cobertos de granulado de chocolate em forminhas de papel', label: 'Brigadeiros' },
  cupcake: { file: 'cupcake', alt: 'Cupcakes com cobertura rosa em forminhas de papel branco', label: 'Cupcake' },
  brownie: { file: 'brownie', alt: 'Pedaço de brownie coberto com nozes-pecã num prato', label: 'Brownie com nozes' },
  coffee: { file: 'cafe-coado', alt: 'Café preto sendo servido numa xícara branca', label: 'Café coado' },
  juice: { file: 'suco-laranja', alt: 'Copo de suco de laranja sobre mesa de madeira', label: 'Copo de suco de laranja' },
  pudding: { file: 'pudim', alt: 'Pudim de leite inteiro com calda num prato branco', label: 'Pudim de leite' },
  burger: { file: 'burger-classico', alt: 'Burger de carne com queijo, alface, tomate e cebola roxa', label: 'Burger de carne' },
  'chicken-burger': { file: 'burger-frango', alt: 'Burger de frango empanado com salada de repolho roxo', label: 'Burger de frango' },
  'veggie-burger': { file: 'burger-vegetariano', alt: 'Burger vegetariano com disco de legumes e grãos, abacate, picles, tomate e alface', label: 'Burger vegetariano' },
  fries: { file: 'batata-frita', alt: 'Batatas fritas douradas numa travessa preta forrada com papel', label: 'Batata frita' },
  rings: { file: 'aneis-cebola', alt: 'Tigela de anéis de cebola empanados', label: 'Anéis de cebola' },
  soda: { file: 'refrigerante-lata', alt: 'Latas de refrigerante vistas de cima', label: 'Latas' },
  'juice-natural': { file: 'suco-natural', alt: 'Suco de laranja sendo servido no copo', label: 'Suco servido na hora' },
  water: { file: 'agua-mineral', alt: 'Garrafas de água mineral com tampa azul', label: 'Água' },
  'hot-dog': { file: 'cachorro-quente', alt: 'Cachorro-quente com ketchup, mostarda e maionese sobre papel xadrez', label: 'Cachorro-quente' },
  cheesecake: { file: 'cheesecake', alt: 'Fatia de cheesecake com groselhas e calda de chocolate', label: 'Cheesecake' },
  donut: { file: 'donuts', alt: 'Dois donuts com cobertura de chocolate e granulado colorido', label: 'Donuts' },
  milkshake: { file: 'milkshake', alt: 'Milk-shake em taça alta com pedaços de biscoito de chocolate', label: 'Milk-shake' },
  combo: { file: 'combo', alt: 'Burger aberto com queijo servido com batata frita na tábua', label: 'Burger com fritas' },
};

/** Produto sem foto própria: a embalagem da casa, nunca a foto de outro produto. */
const WITHOUT_PHOTO: Record<string, Photo> = {
  'doce-exemplo': { file: 'embalagem-doces', alt: 'Embrulho de papel de seda rosa com fita xadrez; produto ainda sem foto', label: 'Ainda sem foto' },
  'lanches-modelo': { file: 'papel-lanches', alt: 'Sacola de papel pardo; produto ainda sem foto', label: 'Ainda sem foto' },
};

const COVERS: Record<string, { file: string; alt: string }> = {
  'doce-exemplo': { file: 'capa-confeitaria', alt: 'Bandeja de docinhos de framboesa e chocolate' },
  'lanches-modelo': { file: 'capa-lanches', alt: 'Hambúrgueres na grelha com labaredas' },
};

const LIBRARY: Record<string, ArtKind[]> = {
  'doce-exemplo': [
    'cake', 'carrot-cake', 'pie', 'candy', 'cupcake', 'brownie', 'coffee', 'juice',
    'pudding', 'cheesecake', 'donut', 'box',
  ],
  'lanches-modelo': [
    'burger', 'chicken-burger', 'veggie-burger', 'fries', 'rings', 'soda', 'juice-natural', 'water',
    'hot-dog', 'milkshake', 'combo', 'box',
  ],
};

const src = (file: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/fotos/${file}.webp`;

export function photoOf(art: ArtKind, shopSlug: string) {
  const photo =
    art === 'box' || !PHOTOS[art] ? (WITHOUT_PHOTO[shopSlug] ?? WITHOUT_PHOTO['doce-exemplo']!) : PHOTOS[art];
  return { ...photo, src: src(photo.file) };
}

export function coverOf(shopSlug: string) {
  const cover = COVERS[shopSlug] ?? COVERS['doce-exemplo']!;
  return { alt: cover.alt, src: src(cover.file) };
}

export const photoLibrary = (shopSlug: string) => LIBRARY[shopSlug] ?? LIBRARY['doce-exemplo']!;
