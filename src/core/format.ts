/** Formatierung von Geldbeträgen (deterministisch, ohne Intl) */
import type { Cents } from './types';

export function formatCents(c: Cents, opts: { sign?: boolean; currency?: boolean } = {}): string {
  const neg = c < 0;
  const abs = Math.abs(Math.round(c));
  const euros = Math.floor(abs / 100);
  const cents = abs % 100;
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = neg ? '−' : opts.sign ? '+' : '';
  return `${sign}${grouped},${cents < 10 ? '0' + cents : cents}${opts.currency === false ? '' : ' €'}`;
}

/**
 * Liest eine deutsche Betragseingabe („12,50“, „1.000“, „3“) als Cent.
 * Liefert null bei ungültiger Eingabe.
 */
export function parseCents(input: string): Cents | null {
  const s = input.replace(/\s|€/g, '');
  if (!/^\d{1,3}(\.?\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$/.test(s)) return null;
  const [intPart, frac = ''] = s.replace(/\./g, '').split(',');
  const cents = Number(intPart) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}
