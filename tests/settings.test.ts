import { describe, expect, it } from 'vitest';
import type { Settings } from '../src/config/settings';
import { PLAYER_GIRO } from '../src/core/newGame';
import type { Mail } from '../src/apps/postfach/core';
import { DAY, newGame } from './helpers';

type Partial2 = { world?: Partial<Settings['world']>; money?: Partial<Settings['money']>; bots?: Partial<Settings['bots']> };

function run(settings: Partial2, days = 20, seed = 777) {
  const g = newGame({ seed, settings: settings as Partial<Settings> });
  g.advance(days * DAY);
  const mails = (g.state.modules['postfach'].data as { mails: Mail[] }).mails;
  const incoming = g.state.ledger.txns.filter((t) => t.to === PLAYER_GIRO && t.category !== 'startkapital');
  const startGift = mails.find((m) => m.kind === 'geschenk')!;
  return {
    g,
    events: g.state.events.length,
    contactMails: mails.filter((m) => m.kind === 'kontakt').length,
    giftAmount: Number(startGift.actions![0].params.amount),
    incomingAvg: incoming.length ? incoming.reduce((s, t) => s + t.amount, 0) / incoming.length : 0,
    startCapital: g.state.ledger.txns.find((t) => t.to === PLAYER_GIRO && t.category === 'startkapital')!.amount,
    tariff: g.state.subscriptions.find((s) => s.name.includes('Handytarif'))!.amount,
    tones: mails.filter((m) => m.kind === 'kontakt').map((m) => m.tone),
  };
}

describe('Einstellungen wirken unabhängig voneinander', () => {
  const base = run({});
  const busy = run({ world: { feed: 5, chat: 5 } });
  const poor = run({ money: { income: 5, prices: 5, startCapital: 5 } });
  const busyPoor = run({ world: { feed: 5, chat: 5 }, money: { income: 5, prices: 5, startCapital: 5 } });

  it('hohe Weltaktivität → deutlich mehr Weltereignisse und Nachrichten', () => {
    expect(busy.events).toBeGreaterThan(base.events * 1.8);
    expect(busy.contactMails).toBeGreaterThan(base.contactMails * 1.5);
    expect(busyPoor.events).toBeGreaterThan(poor.events * 1.8);
  });

  it('hohe Geld-Schwierigkeit → weniger Einnahmen, höhere Preise, weniger Startkapital', () => {
    expect(poor.giftAmount).toBeLessThan(base.giftAmount);
    expect(poor.startCapital).toBeLessThan(base.startCapital);
    expect(poor.tariff).toBeGreaterThan(base.tariff);
    expect(busyPoor.giftAmount).toBeLessThan(busy.giftAmount);
  });

  it('Geld-Schwierigkeit ändert NICHT, wie viel in der Welt passiert', () => {
    expect(poor.events).toBe(base.events);
    expect(busyPoor.events).toBe(busy.events);
    expect(poor.contactMails).toBe(base.contactMails);
    expect(busyPoor.contactMails).toBe(busy.contactMails);
  });

  it('Weltaktivität ändert NICHT die Geldbeträge', () => {
    expect(busy.giftAmount).toBe(base.giftAmount);
    expect(busy.startCapital).toBe(base.startCapital);
    expect(busy.tariff).toBe(base.tariff);
    expect(busyPoor.giftAmount).toBe(poor.giftAmount);
  });

  it('Bot-Verhalten: mehr Kritik → mehr kritische Mails, mehr Freundlichkeit → mehr freundliche', () => {
    const crit = run({ world: { chat: 5 }, bots: { criticism: 5, friendliness: 1, pushiness: 5 } }, 30);
    const kind = run({ world: { chat: 5 }, bots: { criticism: 1, friendliness: 5, pushiness: 5 } }, 30);
    const share = (t: (string | undefined)[], tone: string) => t.filter((x) => x === tone).length / Math.max(1, t.length);
    expect(share(crit.tones, 'kritisch')).toBeGreaterThan(share(kind.tones, 'kritisch') + 0.2);
    expect(share(kind.tones, 'freundlich')).toBeGreaterThan(share(crit.tones, 'freundlich') + 0.2);
  });

  it('Aufdringlichkeit bestimmt, wie oft Bots direkt schreiben', () => {
    const low = run({ bots: { pushiness: 1 } }, 30);
    const high = run({ bots: { pushiness: 5 } }, 30);
    expect(high.contactMails).toBeGreaterThan(low.contactMails * 1.5);
  });

  it('Regler wirken sofort im laufenden Spiel', () => {
    const g = newGame({ seed: 5 });
    g.advance(5 * DAY);
    const e1 = g.state.events.length;
    g.mutate((c) => (c.state.settings.world.feed = 5));
    g.advance(5 * DAY);
    const busyDelta = g.state.events.length - e1;
    const h = newGame({ seed: 5 });
    h.advance(10 * DAY);
    const calmDelta = h.state.events.length - e1;
    expect(busyDelta).toBeGreaterThan(calmDelta * 1.5);
  });
});
