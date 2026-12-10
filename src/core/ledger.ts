/**
 * Geld-Ledger: das einzige System, das Kontostände verändert.
 *
 * Regeln:
 *  - Beträge sind ganze, positive Cent.
 *  - Jede Bewegung ist eine Buchung (Txn) von einem Konto auf ein anderes.
 *  - Keine Überziehung, außer das Konto erlaubt es ausdrücklich (nur das
 *    Systemkonto „Welt“, das neues Geld in die Welt bringt).
 *  - Die Summe ALLER Kontostände ist immer 0 (das Systemkonto ist negativ
 *    um genau die Geldmenge, die in der Welt existiert).
 */
import { LIMITS } from '../config/game';
import type { CategoryId } from '../config/economy';
import { monthKey, MIN_PER_DAY } from './time';
import type { Account, AccountKind, Cents, GameState, GameTime, LedgerState, Txn, TxnSource } from './types';
import { hash32 } from './rng';

export const SYSTEM_ACCOUNT = 'sys:welt';

export function createLedger(): LedgerState {
  return {
    accounts: {
      [SYSTEM_ACCOUNT]: {
        id: SYSTEM_ACCOUNT,
        owner: 'system',
        kind: 'system',
        name: 'Welt',
        number: '—',
        balance: 0,
        allowOverdraft: true,
        createdAt: 0,
        closed: false,
      },
    },
    txns: [],
    archive: [],
  };
}

export function isCents(n: unknown): n is Cents {
  return typeof n === 'number' && Number.isSafeInteger(n);
}

/** Fiktive, gut lesbare Kontonummer (deterministisch aus der Konto-ID) */
export function accountNumber(prefix: string, id: string): string {
  const h = hash32('konto', id).toString().padStart(10, '0').slice(0, 10);
  return `${prefix}00 ${h.slice(0, 4)} ${h.slice(4, 8)} ${h.slice(8)}`;
}

export function openAccount(
  ledger: LedgerState,
  opts: { id: string; owner: string; kind: AccountKind; name: string; time: GameTime; allowOverdraft?: boolean; goal?: Cents; prefix?: string },
): Account {
  if (ledger.accounts[opts.id]) throw new Error(`Konto ${opts.id} existiert bereits`);
  const acc: Account = {
    id: opts.id,
    owner: opts.owner,
    kind: opts.kind,
    name: opts.name,
    number: accountNumber(opts.prefix ?? 'KB', opts.id),
    balance: 0,
    allowOverdraft: opts.allowOverdraft ?? false,
    createdAt: opts.time,
    closed: false,
  };
  if (opts.goal !== undefined) acc.goal = opts.goal;
  ledger.accounts[opts.id] = acc;
  return acc;
}

export type TransferResult =
  | { ok: true; txn: Txn }
  | { ok: false; reason: 'betrag' | 'konto' | 'gleich' | 'deckung' | 'geschlossen'; message: string };

export interface TransferInput {
  from: string;
  to: string;
  amount: Cents;
  purpose: string;
  category: CategoryId;
  source: TxnSource;
  time: GameTime;
}

/** Prüft eine Buchung, ohne sie auszuführen */
export function checkTransfer(ledger: LedgerState, input: Omit<TransferInput, 'time' | 'purpose' | 'category' | 'source'>): TransferResult | null {
  const { from, to, amount } = input;
  if (!isCents(amount) || amount <= 0) return { ok: false, reason: 'betrag', message: 'Ungültiger Betrag.' };
  const a = ledger.accounts[from];
  const b = ledger.accounts[to];
  if (!a || !b) return { ok: false, reason: 'konto', message: 'Konto nicht gefunden.' };
  if (from === to) return { ok: false, reason: 'gleich', message: 'Absender und Empfänger sind identisch.' };
  if (a.closed || b.closed) return { ok: false, reason: 'geschlossen', message: 'Konto ist aufgelöst.' };
  if (!a.allowOverdraft && a.balance - amount < 0) return { ok: false, reason: 'deckung', message: 'Nicht genug Guthaben.' };
  return null;
}

/**
 * Führt eine Buchung aus. Es wird nie etwas teilweise gebucht: entweder
 * beide Konten ändern sich und die Buchung wird protokolliert, oder nichts.
 */
export function transfer(state: GameState, input: TransferInput, idCounter: () => string): TransferResult {
  const ledger = state.ledger;
  const err = checkTransfer(ledger, input);
  if (err) return err;
  const a = ledger.accounts[input.from];
  const b = ledger.accounts[input.to];
  a.balance -= input.amount;
  b.balance += input.amount;
  const txn: Txn = {
    id: idCounter(),
    time: input.time,
    from: input.from,
    to: input.to,
    amount: input.amount,
    purpose: input.purpose,
    category: input.category,
    source: input.source,
    fromBalance: a.balance,
    toBalance: b.balance,
  };
  ledger.txns.push(txn);
  return { ok: true, txn };
}

/** Summe aller Kontostände (muss immer 0 sein) */
export function totalBalance(ledger: LedgerState): number {
  let sum = 0;
  for (const id in ledger.accounts) sum += ledger.accounts[id].balance;
  return sum;
}

/**
 * Vollständige Prüfung: Summen gehen auf, alle Beträge sind ganze Cent,
 * kein unerlaubt überzogenes Konto, und die archivierten plus offenen
 * Buchungen erklären jeden Kontostand exakt.
 */
export function verifyLedger(ledger: LedgerState): string[] {
  const problems: string[] = [];
  if (totalBalance(ledger) !== 0) problems.push(`Summe aller Konten ist ${totalBalance(ledger)} statt 0`);
  const computed: Record<string, number> = {};
  for (const id in ledger.accounts) computed[id] = 0;
  for (const e of ledger.archive) computed[e.account] = (computed[e.account] ?? 0) + e.incoming - e.outgoing;
  for (const t of ledger.txns) {
    if (!isCents(t.amount) || t.amount <= 0) problems.push(`Buchung ${t.id} hat ungültigen Betrag ${t.amount}`);
    computed[t.from] = (computed[t.from] ?? 0) - t.amount;
    computed[t.to] = (computed[t.to] ?? 0) + t.amount;
  }
  for (const id in ledger.accounts) {
    const acc = ledger.accounts[id];
    if (!isCents(acc.balance)) problems.push(`Konto ${id} hat keinen ganzen Centbetrag`);
    if (!acc.allowOverdraft && acc.balance < 0) problems.push(`Konto ${id} ist überzogen (${acc.balance})`);
    if (computed[id] !== acc.balance) problems.push(`Konto ${id}: Buchungen ergeben ${computed[id]}, Stand ist ${acc.balance}`);
  }
  return problems;
}

/** Alle Buchungen eines oder mehrerer Konten, neueste zuerst */
export function txnsFor(ledger: LedgerState, accountIds: string[]): Txn[] {
  const set = new Set(accountIds);
  const out: Txn[] = [];
  for (let i = ledger.txns.length - 1; i >= 0; i--) {
    const t = ledger.txns[i];
    if (set.has(t.from) || set.has(t.to)) out.push(t);
  }
  return out;
}

/**
 * Archivierung: alte Buchungen werden zu Monatssummen je Konto
 * zusammengefasst. Kontostände bleiben unverändert und erklärbar.
 */
export function archiveLedger(ledger: LedgerState, now: GameTime, isPlayerAccount: (id: string) => boolean): number {
  const foreignCut = now - LIMITS.ledgerArchiveForeignAfterDays * MIN_PER_DAY;
  const playerCut = now - LIMITS.ledgerArchivePlayerAfterDays * MIN_PER_DAY;
  const keep: Txn[] = [];
  let archived = 0;
  const index = new Map<string, number>();
  ledger.archive.forEach((e, i) => index.set(`${e.month}|${e.account}`, i));
  const add = (month: string, account: string, incoming: number, outgoing: number) => {
    const key = `${month}|${account}`;
    let i = index.get(key);
    if (i === undefined) {
      i = ledger.archive.length;
      ledger.archive.push({ month, account, incoming: 0, outgoing: 0, count: 0 });
      index.set(key, i);
    }
    const e = ledger.archive[i];
    e.incoming += incoming;
    e.outgoing += outgoing;
    e.count += 1;
  };
  for (const t of ledger.txns) {
    const involvesPlayer = isPlayerAccount(t.from) || isPlayerAccount(t.to);
    const cut = involvesPlayer ? playerCut : foreignCut;
    if (t.time < cut) {
      const m = monthKey(t.time);
      add(m, t.from, 0, t.amount);
      add(m, t.to, t.amount, 0);
      archived++;
    } else keep.push(t);
  }
  ledger.txns = keep;
  return archived;
}
