import { GlobalContext } from '@engine/core';
import type { AssetsMap, Texture } from '@engine/loaders';
import { crop, type SlotItem } from '@gui';

const TILE = 64;
/** The things are in the middle of tiles that are much bigger */
const SIZE = 24;

function getPicture(name: string, x = 0, y = 0): Texture {
  const { animations } =
    GlobalContext.get<AssetsMap>('assets')['Pirate Treasure'];
  const start = (TILE - SIZE) / 2;
  const { texture } = animations[name].frames[0];
  return crop(texture, start - x, start - y, SIZE, SIZE);
}

/** Things to put into slots. Big ones stand a bit lower, away from the count. */
export const getTreasure = (): SlotItem[] => [
  { name: 'Mana potion', picture: getPicture('Blue Potion'), count: 3 },
  { name: 'Life potion', picture: getPicture('Red Potion', 0, 2), count: 2 },
  { name: 'Rum', picture: getPicture('Green Bottle', 0, 2) },
  { name: 'Map', picture: getPicture('Small Map 3', 1, 1) },
];
