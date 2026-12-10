import { describe, expect, it } from 'vitest';
import { renderAvatarSvg, sanitizeAvatar } from '../src/core/avatar/avatar';
import { AVATAR_ITEMS, itemsForSlot } from '../src/config/avatarCatalog';
import { isEmailTaken } from '../src/core/newGame';
import { generateWorld } from '../src/core/world/worldgen';
import { isAwake } from '../src/core/world/bots';
import { DAY, newGame } from './helpers';

describe('Weltgenerator', () => {
  const world = generateWorld(4711);

  it('erzeugt standardmäßig 150 Bots mit festen IDs', () => {
    expect(world.bots).toHaveLength(150);
    expect(world.bots[0].id).toBe('b001');
    expect(world.bots[149].id).toBe('b150');
    expect(world.companies[0].id).toBe('f001');
  });

  it('gleicher Seed → identische Welt (stabile IDs, Namen, Nummern)', () => {
    const again = generateWorld(4711);
    expect(JSON.stringify(again)).toBe(JSON.stringify(world));
    const other = generateWorld(4712);
    expect(other.bots.map((b) => b.firstName + b.lastName).join()).not.toBe(world.bots.map((b) => b.firstName + b.lastName).join());
  });

  it('Namen, Nummern und Adressen sind eindeutig', () => {
    for (const seed of [1, 2, 3, 99, 4711]) {
      const w = generateWorld(seed);
      const names = w.bots.map((b) => `${b.firstName} ${b.lastName}`);
      const phones = w.bots.map((b) => b.phone);
      const mails = [...w.bots.map((b) => b.email), ...w.companies.map((c) => c.email)];
      expect(new Set(names).size).toBe(names.length);
      expect(new Set(phones).size).toBe(phones.length);
      expect(new Set(mails).size).toBe(mails.length);
      expect(new Set(w.companies.map((c) => c.name)).size).toBe(w.companies.length);
      for (const p of phones) expect(p).toMatch(/^\+99 7\d{2} \d{3} \d{4}$/);
      for (const m of mails) expect(m).toMatch(/^[a-z0-9.-]+@[a-z0-9.-]+\.sim$/);
    }
  });

  it('plausible Bekanntheit: wenige Berühmtheiten, viele Unbekannte', () => {
    let famous = 0;
    let total = 0;
    const medians: number[] = [];
    for (const seed of [10, 20, 30, 40]) {
      const fame = generateWorld(seed).bots.map((b) => b.fame).sort((a, b) => a - b);
      famous += fame.filter((f) => f >= 80).length;
      total += fame.length;
      medians.push(fame[Math.floor(fame.length / 2)]);
      expect(fame[fame.length - 1]).toBeGreaterThan(50);
    }
    const share = famous / total;
    expect(share).toBeGreaterThan(0.01);
    expect(share).toBeLessThan(0.12);
    for (const m of medians) expect(m).toBeLessThan(20);
  });

  it('Beziehungen sind stimmig (Freundschaft beidseitig, Familie mit gleichem Nachnamen)', () => {
    const byId = new Map(world.bots.map((b) => [b.id, b]));
    for (const b of world.bots) {
      for (const f of b.relations.friends) expect(byId.get(f)!.relations.friends).toContain(b.id);
      for (const f of b.relations.family) expect(byId.get(f)!.lastName).toBe(b.lastName);
      for (const c of b.relations.colleagues) expect(byId.get(c)!.companyId).toBe(b.companyId);
      expect(b.personality.friendliness).toBeGreaterThanOrEqual(0);
      expect(b.personality.friendliness).toBeLessThanOrEqual(1);
      expect(b.interests.length).toBeGreaterThanOrEqual(2);
    }
    expect(world.bots.some((b) => b.relations.family.length > 0)).toBe(true);
  });

  it('Spieler bekommt Startkontakte, Adresse wird auf Eindeutigkeit geprüft', () => {
    const g = newGame();
    expect(g.state.player.contacts.length).toBe(7);
    expect(g.state.player.contacts.filter((c) => c.relation === 'familie')).toHaveLength(2);
    for (const c of g.state.player.contacts) expect(g.botIndex().get(c.botId)!.memory.knowsPlayer).toBe(true);
    const botMail = g.state.world.bots[3].email;
    expect(isEmailTaken(g.state, botMail)).toBe(true);
    expect(isEmailTaken(g.state, botMail.toUpperCase())).toBe(true);
    expect(isEmailTaken(g.state, 'niemand.hier@postwolke.sim')).toBe(false);
  });

  it('IDs bleiben über Speichern/Laden und Zeit stabil', () => {
    const g = newGame();
    const ids = g.state.world.bots.map((b) => b.id + b.firstName + b.lastName).join();
    g.advance(3 * DAY);
    const copy = JSON.parse(JSON.stringify(g.state));
    expect(copy.world.bots.map((b: any) => b.id + b.firstName + b.lastName).join()).toBe(ids);
  });

  it('Wach- und Schlafzeiten (auch über Mitternacht)', () => {
    const b = { ...world.bots[0], wakeHour: 7, sleepHour: 1 };
    expect(isAwake(b, 0)).toBe(true);
    expect(isAwake(b, 3)).toBe(false);
    expect(isAwake(b, 12)).toBe(true);
    const c = { ...world.bots[0], wakeHour: 6, sleepHour: 22 };
    expect(isAwake(c, 23)).toBe(false);
    expect(isAwake(c, 6)).toBe(true);
  });
});

describe('Avatar-System', () => {
  it('Katalog: Umfang der Grundauswahl', () => {
    expect(itemsForSlot('haut')).toHaveLength(4);
    expect(itemsForSlot('frisur')).toHaveLength(8);
    expect(itemsForSlot('kleidung')).toHaveLength(6);
    expect(itemsForSlot('brille')).toHaveLength(3);
    expect(itemsForSlot('schmuck')).toHaveLength(3);
    expect(new Set(AVATAR_ITEMS.map((i) => i.id)).size).toBe(AVATAR_ITEMS.length);
    for (const i of AVATAR_ITEMS) expect(Number.isSafeInteger(i.price)).toBe(true);
  });

  it('rendert jeden Bot-Avatar als gültiges SVG', () => {
    for (const b of generateWorld(7).bots) {
      const svg = renderAvatarSvg(b.avatar);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toMatch(/undefined|NaN|null/);
    }
  });

  it('repariert unbekannte Teile aus alten Spielständen', () => {
    const a = sanitizeAvatar({ hair: 'gibt-es-nicht', glasses: 'auch-nicht' } as never);
    expect(a.hair).toBe('frisur-kurz');
    expect(a.glasses).toBeNull();
  });
});
