/**
 * Speichern und Laden mit Schutz gegen Datenverlust:
 *  - Zwei Slots (A/B). Gespeichert wird immer in den Slot, der NICHT den
 *    letzten gültigen Stand enthält. Erst danach wird der Zeiger umgestellt.
 *  - Jeder Slot hat Kopfzeile mit Format, Folgenummer, Länge und Prüfsumme.
 *  - Beim Laden gewinnt der gültige Slot mit der höchsten Folgenummer.
 *    Ein abgebrochener oder beschädigter Schreibvorgang lässt den vorigen
 *    Stand also unangetastet.
 *  - Vor einer Migration wird der alte Stand als Sicherung abgelegt.
 */
import { GAME } from '../../config/game';
import { hash32 } from '../rng';
import type { Registry } from '../sim';
import type { GameState } from '../types';
import type { KV } from './kv';
import { migrateState, type Migration, MIGRATIONS } from './migrations';

const MAGIC = 'SSIM';
/** Trenner zwischen Spielstand und Bildern in einer Exportdatei */
export const BUNDLE_MARK = '\n#SSIM-BILDER#\n';
export const KEYS = {
  slotA: 'save:A',
  slotB: 'save:B',
  pointer: 'save:pointer',
  backupPrefix: 'save:backup:',
};

export function checksum(text: string): string {
  // zwei unabhängige Hashes → 64 Bit
  return hash32('a', text).toString(16).padStart(8, '0') + hash32('b', text).toString(16).padStart(8, '0');
}

export function encodeSave(state: GameState, seq: number): string {
  const payload = JSON.stringify(state);
  return `${MAGIC}|${state.meta.saveVersion}|${seq}|${payload.length}|${checksum(payload)}\n${payload}`;
}

export interface DecodedSave {
  seq: number;
  version: number;
  raw: any;
  text: string;
}

/** Liefert null, wenn der Text kein gültiger, vollständiger Spielstand ist */
export function decodeSave(text: string | undefined): DecodedSave | null {
  if (!text) return null;
  const nl = text.indexOf('\n');
  if (nl < 0) return null;
  const head = text.slice(0, nl).split('|');
  if (head.length !== 5 || head[0] !== MAGIC) return null;
  const payload = text.slice(nl + 1);
  if (payload.length !== Number(head[3])) return null;
  if (checksum(payload) !== head[4]) return null;
  try {
    return { version: Number(head[1]), seq: Number(head[2]), raw: JSON.parse(payload), text };
  } catch {
    return null;
  }
}

export interface LoadResult {
  state: GameState;
  /** true, wenn ein Slot beschädigt war und auf den anderen ausgewichen wurde */
  recovered: boolean;
  migrated: boolean;
  fromVersion: number;
}

export class SaveManager {
  private seq = 0;
  private activeSlot: 'A' | 'B' | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private kv: KV,
    private registry: Registry,
    private migrations: Record<number, Migration> = MIGRATIONS,
    private target: number = GAME.saveVersion,
  ) {}

  async hasSave(): Promise<boolean> {
    const [a, b] = await Promise.all([this.kv.get(KEYS.slotA), this.kv.get(KEYS.slotB)]);
    return !!(decodeSave(a) || decodeSave(b));
  }

  async load(): Promise<LoadResult | null> {
    const [a, b] = await Promise.all([this.kv.get(KEYS.slotA), this.kv.get(KEYS.slotB)]);
    const da = decodeSave(a);
    const db = decodeSave(b);
    const candidates = [
      { slot: 'A' as const, d: da, present: !!a },
      { slot: 'B' as const, d: db, present: !!b },
    ].filter((c) => c.d) as { slot: 'A' | 'B'; d: DecodedSave; present: boolean }[];
    if (candidates.length === 0) return null;
    candidates.sort((x, y) => y.d.seq - x.d.seq);
    const best = candidates[0];
    // „recovered“: Es gab einen neueren, aber unbrauchbaren Slot
    const other = best.slot === 'A' ? { present: !!b, d: db } : { present: !!a, d: da };
    const recovered = other.present && !other.d;
    const res = migrateState(best.d.raw, this.registry, this.migrations, this.target);
    if (res.migrated) {
      await this.kv.setMany([[KEYS.backupPrefix + `v${res.fromVersion}-${best.d.seq}`, best.d.text]]);
    }
    this.seq = Math.max(da?.seq ?? 0, db?.seq ?? 0);
    this.activeSlot = best.slot;
    return { state: res.state, recovered, migrated: res.migrated, fromVersion: res.fromVersion };
  }

  /** Speichert atomar in den freien Slot. Aufrufe werden nacheinander ausgeführt. */
  save(state: GameState, realNow: number = Date.now()): Promise<void> {
    const job = async () => {
      state.meta.lastReal = realNow;
      state.meta.appVersion = GAME.version;
      state.meta.saveVersion = this.target;
      const seq = ++this.seq;
      const target = this.activeSlot === 'A' ? 'B' : 'A';
      const text = encodeSave(state, seq);
      await this.kv.setMany([
        [target === 'A' ? KEYS.slotA : KEYS.slotB, text],
        [KEYS.pointer, `${target}|${seq}`],
      ]);
      this.activeSlot = target;
    };
    this.writing = this.writing.then(job, job);
    return this.writing;
  }

  async reset(): Promise<void> {
    const keys = (await this.kv.keys()).filter((k) => k.startsWith('save:') && !k.startsWith(KEYS.backupPrefix));
    await this.kv.delete(keys);
    this.seq = 0;
    this.activeSlot = null;
  }

  // ---- Export / Import
  exportText(state: GameState): string {
    return encodeSave(state, this.seq);
  }

  /** Export samt eigener Bilder (ab Etappe 2). Ohne Bilder identisch mit exportText. */
  exportBundle(state: GameState, images: Record<string, string>): string {
    const text = encodeSave(state, this.seq);
    if (Object.keys(images).length === 0) return text;
    return text + BUNDLE_MARK + JSON.stringify(images);
  }

  /** Import mit Bildern; ältere Exporte ohne Bilder funktionieren weiter */
  parseImportBundle(text: string): { state: GameState; images: Record<string, string> } {
    const t = text.replace(/^\uFEFF/, '');
    const at = t.indexOf(BUNDLE_MARK);
    const saveText = at >= 0 ? t.slice(0, at) : t;
    let images: Record<string, string> = {};
    if (at >= 0) {
      try {
        images = JSON.parse(t.slice(at + BUNDLE_MARK.length));
      } catch {
        throw new Error('Die Bilder im Spielstand sind beschädigt.');
      }
    }
    return { state: this.parseImport(saveText), images };
  }

  /** Prüft und migriert eine importierte Datei. Wirft bei ungültigem Inhalt. */
  parseImport(text: string): GameState {
    const trimmed = text.replace(/^﻿/, '');
    const decoded = decodeSave(trimmed);
    if (!decoded) throw new Error('Die Datei ist kein gültiger social-sim-Spielstand oder sie ist beschädigt.');
    return migrateState(decoded.raw, this.registry, this.migrations, this.target).state;
  }
}
