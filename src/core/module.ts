/**
 * Modulsystem (Kernseite). Jede App bringt ein CoreModule mit: Speicherschema
 * mit Version und Migrationen, Befehle, Ereignis-Handler, Jobs, Effekte für
 * Aktionsmails, Bot-Aktionen und Textvorlagen. Die UI-Seite (Screens, Icon)
 * liegt getrennt in src/apps/<id>/ui und kennt den Kern, nicht umgekehrt.
 */
import type { Grammar } from './content/textgen';
import type { ReachInfo } from './reach';
import type { Ctx } from './sim';
import type { Bot, GameState } from './types';

export interface BusEvent<P = any> {
  type: string;
  payload: P;
  time: number;
}

export interface EffectResult {
  ok: boolean;
  message: string;
  /** Wenn false, bleibt der Button aktiv (z. B. „Später“) */
  consume?: boolean;
}

export interface EffectMeta {
  /** Herkunft (z. B. Mail-ID) – Idempotenz-Schlüssel */
  ref: string;
  app: string;
}

export type EffectHandler = (ctx: Ctx, params: Record<string, any>, meta: EffectMeta) => EffectResult;

/** Eine Bot-Aktion. Neue Apps hängen einfach weitere an. */
export interface BotAction {
  id: string;
  /** Gewicht für diesen Bot jetzt (0 = nicht möglich). Basis: config/world BOTS.actionWeights */
  weight(ctx: Ctx, bot: Bot): number;
  /** Ausführen; false = doch nichts passiert (zählt nicht gegen das Budget) */
  run(ctx: Ctx, bot: Bot): boolean;
}

export interface CoreModule<D = any> {
  id: string;
  /** Version des Speicherschemas der Moduldaten */
  schemaVersion: number;
  /** Startdaten für ein neues Spiel oder wenn das Modul neu zu einem alten Spielstand kommt */
  init?(ctx: Ctx): D;
  /** Migrationen: Schlüssel = Ausgangsversion, Ergebnis = Daten der Version +1 */
  migrations?: Record<number, (data: any, state: GameState) => any>;
  /** Wird beim Anlegen eines neuen Spiels nach init() aller Module aufgerufen */
  onNewGame?(ctx: Ctx): void;
  on?: Record<string, (ctx: Ctx, event: BusEvent) => void>;
  onTick?(ctx: Ctx): void;
  /** Einmal pro Spieltag (Mitternacht) */
  onDay?(ctx: Ctx): void;
  /** Archivierung alter Daten (einmal pro Spieltag) */
  archive?(ctx: Ctx): void;
  commands?: Record<string, (ctx: Ctx, payload: any) => any>;
  jobs?: Record<string, (ctx: Ctx, payload: any) => void>;
  effects?: Record<string, EffectHandler>;
  botActions?: BotAction[];
  grammar?: Grammar;
  /** Zahl für das Badge am App-Icon */
  badge?(state: GameState): number;
  /** IDs der verwendeten Dateien im Bildspeicher (core/persistence/imageStore.ts) */
  blobs?(state: GameState): string[];
  /** Beitrag zum Reichweiten-Dienst (core/reach.ts) */
  reach?(state: GameState, subject: string): ReachInfo | null;
}

export function moduleData<D>(state: GameState, id: string): D {
  const slot = state.modules[id];
  if (!slot) throw new Error(`Modul ${id} hat keine Daten`);
  return slot.data as D;
}
