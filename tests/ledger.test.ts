import { describe, expect, it } from 'vitest';
import { SYSTEM_ACCOUNT, archiveLedger, createLedger, openAccount, totalBalance, transfer, verifyLedger } from '../src/core/ledger';
import { PLAYER_GIRO, isPlayerAccount } from '../src/core/newGame';
import { cancelSubscription, createSubscription } from '../src/core/subscriptions';
import { addInterval, fromDate, toDate } from '../src/core/time';
import type { GameState } from '../src/core/types';
import { formatCents, parseCents } from '../src/core/format';
import { DAY, newGame } from './helpers';

function miniState(): GameState {
  const g = newGame({ botCount: 5, companyCount: 2 });
  return g.state;
}

describe('Ledger', () => {
  it('bucht centgenau und die Summe aller Konten bleibt 0', () => {
    const st = miniState();
    let n = 0;
    const id = () => `t${++n}`;
    openAccount(st.ledger, { id: 'a', owner: 'test', kind: 'giro', name: 'A', time: 0 });
    openAccount(st.ledger, { id: 'b', owner: 'test', kind: 'giro', name: 'B', time: 0 });
    expect(transfer(st, { from: SYSTEM_ACCOUNT, to: 'a', amount: 10_001, purpose: 'x', category: 'sonstiges', source: { kind: 'system' }, time: 0 }, id).ok).toBe(true);
    for (let i = 0; i < 333; i++) {
      transfer(st, { from: 'a', to: 'b', amount: 1, purpose: 'cent', category: 'sonstiges', source: { kind: 'system' }, time: i }, id);
    }
    expect(st.ledger.accounts.a.balance).toBe(10_001 - 333);
    expect(st.ledger.accounts.b.balance).toBe(333);
    expect(totalBalance(st.ledger)).toBe(0);
    expect(verifyLedger(st.ledger)).toEqual([]);
  });

  it('erlaubt keine Überziehung und keine ungültigen Beträge', () => {
    const st = miniState();
    const id = () => 'x';
    const giro = st.ledger.accounts[PLAYER_GIRO];
    const before = giro.balance;
    const tooMuch = transfer(st, { from: PLAYER_GIRO, to: SYSTEM_ACCOUNT, amount: before + 1, purpose: 'zu viel', category: 'sonstiges', source: { kind: 'system' }, time: 0 }, id);
    expect(tooMuch.ok).toBe(false);
    if (!tooMuch.ok) expect(tooMuch.reason).toBe('deckung');
    for (const bad of [0, -5, 1.5, NaN, Infinity]) {
      const r = transfer(st, { from: PLAYER_GIRO, to: SYSTEM_ACCOUNT, amount: bad, purpose: 'x', category: 'sonstiges', source: { kind: 'system' }, time: 0 }, id);
      expect(r.ok).toBe(false);
    }
    expect(giro.balance).toBe(before);
    // exakt bis auf 0 ist erlaubt
    expect(transfer(st, { from: PLAYER_GIRO, to: SYSTEM_ACCOUNT, amount: before, purpose: 'alles', category: 'sonstiges', source: { kind: 'system' }, time: 0 }, id).ok).toBe(true);
    expect(giro.balance).toBe(0);
    expect(verifyLedger(st.ledger)).toEqual([]);
  });

  it('jede Buchung ist eine Gegenbuchung (Soll = Haben) mit Kontoständen danach', () => {
    const st = miniState();
    const ledger = createLedger();
    openAccount(ledger, { id: 'a', owner: 'x', kind: 'giro', name: 'A', time: 0 });
    openAccount(ledger, { id: 'b', owner: 'x', kind: 'giro', name: 'B', time: 0 });
    const s2 = { ...st, ledger };
    transfer(s2, { from: SYSTEM_ACCOUNT, to: 'a', amount: 5000, purpose: 'x', category: 'sonstiges', source: { kind: 'system' }, time: 0 }, () => 't1');
    const r = transfer(s2, { from: 'a', to: 'b', amount: 1234, purpose: 'x', category: 'sonstiges', source: { kind: 'system' }, time: 1 }, () => 't2');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.txn.fromBalance).toBe(5000 - 1234);
      expect(r.txn.toBalance).toBe(1234);
    }
    expect(ledger.txns).toHaveLength(2);
    expect(verifyLedger(ledger)).toEqual([]);
  });

  it('bleibt nach 60 simulierten Tagen samt Archivierung konsistent', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 5 } } });
    g.advance(60 * DAY);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
    const before = g.state.ledger.txns.length;
    archiveLedger(g.state.ledger, g.state.now + 400 * DAY, (id) => isPlayerAccount(g.state, id));
    expect(g.state.ledger.txns.length).toBeLessThan(before);
    expect(g.state.ledger.archive.length).toBeGreaterThan(0);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });

  it('formatiert und liest deutsche Beträge', () => {
    expect(formatCents(123456)).toBe('1.234,56 €');
    expect(formatCents(-5)).toBe('−0,05 €');
    expect(parseCents('12,5')).toBe(1250);
    expect(parseCents('1.000')).toBe(100000);
    expect(parseCents('7')).toBe(700);
    expect(parseCents('1,234')).toBeNull();
    expect(parseCents('abc')).toBeNull();
  });
});

describe('Abos', () => {
  it('Monatsintervall hält den Ankertag und kappt am Monatsende', () => {
    const jan31 = fromDate(new Date(Date.UTC(2027, 0, 31, 10, 0)));
    const feb = addInterval(jan31, 'month', 1, 31);
    expect(toDate(feb).toISOString()).toBe('2027-02-28T10:00:00.000Z');
    const mar = addInterval(feb, 'month', 1, 31);
    expect(toDate(mar).toISOString()).toBe('2027-03-31T10:00:00.000Z');
    expect(addInterval(0, 'week', 2, 1)).toBe(14 * DAY);
  });

  it('bucht im richtigen Intervall genau einmal pro Termin ab', () => {
    const g = newGame({ botCount: 10, companyCount: 3 });
    const ctx = g.ctx();
    const before = g.state.ledger.accounts[PLAYER_GIRO].balance;
    const sub = createSubscription(ctx, {
      kind: 'abo', name: 'Testabo', payee: 'Test', from: PLAYER_GIRO, to: g.state.world.companies[1].accountId,
      amount: 999, unit: 'week', firstDue: g.state.now + DAY, category: 'abo', source: { kind: 'abo' },
    });
    // ein weiteres Abo des Spielers existiert schon (Handytarif) – nur dieses zählen
    g.advance(DAY - 1);
    expect(sub.payments).toBe(0);
    g.advance(1);
    expect(sub.payments).toBe(1);
    g.advance(7 * DAY - 1);
    expect(sub.payments).toBe(1);
    g.advance(1);
    expect(sub.payments).toBe(2);
    g.advance(21 * DAY);
    expect(sub.payments).toBe(5);
    const paid = g.state.ledger.txns.filter((t) => t.source.ref === sub.id);
    expect(paid).toHaveLength(5);
    expect(paid.every((t) => t.amount === 999)).toBe(true);
    // Kündigung stoppt weitere Abbuchungen
    cancelSubscription(g.ctx(), sub.id);
    g.advance(30 * DAY);
    expect(g.state.ledger.txns.filter((t) => t.source.ref === sub.id)).toHaveLength(5);
    expect(before).toBeGreaterThan(0);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });

  it('Fehlversuche ohne Deckung: Wiederholung, dann Pause – nie Überziehung', () => {
    const g = newGame({ botCount: 10, companyCount: 3 });
    const giro = g.state.ledger.accounts[PLAYER_GIRO];
    const sub = createSubscription(g.ctx(), {
      kind: 'abo', name: 'Zu teuer', payee: 'Test', from: PLAYER_GIRO, to: g.state.world.companies[1].accountId,
      amount: giro.balance + 100_000, unit: 'month', firstDue: g.state.now + 60, category: 'abo', source: { kind: 'abo' },
    });
    g.advance(5 * DAY);
    expect(sub.status).toBe('pausiert');
    expect(sub.failures).toBe(3);
    expect(sub.payments).toBe(0);
    expect(giro.balance).toBeGreaterThanOrEqual(0);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });

  it('der Handytarif des Spielers wird monatlich abgebucht', () => {
    const g = newGame({ botCount: 10, companyCount: 3 });
    const tarif = g.state.subscriptions.find((s) => s.name.includes('Handytarif'))!;
    g.advance(96 * DAY); // 01.03. 07:30 → 05.06. 07:30
    expect(tarif.payments).toBe(4); // 04.03., 04.04., 04.05., 04.06.
  });
});
