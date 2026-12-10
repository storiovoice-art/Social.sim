/**
 * Datenmodell des Spielstands. Alles hier ist reines JSON (serialisierbar).
 * Geldbeträge sind IMMER ganze Cent (Typ Cents).
 */
import type { CategoryId, SourceKind } from '../config/economy';
import type { Settings } from '../config/settings';

export type Cents = number;
/** Spielminuten seit Spielbeginn (GAME.startDateUtc) */
export type GameTime = number;

// ---------------------------------------------------------------- Avatar
export interface AvatarConfig {
  skin: string; // Item-ID Slot "haut"
  face: string; // Slot "gesicht"
  hair: string; // Slot "frisur"
  hairColor: string; // Farb-ID
  outfit: string; // Slot "kleidung"
  outfitColor: string; // Farb-ID
  glasses: string | null; // Slot "brille"
  accessory: string | null; // Slot "schmuck"
  background: string; // Farb-ID
}

// ---------------------------------------------------------------- Welt
export interface Personality {
  /** alle Werte 0 … 1 */
  friendliness: number;
  criticism: number;
  activity: number;
  discretion: number;
  humor: number;
}

export interface BotMemoryEntry {
  t: GameTime;
  kind: string;
  text: string;
}

export interface BotMemory {
  /** Beziehung zum Spieler, –100 … 100 */
  relation: number;
  /** Kennt der Bot den Spieler persönlich? */
  knowsPlayer: boolean;
  lastContact: GameTime | null;
  lastMoney: GameTime | null;
  recent: BotMemoryEntry[];
}

export type RelationKind = 'familie' | 'freund' | 'kollege' | 'bekannt';

export interface Bot {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  job: string;
  companyId: string | null;
  interests: string[];
  personality: Personality;
  avatar: AvatarConfig;
  phone: string;
  email: string;
  /** 0 … 100 */
  fame: number;
  relations: { friends: string[]; colleagues: string[]; family: string[] };
  accountId: string;
  wakeHour: number;
  sleepHour: number;
  memory: BotMemory;
}

export type CompanySize = 'klein' | 'mittel' | 'gross';

export interface Company {
  id: string;
  name: string;
  industry: string;
  size: CompanySize;
  /** Ruf 0 … 100 */
  reputation: number;
  email: string;
  accountId: string;
  /** Bild-ID für das Logo (Platzhalter, bis echte Bilder vorliegen) */
  logo: string;
  founded: number;
}

export interface WorldState {
  seed: number;
  bots: Bot[];
  companies: Company[];
}

// ---------------------------------------------------------------- Spieler
export interface PlayerContact {
  botId: string;
  relation: RelationKind;
  since: GameTime;
}

export interface PlayerState {
  name: string;
  avatar: AvatarConfig;
  /** Eigene Mailadresse (Postfach) */
  email: string;
  /** Eigene Nummer (vorbereitet für Plauder, Etappe 3) */
  phone: string;
  /** Besitzene Avatar-Teile (Item-IDs) */
  inventory: string[];
  contacts: PlayerContact[];
  /** Bekanntheit und Ruf 0 … 100 */
  fame: number;
  reputation: number;
  /** Konto-IDs */
  accounts: { giro: string; cash: string; business: string[] };
}

// ---------------------------------------------------------------- Ledger
export type AccountKind = 'giro' | 'sparen' | 'bargeld' | 'geschaeft' | 'extern' | 'system';

export interface Account {
  id: string;
  /** 'player' | 'bot:<id>' | 'company:<id>' | 'system' */
  owner: string;
  kind: AccountKind;
  name: string;
  number: string;
  balance: Cents;
  allowOverdraft: boolean;
  createdAt: GameTime;
  closed: boolean;
  /** Sparziel (nur Sparfächer) */
  goal?: Cents;
}

export interface TxnSource {
  kind: SourceKind;
  /** Verweis auf den Ursprung (z. B. Mail-ID, Abo-ID, Bot-ID) */
  ref?: string;
  /** App, die den Ursprung anzeigt (Deep-Link) */
  app?: string;
}

export interface Txn {
  id: string;
  time: GameTime;
  from: string;
  to: string;
  amount: Cents;
  purpose: string;
  category: CategoryId;
  source: TxnSource;
  /** Kontostände nach der Buchung */
  fromBalance: Cents;
  toBalance: Cents;
}

export interface LedgerArchiveEntry {
  /** 'JJJJ-MM' */
  month: string;
  account: string;
  incoming: Cents;
  outgoing: Cents;
  count: number;
}

export interface LedgerState {
  accounts: Record<string, Account>;
  txns: Txn[];
  archive: LedgerArchiveEntry[];
}

// ---------------------------------------------------------------- Abos
export type IntervalUnit = 'day' | 'week' | 'month' | 'year';

export interface Subscription {
  id: string;
  kind: 'abo' | 'dauerauftrag';
  name: string;
  /** Empfängername zur Anzeige */
  payee: string;
  from: string;
  to: string;
  amount: Cents;
  interval: { unit: IntervalUnit; every: number };
  /** Tag im Monat für Monats-/Jahresintervalle (1–31, wird gekappt) */
  anchorDay: number;
  /** Nächste planmäßige Abbuchung (Spielminuten) */
  nextDue: GameTime;
  /** Wenn ein Versuch fehlschlug: nächster Wiederholungsversuch */
  retryAt: GameTime | null;
  status: 'aktiv' | 'gekuendigt' | 'pausiert';
  createdAt: GameTime;
  cancelledAt: GameTime | null;
  failures: number;
  category: CategoryId;
  source: TxnSource;
  /** Wie oft wurde schon erfolgreich abgebucht */
  payments: number;
}

// ---------------------------------------------------------------- Ereignisse
export interface WorldEvent {
  id: string;
  time: GameTime;
  type: string;
  tags: string[];
  /** Beteiligte: Bot-IDs, Firmen-IDs oder 'player' */
  actors: string[];
  text: string;
  data?: Record<string, unknown>;
}

/** Vorschaukarte auf Inhalte einer App (z. B. Funkel-Beitrag in einer Mail) */
export interface EmbedRef {
  app: string;
  type: string;
  id: string;
}

export interface DeepLink {
  app: string;
  route: string;
  params?: Record<string, string>;
}

export interface Notification {
  id: string;
  time: GameTime;
  app: string;
  title: string;
  body: string;
  link?: DeepLink;
  read: boolean;
  /** Während des Nachholens entstanden (kein Banner) */
  quiet: boolean;
  /** Art innerhalb der App (einzeln abschaltbar, z. B. „like“) */
  kind?: string;
  /** Gruppierungsschlüssel: gleichartige ungelesene Benachrichtigungen werden zusammengefasst */
  group?: string;
  /** Anzahl zusammengefasster Ereignisse */
  count?: number;
}

export interface Job {
  id: string;
  at: GameTime;
  type: string;
  payload: Record<string, unknown>;
}

// ---------------------------------------------------------------- Spielstand
export interface ModuleSlot {
  /** Schema-Version der Moduldaten */
  v: number;
  data: unknown;
}

export interface GameState {
  meta: {
    saveVersion: number;
    appVersion: string;
    /** echte Zeit (ms) bei Erstellung und letztem Speichern */
    createdReal: number;
    lastReal: number;
    /** Einmalige ID des Spielstands */
    gameId: string;
  };
  /** Aktuelle Spielzeit (Spielminuten) */
  now: GameTime;
  settings: Settings;
  player: PlayerState;
  world: WorldState;
  ledger: LedgerState;
  subscriptions: Subscription[];
  events: WorldEvent[];
  notifications: Notification[];
  jobs: Job[];
  /** Fortlaufende Zähler für IDs */
  counters: Record<string, number>;
  /** Wiederholungsschutz des Text-Generators: zuletzt genutzte Varianten je Symbol */
  textMemory: Record<string, string[]>;
  /** Tageszähler (z. B. Mails pro Tag), Schlüssel enthält den Spieltag */
  daily: Record<string, number>;
  /** Daten der App-Module (je Modul mit eigener Schema-Version) */
  modules: Record<string, ModuleSlot>;
}
