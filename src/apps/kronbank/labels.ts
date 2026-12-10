/** Anzeige-Hilfen für Konten und Buchungen (ohne UI-Abhängigkeit) */
import { CATEGORIES, SOURCE_KINDS } from '../../config/economy';
import { SYSTEM_ACCOUNT } from '../../core/ledger';
import type { GameState, Txn } from '../../core/types';

export interface Party {
  name: string;
  kind: 'spieler' | 'bot' | 'firma' | 'system';
  id?: string;
}

export function accountParty(state: GameState, accountId: string): Party {
  if (accountId === SYSTEM_ACCOUNT) return { name: state.settings.bankName, kind: 'system' };
  const acc = state.ledger.accounts[accountId];
  if (!acc) return { name: 'Unbekannt', kind: 'system' };
  if (acc.owner === 'player') return { name: acc.name, kind: 'spieler' };
  if (acc.owner.startsWith('bot:')) {
    const id = acc.owner.slice(4);
    const b = state.world.bots.find((x) => x.id === id);
    return { name: b ? `${b.firstName} ${b.lastName}` : acc.name, kind: 'bot', id };
  }
  if (acc.owner.startsWith('company:')) {
    const id = acc.owner.slice(8);
    const c = state.world.companies.find((x) => x.id === id);
    return { name: c?.name ?? acc.name, kind: 'firma', id };
  }
  return { name: acc.name, kind: 'system' };
}

/** Betrag aus Sicht der angegebenen Konten (+ Eingang, − Ausgang, 0 = intern) */
export function signedAmount(t: Txn, mine: Set<string>): number {
  const fromMine = mine.has(t.from);
  const toMine = mine.has(t.to);
  if (fromMine && toMine) return 0;
  return toMine ? t.amount : -t.amount;
}

/** Gegenpartei einer Buchung aus Sicht der eigenen Konten */
export function counterparty(state: GameState, t: Txn, mine: Set<string>): Party {
  const other = mine.has(t.from) ? t.to : t.from;
  return accountParty(state, other);
}

export const categoryLabel = (c: string) => (CATEGORIES as Record<string, { label: string; icon: string }>)[c]?.label ?? c;
export const categoryIcon = (c: string) => (CATEGORIES as Record<string, { label: string; icon: string }>)[c]?.icon ?? 'dot';
export const sourceLabel = (k: string) => (SOURCE_KINDS as Record<string, string>)[k] ?? k;
