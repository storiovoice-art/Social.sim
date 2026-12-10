/**
 * Migrationen: alte Spielstände werden schrittweise auf das aktuelle Format
 * gebracht. Regeln für spätere Etappen:
 *  1. Format ändern → GAME.saveVersion erhöhen und hier eine Migration
 *     `alteVersion: (s) => neuerStand` ergänzen. Nie alte Migrationen ändern.
 *  2. Moduldaten ändern → schemaVersion des Moduls erhöhen und
 *     CoreModule.migrations ergänzen.
 *  3. Neues Modul → braucht nur init(); fehlt es im Spielstand, wird es beim
 *     Laden automatisch angelegt.
 *  4. Unbekannte Felder und Module (z. B. aus einer neueren Version) werden
 *     nicht gelöscht.
 */
import { GAME } from '../../config/game';
import { DEFAULT_SETTINGS, type Settings } from '../../config/settings';
import { sanitizeAvatar } from '../avatar/avatar';
import { createLedger } from '../ledger';
import { Simulation, type Registry } from '../sim';
import type { GameState } from '../types';

export type Migration = (state: any) => any;

/** Globale Migrationen: Schlüssel = Ausgangsversion */
export const MIGRATIONS: Record<number, Migration> = {
  // Beispiel für die Zukunft:
  // 1: (s) => { s.neuesFeld = []; return s; },
};

export class SaveTooNewError extends Error {
  constructor(public version: number) {
    super(`Der Spielstand stammt aus einer neueren App-Version (Format ${version}). Bitte die App aktualisieren.`);
  }
}

export interface MigrationResult {
  state: GameState;
  fromVersion: number;
  migrated: boolean;
}

/** Fehlende Felder mit Standardwerten auffüllen (vorwärtskompatibel) */
export function normalizeState(s: any): GameState {
  s.meta ??= { saveVersion: GAME.saveVersion, appVersion: GAME.version, createdReal: 0, lastReal: 0, gameId: 'unbekannt' };
  s.now ??= 0;
  const st: Partial<Settings> = s.settings ?? {};
  s.settings = {
    ...DEFAULT_SETTINGS,
    ...st,
    money: { ...DEFAULT_SETTINGS.money, ...(st.money ?? {}) },
    world: { ...DEFAULT_SETTINGS.world, ...(st.world ?? {}) },
    bots: { ...DEFAULT_SETTINGS.bots, ...(st.bots ?? {}) },
    notifications: { ...(st.notifications ?? {}) },
  };
  s.ledger ??= createLedger();
  s.ledger.archive ??= [];
  s.subscriptions ??= [];
  s.events ??= [];
  s.notifications ??= [];
  s.jobs ??= [];
  s.counters ??= {};
  s.textMemory ??= {};
  s.daily ??= {};
  s.modules ??= {};
  if (s.player) {
    s.player.avatar = sanitizeAvatar(s.player.avatar);
    s.player.inventory ??= [];
    s.player.contacts ??= [];
    s.player.accounts ??= { giro: 'p:giro', cash: 'p:bar', business: [] };
    s.player.accounts.business ??= [];
  }
  if (s.world?.bots) for (const b of s.world.bots) b.memory ??= { relation: 0, knowsPlayer: false, lastContact: null, lastMoney: null, recent: [] };
  return s as GameState;
}

/**
 * Bringt einen rohen Spielstand auf das aktuelle Format.
 * `migrations` und `target` sind für Tests austauschbar.
 */
export function migrateState(raw: any, registry: Registry, migrations: Record<number, Migration> = MIGRATIONS, target: number = GAME.saveVersion): MigrationResult {
  if (!raw || typeof raw !== 'object') throw new Error('Spielstand ist leer oder beschädigt.');
  let s = raw;
  const fromVersion: number = s.meta?.saveVersion ?? 1;
  if (fromVersion > target) throw new SaveTooNewError(fromVersion);
  let v = fromVersion;
  while (v < target) {
    const m = migrations[v];
    if (!m) throw new Error(`Keine Migration von Format ${v} auf ${v + 1} vorhanden.`);
    s = m(s);
    v++;
    s.meta ??= {};
    s.meta.saveVersion = v;
  }
  let migrated = v !== fromVersion;
  const state = normalizeState(s);
  state.meta.saveVersion = target;

  // Module: fehlende anlegen, alte Schemas migrieren
  const sim = new Simulation(state, registry);
  for (const mod of registry.modules) {
    const slot = state.modules[mod.id];
    if (!slot) {
      state.modules[mod.id] = { v: mod.schemaVersion, data: mod.init ? mod.init(sim.ctx()) : {} };
      migrated = true;
      continue;
    }
    if (slot.v > mod.schemaVersion) throw new SaveTooNewError(slot.v);
    while (slot.v < mod.schemaVersion) {
      const m = mod.migrations?.[slot.v];
      if (!m) throw new Error(`Modul ${mod.id}: keine Migration von Schema ${slot.v} auf ${slot.v + 1}.`);
      slot.data = m(slot.data, state);
      slot.v++;
      migrated = true;
    }
  }
  return { state, fromVersion, migrated };
}
