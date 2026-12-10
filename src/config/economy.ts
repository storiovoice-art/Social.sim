/**
 * Wirtschaft: alle Beträge in ganzen Cent.
 */

/** Buchungskategorien (Anzeige in der Bank) */
export const CATEGORIES = {
  geschenk: { label: 'Geschenk', icon: 'gift' },
  rueckzahlung: { label: 'Rückzahlung', icon: 'return' },
  ueberweisung: { label: 'Überweisung', icon: 'transfer' },
  rechnung: { label: 'Rechnung', icon: 'invoice' },
  abo: { label: 'Abo', icon: 'repeat' },
  dauerauftrag: { label: 'Dauerauftrag', icon: 'repeat' },
  sparen: { label: 'Sparen', icon: 'piggy' },
  bargeld: { label: 'Bargeld', icon: 'cash' },
  startkapital: { label: 'Startkapital', icon: 'star' },
  gehalt: { label: 'Gehalt', icon: 'work' },
  spende: { label: 'Spende', icon: 'heart' },
  kauf: { label: 'Kauf', icon: 'bag' },
  sonstiges: { label: 'Sonstiges', icon: 'dot' },
} as const;

export type CategoryId = keyof typeof CATEGORIES;

/** Quellenarten einer Buchung (führen später zum Ursprung) */
export const SOURCE_KINDS = {
  start: 'Spielstart',
  mail: 'E-Mail',
  bot: 'Kontakt',
  abo: 'Abo',
  dauerauftrag: 'Dauerauftrag',
  spieler: 'Eigene Aktion',
  spende: 'Spende',
  gehalt: 'Gehalt',
  kauf: 'Kauf',
  system: 'System',
} as const;

export type SourceKind = keyof typeof SOURCE_KINDS;

export const ECONOMY = {
  /** Überziehung von Spielerkonten erlaubt? (Standard: nein) */
  allowOverdraft: false,
  /** Name der Bank (in der App änderbar) */
  bankName: 'Kronbank',
  /** IBAN-ähnliches, fiktives Format: Präfix der Kontonummern */
  accountPrefix: 'KB',
  /** Monatlicher Handytarif des Spielers (Abo-Beispiel), vor Preisfaktor */
  phoneTariff: 1499,
  /** Name des fiktiven Mobilfunkanbieters (Firma wird in der Welt erzeugt) */
  phoneProviderName: 'Funkturm Mobil',
  /** Erste Rechnung (Aktionsmail-Beispiel): Einrichtungsgebühr, vor Preisfaktor */
  firstInvoice: 2490,
  /** Zahlungsziel einer Rechnung in Spieltagen */
  invoiceDueDays: 14,
  /** Geschenk eines Bekannten (Aktionsmail-Beispiel), vor Einkommensfaktor */
  welcomeGift: 5000,
  /** Spanne für Bot-Geschenke (vor Einkommensfaktor) */
  botGiftMin: 1000,
  botGiftMax: 8000,
  /** Spanne für Bot-Rückzahlungen (vor Einkommensfaktor) */
  botRepayMin: 500,
  botRepayMax: 4000,
  /** Spanne für zufällige Rechnungen von Firmen (vor Preisfaktor) */
  invoiceMin: 900,
  invoiceMax: 6900,
  /** Startguthaben der Bots (Spanne, unabhängig von der Schwierigkeit) */
  botBalanceMin: 20_000,
  botBalanceMax: 600_000,
  /** Startguthaben der Firmen nach Größe */
  companyBalance: { klein: 2_000_000, mittel: 20_000_000, gross: 200_000_000 },
  /** Wie viele Fehlversuche bei Abbuchungen, bevor ein Abo pausiert wird */
  subscriptionMaxFailures: 3,
  /** Abstand zwischen Abbuchungsversuchen nach Fehlschlag (Spielminuten) */
  subscriptionRetryMinutes: 24 * 60,
} as const;

/**
 * Rundet einen Betrag „schön“ (z. B. 1234 → 1250), damit Geschenke und
 * Rechnungen wie echte Beträge aussehen. Ergebnis bleibt ganze Cent.
 */
export function niceAmount(cents: number, step = 50): number {
  const v = Math.max(step, Math.round(cents / step) * step);
  return Math.round(v);
}
