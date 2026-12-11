/**
 * Funkel – Bot-Verhalten.
 *
 * Bots posten nach Interessen, Persönlichkeit, Tageszeit und Weltaktivität,
 * greifen aktive Trends auf und erwähnen den Spieler, wenn sie ihm kürzlich
 * Geld überwiesen oder eine Mail geschrieben haben. Auf Beiträge reagieren sie
 * zeitversetzt über geplante Jobs: Fans liken und loben, Kritiker
 * widersprechen (je nach Bot-Regler), stille Follower liken nur, Neugierige
 * fragen nach. In Kommentarsträngen antworten Bots einander und beziehen sich
 * dabei auf frühere Kommentare.
 *
 * Eigenes Zeitbudget: höchstens FUNKEL.bots.maxActionsPerTick Kommentare/
 * Reaktionen pro Tick; was darüber hinausgeht, wird verschoben.
 */
import { FUNKEL, INTEREST_MOTIFS, MOTIFS, type MotifId } from '../../config/funkel';
import { BOTS } from '../../config/world';
import type { BusEvent } from '../../core/module';
import type { Rng } from '../../core/rng';
import { hash32 } from '../../core/rng';
import type { Ctx } from '../../core/sim';
import { hourOf } from '../../core/time';
import type { Bot } from '../../core/types';
import { isAwake } from '../../core/world/bots';
import { botAccountId, canSeePost, followerCount, follows, followRaw, FUNKEL_ID, isBlocked, isPlayerAccount, unfollowRaw } from './accounts';
import { addActivity } from './activity';
import { detectMood } from './mood';
import { commentsOf, createComment, createPost, postById } from './posts';
import { activeTrends } from './trends';
import type { Comment, FAccount, FunkelData, Mood, Post } from './types';

const B = FUNKEL.bots;
const fdata = (ctx: Ctx) => ctx.module<FunkelData>(FUNKEL_ID);

export type Tone = 'freundlich' | 'neutral' | 'kritisch' | 'witzig' | 'frage' | 'thema';
export type ReactionType = 'fan' | 'kritiker' | 'still' | 'neugierig';

// ------------------------------------------------------------------ Hilfen
const motifLabel = (m: string) => MOTIFS.find((x) => x.id === m)?.label ?? m;
const firstName = (acc: FAccount | undefined) => (acc?.name ?? 'du').split(' ')[0];

const motifCache = new WeakMap<Bot, { key: string; list: MotifId[]; set: Set<string> }>();
function botMotifInfo(bot: Bot) {
  const key = bot.interests.join(',');
  let c = motifCache.get(bot);
  if (!c || c.key !== key) {
    const list: MotifId[] = [];
    for (const i of bot.interests) for (const m of INTEREST_MOTIFS[i] ?? []) if (!list.includes(m)) list.push(m);
    if (!list.length) list.push('alltag');
    c = { key, list, set: new Set(list) };
    motifCache.set(bot, c);
  }
  return c;
}
const botMotifs = (bot: Bot): MotifId[] => botMotifInfo(bot).list;

/** Interessen-Treffer eines Bots für einen Beitrag (0 … 1) */
export function interestMatch(bot: Bot, post: Post): number {
  if (post.motifs.length === 0 && !post.topic) return 0.2;
  const mine = botMotifInfo(bot).set;
  let hit = 0;
  for (const m of post.motifs) if (mine.has(m)) hit++;
  if (post.topic && bot.interests.includes(post.topic)) hit++;
  return Math.min(1, hit / Math.max(1, post.motifs.length));
}

/** Wiederholungsschutz: hat dieser Bot den Text kürzlich benutzt? */
function usedRecently(d: FunkelData, author: string, text: string): boolean {
  return (d.recentTexts[author] ?? []).includes(hash32('fk', text));
}

function remember(d: FunkelData, author: string, text: string): void {
  const list = (d.recentTexts[author] ??= []);
  list.push(hash32('fk', text));
  if (list.length > B.recentTextsPerBot) list.splice(0, list.length - B.recentTextsPerBot);
}

const norm = (t: string) => t.toLowerCase().replace(/@[a-z0-9_.]+/g, '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
const normCache = new WeakMap<Comment, { text: string; n: string }>();
function normOf(c: Comment): string {
  const hit = normCache.get(c);
  if (hit && hit.text === c.text) return hit.n;
  const n = norm(c.text);
  normCache.set(c, { text: c.text, n });
  return n;
}

/** Ähnliche Kommentare unter einem Beitrag (gleicher Text oder gleicher Anfang) */
export function similarCount(list: Comment[], text: string): number {
  const n = norm(text);
  const head = n.slice(0, 14);
  let c = 0;
  for (const x of list) {
    if (x.deleted) continue;
    const o = normOf(x);
    if (o === n || (head.length >= 10 && o.slice(0, 14) === head)) c++;
  }
  return c;
}

/** Budget pro Tick (nicht im Spielstand; gilt nur innerhalb eines Ticks) */
const budget = { tick: -1, used: 0 };
function takeBudget(ctx: Ctx): boolean {
  if (budget.tick !== ctx.now) {
    budget.tick = ctx.now;
    budget.used = 0;
  }
  if (budget.used >= B.maxActionsPerTick) return false;
  budget.used++;
  return true;
}

function authorVars(d: FunkelData, post: Post) {
  return { autor: { vorname: firstName(d.accounts[post.author]) }, thema: post.motifs[0] ? motifLabel(post.motifs[0]) : post.topic ?? 'das' };
}

// ------------------------------------------------------------------ Texte
/** Kommentartext mit Wiederholungsschutz; null, wenn nichts Passendes frei ist */
export function commentText(ctx: Ctx, d: FunkelData, post: Post, author: string, tone: Tone): string | null {
  const tags = ['art:' + (post.image ? 'bild' : 'text'), 'stimmung:' + post.mood, ...post.motifs.map((m) => 'm:' + m)];
  // Themenkommentare gibt es nur für Motive und nicht unter traurigen Beiträgen
  const thema = tone === 'thema' && post.motifs.length > 0 && post.mood !== 'negativ';
  const symbol = thema ? 'fk.k.thema' : `fk.k.${tone === 'thema' ? 'freundlich' : tone}`;
  const list = commentsOf(d, post.id);
  for (let i = 0; i < 4; i++) {
    const t = ctx.text(symbol, authorVars(d, post), tags);
    if (!usedRecently(d, author, t) && similarCount(list, t) < B.similarCommentLimit) {
      remember(d, author, t);
      return t;
    }
  }
  return null;
}

function replyText(ctx: Ctx, d: FunkelData, post: Post, parent: Comment, author: string, kind: string): string | null {
  const target = d.accounts[parent.author];
  const zitat = parent.text.replace(/@[a-z0-9_.]+\s*/gi, '').slice(0, 40).trim() + (parent.text.length > 40 ? ' …' : '');
  const vars = { ...authorVars(d, post), ziel: { handle: target?.handle ?? 'jemand', vorname: firstName(target) }, zitat };
  const list = commentsOf(d, post.id);
  for (let i = 0; i < 4; i++) {
    const t = ctx.text('fk.antwort', vars, [kind]);
    if (!usedRecently(d, author, t) && similarCount(list, t) < B.similarCommentLimit) {
      remember(d, author, t);
      return t;
    }
  }
  return null;
}

// ------------------------------------------------------------------ Reaktionstypen
/** Wie reagiert ein Bot? Abhängig von Persönlichkeit, Beziehung, Bot-Reglern und Beitrag */
export function reactionType(ctx: Ctx, bot: Bot, post: Post, rng: Rng): ReactionType {
  const f = ctx.factors;
  const p = bot.personality;
  const rel = bot.memory.relation / 100;
  const negative = post.mood === 'negativ';
  const w = [
    Math.max(0.02, p.friendliness + rel * 0.8 + f.friendliness + 0.25) * (negative ? 0.8 : 1),
    Math.max(0.02, p.criticism * 1.1 + f.criticism + (negative ? 0.1 : 0) - rel * 0.5 - 0.25),
    Math.max(0.05, (1 - p.activity) * 0.8 + 0.2),
    Math.max(0.05, 0.2 + p.humor * 0.25),
  ];
  return (['fan', 'kritiker', 'still', 'neugierig'] as const)[rng.weightedIndex(w)];
}

function toneFor(type: ReactionType, bot: Bot, post: Post, rng: Rng): Tone {
  if (type === 'kritiker') return 'kritisch';
  if (type === 'neugierig') return 'frage';
  if (type === 'still') return 'neutral';
  if (post.motifs.length && rng.chance(0.4)) return 'thema';
  return rng.chance(bot.personality.humor * 0.6) ? 'witzig' : 'freundlich';
}

// ------------------------------------------------------------------ Beiträge
function pickAuthor(ctx: Ctx, rng: Rng): Bot | null {
  const hour = hourOf(ctx.now);
  const bots = ctx.state.world.bots;
  const bot = rng.weighted(bots, (b) => (isAwake(b, hour) ? (0.2 + b.personality.activity) * (1 + b.fame / 60) : 0));
  return bot ?? null;
}

function chooseRepostTarget(ctx: Ctx, d: FunkelData, bot: Bot, rng: Rng): Post | null {
  const me = botAccountId(bot.id);
  const out: Post[] = [];
  for (let i = d.posts.length - 1; i >= 0 && out.length < 120; i--) {
    const p = d.posts[i];
    if (ctx.now - p.time > 2 * 1440) break;
    if (p.author === me || p.ad || p.kind === 'weiterposten' || !canSeePost(d, me, p) || isBlocked(d, me, p.author)) continue;
    out.push(p);
  }
  return rng.weighted(out, (p) => (1 + p.likes / 20 + p.reposts) * (0.3 + interestMatch(bot, p))) ?? null;
}

/** Erwähnt der Bot den Spieler? (nach Geld, Mail oder Funkel-Kontakt in den letzten Tagen) */
function playerMention(ctx: Ctx, d: FunkelData, bot: Bot, rng: Rng): { symbol: string; handle: string } | null {
  const target = d.accounts[d.active ?? ''];
  if (!target || !target.verified || target.kind === 'firma') return null;
  const recent = bot.memory.recent.filter((r) => ctx.now - r.t < 3 * 1440);
  const kinds = recent.map((r) => r.kind);
  let symbol: string | null = null;
  if (kinds.some((k) => k === 'geschenk-gemacht' || k === 'rueckzahlung')) symbol = 'fk.spieler.geld';
  else if (kinds.includes('mail')) symbol = 'fk.spieler.mail';
  else if (kinds.includes('funkel')) symbol = 'fk.spieler.funkel';
  if (!symbol) return null;
  const p = B.mentionPlayerChance * ctx.factors.pushiness * (1 - bot.personality.discretion * 0.6);
  if (!rng.chance(Math.min(0.9, p))) return null;
  return { symbol, handle: target.handle };
}

/** Erzeugt einen Bot-Beitrag. `time` in der Vergangenheit: sofort mit Likes/Kommentaren (Startfüllung). */
export function makeBotPost(ctx: Ctx, d: FunkelData, bot: Bot, rng: Rng, opts: { time?: number; silent?: boolean } = {}): Post | null {
  const author = botAccountId(bot.id);
  if (!d.accounts[author]) return null;
  const motifs = botMotifs(bot);
  const motif = rng.pick(motifs);
  let kind: Post['kind'] = 'kurz';
  let text = '';
  let title: string | undefined;
  let image: string | undefined;
  let postMotifs: MotifId[] = [];
  let ref: string | undefined;
  let topic: string | undefined = bot.interests[0];
  let mood: Mood | undefined;
  const live = opts.time === undefined;
  const trends = activeTrends(d, opts.time ?? ctx.now);
  const mention = live ? playerMention(ctx, d, bot, rng) : null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (mention && attempt === 0) {
      text = ctx.text(mention.symbol, { spieler: { handle: mention.handle } });
      kind = 'kurz';
    } else if (trends.length && rng.chance(B.trendShare)) {
      const tr = rng.weighted(trends, (t) => 1 + t.topics.filter((x) => bot.interests.includes(x)).length * 2)!;
      const kindTag = 'trend:' + (tr.kind ?? 'welt');
      text = ctx.text('fk.trend', { trend: { tag: tr.tag, label: tr.label } }, [kindTag, ...tr.topics.map((x) => 'i:' + x)]);
      mood = tr.mood;
      topic = tr.topics[0];
      kind = 'kurz';
    } else {
      const w = B.kindWeights;
      kind = (['bild', 'kurz', 'lang', 'weiterposten', 'zitat'] as const)[rng.weightedIndex([w.bild, w.kurz, w.lang, w.weiterposten, w.zitat])];
      if (kind === 'weiterposten' || kind === 'zitat') {
        const target = chooseRepostTarget(ctx, d, bot, rng);
        if (!target) kind = 'kurz';
        else {
          ref = target.id;
          if (kind === 'zitat') {
            const t = commentText(ctx, d, target, author, rng.chance(0.25 + ctx.factors.criticism) ? 'kritisch' : 'freundlich');
            if (!t) kind = 'kurz';
            else text = t;
          }
        }
      }
      if (kind === 'bild') {
        postMotifs = [motif];
        image = `beitrag/${motif}-${rng.int(1, 6)}`;
        text = ctx.text('fk.bild', {}, ['m:' + motif]);
        if (rng.chance(0.35)) text += ` #${motifLabel(motif).toLowerCase().replace(/[^a-zäöüß]/g, '')}`;
      } else if (kind === 'kurz') {
        text = ctx.text('fk.kurz', {}, ['m:' + motif]);
      } else if (kind === 'lang') {
        const raw = ctx.text('fk.lang', {}, ['m:' + motif]);
        const [t, body] = raw.split('§');
        title = t.trim();
        text = (body ?? '').trim();
      }
    }
    if (kind === 'weiterposten' || !usedRecently(d, author, (title ?? '') + text)) break;
  }
  if (kind !== 'weiterposten') {
    if (usedRecently(d, author, (title ?? '') + text)) return null;
    remember(d, author, (title ?? '') + text);
  }
  const post = createPost(ctx, d, { author, kind, text, title, image, motifs: postMotifs, mood: mood ?? detectMood(`${title ?? ''} ${text}`), topic, ref, time: opts.time }, { silent: opts.silent });
  if (live) scheduleBotPostReactions(ctx, d, post, rng);
  else fillPastReactions(ctx, d, post, rng);
  return post;
}

/** Erwartete Likes eines Bot-Beitrags */
function expectedLikes(ctx: Ctx, d: FunkelData, post: Post, rng: Rng): number {
  const f = followerCount(d, post.author);
  const base = Math.max(B.reactMin, Math.min(B.reactMax, f * B.likeRate));
  const kindBoost = post.kind === 'bild' ? 1.3 : post.kind === 'lang' ? 0.7 : 1;
  return Math.round(base * kindBoost * (0.4 + rng.next() * 1.2) * Math.sqrt(ctx.factors.feedActivity));
}

function scheduleBotPostReactions(ctx: Ctx, d: FunkelData, post: Post, rng: Rng): void {
  if (post.kind === 'weiterposten') return;
  const likes = expectedLikes(ctx, d, post, rng);
  const first = Math.round(likes * 0.6);
  if (first > 0) ctx.schedule(ctx.now + rng.int(10, 90), 'funkel.likes', { post: post.id, n: first });
  if (likes - first > 0) ctx.schedule(ctx.now + rng.int(180, 720), 'funkel.likes', { post: post.id, n: likes - first });
  const comments = Math.min(6, rng.poisson(B.commentsPerBotPost * Math.sqrt(ctx.factors.feedActivity)));
  for (let i = 0; i < comments; i++) ctx.schedule(ctx.now + rng.int(B.answerMin, B.answerMax), 'funkel.kommentar', { post: post.id });
}

/** Startfüllung: Likes und ein paar Kommentare direkt eintragen */
function fillPastReactions(ctx: Ctx, d: FunkelData, post: Post, rng: Rng): void {
  if (post.kind === 'weiterposten') return;
  post.likes += expectedLikes(ctx, d, post, rng);
  const n = Math.min(4, rng.poisson(B.commentsPerBotPost));
  let last: Comment | null = null;
  for (let i = 0; i < n; i++) {
    const bot = pickCommenter(ctx, d, post, rng, true);
    if (!bot) continue;
    const author = botAccountId(bot.id);
    const time = Math.min(ctx.now, post.time + rng.int(B.answerMin, B.answerMax));
    let text: string | null;
    let parent: string | null = null;
    if (last && rng.chance(B.replyChance)) {
      text = replyText(ctx, d, post, last, author, replyKind(bot, last, post));
      parent = last.id;
    } else text = commentText(ctx, d, post, author, toneFor(reactionType(ctx, bot, post, rng), bot, post, rng));
    if (!text) continue;
    last = createComment(ctx, d, { post: post.id, author, parent, text, time });
  }
}

function pickCommenter(ctx: Ctx, d: FunkelData, post: Post, rng: Rng, anyTime = false): Bot | null {
  const hour = hourOf(ctx.now);
  const all = ctx.state.world.bots;
  const pool: Bot[] = [];
  for (let i = 0; i < 16 && all.length; i++) pool.push(all[rng.int(0, all.length - 1)]);
  return (
    rng.weighted(pool, (b) => {
      const acc = botAccountId(b.id);
      if (acc === post.author || (!anyTime && !isAwake(b, hour)) || !canSeePost(d, acc, post) || isBlocked(d, acc, post.author)) return 0;
      return (0.2 + b.personality.activity) * (0.3 + interestMatch(b, post)) * (follows(d, acc, post.author) ? 2.5 : 1);
    }) ?? null
  );
}

/** Welche Art Antwort auf einen früheren Kommentar? */
function replyKind(bot: Bot, parent: Comment, post: Post): string {
  const parentMood = detectMood(parent.text);
  const isAuthor = botAccountId(bot.id) === post.author;
  if (isAuthor) return /\?/.test(parent.text) ? 'frage' : parentMood === 'negativ' ? 'abwehr' : 'dank';
  const critic = bot.personality.criticism > 0.55;
  if (parentMood === 'negativ') return critic ? 'zustimmung' : 'verteidigen';
  if (critic) return 'kritisch';
  if (bot.personality.humor > 0.6) return 'witzig';
  return bot.personality.friendliness > 0.45 ? 'zustimmung' : 'neutral';
}

// ------------------------------------------------------------------ Reaktionen auf Spielerbeiträge
/** Qualität eines Spielerbeitrags aus Motiv, Bildunterschrift, Thema und Zufall */
export function postQuality(ctx: Ctx, d: FunkelData, post: Post, rng: Rng): number {
  let q = 1;
  if (post.image) q += 0.25;
  if (post.mood === 'positiv') q += 0.15;
  if (post.text.length > 0 && post.text.length <= 180) q += 0.1;
  if (post.kind === 'lang' && post.text.length > 400) q += 0.15;
  const trendTags = new Set(activeTrends(d, ctx.now).map((t) => t.tag));
  if (post.tags.some((t) => trendTags.has(t))) q += 0.35;
  // Motiv passt zu den Interessen der Follower?
  const followers = Object.keys(d.following).filter((f) => d.following[f].includes(post.author) && d.accounts[f]?.botId).slice(0, 80);
  if (followers.length && post.motifs.length) {
    let hit = 0;
    for (const f of followers) {
      const b = ctx.bot(d.accounts[f].botId!);
      if (b) hit += interestMatch(b, post);
    }
    q += (hit / followers.length) * 0.6;
  }
  return q * (0.6 + rng.next() * 0.8);
}

export function reactToPlayerPost(ctx: Ctx, d: FunkelData, post: Post): void {
  if (post.kind === 'weiterposten') return;
  const rng = ctx.rng('funkel.reaktion.' + post.id);
  const acc = d.accounts[post.author];
  if (!acc) return;
  const P = B.player;
  const f = followerCount(d, acc.id);
  const q = postQuality(ctx, d, post, rng);
  const total = Math.round((P.baseReactions + f * P.audienceLikeRate) * q * ctx.factors.feedActivity);
  // Wer reagiert namentlich? Follower, Kontakte und Bots mit passenden Interessen
  const contacts = new Set(ctx.state.player.contacts.map((c) => c.botId));
  const candidates = ctx.state.world.bots.filter((b) => canSeePost(d, botAccountId(b.id), post) && !isBlocked(d, botAccountId(b.id), acc.id));
  const named = Math.min(P.maxNamedReactions, candidates.length, Math.max(1, Math.round(total * 0.6)));
  const chosen: Bot[] = [];
  const pool = candidates.slice();
  for (let i = 0; i < named && pool.length; i++) {
    const idx = rng.weightedIndex(
      pool.map((b) => {
        const id = botAccountId(b.id);
        const rel = 1 + Math.max(-0.8, b.memory.relation / 50);
        return (follows(d, id, acc.id) ? 3 : 0.4) * (contacts.has(b.id) ? 2 : 1) * rel * (0.3 + interestMatch(b, post)) * (0.3 + b.personality.activity);
      }),
    );
    if (idx < 0) break;
    chosen.push(pool[idx]);
    pool.splice(idx, 1);
  }
  let likes = 0;
  for (const b of chosen) {
    const type = reactionType(ctx, b, post, rng);
    const delay = Math.round(B.answerMin + (B.answerMax - B.answerMin) * Math.pow(rng.next(), 2));
    ctx.schedule(ctx.now + delay, 'funkel.reaktion', { post: post.id, bot: b.id, type });
    if (type !== 'kritiker') likes++;
  }
  // Übrige Likes kommen von stillen Mitlesern
  const rest = Math.max(0, total - likes);
  if (rest > 0) {
    ctx.schedule(ctx.now + rng.int(20, 120), 'funkel.likes', { post: post.id, n: Math.round(rest * 0.6) });
    ctx.schedule(ctx.now + rng.int(240, 900), 'funkel.likes', { post: post.id, n: rest - Math.round(rest * 0.6) });
  }
}

/** Bot folgt einem Spielerkonto (oder stellt eine Anfrage) – meldet genau einmal */
export function botFollowPlayer(ctx: Ctx, d: FunkelData, bot: Bot, target: string): void {
  const from = botAccountId(bot.id);
  if (follows(d, from, target)) return;
  const pending = d.requests.some((r) => r.from === from && r.to === target);
  const res = followRaw(d, from, target, ctx.now);
  if (res === 'folgt') addActivity(ctx, d, { account: target, type: 'follower', actor: from });
  else if (res === 'angefragt' && !pending) addActivity(ctx, d, { account: target, type: 'anfrage', actor: from });
}

// ------------------------------------------------------------------ Jobs
export const botJobs: Record<string, (ctx: Ctx, payload: any) => void> = {
  /** Anonyme Likes (stille Mitleser) */
  'funkel.likes': (ctx, p: { post: string; n: number }) => {
    const post = postById(fdata(ctx), p.post);
    if (post) post.likes += Math.max(0, Math.round(p.n));
  },

  /** Kommentar eines Bots (optional als Antwort auf einen Kommentar) */
  'funkel.kommentar': (ctx, p: { post: string; bot?: string; parent?: string; kind?: string; tone?: Tone }) => {
    const d = fdata(ctx);
    const post = postById(d, p.post);
    if (!post) return;
    if (!takeBudget(ctx)) {
      ctx.schedule(ctx.now + 1 + ctx.rng('funkel.verschieben').int(0, 3), 'funkel.kommentar', p);
      return;
    }
    const rng = ctx.rng('funkel.kommentar');
    if (!p.bot && !isPlayerAccount(d, post.author) && post.comments >= B.maxBotCommentsPerPost) return;
    const bot = p.bot ? ctx.bot(p.bot) : pickCommenter(ctx, d, post, rng);
    if (!bot) return;
    const author = botAccountId(bot.id);
    if (!canSeePost(d, author, post) || isBlocked(d, author, post.author)) return;
    const parent = p.parent ? commentsOf(d, post.id).find((c) => c.id === p.parent && !c.deleted) : undefined;
    if (p.parent && !parent) return;
    const text = parent
      ? replyText(ctx, d, post, parent, author, p.kind ?? replyKind(bot, parent, post))
      : commentText(ctx, d, post, author, p.tone ?? toneFor(reactionType(ctx, bot, post, rng), bot, post, rng));
    if (!text) return;
    const c = createComment(ctx, d, { post: post.id, author, parent: parent?.id ?? null, text });
    if (!c) return;
    // Gespräch geht weiter: jemand antwortet (tiefer im Strang seltener, unter Bot-Beiträgen begrenzt)
    const crowded = !isPlayerAccount(d, post.author) && post.comments >= B.maxBotCommentsPerPost;
    if (!crowded && rng.chance(B.replyChance * (c.depth === 0 ? 1 : 0.45))) {
      const authorBot = d.accounts[post.author]?.botId;
      const replier = authorBot && authorBot !== bot.id && rng.chance(0.4) ? ctx.bot(authorBot) : pickCommenter(ctx, d, post, rng);
      if (replier && replier.id !== bot.id) ctx.schedule(ctx.now + rng.int(B.answerMin, B.answerMax), 'funkel.kommentar', { post: post.id, bot: replier.id, parent: c.id });
    }
  },

  /** Reaktion eines Bots auf einen Spielerbeitrag */
  'funkel.reaktion': (ctx, p: { post: string; bot: string; type: ReactionType }) => {
    const d = fdata(ctx);
    const post = postById(d, p.post);
    const bot = ctx.bot(p.bot);
    if (!post || !bot) return;
    const me = botAccountId(bot.id);
    if (!canSeePost(d, me, post) || isBlocked(d, me, post.author)) return;
    if (!takeBudget(ctx)) {
      ctx.schedule(ctx.now + 1 + ctx.rng('funkel.verschieben').int(0, 4), 'funkel.reaktion', p);
      return;
    }
    const rng = ctx.rng('funkel.reaktion');
    const P = B.player;
    // Like (Kritiker liken nicht)
    if (p.type !== 'kritiker' && !post.likedBy.includes(me)) {
      post.likedBy.push(me);
      if (post.likedBy.length > 300) post.likedBy.splice(0, post.likedBy.length - 300);
      post.likes++;
      if (isPlayerAccount(d, post.author)) addActivity(ctx, d, { account: post.author, type: 'like', actor: me, post: post.id, text: post.text.slice(0, 60) || post.title });
    }
    // Kommentar
    const commentChance = p.type === 'fan' ? P.commentShare * 1.5 : p.type === 'kritiker' ? 0.75 : p.type === 'neugierig' ? 0.7 : 0.04;
    if (rng.chance(commentChance)) {
      const text = commentText(ctx, d, post, me, toneFor(p.type, bot, post, rng));
      if (text) createComment(ctx, d, { post: post.id, author: me, text });
    }
    // Folgen bzw. Entfolgen
    if (isPlayerAccount(d, post.author)) {
      if (p.type !== 'kritiker' && !follows(d, me, post.author) && rng.chance(P.followChance)) botFollowPlayer(ctx, d, bot, post.author);
      if (p.type === 'kritiker' && follows(d, me, post.author) && rng.chance(0.06)) unfollowRaw(d, me, post.author);
      ctx.remember(bot.id, 'funkel', `Hat auf einen Funkel-Beitrag reagiert (${p.type})`, p.type === 'fan' ? 1 : 0);
    }
  },

  /** Glückwunsch-Beitrag eines Bots (Meilenstein) */
  'funkel.glueckwunsch': (ctx, p: { bot: string; account: string; value: number }) => {
    const d = fdata(ctx);
    const acc = d.accounts[p.account];
    const bot = ctx.bot(p.bot);
    if (!acc || !bot) return;
    const text = ctx.text('fk.glueckwunsch', { spieler: { handle: acc.handle }, zahl: p.value.toLocaleString('de-DE') });
    createPost(ctx, d, { author: botAccountId(bot.id), kind: 'kurz', text, mood: 'positiv' });
  },
};

// ------------------------------------------------------------------ Takt
export function botTick(ctx: Ctx): void {
  const d = fdata(ctx);
  const rng = ctx.rng('funkel.bots');
  const hour = hourOf(ctx.now);
  const lambda = (B.postsPerDay / 1440) * BOTS.hourCurve[hour] * ctx.factors.feedActivity;
  const n = Math.min(B.maxActionsPerTick, rng.poisson(lambda));
  for (let i = 0; i < n; i++) {
    const bot = pickAuthor(ctx, rng);
    if (bot) makeBotPost(ctx, d, bot, rng);
  }
}

export function botOnDay(_ctx: Ctx): void {}

/** Startfüllung: Beiträge der letzten zwei Tage (neues Spiel und alte Spielstände) */
export function seedPosts(ctx: Ctx, d: FunkelData): void {
  const rng = ctx.rng('funkel.start');
  const bots = ctx.state.world.bots;
  if (!bots.length) return;
  const count = Math.round(B.postsPerDay * 2);
  const times: number[] = [];
  for (let i = 0; i < count; i++) times.push(ctx.now - rng.int(5, 2 * 1440));
  times.sort((a, b) => a - b);
  for (const t of times) {
    const hour = hourOf(t);
    const bot = rng.weighted(bots, (b) => (isAwake(b, hour) ? 0.2 + b.personality.activity : 0.05));
    if (bot) makeBotPost(ctx, d, bot, rng, { time: t, silent: true });
  }
}

// ------------------------------------------------------------------ Reaktionen auf Ereignisse
export const botOn: Record<string, (ctx: Ctx, e: BusEvent) => void> = {
  /** Neuer Spielerbeitrag → Bots reagieren */
  'funkel.beitrag': (ctx, e) => {
    const d = fdata(ctx);
    const post = postById(d, e.payload.id);
    if (post && e.payload.player) reactToPlayerPost(ctx, d, post);
  },
  /** Spieler kommentiert → betroffener Bot antwortet manchmal */
  'funkel.kommentar': (ctx, e) => {
    const d = fdata(ctx);
    const post = postById(d, e.payload.post);
    const c = post ? commentsOf(d, post.id).find((x) => x.id === e.payload.id) : undefined;
    if (!post || !c || !isPlayerAccount(d, c.author)) return;
    const rng = ctx.rng('funkel.antwort.spieler');
    const parentAuthor = c.parent ? commentsOf(d, post.id).find((x) => x.id === c.parent)?.author : undefined;
    const targetBot = (parentAuthor && d.accounts[parentAuthor]?.botId) || d.accounts[post.author]?.botId;
    if (targetBot && rng.chance(0.45 * Math.min(1.5, ctx.factors.pushiness))) {
      ctx.schedule(ctx.now + rng.int(B.answerMin, Math.round(B.answerMax / 2)), 'funkel.kommentar', { post: post.id, bot: targetBot, parent: c.id });
    }
  },
};
