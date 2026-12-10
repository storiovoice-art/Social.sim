/** Funkel – Bot-Verhalten (Block 3) */
import type { Ctx } from '../../core/sim';
import type { FunkelData } from './types';

export function seedPosts(_ctx: Ctx, _d: FunkelData): void {}
export function botTick(_ctx: Ctx): void {}
export function botOnDay(_ctx: Ctx): void {}
export const botJobs: Record<string, (ctx: Ctx, payload: any) => void> = {};
