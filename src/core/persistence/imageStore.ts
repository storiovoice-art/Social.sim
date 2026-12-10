/**
 * Bildspeicher für eigene Bilder (ab Etappe 2): getrennt vom Spielstand,
 * damit Autosaves klein bleiben. Jedes Bild ist ein Eintrag „save:bild:<id>“
 * im selben KV-Speicher (wird beim Zurücksetzen mit gelöscht). Welche Bilder
 * noch gebraucht werden, melden die Module über CoreModule.blobs().
 * Export/Import nehmen die Bilder mit (siehe SaveManager.exportBundle).
 */
import type { KV } from './kv';
import type { Registry } from '../sim';
import type { GameState } from '../types';

export const IMAGE_PREFIX = 'save:bild:';

export class ImageStore {
  constructor(private kv: KV) {}

  put(id: string, dataUrl: string): Promise<void> {
    return this.kv.setMany([[IMAGE_PREFIX + id, dataUrl]]);
  }

  get(id: string): Promise<string | undefined> {
    return this.kv.get(IMAGE_PREFIX + id);
  }

  async ids(): Promise<string[]> {
    return (await this.kv.keys()).filter((k) => k.startsWith(IMAGE_PREFIX)).map((k) => k.slice(IMAGE_PREFIX.length));
  }

  delete(ids: string[]): Promise<void> {
    return this.kv.delete(ids.map((id) => IMAGE_PREFIX + id));
  }

  /** Alle Bilder, die der Spielstand noch verwendet */
  async collect(ids: string[]): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const id of ids) {
      const v = await this.get(id);
      if (v) out[id] = v;
    }
    return out;
  }

  /** Nicht mehr verwendete Bilder löschen. Liefert die Zahl gelöschter Einträge. */
  async prune(used: string[]): Promise<number> {
    const keep = new Set(used);
    const drop = (await this.ids()).filter((id) => !keep.has(id));
    if (drop.length) await this.delete(drop);
    return drop.length;
  }
}

/** Von Modulen gemeldete, verwendete Bild-IDs */
export function usedBlobs(state: GameState, registry: Registry): string[] {
  const out: string[] = [];
  for (const m of registry.modules) for (const id of m.blobs?.(state) ?? []) out.push(id);
  return out;
}
