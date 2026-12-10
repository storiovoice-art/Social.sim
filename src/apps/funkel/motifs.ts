/**
 * Motiv-Weg: liefert die Motiv-Stichwörter eines Bildbeitrags.
 *
 * Heute (Etappe 2) wählt der Spieler die Stichwörter selbst aus
 * (ManualMotifProvider). In Etappe 9 kommt eine Bilderkennung auf dem Gerät
 * dazu: Sie implementiert dieselbe Schnittstelle und liefert nur die
 * Stichwörter (IDs aus config/funkel.ts → MOTIFS). Alles danach (Bot-
 * Reaktionen, Feed, Reichweite) bleibt unverändert.
 */
import { FUNKEL, MOTIFS, type MotifId } from '../../config/funkel';

export interface MotifInput {
  /** Bild als Daten-URL (für eine spätere Erkennung) */
  image?: string;
  caption: string;
  /** Vom Spieler gewählte Stichwörter */
  chosen: string[];
}

export interface MotifProvider {
  id: string;
  /** Vorschläge/Ergebnis: 1–3 Motiv-IDs */
  detect(input: MotifInput): Promise<MotifId[]>;
}

const VALID = new Set<string>(MOTIFS.map((m) => m.id));

export function cleanMotifs(list: readonly string[]): MotifId[] {
  const out: MotifId[] = [];
  for (const m of list) if (VALID.has(m) && !out.includes(m as MotifId)) out.push(m as MotifId);
  return out.slice(0, FUNKEL.motifsMax);
}

/** Etappe 2: die Auswahl des Spielers ist das Ergebnis */
export const ManualMotifProvider: MotifProvider = {
  id: 'manuell',
  async detect(input) {
    return cleanMotifs(input.chosen);
  },
};

let current: MotifProvider = ManualMotifProvider;

export function motifProvider(): MotifProvider {
  return current;
}

/** Austausch (z. B. durch die Bilderkennung in Etappe 9) */
export function setMotifProvider(p: MotifProvider): void {
  current = p;
}
