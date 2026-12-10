/**
 * Hooks für die Oberfläche. Komponenten lesen den Spielstand direkt und
 * werden bei Änderungen neu gezeichnet – aber nur, wenn ihre App gerade
 * sichtbar ist (ActiveContext). Versteckte Apps im App-Wechsler behalten
 * ihren Zustand, rechnen aber nicht mit.
 */
import { createContext } from 'preact';
import { useContext, useEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { GameState } from '../core/types';
import type { Simulation } from '../core/sim';
import { host } from './host';

export const ActiveContext = createContext(true);

/** Spielstand + Simulation; zeichnet bei Änderungen neu */
export function useGame(): { state: GameState; sim: Simulation } {
  const active = useContext(ActiveContext);
  const [, force] = useReducer((x: number) => x + 1, 0);
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => host.subscribe(() => activeRef.current && force(0)), []);
  // Nach dem Zurücksetzen können ausgeblendete Screens noch einmal zeichnen, bevor der Startablauf sie ersetzt
  const sim = host.sim ?? host.lastSim;
  if (!sim) throw new Error('Kein Spiel geladen');
  return { state: sim.state, sim };
}

/** Wie useGame, aber ohne Fehler, wenn noch kein Spiel läuft */
export function useHostVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => host.subscribe(() => setV((x) => x + 1)), []);
  return v;
}

/** Kurzlebige Meldung (Toast) */
type ToastListener = (t: { text: string; id: number } | null) => void;
const toastListeners = new Set<ToastListener>();
let toastId = 0;
export function toast(text: string) {
  const t = { text, id: ++toastId };
  toastListeners.forEach((fn) => fn(t));
}
export function useToast() {
  const [t, setT] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    const fn: ToastListener = (x) => setT(x);
    toastListeners.add(fn);
    return () => toastListeners.delete(fn);
  }, []);
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => setT(null), 2600);
    return () => clearTimeout(h);
  }, [t]);
  return t;
}
