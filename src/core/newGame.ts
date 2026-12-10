/**
 * Neues Spiel anlegen: Welt erzeugen, Konten eröffnen, Spieler anlegen,
 * Module initialisieren.
 */
import { ECONOMY } from '../config/economy';
import { GAME } from '../config/game';
import { DEFAULT_SETTINGS, effectiveFactors, type Settings } from '../config/settings';
import { WORLD } from '../config/world';
import { sanitizeAvatar, starterInventory } from './avatar/avatar';
import { SYSTEM_ACCOUNT, createLedger, openAccount, transfer } from './ledger';
import { Rng, hash32, rngFor } from './rng';
import { Simulation, type Registry } from './sim';
import type { AvatarConfig, Bot, GameState, PlayerContact, RelationKind } from './types';
import { generateWorld, type WorldOptions } from './world/worldgen';

export interface NewGameOptions extends WorldOptions {
  seed: number;
  playerName: string;
  avatar: AvatarConfig;
  /** vollständige Adresse, z. B. kim@postwolke.sim */
  email: string;
  settings?: Partial<Settings>;
  realNow?: number;
}

export const PLAYER_GIRO = 'p:giro';
export const PLAYER_CASH = 'p:bar';

export function mergeSettings(partial: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    money: { ...DEFAULT_SETTINGS.money, ...(partial.money ?? {}) },
    world: { ...DEFAULT_SETTINGS.world, ...(partial.world ?? {}) },
    bots: { ...DEFAULT_SETTINGS.bots, ...(partial.bots ?? {}) },
    notifications: { ...(partial.notifications ?? {}) },
  };
}

function emptyState(seed: number, settings: Settings, realNow: number): GameState {
  return {
    meta: { saveVersion: GAME.saveVersion, appVersion: GAME.version, createdReal: realNow, lastReal: realNow, gameId: hash32('spiel', seed, realNow).toString(36) },
    now: 0,
    settings,
    player: {
      name: '',
      avatar: sanitizeAvatar(undefined),
      email: '',
      phone: '',
      inventory: [],
      contacts: [],
      fame: 0,
      reputation: 50,
      accounts: { giro: PLAYER_GIRO, cash: PLAYER_CASH, business: [] },
    },
    world: { seed, bots: [], companies: [] },
    ledger: createLedger(),
    subscriptions: [],
    events: [],
    notifications: [],
    jobs: [],
    counters: {},
    textMemory: {},
    daily: {},
    modules: {},
  };
}

/** Wählt die Startkontakte des Spielers (Familie, Freunde, Bekannte) */
function pickContacts(rng: Rng, bots: Bot[]): PlayerContact[] {
  const pool = rng.shuffle(bots.filter((b) => b.fame < 60));
  const out: PlayerContact[] = [];
  const take = (relation: RelationKind, n: number, filter: (b: Bot) => boolean) => {
    for (const b of pool) {
      if (n <= 0) break;
      if (out.some((c) => c.botId === b.id) || !filter(b)) continue;
      out.push({ botId: b.id, relation, since: 0 });
      n--;
    }
  };
  take('familie', WORLD.playerContacts.familie, (b) => b.age >= 40);
  take('freund', WORLD.playerContacts.freund, (b) => b.age < 50);
  take('bekannt', WORLD.playerContacts.bekannt, () => true);
  return out;
}

export function createNewGame(registry: Registry, opts: NewGameOptions): Simulation {
  const realNow = opts.realNow ?? Date.now();
  const settings = mergeSettings(opts.settings);
  const state = emptyState(opts.seed >>> 0, settings, realNow);
  const sim = new Simulation(state, registry);
  const ctx = sim.ctx();
  const ledger = state.ledger;
  const idc = () => ctx.nextId('tx');

  // Welt
  const world = generateWorld(state.world.seed, opts);
  state.world.bots = world.bots;
  state.world.companies = world.companies;
  for (const b of world.bots) openAccount(ledger, { id: b.accountId, owner: `bot:${b.id}`, kind: 'extern', name: `Konto ${b.firstName} ${b.lastName}`, time: 0, prefix: 'XB' });
  for (const c of world.companies) openAccount(ledger, { id: c.accountId, owner: `company:${c.id}`, kind: 'extern', name: c.name, time: 0, prefix: 'XF' });
  for (const [acc, amount] of Object.entries(world.balances)) {
    transfer(state, { from: SYSTEM_ACCOUNT, to: acc, amount, purpose: 'Startguthaben', category: 'startkapital', source: { kind: 'start' }, time: 0 }, idc);
  }

  // Spieler
  const p = state.player;
  p.name = opts.playerName.trim();
  p.avatar = sanitizeAvatar(opts.avatar);
  p.email = opts.email.trim().toLowerCase();
  p.inventory = starterInventory();
  const prng = rngFor(state.world.seed, 'spieler');
  const phones = new Set(world.bots.map((b) => b.phone));
  do {
    p.phone = `${WORLD.phonePrefix}${prng.int(10, 99)} ${prng.int(100, 999)} ${prng.int(1000, 9999)}`;
  } while (phones.has(p.phone));
  p.contacts = pickContacts(prng, world.bots);
  for (const c of p.contacts) {
    const bot = world.bots.find((b) => b.id === c.botId)!;
    bot.memory.knowsPlayer = true;
    bot.memory.relation = WORLD.contactRelation[c.relation];
  }
  openAccount(ledger, { id: PLAYER_GIRO, owner: 'player', kind: 'giro', name: 'Girokonto', time: 0, allowOverdraft: ECONOMY.allowOverdraft, prefix: ECONOMY.accountPrefix });
  openAccount(ledger, { id: PLAYER_CASH, owner: 'player', kind: 'bargeld', name: 'Bargeld', time: 0, prefix: 'BAR' });
  const capital = effectiveFactors(settings).startCapital;
  transfer(state, { from: SYSTEM_ACCOUNT, to: PLAYER_GIRO, amount: capital, purpose: 'Startkapital', category: 'startkapital', source: { kind: 'start' }, time: 0 }, idc);

  // Module
  for (const m of registry.modules) state.modules[m.id] = { v: m.schemaVersion, data: m.init ? m.init(ctx) : {} };
  for (const m of registry.modules) m.onNewGame?.(ctx);
  sim.changed();
  return sim;
}

/** Ist eine Mailadresse schon vergeben (Bots, Firmen, System)? */
export type MailWorld = { world: { bots: { email: string }[]; companies: { email: string }[] } };

export function isEmailTaken(state: MailWorld, address: string, reserved: string[] = []): boolean {
  const a = address.trim().toLowerCase();
  return state.world.bots.some((b) => b.email === a) || state.world.companies.some((c) => c.email === a) || reserved.includes(a);
}

export function isPlayerAccount(state: GameState, id: string): boolean {
  return state.ledger.accounts[id]?.owner === 'player';
}
