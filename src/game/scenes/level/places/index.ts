import type { GameMode } from '@game/progression';
import type { PlayStyle } from '@game/settings';
import { createBeach } from './beach';
import { createCave } from './cave';
import { createChamber } from './chamber';
import { createDeck } from './deck';
import { createGunDeck } from './gunDeck';
import { createHold } from './hold';
import { createJetty } from './jetty';
import type { LevelPlace } from './LevelPlace';
import { createLookout } from './lookout';
import { createPlainRoom } from './plain';
import { createSandbanks } from './sandbanks';
import { createTemple } from './temple';

export { createBeach } from './beach';
export { createCave } from './cave';
export { createChamber } from './chamber';
export { createDeck } from './deck';
export { createGunDeck } from './gunDeck';
export { createHold } from './hold';
export { createJetty } from './jetty';
export { createLookout } from './lookout';
export { createPlainRoom } from './plain';
export { createSandbanks } from './sandbanks';
export { createTemple } from './temple';
export { anchored } from './LevelPlace';
export type { Arrangement, LevelPlace, Spot } from './LevelPlace';

/** A new one every ten levels */
const STORY_PLACES: Record<GameMode, (() => LevelPlace)[]> = {
  html: [createJetty, createBeach, createCave, createLookout, createTemple],
  css: [createSandbanks, createDeck, createHold, createGunDeck, createChamber],
};

/**
 * Where a level takes place. In story mode there is a new place every ten
 * levels, see docs/level-layouts.md. Minimal mode always is in the
 * same plain room.
 */
export function createPlace(
  mode: GameMode,
  level: number,
  style: PlayStyle
): LevelPlace {
  const places = style === 'story' ? STORY_PLACES[mode] : [];
  const create = places[Math.floor((level - 1) / 10)];
  return create ? create() : createPlainRoom(mode);
}
