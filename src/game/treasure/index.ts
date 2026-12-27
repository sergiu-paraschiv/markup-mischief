import { GlobalContext } from '@engine/core';
import type { AssetsMap, Texture } from '@engine/loaders';
import type { GameMode } from '@game/progression';
import { closeEdge, crop } from '@gui';
import { hideCross } from './treasureMap';
import { toGrey } from './recolor';

export * from './treasureMap';

/** There is a piece of treasure for this many levels */
export const LEVELS_PER_TREASURE = 10;

export interface Treasure {
  name: string;
  picture: Texture;
}

interface Piece {
  name: string;
  /** In the file `Pirate Treasure`, by default the same as the name */
  tag?: string;
  frame?: number;
  /** Where it is in its tile, which is much bigger: x, y, width, height */
  area: [number, number, number, number];
}

const PIECES: Record<GameMode, Piece[]> = {
  /** Without CSS they have no colors */
  html: [
    { name: '1st Map Piece', tag: 'Small Map 1', area: [24, 24, 15, 15] },
    { name: '2nd Map Piece', tag: 'Small Map 2', area: [24, 24, 15, 15] },
    { name: '3rd Map Piece', tag: 'Small Map 3', area: [24, 24, 15, 15] },
    { name: '4th Map Piece', tag: 'Small Map 4', area: [24, 24, 15, 15] },
    // Folded, because the open one is too big
    { name: 'Whole Map', tag: 'Big Map', frame: 3, area: [23, 23, 17, 17] },
  ],
  css: [
    { name: 'Silver Coin', area: [27, 26, 11, 11] },
    { name: 'Green Diamond', area: [26, 26, 12, 12] },
    { name: 'Blue Diamond', area: [25, 26, 14, 12] },
    { name: 'Red Diamond', area: [25, 25, 13, 13] },
    { name: 'Golden Skull', area: [24, 27, 16, 13] },
  ],
};

/**
 * The next piece of treasure for somebody who plays this level
 *
 * @param isColored What the CSS levels do to the pieces of the map
 */
export function getTreasure(
  mode: GameMode,
  level: number,
  isColored = mode === 'css'
): Treasure {
  const {
    name,
    tag = name,
    frame = 0,
    area,
  } = PIECES[mode][Math.ceil(level / LEVELS_PER_TREASURE) - 1];
  const { animations } =
    GlobalContext.get<AssetsMap>('assets')['Pirate Treasure'];
  const picture = closeEdge(
    crop(animations[tag].frames[frame].texture, ...area)
  );
  if (mode === 'css') return { name, picture };
  const page = hideCross(picture);
  return { name, picture: isColored ? page : toGrey(page) };
}
