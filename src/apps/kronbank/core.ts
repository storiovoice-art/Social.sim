/**
 * Kronbank – Kernmodul (ohne UI): Konten des Spielers, Überweisungen,
 * Sparfächer, Bargeld, Abos/Daueraufträge, Rechnungen.
 */
import { ECONOMY, niceAmount } from '../../config/economy';
import { BOTS } from '../../config/world';
import { formatCents } from '../../core/format';
import { archiveLedger, openAccount, type TransferResult } from '../../core/ledger';
import type { CoreModule } from '../../core/module';
import { PLAYER_CASH, PLAYER_GIRO, isPlayerAccount } from '../../core/newGame';
import type { Ctx } from '../../core/sim';
import { cancelSubscription, createSubscription, resumeSubscription } from '../../core/subscriptions';
import { MIN_PER_DAY, formatDate, startOfDay } from '../../core/time';
import type { Bot, Cents, GameTime } from '../../core/types';
import { isContact } from '../../core/world/bots';
import { botName } from '../../core/world/worldgen';

export const BANK_ID = 'kronbank';

export interface Invoice {
  id: string;
  number: string;
  companyId: string;
  title: string;
  amount: Cents;
  issued: GameTime;
  due: GameTime;
  status: 'offen' | 'bezahlt';
  paidTxn: string | null;
  reminded: boolean;
}

export interface BankData {
  invoices: Invoice[];
  savingsCount: number;
}

export type BankResult = { ok: true; message: string; txnId?: string; id?: string } | { ok: false; message: string };

const bank = (ctx: Ctx) => ctx.module<BankData>(BANK_ID);

function fromTransfer(res: TransferResult, okMsg: string): BankResult {
  return res.ok ? { ok: true, message: okMsg, txnId: res.txn.id } : { ok: false, message: res.message };
}

/** Rechnung stellen (Ursprung z. B. Firma, später Verträge). Die Mail kommt über das Ereignis „rechnung.erstellt“. */
export function createInvoice(ctx: Ctx, companyId: string, title: string, amount: Cents, dueDays = ECONOMY.invoiceDueDays): Invoice {
  const data = bank(ctx);
  const id = ctx.nextId('re');
  const inv: Invoice = {
    id,
    number: `R-${String(ctx.state.counters['re']).padStart(5, '0')}`,
    companyId,
    title,
    amount,
    issued: ctx.now,
    due: startOfDay(ctx.now + dueDays * MIN_PER_DAY) + 23 * 60 + 59,
    status: 'offen',
    paidTxn: null,
    reminded: false,
  };
  data.invoices.push(inv);
  ctx.schedule(inv.due, 'kronbank.rechnungFaellig', { invoiceId: id });
  ctx.emit('rechnung.erstellt', { invoiceId: id });
  return inv;
}

export function payInvoice(ctx: Ctx, invoiceId: string, ref: string): BankResult {
  const inv = bank(ctx).invoices.find((i) => i.id === invoiceId);
  if (!inv) return { ok: false, message: 'Rechnung nicht gefunden.' };
  if (inv.status === 'bezahlt') return { ok: false, message: 'Diese Rechnung ist bereits bezahlt.' };
  const company = ctx.company(inv.companyId);
  if (!company) return { ok: false, message: 'Empfänger nicht gefunden.' };
  const res = ctx.transfer({
    from: PLAYER_GIRO,
    to: company.accountId,
    amount: inv.amount,
    purpose: `${inv.number} ${inv.title}`,
    category: 'rechnung',
    source: { kind: 'mail', ref, app: 'postfach' },
  });
  if (!res.ok) return { ok: false, message: res.reason === 'deckung' ? 'Nicht genug Guthaben auf dem Girokonto.' : res.message };
  inv.status = 'bezahlt';
  inv.paidTxn = res.txn.id;
  ctx.emit('rechnung.bezahlt', { invoiceId: inv.id, txnId: res.txn.id });
  return { ok: true, message: `Rechnung über ${formatCents(inv.amount)} bezahlt.`, txnId: res.txn.id };
}

function botTransferAmount(ctx: Ctx, min: number, max: number): Cents {
  const rng = ctx.rng('bank.betrag');
  return niceAmount((min + rng.next() * (max - min)) * ctx.factors.income, 50);
}

export function playerBalance(ctx: Ctx): Cents {
  return ctx.state.ledger.accounts[PLAYER_GIRO].balance;
}

export const bankModule: CoreModule<BankData> = {
  id: BANK_ID,
  schemaVersion: 1,
  init: () => ({ invoices: [], savingsCount: 0 }),

  onNewGame(ctx) {
    // Handytarif als Abo-Beispiel
    const provider = ctx.state.world.companies[0];
    createSubscription(ctx, {
      kind: 'abo',
      name: 'Handytarif „Funkturm M“',
      payee: provider.name,
      from: PLAYER_GIRO,
      to: provider.accountId,
      amount: Math.max(99, niceAmount(ECONOMY.phoneTariff * ctx.factors.prices, 100) - 1),
      unit: 'month',
      firstDue: startOfDay(ctx.now) + 3 * MIN_PER_DAY + 10 * 60,
      category: 'abo',
      source: { kind: 'abo', app: BANK_ID },
    });
    // Erste Rechnung (Aktionsmail-Beispiel) am nächsten Vormittag
    ctx.schedule(startOfDay(ctx.now) + MIN_PER_DAY + 11 * 60, 'kronbank.ersteRechnung', {});
  },

  jobs: {
    'kronbank.ersteRechnung': (ctx) => {
      const provider = ctx.state.world.companies[0];
      createInvoice(ctx, provider.id, 'Einrichtung Mobilfunkanschluss', niceAmount(ECONOMY.firstInvoice * ctx.factors.prices, 10) - 1);
    },
    'kronbank.rechnungFaellig': (ctx, { invoiceId }) => {
      const inv = bank(ctx).invoices.find((i) => i.id === invoiceId);
      if (!inv || inv.status !== 'offen' || inv.reminded) return;
      inv.reminded = true;
      ctx.emit('rechnung.erinnerung', { invoiceId });
    },
  },

  effects: {
    'rechnung.bezahlen': (ctx, params, meta) => {
      const res = payInvoice(ctx, String(params.invoiceId), meta.ref);
      if (res.ok) return { ok: true, message: res.message };
      const already = res.message.includes('bereits');
      return { ok: false, message: res.message, consume: already };
    },
  },

  on: {
    'ledger.buchung': (ctx, e) => {
      const t = e.payload.txn;
      const toPlayer = isPlayerAccount(ctx.state, t.to);
      const fromPlayer = isPlayerAccount(ctx.state, t.from);
      if (toPlayer && !fromPlayer && t.to === PLAYER_GIRO && t.category !== 'startkapital') {
        ctx.notify({ app: BANK_ID, title: `Geldeingang: ${formatCents(t.amount, { sign: true })}`, body: t.purpose, link: { app: BANK_ID, route: 'umsatz', params: { id: t.id } } });
      }
    },
    'abo.abgebucht': (ctx, e) => {
      const sub = ctx.state.subscriptions.find((s) => s.id === e.payload.id);
      if (!sub || !isPlayerAccount(ctx.state, sub.from)) return;
      ctx.notify({ app: BANK_ID, title: `${sub.kind === 'abo' ? 'Abbuchung' : 'Dauerauftrag'}: ${formatCents(-sub.amount)}`, body: `${sub.name} an ${sub.payee}`, link: { app: BANK_ID, route: 'umsatz', params: { id: e.payload.txnId } } });
    },
    'abo.fehlgeschlagen': (ctx, e) => {
      const sub = ctx.state.subscriptions.find((s) => s.id === e.payload.id);
      if (!sub || !isPlayerAccount(ctx.state, sub.from)) return;
      ctx.notify({ app: BANK_ID, title: 'Abbuchung fehlgeschlagen', body: `${sub.name}: ${e.payload.reason}`, link: { app: BANK_ID, route: 'abos' } });
    },
    'abo.pausiert': (ctx, e) => {
      const sub = ctx.state.subscriptions.find((s) => s.id === e.payload.id);
      if (!sub || !isPlayerAccount(ctx.state, sub.from)) return;
      ctx.notify({ app: BANK_ID, title: 'Abo pausiert', body: `${sub.name} wurde nach mehreren Fehlversuchen pausiert.`, link: { app: BANK_ID, route: 'abos' } });
    },
  },

  commands: {
    ueberweisen(ctx, p: { botId: string; amount: Cents; purpose: string; monthly?: boolean }): BankResult {
      const bot = ctx.bot(p.botId);
      if (!bot) return { ok: false, message: 'Kontakt nicht gefunden.' };
      const purpose = (p.purpose ?? '').trim() || 'Überweisung';
      const res = ctx.transfer({ from: PLAYER_GIRO, to: bot.accountId, amount: p.amount, purpose, category: 'ueberweisung', source: { kind: 'spieler', ref: bot.id, app: BANK_ID } });
      if (!res.ok) return { ok: false, message: res.message };
      if (p.monthly) {
        createSubscription(ctx, {
          kind: 'dauerauftrag', name: purpose, payee: botName(bot), from: PLAYER_GIRO, to: bot.accountId, amount: p.amount, unit: 'month',
          firstDue: ctx.now + 30 * MIN_PER_DAY, category: 'dauerauftrag', source: { kind: 'dauerauftrag', app: BANK_ID },
        });
      }
      ctx.remember(bot.id, 'geld-erhalten', `${formatCents(p.amount)} vom Spieler bekommen: ${purpose}`, 2);
      ctx.emit('kronbank.ueberweisungGesendet', { botId: bot.id, amount: p.amount, txnId: res.txn.id });
      return { ok: true, message: `${formatCents(p.amount)} an ${botName(bot)} überwiesen.`, txnId: res.txn.id };
    },

    sparfachAnlegen(ctx, p: { name: string; goal?: Cents }): BankResult {
      const name = (p.name ?? '').trim();
      if (!name) return { ok: false, message: 'Bitte einen Namen für das Sparfach eingeben.' };
      const data = bank(ctx);
      data.savingsCount++;
      const id = `p:spar${data.savingsCount}`;
      openAccount(ctx.state.ledger, { id, owner: 'player', kind: 'sparen', name, time: ctx.now, goal: p.goal && p.goal > 0 ? p.goal : undefined, prefix: 'KS' });
      return { ok: true, message: `Sparfach „${name}“ angelegt.`, id };
    },

    zuruecklegen(ctx, p: { potId: string; amount: Cents }): BankResult {
      const pot = ctx.state.ledger.accounts[p.potId];
      if (!pot || pot.kind !== 'sparen' || pot.owner !== 'player') return { ok: false, message: 'Sparfach nicht gefunden.' };
      return fromTransfer(ctx.transfer({ from: PLAYER_GIRO, to: p.potId, amount: p.amount, purpose: `Zurückgelegt: ${pot.name}`, category: 'sparen', source: { kind: 'spieler', app: BANK_ID } }), `${formatCents(p.amount)} zurückgelegt.`);
    },

    entnehmen(ctx, p: { potId: string; amount: Cents }): BankResult {
      const pot = ctx.state.ledger.accounts[p.potId];
      if (!pot || pot.kind !== 'sparen' || pot.owner !== 'player') return { ok: false, message: 'Sparfach nicht gefunden.' };
      return fromTransfer(ctx.transfer({ from: p.potId, to: PLAYER_GIRO, amount: p.amount, purpose: `Aus Sparfach: ${pot.name}`, category: 'sparen', source: { kind: 'spieler', app: BANK_ID } }), `${formatCents(p.amount)} ins Girokonto übertragen.`);
    },

    sparfachAufloesen(ctx, p: { potId: string }): BankResult {
      const pot = ctx.state.ledger.accounts[p.potId];
      if (!pot || pot.kind !== 'sparen' || pot.owner !== 'player' || pot.closed) return { ok: false, message: 'Sparfach nicht gefunden.' };
      if (pot.balance > 0) {
        const res = ctx.transfer({ from: p.potId, to: PLAYER_GIRO, amount: pot.balance, purpose: `Sparfach aufgelöst: ${pot.name}`, category: 'sparen', source: { kind: 'spieler', app: BANK_ID } });
        if (!res.ok) return { ok: false, message: res.message };
      }
      pot.closed = true;
      return { ok: true, message: `Sparfach „${pot.name}“ aufgelöst.` };
    },

    abheben(ctx, p: { amount: Cents }): BankResult {
      return fromTransfer(ctx.transfer({ from: PLAYER_GIRO, to: PLAYER_CASH, amount: p.amount, purpose: 'Bargeldabhebung', category: 'bargeld', source: { kind: 'spieler', app: BANK_ID } }), `${formatCents(p.amount)} abgehoben.`);
    },

    einzahlen(ctx, p: { amount: Cents }): BankResult {
      return fromTransfer(ctx.transfer({ from: PLAYER_CASH, to: PLAYER_GIRO, amount: p.amount, purpose: 'Bareinzahlung', category: 'bargeld', source: { kind: 'spieler', app: BANK_ID } }), `${formatCents(p.amount)} eingezahlt.`);
    },

    /** Vorbereitet für Etappe 7: Einzahlung auf ein Geschäftskonto */
    geschaeftEinzahlen(ctx, p: { accountId: string; amount: Cents }): BankResult {
      const acc = ctx.state.ledger.accounts[p.accountId];
      if (!acc || acc.kind !== 'geschaeft' || !ctx.state.player.accounts.business.includes(p.accountId)) {
        return { ok: false, message: 'Du hast noch kein Geschäftskonto. Firmen gründest du ab einem späteren Update in der Werkbank.' };
      }
      return fromTransfer(ctx.transfer({ from: PLAYER_GIRO, to: p.accountId, amount: p.amount, purpose: `Einlage ${acc.name}`, category: 'ueberweisung', source: { kind: 'spieler', app: BANK_ID } }), `${formatCents(p.amount)} auf das Geschäftskonto eingezahlt.`);
    },

    aboKuendigen(ctx, p: { id: string }): BankResult {
      return cancelSubscription(ctx, p.id) ? { ok: true, message: 'Gekündigt. Es wird nichts mehr abgebucht.' } : { ok: false, message: 'Bereits gekündigt.' };
    },

    aboFortsetzen(ctx, p: { id: string }): BankResult {
      return resumeSubscription(ctx, p.id) ? { ok: true, message: 'Abo wird fortgesetzt.' } : { ok: false, message: 'Abo ist nicht pausiert.' };
    },

    bankName(ctx, p: { name: string }): BankResult {
      const name = (p.name ?? '').trim();
      if (!name) return { ok: false, message: 'Name darf nicht leer sein.' };
      ctx.state.settings.bankName = name.slice(0, 24);
      return { ok: true, message: 'Name geändert.' };
    },
  },

  botActions: [
    {
      id: 'ueberweisung',
      weight(ctx, bot: Bot) {
        if (!isContact(ctx, bot.id)) return 0;
        const m = bot.memory;
        if (m.relation < 15) return 0;
        if (m.lastMoney !== null && ctx.now - m.lastMoney < BOTS.moneyCooldownMinutes) return 0;
        const kind = 0.5 + bot.personality.friendliness + ctx.factors.friendliness;
        return BOTS.actionWeights.ueberweisung * ctx.factors.chatActivity * Math.max(0.1, kind);
      },
      run(ctx, bot) {
        const rng = ctx.rng('bank.bot');
        const isGift = rng.chance(0.4 + ctx.factors.friendliness);
        const amount = isGift ? botTransferAmount(ctx, ECONOMY.botGiftMin / 2, ECONOMY.botGiftMax / 2) : botTransferAmount(ctx, ECONOMY.botRepayMin, ECONOMY.botRepayMax);
        const purpose = ctx.text(isGift ? 'zweck.geschenk' : 'zweck.rueckzahlung');
        const res = ctx.transfer({ from: bot.accountId, to: PLAYER_GIRO, amount, purpose, category: isGift ? 'geschenk' : 'rueckzahlung', source: { kind: 'bot', ref: bot.id, app: BANK_ID } });
        if (!res.ok) return false;
        bot.memory.lastMoney = ctx.now;
        ctx.remember(bot.id, isGift ? 'geschenk-gemacht' : 'rueckzahlung', `${formatCents(amount)} an den Spieler: ${purpose}`, 1);
        return true;
      },
    },
  ],

  badge(state) {
    const data = state.modules[BANK_ID]?.data as BankData | undefined;
    return data ? data.invoices.filter((i) => i.status === 'offen' && i.reminded).length : 0;
  },

  archive(ctx) {
    archiveLedger(ctx.state.ledger, ctx.now, (id) => isPlayerAccount(ctx.state, id));
  },
};

export function invoiceDueText(inv: Invoice): string {
  return formatDate(inv.due);
}
