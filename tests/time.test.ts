import { describe, expect, it } from 'vitest';
import { TimeDriver, catchUpMinutes } from '../src/core/clock';
import { speedById } from '../src/config/settings';
import { CATCH_UP } from '../src/config/time';
import { formatClock, formatDate, dayIndex, minuteOfDay } from '../src/core/time';
import { DAY, newGame, stateHash } from './helpers';

describe('Spielzeit', () => {
  it('startet am 01.03.2027 um 07:30 und zählt Tage korrekt', () => {
    expect(formatDate(0)).toBe('01.03.2027');
    expect(formatClock(0)).toBe('07:30');
    expect(dayIndex(0)).toBe(0);
    expect(dayIndex(16 * 60 + 29)).toBe(0);
    expect(dayIndex(16 * 60 + 30)).toBe(1);
    expect(minuteOfDay(16 * 60 + 30)).toBe(0);
  });

  it('gleicher Seed → gleiches Ergebnis', () => {
    const a = newGame();
    const b = newGame();
    a.advance(3 * DAY);
    b.advance(3 * DAY);
    expect(stateHash(a.state)).toBe(stateHash(b.state));
    const c = newGame({ seed: 999 });
    c.advance(3 * DAY);
    expect(stateHash(c.state)).not.toBe(stateHash(a.state));
  });

  it('Ergebnis hängt nicht davon ab, in wie viele Schritte die Zeit aufgeteilt wird', () => {
    const a = newGame();
    const b = newGame();
    a.advance(2 * DAY);
    let left = 2 * DAY;
    let i = 0;
    while (left > 0) {
      const step = Math.min(left, [1, 7, 60, 333][i++ % 4]);
      b.advance(step);
      left -= step;
    }
    expect(stateHash(a.state)).toBe(stateHash(b.state));
  });

  it('TimeDriver ist unabhängig von der Framerate', () => {
    const totalMs = 600_000; // 10 echte Minuten
    const ticksAt = (frameMs: number, mps: number) => {
      const d = new TimeDriver();
      let ticks = 0;
      for (let t = 0; t < totalMs; t += frameMs) ticks += d.step(Math.min(frameMs, totalMs - t), mps);
      return ticks;
    };
    for (const speed of ['gemaechlich', 'normal', 'schnell', 'rasant']) {
      const mps = speedById(speed).minutesPerSecond;
      const expected = Math.floor((totalMs / 1000) * mps);
      expect(ticksAt(1000 / 60, mps)).toBe(expected);
      expect(ticksAt(1000 / 30, mps)).toBe(expected);
      expect(ticksAt(100, mps)).toBe(expected);
      expect(ticksAt(7, mps)).toBe(expected);
    }
    expect(new TimeDriver().step(10_000, 0)).toBe(0); // Pause
  });

  it('gleiche Spielzeit bei unterschiedlichem Tempo und Framerate → gleicher Spielstand', () => {
    const run = (speed: string, frameMs: number) => {
      const g = newGame();
      const d = new TimeDriver();
      const mps = speedById(speed).minutesPerSecond;
      const target = DAY;
      let done = 0;
      while (done < target) {
        const n = Math.min(d.step(frameMs, mps), target - done);
        g.advance(n);
        done += n;
      }
      return stateHash(g.state);
    };
    const ref = run('normal', 16);
    expect(run('schnell', 33)).toBe(ref);
    expect(run('rasant', 100)).toBe(ref);
    expect(run('gemaechlich', 250)).toBe(ref);
  });

  it('Nachholen: Obergrenze je Modus, abhängig vom Tempo, Pause holt nichts nach', () => {
    const week = 7 * 24 * 3600 * 1000;
    const limited = CATCH_UP.find((c) => c.id === 'begrenzt')!;
    const full = CATCH_UP.find((c) => c.id === 'voll')!;
    expect(catchUpMinutes(week, { speed: 'normal', catchUp: 'aus' })).toBe(0);
    expect(catchUpMinutes(week, { speed: 'normal', catchUp: 'begrenzt' })).toBe(limited.maxDays * DAY);
    expect(catchUpMinutes(week, { speed: 'normal', catchUp: 'voll' })).toBe(full.maxDays * DAY);
    expect(catchUpMinutes(60_000, { speed: 'normal', catchUp: 'voll' })).toBe(60);
    expect(catchUpMinutes(60_000, { speed: 'schnell', catchUp: 'voll' })).toBe(240);
    expect(catchUpMinutes(week, { speed: 'pause', catchUp: 'voll' })).toBe(0);
    expect(catchUpMinutes(-5, { speed: 'normal', catchUp: 'voll' })).toBe(0);
  });

  it('Nachholen liefert dasselbe wie normales Spielen, aber ohne Banner', () => {
    const a = newGame();
    const b = newGame();
    a.advance(DAY);
    b.catchUp(DAY);
    const strip = (s: typeof a.state) => JSON.stringify({ ...s, notifications: s.notifications.map((n) => ({ ...n, quiet: false })) });
    expect(strip(b.state)).toBe(strip(a.state));
    expect(b.state.notifications.every((n) => n.quiet)).toBe(true);
  });
});
