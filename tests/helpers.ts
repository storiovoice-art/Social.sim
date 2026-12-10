import { createRegistry } from '../src/apps/registry';
import { DEFAULT_AVATAR } from '../src/core/avatar/avatar';
import { createNewGame, type NewGameOptions } from '../src/core/newGame';
import { hash32 } from '../src/core/rng';
import type { Simulation } from '../src/core/sim';
import type { GameState } from '../src/core/types';

export function newGame(opts: Partial<NewGameOptions> = {}): Simulation {
  return createNewGame(createRegistry(), {
    seed: 12345,
    playerName: 'Kim Test',
    avatar: DEFAULT_AVATAR,
    email: 'kim.test@postwolke.sim',
    realNow: 1_700_000_000_000,
    ...opts,
  });
}

export function stateHash(state: GameState): string {
  const s = JSON.stringify(state);
  return hash32('x', s).toString(16) + ':' + s.length;
}

export const DAY = 1440;
