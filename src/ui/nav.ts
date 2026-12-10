/**
 * Navigation wie am echten Handy: Homescreen, geöffnete App mit eigenem
 * Verlauf (Stapel von Screens), zuletzt benutzte Apps (App-Wechsler),
 * Zurück, Home und Deep-Links aus Benachrichtigungen.
 */
import { useEffect, useState } from 'preact/hooks';
import { LIMITS } from '../config/game';
import type { DeepLink } from '../core/types';

export interface Route {
  name: string;
  params?: Record<string, string>;
  /** eindeutiger Schlüssel (für Animationen) */
  key: number;
}

export type Overlay = 'keins' | 'zentrale' | 'wechsler';

export interface NavState {
  open: string | null;
  /** Ursprung der Öffnen-Animation (Mittelpunkt des Icons) */
  origin: { x: number; y: number } | null;
  recents: string[];
  stacks: Record<string, Route[]>;
  overlay: Overlay;
  /** Richtung der letzten Screen-Navigation (für Animationen) */
  direction: 'vor' | 'zurueck';
  /** Für Dialoge/Sheets in Apps: Zurück-Taste schließt zuerst diese */
  backHandlers: (() => boolean)[];
}

let key = 0;
const roots: Record<string, string> = {};

export function registerRoot(app: string, root: string) {
  roots[app] = root;
}

const state: NavState = { open: null, origin: null, recents: [], stacks: {}, overlay: 'keins', direction: 'vor', backHandlers: [] };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function ensureStack(app: string): Route[] {
  if (!state.stacks[app]) state.stacks[app] = [{ name: roots[app] ?? 'start', key: ++key }];
  return state.stacks[app];
}

function touchRecent(app: string) {
  state.recents = [app, ...state.recents.filter((a) => a !== app)].slice(0, LIMITS.recentApps);
  for (const a of Object.keys(state.stacks)) if (!state.recents.includes(a)) delete state.stacks[a];
}

export const nav = {
  get: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  openApp(app: string, origin?: { x: number; y: number }) {
    ensureStack(app);
    touchRecent(app);
    state.open = app;
    state.origin = origin ?? state.origin;
    state.overlay = 'keins';
    emit();
  },
  goHome() {
    state.open = null;
    state.overlay = 'keins';
    emit();
  },
  push(app: string, name: string, params?: Record<string, string>) {
    ensureStack(app).push({ name, params, key: ++key });
    state.direction = 'vor';
    emit();
  },
  replace(app: string, name: string, params?: Record<string, string>) {
    const s = ensureStack(app);
    s[s.length - 1] = { name, params, key: ++key };
    emit();
  },
  pop(app: string): boolean {
    const s = ensureStack(app);
    if (s.length <= 1) return false;
    s.pop();
    state.direction = 'zurueck';
    emit();
    return true;
  },
  /** Zurück-Taste: Overlay → Dialog → Screen → Homescreen. Liefert false am Homescreen. */
  back(): boolean {
    if (state.overlay !== 'keins') {
      state.overlay = 'keins';
      emit();
      return true;
    }
    for (let i = state.backHandlers.length - 1; i >= 0; i--) if (state.backHandlers[i]()) return true;
    if (state.open) {
      if (!nav.pop(state.open)) nav.goHome();
      return true;
    }
    return false;
  },
  setOverlay(o: Overlay) {
    state.overlay = o;
    emit();
  },
  /** Deep-Link: App öffnen und direkt zur richtigen Stelle */
  openLink(link: DeepLink) {
    const root = roots[link.app] ?? 'start';
    const routes: Route[] = [{ name: root, key: ++key }];
    if (link.route && link.route !== root) routes.push({ name: link.route, params: link.params, key: ++key });
    state.stacks[link.app] = routes;
    state.direction = 'vor';
    nav.openApp(link.app);
  },
  addBackHandler(fn: () => boolean) {
    state.backHandlers.push(fn);
    return () => {
      state.backHandlers = state.backHandlers.filter((h) => h !== fn);
    };
  },
  closeRecent(app: string) {
    state.recents = state.recents.filter((a) => a !== app);
    delete state.stacks[app];
    if (state.open === app) state.open = null;
    emit();
  },
  reset() {
    state.open = null;
    state.recents = [];
    state.stacks = {};
    state.overlay = 'keins';
    emit();
  },
};

export function useNav(): NavState {
  const [, setV] = useState(0);
  useEffect(() => nav.subscribe(() => setV((v) => v + 1)), []);
  return state;
}

/** Zurück-Taste schließt zuerst diesen Dialog */
export function useBackHandler(active: boolean, onBack: () => void) {
  useEffect(() => {
    if (!active) return;
    return nav.addBackHandler(() => {
      onBack();
      return true;
    });
  }, [active]);
}
