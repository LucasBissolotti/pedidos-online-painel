import type { ItemSelection } from '@/domain/types';

export interface CartLine extends ItemSelection {
  id: string;
}

export type Carts = Record<string, CartLine[]>;

const sameChoice = (a: ItemSelection, b: ItemSelection) =>
  a.productId === b.productId &&
  a.note === b.note &&
  [...a.optionIds].sort().join() === [...b.optionIds].sort().join();

export function addLine(lines: CartLine[], selection: ItemSelection, id: string): CartLine[] {
  const match = lines.find((line) => sameChoice(line, selection));
  if (!match) return [...lines, { ...selection, id }];
  return lines.map((line) =>
    line === match ? { ...line, qty: Math.min(50, line.qty + selection.qty) } : line,
  );
}
