/**
 * Simulationskern: tickbasiert, deterministisch, ohne UI-Abhängigkeiten.
 *
 * - Simulation hält den Spielstand und führt Ticks und Befehle aus.
 * - Ctx ist der Zugang eines Moduls zum Spielstand während eines Ticks oder
 *   Befehls (Zufall, IDs, Ereignisbus, Ledger, Benachrichtigungen, Jobs, Texte).
 * - Registry kennt alle Module und sammelt deren Effekte, Jobs, Bot-Aktionen
 *   und Grammatiken.
 */
import { GAME, LIMITS } from '../config/game';
import { effectiveFactors, type Factors } from '../config/settings';
import { TextGenerator, mergeGrammars, type Vars } from './content/textgen';
import { transfer, type TransferInput, type TransferResult } from './ledger';
import type { BotAction, BusEvent, CoreModule, EffectHandler, EffectMeta, EffectResult } from './module';
import { Rng, hash32 } from './rng';
import { processSubscriptions } from './subscriptions';
import { dayIndex, minuteOfDay } from './time';
import type { Bot, Company, DeepLink, GameState, GameTime, Notification, WorldEvent } from './types';
import { runBots } from './world/bots';

// ------------------------------------------------------------------ Registry
export class Registry {
  readonly modules: CoreModule[] = [];
  readonly effects: Record<string, EffectHandler> = {};
  readonly jobs: Record<string, (ctx: Ctx, payload: any) => void> = {};
  readonly botActions: BotAction[] = [];
  readonly text: TextGenerator;

  constructor(modules: CoreModule[]) {
    const ids = new Set<string>();
    for (const m of modules) {
      if (ids.has(m.id)) throw new Error(`Modul-ID doppelt: ${m.id}`);
      ids.add(m.id);
      this.modules.push(m);
      for (const [k, h] of Object.entries(m.effects ?? {})) {
        if (this.effects[k]) throw new Error(`Effekt doppelt: ${k}`);
        this.effects[k] = h;
      }
      for (const [k, h] of Object.entries(m.jobs ?? {})) {
        if (this.jobs[k]) throw new Error(`Job-Typ doppelt: ${k}`);
        this.jobs[k] = h;
      }
      this.botActions.push(...(m.botActions ?? []));
    }
    this.text = new TextGenerator(mergeGrammars(...modules.map((m) => m.grammar ?? {})));
  }

  module(id: string): CoreModule | undefined {
    return this.modules.find((m) => m.id === id);
  }
}

// ------------------------------------------------------------------ Ctx
export class Ctx {
  private rngCalls: Record<string, number> = {};
  readonly factors: Factors;

  constructor(
    readonly sim: Simulation,
    /** unterscheidet Tick-Kontexte von Befehls-Kontexten für den Zufall */
    private readonly salt: string,
  ) {
    this.factors = effectiveFactors(sim.state.settings);
  }

  get state(): GameState {
    return this.sim.state;
  }
  get now(): GameTime {
    return this.sim.state.now;
  }
  get registry(): Registry {
    return this.sim.registry;
  }
  get catchingUp(): boolean {
    return this.sim.catchingUp;
  }

  /** Deterministische Zufallsquelle für einen benannten Strom */
  rng(stream: string): Rng {
    const n = (this.rngCalls[stream] = (this.rngCalls[stream] ?? 0) + 1);
    return new Rng(hash32(this.state.world.seed, stream, this.now, this.salt, n));
  }

  nextId(prefix: string): string {
    const c = this.state.counters;
    c[prefix] = (c[prefix] ?? 0) + 1;
    return `${prefix}${c[prefix]}`;
  }

  emit(type: string, payload: unknown = {}): void {
    this.sim.enqueue({ type, payload, time: this.now });
  }

  transfer(input: Omit<TransferInput, 'time'>): TransferResult {
    const res = transfer(this.state, { ...input, time: this.now }, () => this.nextId('tx'));
    if (res.ok) this.emit('ledger.buchung', { txn: res.txn });
    return res;
  }

  /**
   * Benachrichtigung. `kind` erlaubt das Abschalten einzelner Arten
   * (Einstellung „<app>:<kind>“). `group` fasst gleichartige, ungelesene
   * Benachrichtigungen zusammen (z. B. „23 Personen gefällt dein Beitrag“):
   * dann wird die vorhandene aktualisiert statt eine neue angelegt.
   */
  notify(n: { app: string; title: string; body: string; link?: DeepLink; kind?: string; group?: string }): Notification | null {
    const st = this.state;
    if (st.settings.notifications[n.app] === false) return null;
    if (n.kind && st.settings.notifications[`${n.app}:${n.kind}`] === false) return null;
    if (n.group) {
      const i = st.notifications.findIndex((x) => x.group === n.group && !x.read);
      if (i >= 0) {
        const old = st.notifications[i];
        st.notifications.splice(i, 1);
        const upd: Notification = { ...old, ...n, time: this.now, count: (old.count ?? 1) + 1, quiet: this.catchingUp };
        st.notifications.unshift(upd);
        this.emit('benachrichtigung', { id: upd.id, update: true });
        return upd;
      }
    }
    const note: Notification = { id: this.nextId('n'), time: this.now, read: false, quiet: this.catchingUp, ...n };
    st.notifications.unshift(note);
    if (st.notifications.length > LIMITS.notifications) st.notifications.length = LIMITS.notifications;
    this.emit('benachrichtigung', { id: note.id });
    return note;
  }

  schedule(at: GameTime, type: string, payload: Record<string, unknown> = {}): string {
    if (!this.registry.jobs[type]) throw new Error(`Unbekannter Job-Typ ${type}`);
    const id = this.nextId('job');
    const jobs = this.state.jobs;
    // sortiert einfügen (stabil: gleiche Zeit → Einfügereihenfolge)
    let i = jobs.length;
    while (i > 0 && jobs[i - 1].at > at) i--;
    jobs.splice(i, 0, { id, at, type, payload });
    return id;
  }

  /** Weltereignis protokollieren und über den Bus verteilen */
  worldEvent(e: Omit<WorldEvent, 'id' | 'time'>): WorldEvent {
    const ev: WorldEvent = { id: this.nextId('we'), time: this.now, ...e };
    const list = this.state.events;
    list.push(ev);
    if (list.length > LIMITS.worldEvents) list.splice(0, list.length - LIMITS.worldEvents);
    this.emit('welt.ereignis', { event: ev });
    return ev;
  }

  text(symbol: string, vars: Vars = {}, tags: string[] = []): string {
    return this.registry.text.generate(symbol, {
      vars,
      tags,
      rng: this.rng('text:' + symbol),
      memory: this.state.textMemory,
    });
  }

  runEffect(type: string, params: Record<string, any>, meta: EffectMeta): EffectResult {
    const h = this.registry.effects[type];
    if (!h) return { ok: false, message: `Unbekannte Aktion (${type}).` };
    const result = h(this, params, meta);
    this.emit('aktion.ausgefuehrt', { type, params, meta, result });
    return result;
  }

  module<D>(id: string): D {
    const slot = this.state.modules[id];
    if (!slot) throw new Error(`Modul ${id} hat keine Daten`);
    return slot.data as D;
  }

  bot(id: string): Bot | undefined {
    return this.sim.botIndex().get(id);
  }

  company(id: string): Company | undefined {
    return this.state.world.companies.find((c) => c.id === id);
  }

  /** Bot-Gedächtnis: Erlebtes merken und Beziehung zum Spieler ändern */
  remember(botId: string, kind: string, text: string, relationDelta = 0): void {
    const bot = this.bot(botId);
    if (!bot) return;
    const m = bot.memory;
    m.recent.push({ t: this.now, kind, text });
    if (m.recent.length > LIMITS.botMemoryEntries) m.recent.splice(0, m.recent.length - LIMITS.botMemoryEntries);
    if (relationDelta) m.relation = Math.max(-100, Math.min(100, m.relation + relationDelta));
  }

  /** Tageszähler (z. B. Mails pro Tag) */
  daily(key: string): number {
    return this.state.daily[`${dayIndex(this.now)}|${key}`] ?? 0;
  }
  incDaily(key: string): void {
    const k = `${dayIndex(this.now)}|${key}`;
    this.state.daily[k] = (this.state.daily[k] ?? 0) + 1;
  }
}

// ------------------------------------------------------------------ Simulation
export type ChangeListener = () => void;

export class Simulation {
  catchingUp = false;
  /** Zähler, der sich bei jeder Änderung erhöht (UI-Abgleich) */
  version = 0;
  private queue: BusEvent[] = [];
  private flushing = false;
  private listeners = new Set<ChangeListener>();
  private busListeners = new Map<string, Set<(e: BusEvent) => void>>();
  private _botIndex: Map<string, Bot> | null = null;
  private _botIndexFor: Bot[] | null = null;

  constructor(
    public state: GameState,
    readonly registry: Registry,
  ) {}

  botIndex(): Map<string, Bot> {
    if (!this._botIndex || this._botIndexFor !== this.state.world.bots) {
      this._botIndex = new Map(this.state.world.bots.map((b) => [b.id, b]));
      this._botIndexFor = this.state.world.bots;
    }
    return this._botIndex;
  }

  ctx(kind: 'tick' | 'cmd' = 'cmd'): Ctx {
    if (kind === 'tick') return new Ctx(this, 't');
    return new Ctx(this, 'c' + (this.state.counters['_cmd'] = (this.state.counters['_cmd'] ?? 0) + 1));
  }

  // ---- Ereignisbus
  enqueue(e: BusEvent): void {
    this.queue.push(e);
  }

  /** UI-Abonnement auf Bus-Ereignisse ('*' = alle). Liefert Abmeldefunktion. */
  on(type: string, fn: (e: BusEvent) => void): () => void {
    let set = this.busListeners.get(type);
    if (!set) this.busListeners.set(type, (set = new Set()));
    set.add(fn);
    return () => set!.delete(fn);
  }

  private flush(): void {
    if (this.flushing || this.queue.length === 0) return;
    this.flushing = true;
    try {
      let guard = 0;
      const ctx = new Ctx(this, 'f' + (this.state.counters['_flush'] = (this.state.counters['_flush'] ?? 0) + 1));
      while (this.queue.length > 0) {
        if (guard++ > 10_000) throw new Error('Ereignis-Schleife: zu viele Folgeereignisse');
        const e = this.queue.shift()!;
        for (const m of this.registry.modules) {
          const h = m.on?.[e.type] ?? null;
          if (h) h(ctx, e);
          const all = m.on?.['*'];
          if (all) all(ctx, e);
        }
        this.busListeners.get(e.type)?.forEach((fn) => fn(e));
        this.busListeners.get('*')?.forEach((fn) => fn(e));
      }
    } finally {
      this.flushing = false;
    }
  }

  // ---- Änderungen an die UI melden
  subscribe(fn: ChangeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  changed(): void {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  // ---- Zeit
  /** Ein Simulationsschritt */
  tick(): void {
    const st = this.state;
    st.now += GAME.tickMinutes;
    const ctx = this.ctx('tick');
    // 1. fällige Jobs
    while (st.jobs.length > 0 && st.jobs[0].at <= st.now) {
      const job = st.jobs.shift()!;
      const h = this.registry.jobs[job.type];
      if (h) h(ctx, job.payload);
    }
    // 2. Abos
    processSubscriptions(ctx);
    // 3. Tageswechsel, Archivierung
    const mod = minuteOfDay(st.now);
    if (mod < GAME.tickMinutes) {
      for (const m of this.registry.modules) m.onDay?.(ctx);
      this.pruneDaily();
    }
    if (mod >= LIMITS.archiveMinuteOfDay && mod < LIMITS.archiveMinuteOfDay + GAME.tickMinutes) {
      for (const m of this.registry.modules) m.archive?.(ctx);
    }
    // 4. Module
    for (const m of this.registry.modules) m.onTick?.(ctx);
    // 5. Bots
    runBots(ctx);
    this.flush();
  }

  private pruneDaily(): void {
    const today = dayIndex(this.state.now);
    for (const k of Object.keys(this.state.daily)) {
      if (Number(k.split('|')[0]) < today - 1) delete this.state.daily[k];
    }
  }

  /** Simuliert n Spielminuten (ganzzahlig, unabhängig davon, wie sie aufgeteilt werden) */
  advance(minutes: number): number {
    const ticks = Math.floor(minutes / GAME.tickMinutes);
    for (let i = 0; i < ticks; i++) this.tick();
    if (ticks > 0) this.changed();
    return ticks;
  }

  /** Nachholen ohne Banner (Benachrichtigungen werden still gesammelt) */
  catchUp(minutes: number): number {
    this.catchingUp = true;
    try {
      return this.advance(minutes);
    } finally {
      this.catchingUp = false;
    }
  }

  // ---- Befehle aus der UI
  exec<R = any>(moduleId: string, command: string, payload: unknown = {}): R {
    const m = this.registry.module(moduleId);
    const h = m?.commands?.[command];
    if (!h) throw new Error(`Unbekannter Befehl ${moduleId}.${command}`);
    const result = h(this.ctx('cmd'), payload);
    this.flush();
    this.changed();
    return result as R;
  }

  /** Direkter Zugriff für kleine Änderungen ohne eigenen Befehl (z. B. Einstellungen) */
  mutate(fn: (ctx: Ctx) => void): void {
    fn(this.ctx('cmd'));
    this.flush();
    this.changed();
  }
}
