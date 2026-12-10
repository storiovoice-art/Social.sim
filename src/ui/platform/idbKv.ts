/**
 * IndexedDB-Speicher. setMany() schreibt alle Einträge in EINER Transaktion
 * (atomar: entweder alle oder keiner).
 */
import type { KV } from '../../core/persistence/kv';

const DB_NAME = 'social-sim';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class IdbKV implements KV {
  private db: Promise<IDBDatabase>;

  constructor() {
    this.db = open();
  }

  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await this.db;
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode, { durability: 'strict' } as IDBTransactionOptions);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req ? (req.result as T) : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error ?? new Error('Transaktion abgebrochen'));
    });
  }

  async get(key: string): Promise<string | undefined> {
    return (await this.tx<string>('readonly', (s) => s.get(key))) ?? undefined;
  }

  async setMany(entries: [string, string][]): Promise<void> {
    await this.tx('readwrite', (s) => {
      for (const [k, v] of entries) s.put(v, k);
    });
  }

  async delete(keys: string[]): Promise<void> {
    await this.tx('readwrite', (s) => {
      for (const k of keys) s.delete(k);
    });
  }

  async keys(): Promise<string[]> {
    return ((await this.tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys())) ?? []).map(String);
  }
}

/** Bittet den Browser, den Speicher nicht automatisch zu leeren */
export async function requestPersistence(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* egal */
  }
}
