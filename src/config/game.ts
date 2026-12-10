/**
 * Zentrale Spielkonstanten. Alle Werte, die das Spiel grundlegend steuern,
 * stehen hier oder in den Nachbardateien unter src/config/.
 */
export const GAME = {
  /** Anzeigename der App */
  appName: 'social sim',
  /** App-Version (wird in Einstellungen → Info angezeigt) */
  version: '0.1.0',
  /** Etappe laut docs/ROADMAP.md */
  etappe: 1,
  /** Versionsnummer des Speicherformats. Bei Änderung eine Migration in core/persistence/migrations.ts ergänzen. */
  saveVersion: 1,
  /** Startzeitpunkt der Spielwelt (UTC, wird ohne Zeitzone angezeigt): 1. März 2027, 07:30 Uhr */
  startDateUtc: Date.UTC(2027, 2, 1, 7, 30),
  /** Länge eines Simulationsschritts in Spielminuten */
  tickMinutes: 1,
  /** Autosave-Intervall in echten Millisekunden (nur wenn sich etwas geändert hat) */
  autosaveIntervalMs: 15_000,
  /** Taktung der UI-Zeitschleife in echten Millisekunden */
  loopIntervalMs: 100,
  /** Maximal simulierte Ticks pro UI-Takt (Schutz gegen Ruckler) */
  maxTicksPerFrame: 240,
} as const;

/** Grenzen für die Archivierung alter Daten (Leistung, Speichergröße) */
export const LIMITS = {
  /** Maximale Anzahl Benachrichtigungen, ältere werden verworfen */
  notifications: 120,
  /** Maximale Anzahl gespeicherter Weltereignisse */
  worldEvents: 1500,
  /** Einträge im Bot-Gedächtnis (zuletzt Erlebtes) */
  botMemoryEntries: 6,
  /** Buchungen fremder Konten werden nach so vielen Spieltagen zu Monatssummen archiviert */
  ledgerArchiveForeignAfterDays: 60,
  /** Buchungen der Spielerkonten werden nach so vielen Spieltagen archiviert */
  ledgerArchivePlayerAfterDays: 730,
  /** Mails im Papierkorb werden nach so vielen Spieltagen endgültig gelöscht */
  mailTrashDays: 30,
  /** Maximale Anzahl Mails insgesamt (älteste gelesene werden archiviert/gelöscht) */
  mailMax: 2000,
  /** Archivierung läuft einmal pro Spieltag um diese Minute des Tages */
  archiveMinuteOfDay: 4 * 60,
  /** Zahl der zuletzt benutzten Apps im App-Wechsler (bleiben im Speicher geöffnet) */
  recentApps: 6,
} as const;
