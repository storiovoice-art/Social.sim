import { describe, expect, it } from 'vitest';
import { funkelData } from '../src/apps/funkel/accounts';
import { buildForYou } from '../src/apps/funkel/feed';
import { proActive, proPrice, proSubscription } from '../src/apps/funkel/money';
import { verifyLedger } from '../src/core/ledger';
import { PLAYER_GIRO } from '../src/core/newGame';
import { DAY, newGame, signUp } from './helpers';

const giro = (g: ReturnType<typeof newGame>) => g.state.ledger.accounts[PLAYER_GIRO].balance;

describe('Funkel: Spendenaufrufe', () => {
  it('Bot-Spenden sind centgenaue Ledger-Buchungen auf das Girokonto', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 3 } } });
    const me = signUp(g);
    const before = giro(g);
    const r = g.exec('funkel', 'spendenaufruf', { purpose: 'Neue Bänke für den Park', goal: 5_000_000, days: 20 });
    expect(r.ok).toBe(true);
    g.advance(12 * DAY);
    const dn = funkelData(g.state).donations.find((x) => x.id === r.id)!;
    expect(dn.account).toBe(me);
    expect(dn.donors.length).toBeGreaterThan(0);
    const sum = dn.donors.reduce((s, x) => s + x.amount, 0);
    expect(sum).toBe(dn.raised);
    const txns = g.state.ledger.txns.filter((t) => t.source.kind === 'spende' && t.source.ref === dn.id);
    expect(txns.length).toBe(dn.donors.length);
    expect(txns.reduce((s, t) => s + t.amount, 0)).toBe(dn.raised);
    for (const t of txns) {
      expect(Number.isSafeInteger(t.amount)).toBe(true);
      expect(t.to).toBe(PLAYER_GIRO);
      expect(t.category).toBe('spende');
      const donor = dn.donors.find((x) => x.txn === t.id)!;
      expect(t.purpose).toContain(donor.name);
      if (donor.message) expect(t.purpose).toContain(donor.message.slice(0, 10));
    }
    // Girokonto: Spenden kommen genau an (andere Buchungen herausrechnen)
    const other = g.state.ledger.txns.filter((t) => !(t.source.kind === 'spende' && t.source.ref === dn.id) && (t.to === PLAYER_GIRO || t.from === PLAYER_GIRO) && t.time > 0);
    const otherNet = other.reduce((s, t) => s + (t.to === PLAYER_GIRO ? t.amount : 0) - (t.from === PLAYER_GIRO ? t.amount : 0), 0);
    expect(giro(g)).toBe(before + dn.raised + otherNet);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
    // Aktivität „Spende“ für jede Spende
    expect(funkelData(g.state).activity.filter((a) => a.type === 'spende' && a.donation === dn.id).length).toBe(dn.donors.length);
  });

  it('Ziel erreicht: Ereignis, Benachrichtigung und Glückwünsche genau einmal', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 3 } } });
    signUp(g);
    const r = g.exec('funkel', 'spendenaufruf', { purpose: 'Futter für das Tierheim', goal: 1_000, days: 30 });
    const d = funkelData(g.state);
    const dn = d.donations.find((x) => x.id === r.id)!;
    for (let i = 0; i < 20 * 24 && dn.reachedAt === undefined; i++) g.advance(60);
    expect(dn.reachedAt).toBeDefined();
    expect(g.state.notifications.filter((n) => n.title.startsWith('Spendenziel erreicht')).length).toBe(1);
    g.advance(8 * DAY);
    expect(dn.raised).toBeGreaterThanOrEqual(dn.goal);
    expect(dn.donors.length).toBeGreaterThan(1);
    expect(g.state.events.filter((e) => e.type === 'funkel_spendenziel').length).toBe(1);
    const congrats = (d.comments[dn.post!] ?? []).filter((c) => !c.deleted && /Ziel|geschafft|Glückwunsch|Gemeinschaft|klappt/i.test(c.text));
    expect(congrats.length).toBeGreaterThan(0);
    expect(congrats.length).toBeLessThanOrEqual(6);
  });

  it('Beenden, Danke-Beitrag mit einem Tipp, keine Spenden danach', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 3 } } });
    signUp(g);
    const r = g.exec('funkel', 'spendenaufruf', { purpose: 'Instrumente für die Musikschule', goal: 900_000, days: 30 });
    g.advance(6 * DAY);
    const d = funkelData(g.state);
    const dn = d.donations.find((x) => x.id === r.id)!;
    expect(g.exec('funkel', 'spendeBeenden', { id: dn.id }).ok).toBe(true);
    const raised = dn.raised;
    const thanks = g.exec('funkel', 'spendeDanken', { id: dn.id });
    expect(thanks.ok).toBe(true);
    expect(g.exec('funkel', 'spendeDanken', { id: dn.id }).ok).toBe(false);
    g.advance(5 * DAY);
    expect(dn.raised).toBe(raised);
    expect(dn.status).toBe('beendet');
    expect(g.state.notifications.filter((n) => n.title === 'Spendenaufruf beendet').length).toBe(1);
  });

  it('Spieler spendet für Bot-Aufrufe; eigene Aufrufe und Ungültiges werden abgelehnt', () => {
    const g = newGame();
    signUp(g);
    const d = funkelData(g.state);
    const botCall = d.donations.find((x) => x.status === 'aktiv' && !x.account.startsWith('u:p'))!;
    expect(botCall).toBeDefined();
    const before = giro(g);
    const botBefore = g.state.ledger.accounts[botCall.payTo].balance;
    const res = g.exec('funkel', 'spenden', { id: botCall.id, amount: 1_234, message: 'Viel Erfolg!' });
    expect(res.ok).toBe(true);
    expect(giro(g)).toBe(before - 1_234);
    expect(g.state.ledger.accounts[botCall.payTo].balance).toBe(botBefore + 1_234);
    expect(botCall.donors.at(-1)!.message).toBe('Viel Erfolg!');
    expect(g.exec('funkel', 'spenden', { id: botCall.id, amount: 0 }).ok).toBe(false);
    expect(g.exec('funkel', 'spenden', { id: botCall.id, amount: 999_999_999 }).ok).toBe(false);
    const own = g.exec('funkel', 'spendenaufruf', { purpose: 'Eigenes', goal: 10_000, days: 3 });
    expect(g.exec('funkel', 'spenden', { id: own.id, amount: 500 }).ok).toBe(false);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });
});

describe('Funkel: Pro-Abo und Werbung', () => {
  it('Anzeigen im Feed, Pro entfernt sie, Abbuchung monatlich, Kündigung in der Bank bringt sie zurück', () => {
    const g = newGame();
    const me = signUp(g);
    const d = funkelData(g.state);
    const hasAds = () => buildForYou(g.state, d, me, { ads: !proActive(g.state) }).some((x) => x.kind === 'ad');
    expect(d.ads.length).toBeGreaterThan(0);
    expect(hasAds()).toBe(true);

    const before = giro(g);
    const price = proPrice(1);
    expect(price).toBe(499);
    const r = g.exec('funkel', 'proAbonnieren', {});
    expect(r.ok).toBe(true);
    expect(giro(g)).toBe(before - price);
    expect(proActive(g.state)).toBe(true);
    expect(hasAds()).toBe(false);
    const sub = proSubscription(g.state)!;
    expect(sub.to).toBe('x:funkel');
    expect(g.exec('funkel', 'proAbonnieren', {}).ok).toBe(false);

    g.advance(31 * DAY);
    expect(sub.payments).toBe(2);
    const payTxns = g.state.ledger.txns.filter((t) => t.source.ref === sub.id);
    expect(payTxns.length).toBe(2);
    expect(payTxns.every((t) => t.amount === price)).toBe(true);

    // Kündigung über die Bank-App: gilt bis Monatsende
    expect(g.exec('kronbank', 'aboKuendigen', { id: sub.id }).ok).toBe(true);
    expect(proActive(g.state)).toBe(true);
    g.advance(32 * DAY);
    expect(proActive(g.state)).toBe(false);
    expect(sub.payments).toBe(2);
    expect(hasAds()).toBe(true);
    expect(verifyLedger(g.state.ledger)).toEqual([]);
  });

  it('Preis hängt vom Preis-Regler ab, Anzeigen passen zu Branche und laufen aus', () => {
    expect(proPrice(1.6)).toBeGreaterThan(proPrice(1));
    expect(proPrice(0.6)).toBeLessThan(proPrice(1));
    const g = newGame({ settings: { money: { income: 3, prices: 5, startCapital: 3 } } });
    signUp(g);
    expect(g.exec('funkel', 'proAbonnieren', {}).ok).toBe(true);
    expect(proSubscription(g.state)!.amount).toBe(proPrice(1.6));
    const d = funkelData(g.state);
    for (const ad of d.ads) {
      expect(d.accounts[ad.sponsor].kind).toBe('firma');
      expect(d.posts.find((p) => p.id === ad.post)!.ad).toBe(ad.id);
    }
    const first = d.ads[0].id;
    g.advance(12 * DAY);
    expect(d.ads.some((a) => a.id === first)).toBe(false);
    expect(d.ads.filter((a) => a.end > g.state.now && a.spent < a.budget).length).toBeGreaterThan(0);
    for (const a of d.ads) expect(a.spent).toBeLessThanOrEqual(a.budget);
  });
});
