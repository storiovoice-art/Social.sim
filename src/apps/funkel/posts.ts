/**
 * Funkel – Beiträge und Kommentare: Anlegen, Bearbeiten, Löschen, Likes,
 * Hashtags, Erwähnungen, Handynummer-Erkennung, eigene Bilder.
 */
import { FUNKEL, type MotifId } from '../../config/funkel';
import type { Ctx } from '../../core/sim';
import { FUNKEL_ID, accountByHandle, canSeePost, isPlayerAccount, followerCount } from './accounts';
import { addActivity } from './activity';
import { detectMood } from './mood';
import { cleanMotifs } from './motifs';
import type { Comment, Embed, FunkelData, Mood, Post, PostKind } from './types';

const fdata = (ctx: Ctx) => ctx.module<FunkelData>(FUNKEL_ID);

type Res = { ok: boolean; message: string; id?: string };

// ------------------------------------------------------------------ Index
const indexCache = new WeakMap<Post[], { len: number; first: string | undefined; map: Map<string, Post> }>();

export function postIndex(d: FunkelData): Map<string, Post> {
  const c = indexCache.get(d.posts);
  if (c && c.len === d.posts.length && c.first === d.posts[0]?.id) return c.map;
  const map = new Map(d.posts.map((p) => [p.id, p]));
  indexCache.set(d.posts, { len: d.posts.length, first: d.posts[0]?.id, map });
  return map;
}

/** Index nach eigenem Einfügen/Löschen nachführen (statt neu aufzubauen) */
function indexUpdate(d: FunkelData, add: Post | null, remove: string | null): void {
  const c = indexCache.get(d.posts);
  if (!c) return;
  if (add) c.map.set(add.id, add);
  if (remove) c.map.delete(remove);
  c.len = d.posts.length;
  c.first = d.posts[0]?.id;
}

export function postById(d: FunkelData, id: string | undefined): Post | undefined {
  return id ? postIndex(d).get(id) : undefined;
}

export function commentsOf(d: FunkelData, postId: string): Comment[] {
  return d.comments[postId] ?? [];
}

export function commentById(d: FunkelData, postId: string, id: string): Comment | undefined {
  return commentsOf(d, postId).find((c) => c.id === id);
}

// ------------------------------------------------------------------ Text
const TAG_RE = /#([\p{L}\p{N}_]{2,40})/gu;
const MENTION_RE = /@([a-z0-9_.]{3,20})/gi;

export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(TAG_RE)) {
    const t = m[1].toLowerCase();
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export function parseMentions(d: FunkelData, text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(MENTION_RE)) {
    const a = accountByHandle(d, m[1].replace(/[._]+$/, ''));
    if (a && !out.includes(a.id)) out.push(a.id);
  }
  return out;
}

/** Enthält der Text die (fiktive) Nummer? Trennzeichen und Ländervorwahl-Schreibweisen werden toleriert. */
export function containsPhone(text: string, phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return false;
  // Ländervorwahl („+99“ / „0099“) ist optional
  const national = digits.startsWith('99') ? digits.slice(2) : digits;
  const sep = '[\\s\\-/.()]*';
  const body = national.split('').join(sep);
  const re = new RegExp(`(?:\\+?${sep}9${sep}9${sep}|0${sep}0${sep}9${sep}9${sep}|0${sep})?${body}(?!\\d)`);
  return re.test(text.replace(/ /g, ' '));
}

// ------------------------------------------------------------------ Anlegen
export interface NewPost {
  author: string;
  kind: PostKind;
  text: string;
  title?: string;
  image?: string;
  motifs?: readonly string[];
  mood?: Mood;
  topic?: string;
  ref?: string;
  embed?: Embed;
  donation?: string;
  ad?: string;
  time?: number;
  likes?: number;
}

/** Legt einen Beitrag an (Bots, Spieler, Anzeigen). Meldet Erwähnungen und Bezüge an betroffene Spielerkonten. */
export function createPost(ctx: Ctx, d: FunkelData, input: NewPost, opts: { silent?: boolean } = {}): Post {
  const text = input.text ?? '';
  const post: Post = {
    id: ctx.nextId('fp'),
    author: input.author,
    kind: input.kind,
    time: input.time ?? ctx.now,
    text,
    motifs: cleanMotifs(input.motifs ?? []) as MotifId[],
    mood: input.mood ?? detectMood(`${input.title ?? ''} ${text}`),
    tags: parseTags(`${input.title ?? ''} ${text}`),
    mentions: parseMentions(d, `${input.title ?? ''} ${text}`),
    likes: input.likes ?? 0,
    likedBy: [],
    comments: 0,
    reposts: 0,
  };
  if (input.title) post.title = input.title;
  if (input.image) post.image = input.image;
  if (input.topic) post.topic = input.topic;
  if (input.ref) post.ref = input.ref;
  if (input.embed) post.embed = input.embed;
  if (input.donation) post.donation = input.donation;
  if (input.ad) post.ad = input.ad;
  // chronologisch einsortieren (Startinhalte haben Zeiten in der Vergangenheit)
  let i = d.posts.length;
  while (i > 0 && d.posts[i - 1].time > post.time) i--;
  const fresh = indexCache.get(d.posts)?.len === d.posts.length;
  d.posts.splice(i, 0, post);
  if (fresh) indexUpdate(d, post, null);
  for (const t of post.tags) {
    const tr = d.trends.find((x) => x.tag === t && x.end > ctx.now);
    if (tr) tr.posts++;
  }
  const ref = postById(d, post.ref);
  if (ref && (post.kind === 'weiterposten' || post.kind === 'zitat')) ref.reposts++;
  if (!opts.silent) {
    const authorIsPlayer = isPlayerAccount(d, post.author);
    for (const m of post.mentions) {
      if (m !== post.author && isPlayerAccount(d, m) && canSeePost(d, m, post)) addActivity(ctx, d, { account: m, type: 'erwaehnung', actor: post.author, post: post.id, text: preview(post) });
    }
    if (ref && isPlayerAccount(d, ref.author) && ref.author !== post.author && !authorIsPlayer) {
      if (post.kind === 'antwort') addActivity(ctx, d, { account: ref.author, type: 'antwort', actor: post.author, post: post.id, text: preview(post) });
      else if (post.kind === 'weiterposten' || post.kind === 'zitat') addActivity(ctx, d, { account: ref.author, type: 'weiterposten', actor: post.author, post: ref.id, text: preview(ref) });
    }
    ctx.emit('funkel.beitrag', { id: post.id, author: post.author, player: authorIsPlayer });
  }
  return post;
}

export function preview(p: Pick<Post, 'text' | 'title'>, len = 80): string {
  const t = (p.title ? `${p.title} – ` : '') + p.text;
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > len ? s.slice(0, len - 1) + '…' : s;
}

/** Handynummer in einem öffentlichen Spielerbeitrag → Weltereignis „Nummer öffentlich“ (genau einmal je Beitrag) */
export function checkNumberLeak(ctx: Ctx, d: FunkelData, post: Post): boolean {
  if (post.numberLeak) return false;
  const acc = d.accounts[post.author];
  if (!acc || acc.owner !== 'player' || acc.private) return false;
  if (!containsPhone(`${post.title ?? ''} ${post.text}`, ctx.state.player.phone)) return false;
  post.numberLeak = true;
  const reach = followerCount(d, acc.id);
  ctx.worldEvent({
    type: 'nummer_oeffentlich',
    tags: ['nummer_oeffentlich', 'spieler', 'funkel'],
    actors: ['player'],
    text: `@${acc.handle} hat eine Handynummer öffentlich gepostet.`,
    data: { account: acc.id, post: post.id, reach, phone: ctx.state.player.phone },
  });
  return true;
}

// ------------------------------------------------------------------ Kommentare
export function createComment(ctx: Ctx, d: FunkelData, input: { post: string; author: string; parent?: string | null; text: string; time?: number }): Comment | null {
  const post = postById(d, input.post);
  if (!post) return null;
  const list = (d.comments[post.id] ??= []);
  let parent = input.parent ? list.find((c) => c.id === input.parent) ?? null : null;
  // Tiefenlimit: Antworten auf die tiefste Ebene hängen am selben Strang
  while (parent && parent.depth >= FUNKEL.commentMaxDepth) parent = list.find((c) => c.id === parent!.parent) ?? null;
  const c: Comment = {
    id: ctx.nextId('fk'),
    post: post.id,
    author: input.author,
    parent: parent?.id ?? null,
    depth: parent ? parent.depth + 1 : 0,
    text: input.text,
    time: input.time ?? ctx.now,
    likes: 0,
    likedBy: [],
  };
  list.push(c);
  post.comments++;
  const replyTo = input.parent ? list.find((x) => x.id === input.parent) : undefined;
  const snippet = c.text.length > 80 ? c.text.slice(0, 79) + '…' : c.text;
  const notified = new Set<string>([c.author]);
  if (replyTo && isPlayerAccount(d, replyTo.author) && !notified.has(replyTo.author)) {
    addActivity(ctx, d, { account: replyTo.author, type: 'antwort', actor: c.author, post: post.id, comment: c.id, text: snippet });
    notified.add(replyTo.author);
  }
  if (isPlayerAccount(d, post.author) && !notified.has(post.author)) {
    addActivity(ctx, d, { account: post.author, type: 'kommentar', actor: c.author, post: post.id, comment: c.id, text: snippet });
    notified.add(post.author);
  }
  for (const m of parseMentions(d, c.text)) {
    if (!notified.has(m) && isPlayerAccount(d, m)) {
      addActivity(ctx, d, { account: m, type: 'erwaehnung', actor: c.author, post: post.id, comment: c.id, text: snippet });
      notified.add(m);
    }
  }
  ctx.emit('funkel.kommentar', { id: c.id, post: post.id, author: c.author, parent: c.parent });
  return c;
}

/** Löscht einen Kommentar. Hat er Antworten, bleibt ein Platzhalter („Kommentar gelöscht“), damit der Strang erhalten bleibt. */
export function deleteComment(d: FunkelData, postId: string, id: string): boolean {
  const list = d.comments[postId];
  const post = postById(d, postId);
  if (!list || !post) return false;
  const c = list.find((x) => x.id === id);
  if (!c || c.deleted) return false;
  const hasReplies = list.some((x) => x.parent === id && !x.deleted);
  if (hasReplies) {
    c.deleted = true;
    c.text = '';
  } else {
    list.splice(list.indexOf(c), 1);
    // verwaiste, gelöschte Eltern ohne weitere Antworten mit entfernen
    let parentId = c.parent;
    while (parentId) {
      const p = list.find((x) => x.id === parentId);
      if (!p || !p.deleted || list.some((x) => x.parent === p.id)) break;
      list.splice(list.indexOf(p), 1);
      parentId = p.parent;
    }
  }
  post.comments = list.filter((x) => !x.deleted).length;
  return true;
}

/** Löscht einen Beitrag samt Kommentaren. Weiterposts zeigen danach „nicht mehr verfügbar“. */
export function deletePost(d: FunkelData, id: string): Post | null {
  const i = d.posts.findIndex((p) => p.id === id);
  if (i < 0) return null;
  const fresh = indexCache.get(d.posts)?.len === d.posts.length;
  const [post] = d.posts.splice(i, 1);
  if (fresh) indexUpdate(d, null, post.id);
  delete d.comments[id];
  const ref = postById(d, post.ref);
  if (ref && (post.kind === 'weiterposten' || post.kind === 'zitat')) ref.reposts = Math.max(0, ref.reposts - 1);
  if (post.image?.startsWith('eigen:')) {
    const imgId = post.image.slice(6);
    if (!d.posts.some((p) => p.image === post.image)) d.images = d.images.filter((x) => x.id !== imgId);
  }
  return post;
}

export function likePostRaw(d: FunkelData, post: Post, by: string, on: boolean): boolean {
  const has = post.likedBy.includes(by);
  if (on === has) return false;
  if (on) {
    post.likedBy.push(by);
    if (post.likedBy.length > 300) {
      const drop = post.likedBy.findIndex((x) => !isPlayerAccount(d, x));
      if (drop >= 0) post.likedBy.splice(drop, 1);
    }
    post.likes++;
  } else {
    post.likedBy = post.likedBy.filter((x) => x !== by);
    post.likes = Math.max(0, post.likes - 1);
  }
  return true;
}

// ------------------------------------------------------------------ Befehle (Spieler)
function acting(ctx: Ctx, as?: string) {
  const d = fdata(ctx);
  const id = as ?? d.active;
  const acc = id && isPlayerAccount(d, id) ? d.accounts[id] : null;
  return { d, acc };
}

const KIND_LIMITS: Record<string, number> = { bild: FUNKEL.captionMax, kurz: FUNKEL.shortMax, lang: FUNKEL.longMax, antwort: FUNKEL.shortMax, zitat: FUNKEL.shortMax, weiterposten: 0 };

export interface PostInput {
  as?: string;
  kind: PostKind;
  text?: string;
  title?: string;
  image?: string;
  motifs?: string[];
  ref?: string;
  embed?: Embed;
  donation?: string;
}

export function validatePost(d: FunkelData, p: PostInput): string | null {
  const text = (p.text ?? '').trim();
  const max = KIND_LIMITS[p.kind];
  if (max === undefined) return 'Unbekannte Beitragsart.';
  if (text.length > max) return `Höchstens ${max} Zeichen.`;
  if (p.kind === 'kurz' && !text) return 'Schreib etwas.';
  if (p.kind === 'lang') {
    if (!(p.title ?? '').trim()) return 'Bitte einen Titel eingeben.';
    if ((p.title ?? '').length > FUNKEL.longTitleMax) return `Titel höchstens ${FUNKEL.longTitleMax} Zeichen.`;
    if (!text) return 'Bitte einen Text eingeben.';
  }
  if (p.kind === 'bild') {
    if (!p.image) return 'Bitte ein Bild auswählen.';
    if (p.image.startsWith('eigen:') && !d.images.some((i) => 'eigen:' + i.id === p.image)) return 'Bild nicht gefunden.';
    const m = cleanMotifs(p.motifs ?? []);
    if (m.length < FUNKEL.motifsMin) return 'Wähle mindestens ein Motiv-Stichwort.';
  }
  if (p.kind === 'antwort' || p.kind === 'weiterposten' || p.kind === 'zitat') {
    if (!postById(d, p.ref)) return 'Der Beitrag ist nicht mehr verfügbar.';
    if ((p.kind === 'zitat' || p.kind === 'antwort') && !text) return 'Schreib etwas dazu.';
  }
  return null;
}

export const postCommands: Record<string, (ctx: Ctx, p: any) => Res> = {
  posten(ctx, p: PostInput): Res {
    const { d, acc } = acting(ctx, p.as);
    if (!acc) return { ok: false, message: 'Kein Konto.' };
    if (!acc.verified) return { ok: false, message: 'Bestätige zuerst dein Konto über die Mail im Postfach.' };
    const err = validatePost(d, p);
    if (err) return { ok: false, message: err };
    const ref = postById(d, p.ref);
    if (ref && !canSeePost(d, acc.id, ref)) return { ok: false, message: 'Der Beitrag ist nicht sichtbar.' };
    const post = createPost(ctx, d, {
      author: acc.id,
      kind: p.kind,
      text: (p.text ?? '').trim(),
      title: p.title?.trim() || undefined,
      image: p.kind === 'bild' ? p.image : undefined,
      motifs: p.kind === 'bild' ? p.motifs : [],
      ref: p.ref,
      embed: p.embed,
      donation: p.donation,
    });
    checkNumberLeak(ctx, d, post);
    if (ref && ref.author !== acc.id) {
      const t = d.accounts[ref.author];
      if (t?.botId) ctx.remember(t.botId, 'funkel', `Spieler hat einen Beitrag geteilt`, 1);
    }
    return { ok: true, message: p.kind === 'weiterposten' ? 'Weitergepostet.' : 'Veröffentlicht.', id: post.id };
  },
  bearbeiten(ctx, p: { id: string; text?: string; title?: string }): Res {
    const { d } = acting(ctx);
    const post = postById(d, p.id);
    if (!post || !isPlayerAccount(d, post.author)) return { ok: false, message: 'Beitrag nicht gefunden.' };
    if (post.kind === 'weiterposten') return { ok: false, message: 'Weiterposts lassen sich nicht bearbeiten.' };
    const err = validatePost(d, { kind: post.kind, text: p.text ?? post.text, title: p.title ?? post.title, image: post.image, motifs: post.motifs, ref: post.ref ?? undefined });
    if (err && !(post.ref && !postById(d, post.ref))) return { ok: false, message: err };
    post.text = (p.text ?? post.text).trim();
    if (p.title !== undefined) post.title = p.title.trim();
    const full = `${post.title ?? ''} ${post.text}`;
    post.tags = parseTags(full);
    const before = new Set(post.mentions);
    post.mentions = parseMentions(d, full);
    post.mood = detectMood(full);
    post.edited = ctx.now;
    for (const m of post.mentions) if (!before.has(m) && m !== post.author && isPlayerAccount(d, m)) addActivity(ctx, d, { account: m, type: 'erwaehnung', actor: post.author, post: post.id, text: preview(post) });
    checkNumberLeak(ctx, d, post);
    return { ok: true, message: 'Gespeichert (bearbeitet).' };
  },
  loeschen(ctx, p: { id: string }): Res {
    const { d } = acting(ctx);
    const post = postById(d, p.id);
    if (!post || !isPlayerAccount(d, post.author)) return { ok: false, message: 'Beitrag nicht gefunden.' };
    deletePost(d, p.id);
    ctx.emit('funkel.beitrag.geloescht', { id: p.id, image: post.image ?? null });
    return { ok: true, message: 'Beitrag gelöscht.' };
  },
  liken(ctx, p: { as?: string; id: string; on?: boolean }): Res {
    const { d, acc } = acting(ctx, p.as);
    const post = postById(d, p.id);
    if (!acc || !post) return { ok: false, message: 'Nicht möglich.' };
    if (!canSeePost(d, acc.id, post)) return { ok: false, message: 'Nicht sichtbar.' };
    const on = p.on ?? !post.likedBy.includes(acc.id);
    if (likePostRaw(d, post, acc.id, on) && on) {
      const a = d.accounts[post.author];
      if (a?.botId) ctx.remember(a.botId, 'funkel', 'Spieler mag einen Beitrag', 1);
      if (isPlayerAccount(d, post.author) && post.author !== acc.id) addActivity(ctx, d, { account: post.author, type: 'like', actor: acc.id, post: post.id, text: preview(post) });
    }
    return { ok: true, message: on ? 'Gefällt dir.' : 'Gefällt dir nicht mehr.' };
  },
  kommentieren(ctx, p: { as?: string; post: string; parent?: string; text: string }): Res {
    const { d, acc } = acting(ctx, p.as);
    const post = postById(d, p.post);
    if (!acc || !post) return { ok: false, message: 'Nicht möglich.' };
    if (!acc.verified) return { ok: false, message: 'Bestätige zuerst dein Konto.' };
    if (!canSeePost(d, acc.id, post)) return { ok: false, message: 'Nicht sichtbar.' };
    const text = String(p.text ?? '').trim();
    if (!text) return { ok: false, message: 'Der Kommentar ist leer.' };
    if (text.length > FUNKEL.commentMax) return { ok: false, message: `Höchstens ${FUNKEL.commentMax} Zeichen.` };
    const c = createComment(ctx, d, { post: post.id, author: acc.id, parent: p.parent ?? null, text });
    if (!c) return { ok: false, message: 'Nicht möglich.' };
    return { ok: true, message: 'Kommentar gesendet.', id: c.id };
  },
  kommentarBearbeiten(ctx, p: { post: string; id: string; text: string }): Res {
    const { d } = acting(ctx);
    const c = commentById(d, p.post, p.id);
    if (!c || c.deleted || !isPlayerAccount(d, c.author)) return { ok: false, message: 'Kommentar nicht gefunden.' };
    const text = String(p.text ?? '').trim();
    if (!text || text.length > FUNKEL.commentMax) return { ok: false, message: 'Ungültiger Text.' };
    c.text = text;
    c.edited = ctx.now;
    return { ok: true, message: 'Kommentar bearbeitet.' };
  },
  kommentarLoeschen(ctx, p: { post: string; id: string }): Res {
    const { d } = acting(ctx);
    const c = commentById(d, p.post, p.id);
    const post = postById(d, p.post);
    if (!c || !post) return { ok: false, message: 'Kommentar nicht gefunden.' };
    // Eigene Kommentare oder Kommentare unter eigenen Beiträgen
    if (!isPlayerAccount(d, c.author) && !isPlayerAccount(d, post.author)) return { ok: false, message: 'Nicht erlaubt.' };
    deleteComment(d, p.post, p.id);
    return { ok: true, message: 'Kommentar gelöscht.' };
  },
  kommentarLiken(ctx, p: { as?: string; post: string; id: string }): Res {
    const { d, acc } = acting(ctx, p.as);
    const c = acc ? commentById(d, p.post, p.id) : undefined;
    if (!acc || !c || c.deleted) return { ok: false, message: 'Nicht möglich.' };
    if (c.likedBy.includes(acc.id)) {
      c.likedBy = c.likedBy.filter((x) => x !== acc.id);
      c.likes = Math.max(0, c.likes - 1);
      return { ok: true, message: '' };
    }
    c.likedBy.push(acc.id);
    c.likes++;
    if (isPlayerAccount(d, c.author) && c.author !== acc.id) addActivity(ctx, d, { account: c.author, type: 'like', actor: acc.id, post: p.post, comment: c.id, text: c.text.slice(0, 80) });
    const a = d.accounts[c.author];
    if (a?.botId) ctx.remember(a.botId, 'funkel', 'Spieler mag einen Kommentar', 1);
    return { ok: true, message: '' };
  },
  /** Eigenes Bild anmelden (Datei liegt bereits im Bildspeicher). Prüft Anzahl und Gesamtgröße. */
  bildAnmelden(ctx, p: { id: string; w: number; h: number; bytes: number; thumb: string }): Res {
    const { d } = acting(ctx);
    if (!/^[a-z0-9-]{4,40}$/.test(p.id)) return { ok: false, message: 'Ungültige Bild-ID.' };
    if (d.images.some((i) => i.id === p.id)) return { ok: true, message: '', id: p.id };
    if (p.bytes > FUNKEL.image.maxBytes) return { ok: false, message: 'Das Bild ist zu groß.' };
    if (d.images.length >= FUNKEL.image.maxCount) return { ok: false, message: `Höchstens ${FUNKEL.image.maxCount} eigene Bilder. Lösche ältere Bildbeiträge.` };
    const total = d.images.reduce((s, i) => s + i.bytes, 0);
    if (total + p.bytes > FUNKEL.image.totalBytes) return { ok: false, message: 'Der Speicher für eigene Bilder ist voll. Lösche ältere Bildbeiträge.' };
    d.images.push({ id: p.id, w: Math.round(p.w), h: Math.round(p.h), bytes: Math.round(p.bytes), thumb: String(p.thumb).slice(0, 120_000), time: ctx.now });
    return { ok: true, message: '', id: p.id };
  },
  /** Nicht verwendetes Bild wieder abmelden (z. B. Posten abgebrochen) */
  bildVerwerfen(ctx, p: { id: string }): Res {
    const { d } = acting(ctx);
    if (d.posts.some((x) => x.image === 'eigen:' + p.id)) return { ok: false, message: 'Bild wird verwendet.' };
    d.images = d.images.filter((i) => i.id !== p.id);
    return { ok: true, message: '' };
  },
};

export const postJobs: Record<string, (ctx: Ctx, payload: any) => void> = {};

export { FUNKEL_ID };
