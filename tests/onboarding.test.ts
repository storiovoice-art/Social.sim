import { describe, expect, it } from 'vitest';
import { WORLD } from '../src/config/world';
import { localPartError, suggestLocalPart } from '../src/core/mailAddress';
import { isEmailTaken } from '../src/core/newGame';
import { generateWorld } from '../src/core/world/worldgen';
import { newGame } from './helpers';

describe('E-Mail-Adresse im Startablauf', () => {
  it('prüft das Format des Teils vor dem @', () => {
    expect(localPartError('mira.sonnfeld')).toBeNull();
    expect(localPartError('ab')).not.toBeNull();
    expect(localPartError('.mira')).not.toBeNull();
    expect(localPartError('mira..s')).not.toBeNull();
    expect(localPartError('Mira')).not.toBeNull();
    expect(localPartError('mira sonn')).not.toBeNull();
    expect(localPartError('a'.repeat(31))).not.toBeNull();
  });

  it('erkennt vergebene Adressen von Bots und Firmen und schlägt Alternativen vor', () => {
    const world = generateWorld(4711);
    const botMail = world.bots.find((b) => WORLD.playerMailDomains.some((d) => b.email.endsWith('@' + d)));
    expect(botMail).toBeDefined();
    expect(isEmailTaken({ world }, botMail!.email)).toBe(true);
    expect(isEmailTaken({ world }, botMail!.email.toUpperCase())).toBe(true);
    const [local, domain] = botMail!.email.split('@');
    const alt = suggestLocalPart({ world }, local, domain);
    expect(alt).not.toBeNull();
    expect(isEmailTaken({ world }, `${alt}@${domain}`)).toBe(false);
    expect(isEmailTaken({ world }, 'team@postfach.sim', ['team@postfach.sim'])).toBe(true);
  });

  it('die im Startablauf vorab erzeugte Welt ist identisch mit der des neuen Spiels', () => {
    const sim = newGame({ seed: 99 });
    const pre = generateWorld(99);
    expect(sim.state.world.bots.map((b) => b.email)).toEqual(pre.bots.map((b) => b.email));
    expect(sim.state.world.companies.map((c) => c.email)).toEqual(pre.companies.map((c) => c.email));
  });
});
