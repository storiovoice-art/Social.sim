/**
 * Postfach – Kernmodul (ohne UI): Mails, Ordner, Antworten, Aktionsmails.
 *
 * Aktionsmails: Eine Mail kann Knöpfe (MailAction) enthalten. Ein Knopf
 * verweist auf einen Effekt (Registry der Module, z. B. „rechnung.bezahlen“).
 * Der Befehl „aktion“ führt den Effekt über ctx.runEffect aus (das Ergebnis
 * geht als Ereignis „aktion.ausgefuehrt“ über den Bus) und markiert die Mail
 * als erledigt. Jede Aktion einer Mail wirkt genau einmal.
 */
import { ECONOMY, niceAmount } from '../../config/economy';
import { LIMITS } from '../../config/game';
import { BOTS } from '../../config/world';
import { QUICK_REPLIES, WELCOME_MAIL, mailGrammar } from '../../content/de/mail';
import { INTEREST_LABELS } from '../../content/de/names';
import { formatCents } from '../../core/format';
import type { CoreModule } from '../../core/module';
import { PLAYER_GIRO } from '../../core/newGame';
import type { Ctx } from '../../core/sim';
import { MIN_PER_DAY, formatDate } from '../../core/time';
import type { Bot, Cents, EmbedRef, GameTime, RelationKind } from '../../core/types';
import { isContact } from '../../core/world/bots';
import { botVars } from '../../core/world/worldModule';
import { botName } from '../../core/world/worldgen';
import type { BankData, Invoice } from '../kronbank/core';

export const MAIL_ID = 'postfach';

export type Folder = 'eingang' | 'gesendet' | 'papierkorb';
export type Tone = 'freundlich' | 'neutral' | 'kritisch';

export interface MailAction {
  id: string;
  label: string;
  style: 'primaer' | 'sekundaer' | 'gefahr';
  effect: string;
  params: Record<string, string | number>;
}

export interface Mail {
  id: string;
  folder: Folder;
  /** Ordner vor dem Löschen (für „Wiederherstellen“) */
  prevFolder?: Folder;
  kind: string;
  fromName: string;
  fromAddress: string;
  toAddress: string;
  botId?: string;
  companyId?: string;
  subject: string;
  body: string;
  time: GameTime;
  deletedAt?: GameTime;
  read: boolean;
  threadId: string;
  replyTo?: string;
  tone?: Tone;
  actions?: MailAction[];
  /** Erledigte Aktion (genau einmal) */
  actionDone?: { actionId: string; at: GameTime; message: string };
  quickReplies?: string[];
  answered?: boolean;
  /** Vorschaukarte (z. B. geteilter Funkel-Beitrag) */
  embed?: EmbedRef;
}

export interface MailData {
  mails: Mail[];
}

const data = (ctx: Ctx) => ctx.module<MailData>(MAIL_ID);

export function playerVars(ctx: Ctx) {
  const name = ctx.state.player.name;
  return { name, vorname: name.split(/\s+/)[0] || name };
}

export interface DeliverInput {
  kind: string;
  fromName: string;
  fromAddress: string;
  botId?: string;
  companyId?: string;
  subject: string;
  body: string;
  actions?: MailAction[];
  quickReplies?: string[];
  tone?: Tone;
  threadId?: string;
  replyTo?: string;
  silent?: boolean;
}

/** Stellt eine Mail in den Posteingang des Spielers zu */
export function deliverMail(ctx: Ctx, input: DeliverInput): Mail {
  const id = ctx.nextId('m');
  const mail: Mail = {
    id,
    folder: 'eingang',
    kind: input.kind,
    fromName: input.fromName,
    fromAddress: input.fromAddress,
    toAddress: ctx.state.player.email,
    botId: input.botId,
    companyId: input.companyId,
    subject: input.subject,
    body: input.body,
    time: ctx.now,
    read: false,
    threadId: input.threadId ?? id,
    replyTo: input.replyTo,
    tone: input.tone,
    actions: input.actions,
    quickReplies: input.quickReplies,
  };
  data(ctx).mails.push(mail);
  if (!input.silent) {
    ctx.notify({ app: MAIL_ID, title: input.fromName, body: input.subject, link: { app: MAIL_ID, route: 'mail', params: { id } } });
  }
  ctx.emit('mail.empfangen', { id, botId: input.botId ?? null, kind: input.kind });
  return mail;
}

/** Ton einer Bot-Nachricht aus Persönlichkeit, Beziehung und Reglern */
export function toneFor(ctx: Ctx, bot: Bot, stream: string): Tone {
  const rng = ctx.rng(stream);
  const p = bot.personality;
  const score = (p.friendliness - p.criticism) * 0.8 + ctx.factors.friendliness - ctx.factors.criticism + bot.memory.relation / 250 + (rng.next() - 0.5) * 0.5;
  if (score > 0.18) return 'freundlich';
  if (score < -0.18) return 'kritisch';
  return 'neutral';
}

function relationOf(ctx: Ctx, botId: string): RelationKind {
  return ctx.state.player.contacts.find((c) => c.botId === botId)?.relation ?? 'bekannt';
}

function botMailVars(ctx: Ctx, bot: Bot, extra: Record<string, unknown> = {}) {
  const rng = ctx.rng('mail.thema');
  const interest = rng.pick(bot.interests);
  return {
    vars: { spieler: playerVars(ctx), bot: botVars(bot), thema: INTEREST_LABELS[interest] ?? interest, ...extra },
    interest,
  };
}

/** Ein aktuelles Weltereignis, das ein Bot erwähnen könnte (bevorzugt aus seinem Umfeld) */
function recentEventFor(ctx: Ctx, bot: Bot) {
  const since = ctx.now - 2 * MIN_PER_DAY;
  const near = new Set([bot.id, ...bot.relations.friends, ...bot.relations.family, ...bot.relations.colleagues, bot.companyId ?? '']);
  let fallback = null;
  for (let i = ctx.state.events.length - 1; i >= 0; i--) {
    const e = ctx.state.events[i];
    if (e.time < since) break;
    if (e.actors.some((a) => near.has(a))) return e;
    if (!fallback && e.actors[0] !== bot.id) fallback = e;
  }
  return fallback;
}

export function sendContactMail(ctx: Ctx, bot: Bot): Mail {
  const tone = toneFor(ctx, bot, 'mail.ton');
  const relation = relationOf(ctx, bot.id);
  const ev = ctx.rng('mail.ereignis').chance(0.55) ? recentEventFor(ctx, bot) : null;
  const { vars, interest } = botMailVars(ctx, bot, ev ? { ereignis: { text: ev.text } } : {});
  const tags = [tone, relation, `i:${interest}`, ...(ev ? ['ereignis'] : [])];
  const subject = ctx.text('k.betreff', vars, tags);
  const body = ctx.text('k.text', vars, tags);
  bot.memory.lastContact = ctx.now;
  ctx.incDaily('kontaktMail');
  ctx.remember(bot.id, 'mail', `Mail an den Spieler: ${subject}`);
  return deliverMail(ctx, { kind: 'kontakt', fromName: botName(bot), fromAddress: bot.email, botId: bot.id, subject, body, tone, quickReplies: [...QUICK_REPLIES[tone]] });
}

export function sendGiftMail(ctx: Ctx, bot: Bot, amount: Cents, start = false): Mail {
  const tone: Tone = start ? 'freundlich' : toneFor(ctx, bot, 'mail.ton');
  const relation = relationOf(ctx, bot.id);
  const { vars } = botMailVars(ctx, bot, { betrag: formatCents(amount) });
  const tags = [tone, relation, ...(start ? ['start'] : [])];
  const giftId = ctx.nextId('gs');
  bot.memory.lastMoney = ctx.now;
  bot.memory.lastContact = ctx.now;
  ctx.remember(bot.id, 'geschenk-angeboten', `${formatCents(amount)} angeboten`);
  return deliverMail(ctx, {
    kind: 'geschenk',
    fromName: botName(bot),
    fromAddress: bot.email,
    botId: bot.id,
    subject: ctx.text('g.betreff', vars, tags),
    body: ctx.text('g.text', vars, tags),
    tone,
    actions: [
      { id: 'annehmen', label: `${formatCents(amount)} annehmen`, style: 'primaer', effect: 'geschenk.annehmen', params: { botId: bot.id, amount, giftId } },
      { id: 'ablehnen', label: 'Ablehnen', style: 'sekundaer', effect: 'geschenk.ablehnen', params: { botId: bot.id, giftId } },
    ],
  });
}

function invoiceMail(ctx: Ctx, inv: Invoice, reminder: boolean): Mail | null {
  const company = ctx.company(inv.companyId);
  if (!company) return null;
  const vars = {
    spieler: playerVars(ctx),
    firma: { name: company.name },
    betrag: formatCents(inv.amount),
    faellig: formatDate(inv.due),
    titel: inv.title,
    nummer: inv.number,
  };
  const subject = reminder ? `Zahlungserinnerung: ${inv.number}` : ctx.text('r.betreff', vars);
  return deliverMail(ctx, {
    kind: reminder ? 'mahnung' : 'rechnung',
    fromName: company.name,
    fromAddress: company.email,
    companyId: company.id,
    subject,
    body: ctx.text(reminder ? 'r.erinnerung' : 'r.text', vars),
    actions: [{ id: 'bezahlen', label: `${formatCents(inv.amount)} bezahlen`, style: 'primaer', effect: 'rechnung.bezahlen', params: { invoiceId: inv.id } }],
  });
}

function findMail(ctx: Ctx, id: string): Mail | undefined {
  return data(ctx).mails.find((m) => m.id === id);
}

export type MailResult = { ok: boolean; message: string; id?: string };

export const mailModule: CoreModule<MailData> = {
  id: MAIL_ID,
  schemaVersion: 1,
  grammar: mailGrammar,
  init: () => ({ mails: [] }),

  onNewGame(ctx) {
    const pv = playerVars(ctx);
    const fill = (s: string) => s.replace('{vorname}', pv.vorname).replace('{adresse}', ctx.state.player.email);
    deliverMail(ctx, { kind: 'willkommen', fromName: WELCOME_MAIL.fromName, fromAddress: WELCOME_MAIL.fromAddress, subject: WELCOME_MAIL.subject, body: fill(WELCOME_MAIL.body), silent: true });
    ctx.schedule(ctx.now + 100, 'postfach.startGeschenk', {});
  },

  jobs: {
    'postfach.startGeschenk': (ctx) => {
      const c = ctx.state.player.contacts.find((x) => x.relation === 'familie') ?? ctx.state.player.contacts[0];
      const bot = c && ctx.bot(c.botId);
      if (!bot) return;
      sendGiftMail(ctx, bot, niceAmount(ECONOMY.welcomeGift * ctx.factors.income, 500), true);
    },
    'postfach.botAntwort': (ctx, p: { botId: string; mailId: string }) => {
      const bot = ctx.bot(p.botId);
      const orig = findMail(ctx, p.mailId);
      if (!bot || !orig) return;
      const tone = toneFor(ctx, bot, 'mail.antwortton');
      const { vars } = botMailVars(ctx, bot, { betreff: orig.subject.replace(/^(Re:\s*)+/, '') });
      const tags = [tone, relationOf(ctx, bot.id)];
      deliverMail(ctx, { kind: 'antwort', fromName: botName(bot), fromAddress: bot.email, botId: bot.id, subject: ctx.text('a.betreff', vars, tags), body: ctx.text('a.text', vars, tags), tone, threadId: orig.threadId, replyTo: orig.id });
    },
    'postfach.dankMail': (ctx, p: { botId: string; amount: number }) => {
      const bot = ctx.bot(p.botId);
      if (!bot) return;
      const tone = toneFor(ctx, bot, 'mail.ton');
      const { vars } = botMailVars(ctx, bot, { betrag: formatCents(p.amount) });
      deliverMail(ctx, { kind: 'dank', fromName: botName(bot), fromAddress: bot.email, botId: bot.id, subject: 'Danke!', body: ctx.text('dank.text', vars, [tone, relationOf(ctx, bot.id)]), tone });
    },
    'postfach.geschenkAbgelehnt': (ctx, p: { botId: string }) => {
      const bot = ctx.bot(p.botId);
      if (!bot) return;
      const tone = toneFor(ctx, bot, 'mail.ton');
      const { vars } = botMailVars(ctx, bot);
      deliverMail(ctx, { kind: 'antwort', fromName: botName(bot), fromAddress: bot.email, botId: bot.id, subject: 'Okay', body: `${ctx.text('k.anrede', vars, [tone])}\n\n${ctx.text('g.abgelehnt', vars, [tone])}\n\n${bot.firstName}`, tone });
    },
  },

  effects: {
    'geschenk.annehmen': (ctx, params, meta) => {
      const bot = ctx.bot(String(params.botId));
      if (!bot) return { ok: false, message: 'Absender nicht gefunden.', consume: true };
      // Doppelte Absicherung: gibt es schon eine Buchung zu dieser Mail?
      if (ctx.state.ledger.txns.some((t) => t.source.kind === 'mail' && t.source.ref === meta.ref)) return { ok: false, message: 'Dieses Geschenk wurde bereits angenommen.', consume: true };
      const amount = Number(params.amount);
      const res = ctx.transfer({ from: bot.accountId, to: PLAYER_GIRO, amount, purpose: `Geschenk von ${botName(bot)}`, category: 'geschenk', source: { kind: 'mail', ref: meta.ref, app: MAIL_ID } });
      if (!res.ok) return { ok: false, message: `${bot.firstName} kann das Geld gerade nicht überweisen.`, consume: true };
      ctx.remember(bot.id, 'geschenk-angenommen', `Spieler hat ${formatCents(amount)} angenommen`, 4);
      return { ok: true, message: `${formatCents(amount)} wurden deinem Girokonto gutgeschrieben.` };
    },
    'geschenk.ablehnen': (ctx, params) => {
      const bot = ctx.bot(String(params.botId));
      if (bot) {
        ctx.remember(bot.id, 'geschenk-abgelehnt', 'Spieler hat das Geschenk abgelehnt', -2);
        ctx.schedule(ctx.now + 45, 'postfach.geschenkAbgelehnt', { botId: bot.id });
      }
      return { ok: true, message: 'Geschenk abgelehnt.' };
    },
  },

  on: {
    'rechnung.erstellt': (ctx, e) => {
      const inv = ctx.module<BankData>('kronbank').invoices.find((i) => i.id === e.payload.invoiceId);
      if (inv) invoiceMail(ctx, inv, false);
    },
    'rechnung.erinnerung': (ctx, e) => {
      const inv = ctx.module<BankData>('kronbank').invoices.find((i) => i.id === e.payload.invoiceId);
      if (inv) invoiceMail(ctx, inv, true);
    },
    'rechnung.bezahlt': (ctx, e) => {
      // Alle Mails zu dieser Rechnung (Rechnung + Erinnerung) gelten als erledigt
      for (const m of data(ctx).mails) {
        const a = m.actions?.find((x) => x.effect === 'rechnung.bezahlen' && x.params.invoiceId === e.payload.invoiceId);
        if (a && !m.actionDone) m.actionDone = { actionId: a.id, at: ctx.now, message: 'Rechnung bezahlt.' };
      }
    },
    'kronbank.ueberweisungGesendet': (ctx, e) => {
      const bot = ctx.bot(e.payload.botId);
      if (!bot) return;
      const rng = ctx.rng('mail.dank');
      ctx.schedule(ctx.now + rng.int(BOTS.replyDelayMin, BOTS.replyDelayMax), 'postfach.dankMail', { botId: bot.id, amount: e.payload.amount });
    },
  },

  commands: {
    lesen(ctx, p: { id: string; read?: boolean }): MailResult {
      const m = findMail(ctx, p.id);
      if (!m) return { ok: false, message: 'Mail nicht gefunden.' };
      m.read = p.read ?? true;
      return { ok: true, message: m.read ? 'Als gelesen markiert.' : 'Als ungelesen markiert.' };
    },
    alleGelesen(ctx): MailResult {
      for (const m of data(ctx).mails) if (m.folder === 'eingang') m.read = true;
      return { ok: true, message: 'Alle als gelesen markiert.' };
    },
    loeschen(ctx, p: { id: string }): MailResult {
      const d = data(ctx);
      const m = findMail(ctx, p.id);
      if (!m) return { ok: false, message: 'Mail nicht gefunden.' };
      if (m.folder === 'papierkorb') {
        d.mails = d.mails.filter((x) => x.id !== m.id);
        return { ok: true, message: 'Endgültig gelöscht.' };
      }
      m.prevFolder = m.folder;
      m.folder = 'papierkorb';
      m.deletedAt = ctx.now;
      m.read = true;
      return { ok: true, message: 'In den Papierkorb verschoben.' };
    },
    wiederherstellen(ctx, p: { id: string }): MailResult {
      const m = findMail(ctx, p.id);
      if (!m || m.folder !== 'papierkorb') return { ok: false, message: 'Mail nicht im Papierkorb.' };
      m.folder = m.prevFolder ?? 'eingang';
      delete m.deletedAt;
      return { ok: true, message: 'Wiederhergestellt.' };
    },
    papierkorbLeeren(ctx): MailResult {
      const d = data(ctx);
      d.mails = d.mails.filter((m) => m.folder !== 'papierkorb');
      return { ok: true, message: 'Papierkorb geleert.' };
    },
    antworten(ctx, p: { id: string; text: string }): MailResult {
      const orig = findMail(ctx, p.id);
      const text = (p.text ?? '').trim();
      if (!orig) return { ok: false, message: 'Mail nicht gefunden.' };
      if (!text) return { ok: false, message: 'Die Antwort ist leer.' };
      const id = ctx.nextId('m');
      const subject = orig.subject.startsWith('Re:') ? orig.subject : `Re: ${orig.subject}`;
      data(ctx).mails.push({
        id, folder: 'gesendet', kind: 'gesendet', fromName: ctx.state.player.name, fromAddress: ctx.state.player.email,
        toAddress: orig.fromAddress, botId: orig.botId, companyId: orig.companyId, subject, body: text, time: ctx.now,
        read: true, threadId: orig.threadId, replyTo: orig.id,
      });
      orig.answered = true;
      orig.read = true;
      if (orig.botId) {
        const bot = ctx.bot(orig.botId);
        if (bot) {
          ctx.remember(bot.id, 'antwort-erhalten', `Spieler hat geantwortet: ${text.slice(0, 60)}`, 2);
          bot.memory.lastContact = ctx.now;
          const rng = ctx.rng('mail.antwortzeit');
          if (rng.chance(0.75)) ctx.schedule(ctx.now + rng.int(BOTS.replyDelayMin, BOTS.replyDelayMax), 'postfach.botAntwort', { botId: bot.id, mailId: id });
        }
      }
      ctx.emit('mail.gesendet', { id, to: orig.fromAddress, botId: orig.botId ?? null });
      return { ok: true, message: 'Antwort gesendet.', id };
    },
    /** Neue Mail an einen Kontakt (z. B. „Per E-Mail senden“ aus Funkel) */
    senden(ctx, p: { botId: string; subject: string; body: string; embed?: EmbedRef }): MailResult {
      const bot = ctx.bot(p.botId);
      const subject = String(p.subject ?? '').trim().slice(0, 120);
      const body = String(p.body ?? '').trim().slice(0, 4000);
      if (!bot) return { ok: false, message: 'Empfänger nicht gefunden.' };
      if (!subject && !body && !p.embed) return { ok: false, message: 'Die Mail ist leer.' };
      const id = ctx.nextId('m');
      data(ctx).mails.push({
        id, folder: 'gesendet', kind: 'gesendet', fromName: ctx.state.player.name, fromAddress: ctx.state.player.email,
        toAddress: bot.email, botId: bot.id, subject: subject || '(ohne Betreff)', body, time: ctx.now, read: true, threadId: id,
        ...(p.embed ? { embed: { app: p.embed.app, type: p.embed.type, id: p.embed.id } } : {}),
      });
      bot.memory.lastContact = ctx.now;
      ctx.remember(bot.id, 'mail', `Mail vom Spieler: ${subject}`, 1);
      const rng = ctx.rng('mail.antwortzeit');
      if (rng.chance(0.6)) ctx.schedule(ctx.now + rng.int(BOTS.replyDelayMin, BOTS.replyDelayMax), 'postfach.botAntwort', { botId: bot.id, mailId: id });
      ctx.emit('mail.gesendet', { id, to: bot.email, botId: bot.id });
      return { ok: true, message: `Mail an ${botName(bot)} gesendet.`, id };
    },
    aktion(ctx, p: { id: string; actionId: string }): MailResult {
      const m = findMail(ctx, p.id);
      if (!m) return { ok: false, message: 'Mail nicht gefunden.' };
      if (m.actionDone) return { ok: false, message: 'Diese Aktion wurde bereits ausgeführt.' };
      const action = m.actions?.find((a) => a.id === p.actionId);
      if (!action) return { ok: false, message: 'Aktion nicht gefunden.' };
      const res = ctx.runEffect(action.effect, action.params, { ref: m.id, app: MAIL_ID });
      if (res.ok || res.consume) m.actionDone = { actionId: action.id, at: ctx.now, message: res.message };
      m.read = true;
      return { ok: res.ok, message: res.message };
    },
  },

  botActions: [
    {
      id: 'kontaktMail',
      weight(ctx, bot) {
        if (!isContact(ctx, bot.id)) return 0;
        if (bot.memory.lastContact !== null && ctx.now - bot.memory.lastContact < BOTS.mailCooldownMinutes) return 0;
        if (ctx.daily('kontaktMail') >= Math.ceil(BOTS.maxPlayerMailsPerDay * ctx.factors.pushiness)) return 0;
        const closeness = 0.6 + Math.max(0, bot.memory.relation) / 100;
        return BOTS.actionWeights.kontaktMail * ctx.factors.chatActivity * ctx.factors.pushiness * (0.4 + bot.personality.activity) * closeness;
      },
      run(ctx, bot) {
        sendContactMail(ctx, bot);
        return true;
      },
    },
    {
      id: 'geschenkMail',
      weight(ctx, bot) {
        if (!isContact(ctx, bot.id) || bot.memory.relation < 25) return 0;
        if (bot.memory.lastMoney !== null && ctx.now - bot.memory.lastMoney < BOTS.moneyCooldownMinutes) return 0;
        const kind = 0.4 + bot.personality.friendliness + ctx.factors.friendliness * 1.5;
        return BOTS.actionWeights.geschenkMail * ctx.factors.chatActivity * Math.max(0.05, kind);
      },
      run(ctx, bot) {
        const rng = ctx.rng('mail.geschenk');
        const amount = niceAmount((ECONOMY.botGiftMin + rng.next() * (ECONOMY.botGiftMax - ECONOMY.botGiftMin)) * ctx.factors.income, 500);
        if (ctx.state.ledger.accounts[bot.accountId].balance < amount) return false;
        sendGiftMail(ctx, bot, amount);
        return true;
      },
    },
  ],

  badge(state) {
    const d = state.modules[MAIL_ID]?.data as MailData | undefined;
    return d ? d.mails.reduce((n, m) => n + (m.folder === 'eingang' && !m.read ? 1 : 0), 0) : 0;
  },

  archive(ctx) {
    const d = data(ctx);
    const cut = ctx.now - LIMITS.mailTrashDays * MIN_PER_DAY;
    d.mails = d.mails.filter((m) => !(m.folder === 'papierkorb' && (m.deletedAt ?? m.time) < cut));
    if (d.mails.length > LIMITS.mailMax) {
      // älteste gelesene Mails ohne offene Aktion entfernen
      const removable = d.mails.filter((m) => m.read && (!m.actions || m.actionDone)).sort((a, b) => a.time - b.time);
      const drop = new Set(removable.slice(0, d.mails.length - LIMITS.mailMax).map((m) => m.id));
      d.mails = d.mails.filter((m) => !drop.has(m.id));
    }
  },
};

export function unreadCount(d: MailData): number {
  return d.mails.reduce((n, m) => n + (m.folder === 'eingang' && !m.read ? 1 : 0), 0);
}
