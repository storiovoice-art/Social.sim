/** Prüfung der selbst gewählten E-Mail-Adresse (Startablauf) */
import { isEmailTaken, type MailWorld } from './newGame';

const LOCAL_RE = /^[a-z0-9](?:[a-z0-9._-]{1,28})[a-z0-9]$/;

/** Fehlermeldung für den Teil vor dem @ oder null, wenn er gültig ist */
export function localPartError(local: string): string | null {
  if (local.length < 3) return 'Mindestens 3 Zeichen.';
  if (local.length > 30) return 'Höchstens 30 Zeichen.';
  if (!LOCAL_RE.test(local)) return 'Nur Kleinbuchstaben, Ziffern sowie . _ - (nicht am Anfang oder Ende).';
  if (/[._-]{2}/.test(local)) return 'Keine zwei Sonderzeichen hintereinander.';
  return null;
}

/** Freie Alternative (local2, local3 …) oder null */
export function suggestLocalPart(world: MailWorld, local: string, domain: string, reserved: string[] = []): string | null {
  for (let i = 2; i < 100; i++) {
    const cand = `${local.slice(0, 27)}${i}`;
    if (!isEmailTaken(world, `${cand}@${domain}`, reserved)) return cand;
  }
  return null;
}
