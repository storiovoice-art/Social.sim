/**
 * Einstellungen: Definitionen, Stufen, Faktoren und Presets.
 * Jeder Regler ist unabhängig und wirkt sofort (die Simulation liest die
 * Faktoren in jedem Tick neu aus den Einstellungen).
 */
import { CATCH_UP, DEFAULT_CATCH_UP, DEFAULT_SPEED, SPEEDS } from './time';

/** Reglerstufe 1–5 */
export type Level = 1 | 2 | 3 | 4 | 5;

export type ThemeMode = 'hell' | 'dunkel' | 'system';

export interface Settings {
  speed: string;
  catchUp: 'aus' | 'begrenzt' | 'voll';
  money: { income: Level; prices: Level; startCapital: Level };
  world: { feed: Level; chat: Level };
  bots: { friendliness: Level; criticism: Level; pushiness: Level };
  theme: ThemeMode;
  sound: boolean;
  vibration: boolean;
  /** Benachrichtigungen pro App (fehlender Eintrag = an) */
  notifications: Record<string, boolean>;
  /** Anzeigename der Bank (änderbar) */
  bankName: string;
}

/** Stufen-Beschriftungen je Reglertyp */
export const LEVEL_LABELS = {
  schwierigkeit: ['Sehr leicht', 'Leicht', 'Normal', 'Schwer', 'Sehr schwer'],
  aktivitaet: ['Sehr ruhig', 'Ruhig', 'Normal', 'Aktiv', 'Sehr aktiv'],
  staerke: ['Sehr wenig', 'Wenig', 'Normal', 'Viel', 'Sehr viel'],
} as const;

/** Faktoren je Stufe (Index 0 = Stufe 1) */
export const FACTORS = {
  /** Einkommen: Multiplikator auf alle Einnahmen (Geschenke, später Gehälter, Sponsoring) */
  income: [1.75, 1.35, 1, 0.75, 0.55],
  /** Preise: Multiplikator auf alle Ausgaben (Rechnungen, Abos, später Käufe) */
  prices: [0.6, 0.8, 1, 1.25, 1.6],
  /** Startkapital in Cent */
  startCapital: [500_000, 250_000, 120_000, 40_000, 10_000],
  /** Weltaktivität: Multiplikator auf die Rate von Feed-Inhalten bzw. Chat-/Mail-Nachrichten */
  activity: [0.25, 0.5, 1, 1.8, 3],
  /** Bot-Freundlichkeit: Verschiebung der Tonalität (+ = freundlicher) */
  friendliness: [-0.35, -0.15, 0, 0.15, 0.35],
  /** Bot-Kritik: Verschiebung Richtung kritischer Texte (+ = kritischer) */
  criticism: [-0.3, -0.15, 0, 0.15, 0.3],
  /** Aufdringlichkeit: Multiplikator, wie oft Bots den Spieler direkt kontaktieren */
  pushiness: [0.3, 0.6, 1, 1.6, 2.5],
} as const;

export function lv(level: Level): number {
  return Math.min(5, Math.max(1, level)) - 1;
}

export interface SliderDef {
  key: string;
  label: string;
  description: string;
  scale: keyof typeof LEVEL_LABELS;
}

/** Beschreibungen der Einzelregler (Anzeige in der Einstellungen-App) */
export const SLIDERS = {
  money: [
    { key: 'income', label: 'Einkommen', scale: 'schwierigkeit', description: 'Wie viel Geld du für Geschenke, Jobs und später Sponsoring bekommst. Schwerer = weniger Einnahmen.' },
    { key: 'prices', label: 'Preise', scale: 'schwierigkeit', description: 'Wie teuer Rechnungen, Abos und Einkäufe sind. Schwerer = höhere Preise.' },
    { key: 'startCapital', label: 'Startkapital', scale: 'schwierigkeit', description: 'Wie viel Geld du am Anfang hast. Gilt beim Start eines neuen Spielstands.' },
  ],
  world: [
    { key: 'feed', label: 'Feed-Menge', scale: 'aktivitaet', description: 'Wie viel in der Welt passiert: Weltereignisse und später Beiträge im Feed.' },
    { key: 'chat', label: 'Nachrichten-Menge', scale: 'aktivitaet', description: 'Wie oft dir Kontakte schreiben (heute E-Mails, später Chats).' },
  ],
  bots: [
    { key: 'friendliness', label: 'Freundlichkeit', scale: 'staerke', description: 'Wie herzlich die Bots formulieren und wie gern sie etwas schenken.' },
    { key: 'criticism', label: 'Kritik', scale: 'staerke', description: 'Wie oft Bots kritisch, skeptisch oder spitz reagieren.' },
    { key: 'pushiness', label: 'Aufdringlichkeit', scale: 'staerke', description: 'Wie oft Bots dich von sich aus direkt kontaktieren.' },
  ],
} satisfies Record<string, SliderDef[]>;

export const DEFAULT_SETTINGS: Settings = {
  speed: DEFAULT_SPEED,
  catchUp: DEFAULT_CATCH_UP,
  money: { income: 3, prices: 3, startCapital: 3 },
  world: { feed: 3, chat: 3 },
  bots: { friendliness: 3, criticism: 3, pushiness: 3 },
  theme: 'system',
  sound: true,
  vibration: true,
  notifications: {},
  bankName: 'Kronbank',
};

export interface Preset {
  id: string;
  label: string;
  description: string;
  money: Settings['money'];
  bots: Settings['bots'];
}

/** Presets setzen Geld-Schwierigkeit und Bot-Verhalten; alles bleibt einzeln nachregelbar. */
export const PRESETS: Preset[] = [
  {
    id: 'entspannt',
    label: 'Entspannt',
    description: 'Mehr Einkommen, niedrigere Preise, viel Startkapital, freundliche Bots.',
    money: { income: 2, prices: 2, startCapital: 2 },
    bots: { friendliness: 4, criticism: 2, pushiness: 3 },
  },
  {
    id: 'normal',
    label: 'Normal',
    description: 'Ausgewogen. So ist das Spiel gedacht.',
    money: { income: 3, prices: 3, startCapital: 3 },
    bots: { friendliness: 3, criticism: 3, pushiness: 3 },
  },
  {
    id: 'hart',
    label: 'Hart',
    description: 'Weniger Einkommen, höhere Preise, wenig Startkapital, kritischere Bots.',
    money: { income: 4, prices: 4, startCapital: 4 },
    bots: { friendliness: 2, criticism: 4, pushiness: 3 },
  },
];

export function matchPreset(s: Settings): Preset | undefined {
  return PRESETS.find(
    (p) =>
      p.money.income === s.money.income &&
      p.money.prices === s.money.prices &&
      p.money.startCapital === s.money.startCapital &&
      p.bots.friendliness === s.bots.friendliness &&
      p.bots.criticism === s.bots.criticism &&
      p.bots.pushiness === s.bots.pushiness,
  );
}

export function speedById(id: string) {
  return SPEEDS.find((s) => s.id === id) ?? SPEEDS.find((s) => s.id === DEFAULT_SPEED)!;
}

export function catchUpById(id: string) {
  return CATCH_UP.find((c) => c.id === id) ?? CATCH_UP.find((c) => c.id === DEFAULT_CATCH_UP)!;
}

/** Alle wirksamen Faktoren aus den Einstellungen (wird pro Tick neu gelesen) */
export function effectiveFactors(s: Settings) {
  return {
    income: FACTORS.income[lv(s.money.income)],
    prices: FACTORS.prices[lv(s.money.prices)],
    startCapital: FACTORS.startCapital[lv(s.money.startCapital)],
    feedActivity: FACTORS.activity[lv(s.world.feed)],
    chatActivity: FACTORS.activity[lv(s.world.chat)],
    friendliness: FACTORS.friendliness[lv(s.bots.friendliness)],
    criticism: FACTORS.criticism[lv(s.bots.criticism)],
    pushiness: FACTORS.pushiness[lv(s.bots.pushiness)],
  };
}

export type Factors = ReturnType<typeof effectiveFactors>;
