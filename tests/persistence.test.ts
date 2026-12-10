import { describe, expect, it } from 'vitest';
import { createRegistry } from '../src/apps/registry';
import type { CoreModule } from '../src/core/module';
import { MemoryKV } from '../src/core/persistence/kv';
import { SaveTooNewError, migrateState } from '../src/core/persistence/migrations';
import { KEYS, SaveManager, decodeSave, encodeSave } from '../src/core/persistence/saveManager';
import { Registry } from '../src/core/sim';
import { CORE_MODULES } from '../src/apps/registry';
import { DAY, newGame, stateHash } from './helpers';

describe('Speichern und Laden', () => {
  it('Speichern und Laden ergibt denselben Spielstand', async () => {
    const g = newGame();
    g.advance(2 * DAY);
    const kv = new MemoryKV();
    const sm = new SaveManager(kv, createRegistry());
    await sm.save(g.state, 1000);
    const loaded = await new SaveManager(kv, createRegistry()).load();
    expect(loaded).not.toBeNull();
    expect(stateHash(loaded!.state)).toBe(stateHash(g.state));
    expect(loaded!.recovered).toBe(false);
  });

  it('wechselt die Slots ab und nimmt den neuesten', async () => {
    const g = newGame();
    const kv = new MemoryKV();
    const sm = new SaveManager(kv, createRegistry());
    await sm.save(g.state);
    g.advance(60);
    await sm.save(g.state);
    g.advance(60);
    await sm.save(g.state);
    expect(kv.data.has(KEYS.slotA)).toBe(true);
    expect(kv.data.has(KEYS.slotB)).toBe(true);
    const loaded = await new SaveManager(kv, createRegistry()).load();
    expect(loaded!.state.now).toBe(g.state.now);
  });

  it('übersteht einen abgebrochenen Schreibvorgang (Absturz beim Speichern)', async () => {
    const g = newGame();
    const kv = new MemoryKV();
    const sm = new SaveManager(kv, createRegistry());
    await sm.save(g.state);
    const good = g.state.now;
    g.advance(500);
    // Absturz: nur ein halber Slot wird geschrieben, dann bricht alles ab
    const original = kv.setMany.bind(kv);
    kv.setMany = async (entries) => {
      const [key, value] = entries[0];
      await original([[key, value.slice(0, Math.floor(value.length / 2))]]);
      throw new Error('Strom weg');
    };
    await expect(sm.save(g.state)).rejects.toThrow('Strom weg');
    kv.setMany = original;
    const loaded = await new SaveManager(kv, createRegistry()).load();
    expect(loaded).not.toBeNull();
    expect(loaded!.state.now).toBe(good);
    expect(loaded!.recovered).toBe(true);
  });

  it('erkennt beschädigte Daten per Prüfsumme', () => {
    const g = newGame({ botCount: 5, companyCount: 2 });
    const text = encodeSave(g.state, 1);
    expect(decodeSave(text)).not.toBeNull();
    expect(decodeSave(text.replace('"now":0', '"now":9'))).toBeNull();
    expect(decodeSave(text.slice(0, -10))).toBeNull();
    expect(decodeSave('Unsinn')).toBeNull();
  });

  it('Export und Import ergeben denselben Spielstand; Müll wird abgelehnt', () => {
    const g = newGame();
    g.advance(DAY);
    const sm = new SaveManager(new MemoryKV(), createRegistry());
    const text = sm.exportText(g.state);
    const imported = sm.parseImport(text);
    expect(stateHash(imported)).toBe(stateHash(g.state));
    expect(() => sm.parseImport('{"hallo":1}')).toThrow();
  });

  it('Zurücksetzen löscht den Spielstand', async () => {
    const kv = new MemoryKV();
    const sm = new SaveManager(kv, createRegistry());
    await sm.save(newGame({ botCount: 5, companyCount: 2 }).state);
    expect(await sm.hasSave()).toBe(true);
    await sm.reset();
    expect(await sm.hasSave()).toBe(false);
  });
});

describe('Migrationen', () => {
  it('migriert alte Formate schrittweise und legt eine Sicherung an', async () => {
    const g = newGame({ botCount: 5, companyCount: 2 });
    g.state.meta.saveVersion = 1;
    const kv = new MemoryKV();
    await new SaveManager(kv, createRegistry(), {}, 1).save(g.state);
    // Neue App-Version mit Format 3
    const migrations = {
      1: (s: any) => ({ ...s, neuesFeld: ['v2'] }),
      2: (s: any) => {
        s.neuesFeld.push('v3');
        return s;
      },
    };
    const sm = new SaveManager(kv, createRegistry(), migrations, 3);
    const loaded = await sm.load();
    expect(loaded!.migrated).toBe(true);
    expect(loaded!.fromVersion).toBe(1);
    expect((loaded!.state as any).neuesFeld).toEqual(['v2', 'v3']);
    expect(loaded!.state.meta.saveVersion).toBe(3);
    expect([...kv.data.keys()].some((k) => k.startsWith(KEYS.backupPrefix))).toBe(true);
    // Spieldaten unverändert
    expect(loaded!.state.player.name).toBe('Kim Test');
  });

  it('migriert Moduldaten, legt neue Module an und behält unbekannte Felder', () => {
    const g = newGame({ botCount: 5, companyCount: 2 });
    const raw = JSON.parse(JSON.stringify(g.state));
    raw.modules['zukunft'] = { v: 1, data: { bleibt: true } };
    raw.unbekannt = 42;
    delete raw.settings.world; // fehlende Einstellung
    const neu: CoreModule = { id: 'neuapp', schemaVersion: 1, init: () => ({ leer: true }) };
    const alt: CoreModule = { id: 'postfach', schemaVersion: 2, init: () => ({}), migrations: { 1: (d) => ({ ...d, migriert: true }) } };
    const reg = new Registry([...CORE_MODULES.filter((m) => m.id !== 'postfach'), alt, neu]);
    const { state } = migrateState(raw, reg);
    expect(state.modules['neuapp']).toEqual({ v: 1, data: { leer: true } });
    expect((state.modules['postfach'].data as any).migriert).toBe(true);
    expect(state.modules['postfach'].v).toBe(2);
    expect(state.modules['zukunft']).toEqual({ v: 1, data: { bleibt: true } });
    expect((state as any).unbekannt).toBe(42);
    expect(state.settings.world).toEqual({ feed: 3, chat: 3 });
  });

  it('verweigert Spielstände aus neueren Versionen, ohne sie zu zerstören', async () => {
    const g = newGame({ botCount: 5, companyCount: 2 });
    g.state.meta.saveVersion = 99;
    expect(() => migrateState(JSON.parse(JSON.stringify(g.state)), createRegistry())).toThrow(SaveTooNewError);
  });
});
