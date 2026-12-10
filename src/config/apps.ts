/**
 * Alle Apps der Roadmap mit Name, Farbe, Etappe und Platz auf dem Homescreen.
 * Namen, Farben und Symbole sind eigene Erfindungen.
 */
export interface AppMeta {
  id: string;
  name: string;
  /** Kurzbeschreibung (Platzhalter- und Info-Texte) */
  description: string;
  /** Symbol-Schlüssel aus ui/icons */
  icon: string;
  /** Hauptfarbe (Icon-Hintergrund, App-Kopfzeile) */
  color: string;
  /** Zweitfarbe (Verlauf, Akzente) */
  color2: string;
  /** Etappe, in der die App voll gebaut wird */
  etappe: number;
  /** Platz: 'dock' oder Seitenindex des App-Rasters */
  place: 'dock' | number;
  order: number;
}

export const APPS: AppMeta[] = [
  { id: 'plauder', name: 'Plauder', description: 'Messenger und Telefon', icon: 'plauder', color: '#0f8f8a', color2: '#45c9b4', etappe: 3, place: 'dock', order: 0 },
  { id: 'postfach', name: 'Postfach', description: 'E-Mail', icon: 'postfach', color: '#2c5fd4', color2: '#5b8cf0', etappe: 1, place: 'dock', order: 1 },
  { id: 'funkel', name: 'Funkel', description: 'Social Media', icon: 'funkel', color: '#e8902a', color2: '#f6c453', etappe: 2, place: 'dock', order: 2 },
  { id: 'kronbank', name: 'Kronbank', description: 'Bank', icon: 'kronbank', color: '#123a63', color2: '#2a6aa8', etappe: 1, place: 'dock', order: 3 },
  { id: 'loge', name: 'Loge', description: 'Streaming', icon: 'loge', color: '#8e1f37', color2: '#c94a5e', etappe: 4, place: 0, order: 0 },
  { id: 'kursfieber', name: 'Kursfieber', description: 'Investment und Besitz', icon: 'kursfieber', color: '#5a37b8', color2: '#8f6ae6', etappe: 6, place: 0, order: 1 },
  { id: 'werkbank', name: 'Werkbank', description: 'Unternehmen', icon: 'werkbank', color: '#b5521b', color2: '#e48a3c', etappe: 7, place: 0, order: 2 },
  { id: 'aufstieg', name: 'Aufstieg', description: 'Karriere und Politik', icon: 'aufstieg', color: '#2b6e4a', color2: '#4fae78', etappe: 8, place: 0, order: 3 },
  { id: 'einstellungen', name: 'Einstellungen', description: 'Regler, Darstellung, Spielstand', icon: 'einstellungen', color: '#4c5563', color2: '#7d8796', etappe: 1, place: 1, order: 0 },
];

export function appMeta(id: string): AppMeta | undefined {
  return APPS.find((a) => a.id === id);
}

/** Etappen-Titel (für Platzhalter-Bildschirme) */
export const ETAPPEN: Record<number, string> = {
  1: 'Fundament',
  2: 'Social Media',
  3: 'Messenger und Telefon',
  4: 'Streaming',
  5: 'Sponsoring und Verträge',
  6: 'Investment, Besitz und Avatar-Kleidung',
  7: 'Unternehmen',
  8: 'Karriere und Politik',
  9: 'Bilderkennung, Balance und Feinschliff',
};
