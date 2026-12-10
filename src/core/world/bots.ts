/**
 * Bot-Verhalten (Grundgerüst). Pro Tick wird ein begrenztes Budget an Bots
 * aktiviert. Wer aktiviert wird, hängt von Persönlichkeit (Aktivität),
 * Tageszeit (Wach-/Schlafzeiten, Tageskurve) und Nähe zum Spieler ab. Der
 * aktivierte Bot wählt dann gewichtet eine Aktion aus allen registrierten
 * Bot-Aktionen (oder tut nichts). Neue Apps registrieren einfach weitere
 * Aktionen in ihrem Modul (CoreModule.botActions).
 */
import { BOTS } from '../../config/world';
import type { Ctx } from '../sim';
import { hourOf } from '../time';
import type { Bot } from '../types';

export function isAwake(bot: Bot, hour: number): boolean {
  if (bot.sleepHour > bot.wakeHour) return hour >= bot.wakeHour && hour < bot.sleepHour;
  // Schlafenszeit nach Mitternacht
  return hour >= bot.wakeHour || hour < bot.sleepHour;
}

export function isContact(ctx: Ctx, botId: string): boolean {
  return ctx.state.player.contacts.some((c) => c.botId === botId);
}

/** Aktivierungsgewicht eines Bots */
export function activationWeight(bot: Bot, contact: boolean): number {
  return (0.2 + bot.personality.activity) * (contact ? BOTS.contactActivationBoost : 1);
}

export function runBots(ctx: Ctx): void {
  const actions = ctx.registry.botActions;
  if (actions.length === 0) return;
  const bots = ctx.state.world.bots;
  if (bots.length === 0) return;
  const hour = hourOf(ctx.now);
  const rng = ctx.rng('bots');
  const lambda = (BOTS.activationsPerDay / 1440) * BOTS.hourCurve[hour];
  const activations = Math.min(rng.poisson(lambda), BOTS.maxActionsPerTick * 2);
  if (activations === 0) return;
  const contacts = new Set(ctx.state.player.contacts.map((c) => c.botId));
  const weights = bots.map((b) => activationWeight(b, contacts.has(b.id)));
  let done = 0;
  for (let i = 0; i < activations && done < BOTS.maxActionsPerTick; i++) {
    const bot = bots[rng.weightedIndex(weights)];
    if (!bot || !isAwake(bot, hour)) continue;
    const ws = actions.map((a) => Math.max(0, a.weight(ctx, bot)));
    const idx = rng.weightedIndex([...ws, BOTS.idleWeight]);
    if (idx < 0 || idx >= actions.length) continue;
    if (actions[idx].run(ctx, bot)) {
      done++;
      ctx.emit('bot.aktion', { botId: bot.id, action: actions[idx].id });
    }
  }
}
