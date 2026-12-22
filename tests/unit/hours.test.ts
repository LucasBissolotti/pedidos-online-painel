import { describe, expect, it } from 'vitest';
import { isOpenAt, nextOpening, openingLabel } from '@/domain/hours';
import type { OpeningHour } from '@/domain/types';

const tz = 'America/Sao_Paulo';
// sexta (5) das 18:00 às 02:00 e sábado (6) das 11:00 às 15:00
const hours: OpeningHour[] = [
  { shopId: 's', weekday: 5, opens: '18:00', closes: '02:00' },
  { shopId: 's', weekday: 6, opens: '11:00', closes: '15:00' },
];
const at = (iso: string) => new Date(`${iso}-03:00`);

describe('horário de funcionamento', () => {
  it.each([
    ['2026-03-06T17:59:00', false],
    ['2026-03-06T18:00:00', true],
    ['2026-03-06T23:59:00', true],
    ['2026-03-07T00:00:00', true], // já é sábado, ainda é o turno de sexta
    ['2026-03-07T01:59:00', true],
    ['2026-03-07T02:00:00', false],
    ['2026-03-07T11:00:00', true],
    ['2026-03-07T15:00:00', false],
    ['2026-03-06T01:00:00', false], // a madrugada de sexta não pertence ao turno de sexta
  ])('%s -> aberto: %s', (iso, expected) => {
    expect(isOpenAt(hours, at(iso), tz)).toBe(expected);
  });

  it('usa o fuso da loja, não o do aparelho', () => {
    // 22:00 UTC = 19:00 em São Paulo
    expect(isOpenAt(hours, new Date('2026-03-06T22:00:00Z'), tz)).toBe(true);
    expect(isOpenAt(hours, new Date('2026-03-06T22:00:00Z'), 'UTC')).toBe(true);
    expect(isOpenAt(hours, new Date('2026-03-06T17:00:00Z'), tz)).toBe(false);
  });

  it('informa a próxima abertura', () => {
    expect(nextOpening(hours, at('2026-03-06T10:00:00'), tz)).toMatchObject({ daysAhead: 0, opens: '18:00' });
    expect(openingLabel(hours, at('2026-03-05T10:00:00'), tz)).toBe('Fechado, abre amanhã às 18:00');
    expect(openingLabel(hours, at('2026-03-07T16:00:00'), tz)).toBe('Fechado, abre sexta às 18:00');
    expect(openingLabel(hours, at('2026-03-07T00:30:00'), tz)).toBe('Aberto até 02:00');
    expect(openingLabel([], at('2026-03-07T00:30:00'), tz)).toBe('Fechado');
  });
});
