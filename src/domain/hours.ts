import type { OpeningHour } from './types';

export const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

export interface LocalParts {
  /** "AAAA-MM-DD" no fuso informado */
  dateKey: string;
  weekday: number;
  /** minutos desde a meia-noite */
  minutes: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

export function localParts(date: Date, timeZone: string): LocalParts {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    dateKey,
    weekday: new Date(`${dateKey}T00:00:00Z`).getUTCDay(),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
}

/** Turno em aberto no instante, inclusive o que começou ontem e passou da meia-noite. */
export function currentShift(hours: OpeningHour[], date: Date, timeZone: string): OpeningHour | null {
  const { weekday, minutes } = localParts(date, timeZone);
  const yesterday = (weekday + 6) % 7;
  const shift = hours.find((h) => {
    const opens = toMinutes(h.opens);
    const closes = toMinutes(h.closes);
    const overnight = closes <= opens;
    if (h.weekday === weekday && minutes >= opens && (overnight || minutes < closes)) return true;
    return h.weekday === yesterday && overnight && minutes < closes;
  });
  return shift ?? null;
}

export function isOpenAt(hours: OpeningHour[], date: Date, timeZone: string): boolean {
  return currentShift(hours, date, timeZone) !== null;
}

export function nextOpening(
  hours: OpeningHour[],
  date: Date,
  timeZone: string,
): { daysAhead: number; weekday: number; opens: string } | null {
  const { weekday, minutes } = localParts(date, timeZone);
  for (let daysAhead = 0; daysAhead <= 7; daysAhead++) {
    const day = (weekday + daysAhead) % 7;
    const first = hours
      .filter((h) => h.weekday === day && (daysAhead > 0 || toMinutes(h.opens) > minutes))
      .sort((a, b) => toMinutes(a.opens) - toMinutes(b.opens))[0];
    if (first) return { daysAhead, weekday: day, opens: first.opens };
  }
  return null;
}

export function openingLabel(hours: OpeningHour[], date: Date, timeZone: string): string {
  const shift = currentShift(hours, date, timeZone);
  if (shift) return `Aberto até ${shift.closes}`;
  const next = nextOpening(hours, date, timeZone);
  if (!next) return 'Fechado';
  if (next.daysAhead === 0) return `Fechado, abre hoje às ${next.opens}`;
  if (next.daysAhead === 1) return `Fechado, abre amanhã às ${next.opens}`;
  return `Fechado, abre ${WEEKDAYS[next.weekday]} às ${next.opens}`;
}
