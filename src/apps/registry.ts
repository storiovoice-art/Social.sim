/**
 * Liste aller Kernmodule. Neue Apps (spätere Etappen) werden hier mit ihrem
 * CoreModule angehängt – der Kern selbst bleibt unverändert.
 * Die Reihenfolge ist fest (Determinismus bei Ereignis-Handlern).
 */
import { Registry } from '../core/sim';
import { worldModule } from '../core/world/worldModule';
import { bankModule } from './kronbank/core';
import { mailModule } from './postfach/core';

export const CORE_MODULES = [worldModule, bankModule, mailModule];

export function createRegistry(): Registry {
  return new Registry(CORE_MODULES);
}
