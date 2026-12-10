/** Weltgenerator und Bot-Verhalten */

export const WORLD = {
  /** Anzahl der Bots (Standard 150) */
  botCount: 150,
  /** Anzahl fiktiver Firmen */
  companyCount: 40,
  /** Alter der Bots */
  minAge: 18,
  maxAge: 78,
  /** Bekanntheit = 100 · u^exp (u gleichverteilt): wenige Berühmtheiten, viele Unbekannte */
  fameExponent: 4,
  /** Interessen pro Bot */
  interestsMin: 2,
  interestsMax: 4,
  /** Beziehungen pro Bot (Durchschnitt) */
  friendsPerBot: 4,
  colleaguesMaxPerCompany: 8,
  /** Anteil Bots mit Familie in der Welt (gleicher Nachname) */
  familyShare: 0.3,
  /** Startkontakte des Spielers */
  playerContacts: { familie: 2, freund: 3, bekannt: 2 },
  /** Startbeziehung (–100 … 100) je Kontaktart */
  contactRelation: { familie: 60, freund: 45, kollege: 20, bekannt: 10 },
  /** Telefonnummern-Format (fiktiv, Ländervorwahl +99 ist nicht vergeben) */
  phonePrefix: '+99 7',
  /** Fiktive Mail-Endungen, die der Spieler wählen kann */
  playerMailDomains: ['postwolke.sim', 'briefkiste.sim', 'funkpost.sim'],
  /** Weitere fiktive Endungen für Bots */
  botMailDomains: ['postwolke.sim', 'briefkiste.sim', 'funkpost.sim', 'kiezmail.sim', 'netzbrief.sim'],
  /** Endung für Firmenadressen */
  companyMailDomain: 'firma.sim',
} as const;

export const BOTS = {
  /** Aktivierungen pro Spieltag bei Weltaktivität „Normal“ (vor Tageszeit-Kurve) */
  activationsPerDay: 90,
  /** Obergrenze ausgeführter Bot-Aktionen pro Tick (Budget) */
  maxActionsPerTick: 3,
  /** Kontakte des Spielers werden so viel häufiger aktiviert */
  contactActivationBoost: 3,
  /** Gewicht der Option „nichts tun“ bei einer Aktivierung */
  idleWeight: 100,
  /** Höchstens so viele direkte Mails pro Spieltag von Bots an den Spieler (vor Aufdringlichkeit) */
  maxPlayerMailsPerDay: 6,
  /** Tageszeit-Kurve: Faktor je Stunde (0–23) */
  hourCurve: [0.15, 0.08, 0.05, 0.05, 0.05, 0.1, 0.3, 0.7, 1, 1.1, 1.1, 1.2, 1.3, 1.2, 1.1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.5, 1.2, 0.8, 0.4],
  /** Aufstehen/Schlafen der Bots (Stunden) */
  wakeHourMin: 5,
  wakeHourMax: 9,
  sleepHourMin: 21,
  sleepHourMax: 25,
  /** Grundgewichte der Aktionen (werden mit Persönlichkeit und Reglern verrechnet) */
  actionWeights: {
    weltereignis: 14,
    kontaktMail: 40,
    geschenkMail: 1.6,
    ueberweisung: 1.8,
  },
  /** Mindestabstand (Spielminuten) zwischen zwei Mails desselben Bots an den Spieler */
  mailCooldownMinutes: 18 * 60,
  /** Mindestabstand zwischen zwei Geldaktionen desselben Bots */
  moneyCooldownMinutes: 10 * 24 * 60,
  /** Antwortzeit eines Bots auf eine Mail des Spielers (Spielminuten) */
  replyDelayMin: 20,
  replyDelayMax: 6 * 60,
} as const;
