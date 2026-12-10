import { describe, expect, it } from 'vitest';
import type { BankData } from '../src/apps/kronbank/core';
import type { Mail, MailData } from '../src/apps/postfach/core';
import { verifyLedger, SYSTEM_ACCOUNT } from '../src/core/ledger';
import { PLAYER_GIRO } from '../src/core/newGame';
import type { BusEvent } from '../src/core/module';
import { DAY, newGame } from './helpers';

const mails = (g: ReturnType<typeof newGame>) => (g.state.modules['postfach'].data as MailData).mails;
const giro = (g: ReturnType<typeof newGame>) => g.state.ledger.accounts[PLAYER_GIRO].balance;
const find = (g: ReturnType<typeof newGame>, kind: string): Mail => mails(g).find((m) => m.kind === kind)!;

describe('Aktionsmails', () => {
  it('Willkommensmail beim Start, Geschenkmail nach 100 Minuten, Rechnung am nächsten Tag', () => {
    const g = newGame();
    expect(find(g, 'willkommen').subject).toContain('Willkommen');
    expect(find(g, 'geschenk')).toBeUndefined();
    g.advance(100);
    expect(find(g, 'geschenk')).toBeDefined();
    expect(find(g, 'rechnung')).toBeUndefined();
    g.advance(DAY + 4 * 60);
    expect(find(g, 'rechnung')).toBeDefined();
  });

  it('Geschenk annehmen bucht genau einmal', () => {
    const g = newGame();
    g.advance(100);
    const gift = find(g, 'geschenk');
    const amount = Number(gift.actions![0].params.amount);
    const before = giro(g);
    const fired: BusEvent[] = [];
    g.on('aktion.ausgefuehrt', (e) => fired.push(e));
    const r1 = g.exec('postfach', 'aktion', { id: gift.id, actionId: 'annehmen' });
    expect(r1.ok).toBe(true);
    expect(giro(g)).toBe(before + amount);
    const r2 = g.exec('postfach', 'aktion', { id: gift.id, actionId: 'annehmen' });
    const r3 = g.exec('postfach', 'aktion', { id: gift.id, actionId: 'ablehnen' });
    expect(r2.ok).toBe(false);
    expect(r3.ok).toBe(false);
    expect(giro(g)).toBe(before + amount);
    expect(fired).toHaveLength(1);
    expect(g.state.ledger.txns.filter((t) => t.source.ref === gift.id)).toHaveLength(1);
    // Buchung führt zum Ursprung (Mail) zurück
    const tx = g.state.ledger.txns.find((t) => t.source.ref === gift.id)!;
    expect(tx.source).toEqual({ kind: 'mail', ref: gift.id, app: 'postfach' });
    expect(tx.category).toBe('geschenk');
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });

  it('Geschenk ablehnen: kein Geld, Bot merkt es sich und antwortet', () => {
    const g = newGame();
    g.advance(100);
    const gift = find(g, 'geschenk');
    const bot = g.botIndex().get(gift.botId!)!;
    const rel = bot.memory.relation;
    const before = giro(g);
    expect(g.exec('postfach', 'aktion', { id: gift.id, actionId: 'ablehnen' }).ok).toBe(true);
    expect(giro(g)).toBe(before);
    expect(bot.memory.relation).toBeLessThan(rel);
    expect(bot.memory.recent.at(-1)!.kind).toBe('geschenk-abgelehnt');
    g.advance(60);
    expect(mails(g).some((m) => m.botId === bot.id && m.kind === 'antwort')).toBe(true);
  });

  it('Rechnung bezahlen bucht genau einmal, Erinnerung und Rechnung teilen sich die Zahlung', () => {
    const g = newGame();
    g.advance(2 * DAY);
    const inv = find(g, 'rechnung');
    const invoice = (g.state.modules['kronbank'].data as BankData).invoices[0];
    // ohne Zahlung kommt nach Fälligkeit genau eine Erinnerung
    g.advance(16 * DAY);
    const reminders = mails(g).filter((m) => m.kind === 'mahnung');
    expect(reminders).toHaveLength(1);
    const before = giro(g);
    expect(g.exec('postfach', 'aktion', { id: reminders[0].id, actionId: 'bezahlen' }).ok).toBe(true);
    expect(giro(g)).toBe(before - invoice.amount);
    expect(invoice.status).toBe('bezahlt');
    // Originalrechnung ist jetzt ebenfalls erledigt
    expect(inv.actionDone).toBeDefined();
    const again = g.exec('postfach', 'aktion', { id: inv.id, actionId: 'bezahlen' });
    expect(again.ok).toBe(false);
    expect(giro(g)).toBe(before - invoice.amount);
    expect(g.state.ledger.txns.filter((t) => t.category === 'rechnung')).toHaveLength(1);
    g.advance(30 * DAY);
    expect(mails(g).filter((m) => m.kind === 'mahnung')).toHaveLength(1);
  });

  it('ohne Deckung schlägt die Zahlung fehl, der Knopf bleibt aktiv; später klappt es genau einmal', () => {
    const g = newGame();
    g.advance(2 * DAY);
    const inv = find(g, 'rechnung');
    // Konto leeren
    const all = giro(g);
    g.mutate((c) => {
      c.transfer({ from: PLAYER_GIRO, to: SYSTEM_ACCOUNT, amount: all, purpose: 'Test', category: 'sonstiges', source: { kind: 'system' } });
    });
    const r = g.exec('postfach', 'aktion', { id: inv.id, actionId: 'bezahlen' });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Guthaben/);
    expect(inv.actionDone).toBeUndefined();
    expect(giro(g)).toBe(0);
    g.mutate((c) => {
      c.transfer({ from: SYSTEM_ACCOUNT, to: PLAYER_GIRO, amount: 100_000, purpose: 'Test', category: 'sonstiges', source: { kind: 'system' } });
    });
    expect(g.exec('postfach', 'aktion', { id: inv.id, actionId: 'bezahlen' }).ok).toBe(true);
    expect(g.exec('postfach', 'aktion', { id: inv.id, actionId: 'bezahlen' }).ok).toBe(false);
    expect(g.state.ledger.txns.filter((t) => t.category === 'rechnung')).toHaveLength(1);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });

  it('Antworten landen in „Gesendet“, der Bot antwortet später und merkt es sich', () => {
    const g = newGame({ settings: { world: { feed: 3, chat: 5 }, bots: { friendliness: 3, criticism: 3, pushiness: 5 } } });
    g.advance(5 * DAY);
    const m = mails(g).find((x) => x.kind === 'kontakt')!;
    expect(m).toBeDefined();
    const r = g.exec('postfach', 'antworten', { id: m.id, text: m.quickReplies![0] });
    expect(r.ok).toBe(true);
    expect(mails(g).find((x) => x.id === r.id)!.folder).toBe('gesendet');
    const bot = g.botIndex().get(m.botId!)!;
    expect(bot.memory.recent.at(-1)!.kind).toBe('antwort-erhalten');
  });

  it('Löschen → Papierkorb → Wiederherstellen → endgültig löschen', () => {
    const g = newGame();
    const w = find(g, 'willkommen');
    g.exec('postfach', 'loeschen', { id: w.id });
    expect(w.folder).toBe('papierkorb');
    g.exec('postfach', 'wiederherstellen', { id: w.id });
    expect(w.folder).toBe('eingang');
    g.exec('postfach', 'loeschen', { id: w.id });
    g.exec('postfach', 'loeschen', { id: w.id });
    expect(mails(g).find((x) => x.id === w.id)).toBeUndefined();
  });
});

describe('Weltereignisse', () => {
  it('haben Zeitpunkt, Tags und Beteiligte und werden genau einmal verteilt', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 3 } } });
    const seen: string[] = [];
    g.on('welt.ereignis', (e) => seen.push(e.payload.event.id));
    g.advance(5 * DAY);
    expect(g.state.events.length).toBeGreaterThan(10);
    expect(seen).toEqual(g.state.events.map((e) => e.id));
    const ids = new Set(g.state.world.bots.map((b) => b.id).concat(g.state.world.companies.map((c) => c.id)));
    for (const e of g.state.events) {
      expect(e.tags.length).toBeGreaterThan(0);
      expect(e.actors.length).toBeGreaterThan(0);
      for (const a of e.actors) expect(ids.has(a)).toBe(true);
      expect(e.time).toBeGreaterThan(0);
      expect(e.time).toBeLessThanOrEqual(g.state.now);
    }
  });

  it('Bots handeln nach Tageszeit (nachts deutlich weniger)', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 5 } } });
    g.advance(20 * DAY);
    const hours = g.state.events.map((e) => new Date(Date.UTC(2027, 2, 1, 7, 30) + e.time * 60000).getUTCHours());
    const night = hours.filter((h) => h >= 1 && h < 5).length;
    const evening = hours.filter((h) => h >= 17 && h < 21).length;
    expect(evening).toBeGreaterThan(night * 4);
  });

  it('Bot-Überweisungen kommen auf dem Girokonto an und tauchen mit Quelle auf', () => {
    const g = newGame({ seed: 31, settings: { world: { feed: 3, chat: 5 }, bots: { friendliness: 5, criticism: 1, pushiness: 5 } } });
    g.advance(60 * DAY);
    const fromBots = g.state.ledger.txns.filter((t) => t.to === PLAYER_GIRO && t.source.kind === 'bot');
    expect(fromBots.length).toBeGreaterThan(0);
    for (const t of fromBots) expect(g.botIndex().get(t.source.ref!)).toBeDefined();
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });
});
