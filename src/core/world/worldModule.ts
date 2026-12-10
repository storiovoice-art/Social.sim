/**
 * Kernmodul „welt“: Weltereignisse. Bots erzeugen Ereignisse (Tags, Zeitpunkt,
 * Beteiligte), die im Ereignis-Log landen und später von Feed, Chats und
 * Mails aufgegriffen werden.
 */
import { BOTS } from '../../config/world';
import { INTEREST_LABELS } from '../../content/de/names';
import { PLACES, WORLD_EVENT_TYPES, worldEventGrammar } from '../../content/de/worldEvents';
import type { CoreModule } from '../module';
import type { Ctx } from '../sim';
import type { Bot, Company } from '../types';
import { botName } from './worldgen';

export function botVars(bot: Bot) {
  return { name: botName(bot), vorname: bot.firstName, nachname: bot.lastName, alter: bot.age, beruf: bot.job };
}

export function createWorldEvent(ctx: Ctx, bot: Bot): boolean {
  const rng = ctx.rng('welt.ereignis');
  const crit = ctx.factors.criticism + (bot.personality.criticism - 0.5) * 0.6;
  const type = rng.weighted(WORLD_EVENT_TYPES, (t) => t.weight * (t.critical ? Math.max(0.05, 1 + crit * 2.5) : 1));
  if (!type) return false;
  const interest = rng.pick(bot.interests);
  const companies = ctx.state.world.companies;
  let company: Company | undefined;
  if ('company' in type && type.company) {
    company = (bot.companyId && rng.chance(0.6) ? ctx.company(bot.companyId) : undefined) ?? rng.pick(companies);
  }
  const actors = [bot.id];
  let bot2: Bot | undefined;
  if (type.id === 'streit') {
    const others = bot.relations.friends.length ? bot.relations.friends : ctx.state.world.bots.map((b) => b.id).filter((id) => id !== bot.id);
    bot2 = ctx.bot(rng.pick(others));
    if (!bot2) return false;
    actors.push(bot2.id);
  }
  if (company) actors.push(company.id);
  const vars = {
    bot: botVars(bot),
    bot2: bot2 ? botVars(bot2) : undefined,
    firma: company ? { name: company.name } : undefined,
    thema: INTEREST_LABELS[interest] ?? interest,
    ort: rng.pick(PLACES),
  };
  const text = ctx.text(`welt.${type.id}`, vars);
  ctx.worldEvent({
    type: type.id,
    tags: [type.id, `i:${interest}`, ...(type.critical ? ['kritisch'] : ['positiv']), ...(company ? ['firma'] : [])],
    actors,
    text,
  });
  ctx.remember(bot.id, 'ereignis', text);
  if (company && type.id === 'firma_kritik') company.reputation = Math.max(0, company.reputation - 1);
  if (company && type.id === 'firma_waechst') company.reputation = Math.min(100, company.reputation + 1);
  return true;
}

export const worldModule: CoreModule = {
  id: 'welt',
  schemaVersion: 1,
  grammar: worldEventGrammar,
  botActions: [
    {
      id: 'weltereignis',
      weight: (ctx, bot) => BOTS.actionWeights.weltereignis * ctx.factors.feedActivity * (0.5 + bot.personality.activity) * (1 + bot.fame / 40),
      run: (ctx, bot) => createWorldEvent(ctx, bot),
    },
  ],
};
