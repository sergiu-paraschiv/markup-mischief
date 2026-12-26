import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Sprite, type Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import { crop } from '@gui';
import { getPlaceInSheet } from './terrain';

export const TILE = 32;
export const ISLAND = 'Palm Tree Island';
export const SHIP = 'Pirate Ship Decorations';
export const MERCHANT = 'Merchant Ship';
export const TRAPS = 'Shooter Traps';

export const getAsset = (name: string) =>
  GlobalContext.get<AssetsMap>('assets')[name];

export function tile(
  asset: string,
  tileset: string,
  id: number,
  x: number,
  y: number
): Sprite {
  return new Sprite(
    getAsset(asset).tilemaps[tileset].get(id),
    new Vector(x, y)
  );
}

/** Where the tiles of the ship start in their picture, in rows */
const SHIP_ROWS = { planks: 1, wall: 7 };

/**
 * A tile of the ship, which the file has as one picture
 *
 * @param id Of the same tile in the terrain of the island
 */
export function shipTile(
  kind: keyof typeof SHIP_ROWS,
  id: number,
  x: number,
  y: number
): Sprite {
  const picture = getAsset('Pirate Ship').pictures?.['Background'];
  const { row, column } = getPlaceInSheet(id);
  const left = (column + 1) * TILE;
  const top = (SHIP_ROWS[kind] + row) * TILE;
  return new Sprite(
    picture && crop(picture, left, top, TILE, TILE),
    new Vector(x, y)
  );
}

export function animation(
  asset: string,
  name: string,
  x: number,
  y: number,
  speed = 1
): AnimatedSprite {
  const sprite = new AnimatedSprite(
    getAsset(asset).animations[name],
    new Vector(x, y)
  );
  sprite.animationSpeed = speed;
  return sprite;
}

/** Things that don't move, but are frames of animations in their files */
const PIECES = {
  barrel: [SHIP, 'Other', 0],
  roundBarrel: [SHIP, 'Other', 1],
  blueBottle: [SHIP, 'Other', 2],
  lyingBlueBottle: [SHIP, 'Other', 3],
  greenBottle: [SHIP, 'Other', 4],
  crate: [MERCHANT, 'Idle', 0],
  strongBarrel: [MERCHANT, 'Idle 2', 0],
  goldChest: [MERCHANT, 'Idle 3', 0],
  cannon: [TRAPS, 'Idle', 0],
  cannonBall: [TRAPS, 'Ball', 0],
  shell: [TRAPS, 'Idle 2', 0],
  openShell: [TRAPS, 'Bite', 0],
} as const;

/** All pieces are in the middle of a picture, and stand this far down in it */
export const PIECE = { center: 48, feet: 64 };

export function piece(
  name: keyof typeof PIECES,
  center: number,
  bottom: number
): Sprite {
  const [asset, animationName, frame] = PIECES[name];
  return new Sprite(
    getAsset(asset).animations[animationName].frames[frame].texture,
    new Vector(center - PIECE.center, bottom - PIECE.feet)
  );
}

const PALMS = {
  front: {
    tileset: 'Palm Trees Front',
    trunk: [9, 10],
    roots: [12, 13],
    crown: 'P Front',
    crownHeight: 48,
  },
  back: {
    tileset: 'Palm Trees Back',
    trunk: [7, 8],
    roots: [],
    crown: 'P Back',
    crownHeight: 64,
  },
};

/** @param height Of the trunk, in tiles */
export function palm(
  kind: keyof typeof PALMS,
  column: number,
  ground: number,
  height: number,
  speed: number
): Node2D[] {
  const { tileset, trunk, roots, crown, crownHeight } = PALMS[kind];
  const x = Math.round(column * TILE);
  const row = (tiles: number[], y: number) =>
    tiles.map((id, i) => tile(ISLAND, tileset, id, x + i * TILE, y));
  const top = ground - height * TILE;
  const parts: Node2D[] = row(roots, ground);
  for (let y = top; y < ground; y += TILE) {
    parts.push(...row(trunk, y));
  }
  const leaves = `${ISLAND} Palm Tree`;
  parts.push(animation(leaves, crown, x, top - crownHeight, speed));
  return parts;
}
