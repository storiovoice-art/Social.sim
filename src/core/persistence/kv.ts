/**
 * Schlüssel-Wert-Speicher. Die App nutzt IndexedDB (ui/platform/idbKv.ts),
 * Tests nutzen den Speicher im Arbeitsspeicher. setMany() muss atomar sein,
 * wenn das Backend es kann; der SaveManager ist aber auch ohne Atomarität
 * absturzsicher (Doppel-Slot mit Prüfsumme).
 */
export interface KV {
  get(key: string): Promise<string | undefined>;
  setMany(entries: [string, string][]): Promise<void>;
  delete(keys: string[]): Promise<void>;
  keys(): Promise<string[]>;
}

export class MemoryKV implements KV {
  readonly data = new Map<string, string>();
  async get(key: string) {
    return this.data.get(key);
  }
  async setMany(entries: [string, string][]) {
    for (const [k, v] of entries) this.data.set(k, v);
  }
  async delete(keys: string[]) {
    for (const k of keys) this.data.delete(k);
  }
  async keys() {
    return [...this.data.keys()];
  }
}
