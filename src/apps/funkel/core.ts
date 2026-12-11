/**
 * Funkel – Kernmodul (Social Media, Etappe 2). Hängt sich über das
 * Modulsystem an: eigene Moduldaten mit Schema-Version, Befehle, Jobs,
 * Ereignis-Handler, Effekte, Textvorlagen, Badge und Reichweite.
 *
 * Bot-Inhalte laufen über einen eigenen Takt in onTick (mit Budget), damit
 * das Bot-Verhalten der Etappe 1 (Mails, Überweisungen) unverändert bleibt.
 */
import { FUNKEL } from '../../config/funkel';
import type { CoreModule } from '../../core/module';
import type { Ctx } from '../../core/sim';
import type { AvatarConfig, GameState } from '../../core/types';
import { deliverMail } from '../postfach/core';
import { funkelGrammar } from '../../content/de/funkel';
import {
  FUNKEL_ID,
  acceptRequestRaw,
  blockRaw,
  followRaw,
  handleError,
  isPlayerAccount,
  playerAccounts,
  seedAccounts,
  setMuteRaw,
  unblockRaw,
  unfollowRaw,
} from './accounts';
import { addActivity } from './activity';
import { postCommands, postJobs } from './posts';
import { botOn, botTick, botJobs, botOnDay, seedPosts } from './bots';
import { checkMilestones, fameOnDay, playerReach, reachFor } from './fame';
import { ensureOperator, moneyCommands, moneyJobs, moneyOnDay, moneyOn, moneyTick, proActive, seedAds, seedDonations } from './money';
import { archivePosts, trendOn, trendTick } from './trends';
import type { FAccount, FunkelData } from './types';

export type FunkelResult = { ok: boolean; message: string; id?: string };

export const fd = (ctx: Ctx) => ctx.module<FunkelData>(FUNKEL_ID);

export function emptyFunkel(): FunkelData {
  return {
    accounts: {},
    following: {},
    requests: [],
    blocked: {},
    muted: {},
    posts: [],
    comments: {},
    activity: [],
    active: null,
    lastSeen: {},
    prevSeen: {},
    trends: [],
    ads: [],
    donations: [],
    images: [],
    archive: [],
    milestones: {},
    proSub: null,
    recentTexts: {},
    prefs: { imagePreview: true, dataSaver: false },
  };
}

/** Aktives Spielerkonto (oder Fehler) */
export function activeAccount(ctx: Ctx): FAccount | null {
  const d = fd(ctx);
  return d.active ? d.accounts[d.active] ?? null : null;
}

/** Konto des Spielers, für das ein Befehl gilt (Parameter `as` oder aktives Konto) */
export function actingAccount(ctx: Ctx, as?: string): FAccount | null {
  const d = fd(ctx);
  const id = as ?? d.active;
  if (!id || !isPlayerAccount(d, id)) return null;
  return d.accounts[id] ?? null;
}

function sanitizeText(s: unknown, max: number): string {
  return String(s ?? '').replace(/\s+$/g, '').slice(0, max);
}

function newPlayerAccount(ctx: Ctx, kind: 'privat' | 'zweit', p: { handle: string; name: string; bio?: string; avatar?: AvatarConfig }): FAccount | string {
  const d = fd(ctx);
  const handle = String(p.handle ?? '').trim().toLowerCase().replace(/^@/, '');
  const err = handleError(d, handle);
  if (err) return err;
  const name = sanitizeText(p.name, FUNKEL.nameMax).trim();
  if (name.length < 1) return 'Bitte einen Anzeigenamen eingeben.';
  if (playerAccounts(d).length >= FUNKEL.maxPlayerAccounts) return `Höchstens ${FUNKEL.maxPlayerAccounts} Konten.`;
  const n = (ctx.state.counters['funkelKonto'] = (ctx.state.counters['funkelKonto'] ?? 0) + 1);
  const id = `u:p${n}`;
  const acc: FAccount = {
    id,
    handle,
    name,
    bio: sanitizeText(p.bio, FUNKEL.bioMax),
    kind,
    owner: 'player',
    avatar: p.avatar ?? { ...ctx.state.player.avatar },
    private: false,
    createdAt: ctx.now,
    verified: kind === 'zweit',
    audience: 0,
  };
  d.accounts[id] = acc;
  d.following[id] = [];
  d.milestones[id] = [];
  d.lastSeen[id] = ctx.now;
  d.prevSeen[id] = ctx.now;
  return acc;
}

/** Firmenkonto anlegen (Datenmodell für Etappe 7; noch ohne Bedienung) */
export function createFirmAccount(ctx: Ctx, p: { handle: string; name: string; ownerId: string; approvalMode?: 'vorab' | 'selbststaendig'; managerRole?: string | null }): FAccount | string {
  const d = fd(ctx);
  const err = handleError(d, p.handle);
  if (err) return err;
  const id = ctx.nextId('u:firma');
  const acc: FAccount = {
    id,
    handle: p.handle.toLowerCase(),
    name: p.name,
    bio: '',
    kind: 'firma',
    owner: p.ownerId === 'player' ? 'player' : p.ownerId,
    private: false,
    createdAt: ctx.now,
    verified: true,
    audience: 0,
    firm: { ownerId: p.ownerId, managerRole: p.managerRole ?? null, approvalMode: p.approvalMode ?? 'vorab' },
  };
  d.accounts[id] = acc;
  d.following[id] = [];
  return acc;
}

function sendConfirmMail(ctx: Ctx, acc: FAccount) {
  const mail = deliverMail(ctx, {
    kind: 'funkel-bestaetigung',
    fromName: FUNKEL.appName,
    fromAddress: FUNKEL.mailFrom,
    subject: `Bestätige dein ${FUNKEL.appName}-Konto @${acc.handle}`,
    body:
      `Hallo ${acc.name},\n\nwillkommen bei ${FUNKEL.appName}! Du hast ein Konto mit dieser Adresse angelegt:\n\n` +
      `@${acc.handle}\n\nTippe auf „Konto bestätigen“, um es freizuschalten. Danach kannst du posten, folgen und kommentieren.\n\n` +
      `Wenn du das nicht warst, ignoriere diese Mail einfach.\n\nDein ${FUNKEL.appName}-Team`,
    actions: [{ id: 'ok', label: 'Konto bestätigen', style: 'primaer', effect: 'funkel.bestaetigen', params: { account: acc.id } }],
  });
  return mail;
}

export const funkelModule: CoreModule<FunkelData> = {
  id: FUNKEL_ID,
  schemaVersion: 1,
  grammar: funkelGrammar,

  /** Neues Spiel ODER alter Spielstand aus Etappe 1: Konten der Welt anlegen und den Feed mit Beiträgen füllen */
  init(ctx) {
    const d = emptyFunkel();
    seedAccounts(d, ctx.state.world, ctx.now);
    seedPosts(ctx, d);
    ensureOperator(ctx);
    seedAds(ctx, d);
    seedDonations(ctx, d);
    return d;
  },

  migrations: {},

  onTick(ctx) {
    trendTick(ctx);
    botTick(ctx);
    moneyTick(ctx);
  },

  onDay(ctx) {
    botOnDay(ctx);
    fameOnDay(ctx);
    moneyOnDay(ctx);
  },

  archive(ctx) {
    archivePosts(ctx);
  },

  on: {
    'welt.ereignis': (ctx, e) => trendOn(ctx, e),
    ...botOn,
    /** Neue Follower → Meilensteine prüfen */
    'funkel.aktivitaet': (ctx, e) => {
      if (e.payload.type === 'follower') checkMilestones(ctx, fd(ctx), e.payload.account);
    },
    ...moneyOn,
  },

  effects: {
    'funkel.bestaetigen': (ctx, params) => {
      const d = fd(ctx);
      const acc = d.accounts[String(params.account)];
      if (!acc) return { ok: false, message: 'Dieses Konto gibt es nicht mehr.', consume: true };
      if (acc.verified) return { ok: false, message: 'Das Konto ist bereits bestätigt.', consume: true };
      acc.verified = true;
      ctx.emit('funkel.konto.bestaetigt', { account: acc.id });
      return { ok: true, message: `@${acc.handle} ist freigeschaltet. Viel Spaß bei ${FUNKEL.appName}!` };
    },
  },

  jobs: {
    ...postJobs,
    ...botJobs,
    ...moneyJobs,
  },

  commands: {
    registrieren(ctx, p: { handle: string; name: string; bio?: string }): FunkelResult {
      const d = fd(ctx);
      if (playerAccounts(d).some((a) => a.kind === 'privat')) return { ok: false, message: 'Du hast bereits ein Konto.' };
      const acc = newPlayerAccount(ctx, 'privat', p);
      if (typeof acc === 'string') return { ok: false, message: acc };
      d.active = acc.id;
      sendConfirmMail(ctx, acc);
      ctx.emit('funkel.konto.angelegt', { account: acc.id });
      return { ok: true, message: 'Konto angelegt. Bestätige es über die Mail in deinem Postfach.', id: acc.id };
    },
    bestaetigungErneut(ctx): FunkelResult {
      const acc = activeAccount(ctx);
      if (!acc || acc.verified) return { ok: false, message: 'Nichts zu bestätigen.' };
      sendConfirmMail(ctx, acc);
      return { ok: true, message: 'Bestätigungsmail erneut gesendet.' };
    },
    zweitkonto(ctx, p: { handle: string; name: string; bio?: string; avatar?: AvatarConfig }): FunkelResult {
      const d = fd(ctx);
      if (!playerAccounts(d).some((a) => a.kind === 'privat' && a.verified)) return { ok: false, message: 'Bestätige zuerst dein Hauptkonto.' };
      const acc = newPlayerAccount(ctx, 'zweit', p);
      if (typeof acc === 'string') return { ok: false, message: acc };
      d.active = acc.id;
      ctx.emit('funkel.konto.angelegt', { account: acc.id });
      return { ok: true, message: `Zweitkonto @${acc.handle} angelegt.`, id: acc.id };
    },
    wechseln(ctx, p: { id: string }): FunkelResult {
      const d = fd(ctx);
      if (!isPlayerAccount(d, p.id) || d.accounts[p.id].kind === 'firma') return { ok: false, message: 'Konto nicht gefunden.' };
      d.active = p.id;
      return { ok: true, message: `Angemeldet als @${d.accounts[p.id].handle}` };
    },
    /** App geöffnet: letzter Besuch (für „Neu seit deinem letzten Besuch“) */
    besuch(ctx, p: { id?: string }): FunkelResult {
      const d = fd(ctx);
      const id = p.id ?? d.active;
      if (!id || !isPlayerAccount(d, id)) return { ok: false, message: '' };
      const last = d.lastSeen[id] ?? ctx.now;
      if (ctx.now - last >= FUNKEL.newSinceMinutes) d.prevSeen[id] = last;
      d.lastSeen[id] = ctx.now;
      return { ok: true, message: '' };
    },
    profil(ctx, p: { as?: string; name?: string; bio?: string; handle?: string; avatar?: AvatarConfig }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      if (p.handle !== undefined && p.handle.toLowerCase() !== acc.handle) {
        const h = p.handle.trim().toLowerCase().replace(/^@/, '');
        const err = handleError(d, h, acc.id);
        if (err) return { ok: false, message: err };
        acc.handle = h;
      }
      if (p.name !== undefined) {
        const n = sanitizeText(p.name, FUNKEL.nameMax).trim();
        if (!n) return { ok: false, message: 'Der Anzeigename darf nicht leer sein.' };
        acc.name = n;
      }
      if (p.bio !== undefined) acc.bio = sanitizeText(p.bio, FUNKEL.bioMax);
      if (p.avatar) acc.avatar = p.avatar;
      return { ok: true, message: 'Profil gespeichert.' };
    },
    privat(ctx, p: { as?: string; value: boolean }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      acc.private = !!p.value;
      if (!acc.private) {
        // Offene Anfragen werden beim Wechsel auf öffentlich angenommen
        for (const r of d.requests.filter((x) => x.to === acc.id)) {
          acceptRequestRaw(d, r.from, r.to);
          addActivity(ctx, d, { account: acc.id, type: 'follower', actor: r.from });
        }
      }
      return { ok: true, message: acc.private ? 'Dein Konto ist jetzt privat.' : 'Dein Konto ist jetzt öffentlich.' };
    },
    folgen(ctx, p: { as?: string; target: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      if (!acc.verified) return { ok: false, message: 'Bestätige zuerst dein Konto.' };
      const res = followRaw(d, acc.id, p.target, ctx.now);
      if (res === 'fehler') return { ok: false, message: 'Folgen ist hier nicht möglich.' };
      if (res === 'folgt') {
        ctx.emit('funkel.gefolgt', { from: acc.id, to: p.target });
        const t = d.accounts[p.target];
        if (t.botId) ctx.remember(t.botId, 'funkel', `Spieler folgt auf Funkel (@${acc.handle})`, 1);
      }
      return { ok: true, message: res === 'folgt' ? 'Du folgst jetzt.' : 'Anfrage gesendet.' };
    },
    entfolgen(ctx, p: { as?: string; target: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      unfollowRaw(d, acc.id, p.target);
      return { ok: true, message: 'Du folgst nicht mehr.' };
    },
    /** Follower entfernen (z. B. bei privatem Konto) */
    followerEntfernen(ctx, p: { as?: string; target: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      unfollowRaw(d, p.target, acc.id);
      return { ok: true, message: 'Follower entfernt.' };
    },
    anfrageAnnehmen(ctx, p: { as?: string; from: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      if (!acceptRequestRaw(d, p.from, acc.id)) return { ok: false, message: 'Anfrage nicht gefunden.' };
      addActivity(ctx, d, { account: acc.id, type: 'follower', actor: p.from });
      return { ok: true, message: 'Anfrage bestätigt.' };
    },
    anfrageAblehnen(ctx, p: { as?: string; from: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      const before = d.requests.length;
      d.requests = d.requests.filter((r) => !(r.from === p.from && r.to === acc.id));
      return before === d.requests.length ? { ok: false, message: 'Anfrage nicht gefunden.' } : { ok: true, message: 'Anfrage abgelehnt.' };
    },
    blockieren(ctx, p: { as?: string; target: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc || p.target === acc.id || !d.accounts[p.target]) return { ok: false, message: 'Nicht möglich.' };
      blockRaw(d, acc.id, p.target);
      d.requests = d.requests.filter((r) => !(r.from === p.target && r.to === acc.id));
      return { ok: true, message: `@${d.accounts[p.target].handle} ist blockiert.` };
    },
    entblocken(ctx, p: { as?: string; target: string }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc) return { ok: false, message: 'Kein Konto.' };
      unblockRaw(d, acc.id, p.target);
      return { ok: true, message: 'Blockierung aufgehoben.' };
    },
    stumm(ctx, p: { as?: string; target: string; on: boolean }): FunkelResult {
      const d = fd(ctx);
      const acc = actingAccount(ctx, p.as);
      if (!acc || !d.accounts[p.target]) return { ok: false, message: 'Nicht möglich.' };
      setMuteRaw(d, acc.id, p.target, !!p.on);
      return { ok: true, message: p.on ? 'Stummgeschaltet: Beiträge erscheinen nicht mehr in deinem Feed.' : 'Stummschaltung aufgehoben.' };
    },
    einstellungen(ctx, p: { imagePreview?: boolean; dataSaver?: boolean }): FunkelResult {
      const d = fd(ctx);
      if (p.imagePreview !== undefined) d.prefs.imagePreview = !!p.imagePreview;
      if (p.dataSaver !== undefined) d.prefs.dataSaver = !!p.dataSaver;
      return { ok: true, message: 'Gespeichert.' };
    },
    ...postCommands,
    ...moneyCommands,
  },

  badge(state: GameState) {
    const d = state.modules[FUNKEL_ID]?.data as FunkelData | undefined;
    if (!d) return 0;
    let n = 0;
    for (const nt of state.notifications) if (nt.app === FUNKEL_ID && !nt.read) n += 1;
    return n;
  },

  blobs(state) {
    const d = state.modules[FUNKEL_ID]?.data as FunkelData | undefined;
    return d ? d.images.map((i) => i.id) : [];
  },

  reach(state, subject) {
    const d = state.modules[FUNKEL_ID]?.data as FunkelData | undefined;
    if (!d) return null;
    return subject === 'player' ? playerReach(state, d) : reachFor(state, d, subject);
  },
};

export { proActive };
