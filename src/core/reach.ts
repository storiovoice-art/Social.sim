/**
 * Reichweiten-Dienst (Simulationskern). Module, die Reichweite erzeugen
 * (ab Etappe 2: Funkel), liefern sie über CoreModule.reach. Spätere Etappen
 * (Sponsoring, Streaming, Politik) fragen nur hier nach und kennen die
 * Quelle nicht.
 */
import type { GameState } from './types';
import type { Registry } from './sim';

export interface ReachInfo {
  /** Wessen Reichweite: 'player' (alle Spielerkonten zusammen) oder eine Konto-ID */
  subject: string;
  followers: number;
  /** Reaktionen je Beitrag und Follower (0 … 1), über die letzten 14 Spieltage */
  engagementRate: number;
  /** Hauptthemen (Motive/Interessen), häufigste zuerst */
  topics: string[];
  /** Bekanntheit 0 … 100 */
  fame: number;
}

export const EMPTY_REACH = (subject: string): ReachInfo => ({ subject, followers: 0, engagementRate: 0, topics: [], fame: 0 });

/** Reichweite abfragen; mehrere Quellen werden addiert (Follower) bzw. das Maximum genommen (Bekanntheit) */
export function reachOf(state: GameState, registry: Registry, subject = 'player'): ReachInfo {
  const out = EMPTY_REACH(subject);
  for (const m of registry.modules) {
    const r = m.reach?.(state, subject);
    if (!r) continue;
    out.followers += r.followers;
    out.engagementRate = Math.max(out.engagementRate, r.engagementRate);
    out.fame = Math.max(out.fame, r.fame);
    for (const t of r.topics) if (!out.topics.includes(t)) out.topics.push(t);
  }
  return out;
}
