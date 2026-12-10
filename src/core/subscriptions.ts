/**
 * Generisches Abo-System (Abos und Daueraufträge). Alle Abbuchungen laufen
 * über das Ledger. Wird in jedem Tick geprüft.
 */
import { ECONOMY } from '../config/economy';
import type { CategoryId } from '../config/economy';
import { addInterval, dayOfMonth } from './time';
import type { Cents, GameTime, IntervalUnit, Subscription, TxnSource } from './types';
import type { Ctx } from './sim';

export interface NewSubscription {
  kind: 'abo' | 'dauerauftrag';
  name: string;
  payee: string;
  from: string;
  to: string;
  amount: Cents;
  unit: IntervalUnit;
  every?: number;
  /** Erste Abbuchung */
  firstDue: GameTime;
  category: CategoryId;
  source: TxnSource;
}

export function createSubscription(ctx: Ctx, input: NewSubscription): Subscription {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error('Abo-Betrag muss positive ganze Cent sein');
  const sub: Subscription = {
    id: ctx.nextId('abo'),
    kind: input.kind,
    name: input.name,
    payee: input.payee,
    from: input.from,
    to: input.to,
    amount: input.amount,
    interval: { unit: input.unit, every: input.every ?? 1 },
    anchorDay: dayOfMonth(input.firstDue),
    nextDue: input.firstDue,
    retryAt: null,
    status: 'aktiv',
    createdAt: ctx.now,
    cancelledAt: null,
    failures: 0,
    category: input.category,
    source: { ...input.source, ref: input.source.ref },
    payments: 0,
  };
  if (!sub.source.ref) sub.source.ref = sub.id;
  ctx.state.subscriptions.push(sub);
  ctx.emit('abo.erstellt', { id: sub.id });
  return sub;
}

export function cancelSubscription(ctx: Ctx, id: string): boolean {
  const sub = ctx.state.subscriptions.find((s) => s.id === id);
  if (!sub || sub.status === 'gekuendigt') return false;
  sub.status = 'gekuendigt';
  sub.cancelledAt = ctx.now;
  sub.retryAt = null;
  ctx.emit('abo.gekuendigt', { id });
  return true;
}

/** Bucht alle fälligen Abos ab. Mehrere verpasste Termine werden einzeln nachgeholt. */
export function processSubscriptions(ctx: Ctx): void {
  const now = ctx.now;
  for (const sub of ctx.state.subscriptions) {
    if (sub.status !== 'aktiv') continue;
    let guard = 0;
    while (sub.status === 'aktiv' && guard++ < 400) {
      const due = sub.retryAt ?? sub.nextDue;
      if (due > now) break;
      const res = ctx.transfer({
        from: sub.from,
        to: sub.to,
        amount: sub.amount,
        purpose: `${sub.name} – ${sub.kind === 'abo' ? 'Abo' : 'Dauerauftrag'}`,
        category: sub.category,
        source: { ...sub.source, kind: sub.kind === 'abo' ? 'abo' : 'dauerauftrag', ref: sub.id },
      });
      if (res.ok) {
        sub.payments++;
        sub.failures = 0;
        sub.retryAt = null;
        sub.nextDue = addInterval(sub.nextDue, sub.interval.unit, sub.interval.every, sub.anchorDay);
        ctx.emit('abo.abgebucht', { id: sub.id, txnId: res.txn.id, amount: sub.amount });
      } else {
        sub.failures++;
        ctx.emit('abo.fehlgeschlagen', { id: sub.id, reason: res.message, failures: sub.failures });
        if (sub.failures >= ECONOMY.subscriptionMaxFailures) {
          sub.status = 'pausiert';
          sub.retryAt = null;
          ctx.emit('abo.pausiert', { id: sub.id });
        } else {
          sub.retryAt = now + ECONOMY.subscriptionRetryMinutes;
        }
        break;
      }
    }
  }
}

/** Reaktivieren eines pausierten Abos (z. B. nach Aufladen des Kontos) */
export function resumeSubscription(ctx: Ctx, id: string): boolean {
  const sub = ctx.state.subscriptions.find((s) => s.id === id);
  if (!sub || sub.status !== 'pausiert') return false;
  sub.status = 'aktiv';
  sub.failures = 0;
  sub.retryAt = ctx.now;
  return true;
}
