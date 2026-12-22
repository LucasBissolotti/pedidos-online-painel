const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCents(cents: number): string {
  return formatter.format(cents / 100).replace(/\u00a0/g, ' ');
}

/** Aceita "12", "12,5", "12,50" ou "1.234,56". Devolve null se não for um preço. */
export function parsePriceToCents(text: string): number | null {
  const clean = text.trim().replace(/^R\$\s*/i, '');
  const match = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const whole = Number(match[1]!.replace(/\./g, ''));
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return whole * 100 + fraction;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}
