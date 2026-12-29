import { Vector } from '@engine/core';
import {
  AnimatedSprite,
  Node2D,
  type Sprite,
  SpriteMash,
} from '@engine/elements';
import type { Texture } from '@engine/loaders';
import type { AnyContext2D } from '@engine/utils';
import { Platform } from '@game/entities';
import type { PlaceLight, Point } from '@game/light';
import type { ScreenKind } from '@game/screen';
import { createTexture } from '@gui';
import { Lantern } from '../../level/places/lantern';
import {
  animation,
  ISLAND,
  MERCHANT,
  palm,
  PIECE,
  piece,
  SHIP,
  shipTile,
  tile,
  TILE,
} from './pieces';
import Sky, { HORIZON } from './Sky';
import { getFittingTile, type TileTest } from './terrain';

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
const JETTY = { left: 5.5, right: 17 };
const CLIFFS = { left: 1, right: 52 };

/** As high as the clouds on the horizon allow. The island says where. */
const SUN_Y = 330;

/** Rows of rock end here. On upright phones the signs are higher. */
const ROOMS = {
  computer: { beach: 10, hill: 7, hold: 23 },
  sideways: { beach: 6, hill: 2, hold: 21 },
  upright: { beach: 2, hill: -6, hold: 19 },
};
type Rooms = (typeof ROOMS)[ScreenKind];

/** Light on the water */
const GLITTER = [49, 50, 0, 51, 52, 53, 54, 55, 56, 57];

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

function createSky(rooms: Rooms, isMoving: boolean, sun: Point): Sky {
  // Also behind the edges of the rock, which are not straight
  const top = Math.min(rooms.beach, rooms.hill);
  const area = {
    x: CLIFFS.left * TILE,
    y: top * TILE,
    width: (CLIFFS.right + 1 - CLIFFS.left) * TILE,
    height: (SEA_BED + 1 - top) * TILE,
  };
  return new Sky(area, isMoving, undefined, sun);
}

/** What shines on the far water */
function createGlitter(): Node2D[] {
  const parts: Node2D[] = [];
  for (const start of [70, 420, 880, 1250]) {
    GLITTER.forEach((id, i) => {
      const x = start + i * TILE;
      if (id) parts.push(tile(ISLAND, 'Clouds', id, x, HORIZON + 4));
    });
  }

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
function createJetty(): Record<'back' | 'water', Node2D[]> {
  const seaBed = SEA_BED * TILE;
  const back: Node2D[] = [
    animation(MERCHANT, 'Ship Idle', 72, 514, 0.2),
    animation(MERCHANT, 'No Wind', 82, 493, 0.4),
  ];
  for (let x = 7; x < JETTY.right; x += 4) {
    for (let y = GROUND.beach; y < seaBed; y += TILE) {
      back.push(tile(ISLAND, 'Objects', 10, x * TILE, y));
    }
  }
  const water: Node2D[] = [];
  for (let x = 2 * TILE; x < JETTY.right * TILE; x += 96) {
    water.push(animation(MERCHANT, 'Water', x, seaBed - 95, 0.3));
  }
  water.push(
    animation(MERCHANT, 'Reflexes 1', 130, seaBed - 100, 0.25),
    animation(MERCHANT, 'Reflexes 2', 330, seaBed - 100, 0.2),
    animation(MERCHANT, 'Reflexes 1', 440, seaBed - 100, 0.15)
  );
  return { back, water };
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
            ? shipTile('planks', id, ...place)
            : tile(ISLAND, 'Terrain', id, ...place)
        );
      } else if (isInside(x, y)) {
        wall.push(shipTile('wall', getFittingTile(x, y, isInside), ...place));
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

/** In the ship, all in pixels */
const WINDOWS = [936, 1112, 1440];
const CANDLES = [
  [1002, PLANKS[0]],
  [1046, PLANKS[0]],
  [626, GROUND.hold - 21],
  [1546, GROUND.hold - 21],
] as const;
/** Next to the signs, or below them on upright phones */
function createLanterns(kind: ScreenKind, isMoving: boolean): Lantern[] {
  const hang = (x: number, length: number) =>
    Lantern.hanging(x, ROOMS[kind].hold, length, isMoving ? 1 : 0);
  const ground = GROUND.hold / TILE;
  return kind === 'upright'
    ? [
        hang(23.6, 0.3),
        // On the left of the shelves
        hang(36.9, 2.6),
        Lantern.standing(26.7, ground),
        Lantern.standing(40.7, ground),
      ]
    : [hang(21.2, 0.3), hang(35.6, 1.5), hang(47, 1.4)];
}

function createHold(rooms: Rooms) {
  const { hold } = GROUND;
  const top = rooms.hold * TILE;
  const back: Node2D[] = [];
  const front: Node2D[] = [];
  const chains: Node2D[] = [];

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
    chains.push(animation(SHIP, size, x - PIECE.center, top - up, 0.6));
  }
  for (const x of WINDOWS) {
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
  for (const [x, y] of CANDLES) {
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
  return { back, front, chains };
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

/** Everything the light falls on that stands still, as one picture */
function createStillDrawer(
  sprites: Sprite[],
  up: number
): (context: AnyContext2D) => void {
  let picture: Texture | undefined;
  return context => {
    // It is big, and only needed where there is light
    picture ??= createTexture(COLUMNS * TILE, ROWS * TILE + up, big =>
      sprites.forEach(({ texture, ownPosition: { x, y } }) =>
        big.drawImage(texture.data, x, y)
      )
    );
    context.drawImage(picture.data, 0, -up);
  };
}

/** Day outside, and lamps in the ship */
function createLights(
  rooms: Rooms,
  sun: Point,
  lanterns: Lantern[],
  solid: Record<'outside' | 'inside', Node2D[]>
): PlaceLight[] {
  const { left, right } = HOLD;
  const bottom = SEA_BED * TILE;
  // The surface of the water at the jetty
  const water = bottom - 45;
  const top = rooms.hold * TILE;
  const room = {
    x: left * TILE,
    y: top,
    width: (right + 1 - left) * TILE,
    height: GROUND.hold - top,
  };
  const hatch = {
    x: HATCH.left * TILE,
    y: GROUND.beach,
    width: (HATCH.right + 1 - HATCH.left) * TILE,
    height: top - GROUND.beach,
  };
  const candles = CANDLES.map(([x, y]) => ({
    x,
    y: y - 80 + PIECE.feet,
    reach: 95,
    brightness: 0.75,
  }));
  return [
    {
      kind: 'sun',
      sun,
      bottom,
      pool: {
        x: CLIFFS.left * TILE,
        y: water,
        width: (JETTY.right - CLIFFS.left) * TILE,
        height: bottom - water,
      },
      // On upright phones the ship is almost as high as the sea
      indoors: [room, hatch],
      solid: solid.outside,
    },
    {
      kind: 'lamps',
      get lamps() {
        return [...lanterns.map(({ lamp }) => lamp), ...candles];
      },
      portholes: WINDOWS.map(x => ({
        x: x + 2,
        y: GROUND.hold - 210 + PIECE.feet - 28,
      })),
      room,
      solid: solid.inside,
    },
  ];
}

export interface IslandScenery {
  scenery: Node2D;
  /** Clouds, ships, lanterns and light stay as they are */
  isStill: boolean;
  sky: Sky;
  /** The middle of the sun. It can be moved. */
  sun: Point;
  lights: PlaceLight[];
  /** All that stands still and gets light, in positions on the island */
  drawStill: (context: AnyContext2D) => void;
}

/**
 * The island behind the menus: a jetty, a beach, a hill, and below them the
 * inside of a ship. Without signs and characters.
 * @param isMoving Clouds and ships go along
 */
export function createScenery(
  kind: ScreenKind,
  isMoving = true
): IslandScenery {
  const rooms = ROOMS[kind];
  const isSky: TileTest = (x, y) =>
    x > CLIFFS.left &&
    x < CLIFFS.right &&
    y >= ceilingAt(x, rooms) &&
    y < floorAt(x);
  const { wall, ground, grass } = createGround(rooms, isSky);
  const palms = createPalms();
  const jetty = createJetty();
  const hold = createHold(rooms);
  const outside = [
    ...ground,
    ...grass,
    ...palms.front,
    ...createThingsOutside(kind),
  ];
  const parts = [
    ...createGlitter(),
    ...jetty.back,
    ...jetty.water,
    ...palms.back,
    ...wall,
    ...hold.back,
    ...outside,
    ...hold.chains,
    ...hold.front,
  ];
  const lit = [...jetty.back, ...palms.back, ...outside, ...hold.front];
  const [stillLit, movingLit] = [
    lit.filter(part => !(part instanceof AnimatedSprite)) as Sprite[],
    lit.filter(part => part instanceof AnimatedSprite),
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
  const sun = { x: 0, y: SUN_Y };
  const lanterns = createLanterns(kind, isMoving);
  const platforms = createPlatforms();
  const sky = createSky(rooms, isMoving, sun);
  const scenery = new Node2D(undefined, [sky, mash, ...platforms, ...lanterns]);
  return {
    scenery,
    isStill: !isMoving,
    sky,
    sun,
    lights: createLights(rooms, sun, lanterns, {
      outside: [...movingLit, ...platforms],
      inside: [],
    }),
    drawStill: createStillDrawer(stillLit, up),
  };
}
