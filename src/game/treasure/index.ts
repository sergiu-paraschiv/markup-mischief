import { GlobalContext } from '@engine/core';
import type { AssetsMap, Texture } from '@engine/loaders';
import type { GameMode } from '@game/progression';
import { closeEdge, crop } from '@gui';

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
  /** Where it is in its tile, which is much bigger: x, y, width, height */
  area: [number, number, number, number];
}

const PIECES: Record<GameMode, Piece[]> = {
  html: [
    { name: 'Silver Coin', area: [27, 26, 11, 11] },
    { name: 'Green Diamond', area: [26, 26, 12, 12] },
    { name: 'Blue Diamond', area: [25, 26, 14, 12] },
    { name: 'Red Diamond', area: [25, 25, 13, 13] },
    { name: 'Golden Skull', area: [24, 27, 16, 13] },
  ],
  css: [
    { name: 'Blue Potion', area: [29, 25, 7, 13] },
    { name: 'Red Potion', area: [28, 24, 9, 14] },
    { name: 'Green Bottle', area: [26, 21, 13, 17] },
    { name: 'Map Piece', tag: 'Small Map 1', area: [24, 24, 15, 15] },
    // The one with the cross. The whole map is too big for the trail.
    { name: 'Treasure Map', tag: 'Small Map 4', area: [24, 24, 15, 15] },
  ],
};

/** The next piece of treasure for somebody who plays this level */
export function getTreasure(mode: GameMode, level: number): Treasure {
  const {
    name,
    tag = name,
    area,
  } = PIECES[mode][Math.ceil(level / LEVELS_PER_TREASURE) - 1];
  const { animations } =
    GlobalContext.get<AssetsMap>('assets')['Pirate Treasure'];
  const picture = crop(animations[tag].frames[0].texture, ...area);
  return { name, picture: closeEdge(picture) };
}
