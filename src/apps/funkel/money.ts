/**
 * Funkel – Werbung, Pro-Abo und Spendenaufrufe.
 *
 * - Anzeigen: allgemeines Format (Auftraggeber, Beitrag, Zielgruppe, Budget,
 *   Laufzeit). Firmen der Welt schalten sie; Etappe 7 nutzt `createAd` für
 *   Kampagnen des Spielers.
 * - Funkel Pro: läuft über das Abo-System (Etappe 1) und das Ledger, ist in
 *   der Bank sichtbar und dort kündbar. Nach der Kündigung gilt Pro bis zum
 *   Ende des bezahlten Monats.
 * - Spendenaufrufe: jede Spende ist eine echte Ledger-Buchung (Spieler-Aufrufe
 *   gehen auf das Girokonto). Das Ziel löst genau einmal Ereignis,
 *   Benachrichtigung und Glückwünsche aus.
 */
import { niceAmount } from '../../config/economy';
import { FUNKEL } from '../../config/funkel';
import { formatCents } from '../../core/format';
import { openAccount } from '../../core/ledger';
import type { BusEvent } from '../../core/module';
import { PLAYER_GIRO } from '../../core/newGame';
import type { Rng } from '../../core/rng';
import type { Ctx } from '../../core/sim';
import { cancelSubscription, createSubscription, processSubscriptions } from '../../core/subscriptions';
import { MIN_PER_DAY } from '../../core/time';
import type { Bot, Cents, Company, GameState, Subscription } from '../../core/types';
import { botAccountId, companyAccountId, followersOf, funkelData, FUNKEL_ID, isPlayerAccount } from './accounts';
import { addActivity } from './activity';
import { createComment, createPost, postById } from './posts';
import type { Ad, Donation, Donor, FunkelData } from './types';

const A = FUNKEL.ads;
const DN = FUNKEL.donations;
type Res = { ok: boolean; message: string; id?: string };

const fdata = (ctx: Ctx) => ctx.module<FunkelData>(FUNKEL_ID);

// ================================================================== Betreiber-Konto
/** Ledger-Konto des (fiktiven) Betreibers, Empfänger des Pro-Abos */
export function ensureOperator(ctx: Ctx): string {
  const id = FUNKEL.operatorAccountId;
  if (!ctx.state.ledger.accounts[id]) {
    openAccount(ctx.state.ledger, { id, owner: 'extern:funkel', kind: 'extern', name: FUNKEL.operatorName, time: ctx.now, prefix: 'XF' });
  }
  return id;
}

// ================================================================== Pro-Abo
/** Monatspreis abhängig vom Preis-Regler (Geld-Schwierigkeit) */
export function proPrice(prices: number): Cents {
  return Math.max(99, niceAmount(FUNKEL.pro.price * prices, 100) - 1);
}

export function proSubscription(state: GameState): Subscription | undefined {
  const d = funkelData(state);
  return d.proSub ? state.subscriptions.find((s) => s.id === d.proSub) : undefined;
}

/** Pro aktiv: Abo läuft, oder gekündigt und der bezahlte Monat ist noch nicht vorbei */
export function proActive(state: GameState): boolean {
  const sub = proSubscription(state);
  if (!sub || sub.payments === 0) return false;
  if (sub.status === 'aktiv') return true;
  if (sub.status === 'gekuendigt') return state.now < sub.nextDue;
  return false;
}

// ================================================================== Anzeigen
export interface NewAd {
  sponsor: string;
  post: string;
  interests: string[];
  budget: Cents;
  days: number;
}

/** Allgemeines Anzeigenformat (auch für Kampagnen in Etappe 7) */
export function createAd(ctx: Ctx, d: FunkelData, input: NewAd): Ad {
  const ad: Ad = {
    id: ctx.nextId('fw'),
    sponsor: input.sponsor,
    post: input.post,
    target: { interests: input.interests.slice() },
    budget: input.budget,
    spent: 0,
    start: ctx.now,
    end: ctx.now + Math.round(input.days * MIN_PER_DAY),
    impressions: 0,
  };
  const post = postById(d, input.post);
  if (post) post.ad = ad.id;
  d.ads.push(ad);
  return ad;
}

function companyAd(ctx: Ctx, d: FunkelData, c: Company, rng: Rng): Ad {
  const author = companyAccountId(c.id);
  const text = ctx.text('fk.anzeige', { firma: c.name }, ['branche:' + c.industry]);
  const motif = A.industryMotif[c.industry] ?? 'alltag';
  const withImage = rng.chance(0.65);
  const post = createPost(
    ctx,
    d,
    { author, kind: withImage ? 'bild' : 'kurz', text, image: withImage ? `beitrag/${motif}-${rng.int(1, 6)}` : undefined, motifs: withImage ? [motif as any] : [], mood: 'positiv' },
    { silent: true },
  );
  const budget = niceAmount(A.budgetMin + rng.next() * (A.budgetMax - A.budgetMin), 1000);
  return createAd(ctx, d, { sponsor: author, post: post.id, interests: A.industryTargets[c.industry] ?? [], budget, days: A.durationDays });
}

function liveAds(d: FunkelData, now: number): Ad[] {
  return d.ads.filter((a) => a.start <= now && a.end > now && a.spent < a.budget);
}

/** Anzeigen auffüllen, Budget verbrauchen, alte entfernen */
export function adsTick(ctx: Ctx, d: FunkelData): void {
  const rng = ctx.rng('funkel.werbung');
  const hours = A.checkEvery / 60;
  for (const ad of liveAds(d, ctx.now)) {
    const spend = Math.round((ad.budget / (A.durationDays * 24)) * hours * (0.6 + rng.next() * 0.8) * ctx.factors.feedActivity);
    const real = Math.min(ad.budget - ad.spent, Math.max(1, spend));
    ad.spent += real;
    // Tausend-Kontakt-Preis rund 8 €
    ad.impressions += Math.round((real * 1000) / 800);
  }
  const live = liveAds(d, ctx.now);
  const busy = new Set(live.map((a) => a.sponsor));
  if (live.filter((a) => a.sponsor.startsWith('u:') && d.accounts[a.sponsor]?.kind === 'firma').length < A.activeCompanyAds) {
    const free = ctx.state.world.companies.filter((c) => !busy.has(companyAccountId(c.id)) && d.accounts[companyAccountId(c.id)]);
    if (free.length) companyAd(ctx, d, rng.pick(free), rng);
  }
  const cut = ctx.now - A.keepEndedDays * MIN_PER_DAY;
  if (d.ads.some((a) => a.end < cut)) d.ads = d.ads.filter((a) => a.end >= cut);
}

/** Startbestand: einige Anzeigen (neues Spiel oder erster Start von Funkel) */
export function seedAds(ctx: Ctx, d: FunkelData): void {
  const rng = ctx.rng('funkel.werbung');
  const companies = rng.sample(ctx.state.world.companies.filter((c) => d.accounts[companyAccountId(c.id)]), A.activeCompanyAds);
  for (const c of companies) companyAd(ctx, d, c, rng);
}

// ================================================================== Spendenaufrufe
export function donationById(d: FunkelData, id: string | undefined): Donation | undefined {
  return id ? d.donations.find((x) => x.id === id) : undefined;
}

export function donationOpen(dn: Donation, now: number): boolean {
  return dn.status === 'aktiv' && now < dn.end;
}

function donationPost(ctx: Ctx, d: FunkelData, dn: Donation, text: string): void {
  const post = createPost(ctx, d, { author: dn.account, kind: 'kurz', text, donation: dn.id, embed: { app: FUNKEL_ID, type: 'spende', id: dn.id }, mood: 'positiv' });
  dn.post = post.id;
}

function newDonation(ctx: Ctx, d: FunkelData, input: { account: string; purpose: string; goal: Cents; days: number; payTo: string }): Donation {
  const dn: Donation = {
    id: ctx.nextId('fs'),
    account: input.account,
    purpose: input.purpose,
    goal: input.goal,
    raised: 0,
    start: ctx.now,
    end: ctx.now + Math.round(input.days * MIN_PER_DAY),
    status: 'aktiv',
    payTo: input.payTo,
    donors: [],
  };
  d.donations.push(dn);
  ctx.schedule(dn.end, 'funkel.spendeEnde', { id: dn.id });
  return dn;
}

function purposeLine(name: string, message: string, dn: Donation): string {
  const msg = message ? `: ${message}` : '';
  const line = `Funkel-Spende von ${name}${msg} („${dn.purpose}“)`;
  return line.length > 140 ? line.slice(0, 139) + '…' : line;
}

/**
 * Bucht eine Spende (Ledger) und trägt sie ein. `from` ist ein Ledger-Konto,
 * `account` das Funkel-Konto des Spenders (für die Anzeige).
 */
export function bookDonation(
  ctx: Ctx,
  d: FunkelData,
  dn: Donation,
  input: { from: string; account?: string; name: string; botId?: string; amount: Cents; message: string },
): { ok: true; donor: Donor } | { ok: false; message: string } {
  if (!donationOpen(dn, ctx.now)) return { ok: false, message: 'Dieser Spendenaufruf ist beendet.' };
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return { ok: false, message: 'Bitte einen Betrag eingeben.' };
  if (input.from === dn.payTo) return { ok: false, message: 'Du kannst nicht an dich selbst spenden.' };
  const message = input.message.trim().slice(0, DN.messageMax);
  const res = ctx.transfer({
    from: input.from,
    to: dn.payTo,
    amount: input.amount,
    purpose: purposeLine(input.name, message, dn),
    category: 'spende',
    source: { kind: 'spende', ref: dn.id, app: FUNKEL_ID },
  });
  if (!res.ok) return { ok: false, message: res.message };
  const donor: Donor = { from: input.from, name: input.name, amount: input.amount, message, time: ctx.now, txn: res.txn.id };
  if (input.botId) donor.botId = input.botId;
  dn.donors.push(donor);
  dn.raised += input.amount;
  if (isPlayerAccount(d, dn.account)) {
    addActivity(ctx, d, { account: dn.account, type: 'spende', actor: input.account, donation: dn.id, amount: input.amount, text: message || `für „${dn.purpose}“` });
  }
  ctx.emit('funkel.spende', { donation: dn.id, amount: input.amount, from: input.from });
  if (dn.reachedAt === undefined && dn.raised >= dn.goal) goalReached(ctx, d, dn);
  return { ok: true, donor };
}

/** Ziel erreicht: genau einmal (reachedAt) */
function goalReached(ctx: Ctx, d: FunkelData, dn: Donation): void {
  dn.reachedAt = ctx.now;
  const acc = d.accounts[dn.account];
  const player = isPlayerAccount(d, dn.account);
  if (player) {
    ctx.notify({
      app: FUNKEL_ID,
      kind: 'spende',
      title: 'Spendenziel erreicht! 🎉',
      body: `${formatCents(dn.raised)} für „${dn.purpose}“`,
      link: { app: FUNKEL_ID, route: 'spende', params: { id: dn.id, konto: dn.account } },
    });
    ctx.worldEvent({
      type: 'funkel_spendenziel',
      tags: ['funkel', 'spende', 'spieler'],
      actors: ['player'],
      text: `@${acc?.handle ?? ''} hat das Spendenziel „${dn.purpose}“ erreicht.`,
      data: { donation: dn.id, raised: dn.raised },
    });
  }
  ctx.emit('funkel.spendenziel', { donation: dn.id, player });
  // Glückwunsch-Kommentare (Spender zuerst)
  if (!dn.post) return;
  const rng = ctx.rng('funkel.spendenziel');
  const ids = [...new Set(dn.donors.map((x) => x.botId).filter(Boolean) as string[])];
  const others = followersOf(d, dn.account).map((id) => d.accounts[id]?.botId).filter((x): x is string => !!x && !ids.includes(x));
  const pick = [...rng.shuffle(ids), ...rng.shuffle(others)].filter((b) => botAccountId(b) !== dn.account).slice(0, DN.congrats);
  for (const bot of pick) ctx.schedule(ctx.now + rng.int(5, 120), 'funkel.spendeGlueckwunsch', { id: dn.id, bot });
}

function endDonation(ctx: Ctx, d: FunkelData, dn: Donation): void {
  if (dn.status === 'beendet') return;
  dn.status = 'beendet';
  dn.end = Math.min(dn.end, ctx.now);
  if (isPlayerAccount(d, dn.account)) {
    ctx.notify({
      app: FUNKEL_ID,
      kind: 'spende',
      title: 'Spendenaufruf beendet',
      body: `${formatCents(dn.raised)} von ${dn.donors.length} ${dn.donors.length === 1 ? 'Person' : 'Personen'} – das Geld liegt auf deinem Girokonto.`,
      link: { app: FUNKEL_ID, route: 'spende', params: { id: dn.id, konto: dn.account } },
    });
  }
  ctx.emit('funkel.spendeBeendet', { donation: dn.id });
}

/** Wahrscheinlichkeit/Rate der Bot-Spenden für einen Aufruf des Spielers (pro Stunde) */
export function playerDonationRate(ctx: Ctx, d: FunkelData, dn: Donation): number {
  const followers = followersOf(d, dn.account).length + (d.accounts[dn.account]?.audience ?? 0);
  const fame = 0.4 + Math.log10(followers + 1) * 0.6;
  const post = postById(d, dn.post);
  const buzz = post ? 1 + Math.min(1.5, Math.log10(post.likes + post.comments * 3 + 1) / 2) : 1;
  return (DN.botDonationsPerDay / 24) * fame * buzz * ctx.factors.feedActivity * (0.6 + ctx.factors.friendliness * 0.8 + 0.2);
}

/** Wer spendet? Follower und Kontakte bevorzugt, sonst Fremde (Reichweite) */
function pickDonor(ctx: Ctx, d: FunkelData, dn: Donation, rng: Rng): Bot | undefined {
  const state = ctx.state;
  const contacts = new Set(state.player.contacts.map((c) => c.botId));
  const followerBots = followersOf(d, dn.account).map((id) => d.accounts[id]?.botId).filter(Boolean) as string[];
  const pool = new Set<string>(followerBots);
  if (isPlayerAccount(d, dn.account)) for (const c of contacts) pool.add(c);
  const owner = d.accounts[dn.account]?.botId;
  if (owner) pool.delete(owner);
  if (pool.size && rng.chance(0.75)) {
    const bots = [...pool].map((id) => ctx.bot(id)).filter(Boolean) as Bot[];
    // Wer schon gespendet hat, spendet seltener noch einmal
    const given = new Map<string, number>();
    for (const x of dn.donors) if (x.botId) given.set(x.botId, (given.get(x.botId) ?? 0) + 1);
    return rng.weighted(bots, (b) => (1 + Math.max(0, b.memory.relation) / 20 + (contacts.has(b.id) ? 2 : 0) + b.personality.friendliness) / (1 + 4 * (given.get(b.id) ?? 0)));
  }
  const all = state.world.bots.filter((b) => b.id !== owner);
  return all.length ? rng.pick(all) : undefined;
}

function botAmount(ctx: Ctx, bot: Bot, rng: Rng): Cents {
  const rel = Math.max(0, bot.memory.relation) / 100;
  const raw = (DN.amountMin + Math.pow(rng.next(), 2) * (DN.amountMax - DN.amountMin)) * ctx.factors.income * (1 + rel) * (0.8 + bot.personality.friendliness * 0.4);
  return niceAmount(raw, raw < 1000 ? 100 : 500);
}

function botDonate(ctx: Ctx, d: FunkelData, dn: Donation, bot: Bot, rng: Rng): boolean {
  const message = rng.chance(0.8) ? ctx.text('fk.spende.nachricht', {}, []) : '';
  const res = bookDonation(ctx, d, dn, { from: bot.accountId, account: botAccountId(bot.id), name: `${bot.firstName} ${bot.lastName}`, botId: bot.id, amount: botAmount(ctx, bot, rng), message });
  if (res.ok && isPlayerAccount(d, dn.account)) ctx.remember(bot.id, 'funkel', `Für den Spendenaufruf „${dn.purpose}“ gespendet`, 1);
  return res.ok;
}

/** Bots starten eigene Spendenaufrufe */
function botCampaign(ctx: Ctx, d: FunkelData, rng: Rng, time = ctx.now): void {
  const bots = ctx.state.world.bots.filter((b) => d.accounts[botAccountId(b.id)] && !d.accounts[botAccountId(b.id)].private);
  const bot = rng.weighted(bots, (b) => 1 + b.fame / 20 + b.personality.friendliness);
  if (!bot) return;
  const account = botAccountId(bot.id);
  if (d.donations.some((x) => x.account === account && x.status === 'aktiv')) return;
  const purpose = ctx.text('fk.spende.zweck', {}, bot.interests.map((i) => 'i:' + i));
  const goal = niceAmount((DN.botGoalMin + Math.pow(rng.next(), 1.5) * (DN.botGoalMax - DN.botGoalMin)) * ctx.factors.income, 5000);
  const dn = newDonation(ctx, d, { account, purpose, goal, days: rng.int(DN.botCampaignDaysMin, DN.botCampaignDaysMax), payTo: bot.accountId });
  dn.start = time;
  donationPost(ctx, d, dn, ctx.text('fk.spende.aufruf', { zweck: purpose }));
}

export function seedDonations(ctx: Ctx, d: FunkelData): void {
  const rng = ctx.rng('funkel.spendenaufrufe');
  for (let i = 0; i < DN.botCampaigns - 1; i++) botCampaign(ctx, d, rng);
}

/** Stündlich: Bot-Spenden für laufende Aufrufe */
function donationsTick(ctx: Ctx, d: FunkelData): void {
  const rng = ctx.rng('funkel.spenden');
  for (const dn of d.donations) {
    if (!donationOpen(dn, ctx.now)) continue;
    const player = isPlayerAccount(d, dn.account);
    const lambda = player ? playerDonationRate(ctx, d, dn) : (DN.botToBotPerDay / 24) * ctx.factors.feedActivity;
    const n = Math.min(4, rng.poisson(lambda));
    for (let i = 0; i < n; i++) {
      const bot = pickDonor(ctx, d, dn, rng);
      if (bot) botDonate(ctx, d, dn, bot, rng);
    }
  }
}

// ================================================================== Takt
export function moneyTick(ctx: Ctx): void {
  if (ctx.now % 60 !== 0) return;
  const d = fdata(ctx);
  if (ctx.now % A.checkEvery === 0) adsTick(ctx, d);
  donationsTick(ctx, d);
}

export function moneyOnDay(ctx: Ctx): void {
  const d = fdata(ctx);
  const rng = ctx.rng('funkel.spendenaufrufe');
  const active = d.donations.filter((x) => x.status === 'aktiv' && !isPlayerAccount(d, x.account)).length;
  if (active < DN.botCampaigns && rng.chance(0.5)) botCampaign(ctx, d, rng);
  const cut = ctx.now - DN.keepEndedBotDays * MIN_PER_DAY;
  d.donations = d.donations.filter((x) => isPlayerAccount(d, x.account) || x.status === 'aktiv' || x.end >= cut);
}

export const moneyJobs: Record<string, (ctx: Ctx, payload: any) => void> = {
  'funkel.spendeEnde': (ctx, p: { id: string }) => {
    const d = fdata(ctx);
    const dn = donationById(d, p.id);
    if (dn && dn.status === 'aktiv' && ctx.now >= dn.end) endDonation(ctx, d, dn);
  },
  'funkel.spendeGlueckwunsch': (ctx, p: { id: string; bot: string }) => {
    const d = fdata(ctx);
    const dn = donationById(d, p.id);
    const bot = ctx.bot(p.bot);
    if (!dn?.post || !bot) return;
    const acc = d.accounts[dn.account];
    const text = ctx.text('fk.spende.ziel', { autor: { vorname: acc?.name.split(' ')[0] ?? '' } });
    createComment(ctx, d, { post: dn.post, author: botAccountId(bot.id), text });
  },
};

export const moneyOn: Record<string, (ctx: Ctx, e: BusEvent) => void> = {};

// ================================================================== Befehle
function playerAcc(ctx: Ctx, as?: string) {
  const d = fdata(ctx);
  const id = as ?? d.active;
  if (!id || !isPlayerAccount(d, id)) return null;
  const acc = d.accounts[id];
  return acc?.verified ? acc : null;
}

export const moneyCommands: Record<string, (ctx: Ctx, p: any) => Res> = {
  proAbonnieren(ctx): Res {
    const d = fdata(ctx);
    if (proActive(ctx.state)) {
      const sub = proSubscription(ctx.state)!;
      if (sub.status === 'aktiv') return { ok: false, message: `${FUNKEL.pro.name} ist bereits aktiv.` };
    }
    const price = proPrice(ctx.factors.prices);
    const giro = ctx.state.ledger.accounts[PLAYER_GIRO];
    if (!giro.allowOverdraft && giro.balance < price) return { ok: false, message: `Nicht genug Guthaben: ${FUNKEL.pro.name} kostet ${formatCents(price)} im Monat.` };
    const to = ensureOperator(ctx);
    // Läuft noch ein gekündigter, bezahlter Monat, beginnt das neue Abo danach
    const old = proSubscription(ctx.state);
    const firstDue = old && old.status === 'gekuendigt' && ctx.now < old.nextDue ? old.nextDue : ctx.now;
    const sub = createSubscription(ctx, {
      kind: 'abo',
      name: FUNKEL.pro.name,
      payee: FUNKEL.operatorName,
      from: PLAYER_GIRO,
      to,
      amount: price,
      unit: 'month',
      firstDue,
      category: 'abo',
      source: { kind: 'abo', app: FUNKEL_ID },
    });
    d.proSub = sub.id;
    if (firstDue === ctx.now) processSubscriptions(ctx);
    else sub.payments = old!.payments;
    if (firstDue === ctx.now && sub.payments === 0) {
      cancelSubscription(ctx, sub.id);
      d.proSub = old?.id ?? null;
      return { ok: false, message: 'Die Abbuchung hat nicht geklappt.' };
    }
    ctx.emit('funkel.pro', { active: true });
    return { ok: true, message: `${FUNKEL.pro.name} ist aktiv – keine Anzeigen mehr. ${formatCents(price)} pro Monat.`, id: sub.id };
  },

  proKuendigen(ctx): Res {
    const sub = proSubscription(ctx.state);
    if (!sub || sub.status !== 'aktiv') return { ok: false, message: 'Kein laufendes Abo.' };
    cancelSubscription(ctx, sub.id);
    return { ok: true, message: `Gekündigt. ${FUNKEL.pro.name} gilt noch bis zum Ende des bezahlten Monats.` };
  },

  spendenaufruf(ctx, p: { as?: string; purpose: string; goal: Cents; days: number; text?: string }): Res {
    const d = fdata(ctx);
    const acc = playerAcc(ctx, p.as);
    if (!acc) return { ok: false, message: 'Bestätige zuerst dein Konto.' };
    const purpose = String(p.purpose ?? '').trim().slice(0, DN.purposeMax);
    if (purpose.length < 3) return { ok: false, message: 'Bitte einen Zweck angeben.' };
    const goal = Math.round(Number(p.goal));
    if (!Number.isSafeInteger(goal) || goal < DN.goalMin || goal > DN.goalMax) return { ok: false, message: `Das Ziel muss zwischen ${formatCents(DN.goalMin)} und ${formatCents(DN.goalMax)} liegen.` };
    const days = Math.round(Number(p.days));
    if (!(days >= DN.daysMin && days <= DN.daysMax)) return { ok: false, message: `Die Laufzeit muss zwischen ${DN.daysMin} und ${DN.daysMax} Tagen liegen.` };
    if (d.donations.filter((x) => x.account === acc.id && x.status === 'aktiv').length >= DN.maxActivePerAccount) return { ok: false, message: 'Du hast bereits einen laufenden Spendenaufruf.' };
    const dn = newDonation(ctx, d, { account: acc.id, purpose, goal, days, payTo: PLAYER_GIRO });
    const text = String(p.text ?? '').trim().slice(0, FUNKEL.shortMax) || `Ich sammle für: ${purpose}. Jeder Euro hilft! 🙏`;
    donationPost(ctx, d, dn, text);
    return { ok: true, message: 'Spendenaufruf veröffentlicht.', id: dn.id };
  },

  spendeBeenden(ctx, p: { id: string }): Res {
    const d = fdata(ctx);
    const dn = donationById(d, p.id);
    if (!dn || !isPlayerAccount(d, dn.account)) return { ok: false, message: 'Spendenaufruf nicht gefunden.' };
    if (dn.status === 'beendet') return { ok: false, message: 'Der Aufruf ist bereits beendet.' };
    endDonation(ctx, d, dn);
    return { ok: true, message: `Beendet. ${formatCents(dn.raised)} liegen auf deinem Girokonto.` };
  },

  spendeDanken(ctx, p: { id: string }): Res {
    const d = fdata(ctx);
    const dn = donationById(d, p.id);
    if (!dn || !isPlayerAccount(d, dn.account)) return { ok: false, message: 'Spendenaufruf nicht gefunden.' };
    if (dn.thanksPost && postById(d, dn.thanksPost)) return { ok: false, message: 'Du hast dich schon bedankt.' };
    if (dn.donors.length === 0) return { ok: false, message: 'Noch keine Spenden.' };
    const text = ctx.text('fk.spende.danke', { anzahl: dn.donors.length, betrag: formatCents(dn.raised), zweck: dn.purpose });
    const post = createPost(ctx, d, { author: dn.account, kind: 'kurz', text, embed: { app: FUNKEL_ID, type: 'spende', id: dn.id }, mood: 'positiv' });
    dn.thanksPost = post.id;
    for (const donor of dn.donors) if (donor.botId) ctx.remember(donor.botId, 'funkel', `Spieler hat sich für die Spende bedankt`, 1);
    return { ok: true, message: 'Dankesbeitrag veröffentlicht.', id: post.id };
  },

  /** Spieler spendet für einen Aufruf (z. B. eines Bots) */
  spenden(ctx, p: { as?: string; id: string; amount: Cents; message?: string }): Res {
    const d = fdata(ctx);
    const acc = playerAcc(ctx, p.as);
    if (!acc) return { ok: false, message: 'Bestätige zuerst dein Konto.' };
    const dn = donationById(d, p.id);
    if (!dn) return { ok: false, message: 'Spendenaufruf nicht gefunden.' };
    if (isPlayerAccount(d, dn.account)) return { ok: false, message: 'Für eigene Aufrufe kannst du nicht spenden.' };
    const res = bookDonation(ctx, d, dn, { from: PLAYER_GIRO, account: acc.id, name: acc.name, amount: Math.round(Number(p.amount)), message: String(p.message ?? '') });
    if (!res.ok) return { ok: false, message: res.message };
    const owner = d.accounts[dn.account];
    if (owner?.botId) ctx.remember(owner.botId, 'geld-erhalten', `${formatCents(res.donor.amount)} für „${dn.purpose}“ gespendet bekommen`, 3);
    return { ok: true, message: `Danke! ${formatCents(res.donor.amount)} gespendet.`, id: res.donor.txn };
  },
};

/** Für die Anzeige: Anteil am Ziel (0 … 1) */
export function donationProgress(dn: Donation): number {
  return dn.goal > 0 ? Math.min(1, dn.raised / dn.goal) : 0;
}
