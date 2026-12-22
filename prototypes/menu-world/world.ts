import { GlobalContext, Vector } from '@engine/core';
import { Node2D, SpriteMash, type SpriteMashData } from '@engine/elements';
import { Aseprite, Texture, type AssetsMap } from '@engine/loaders';
import { createCanvas, type AnyContext2D } from '@engine/utils';
import { Platform } from '@game/entities';

export const TILE = 32;
const COLUMNS = 55;
const ROWS = 33;
/** What the picture of the whole world shows */
export const WORLD = {
  x: 0,
  y: 5 * TILE,
  width: COLUMNS * TILE,
  height: (ROWS - 5) * TILE,
};

/** The height of what the captain stands on */
export const GROUND = { beach: 17 * TILE, hill: 15 * TILE, hold: 30 * TILE };
export type Ground = keyof typeof GROUND;

/** The hatch in the beach: he drops through it and jumps back up */
export const HATCH = { left: 31, right: 32, x: 32 * TILE };
export const HILL_START = 33 * TILE;
export const PLANKS = [25.7 * TILE, 21.4 * TILE];

const HOLD = { left: 19, right: 48, bottom: 29 };
const SEA_BED = 20;
const HORIZON = 12 * TILE + 22;
const JETTY = { left: 5.5, right: 17 };
/** The pool between the left cliff and the beach is five pieces of water wide */
const CLIFFS = { left: 1, right: 52 };

/** Rows of rock end here. Signs are bigger on phones, so the rooms are too. */
export interface Rooms {
  beach: number;
  hill: number;
  hold: number;
}
export const ROOMS = {
  computer: { beach: 10, hill: 7, hold: 23 },
  sideways: { beach: 6, hill: 2, hold: 21 },
  upright: { beach: 2, hill: -6, hold: 19 },
};

type Item = SpriteMashData['layers'][number][number];
type Side = 'T' | 'L' | 'R' | 'B' | 'tl' | 'tr' | 'bl' | 'br';
type Test = (x: number, y: number) => boolean;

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

/**
 * Rock, the ship's planks and its back wall have their tiles in the same
 * order. This is where each terrain tile is in that order.
 */
const SHEET = [
  [1, 2, 3, 0, 4, 0, 5, 6, 0, 7, 8, 0, 9, 10, 0, 11, 0],
  [12, 13, 14, 0, 15, 0, 16, 17, 0, 18, 19, 0, 20, 21, 0, 22, 23],
  [24, 25, 26, 0, 27, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 28, 29, 0, 30, 31, 0, 32, 33, 0, 34, 35],
  [36, 37, 38, 0, 39, 0, 40, 41, 0, 42, 43, 0, 44, 45, 0, 46, 47],
];
const PLANKS_ROW = 1;
const WALL_ROW = 7;

/** The tile that fits to its eight neighbours */
function fittingTile(x: number, y: number, isSame: Test): number {
  const open = (dx: number, dy: number) => !isSame(x + dx, y + dy);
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
  const isOpen = sides.filter(([, is]) => is).map(([side]) => side);
  return TERRAIN[isOpen.join(' ')];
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
const MERCHANT = 'Merchant Ship';

/** Pieces that don't move, but are frames in their files */
const PIECES = [
  [SHIP, 'Other', 0],
  [SHIP, 'Other', 1],
  [SHIP, 'Other', 2],
  [SHIP, 'Other', 3],
  [SHIP, 'Other', 4],
  [SHIP, 'Other', 5],
  [SHIP, 'Window Light', 0],
  [MERCHANT, 'Idle', 0],
  [MERCHANT, 'Idle 2', 0],
  [MERCHANT, 'Idle 3', 0],
] as const;
const NAMES = [
  'barrel',
  'round barrel',
  'blue bottle',
  'lying blue bottle',
  'green bottle',
  'lying green bottle',
  'window light',
  'crate',
  'strong barrel',
  'chest',
] as const;
type Piece = (typeof NAMES)[number];

/** All pieces are in the middle of a frame of 96 pixels, standing on y = 64 */
const FEET = 64;
const piece = (name: Piece, centre: number, bottom: number): Item =>
  tile(SHIP, 'Pieces', NAMES.indexOf(name), centre - 48, bottom - FEET);

const TRUNK = {
  front: ['Palm Trees Front', 9, 10, 'P Front', 48],
  back: ['Palm Trees Back', 7, 8, 'P Back', 64],
} as const;

function palm(
  kind: keyof typeof TRUNK,
  column: number,
  ground: number,
  height: number,
  speed: number
): Item[] {
  const [tileset, left, right, crown, crownHeight] = TRUNK[kind];
  const x = Math.round(column * TILE);
  const items: Item[] = [];
  for (let i = 1; i <= height; i += 1) {
    items.push(
      tile(ISLAND, tileset, left, x, ground - i * TILE),
      tile(ISLAND, tileset, right, x + TILE, ground - i * TILE)
    );
  }
  if (kind === 'front') {
    // Its roots are visible in the ground
    items.push(
      tile(ISLAND, tileset, 12, x, ground),
      tile(ISLAND, tileset, 13, x + TILE, ground)
    );
  }
  items.push(
    animation(
      `${ISLAND} Palm Tree`,
      crown,
      x,
      ground - height * TILE - crownHeight,
      speed
    )
  );
  return items;
}

/** The clouds on the horizon. They fit to themselves on both sides. */
const CLOUD_BANK = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 18, 19, 0, 0, 0],
  [0, 20, 21, 22, 0, 0, 0, 0, 0, 27, 28, 29, 0, 0],
  [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 39, 40, 41, 42],
  [39, 39, 39, 39, 43, 44, 45, 46, 39, 39, 39, 39, 47, 48],
];
const BIG_CLOUD = [
  [1, 2, 3, 0, 0],
  [4, 5, 6, 7, 0],
  [11, 12, 12, 12, 13],
];
const CLOUD = [
  [14, 15, 16, 17],
  [24, 25, 25, 26],
];
const SMALL_CLOUD = [[8, 9, 10]];
const GLITTER = [[49, 50, 0, 51, 52, 53, 54, 55, 56, 57]];
const clouds = (x: number, y: number, tiles: number[][]): Item[] =>
  tiles.flatMap((row, r) =>
    row.flatMap((id, c) =>
      id ? [tile(ISLAND, 'Clouds', id, x + c * TILE, y + r * TILE)] : []
    )
  );

function createTests(rooms: Rooms) {
  const ceiling = (x: number) => {
    if (x < 5) return rooms.beach + 1;
    if (x === 15 || x === 16) return rooms.beach + 2;
    if (x < 29) return rooms.beach;
    if (x < 31) return rooms.beach + 1;
    if (x < 35) return Math.min(rooms.hill + 2, rooms.beach);
    return x < 49 ? rooms.hill : rooms.hill + 2;
  };
  const floor = (x: number) => {
    if (x < JETTY.right) return SEA_BED;
    if (x <= HATCH.right) return 17;
    return x < CLIFFS.right - 1 ? 15 : 13;
  };
  const isSky: Test = (x, y) =>
    x > CLIFFS.left && x < CLIFFS.right && y >= ceiling(x) && y < floor(x);
  const isInside: Test = (x, y) =>
    y <= HOLD.bottom &&
    (y >= rooms.hold
      ? x >= HOLD.left && x <= HOLD.right
      : y >= 17 && x >= HATCH.left && x <= HATCH.right);
  return { isSky, isInside, floor };
}

/** The same format as the backgrounds of the levels */
function createData(rooms: Rooms): SpriteMashData {
  const sky: Item[] = [];
  const far: Item[] = [];
  const back: Item[] = [];
  const ground: Item[] = [];
  const front: Item[] = [];
  const { isSky, isInside, floor } = createTests(rooms);
  const isSolid: Test = (x, y) => !isSky(x, y) && !isInside(x, y);
  const { beach, hill, hold } = GROUND;

  for (let y = Math.min(rooms.beach, rooms.hill); y <= SEA_BED; y += 1) {
    for (let x = CLIFFS.left; x <= CLIFFS.right; x += 1) {
      const id = y < 11 ? 1 : y === 11 ? 2 : y === 12 ? 3 : 4;
      sky.push(tile(ISLAND, 'Sky and Water', id, x * TILE, y * TILE));
    }
  }
  far.push(
    ...clouds(260, 250, BIG_CLOUD),
    ...clouds(930, 235, CLOUD),
    ...clouds(1330, 190, BIG_CLOUD),
    ...clouds(560, 130, CLOUD),
    ...clouds(1180, 40, BIG_CLOUD),
    ...clouds(1480, -60, CLOUD),
    ...clouds(1290, -150, SMALL_CLOUD),
    ...clouds(120, 180, SMALL_CLOUD)
  );
  for (
    let x = -190;
    x < CLIFFS.right * TILE;
    x += CLOUD_BANK[0].length * TILE
  ) {
    far.push(...clouds(x, HORIZON - 4 * TILE, CLOUD_BANK));
  }
  for (const x of [70, 420, 880, 1250]) {
    far.push(...clouds(x, HORIZON + 4, GLITTER));
  }
  for (const [size, x, y] of [
    ['Big', 330, 450],
    ['Medium', 100, 470],
    ['Small', 520, 480],
    ['Medium', 760, 470],
    ['Big', 940, 440],
    ['Big', 1450, 445],
  ] as const) {
    far.push(animation(`${ISLAND} Water Reflect`, size, x, y));
  }

  // The rock is only drawn near the sky, so clouds must not go further
  const isVisible = ({ position: { x, y } }: Item) =>
    [0, 1].some(right =>
      [0, 1].some(down =>
        isSky(Math.floor(x / TILE) + right, Math.floor(y / TILE) + down)
      )
    );
  const visible = far.filter(item => item.type !== 'static' || isVisible(item));

  // The jetty, with the ship that has just arrived
  back.push(
    animation(MERCHANT, 'Ship Idle', 72, 514, 0.2),
    animation(MERCHANT, 'No Wind', 82, 493, 0.4)
  );
  for (let x = 7; x < JETTY.right; x += 4) {
    for (let y = 17; y < SEA_BED; y += 1) {
      back.push(tile(ISLAND, 'Objects', 10, x * TILE, y * TILE));
    }
  }
  for (let x = 2 * TILE; x < JETTY.right * TILE; x += 96) {
    back.push(animation(MERCHANT, 'Water', x, SEA_BED * TILE - 95, 0.3));
  }
  back.push(
    animation(MERCHANT, 'Reflexes 1', 130, SEA_BED * TILE - 100, 0.25),
    animation(MERCHANT, 'Reflexes 2', 330, SEA_BED * TILE - 100, 0.2),
    animation(MERCHANT, 'Reflexes 1', 440, SEA_BED * TILE - 100, 0.15)
  );

  back.push(
    ...palm('back', 16.8, beach, 4, 0.3),
    ...palm('back', 19.2, beach, 2, 0.2),
    ...palm('back', 26.4, beach, 5, 0.25),
    ...palm('back', 30.2, beach, 2, 0.2),
    ...palm('back', 34.1, hill, 3, 0.25),
    ...palm('back', 35.6, hill, 2, 0.2),
    ...palm('back', 46.2, hill, 2, 0.3),
    ...palm('back', 48.4, hill, 3, 0.2),
    ...palm('back', 50.3, hill, 1, 0.25)
  );

  // The ship below: its wall, and planks where it meets the rock
  for (let y = Math.min(rooms.beach, rooms.hill) - 2; y < ROWS; y += 1) {
    for (let x = 0; x < COLUMNS; x += 1) {
      const isShip = y >= 18 && x >= HOLD.left - 1 && x <= HOLD.right + 1;
      const fromShip = (id: number, sheetRow: number) => {
        const row = SHEET.findIndex(ids => ids.includes(id));
        const place =
          (sheetRow + row) * WALL_COLUMNS + SHEET[row].indexOf(id) + 1;
        return tile('Pirate Ship', 'Inside', place, x * TILE, y * TILE);
      };
      if (isSolid(x, y)) {
        const id = fittingTile(x, y, isSolid);
        ground.push(
          isShip
            ? fromShip(id, PLANKS_ROW)
            : tile(ISLAND, 'Terrain', id, x * TILE, y * TILE)
        );
      } else if (isInside(x, y)) {
        back.push(fromShip(fittingTile(x, y, isInside), WALL_ROW));
      }
      if (
        y === floor(x) &&
        x >= JETTY.right &&
        x < CLIFFS.right &&
        !isInside(x, y) &&
        (x * 7) % 5 < 3
      ) {
        front.push(
          tile(ISLAND, 'Grass', 1 + (x % 2), x * TILE, (y - 1) * TILE)
        );
      }
    }
  }

  front.push(
    // A palm that grows out of the cliff
    tile(ISLAND, 'Palm Trees Front', 6, TILE, 14 * TILE),
    tile(ISLAND, 'Palm Trees Front', 7, 2 * TILE, 14 * TILE),
    tile(ISLAND, 'Palm Trees Front', 8, 3 * TILE, 14 * TILE),
    animation(`${ISLAND} Palm Tree`, 'P Front', 2 * TILE, 14 * TILE - 48, 0.3),
    ...palm('front', 17.9, beach, 3, 0.4),
    ...palm('front', 29, beach, 3, 0.45),
    ...palm('front', 46.7, hill, 4, 0.35),
    tile(ISLAND, 'Objects', 10, 48 * TILE, hill - TILE),
    animation(`${ISLAND} Flag`, 'Flag', 47.5 * TILE, hill - 140, 0.8),
    tile(ISLAND, 'Objects', 6, 49 * TILE + 32, hill - TILE),
    tile(ISLAND, 'Objects', 7, 50 * TILE + 32, hill - TILE),
    piece('strong barrel', 1080, hill),
    piece('crate', 208, beach)
  );
  // On phones the signs are bigger and somebody already stands there
  if (rooms === ROOMS.computer) front.push(piece('strong barrel', 505, beach));

  // Below deck
  const top = rooms.hold * TILE;
  for (const [x, size] of [
    [622, 'Big'],
    [646, 'Small'],
    [905, 'Small'],
    [984, 'Big'],
    [1066, 'Small'],
    [1410, 'Small'],
    [1548, 'Big'],
  ] as const) {
    const up = size === 'Big' ? 20 : 32;
    front.push(animation(SHIP, size, x - 48, top - up, 0.6));
  }
  for (const x of [936, 1112, 1440]) {
    back.push(
      animation(SHIP, 'Window', x - 48, hold - 210, 0.6),
      piece('window light', x - 38, hold - 210 + FEET + 7)
    );
  }
  back.push(animation(SHIP, 'Door', 1024 - 48, hold - FEET, 0));
  for (const [x, y] of [
    [1002, PLANKS[0]],
    [1046, PLANKS[0]],
    [626, hold - 21],
    [1546, hold - 21],
  ]) {
    back.push(animation(SHIP, 'Candle Light', x - 48, y - 63, 0.5));
    front.push(animation(SHIP, 'Candle', x - 48, y - 57, 0.8));
  }
  front.push(
    piece('barrel', 626, hold),
    piece('round barrel', 650, hold),
    piece('green bottle', 668, hold),
    piece('lying blue bottle', 680, hold),
    piece('round barrel', 1492, hold),
    piece('round barrel', 1514, hold),
    piece('round barrel', 1503, hold - 18),
    piece('blue bottle', 1472, hold),
    piece('barrel', 1546, hold)
  );
  // Everything that stands still is one picture, whatever moves comes on top.
  // Mixed layers become many big pictures, and those are slow without a GPU.
  const all = [sky, visible, back, ground, front].flat();
  return {
    numLayers: 2,
    layers: [
      all.filter(item => item.type === 'static'),
      all.filter(item => item.type !== 'static'),
    ],
  };
}

/** The tiles of the ship's inside, at the top left of their layer */
const WALL_COLUMNS = 19;
const WALL_ROWS = 13;

/**
 * The ship from the inside is on the layer "Background" of TileSets.aseprite.
 * That is a picture, not a tilemap, so AssetsLoader leaves it out. The engine
 * can read it as a frame, and here it is cut into tiles.
 */
export async function loadShip(path: string): Promise<void> {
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
  const assets = GlobalContext.get<AssetsMap>('assets');
  assets['Pirate Ship'].tilemaps['Inside'] = tiles;
  assets[SHIP].tilemaps['Pieces'] = new Map(
    PIECES.map(([asset, name, frame], i) => [
      i,
      assets[asset].animations[name].frames[frame].texture,
    ])
  );
}

/** Rock without an end, for screens that show more than the island */
class Rock extends Node2D {
  override draw(context: AnyContext2D) {
    context.fillStyle = '#33323d';
    context.fillRect(-3000, -3000, 8000, 8000);
  }
}

export function createWorld(rooms: Rooms): Node2D {
  // Only sprites at positive places can be merged into one picture
  const up = Math.max(0, -(Math.min(rooms.beach, rooms.hill) - 2)) * TILE;
  const data = createData(rooms);
  for (const item of data.layers.flat()) item.position.y += up;
  const mash = SpriteMash.fromData(data).mergeStaticSprites(
    `menu-world:${rooms.hill}`
  );
  mash.position = new Vector(0, -up);
  const world = new Node2D(undefined, [new Rock(), mash]);
  const plank = (x: number, y: number, width: number) =>
    world.addChild(new Platform(new Vector(x, y), new Vector(width, 1)));
  plank(JETTY.left * TILE, GROUND.beach, (JETTY.right - JETTY.left) * TILE);
  plank(HATCH.left * TILE, GROUND.beach, 2 * TILE);
  for (const y of PLANKS) plank(HATCH.left * TILE, y, 2 * TILE);
  return world;
}
