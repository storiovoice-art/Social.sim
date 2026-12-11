/**
 * Funkel – Bekanntheit und Reichweite. Liefert dem Reichweiten-Dienst des
 * Kerns (core/reach.ts) Follower, Engagement-Rate, Hauptthemen und
 * Bekanntheit. Block 3 ergänzt Wachstum und Meilensteine.
 */
import { FUNKEL } from '../../config/funkel';
import type { ReachInfo } from '../../core/reach';
import type { Ctx } from '../../core/sim';
import { dayIndex } from '../../core/time';
import type { GameState } from '../../core/types';
import { deliverMail } from '../postfach/core';
import { botAccountId, followerCount, followersOf, FUNKEL_ID, playerAccounts } from './accounts';
import { addActivity } from './activity';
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

/**
 * Meilensteine (100, 1.000, 10.000 …): Aktivität + Benachrichtigung,
 * Glückwunsch-Mail, Weltereignis und Glückwünsche von Bots – je Konto und
 * Stufe genau einmal.
 */
export function checkMilestones(ctx: Ctx, d: FunkelData, accountId: string): void {
  const acc = d.accounts[accountId];
  if (!acc || acc.owner !== 'player' || !acc.verified) return;
  const f = followerCount(d, accountId);
  const reached = (d.milestones[accountId] ??= []);
  for (const m of FUNKEL.fame.milestones) {
    if (f < m || reached.includes(m)) continue;
    reached.push(m);
    const zahl = m.toLocaleString('de-DE');
    addActivity(ctx, d, { account: accountId, type: 'meilenstein', value: m });
    deliverMail(ctx, {
      kind: 'funkel-meilenstein',
      fromName: FUNKEL.appName,
      fromAddress: FUNKEL.mailFrom,
      subject: `Glückwunsch: ${zahl} Follower für @${acc.handle}!`,
      body:
        `Hallo ${acc.name},\n\ndein Konto @${acc.handle} hat gerade ${zahl} Follower erreicht. ` +
        `Das schaffen nicht viele – herzlichen Glückwunsch!\n\nMach weiter so: Regelmäßige Beiträge mit Motiven, ` +
        `die deine Follower mögen, bringen die meiste Aufmerksamkeit.\n\nDein ${FUNKEL.appName}-Team`,
    });
    ctx.worldEvent({
      type: 'funkel_meilenstein',
      tags: ['funkel', 'meilenstein', 'spieler'],
      actors: ['player'],
      text: `@${acc.handle} hat auf ${FUNKEL.appName} ${zahl} Follower erreicht.`,
      data: { account: accountId, value: m },
    });
    // Ein paar Follower (bevorzugt Kontakte) gratulieren öffentlich
    const rng = ctx.rng('funkel.meilenstein');
    const contacts = new Set(ctx.state.player.contacts.map((c) => c.botId));
    const fans = followersOf(d, accountId)
      .map((id) => d.accounts[id]?.botId)
      .filter((b): b is string => !!b);
    const pool = [...fans.filter((b) => contacts.has(b)), ...rng.sample(fans, 6)];
    const seen = new Set<string>();
    for (const b of pool) {
      if (seen.size >= 3) break;
      if (seen.has(b) || !d.accounts[botAccountId(b)]) continue;
      seen.add(b);
      ctx.schedule(ctx.now + rng.int(15, 240), 'funkel.glueckwunsch', { bot: b, account: accountId, value: m });
    }
    ctx.emit('funkel.meilenstein', { account: accountId, value: m });
  }
}

/**
 * Tägliches Wachstum der stillen Follower: Engagement der letzten Beiträge,
 * Regelmäßigkeit, Zufall und Ereignisse (Trends) lassen sie wachsen; wer
 * nichts postet, verliert langsam Follower.
 */
export function fameOnDay(ctx: Ctx): void {
  const d = ctx.module<FunkelData>(FUNKEL_ID);
  const F = FUNKEL.fame;
  const rng = ctx.rng('funkel.bekanntheit');
  const today = dayIndex(ctx.now);
  for (const acc of playerAccounts(d)) {
    if (!acc.verified || acc.kind === 'firma') continue;
    const followers = Math.max(1, followerCount(d, acc.id));
    const days = new Set<number>();
    let engagement = 0;
    let recent = 0;
    let trend = 0;
    for (let i = d.posts.length - 1; i >= 0; i--) {
      const p = d.posts[i];
      if (p.time < ctx.now - 7 * 1440) break;
      if (p.author !== acc.id) continue;
      days.add(dayIndex(p.time));
      if (dayIndex(p.time) >= today - 1) {
        recent++;
        engagement += p.likes + p.comments * 3 + p.reposts * 5;
        if (p.topic || p.tags.some((t) => d.trends.some((tr) => tr.tag === t))) trend++;
      }
    }
    const perFollower = recent ? engagement / followers : 0;
    let rate = -F.dailyDecay * (days.size === 0 ? 2 : 1);
    rate += Math.min(0.08, perFollower * F.growthPerEngagement);
    if (days.size >= 3) rate += F.regularityBonus;
    rate += F.noise * (rng.next() * 2 - 1);
    // Neue stille Follower durch Reichweite einzelner Beiträge (auch für kleine Konten)
    const fresh = Math.round(engagement * 0.04 * (1 + trend * 0.5) * ctx.factors.feedActivity);
    const next = Math.max(0, Math.round(acc.audience * (1 + rate)) + fresh);
    acc.audience = Math.min(F.fameFull, next);
    checkMilestones(ctx, d, acc.id);
  }
  const reach = playerReach(ctx.state, d);
  if (reach) ctx.state.player.fame = reach.fame;
}
