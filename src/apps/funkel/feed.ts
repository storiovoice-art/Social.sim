/**
 * Funkel – Feed („Für dich“, „Folge ich“), Profile, Hashtags und Suche.
 * Reine Funktionen über dem Spielstand (keine Änderungen).
 */
import { FUNKEL, INTEREST_MOTIFS } from '../../config/funkel';
import type { GameState } from '../../core/types';
import { canSeePost, isMuted, isPlayerAccount } from './accounts';
import { postById } from './posts';
import type { Ad, FAccount, FunkelData, Post } from './types';

export type FeedItem = { kind: 'post'; id: string } | { kind: 'ad'; id: string; post: string };

/** Followerzahl aller Konten auf einmal (für Bewertungen) */
export function followerCounts(d: FunkelData): Map<string, number> {
  const m = new Map<string, number>();
  for (const list of Object.values(d.following)) for (const id of list) m.set(id, (m.get(id) ?? 0) + 1);
  for (const a of Object.values(d.accounts)) m.set(a.id, (m.get(a.id) ?? 0) + a.audience);
  return m;
}

/** Interessenprofil eines Spielerkontos: Motive/Interessen aus eigenen und gemochten Beiträgen, sonst aus dem Umfeld */
export function interestProfile(state: GameState, d: FunkelData, viewer: string): Map<string, number> {
  const w = new Map<string, number>();
  const add = (k: string | undefined, v: number) => {
    if (k) w.set(k, (w.get(k) ?? 0) + v);
  };
  let seen = 0;
  for (let i = d.posts.length - 1; i >= 0 && seen < 400; i--) {
    const p = d.posts[i];
    const own = p.author === viewer;
    const liked = !own && p.likedBy.includes(viewer);
    if (!own && !liked) continue;
    seen++;
    for (const m of p.motifs) add(m, own ? 2 : 1);
    add(p.topic, own ? 2 : 1);
  }
  if (w.size === 0) {
    // Start: Interessen der Kontakte aus Etappe 1
    for (const c of state.player.contacts) {
      const b = state.world.bots.find((x) => x.id === c.botId);
      for (const i of b?.interests ?? []) {
        add(i, 1);
        for (const m of INTEREST_MOTIFS[i] ?? []) add(m, 0.5);
      }
    }
  }
  const max = Math.max(1, ...w.values());
  for (const [k, v] of w) w.set(k, v / max);
  return w;
}

function relationTo(state: GameState, acc: FAccount | undefined): number {
  if (!acc?.botId) return 0;
  const bot = state.world.bots.find((b) => b.id === acc.botId);
  const contact = state.player.contacts.some((c) => c.botId === acc.botId);
  return Math.max(0, (bot?.memory.relation ?? 0) / 100) + (contact ? 0.5 : 0);
}

/** Bewertung eines Beitrags für „Für dich“ */
export function scorePost(state: GameState, d: FunkelData, viewer: string, p: Post, ctx: { interests: Map<string, number>; followers: Map<string, number>; follow: Set<string>; trendTags: Set<string> }): number {
  const F = FUNKEL.feed;
  const age = Math.max(0, state.now - p.time);
  const recency = Math.pow(0.5, age / F.halfLife);
  let interest = 0;
  for (const m of p.motifs) interest = Math.max(interest, ctx.interests.get(m) ?? 0);
  if (p.topic) interest = Math.max(interest, ctx.interests.get(p.topic) ?? 0);
  const acc = d.accounts[p.author];
  const rel = relationTo(state, acc);
  const follow = ctx.follow.has(p.author) ? 1 : 0;
  const fame = Math.log10((ctx.followers.get(p.author) ?? 0) + 1) / 6;
  const eng = Math.log10(p.likes + p.comments * 3 + p.reposts * 2 + 1) / 4;
  const trend = p.tags.some((t) => ctx.trendTags.has(t)) ? 1 : 0;
  return recency * (1 + F.weightInterest * interest + F.weightRelation * rel + F.weightFollow * follow + F.weightFame * fame + F.weightEngagement * eng + F.weightTrend * trend);
}

export function activeAds(d: FunkelData, now: number): Ad[] {
  return d.ads.filter((a) => a.start <= now && a.end > now && a.spent < a.budget && postById(d, a.post));
}

/** „Für dich“: Auswahl nach Interessen, Beziehung, Aktualität und Weltaktivität; mit Anzeigen (außer Pro) */
export function buildForYou(state: GameState, d: FunkelData, viewer: string, opts: { ads: boolean }): FeedItem[] {
  const interests = interestProfile(state, d, viewer);
  const followers = followerCounts(d);
  const follow = new Set(d.following[viewer] ?? []);
  const trendTags = new Set(d.trends.filter((t) => t.end > state.now).map((t) => t.tag));
  const scored: { id: string; s: number; author: string }[] = [];
  let looked = 0;
  for (let i = d.posts.length - 1; i >= 0 && looked < FUNKEL.feed.candidates; i--) {
    const p = d.posts[i];
    if (p.time > state.now) continue;
    looked++;
    if (p.ad || p.author === viewer || isPlayerAccount(d, p.author)) continue;
    if (isMuted(d, viewer, p.author) || !canSeePost(d, viewer, p)) continue;
    if (p.kind === 'weiterposten' && !postById(d, p.ref)) continue;
    scored.push({ id: p.id, s: scorePost(state, d, viewer, p, { interests, followers, follow, trendTags }), author: p.author });
  }
  scored.sort((a, b) => b.s - a.s || (a.id < b.id ? 1 : -1));
  // Vielfalt: derselbe Autor nicht direkt hintereinander
  const out: FeedItem[] = [];
  const rest = scored.slice(0, FUNKEL.feed.length);
  let lastAuthor = '';
  while (rest.length) {
    let idx = rest.findIndex((x) => x.author !== lastAuthor);
    if (idx < 0) idx = 0;
    const [x] = rest.splice(idx, 1);
    out.push({ kind: 'post', id: x.id });
    lastAuthor = x.author;
  }
  if (!opts.ads) return out;
  const ads = activeAds(d, state.now);
  if (ads.length === 0) return out;
  // passende Anzeigen zuerst
  const fit = (a: Ad) => (a.target.interests.length === 0 ? 0.5 : Math.max(0, ...a.target.interests.map((t) => interests.get(t) ?? 0)));
  const ordered = ads.slice().sort((a, b) => fit(b) - fit(a) || (a.id < b.id ? -1 : 1));
  const withAds: FeedItem[] = [];
  let n = 0;
  out.forEach((item, i) => {
    withAds.push(item);
    if ((i + 1) % FUNKEL.feed.adEvery === 0) {
      const ad = ordered[n++ % ordered.length];
      withAds.push({ kind: 'ad', id: ad.id, post: ad.post });
    }
  });
  return withAds;
}

/** „Folge ich“: zeitlich sortiert (eigene Beiträge eingeschlossen) */
export function buildFollowing(state: GameState, d: FunkelData, viewer: string): FeedItem[] {
  const follow = new Set(d.following[viewer] ?? []);
  follow.add(viewer);
  const out: FeedItem[] = [];
  for (let i = d.posts.length - 1; i >= 0 && out.length < FUNKEL.feed.length * 2; i--) {
    const p = d.posts[i];
    if (p.time > state.now || p.ad) continue;
    if (!follow.has(p.author) || isMuted(d, viewer, p.author) || !canSeePost(d, viewer, p)) continue;
    out.push({ kind: 'post', id: p.id });
  }
  return out;
}

/** Beiträge eines Profils (neueste zuerst), sofern sichtbar */
export function profilePosts(d: FunkelData, viewer: string | null, account: string): Post[] {
  const out: Post[] = [];
  for (let i = d.posts.length - 1; i >= 0; i--) {
    const p = d.posts[i];
    if (p.author !== account || p.ad) continue;
    if (!canSeePost(d, viewer, p)) return [];
    out.push(p);
  }
  return out;
}

export function hashtagPosts(d: FunkelData, viewer: string | null, tag: string, limit = 400): Post[] {
  const t = tag.toLowerCase().replace(/^#/, '');
  const out: Post[] = [];
  for (let i = d.posts.length - 1; i >= 0 && out.length < limit; i--) {
    const p = d.posts[i];
    if (p.tags.includes(t) && !p.ad && canSeePost(d, viewer, p) && !(viewer && isMuted(d, viewer, p.author))) out.push(p);
  }
  return out;
}

export interface SearchResult {
  accounts: FAccount[];
  tags: { tag: string; count: number }[];
  posts: Post[];
}

export function search(d: FunkelData, viewer: string | null, query: string): SearchResult {
  const q = query.trim().toLowerCase().replace(/^[@#]/, '');
  const res: SearchResult = { accounts: [], tags: [], posts: [] };
  if (q.length < 2) return res;
  const followers = followerCounts(d);
  res.accounts = Object.values(d.accounts)
    .filter((a) => a.handle.includes(q) || a.name.toLowerCase().includes(q))
    .filter((a) => !viewer || !d.blocked[viewer]?.includes(a.id))
    .sort((a, b) => (followers.get(b.id) ?? 0) - (followers.get(a.id) ?? 0))
    .slice(0, 30);
  const tagCount = new Map<string, number>();
  for (let i = d.posts.length - 1; i >= 0 && res.posts.length < 60; i--) {
    const p = d.posts[i];
    if (p.ad || !canSeePost(d, viewer, p)) continue;
    for (const t of p.tags) if (t.includes(q)) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
    if (p.text.toLowerCase().includes(q) || (p.title ?? '').toLowerCase().includes(q)) res.posts.push(p);
  }
  res.tags = [...tagCount.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count).slice(0, 20);
  return res;
}

/** Häufigste Hashtags der letzten Zeit (für Entdecken) */
export function topTags(d: FunkelData, now: number, hours = 48, limit = 12): { tag: string; count: number }[] {
  const since = now - hours * 60;
  const m = new Map<string, number>();
  for (let i = d.posts.length - 1; i >= 0; i--) {
    const p = d.posts[i];
    if (p.time < since) break;
    if (p.ad) continue;
    for (const t of p.tags) m.set(t, (m.get(t) ?? 0) + 1);
  }
  return [...m.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || (a.tag < b.tag ? -1 : 1)).slice(0, limit);
}

/** Neue Beiträge in einem Feed seit einem Stand (für die „Neue Beiträge“-Pille) */
export function newerCount(d: FunkelData, viewer: string, since: number, tab: 'fuerdich' | 'folgeich'): number {
  const follow = new Set(d.following[viewer] ?? []);
  let n = 0;
  for (let i = d.posts.length - 1; i >= 0; i--) {
    const p = d.posts[i];
    if (p.time <= since) break;
    if (p.ad || p.author === viewer) continue;
    if (tab === 'folgeich' && !follow.has(p.author)) continue;
    if (!canSeePost(d, viewer, p) || isMuted(d, viewer, p.author)) continue;
    n++;
  }
  return n;
}
