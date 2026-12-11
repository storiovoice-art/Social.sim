/**
 * Funkel – Trends und Archivierung.
 *
 * Trends entstehen aus Weltereignissen: aus allgemeinen Ereignissen (Sport,
 * Wetter, Feiertag, Skandal, Produktneuheit, Promi-Gerücht), die Funkel
 * selbst als Weltereignis erzeugt, und gelegentlich aus Weltereignissen der
 * Etappe 1. Bots greifen aktive Trends in ihren Beiträgen auf.
 */
import { FUNKEL } from '../../config/funkel';
import { TREND_TOPICS } from '../../content/de/funkel';
import { INTEREST_LABELS } from '../../content/de/names';
import type { BusEvent } from '../../core/module';
import type { Ctx } from '../../core/sim';
import { monthKey } from '../../core/time';
import { botVars } from '../../core/world/worldModule';
import { FUNKEL_ID, isPlayerAccount } from './accounts';
import type { FunkelData, Trend } from './types';

const fdata = (ctx: Ctx) => ctx.module<FunkelData>(FUNKEL_ID);

export function activeTrends(d: FunkelData, now: number): Trend[] {
  return d.trends.filter((t) => t.start <= now && t.end > now).sort((a, b) => b.posts - a.posts || b.start - a.start);
}

function hashtagify(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .slice(0, 30);
}

function addTrend(ctx: Ctx, d: FunkelData, t: Omit<Trend, 'id' | 'start' | 'end' | 'posts'>): Trend | null {
  if (d.trends.some((x) => x.tag === t.tag && x.end > ctx.now)) return null;
  const tr: Trend = { id: ctx.nextId('ft'), start: ctx.now, end: ctx.now + FUNKEL.trends.duration, posts: 0, ...t };
  d.trends.push(tr);
  // aktive begrenzen, alte Trends nur in kleiner Zahl behalten
  const active = d.trends.filter((x) => x.end > ctx.now);
  if (active.length > FUNKEL.trends.maxActive) {
    const oldest = active.sort((a, b) => a.start - b.start)[0];
    oldest.end = ctx.now;
  }
  if (d.trends.length > 60) d.trends.splice(0, d.trends.length - 60);
  ctx.emit('funkel.trend', { id: tr.id, tag: tr.tag });
  return tr;
}

/** Allgemeine Ereignisse erzeugen (Rate aus der Feed-Menge) */
export function trendTick(ctx: Ctx): void {
  const rng = ctx.rng('funkel.trend.tick');
  const lambda = (FUNKEL.trends.generalPerDay / 1440) * ctx.factors.feedActivity;
  if (!rng.chance(lambda)) return;
  const topic = rng.pick(TREND_TOPICS);
  const vars: Record<string, unknown> = {};
  const actors: string[] = [];
  if (topic.company) {
    const c = rng.pick(ctx.state.world.companies);
    vars.firma = { name: c.name };
    actors.push(c.id);
  }
  if (topic.bot) {
    const famous = ctx.state.world.bots.slice().sort((a, b) => b.fame - a.fame).slice(0, 12);
    const b = rng.pick(famous);
    vars.bot = botVars(b);
    actors.push(b.id);
  }
  if (!actors.length) {
    // Wer das Thema zuerst aufbringt: ein Bot mit passenden Interessen
    const fans = ctx.state.world.bots.filter((b) => b.interests.some((i) => topic.topics.includes(i)));
    actors.push(rng.pick(fans.length ? fans : ctx.state.world.bots).id);
  }
  const text = ctx.text(`trend.${topic.id}`, vars);
  ctx.worldEvent({ type: `allgemein_${topic.kind}`, tags: ['allgemein', topic.kind, `trend:${topic.id}`, ...topic.topics.map((t) => `i:${t}`)], actors, text, data: { trend: topic.id } });
}

/** Weltereignisse → Trends */
export function trendOn(ctx: Ctx, e: BusEvent): void {
  const ev = e.payload.event;
  if (!ev) return;
  const d = fdata(ctx);
  const topicId = ev.data?.trend as string | undefined;
  if (topicId) {
    const topic = TREND_TOPICS.find((t) => t.id === topicId);
    if (!topic) return;
    let tag = topic.tag;
    if (topic.company && ev.actors[0]) {
      const c = ctx.company(ev.actors[0]);
      if (c) tag = hashtagify(c.name.split(' ')[0]) + topic.tag;
    }
    addTrend(ctx, d, { tag, label: topic.label, topics: [...topic.topics], mood: topic.mood, kind: topic.kind, event: ev.id });
    return;
  }
  // Weltereignisse aus Etappe 1: gelegentlich ein Trend
  if (ev.type === 'nummer_oeffentlich' || ev.type.startsWith('funkel_')) return;
  const rng = ctx.rng('funkel.trend.welt');
  if (!rng.chance(FUNKEL.trends.fromWorldEvents)) return;
  const interest = (ev.tags as string[]).find((t) => t.startsWith('i:'))?.slice(2);
  const company = ev.actors.map((a: string) => ctx.company(a)).find(Boolean);
  let tag: string;
  let label: string;
  if (company && (ev.type === 'firma_kritik' || ev.type === 'firma_neu' || ev.type === 'firma_waechst')) {
    tag = hashtagify(company.name.split(' ')[0]) + (ev.type === 'firma_kritik' ? 'ärger' : 'news');
    label = company.name;
  } else if (interest) {
    tag = hashtagify(INTEREST_LABELS[interest] ?? interest) + (ev.type === 'veranstaltung' ? 'treff' : '');
    label = INTEREST_LABELS[interest] ?? interest;
  } else return;
  addTrend(ctx, d, { tag, label, topics: interest ? [interest] : [], mood: (ev.tags as string[]).includes('kritisch') ? 'negativ' : 'positiv', kind: 'welt', event: ev.id });
}

/**
 * Kommentare alter Bot-Beiträge kürzen: Es bleiben die ersten Kommentare
 * (ohne Antworten); der Zähler am Beitrag bleibt. Stränge mit Beteiligung
 * eines Spielerkontos und Spielerbeiträge bleiben vollständig.
 */
function trimComments(ctx: Ctx, d: FunkelData, keepRefs: Set<string>): void {
  const cutoff = ctx.now - FUNKEL.commentKeepDays * 1440;
  let total = 0;
  for (const k in d.comments) total += d.comments[k].length;
  for (const p of d.posts) {
    if (p.time >= cutoff && total <= FUNKEL.maxComments) break;
    const list = d.comments[p.id];
    if (!list || list.length <= FUNKEL.commentsKeptWhenOld || isPlayerAccount(d, p.author) || keepRefs.has(p.id)) continue;
    if (list.some((c) => isPlayerAccount(d, c.author))) continue;
    const kept = list.filter((c) => !c.parent && !c.deleted).slice(0, FUNKEL.commentsKeptWhenOld);
    total -= list.length - kept.length;
    d.comments[p.id] = kept;
  }
}

/**
 * Archivierung: Bot-Beiträge älter als FUNKEL.archiveAfterDays werden zu
 * Monatssummen je Konto zusammengefasst (Kommentare inklusive). Beiträge
 * der Spielerkonten, Anzeigen und Beiträge zu Spendenaufrufen bleiben.
 */
export function archivePosts(ctx: Ctx): void {
  const d = fdata(ctx);
  const limit = ctx.now - FUNKEL.archiveAfterDays * 1440;
  const keepRefs = new Set<string>();
  for (const p of d.posts) if (isPlayerAccount(d, p.author) && p.ref) keepRefs.add(p.ref);
  for (const a of d.activity) if (a.post) keepRefs.add(a.post);
  const activeAds = new Set(d.ads.filter((a) => a.end > ctx.now).map((a) => a.post));
  const liveDonations = new Set(d.donations.map((x) => x.id));
  const removable = (p: (typeof d.posts)[number]) => !isPlayerAccount(d, p.author) && !(p.donation && liveDonations.has(p.donation)) && !activeAds.has(p.id) && !keepRefs.has(p.id);
  let over = d.posts.length - FUNKEL.maxPosts;
  const keep: typeof d.posts = [];
  for (const p of d.posts) {
    const old = p.time < limit;
    if ((old || over > 0) && removable(p)) {
      over--;
      const month = monthKey(p.time);
      let e = d.archive.find((x) => x.month === month && x.account === p.author);
      if (!e) d.archive.push((e = { month, account: p.author, posts: 0, likes: 0, comments: 0 }));
      e.posts++;
      e.likes += p.likes;
      e.comments += p.comments;
      delete d.comments[p.id];
      continue;
    }
    keep.push(p);
  }
  if (keep.length !== d.posts.length) d.posts = keep;
  trimComments(ctx, d, keepRefs);
  // Spieler-Aktivitäten älter als ein Jahr fallen weg
  const actLimit = ctx.now - 365 * 1440;
  if (d.activity.length && d.activity[0].time < actLimit) d.activity = d.activity.filter((a) => a.time >= actLimit);
}
