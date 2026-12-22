import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite, SpriteMash } from '@engine/elements';
import type { AssetsMap, Texture } from '@engine/loaders';
import { Platform } from '@game/entities';
import { crop } from '@gui';
import { getFittingTile, getPlaceInSheet, type TileTest } from './terrain';

const TILE = 32;
const COLUMNS = 55;
const ROWS = 33;

/** The height of what everything stands on */
export const GROUND = { beach: 17 * TILE, hill: 15 * TILE, hold: 30 * TILE };

/** The way from the beach into the ship */
export const HATCH = { left: 31, right: 32 };
export const HATCH_X = 32 * TILE;
/** The rock of the hill starts here */
export const HILL_X = 33 * TILE;
/** Two small platforms in the hatch, the lower one first */
export const PLANKS = [Math.round(25.7 * TILE), Math.round(21.4 * TILE)];
/** The room in the ship */
const HOLD = { left: 19, right: 48, bottom: 29 };
const SEA_BED = 20;
const HORIZON = 12 * TILE + 22;
const JETTY = { left: 5.5, right: 17 };
const CLIFFS = { left: 1, right: 52 };

/** Which kind of screen the signs are made for */
export type ScreenKind = 'computer' | 'sideways' | 'upright';

/** Rows of rock end here. On upright phones the signs are higher. */
const ROOMS = {
  computer: { beach: 10, hill: 7, hold: 23 },
  sideways: { beach: 6, hill: 2, hold: 21 },
  upright: { beach: 2, hill: -6, hold: 19 },
};
type Rooms = (typeof ROOMS)[ScreenKind];

const ISLAND = 'Palm Tree Island';
const SHIP = 'Pirate Ship Decorations';
const MERCHANT = 'Merchant Ship';

const getAsset = (name: string) => GlobalContext.get<AssetsMap>('assets')[name];

function tile(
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

function animation(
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
} as const;

/** All pieces are in the middle of a picture, and stand this far down in it */
const PIECE = { center: 48, feet: 64 };

function piece(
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
function palm(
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
/** Light on the water, from the same tilemap */
const GLITTER = [[49, 50, 0, 51, 52, 53, 54, 55, 56, 57]];

const clouds = (x: number, y: number, tiles: number[][]): Sprite[] =>
  tiles.flatMap((row, r) =>
    row.flatMap((id, c) =>
      id ? [tile(ISLAND, 'Clouds', id, x + c * TILE, y + r * TILE)] : []
    )
  );

/** The row where the ground starts */
function floorAt(x: number): number {
  if (x < JETTY.right) return SEA_BED;
  if (x <= HATCH.right) return GROUND.beach / TILE;
  return x < CLIFFS.right - 1 ? GROUND.hill / TILE : 13;
}

function ceilingAt(x: number, { beach, hill }: Rooms): number {
  if (x < 5) return beach + 1;
  if (x === 15 || x === 16) return beach + 2;
  if (x < 29) return beach;
  if (x < 31) return beach + 1;
  if (x < 35) return Math.min(hill + 2, beach);
  return x < 49 ? hill : hill + 2;
}

function createSky(rooms: Rooms, isSky: TileTest): Node2D[] {
  const parts: Node2D[] = [];
  for (let y = Math.min(rooms.beach, rooms.hill); y <= SEA_BED; y += 1) {
    for (let x = CLIFFS.left; x <= CLIFFS.right; x += 1) {
      const id = y < 11 ? 1 : y === 11 ? 2 : y === 12 ? 3 : 4;
      parts.push(tile(ISLAND, 'Sky and Water', id, x * TILE, y * TILE));
    }
  }

  const far = [
    ...clouds(260, 250, BIG_CLOUD),
    ...clouds(930, 235, CLOUD),
    ...clouds(1330, 190, BIG_CLOUD),
    ...clouds(560, 130, CLOUD),
    ...clouds(1180, 40, BIG_CLOUD),
    ...clouds(1480, -60, CLOUD),
    ...clouds(1290, -150, SMALL_CLOUD),
    ...clouds(120, 180, SMALL_CLOUD),
  ];
  const bankWidth = CLOUD_BANK[0].length * TILE;
  for (let x = -190; x < CLIFFS.right * TILE; x += bankWidth) {
    far.push(...clouds(x, HORIZON - 4 * TILE, CLOUD_BANK));
  }
  for (const x of [70, 420, 880, 1250]) {
    far.push(...clouds(x, HORIZON + 4, GLITTER));
  }
  // The rock is only drawn near the sky, so clouds must not go further
  parts.push(
    ...far.filter(({ ownPosition: { x, y } }) =>
      [0, 1].some(right =>
        [0, 1].some(down =>
          isSky(Math.floor(x / TILE) + right, Math.floor(y / TILE) + down)
        )
      )
    )
  );

  // They move, so they are drawn over everything that stands still. That is
  // why they are only where no palm is. The two small ones start later in
  // their pictures: Medium at 58, Small at 65.
  for (const [size, x, y] of [
    ['Big', 330, 450],
    ['Medium', 100, 470],
    ['Small', 560, 450],
    ['Medium', 760, 470],
    ['Medium', 940, 444],
    ['Small', 1015, 464],
    ['Big', 1320, 445],
    ['Small', 1468, 446],
    ['Small', 1524, 462],
  ] as const) {
    parts.push(animation(`${ISLAND} Water Reflect`, size, x, y));
  }
  return parts;
}

/** With the ship that has just arrived */
function createJetty(): Node2D[] {
  const seaBed = SEA_BED * TILE;
  const parts: Node2D[] = [
    animation(MERCHANT, 'Ship Idle', 72, 514, 0.2),
    animation(MERCHANT, 'No Wind', 82, 493, 0.4),
  ];
  for (let x = 7; x < JETTY.right; x += 4) {
    for (let y = GROUND.beach; y < seaBed; y += TILE) {
      parts.push(tile(ISLAND, 'Objects', 10, x * TILE, y));
    }
  }
  for (let x = 2 * TILE; x < JETTY.right * TILE; x += 96) {
    parts.push(animation(MERCHANT, 'Water', x, seaBed - 95, 0.3));
  }
  parts.push(
    animation(MERCHANT, 'Reflexes 1', 130, seaBed - 100, 0.25),
    animation(MERCHANT, 'Reflexes 2', 330, seaBed - 100, 0.2),
    animation(MERCHANT, 'Reflexes 1', 440, seaBed - 100, 0.15)
  );
  return parts;
}

const PLANKS_ROW = 1;
const WALL_ROW = 7;

/** A tile of the ship from the inside, which the file has as one picture */
function shipTile(id: number, firstRow: number, x: number, y: number): Sprite {
  const picture = getAsset('Pirate Ship').pictures?.['Background'];
  const { row, column } = getPlaceInSheet(id);
  const left = (column + 1) * TILE;
  const top = (firstRow + row) * TILE;
  const texture: Texture | undefined =
    picture && crop(picture, left, top, TILE, TILE);
  return new Sprite(texture, new Vector(x, y));
}

/** The rock, the planks of the ship in it, and the grass on top */
function createGround(rooms: Rooms, isSky: TileTest) {
  const wall: Node2D[] = [];
  const ground: Node2D[] = [];
  const grass: Node2D[] = [];
  const isInside: TileTest = (x, y) =>
    y <= HOLD.bottom &&
    (y >= rooms.hold
      ? x >= HOLD.left && x <= HOLD.right
      : y >= GROUND.beach / TILE && x >= HATCH.left && x <= HATCH.right);
  const isSolid: TileTest = (x, y) => !isSky(x, y) && !isInside(x, y);

  for (let y = Math.min(rooms.beach, rooms.hill) - 2; y < ROWS; y += 1) {
    for (let x = 0; x < COLUMNS; x += 1) {
      const place = [x * TILE, y * TILE] as const;
      if (isSolid(x, y)) {
        const id = getFittingTile(x, y, isSolid);
        const isShip = y >= 18 && x >= HOLD.left - 1 && x <= HOLD.right + 1;
        ground.push(
          isShip
            ? shipTile(id, PLANKS_ROW, ...place)
            : tile(ISLAND, 'Terrain', id, ...place)
        );
      } else if (isInside(x, y)) {
        wall.push(shipTile(getFittingTile(x, y, isInside), WALL_ROW, ...place));
      }
      const hasGrass =
        y === floorAt(x) &&
        x >= JETTY.right &&
        x < CLIFFS.right &&
        !isInside(x, y) &&
        (x * 7) % 5 < 3;
      if (hasGrass) {
        const [left, top] = place;
        grass.push(tile(ISLAND, 'Grass', 1 + (x % 2), left, top - TILE));
      }
    }
  }
  return { wall, ground, grass };
}

function createPalms() {
  const { beach, hill } = GROUND;
  return {
    back: [
      ...palm('back', 16.8, beach, 4, 0.3),
      ...palm('back', 19.2, beach, 2, 0.2),
      ...palm('back', 26.4, beach, 5, 0.25),
      ...palm('back', 30.2, beach, 2, 0.2),
      ...palm('back', 34.1, hill, 3, 0.25),
      ...palm('back', 35.6, hill, 2, 0.2),
      ...palm('back', 46.2, hill, 2, 0.3),
      ...palm('back', 48.4, hill, 3, 0.2),
      ...palm('back', 50.3, hill, 1, 0.25),
    ],
    front: [
      // One grows out of the cliff
      ...[6, 7, 8].map((id, i) =>
        tile(ISLAND, 'Palm Trees Front', id, (1 + i) * TILE, 14 * TILE)
      ),
      animation(
        `${ISLAND} Palm Tree`,
        'P Front',
        2 * TILE,
        14 * TILE - 48,
        0.3
      ),
      ...palm('front', 17.9, beach, 3, 0.4),
      ...palm('front', 29, beach, 3, 0.45),
      ...palm('front', 46.7, hill, 4, 0.35),
    ],
  };
}

function createThingsOutside(kind: ScreenKind): Node2D[] {
  const { beach, hill } = GROUND;
  const things: Node2D[] = [
    tile(ISLAND, 'Objects', 10, 48 * TILE, hill - TILE),
    animation(`${ISLAND} Flag`, 'Flag', 47.5 * TILE, hill - 140, 0.8),
    // A chest with coins
    tile(ISLAND, 'Objects', 6, 50 * TILE, hill - TILE),
    tile(ISLAND, 'Objects', 7, 51 * TILE, hill - TILE),
    piece('strongBarrel', 1080, hill),
    piece('crate', 208, beach),
  ];
  // On phones the sign is closer to it, and somebody already stands there
  if (kind === 'computer') {
    things.push(piece('strongBarrel', 505, beach));
  }
  return things;
}

function createHold(rooms: Rooms) {
  const { hold } = GROUND;
  const top = rooms.hold * TILE;
  const back: Node2D[] = [];
  const front: Node2D[] = [];

  for (const [x, size] of [
    [622, 'Big'],
    [646, 'Small'],
    [905, 'Small'],
    [984, 'Big'],
    [1066, 'Small'],
    [1410, 'Small'],
    [1548, 'Big'],
  ] as const) {
    // Chains
    const up = size === 'Big' ? 20 : 32;
    front.push(animation(SHIP, size, x - PIECE.center, top - up, 0.6));
  }
  for (const x of [936, 1112, 1440]) {
    const y = hold - 210;
    back.push(
      animation(SHIP, 'Window', x - PIECE.center, y, 0.6),
      // Its round end is exactly as big as the glass
      animation(SHIP, 'Window Light', x - PIECE.center - 29, y + 17)
    );
  }
  const door = animation(SHIP, 'Door', 1024 - 48, hold - PIECE.feet);
  door.stop();
  back.push(door);
  for (const [x, y] of [
    [1002, PLANKS[0]],
    [1046, PLANKS[0]],
    [626, hold - 21],
    [1546, hold - 21],
  ]) {
    const left = x - PIECE.center;
    back.push(animation(SHIP, 'Candle Light', left, y - 63, 0.5));
    front.push(animation(SHIP, 'Candle', left, y - 57, 0.8));
  }
  front.push(
    piece('barrel', 626, hold),
    piece('roundBarrel', 650, hold),
    piece('greenBottle', 668, hold),
    piece('lyingBlueBottle', 680, hold),
    piece('roundBarrel', 1492, hold),
    piece('roundBarrel', 1514, hold),
    piece('roundBarrel', 1503, hold - 18),
    piece('blueBottle', 1472, hold),
    piece('barrel', 1546, hold)
  );
  return { back, front };
}

function createPlatforms(): Node2D[] {
  const create = (x: number, y: number, width: number) =>
    new Platform(new Vector(x, y), new Vector(width, 1));
  const hatch = HATCH.left * TILE;
  return [
    create(JETTY.left * TILE, GROUND.beach, (JETTY.right - JETTY.left) * TILE),
    create(hatch, GROUND.beach, 2 * TILE),
    ...PLANKS.map(y => create(hatch, y, 2 * TILE)),
  ];
}

/**
 * The island behind the menus: a jetty, a beach, a hill, and below them the
 * inside of a ship. Without signs and characters.
 */
export function createScenery(kind: ScreenKind): Node2D {
  const rooms = ROOMS[kind];
  const isSky: TileTest = (x, y) =>
    x > CLIFFS.left &&
    x < CLIFFS.right &&
    y >= ceilingAt(x, rooms) &&
    y < floorAt(x);
  const { wall, ground, grass } = createGround(rooms, isSky);
  const palms = createPalms();
  const hold = createHold(rooms);
  const parts = [
    ...createSky(rooms, isSky),
    ...createJetty(),
    ...palms.back,
    ...wall,
    ...hold.back,
    ...ground,
    ...grass,
    ...palms.front,
    ...createThingsOutside(kind),
    ...hold.front,
  ];

  // Everything that stands still is one picture, whatever moves comes on top.
  // More than one such big picture would be slow without a GPU. Only sprites
  // at positive places can be merged, but the hill can go above zero.
  const up = Math.max(0, 2 - Math.min(rooms.beach, rooms.hill)) * TILE;
  const mash = new SpriteMash(2);
  const [still, moving] = [mash.getLayer(0), mash.getLayer(1)];
  for (const part of parts) {
    part.position = part.ownPosition.add(new Vector(0, up));
    (part instanceof AnimatedSprite ? moving : still).addChild(part);
  }
  mash.mergeStaticSprites(`menu-island:${kind}`);
  mash.position = new Vector(0, -up);
  return new Node2D(undefined, [mash, ...createPlatforms()]);
}
