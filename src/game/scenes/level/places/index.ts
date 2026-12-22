import type { GameMode } from '@game/progression';
import type { PlayStyle } from '@game/settings';
import { createCove } from './cove';
import { createJetty } from './jetty';
import type { LevelPlace } from './LevelPlace';

export { createCove } from './cove';
export { createJetty } from './jetty';
export { anchored } from './LevelPlace';
export type { Arrangement, LevelPlace, Spot } from './LevelPlace';

/**
 * Where a level takes place. In story mode there should be a new place every
 * ten levels, see docs/level-layouts.md. All others are still in the cove, and
 * minimal mode always is.
 */
export function createPlace(
  mode: GameMode,
  level: number,
  style: PlayStyle
): LevelPlace {
  const isJetty = style === 'story' && mode === 'html' && level <= 10;
  return isJetty ? createJetty() : createCove(mode);
}
