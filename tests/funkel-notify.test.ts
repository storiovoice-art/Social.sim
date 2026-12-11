import { describe, expect, it } from 'vitest';
import { funkelData } from '../src/apps/funkel/accounts';
import { buildFollowing, buildForYou, hashtagPosts, profilePosts, search } from '../src/apps/funkel/feed';
import { createPost } from '../src/apps/funkel/posts';
import { proPrice } from '../src/apps/funkel/money';
import { DEFAULT_SETTINGS, effectiveFactors, type Settings } from '../src/config/settings';
import { DAY, newGame, signUp } from './helpers';

describe('Funkel: Benachrichtigungen', () => {
  it('Likes werden gruppiert, jede Benachrichtigung hat einen passenden Deep Link', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 3 } } });
    const me = signUp(g);
    let fresh = 0;
    let updates = 0;
    g.on('benachrichtigung', (e) => (e.payload.update ? updates++ : fresh++));
    const r = g.exec('funkel', 'posten', { kind: 'kurz', text: 'Sonntag im Park, herrlich! #sonne' });
    expect(r.ok).toBe(true);
    g.advance(2 * DAY);
    const notes = g.state.notifications.filter((n) => n.app === 'funkel');
    const likeGroup = notes.filter((n) => n.group === `funkel:like:${me}:${r.id}`);
    // genau eine (ungelesene) Gruppe pro Beitrag, mit Zähler
    expect(likeGroup.length).toBe(1);
    expect(likeGroup[0].count ?? 1).toBeGreaterThan(1);
    expect(likeGroup[0].title).toMatch(/^\d+ Personen gefällt dein Beitrag$/);
    expect(likeGroup[0].link).toMatchObject({ app: 'funkel', route: 'beitrag', params: { id: r.id } });
    // Effekt genau einmal: neue Benachrichtigungen erzeugen ein Ereignis, Gruppen-Updates ein Update-Ereignis
    expect(updates).toBeGreaterThan(0);
    expect(fresh).toBeGreaterThanOrEqual(notes.length);
    for (const n of notes) {
      expect(n.link?.app).toBe('funkel');
      expect(['beitrag', 'profil', 'anfragen', 'spende', 'aktivitaet']).toContain(n.link?.route);
      if (n.link?.route === 'beitrag') expect(funkelData(g.state).posts.some((p) => p.id === n.link!.params!.id)).toBe(true);
    }
    const kommentar = notes.find((n) => n.title.endsWith('hat kommentiert'));
    if (kommentar) expect(kommentar.link?.params?.kommentar).toBeTruthy();
  });

  it('Einzelne Arten lassen sich abschalten, die Aktivität bleibt erhalten', () => {
    const g = newGame({ settings: { world: { feed: 5, chat: 3 } } });
    const me = signUp(g);
    g.mutate((c) => (c.state.settings.notifications = { 'funkel:like': false }));
    g.exec('funkel', 'posten', { kind: 'kurz', text: 'Neues Fahrrad! Endlich wieder unterwegs. 🚲' });
    g.advance(DAY);
    const d = funkelData(g.state);
    expect(d.activity.filter((a) => a.account === me && a.type === 'like').length).toBeGreaterThan(0);
    expect(g.state.notifications.filter((n) => n.app === 'funkel' && n.kind === 'like').length).toBe(0);
    expect(g.state.notifications.filter((n) => n.app === 'funkel' && n.kind !== 'like').length).toBeGreaterThan(0);
  });
});

describe('Funkel: Regler sind unabhängig', () => {
  const vary = (fn: (s: Settings) => void) => {
    const s: Settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    fn(s);
    const a = effectiveFactors(DEFAULT_SETTINGS);
    const b = effectiveFactors(s);
    return Object.keys(a).filter((k) => (a as any)[k] !== (b as any)[k]).sort();
  };
  it('jeder Regler ändert nur seinen eigenen Faktor', () => {
    expect(vary((s) => (s.world.feed = 5))).toEqual(['feedActivity']);
    expect(vary((s) => (s.bots.friendliness = 5))).toEqual(['friendliness']);
    expect(vary((s) => (s.bots.criticism = 5))).toEqual(['criticism']);
    expect(vary((s) => (s.bots.pushiness = 5))).toEqual(['pushiness']);
    expect(vary((s) => (s.money.prices = 5))).toEqual(['prices']);
    expect(vary((s) => (s.money.income = 5))).toEqual(['income']);
    expect(vary((s) => (s.speed = 'schnell'))).toEqual([]);
  });

  it('Geld-Regler ändern Preise und Spenden, aber nicht die Menge der Bot-Beiträge', () => {
    const run = (money: Settings['money']) => {
      const g = newGame({ settings: { money } });
      g.advance(3 * DAY);
      const d = funkelData(g.state);
      return { posts: d.posts.filter((p) => !p.ad && !p.donation).length, goal: d.donations.map((x) => x.goal) };
    };
    const normal = run({ income: 3, prices: 3, startCapital: 3 });
    const hard = run({ income: 5, prices: 5, startCapital: 3 });
    expect(hard.posts).toBe(normal.posts);
    expect(Math.max(...hard.goal)).toBeLessThan(Math.max(...normal.goal) + 1);
    expect(proPrice(effectiveFactors({ ...DEFAULT_SETTINGS, money: { income: 3, prices: 5, startCapital: 3 } }).prices)).toBeGreaterThan(proPrice(1));
  });

  it('Weltaktivität steuert die Menge, nicht den Ton', () => {
    const count = (feed: 1 | 3 | 5) => {
      const g = newGame({ settings: { world: { feed, chat: 3 } } });
      const before = funkelData(g.state).posts.length;
      g.advance(2 * DAY);
      return funkelData(g.state).posts.length - before;
    };
    const low = count(1);
    const mid = count(3);
    const high = count(5);
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(high);
  });
});

describe('Funkel: Leistung', () => {
  it('Feed, Profil, Suche und ein Takt bleiben mit 5.000 Beiträgen schnell', () => {
    const g = newGame();
    const me = signUp(g);
    const d = funkelData(g.state);
    const authors = Object.keys(d.accounts).filter((id) => d.accounts[id].kind === 'bot');
    g.mutate((c) => {
      for (let i = 0; i < 5_000; i++) {
        createPost(c, d, { author: authors[i % authors.length], kind: 'kurz', text: `Beitrag Nummer ${i} #test${i % 40} über den Alltag`, time: c.now - (5_000 - i) * 5, motifs: ['alltag'] }, { silent: true });
      }
    });
    expect(d.posts.length).toBeGreaterThan(5_000);
    const time = (fn: () => unknown) => {
      const t = performance.now();
      fn();
      return performance.now() - t;
    };
    time(() => buildForYou(g.state, d, me, { ads: true })); // Aufwärmen
    expect(time(() => buildForYou(g.state, d, me, { ads: true }))).toBeLessThan(250);
    expect(time(() => buildFollowing(g.state, d, me))).toBeLessThan(250);
    expect(time(() => profilePosts(d, me, authors[0]))).toBeLessThan(100);
    expect(time(() => search(d, me, 'Nummer 42'))).toBeLessThan(250);
    expect(time(() => hashtagPosts(d, me, 'test7'))).toBeLessThan(100);
    expect(time(() => g.advance(60))).toBeLessThan(1_500);
    // Archivierung hält den Spielstand begrenzt
    g.advance(2 * DAY);
    expect(d.posts.length).toBeLessThanOrEqual(5_200);
  });
});
