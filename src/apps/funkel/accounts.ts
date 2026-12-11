/**
 * Funkel – Konten, Folgen, Sichtbarkeit (ohne UI).
 */
import { FUNKEL } from '../../config/funkel';
import { rngFor, type Rng } from '../../core/rng';
import { slugify } from '../../core/world/worldgen';
import type { Bot, GameState, WorldState } from '../../core/types';
import type { FAccount, FunkelData, Post } from './types';

export const FUNKEL_ID = 'funkel';

export const botAccountId = (botId: string) => `u:${botId}`;
export const companyAccountId = (companyId: string) => `u:${companyId}`;

export function funkelData(state: GameState): FunkelData {
  return state.modules[FUNKEL_ID].data as FunkelData;
}

export const HANDLE_RE = /^[a-z0-9_.]+$/;

/** Fehlermeldung für einen Handle oder null */
export function handleError(d: FunkelData, handle: string, selfId?: string): string | null {
  const h = handle.trim().toLowerCase();
  if (h.length < FUNKEL.handleMin) return `Mindestens ${FUNKEL.handleMin} Zeichen.`;
  if (h.length > FUNKEL.handleMax) return `Höchstens ${FUNKEL.handleMax} Zeichen.`;
  if (!HANDLE_RE.test(h)) return 'Nur Kleinbuchstaben, Ziffern, Punkt und Unterstrich.';
  if (/^[._]|[._]$/.test(h)) return 'Nicht mit Punkt oder Unterstrich beginnen oder enden.';
  if (handleTaken(d, h, selfId)) return 'Dieser Name ist schon vergeben.';
  return null;
}

export function handleTaken(d: FunkelData, handle: string, selfId?: string): boolean {
  const h = handle.toLowerCase();
  for (const a of Object.values(d.accounts)) if (a.handle === h && a.id !== selfId) return true;
  return false;
}

const handleIndex = new WeakMap<FunkelData['accounts'], Map<string, FAccount>>();

export function accountByHandle(d: FunkelData, handle: string): FAccount | undefined {
  const h = handle.toLowerCase().replace(/^@/, '');
  let idx = handleIndex.get(d.accounts);
  const hit = idx?.get(h);
  if (hit && hit.handle === h && d.accounts[hit.id] === hit) return hit;
  // Neu aufbauen (neues Konto, geänderter Handle) und erneut suchen
  idx = new Map(Object.values(d.accounts).map((a) => [a.handle, a]));
  handleIndex.set(d.accounts, idx);
  return idx.get(h);
}

export function playerAccounts(d: FunkelData): FAccount[] {
  return Object.values(d.accounts).filter((a) => a.owner === 'player' && a.kind !== 'firma');
}

export function isPlayerAccount(d: FunkelData, id: string): boolean {
  return d.accounts[id]?.owner === 'player';
}

function cleanHandle(base: string): string {
  return slugify(base).replace(/-/g, '.').replace(/[^a-z0-9_.]/g, '').slice(0, FUNKEL.handleMax).replace(/^[._]+|[._]+$/g, '');
}

/** Eindeutiger Handle aus einem Wunsch (hängt bei Bedarf Ziffern an) */
export function uniqueHandle(d: FunkelData, wish: string, rng: Rng): string {
  let base = cleanHandle(wish);
  if (base.length < FUNKEL.handleMin) base = (base + 'funkler').slice(0, FUNKEL.handleMax);
  if (!handleTaken(d, base)) return base;
  for (let i = 0; i < 50; i++) {
    const cand = `${base.slice(0, FUNKEL.handleMax - 3)}${rng.int(2, 999)}`;
    if (!handleTaken(d, cand)) return cand;
  }
  return `${base.slice(0, 12)}${Object.keys(d.accounts).length}`;
}

export function audienceFor(fame: number): number {
  return Math.round(FUNKEL.audienceBase + FUNKEL.audienceMax * Math.pow(Math.max(0, fame) / 100, FUNKEL.audienceExp));
}

function botHandleWish(bot: Bot, rng: Rng): string {
  const f = bot.firstName.toLowerCase();
  const l = bot.lastName.toLowerCase();
  return rng.pick([`${f}.${l}`, `${f}_${l}`, `${f}${l}`, `${f}.${l[0]}`, `${l}.${f}`, `${f}_${bot.interests[0]}`]);
}

const BIO_PARTS: Record<string, string> = {
  fussball: 'Fußball', kochen: 'Kochen', reisen: 'Reisen', gaming: 'Gaming', musik: 'Musik', mode: 'Mode', technik: 'Technik',
  politik: 'Politik', garten: 'Garten', kunst: 'Kunst', fitness: 'Fitness', buecher: 'Bücher', film: 'Filme', tiere: 'Tiere',
  finanzen: 'Finanzen', autos: 'Autos', wandern: 'Wandern', fotografie: 'Fotografie', kaffee: 'Kaffee', wissenschaft: 'Wissenschaft',
};

/** Legt Konten für alle Bots und Firmen an und knüpft den Folge-Graphen (deterministisch aus dem Welt-Seed) */
export function seedAccounts(d: FunkelData, world: WorldState, now: number): void {
  const rng = rngFor(world.seed, 'funkel', 'konten');
  for (const bot of world.bots) {
    const id = botAccountId(bot.id);
    const interests = bot.interests.map((i) => BIO_PARTS[i] ?? i).join(' · ');
    d.accounts[id] = {
      id,
      handle: uniqueHandle(d, botHandleWish(bot, rng), rng),
      name: `${bot.firstName} ${bot.lastName}`,
      bio: `${bot.job} · ${interests}`,
      kind: 'bot',
      owner: `bot:${bot.id}`,
      botId: bot.id,
      private: bot.fame < 20 && rng.chance(FUNKEL.botPrivateShare),
      createdAt: now - rng.int(30, 2000) * 1440,
      verified: true,
      audience: audienceFor(bot.fame),
    };
  }
  for (const c of world.companies) {
    const id = companyAccountId(c.id);
    d.accounts[id] = {
      id,
      handle: uniqueHandle(d, c.name, rng),
      name: c.name,
      bio: `Offizielles Konto von ${c.name}`,
      kind: 'firma',
      owner: `company:${c.id}`,
      companyId: c.id,
      private: false,
      createdAt: now - rng.int(100, 3000) * 1440,
      verified: true,
      audience: Math.round(audienceFor(c.reputation * (c.size === 'gross' ? 0.9 : c.size === 'mittel' ? 0.6 : 0.4))),
      firm: { ownerId: `company:${c.id}`, managerRole: null, approvalMode: 'selbststaendig' },
    };
  }
  // Folge-Graph
  const bots = world.bots;
  const fameW = bots.map((b) => 1 + b.fame / 8);
  for (const bot of bots) {
    const me = botAccountId(bot.id);
    const set = new Set<string>();
    for (const o of [...bot.relations.friends, ...bot.relations.family, ...bot.relations.colleagues]) set.add(botAccountId(o));
    let guard = 0;
    const extra = Math.round(FUNKEL.botFollowsExtra * (0.4 + bot.personality.activity));
    while (set.size < extra + bot.relations.friends.length && guard++ < 200) {
      const other = bots[rng.weightedIndex(fameW)];
      if (other.id === bot.id) continue;
      const shared = other.interests.some((i) => bot.interests.includes(i));
      if (shared || rng.chance(0.35)) set.add(botAccountId(other.id));
    }
    if (bot.companyId) set.add(companyAccountId(bot.companyId));
    set.add(companyAccountId(rng.pick(world.companies).id));
    set.delete(me);
    d.following[me] = [...set];
  }
}

export function follows(d: FunkelData, from: string, to: string): boolean {
  return d.following[from]?.includes(to) ?? false;
}

// Rückwärtsindex (wer folgt wem) – wird bei Änderungen über die Funktionen hier verworfen
const reverse = new WeakMap<FunkelData['following'], { total: number; map: Map<string, string[]> }>();

function followTotal(f: FunkelData['following']): number {
  let n = 0;
  for (const k in f) n += f[k].length;
  return n;
}

/** Nach Änderungen am Folgen-Graphen aufrufen */
export function followChanged(d: FunkelData): void {
  reverse.delete(d.following);
}

export function followersOf(d: FunkelData, id: string): string[] {
  const total = followTotal(d.following);
  let c = reverse.get(d.following);
  if (!c || c.total !== total) {
    const map = new Map<string, string[]>();
    for (const from in d.following) for (const to of d.following[from]) {
      const l = map.get(to);
      if (l) l.push(from);
      else map.set(to, [from]);
    }
    c = { total, map };
    reverse.set(d.following, c);
  }
  return c.map.get(id) ?? [];
}

/** Followerzahl = echte Follower in der Welt + Publikum */
export function followerCount(d: FunkelData, id: string): number {
  return followersOf(d, id).length + (d.accounts[id]?.audience ?? 0);
}

export function followingCount(d: FunkelData, id: string): number {
  return d.following[id]?.length ?? 0;
}

export function isBlocked(d: FunkelData, a: string, b: string): boolean {
  return (d.blocked[a]?.includes(b) ?? false) || (d.blocked[b]?.includes(a) ?? false);
}

export function isMuted(d: FunkelData, viewer: string, author: string): boolean {
  return d.muted[viewer]?.includes(author) ?? false;
}

/** Darf `viewer` Beiträge von `author` sehen? */
export function canSeeAccount(d: FunkelData, viewer: string | null, author: string): boolean {
  if (viewer && isBlocked(d, viewer, author)) return false;
  const acc = d.accounts[author];
  if (!acc) return false;
  if (!acc.private) return true;
  if (!viewer) return false;
  return viewer === author || follows(d, viewer, author);
}

export function canSeePost(d: FunkelData, viewer: string | null, post: Post): boolean {
  return canSeeAccount(d, viewer, post.author);
}

/** Folgen (oder Anfrage bei privatem Ziel). Liefert 'folgt' | 'angefragt' | Fehlertext */
export function followRaw(d: FunkelData, from: string, to: string, now: number): 'folgt' | 'angefragt' | 'fehler' {
  if (from === to || !d.accounts[to] || isBlocked(d, from, to)) return 'fehler';
  if (follows(d, from, to)) return 'folgt';
  if (d.accounts[to].private) {
    if (!d.requests.some((r) => r.from === from && r.to === to)) d.requests.push({ from, to, time: now });
    return 'angefragt';
  }
  (d.following[from] ??= []).push(to);
  followChanged(d);
  return 'folgt';
}

export function unfollowRaw(d: FunkelData, from: string, to: string): void {
  const list = d.following[from];
  if (list) d.following[from] = list.filter((x) => x !== to);
  followChanged(d);
  d.requests = d.requests.filter((r) => !(r.from === from && r.to === to));
}

export function acceptRequestRaw(d: FunkelData, from: string, to: string): boolean {
  const i = d.requests.findIndex((r) => r.from === from && r.to === to);
  if (i < 0) return false;
  d.requests.splice(i, 1);
  if (!follows(d, from, to)) (d.following[from] ??= []).push(to);
  followChanged(d);
  return true;
}

export function blockRaw(d: FunkelData, by: string, target: string): void {
  const list = (d.blocked[by] ??= []);
  if (!list.includes(target)) list.push(target);
  unfollowRaw(d, by, target);
  unfollowRaw(d, target, by);
}

export function unblockRaw(d: FunkelData, by: string, target: string): void {
  d.blocked[by] = (d.blocked[by] ?? []).filter((x) => x !== target);
}

export function setMuteRaw(d: FunkelData, by: string, target: string, on: boolean): void {
  const list = (d.muted[by] ??= []).filter((x) => x !== target);
  if (on) list.push(target);
  d.muted[by] = list;
}

/** Gemeinsame Bekannte: Konten, denen `viewer` folgt und die `other` folgen */
export function mutuals(d: FunkelData, viewer: string, other: string): string[] {
  const mine = new Set(d.following[viewer] ?? []);
  return followersOf(d, other).filter((f) => mine.has(f));
}

export { rngFor };
