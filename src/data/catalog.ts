import type {
  ArtKind,
  Catalog,
  Category,
  DeliveryZone,
  OpeningHour,
  OptionGroup,
  Product,
  ProductOption,
  Shop,
} from '@/domain/types';

/** Identificadores fixos: a mesma vitrine serve à demonstração e aos testes do banco. */
export const fixedId = (kind: number, n: number) =>
  `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface GroupSeed {
  name: string;
  min: number;
  max: number;
  options: [name: string, delta: number][];
}

interface ProductSeed {
  name: string;
  description: string;
  art: ArtKind;
  price: number;
  active?: boolean;
  groups?: GroupSeed[];
}

interface ShopSeed {
  slug: string;
  name: string;
  tagline: string;
  categories: { name: string; products: ProductSeed[] }[];
  zones: [name: string, fee: number][];
  hours: [weekdays: number[], opens: string, closes: string][];
}

const single = (name: string, ...options: GroupSeed['options']): GroupSeed => ({
  name, min: 1, max: 1, options,
});
const extras = (name: string, ...options: GroupSeed['options']): GroupSeed => ({
  name, min: 0, max: options.length, options,
});

const SEEDS: ShopSeed[] = [
  {
    slug: 'doce-exemplo',
    name: 'Confeitaria Doce Exemplo',
    tagline: 'Bolos e doces por encomenda ou na hora',
    categories: [
      {
        name: 'Bolos e tortas',
        products: [
          {
            name: 'Bolo de chocolate', art: 'cake', price: 6800,
            description: 'Massa de cacau, recheio de brigadeiro e cobertura cremosa.',
            groups: [
              single('Tamanho', ['1 kg', 0], ['2 kg', 5500]),
              extras('Adicionais', ['Morangos', 900], ['Raspas de chocolate', 500], ['Velinha', 300]),
            ],
          },
          {
            name: 'Bolo de cenoura', art: 'carrot-cake', price: 4800,
            description: 'Cobertura de chocolate feita no dia.',
            groups: [single('Tamanho', ['1 kg', 0], ['1,5 kg', 2200])],
          },
          {
            name: 'Torta de limão', art: 'pie', price: 5800,
            description: 'Base crocante, creme de limão e merengue maçaricado.',
          },
        ],
      },
      {
        name: 'Docinhos',
        products: [
          {
            name: 'Caixa de brigadeiros', art: 'candy', price: 3600,
            description: 'Brigadeiro tradicional enrolado à mão.',
            groups: [
              single('Quantidade', ['12 unidades', 0], ['24 unidades', 3200], ['50 unidades', 9800]),
              extras('Adicionais', ['Embalagem de presente', 600]),
            ],
          },
          {
            name: 'Cupcake de baunilha', art: 'cupcake', price: 950,
            description: 'Massa de baunilha com creme de manteiga de morango.',
          },
          {
            name: 'Brownie com nozes', art: 'brownie', price: 1200,
            description: 'Casquinha crocante e centro úmido.',
            groups: [extras('Adicionais', ['Calda quente', 300])],
          },
        ],
      },
      {
        name: 'Bebidas',
        products: [
          {
            name: 'Café coado', art: 'coffee', price: 600,
            description: 'Passado na hora.',
            groups: [single('Tamanho', ['200 ml', 0], ['300 ml', 200])],
          },
          { name: 'Suco de laranja', art: 'juice', price: 900, description: 'Natural, 300 ml.' },
        ],
      },
    ],
    zones: [['Centro', 600], ['Jardim das Flores', 900], ['Vila Nova', 1200]],
    hours: [[[1, 2, 3, 4, 5, 6], '09:00', '20:00'], [[0], '09:00', '14:00']],
  },
  {
    slug: 'lanches-modelo',
    name: 'Lanches Modelo',
    tagline: 'Burgers na chapa até depois da meia-noite',
    categories: [
      {
        name: 'Burgers',
        products: [
          {
            name: 'Burger clássico', art: 'burger', price: 2200,
            description: 'Carne 150 g, queijo, alface, tomate e molho da casa.',
            groups: [
              single('Ponto da carne', ['Ao ponto', 0], ['Bem passado', 0]),
              extras('Adicionais', ['Bacon', 500], ['Queijo extra', 400], ['Ovo', 300]),
            ],
          },
          {
            name: 'Burger de frango', art: 'chicken-burger', price: 2100,
            description: 'Filé empanado, maionese de ervas e salada.',
            groups: [extras('Adicionais', ['Bacon', 500], ['Queijo extra', 400])],
          },
          {
            name: 'Burger vegetariano', art: 'veggie-burger', price: 2400,
            description: 'Disco de legumes e grãos na chapa, abacate, picles, alface e tomate.',
          },
        ],
      },
      {
        name: 'Porções',
        products: [
          {
            name: 'Batata frita', art: 'fries', price: 1400,
            description: 'Sequinha, com sal na medida.',
            groups: [single('Tamanho', ['Pequena', 0], ['Média', 600], ['Grande', 1100])],
          },
          { name: 'Anéis de cebola', art: 'rings', price: 1600, description: 'Porção com 10 anéis.' },
        ],
      },
      {
        name: 'Bebidas',
        products: [
          {
            name: 'Refrigerante lata', art: 'soda', price: 600, description: '350 ml, gelado.',
            groups: [single('Sabor', ['Cola', 0], ['Guaraná', 0], ['Limão', 0])],
          },
          { name: 'Suco natural', art: 'juice-natural', price: 900, description: 'Laranja ou a fruta do dia.' },
          { name: 'Água mineral', art: 'water', price: 400, description: '500 ml.' },
        ],
      },
    ],
    zones: [['Centro', 500], ['Bairro Alto', 800], ['Parque Modelo', 1100]],
    hours: [[[0, 1, 2, 3, 4, 5, 6], '18:00', '01:00']],
  },
];

export function buildCatalog(): Catalog {
  const shops: Shop[] = [];
  const categories: Category[] = [];
  const products: Product[] = [];
  const optionGroups: OptionGroup[] = [];
  const options: ProductOption[] = [];
  const zones: DeliveryZone[] = [];
  const hours: OpeningHour[] = [];

  SEEDS.forEach((seed, shopIndex) => {
    const shopId = fixedId(1, shopIndex + 1);
    shops.push({
      id: shopId, slug: seed.slug, name: seed.name, tagline: seed.tagline,
      timeZone: 'America/Sao_Paulo',
    });
    seed.categories.forEach((category, position) => {
      const categoryId = fixedId(2, categories.length + 1);
      categories.push({ id: categoryId, shopId, name: category.name, position });
      for (const item of category.products) {
        const productId = fixedId(3, products.length + 1);
        products.push({
          id: productId, shopId, categoryId, name: item.name, description: item.description,
          art: item.art, priceCents: item.price, active: item.active ?? true,
          position: products.length,
        });
        item.groups?.forEach((group, groupPosition) => {
          const groupId = fixedId(4, optionGroups.length + 1);
          optionGroups.push({
            id: groupId, shopId, productId, name: group.name,
            minSelect: group.min, maxSelect: group.max, position: groupPosition,
          });
          group.options.forEach(([name, delta], optionPosition) => {
            options.push({
              id: fixedId(5, options.length + 1), shopId, groupId, name,
              priceDeltaCents: delta, position: optionPosition,
            });
          });
        });
      }
    });
    for (const [name, feeCents] of seed.zones) {
      zones.push({ id: fixedId(6, zones.length + 1), shopId, name, feeCents });
    }
    for (const [weekdays, opens, closes] of seed.hours) {
      for (const weekday of weekdays) hours.push({ shopId, weekday, opens, closes });
    }
  });

  return { shops, categories, products, optionGroups, options, zones, hours };
}
