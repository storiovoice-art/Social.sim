/**
 * Funkel – Bekanntheit und Reichweite. Liefert dem Reichweiten-Dienst des
 * Kerns (core/reach.ts) Follower, Engagement-Rate, Hauptthemen und
 * Bekanntheit. Block 3 ergänzt Wachstum und Meilensteine.
 */
import { FUNKEL } from '../../config/funkel';
import type { ReachInfo } from '../../core/reach';
import type { Ctx } from '../../core/sim';
import type { GameState } from '../../core/types';
import { followerCount, playerAccounts } from './accounts';
import type { FunkelData } from './types';

export function fameFromFollowers(f: number): number {
  return Math.min(100, Math.round((100 * Math.log10(f + 1)) / Math.log10(FUNKEL.fame.fameFull + 1) * 10) / 10);
}

/** Reichweite eines Kontos */
export function reachFor(state: GameState, d: FunkelData, id: string): ReachInfo | null {
  const acc = d.accounts[id];
  if (!acc) return null;
  const followers = followerCount(d, id);
  const since = state.now - 14 * 1440;
  let posts = 0;
  let reactions = 0;
  const topicCount: Record<string, number> = {};
  for (let i = d.posts.length - 1; i >= 0; i--) {
    const p = d.posts[i];
    if (p.time < since) break;
    if (p.author !== id) continue;
    posts++;
    reactions += p.likes + p.comments * 3 + p.reposts * 2;
    for (const m of p.motifs) topicCount[m] = (topicCount[m] ?? 0) + 1;
    if (p.topic) topicCount[p.topic] = (topicCount[p.topic] ?? 0) + 1;
  }
  const engagementRate = posts > 0 && followers > 0 ? Math.min(1, reactions / posts / followers) : 0;
  const topics = Object.entries(topicCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);
  return { subject: id, followers, engagementRate: Math.round(engagementRate * 10000) / 10000, topics, fame: fameFromFollowers(followers) };
}

/** Reichweite aller Spielerkonten zusammen */
export function playerReach(state: GameState, d: FunkelData): ReachInfo | null {
  const accs = playerAccounts(d);
  if (accs.length === 0) return null;
  const parts = accs.map((a) => reachFor(state, d, a.id)!);
  const followers = parts.reduce((s, r) => s + r.followers, 0);
  const topics: string[] = [];
  for (const r of parts) for (const t of r.topics) if (!topics.includes(t)) topics.push(t);
  return {
    subject: 'player',
    followers,
    engagementRate: Math.max(...parts.map((r) => r.engagementRate)),
    topics: topics.slice(0, 5),
    fame: fameFromFollowers(followers),
  };
}

export function fameOnDay(_ctx: Ctx): void {}
