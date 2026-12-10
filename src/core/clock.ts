/**
 * Umrechnung echte Zeit → Spielticks. Rechnet in ganzen Zahlen, damit die
 * Zahl der Ticks nur von der echten Gesamtdauer abhängt und nicht davon, in
 * wie viele Frames sie aufgeteilt war (Framerate-unabhängig).
 */
import { GAME } from '../config/game';
import { catchUpById, speedById } from '../config/settings';
import type { Settings } from '../config/settings';

/** Einheit des Akkumulators: 1e-9 Spielminuten */
const UNIT = 1_000_000_000;

export class TimeDriver {
  private acc = 0;
  /** Summe der echten Zeit (ms) und bereits verrechnete Mikrosekunden – verhindert Rundungsdrift */
  private realTotal = 0;
  private microsDone = 0;

  /**
   * @param realMs vergangene echte Millisekunden seit dem letzten Aufruf
   * @param minutesPerSecond Tempo (Spielminuten pro echter Sekunde)
   * @returns Anzahl der jetzt fälligen Ticks
   */
  step(realMs: number, minutesPerSecond: number): number {
    if (!(realMs > 0)) return 0;
    this.realTotal += realMs;
    const totalMicros = Math.round(this.realTotal * 1000);
    const micros = totalMicros - this.microsDone; // echte Mikrosekunden dieses Schritts
    this.microsDone = totalMicros;
    if (minutesPerSecond <= 0) return 0;
    const milliMps = Math.round(minutesPerSecond * 1000);
    // Spielminuten = µs/1e6 · mps = µs · (mps·1000) / 1e9
    this.acc += micros * milliMps;
    const perTick = GAME.tickMinutes * UNIT;
    const ticks = Math.floor(this.acc / perTick);
    this.acc -= ticks * perTick;
    return ticks;
  }

  reset(): void {
    this.acc = 0;
    this.realTotal = 0;
    this.microsDone = 0;
  }
}

/**
 * Wie viele Spielminuten sollen beim Start nachgeholt werden?
 * Abhängig von der echten Abwesenheit, dem Tempo und dem Nachhol-Modus.
 */
export function catchUpMinutes(realElapsedMs: number, settings: Pick<Settings, 'speed' | 'catchUp'>): number {
  if (!(realElapsedMs > 0)) return 0;
  const mode = catchUpById(settings.catchUp);
  if (mode.maxDays <= 0) return 0;
  const speed = speedById(settings.speed);
  if (speed.minutesPerSecond <= 0) return 0;
  const missed = Math.floor((realElapsedMs / 1000) * speed.minutesPerSecond);
  return Math.min(missed, mode.maxDays * 24 * 60);
}
