/**
 * Spielzeit: ganze Spielminuten seit GAME.startDateUtc. Alle Umrechnungen
 * laufen über UTC, damit die Zeitzone des Geräts keine Rolle spielt.
 */
import { GAME } from '../config/game';
import type { GameTime, IntervalUnit } from './types';

export const MIN_PER_HOUR = 60;
export const MIN_PER_DAY = 1440;

export function toDate(t: GameTime): Date {
  return new Date(GAME.startDateUtc + t * 60_000);
}

export function fromDate(d: Date): GameTime {
  return Math.round((d.getTime() - GAME.startDateUtc) / 60_000);
}

export function dayIndex(t: GameTime): number {
  // Tag relativ zum Starttag (Mitternacht-basiert)
  const startMinuteOfDay = toDate(0).getUTCHours() * 60 + toDate(0).getUTCMinutes();
  return Math.floor((t + startMinuteOfDay) / MIN_PER_DAY);
}

export function minuteOfDay(t: GameTime): number {
  const d = toDate(t);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function hourOf(t: GameTime): number {
  return toDate(t).getUTCHours();
}

/** Beginn (Mitternacht) des Spieltags, in dem t liegt */
export function startOfDay(t: GameTime): GameTime {
  return t - minuteOfDay(t);
}

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const pad = (n: number) => (n < 10 ? '0' + n : String(n));

export function formatClock(t: GameTime): string {
  const d = toDate(t);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function formatDate(t: GameTime): string {
  const d = toDate(t);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

export function formatDateShort(t: GameTime): string {
  const d = toDate(t);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.`;
}

export function formatDateLong(t: GameTime): string {
  const d = toDate(t);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatWeekdayShort(t: GameTime): string {
  return WEEKDAYS_SHORT[toDate(t).getUTCDay()];
}

export function formatDateTime(t: GameTime): string {
  return `${formatDate(t)}, ${formatClock(t)} Uhr`;
}

/** Relative Tagesbeschriftung für Listen („Heute“, „Gestern“, Datum) */
export function dayLabel(t: GameTime, now: GameTime): string {
  const diff = dayIndex(now) - dayIndex(t);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  return formatDateLong(t);
}

/** Kurze Zeitangabe für Listen: Uhrzeit heute, sonst Datum */
export function shortStamp(t: GameTime, now: GameTime): string {
  const diff = dayIndex(now) - dayIndex(t);
  if (diff === 0) return formatClock(t);
  if (diff === 1) return 'Gestern';
  if (diff < 7) return formatWeekdayShort(t);
  return formatDateShort(t);
}

export function monthKey(t: GameTime): string {
  const d = toDate(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * Nächster Termin eines Intervalls. Monats- und Jahresintervalle halten den
 * Ankertag (z. B. der 31.) und kappen ihn auf das Monatsende.
 */
export function addInterval(t: GameTime, unit: IntervalUnit, every: number, anchorDay: number): GameTime {
  if (unit === 'day') return t + every * MIN_PER_DAY;
  if (unit === 'week') return t + every * 7 * MIN_PER_DAY;
  const d = toDate(t);
  const months = unit === 'month' ? every : every * 12;
  const total = d.getUTCMonth() + months;
  const year = d.getUTCFullYear() + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const day = Math.min(anchorDay, daysInMonth(year, month));
  const next = new Date(Date.UTC(year, month, day, d.getUTCHours(), d.getUTCMinutes()));
  return fromDate(next);
}

export function dayOfMonth(t: GameTime): number {
  return toDate(t).getUTCDate();
}

export function intervalLabel(unit: IntervalUnit, every: number): string {
  const names: Record<IntervalUnit, [string, string]> = {
    day: ['täglich', 'Tage'],
    week: ['wöchentlich', 'Wochen'],
    month: ['monatlich', 'Monate'],
    year: ['jährlich', 'Jahre'],
  };
  return every === 1 ? names[unit][0] : `alle ${every} ${names[unit][1]}`;
}
