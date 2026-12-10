/**
 * Stimmung eines Textes aus einfachen Stichwort- und Zeichenregeln
 * (Wortlisten in content/de/funkel.ts).
 */
import { MOOD_WORDS } from '../../content/de/funkel';
import type { Mood } from './types';

const WORD_RE = /[\p{L}]+/gu;

export function moodScore(text: string): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const w of lower.match(WORD_RE) ?? []) {
    if (MOOD_WORDS.positiv.includes(w)) score += 1;
    else if (MOOD_WORDS.negativ.includes(w)) score -= 1;
  }
  for (const e of MOOD_WORDS.positivZeichen) if (text.includes(e)) score += 1;
  for (const e of MOOD_WORDS.negativZeichen) if (text.includes(e)) score -= 1;
  // Verneinung kehrt einfache Fälle um („nicht schön“)
  if (/\b(nicht|kein|keine|nie)\s+\p{L}+/u.test(lower) && score > 0) score -= 1;
  return score;
}

export function detectMood(text: string): Mood {
  const s = moodScore(text);
  return s > 0 ? 'positiv' : s < 0 ? 'negativ' : 'neutral';
}
