/**
 * Leistungsprüfung des Simulationskerns (ohne UI). Die Grenzen sind bewusst
 * großzügig, damit sie auch auf langsamen CI-Rechnern halten; die gemessenen
 * Werte werden ausgegeben (npm run perf).
 */
import { describe, expect, it } from 'vitest';
import { LIMITS } from '../src/config/game';
import { CATCH_UP } from '../src/config/time';
import { verifyLedger } from '../src/core/ledger';
import { decodeSave, encodeSave } from '../src/core/persistence/saveManager';
import type { MailData } from '../src/apps/postfach/core';
import { DAY, newGame } from './helpers';

const ms = (t0: number) => Math.round(performance.now() - t0);
const results: Record<string, string> = {};

describe('Leistung', () => {
  it('neues Spiel (150 Bots, 40 Firmen) entsteht schnell', () => {
    const t0 = performance.now();
    newGame({ seed: 1 });
    const t = ms(t0);
    results['Neues Spiel'] = `${t} ms`;
    expect(t).toBeLessThan(1500);
  });

  it('Nachholen im Modus „Begrenzt“ (2 Tage) dauert unter einer Sekunde', () => {
    const sim = newGame({ seed: 2 });
    const t0 = performance.now();
    sim.catchUp(CATCH_UP.find((c) => c.id === 'begrenzt')!.maxDays * DAY);
    const t = ms(t0);
    results['Nachholen 2 Tage'] = `${t} ms`;
    expect(t).toBeLessThan(1000);
  });

  it('ein Spieljahr bleibt schnell, begrenzt und ausgeglichen', () => {
    const sim = newGame({ seed: 3 });
    const t0 = performance.now();
    for (let d = 0; d < 365; d++) sim.advance(DAY);
    const t = ms(t0);
    const s = sim.state;
    const mails = (s.modules.postfach.data as MailData).mails.length;
    const t1 = performance.now();
    const text = encodeSave(s, 1);
    const decoded = decodeSave(text);
    const tSave = ms(t1);
    results['365 Tage simulieren'] = `${t} ms`;
    results['Speichern+Laden'] = `${tSave} ms`;
    results['Spielstand'] = `${Math.round(text.length / 1024)} KB`;
    results['Buchungen aktiv'] = String(s.ledger.txns.length);
    results['Weltereignisse'] = String(s.events.length);
    results['Mails'] = String(mails);
    expect(decoded?.raw?.now).toBe(s.now);
    expect(t).toBeLessThan(20000);
    expect(tSave).toBeLessThan(1500);
    expect(text.length).toBeLessThan(4 * 1024 * 1024);
    expect(s.events.length).toBeLessThanOrEqual(LIMITS.worldEvents);
    expect(s.notifications.length).toBeLessThanOrEqual(LIMITS.notifications);
    expect(mails).toBeLessThanOrEqual(LIMITS.mailMax);
    expect(verifyLedger(s.ledger)).toEqual([]);
    console.table(results);
  });
});
