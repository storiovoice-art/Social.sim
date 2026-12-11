/**
 * Funkel – Datenmodell (Teil des Spielstands, Moduldaten state.modules.funkel).
 * Alles ist reines JSON.
 */
import type { MotifId } from '../../config/funkel';
import type { AvatarConfig, Cents, GameTime } from '../../core/types';

export type AccountKind = 'privat' | 'zweit' | 'firma' | 'bot';

/** Firmenkonto (Etappe 7 baut die Bedienung): Eigentümer, Betreuer, Freigabe */
export interface FirmSettings {
  /** Eigentümer: 'player' oder 'company:<id>' */
  ownerId: string;
  /** Wer das Konto betreut (später: Mitarbeiter-ID), null = Eigentümer selbst */
  managerRole: string | null;
  /** Vorab-Freigabe jedes Beitrags oder selbstständiges Posten */
  approvalMode: 'vorab' | 'selbststaendig';
}

export interface FAccount {
  id: string;
  handle: string;
  name: string;
  bio: string;
  kind: AccountKind;
  /** 'player' | 'bot:<id>' | 'company:<id>' */
  owner: string;
  botId?: string;
  companyId?: string;
  /** Eigener Avatar (Spielerkonten); Bots nutzen den Avatar ihres Bots */
  avatar?: AvatarConfig;
  private: boolean;
  createdAt: GameTime;
  /** Per E-Mail bestätigt (Spielerkonten) */
  verified: boolean;
  /** Publikum außerhalb der Welt (virtuelle Follower) */
  audience: number;
  firm?: FirmSettings;
}

export type PostKind = 'bild' | 'kurz' | 'lang' | 'antwort' | 'weiterposten' | 'zitat';
export type Mood = 'positiv' | 'neutral' | 'negativ';

/** Vorschaukarte (allgemein): Typ + ID, Deep-Link ergibt sich daraus */
export interface Embed {
  app: string;
  type: 'beitrag' | 'profil' | 'spende';
  id: string;
}

export interface Post {
  id: string;
  author: string;
  kind: PostKind;
  time: GameTime;
  /** Unterschrift, Kurztext oder Langtext */
  text: string;
  title?: string;
  /** Bild-ID: Manifest („beitrag/…“) oder eigenes Bild („eigen:<id>“) */
  image?: string;
  motifs: MotifId[];
  mood: Mood;
  /** Hashtags (klein, ohne #) */
  tags: string[];
  /** Erwähnte Konto-IDs */
  mentions: string[];
  /** Thema (Interesse oder Trend-ID) – für Feed und Reichweite */
  topic?: string;
  /** Bezug: Antwort, Weiterposten, Zitat */
  ref?: string;
  embed?: Embed;
  /** Spendenaufruf zum Beitrag */
  donation?: string;
  /** Anzeige (Werbebeitrag) */
  ad?: string;
  edited?: GameTime;
  likes: number;
  /** Wer gefällt (Konto-IDs, begrenzt); Spielerkonten immer enthalten */
  likedBy: string[];
  comments: number;
  reposts: number;
  /** Handynummer erkannt (Ereignis wurde erzeugt) */
  numberLeak?: boolean;
}

export interface Comment {
  id: string;
  post: string;
  author: string;
  parent: string | null;
  depth: number;
  text: string;
  time: GameTime;
  likes: number;
  likedBy: string[];
  edited?: GameTime;
  /** Gelöscht: bleibt als Platzhalter, damit Antworten erhalten bleiben */
  deleted?: boolean;
}

export type ActivityType = 'like' | 'kommentar' | 'antwort' | 'erwaehnung' | 'follower' | 'anfrage' | 'spende' | 'meilenstein' | 'weiterposten';

export interface Activity {
  id: string;
  /** Spielerkonto, dem die Aktivität gilt */
  account: string;
  type: ActivityType;
  /** Auslöser (Konto-ID) */
  actor?: string;
  post?: string;
  comment?: string;
  donation?: string;
  amount?: Cents;
  value?: number;
  text?: string;
  time: GameTime;
}

export interface FollowRequest {
  from: string;
  to: string;
  time: GameTime;
}

export interface Trend {
  id: string;
  /** Hashtag (klein, ohne #) */
  tag: string;
  label: string;
  /** Interessen/Motive, die der Trend berührt */
  topics: string[];
  mood: Mood;
  /** Art des Ereignisses (sport, wetter, feiertag, skandal, produkt, promi, welt) */
  kind?: string;
  start: GameTime;
  end: GameTime;
  /** Weltereignis, aus dem der Trend entstand */
  event?: string;
  /** Beiträge mit diesem Trend (Zähler) */
  posts: number;
}

/** Anzeige: dieselbe Stelle nutzen in Etappe 7 auch Kampagnen des Spielers */
export interface Ad {
  id: string;
  /** Auftraggeber: 'company:<id>' oder 'player:<kontoId>' */
  sponsor: string;
  /** Werbebeitrag */
  post: string;
  /** Zielgruppe: Interessen (leer = alle) */
  target: { interests: string[] };
  budget: Cents;
  spent: Cents;
  start: GameTime;
  end: GameTime;
  impressions: number;
}

export interface Donor {
  /** Konto (Ledger) des Spenders */
  from: string;
  /** Anzeigename */
  name: string;
  botId?: string;
  amount: Cents;
  message: string;
  time: GameTime;
  txn: string;
}

export interface Donation {
  id: string;
  /** Funkel-Konto, das sammelt */
  account: string;
  purpose: string;
  goal: Cents;
  raised: Cents;
  start: GameTime;
  end: GameTime;
  status: 'aktiv' | 'beendet';
  /** Ziel erreicht (genau einmal gesetzt) */
  reachedAt?: GameTime;
  /** Ledger-Konto, auf das die Spenden gehen */
  payTo: string;
  donors: Donor[];
  post?: string;
  thanksPost?: string;
}

/** Metadaten eines eigenen Bildes (Datei liegt im Bildspeicher) */
export interface OwnImage {
  id: string;
  w: number;
  h: number;
  bytes: number;
  /** Vorschaubild als Daten-URL (klein) */
  thumb: string;
  time: GameTime;
}

/** Archiv: Monatssumme alter Beiträge je Konto */
export interface PostArchive {
  month: string;
  account: string;
  posts: number;
  likes: number;
  comments: number;
}

export interface FunkelData {
  accounts: Record<string, FAccount>;
  /** Folge-Graph: Konto → Konten, denen es folgt */
  following: Record<string, string[]>;
  requests: FollowRequest[];
  blocked: Record<string, string[]>;
  muted: Record<string, string[]>;
  posts: Post[];
  comments: Record<string, Comment[]>;
  activity: Activity[];
  /** Aktives Spielerkonto (null = noch nicht angemeldet) */
  active: string | null;
  /** Letzter Besuch je Spielerkonto (Spielzeit) */
  lastSeen: Record<string, GameTime>;
  /** Vorletzter Besuch (für „Neu seit deinem letzten Besuch“) */
  prevSeen: Record<string, GameTime>;
  trends: Trend[];
  ads: Ad[];
  donations: Donation[];
  images: OwnImage[];
  archive: PostArchive[];
  /** Erreichte Meilensteine je Spielerkonto */
  milestones: Record<string, number[]>;
  /** Pro-Abo: Abo-ID im Abo-System (Etappe 1) */
  proSub: string | null;
  /** Wiederholungsschutz: zuletzt geschriebene Kommentar-Kerne je Bot */
  recentTexts: Record<string, number[]>;
  /** Einstellungen der App */
  prefs: { imagePreview: boolean; dataSaver: boolean };
}
