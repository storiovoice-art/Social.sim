/** Funkel – Werbung, Pro-Abo, Spendenaufrufe (Block 4) */
import type { BusEvent } from '../../core/module';
import type { Ctx } from '../../core/sim';
import type { GameState } from '../../core/types';

export const moneyCommands: Record<string, (ctx: Ctx, p: any) => any> = {};
export const moneyJobs: Record<string, (ctx: Ctx, payload: any) => void> = {};
export const moneyOn: Record<string, (ctx: Ctx, e: BusEvent) => void> = {};
export function moneyTick(_ctx: Ctx): void {}
export function moneyOnDay(_ctx: Ctx): void {}
export function proActive(_state: GameState): boolean {
  return false;
}
