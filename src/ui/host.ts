/**
 * GameHost verbindet Simulationskern und Oberfläche: Laden/Speichern,
 * Zeitschleife (echte Zeit → Ticks), Autosave, Offline-Nachholen und das
 * Weiterreichen von Benachrichtigungen an die UI.
 */
import { createRegistry } from '../apps/registry';
import { GAME } from '../config/game';
import { speedById } from '../config/settings';
import { CATCH_UP_CHUNK_TICKS, CATCH_UP_SILENT_BELOW_MINUTES } from '../config/time';
import { TimeDriver, catchUpMinutes } from '../core/clock';
import { createNewGame, type NewGameOptions } from '../core/newGame';
import { SaveManager } from '../core/persistence/saveManager';
import { ImageStore, usedBlobs } from '../core/persistence/imageStore';
import type { Registry } from '../core/sim';
import { Simulation } from '../core/sim';
import type { GameState, Notification } from '../core/types';
import { IdbKV, requestPersistence } from './platform/idbKv';
import { chime, onLifecycle, setFeedback, tap } from './platform/device';

export interface CatchUpProgress {
  total: number;
  done: number;
}

export interface CatchUpSummary {
  minutes: number;
  mails: number;
  bookings: number;
  events: number;
}

type Listener = () => void;

export class GameHost {
  readonly registry: Registry = createRegistry();
  readonly kv = new IdbKV();
  readonly saves = new SaveManager(this.kv, this.registry);
  readonly images = new ImageStore(this.kv);
  sim: Simulation | null = null;
  /** Fortschritt des Nachholens (null = läuft nicht) */
  catchUp: CatchUpProgress | null = null;
  lastSummary: CatchUpSummary | null = null;
  loadWarning: string | null = null;
  /** Zählt Zurücksetzungen (frischer Startablauf) */
  resetCount = 0;
  /** Zuletzt geladenes Spiel (nur zum Ausblenden alter Screens nach dem Zurücksetzen) */
  lastSim: Simulation | null = null;

  private driver = new TimeDriver();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastFrame = 0;
  private dirty = false;
  private lastSave = 0;
  private listeners = new Set<Listener>();
  private notifyListeners = new Set<(n: Notification) => void>();
  private scheduled = false;
  private pausedAt: number | null = null;
  private unsubSim: (() => void)[] = [];

  // ------------------------------------------------------------ Abonnements der UI
  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** UI-Updates höchstens einmal pro Frame */
  private emitChange = () => {
    this.dirty = true;
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.listeners.forEach((fn) => fn());
    });
  };

  onNotification(fn: (n: Notification) => void): () => void {
    this.notifyListeners.add(fn);
    return () => this.notifyListeners.delete(fn);
  }

  get state(): GameState | null {
    return this.sim?.state ?? null;
  }

  // ------------------------------------------------------------ Start
  async boot(): Promise<'spiel' | 'neu'> {
    requestPersistence();
    onLifecycle(
      () => this.pause(),
      () => this.resume(),
    );
    let loaded = null;
    try {
      loaded = await this.saves.load();
    } catch (e) {
      this.loadWarning = (e as Error).message;
      return 'neu';
    }
    if (!loaded) return 'neu';
    if (loaded.recovered) this.loadWarning = 'Der letzte Speichervorgang war unvollständig. Der vorherige Spielstand wurde wiederhergestellt.';
    this.attach(new Simulation(loaded.state, this.registry));
    this.pruneImages().catch(() => {});
    const missed = Date.now() - loaded.state.meta.lastReal;
    await this.runCatchUp(missed);
    this.startLoop();
    return 'spiel';
  }

  async startNewGame(opts: Omit<NewGameOptions, 'realNow'>): Promise<void> {
    this.attach(createNewGame(this.registry, { ...opts, realNow: Date.now() }));
    await this.saveNow();
    this.startLoop();
  }

  private attach(sim: Simulation) {
    this.unsubSim.forEach((u) => u());
    this.sim = sim;
    this.lastSim = sim;
    this.applyFeedbackSettings();
    this.unsubSim = [
      sim.subscribe(this.emitChange),
      sim.on('benachrichtigung', (e) => {
        const n = sim.state.notifications.find((x) => x.id === e.payload.id);
        // Gruppierte Aktualisierung („23 Personen …“): nur die Zentrale ändert sich, kein zweiter Ton/Banner
        if (!n || n.quiet || e.payload.update) return;
        chime(n.app === 'kronbank' ? 'geld' : 'nachricht');
        tap('medium');
        this.notifyListeners.forEach((fn) => fn(n));
      }),
    ];
    this.emitChange();
  }

  applyFeedbackSettings() {
    const s = this.sim?.state.settings;
    if (s) setFeedback({ vibration: s.vibration, sound: s.sound });
  }

  // ------------------------------------------------------------ Zeitschleife
  private startLoop() {
    if (this.timer) return;
    this.lastFrame = performance.now();
    this.driver.reset();
    this.timer = setInterval(() => this.frame(), GAME.loopIntervalMs);
  }

  private stopLoop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private frame() {
    const sim = this.sim;
    if (!sim || this.catchUp) return;
    const now = performance.now();
    const dt = now - this.lastFrame;
    this.lastFrame = now;
    const mps = speedById(sim.state.settings.speed).minutesPerSecond;
    const ticks = Math.min(this.driver.step(dt, mps), GAME.maxTicksPerFrame);
    if (ticks > 0) sim.advance(ticks);
    if (this.dirty && Date.now() - this.lastSave > GAME.autosaveIntervalMs) this.saveNow();
  }

  // ------------------------------------------------------------ Nachholen
  async runCatchUp(realElapsedMs: number): Promise<void> {
    const sim = this.sim;
    if (!sim) return;
    const minutes = catchUpMinutes(realElapsedMs, sim.state.settings);
    if (minutes <= 0) return;
    const before = this.counts(sim.state);
    if (minutes < CATCH_UP_SILENT_BELOW_MINUTES) {
      sim.catchUp(minutes);
      return;
    }
    this.catchUp = { total: minutes, done: 0 };
    this.emitChange();
    let left = minutes;
    while (left > 0) {
      const step = Math.min(left, CATCH_UP_CHUNK_TICKS);
      sim.catchUp(step);
      left -= step;
      this.catchUp = { total: minutes, done: minutes - left };
      this.emitChange();
      await new Promise((r) => setTimeout(r, 0));
    }
    const after = this.counts(sim.state);
    this.lastSummary = { minutes, mails: after.mails - before.mails, bookings: after.bookings - before.bookings, events: after.events - before.events };
    this.catchUp = null;
    this.emitChange();
    await this.saveNow();
  }

  private counts(s: GameState) {
    const mails = (s.modules['postfach']?.data as { mails: unknown[] } | undefined)?.mails.length ?? 0;
    return { mails, bookings: Number(s.counters['tx'] ?? 0), events: Number(s.counters['we'] ?? 0) };
  }

  // ------------------------------------------------------------ Lebenszyklus
  pause() {
    if (this.pausedAt !== null) return;
    this.pausedAt = Date.now();
    this.stopLoop();
    if (this.sim) this.saveNow();
  }

  async resume() {
    if (this.pausedAt === null) return;
    const away = Date.now() - this.pausedAt;
    this.pausedAt = null;
    if (this.sim) {
      await this.runCatchUp(away);
      this.startLoop();
    }
  }

  // ------------------------------------------------------------ Speichern
  async saveNow(): Promise<void> {
    if (!this.sim) return;
    this.dirty = false;
    this.lastSave = Date.now();
    try {
      await this.saves.save(this.sim.state, Date.now());
    } catch (e) {
      console.error('Speichern fehlgeschlagen', e);
      this.dirty = true;
    }
  }

  async exportText(): Promise<string> {
    if (!this.sim) throw new Error('Kein Spielstand');
    this.sim.state.meta.lastReal = Date.now();
    const images = await this.images.collect(usedBlobs(this.sim.state, this.registry));
    return this.saves.exportBundle(this.sim.state, images);
  }

  async importText(text: string): Promise<void> {
    const { state, images } = this.saves.parseImportBundle(text);
    if (this.sim) await this.saves.save(this.sim.state); // aktuellen Stand im anderen Slot behalten
    for (const [id, data] of Object.entries(images)) await this.images.put(id, data);
    this.attach(new Simulation(state, this.registry));
    await this.saveNow();
    await this.images.prune(usedBlobs(state, this.registry));
    this.startLoop();
  }

  // ------------------------------------------------------------ Bildspeicher
  storeImage(id: string, dataUrl: string): Promise<void> {
    return this.images.put(id, dataUrl);
  }

  loadImage(id: string): Promise<string | undefined> {
    return this.images.get(id);
  }

  /** Nicht mehr verwendete eigene Bilder löschen */
  async pruneImages(): Promise<void> {
    if (this.sim) await this.images.prune(usedBlobs(this.sim.state, this.registry));
  }

  async resetGame(): Promise<void> {
    this.stopLoop();
    this.unsubSim.forEach((u) => u());
    this.unsubSim = [];
    this.sim = null;
    await this.saves.reset();
    this.loadWarning = null;
    this.resetCount++;
    this.emitChange();
  }
}

export const host = new GameHost();
