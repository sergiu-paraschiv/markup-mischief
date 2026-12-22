import { GlobalContext, Vector } from '@engine/core';
import { Node2D, SpriteMash, type SpriteMashData } from '@engine/elements';
import { Aseprite, Texture, type AssetsMap } from '@engine/loaders';
import { createCanvas, type AnyContext2D } from '@engine/utils';
import { Platform } from '@game/entities';

export const TILE = 32;
export const COLUMNS = 62;
export const ROWS = 35;
export const WORLD = { width: COLUMNS * TILE, height: ROWS * TILE };
/** More sky above the tiles, for tall screens */
export const EXTRA_SKY = 320;

/** The height of what the captain stands on */
export const GROUND = { beach: 17 * TILE, hill: 15 * TILE, hold: 30 * TILE };
export type Ground = keyof typeof GROUND;

/** The hatch in the beach: he drops through it and jumps back up */
export const HATCH = { left: 31, right: 32, x: 32 * TILE };
export const HILL_START = 33 * TILE;
/** Only drawn, so it costs nothing where nobody looks */
class Sky extends Node2D {
  override draw(context: AnyContext2D) {
    context.fillStyle = '#dec5a0';
    context.fillRect(0, -EXTRA_SKY, WORLD.width, EXTRA_SKY + 1);
  }
}

export const PLANKS = [25.7 * TILE, 21.4 * TILE];

const HOLD = { left: 19, right: 48, top: 19, bottom: 29 };
const SEA_BED = 21;
/** The tiles of the ship's inside, at the top left of their layer */
const WALL_COLUMNS = 19;
const WALL_ROWS = 13;
const JETTY = { left: 4, right: 17 };

type Item = SpriteMashData['layers'][number][number];
type Side = 'T' | 'L' | 'R' | 'B' | 'tl' | 'tr' | 'bl' | 'br';

/** Which terrain tile has which open sides and open inner corners */
const TERRAIN: Record<string, number> = {
  '': 13,
  br: 5,
  bl: 6,
  'tl tr': 7,
  'tr br': 8,
  'tl tr bl': 9,
  'tl tr br': 10,
  'tl tr bl br': 11,
  tr: 16,
  tl: 17,
  'tl bl': 18,
  'bl br': 19,
  'tl bl br': 20,
  'tr bl br': 21,
  'tl br': 22,
  'tr bl': 23,
  T: 2,
  'T br': 30,
  'T bl': 31,
  'T bl br': 33,
  'T L': 1,
  'T L br': 34,
  'T R': 3,
  'T R bl': 35,
  'T L R': 4,
  L: 12,
  'L br': 28,
  'L tr br': 32,
  'L tr': 40,
  R: 14,
  'R bl': 29,
  'R tl': 41,
  'R tl bl': 45,
  B: 25,
  'B tr': 42,
  'B tl': 43,
  'B tl tr': 44,
  'L B': 24,
  'L B tr': 46,
  'R B': 26,
  'R B tl': 47,
  'L R B': 27,
  'L R': 15,
  'T L B': 36,
  'T B': 37,
  'T R B': 38,
  'T L R B': 39,
};

function isSolid(x: number, y: number): boolean {
  if (y < 0) return false;
  const isHatch = x >= HATCH.left && x <= HATCH.right;
  const inHold =
    x >= HOLD.left && x <= HOLD.right && y >= HOLD.top && y <= HOLD.bottom;
  if (inHold || (isHatch && y < HOLD.top)) return false;
  if (x < JETTY.right || x > 52) return y >= SEA_BED;
  return y >= (x > HATCH.right ? 15 : 17);
}

function terrainTile(x: number, y: number): number {
  const open = (dx: number, dy: number) => !isSolid(x + dx, y + dy);
  const T = open(0, -1);
  const L = open(-1, 0);
  const R = open(1, 0);
  const B = open(0, 1);
  const sides: [Side, boolean][] = [
    ['T', T],
    ['L', L],
    ['R', R],
    ['B', B],
    ['tl', !T && !L && open(-1, -1)],
    ['tr', !T && !R && open(1, -1)],
    ['bl', !B && !L && open(-1, 1)],
    ['br', !B && !R && open(1, 1)],
  ];
  return TERRAIN[
    sides
      .filter(([, is]) => is)
      .map(([side]) => side)
      .join(' ')
  ];
}

const tile = (
  asset: string,
  tileset: string,
  tileId: number,
  x: number,
  y: number
) =>
  ({
    type: 'static',
    position: { x, y },
    texture: { asset, tileset, tileId },
  }) as Item;
const animation = (
  asset: string,
  animationName: string,
  x: number,
  y: number,
  animationSpeed = 1
) =>
  ({
    type: 'animated',
    position: { x, y },
    animation: { asset, animationName },
    animationSpeed,
  }) as Item;

const ISLAND = 'Palm Tree Island';
const SHIP = 'Pirate Ship Decorations';

function palm(
  column: number,
  ground: number,
  height: number,
  speed: number
): Item[] {
  const items: Item[] = [];
  const x = column * TILE;
  for (let i = 1; i <= height; i += 1) {
    items.push(tile(ISLAND, 'Palm Trees Front', 9, x, ground - i * TILE));
    items.push(
      tile(ISLAND, 'Palm Trees Front', 10, x + TILE, ground - i * TILE)
    );
  }
  items.push(
    animation(
      `${ISLAND} Palm Tree`,
      'P Front',
      x,
      ground - height * TILE - 48,
      speed
    )
  );
  return items;
}

function backPalm(
  column: number,
  ground: number,
  height: number,
  speed: number
): Item[] {
  const items: Item[] = [];
  const x = column * TILE;
  for (let i = 1; i <= height; i += 1) {
    items.push(tile(ISLAND, 'Palm Trees Back', 7, x, ground - i * TILE));
    items.push(tile(ISLAND, 'Palm Trees Back', 8, x + TILE, ground - i * TILE));
  }
  items.push(
    animation(
      `${ISLAND} Palm Tree`,
      'P Back',
      x,
      ground - height * TILE - 64,
      speed
    )
  );
  return items;
}

const cloud = (x: number, y: number, tiles: number[]) =>
  tiles.map((id, i) => tile(ISLAND, 'Clouds', id, x + i * TILE, y));

/** The same format as the backgrounds of the levels */
function createData(): SpriteMashData {
  const sky: Item[] = [];
  const far: Item[] = [];
  const back: Item[] = [];
  const ground: Item[] = [];
  const front: Item[] = [];

  for (let y = 0; y < SEA_BED + 1; y += 1) {
    for (let x = 0; x < COLUMNS; x += 1) {
      const id = y < 11 ? 1 : y === 11 ? 2 : y === 12 ? 3 : 4;
      sky.push(tile(ISLAND, 'Sky and Water', id, x * TILE, y * TILE));
    }
  }
  far.push(
    ...cloud(40, 96, [14, 15, 16, 17]),
    ...cloud(470, 170, [8, 9, 10]),
    ...cloud(700, 70, [14, 15, 16, 17]),
    ...cloud(1010, 140, [8, 9, 10]),
    ...cloud(1560, 90, [14, 15, 16, 17]),
    ...cloud(1240, 48, [8, 9, 10])
  );
  for (const [size, x, y] of [
    ['Big', 330, 440],
    ['Medium', 20, 500],
    ['Small', 180, 600],
    ['Big', 60, 590],
    ['Small', 520, 470],
    ['Medium', 760, 460],
    ['Big', 1000, 430],
    ['Medium', 1700, 480],
    ['Big', 1740, 580],
    ['Small', 360, 640],
  ] as const) {
    far.push(animation(`${ISLAND} Water Reflect`, size, x, y));
  }
  // The arrival by ship
  far.push(
    animation('Merchant Ship', 'Ship Idle', 28, 512, 0.2),
    animation('Merchant Ship', 'No Wind', 38, 491, 0.4)
  );
  far.push(
    animation('Merchant Ship', 'Ship Idle', 1760, 512, 0.2),
    animation('Merchant Ship', 'Wind', 1770, 491, 0.4)
  );

  for (let x = JETTY.left + 1; x < JETTY.right; x += 4) {
    for (let y = 17; y < SEA_BED; y += 1) {
      back.push(tile(ISLAND, 'Objects', 10, x * TILE, y * TILE));
    }
  }
  back.push(
    ...backPalm(17, GROUND.beach, 4, 0.3),
    ...backPalm(28.5, GROUND.beach, 4, 0.2),
    ...backPalm(48, GROUND.hill, 3, 0.25)
  );

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLUMNS; x += 1) {
      if (isSolid(x, y)) {
        ground.push(
          tile(ISLAND, 'Terrain', terrainTile(x, y), x * TILE, y * TILE)
        );
        // The rounded corners of the rock let a little of the wall through
        if (y > 17 && x >= HOLD.left - 1 && x <= HOLD.right + 1) {
          back.push(
            tile(
              'Pirate Ship',
              'Back Wall',
              8 * WALL_COLUMNS + 2,
              x * TILE,
              y * TILE
            )
          );
        }
        continue;
      }
      const isInside = y >= 17 && x >= HOLD.left && x <= HOLD.right;
      if (isInside) {
        // Dark edges where the wall meets the rock
        const column = isSolid(x - 1, y) ? 1 : isSolid(x + 1, y) ? 3 : 2;
        const row = isSolid(x, y - 1) ? 7 : isSolid(x, y + 1) ? 9 : 8;
        back.push(
          tile(
            'Pirate Ship',
            'Back Wall',
            row * WALL_COLUMNS + column,
            x * TILE,
            y * TILE
          )
        );
      }
    }
  }

  const grass = [18, 20, 22, 25, 28, 34, 36, 40, 45, 49];
  grass.forEach((x, i) =>
    front.push(
      tile(
        ISLAND,
        'Grass',
        1 + (i % 2),
        x * TILE,
        (x > 32 ? 15 : 17) * TILE - TILE
      )
    )
  );
  front.push(
    ...palm(18, GROUND.beach, 3, 0.4),
    ...palm(50, GROUND.hill, 4, 0.35),
    tile(ISLAND, 'Objects', 10, 47 * TILE + 16, GROUND.hill - TILE),
    animation(`${ISLAND} Flag`, 'Flag', 47 * TILE, GROUND.hill - 140, 0.8)
  );

  // Below deck
  const floor = GROUND.hold;
  const onFloor = (
    name: string,
    x: number,
    bottom: number,
    asset = 'Merchant Ship'
  ) => animation(asset, name, x, floor - bottom);
  for (const [x, name] of [
    [604, 'Big'],
    [634, 'Small'],
    [940, 'Small'],
    [1090, 'Small'],
    [1490, 'Big'],
    [1462, 'Small'],
  ] as const) {
    front.push(
      animation(
        SHIP,
        name,
        x - 48,
        HOLD.top * TILE - (name === 'Big' ? 16 : 32),
        0.6
      )
    );
  }
  front.push(
    onFloor('Idle 2', 576, 64),
    onFloor('Idle', 1470, 64),
    onFloor('Idle 2', 1436, 64)
  );
  return { numLayers: 5, layers: [sky, far, back, ground, front] };
}

/**
 * The ship from the inside is on the layer "Background" of TileSets.aseprite.
 * That is a picture, not a tilemap, so AssetsLoader leaves it out. The engine
 * can read it as a frame, and here it is cut into tiles.
 */
export async function loadShipWalls(path: string): Promise<void> {
  const file = await Aseprite.load(path);
  file.ignoreLayers(['Grid', 'Platforms', 'Foreground']);
  const { data } = (await file.getFrame(0)).texture;
  const tiles = new Map<number, Texture>();
  for (let row = 0; row < WALL_ROWS; row += 1) {
    for (let column = 0; column < WALL_COLUMNS; column += 1) {
      const { canvas, context } = createCanvas(TILE, TILE);
      context.drawImage(data, -column * TILE, -row * TILE);
      tiles.set(row * WALL_COLUMNS + column, Texture.fromImage(canvas));
    }
  }
  GlobalContext.get<AssetsMap>('assets')['Pirate Ship'].tilemaps['Back Wall'] =
    tiles;
}

export function createWorld(): Node2D {
  const world = new Node2D(undefined, [
    new Sky(),
    SpriteMash.fromData(createData()).mergeStaticSprites('menu-world'),
  ]);
  const plank = (x: number, y: number, width: number) =>
    world.addChild(new Platform(new Vector(x, y), new Vector(width, 1)));
  plank(JETTY.left * TILE, GROUND.beach, (JETTY.right - JETTY.left) * TILE);
  plank(HATCH.left * TILE, GROUND.beach, 2 * TILE);
  for (const y of PLANKS) plank(HATCH.left * TILE - 16, y, 3 * TILE);
  return world;
}
