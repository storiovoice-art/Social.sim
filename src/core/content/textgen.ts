/**
 * Text-Generator: Vorlagen (Grammatiken) mit Variablen, Tags, Varianten und
 * Wiederholungsschutz.
 *
 * Syntax in Vorlagen:
 *   [symbol]       → wird durch eine Variante des Symbols ersetzt (rekursiv)
 *   {pfad.zur.var} → wird durch den Wert aus `vars` ersetzt
 *
 * Varianten können Tags verlangen (`tags`: alle müssen aktiv sein) oder
 * ausschließen (`not`: keiner darf aktiv sein) und ein Gewicht haben (`w`).
 * Unbefüllte Variablen sind ein Fehler (lieber laut scheitern als
 * „{name}“ im Spiel anzeigen).
 */
import type { Rng } from '../rng';

export type Variant = string | { t: string; tags?: string[]; not?: string[]; w?: number };
export type Grammar = Record<string, Variant[]>;
export type Vars = Record<string, unknown>;

export interface GenerateOptions {
  vars?: Vars;
  tags?: string[];
  rng: Rng;
  /** Gedächtnis für den Wiederholungsschutz (wird verändert) */
  memory?: Record<string, string[]>;
}

/** Wie viele zuletzt genutzte Varianten je Symbol gemieden werden */
export const TEXT_MEMORY_SIZE = 6;
const MAX_DEPTH = 12;

const SYMBOL_RE = /\[([a-zA-Z0-9_.-]+)\]/g;
const VAR_RE = /\{([a-zA-Z0-9_.]+)\}/g;

export class TextGenError extends Error {}

function norm(v: Variant): { t: string; tags: string[]; not: string[]; w: number } {
  if (typeof v === 'string') return { t: v, tags: [], not: [], w: 1 };
  return { t: v.t, tags: v.tags ?? [], not: v.not ?? [], w: v.w ?? 1 };
}

export function lookupVar(vars: Vars, path: string): unknown {
  let cur: unknown = vars;
  for (const key of path.split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export class TextGenerator {
  constructor(private grammar: Grammar) {}

  has(symbol: string): boolean {
    return symbol in this.grammar;
  }

  symbols(): string[] {
    return Object.keys(this.grammar);
  }

  generate(symbol: string, opts: GenerateOptions): string {
    const text = this.expand(`[${symbol}]`, opts, 0);
    return text.replace(/[ \t]+/g, ' ').replace(/ ([,.!?])/g, '$1').trim();
  }

  private choose(symbol: string, opts: GenerateOptions): string {
    const variants = this.grammar[symbol];
    if (!variants) throw new TextGenError(`Unbekanntes Symbol [${symbol}]`);
    const active = new Set(opts.tags ?? []);
    const candidates: { idx: number; v: ReturnType<typeof norm> }[] = [];
    variants.forEach((raw, idx) => {
      const v = norm(raw);
      if (v.tags.every((t) => active.has(t)) && !v.not.some((t) => active.has(t))) candidates.push({ idx, v });
    });
    if (candidates.length === 0) throw new TextGenError(`Keine passende Variante für [${symbol}] mit Tags ${[...active].join(',')}`);
    // Spezifischere Varianten (mehr passende Tags) bekommen mehr Gewicht
    const weightOf = (c: (typeof candidates)[number]) => c.v.w * (1 + c.v.tags.length);
    let pool = candidates;
    const mem = opts.memory;
    if (mem && candidates.length > 1) {
      const recent = mem[symbol] ?? [];
      const fresh = candidates.filter((c) => !recent.includes(String(c.idx)));
      if (fresh.length > 0) pool = fresh;
    }
    const i = opts.rng.weightedIndex(pool.map(weightOf));
    const chosen = pool[Math.max(0, i)];
    if (mem && candidates.length > 1) {
      const size = Math.min(TEXT_MEMORY_SIZE, candidates.length - 1);
      const recent = (mem[symbol] ?? []).filter((x) => x !== String(chosen.idx));
      recent.push(String(chosen.idx));
      while (recent.length > size) recent.shift();
      mem[symbol] = recent;
    }
    return chosen.v.t;
  }

  private expand(template: string, opts: GenerateOptions, depth: number): string {
    if (depth > MAX_DEPTH) throw new TextGenError('Vorlage zu tief verschachtelt');
    let out = template.replace(SYMBOL_RE, (_m, sym: string) => this.expand(this.choose(sym, opts), opts, depth + 1));
    out = out.replace(VAR_RE, (_m, path: string) => {
      const val = lookupVar(opts.vars ?? {}, path);
      if (val === undefined || val === null || val === '') throw new TextGenError(`Unbefüllte Variable {${path}}`);
      return String(val);
    });
    return out;
  }
}

/** Prüft, ob alle referenzierten Symbole existieren. Liefert Fehlerliste. */
export function validateGrammar(grammar: Grammar): string[] {
  const errors: string[] = [];
  for (const [sym, variants] of Object.entries(grammar)) {
    if (!Array.isArray(variants) || variants.length === 0) errors.push(`[${sym}] hat keine Varianten`);
    for (const raw of variants) {
      const t = typeof raw === 'string' ? raw : raw.t;
      for (const m of t.matchAll(SYMBOL_RE)) if (!(m[1] in grammar)) errors.push(`[${sym}] verweist auf unbekanntes [${m[1]}]`);
      const opens = (t.match(/[[{]/g) ?? []).length;
      const closes = (t.match(/[\]}]/g) ?? []).length;
      if (opens !== closes) errors.push(`[${sym}] hat unausgeglichene Klammern: ${t}`);
    }
  }
  return errors;
}

/** Fügt mehrere Grammatiken zusammen (spätere überschreiben nicht, sondern ergänzen Varianten) */
export function mergeGrammars(...grammars: Grammar[]): Grammar {
  const out: Grammar = {};
  for (const g of grammars) for (const [k, v] of Object.entries(g)) out[k] = [...(out[k] ?? []), ...v];
  return out;
}
