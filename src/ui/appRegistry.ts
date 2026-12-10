/**
 * UI-Seite des Modulsystems: Screens je App. Apps ohne Eintrag zeigen
 * automatisch den Platzhalter („Kommt in einem späteren Update“).
 * Neue App: Eintrag hier ergänzen (und Kernmodul in apps/registry.ts).
 */
import type { ComponentType } from 'preact';
import { einstellungenUi } from '../apps/einstellungen/ui';
import { kronbankUi } from '../apps/kronbank/ui';
import { postfachUi } from '../apps/postfach/ui';
import { registerRoot, type Route } from './nav';

export interface ScreenProps {
  app: string;
  route: Route;
}

export interface AppUi {
  id: string;
  root: string;
  screens: Record<string, ComponentType<ScreenProps>>;
}

export const APP_UIS: Record<string, AppUi> = {};

for (const ui of [kronbankUi, postfachUi, einstellungenUi]) {
  APP_UIS[ui.id] = ui;
  registerRoot(ui.id, ui.root);
}

export function isBuilt(app: string): boolean {
  return !!APP_UIS[app];
}
