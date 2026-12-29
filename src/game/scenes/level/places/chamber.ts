import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import type { StaticBody } from '@engine/physics';
import { createPlatformPicture } from '@game/entities';
import { piece, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Lamp } from '@game/light';
import { Lantern } from './lantern';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createDrip, createSparkle } from './life';
import {
  area,
  type At,
  belowBoard,
  candle,
  candleLamp,
  CAVE_COLOR,
  chain,
  createBoardChains,
  createCaveRock,
  createEdges,
  createRoomLight,
  createVariants,
  FLOOR_HEIGHT,
  layer,
  type LitRoom,
  onTopOf,
  scaled,
  SCENERY,
  spot,
  treasure,
} from './parts';
import { ToyChest } from './toys';

/** Everything here is in tiles, unless it says otherwise */
const FLOOR = 16;
const HTML = { left: 3, right: 14 };
const CSS = { left: 15, right: 26 };
/** On upright phones the side of the CSS is below the other one */
const SHIFT = { x: -12, y: 10 };

/**
 * Two long rows below the board, and six short ones beside it
 *
 * @param short Where the short ones start. The first row is the lowest.
 */
const createPlatforms = (long: number, short: number): PlatformConfig => ({
  platforms: [15, 14, 13, 12, 11, 10, 9, 8].map(y =>
    y > 13 ? { x: long, y, width: 11 } : { x: short, y, width: 6 }
  ),
  gridConfig: {
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 7,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 5, y: 0 },
});

const PAGE = new Vector(300, 260);
const WIDE_BOARD = [9.65, 3.65] as const;
const UPRIGHT_BOARD = [3.7, -2.45] as const;

/** One chamber for both, with the golden skull on a rock between them */
const SKULL = { x: 14, y: 14 };
const isAirWide: TileTest = (x, y) =>
  y < FLOOR &&
  x >= HTML.left &&
  x < CSS.right &&
  y >= (x >= 9 && x < 20 ? 2 : 4) &&
  !(x === SKULL.x && y >= SKULL.y);
const UPRIGHT_CEILING = -6;
/** Two floors, with the board above them */
const isAirUpright: TileTest = (x, y) =>
  y < FLOOR + SHIFT.y &&
  y >= UPRIGHT_CEILING &&
  x >= HTML.left &&
  x < HTML.right;

function createBeam(x: number, y: number, width: number): Node2D {
  const beam = createPlatformPicture(Math.round(width * TILE), 'beam');
  beam.position = scaled(x, y).sub(new Vector(0, 1));
  return beam;
}

const createGold = (x: number, y: number) => {
  const at = scaled(x, y);
  return piece('goldChest', at.x, at.y);
};

/** For the teacher, high above the platforms. The chains hold it. */
const LEDGE = { x: 3, y: 6.6, width: 2.1 };

/** Nothing burns there, but gold shines */
const skullLamp = (x: number, y: number): Lamp => ({
  x: Math.round(x * TILE),
  y: Math.round(y * TILE) - 8,
  reach: 90,
  brightness: 0.6,
});
const SWING = 0.4;
const CANDLE_REACH = 150;

/** @param bottom In tiles, too */
const createRoom = (top: number, bottom: number) =>
  area(SCENERY.left, top, SCENERY.right - SCENERY.left, bottom - top);

function createWideScenery(): LitRoom {
  const skull = [SKULL.x + 0.5, SKULL.y] as const;
  const things = [
    treasure('Golden Skull', ...skull),
    new ToyChest(7, FLOOR, true, 5),
    createGold(9.6, FLOOR),
    treasure('Red Potion', 11.6, FLOOR),
    treasure('Green Bottle', 17.4, FLOOR),
    new ToyChest(19.6, FLOOR, true, 7),
    createGold(22.3, FLOOR),
  ];
  const candles: At[] = [
    [10.6, 13.4],
    [18.4, 13.4],
  ];
  const lanterns = [
    Lantern.hanging(7, 4, 2.6, SWING),
    Lantern.hanging(23, 4, 1.9, SWING),
  ];
  const ledge = createBeam(LEDGE.x, LEDGE.y, LEDGE.width);
  const scenery = new Node2D(undefined, [
    ...layer(
      [
        ...createCaveRock(isAirWide, 12),
        ...[3.6, 8.4, 20.6, 25.4].flatMap(x => chain(x, 4, 8)),
        ...createBoardChains(PAGE, WIDE_BOARD, 2),
        ...things,
        ...candles.flatMap(at => candle(...at)),
        createDrip(4.9, 4, FLOOR, 7),
        createDrip(24, 4, FLOOR, 10),
        createSparkle(9.56, 15.75, 8),
        createSparkle(22.26, 15.75, 6),
      ],
      CAVE_COLOR
    ),
    ledge,
    ...lanterns,
  ]);
  return {
    scenery,
    solid: [...layer(things), ledge],
    getLamps: () => [
      ...lanterns.map(({ lamp }) => lamp),
      ...candles.map(at => candleLamp(...at, CANDLE_REACH)),
      skullLamp(...skull),
    ],
    room: createRoom(1, FLOOR),
  };
}

function createUprightScenery(): LitRoom {
  const lower = FLOOR + SHIFT.y;
  // Nobody can jump up to it
  const ledge = 20.5;
  const skull = [5.5, ledge] as const;
  const things = [
    treasure('Golden Skull', ...skull),
    new ToyChest(7, FLOOR, true, 5),
    createGold(9.6, FLOOR),
    treasure('Red Potion', 11.6, FLOOR),
    treasure('Green Bottle', 5.4, lower),
    new ToyChest(7.6, lower, true, 7),
    createGold(10.3, lower),
  ];
  const flame = [11.7, 10.5] as const;
  const lanterns = [
    Lantern.hanging(12.9, UPRIGHT_CEILING, 1.2, SWING),
    Lantern.standing(13.3, FLOOR),
    // Below the floor
    Lantern.hanging(6.3, FLOOR + 0.2, 1.2, SWING),
    Lantern.standing(12.6, lower),
  ];
  const beams = [
    createBeam(HTML.left, FLOOR, HTML.right - HTML.left),
    createBeam(3.7, ledge, 3.6),
  ];
  const scenery = new Node2D(undefined, [
    ...layer(
      [
        ...createCaveRock(isAirUpright, 20, { bottom: lower + 8 }),
        ...[3.6, 8.4].flatMap(x => chain(x, UPRIGHT_CEILING, 8)),
        ...[8.6, 13.4].flatMap(x => chain(x, FLOOR, 8 + SHIFT.y)),
        ...[4.2, 6.8].flatMap(x => chain(x, FLOOR, ledge)),
        ...createBoardChains(PAGE, UPRIGHT_BOARD, UPRIGHT_CEILING),
        ...things,
        ...candle(...flame),
        createDrip(13.6, UPRIGHT_CEILING, FLOOR, 8),
        createSparkle(9.56, 15.75, 8),
        createSparkle(10.26, lower - 0.25, 6),
      ],
      CAVE_COLOR
    ),
    ...beams,
    ...lanterns,
  ]);
  return {
    scenery,
    solid: [...layer(things), ...beams],
    getLamps: () => [
      ...lanterns.map(({ lamp }) => lamp),
      candleLamp(...flame, CANDLE_REACH),
      skullLamp(...skull),
    ],
    room: createRoom(UPRIGHT_CEILING - 2, lower),
  };
}

/** @param height Of the floor, in pixels */
function createWalls(
  { left, right }: typeof HTML,
  height: number
): StaticBody[] {
  const size = new Vector((right - left + 2) * TILE, height);
  return [
    ...createEdges(left, right, FLOOR),
    makeEdgeWall(scaled(left - 1, FLOOR), size),
  ];
}

const WIDE_FOCUS = area(2.4, 3.4, 24.2, 14);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: belowBoard(scaled(...WIDE_BOARD), PAGE),
  menuButton: spot(25.6, 4.3, [1, 0]),
  levelName: spot(25.9, 17.3, [1, 1]),
  trail: { ...spot(3.4, 17.1, [0, 0.5]), width: 8.7 * TILE },
  menuArea: WIDE_FOCUS,
};
const WIDE_GUIDE = {
  x: 4 * TILE,
  y: Math.round(LEDGE.y * TILE) - 1,
  balloon: area(4.95, 4.1, 4.5, 2.75),
};
const UPRIGHT_FOCUS = area(0.4, -3.75, 16.2, 32.85);
/** For the teacher on the board */
const UPRIGHT_SKY = 1.4;

/** The end of the journey: the longest levels, and the golden skull */
export function createChamber(): LevelPlace {
  const variants = createVariants(createWideScenery, createUprightScenery);
  const { scenery, adapt } = variants;
  return {
    light: createRoomLight(variants, { darkness: 0.4, warmth: 0.26 }),
    html: createPlatforms(HTML.left, HTML.left),
    css: createPlatforms(CSS.left, 20),
    platformLook: 'beam',
    // The board covers the corner between the two parts of each side
    sides: [
      {
        size: scaled(6.5, 5.8),
        html: scaled(HTML.left, 7.3),
        css: scaled(CSS.right - 6.5, 7.3),
      },
      {
        size: scaled(HTML.right - HTML.left, 2.9),
        html: scaled(HTML.left, 13.1),
        css: scaled(CSS.left, 13.1),
      },
    ],
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      // On upright phones the other side is below this floor
      createWalls(HTML, FLOOR_HEIGHT).forEach(wall => scene.addChild(wall));
    },
    cssWalls: createWalls(CSS, TILE),
    arrangements: {
      computer: {
        ...WIDE,
        controlScale: 1.55,
        menuScale: 1.55,
        guide: { ...WIDE_GUIDE, scale: 1.45 },
      },
      sideways: {
        ...WIDE,
        controlScale: 1.85,
        menuScale: 1.85,
        guide: { ...WIDE_GUIDE, scale: 1.5 },
      },
      upright: {
        focus: area(0.4, -3.75 - UPRIGHT_SKY, 16.2, 32.85 + UPRIGHT_SKY),
        cssShift: scaled(SHIFT.x, SHIFT.y),
        board: scaled(...UPRIGHT_BOARD),
        tabs: belowBoard(scaled(...UPRIGHT_BOARD), PAGE),
        menuButton: spot(13.95, 27.65, [1, 0]),
        // Beside the short rows, where nobody can be
        levelName: spot(13.9, 8.1, [1, 1]),
        trail: { ...spot(3.2, 27, [0, 0.5]), width: 10.7 * TILE },
        controlScale: 2,
        menuScale: 2,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 4.7 * TILE,
          y: onTopOf(scaled(...UPRIGHT_BOARD)),
          balloon: area(5.7, -5.05, 8.1, 2.5),
          // There is no room for the note of the app, which says the same
          tip: 'Turn the phone sideways, and we all grow!',
          scale: 2,
        },
      },
    },
  };
}
