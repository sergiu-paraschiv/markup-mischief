import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { animation, MERCHANT, piece, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { Lantern } from './lantern';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createDust, createSwingingChains } from './life';
import {
  area,
  type At,
  belowBoard,
  candle,
  candleLamp,
  createBoardChains,
  createGround,
  createPorthole,
  createRoomLight,
  createShipWall,
  createSky,
  createVariants,
  createWallsOfFloors,
  layer,
  type LitRoom,
  onTopOf,
  portholeLight,
  scaled,
  SCENERY,
  spot,
} from './parts';
import { ToyCannon, type Shot } from './toys';

/** Everything here is in tiles, unless it says otherwise */
const ROOM = { left: 13, right: 25, ceiling: 4, html: 10, css: 16 };
const SEA_BED = 19;

/** @param xs Where the rows start, zigzag. The first one is the lowest. */
const createPlatforms = (floor: number, xs: number[]): PlatformConfig => ({
  platforms: xs.map((x, i) => ({ x, y: floor - 1 - i, width: 11 })),
  gridConfig: {
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 3,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 5, y: 0 },
});

const PAGE = new Vector(300, 245);

/** The guns are below the board, next to the platforms */
const WIDE_BOARD = [2.6, 4.1] as const;
const isRoomWide: TileTest = (x, y) =>
  y >= ROOM.ceiling && y < ROOM.css && x >= 2 && x < ROOM.right;
/** The sea is behind the wall on the left, and a cannon looks at it */
const isAirWide: TileTest = (x, y) =>
  x < 1 ? y < SEA_BED : isRoomWide(x, y) || (x === 1 && y === 15);

/** The board is above the platforms */
const UPRIGHT_BOARD = [14.2, -4.4] as const;
const UPRIGHT_CEILING = -7;
const isRoomUpright: TileTest = (x, y) =>
  y >= UPRIGHT_CEILING && y < ROOM.css && x >= ROOM.left && x < ROOM.right;

/** The floor of the HTML. It looks like the platforms. */
function createFloor(left: number): Node2D {
  const floor = createPlatformPicture((ROOM.right - left) * TILE, 'beam');
  floor.position = scaled(left, ROOM.html).sub(new Vector(0, 1));
  return floor;
}

const stand = (name: Parameters<typeof piece>[0], x: number, y = ROOM.css) =>
  piece(name, Math.round(x * TILE), Math.round(y * TILE));

/** Through the port */
const SHOT_AT_SEA: Shot = {
  speed: new Vector(-240, -20),
  gravity: 420,
  end: { y: 17.4 },
  effect: 'splash',
};
/** There is no port */
const SHOT_AT_WALL: Shot = {
  speed: new Vector(-240, 0),
  gravity: 0,
  end: { x: ROOM.left + 0.3 },
  effect: 'explosion',
};

/** Middle of the room, and what is on both sides of the middle floor */
const PORTHOLES: At[] = [
  [19.4, 5.6],
  [19.4, 11.6],
];
const CANDLE = [12.3, ROOM.css] as const;
/** Hangs downstairs, below the floor of the others */
const createLowLantern = () => Lantern.hanging(15.4, ROOM.html + 0.2, 0.2);

/** @param left Where it starts to get dark, in tiles */
const createRoom = (left: number, top: number) =>
  area(left, top, SCENERY.right - left, ROOM.css + 0.2 - top);

function createWideScenery(): LitRoom {
  // Each picture is 3 wide, and its surface is 50 pixels down
  const waves = [-14, -11, -8, -5, -2].map(x =>
    animation(MERCHANT, 'Water', x * TILE, Math.round(17.4 * TILE) - 50, 0.3)
  );
  const lanterns = [
    // Between the board and the platforms
    Lantern.hanging(12.62, ROOM.ceiling, 2.3),
    Lantern.hanging(22.4, ROOM.ceiling, 0.75),
    createLowLantern(),
    // Among the guns
    Lantern.standing(5.72, ROOM.css),
  ];
  const things = [
    new ToyCannon(2.7, ROOM.css, SHOT_AT_SEA),
    // Somebody stands in front of this one, so it is not loaded
    new ToyCannon(7.9, ROOM.css),
    stand('cannonBall', 4.4, 16.28),
    stand('cannonBall', 4.88, 16.28),
    stand('cannonBall', 4.64, 15.87),
    stand('roundBarrel', 9.9),
    stand('barrel', 10.9),
  ];
  // It starts behind the board
  const floor = createFloor(12);
  const scenery = new Node2D(undefined, [
    createSky(SEA_BED + 1),
    ...waves,
    ...layer([
      ...createShipWall(isRoomWide),
      ...createGround(isAirWide, x => x > 0),
      ...createBoardChains(PAGE, WIDE_BOARD, ROOM.ceiling),
      ...PORTHOLES.flatMap(at => createPorthole(...at)),
      ...PORTHOLES.map(at => createDust(...at)),
      ...candle(...CANDLE),
      ...createSwingingChains(
        ROOM.ceiling,
        [14.3, 'Big'],
        [15, 'Small'],
        [23.6, 'Small']
      ),
      ...things,
    ]),
    floor,
    ...lanterns,
  ]);
  return {
    scenery,
    getLamps: () => [
      ...lanterns.map(({ lamp }) => lamp),
      candleLamp(...CANDLE),
    ],
    // The sea on the left stays bright
    room: createRoom(2.7, ROOM.ceiling - 0.6),
    solid: [...layer(things), floor],
  };
}

function createUprightScenery(): LitRoom {
  const lanterns = [
    Lantern.hanging(22.9, UPRIGHT_CEILING, 1),
    // Its chain starts behind the board
    Lantern.hanging(15.2, 3.4, 0.9),
    createLowLantern(),
    Lantern.standing(22.8, ROOM.css),
  ];
  const things = [
    new ToyCannon(14.3, ROOM.css, SHOT_AT_WALL),
    stand('barrel', 24.2),
  ];
  const floor = createFloor(ROOM.left);
  const scenery = new Node2D(undefined, [
    ...layer([
      ...createShipWall(isRoomUpright),
      ...createGround(isRoomUpright, () => true),
      ...createBoardChains(PAGE, UPRIGHT_BOARD, UPRIGHT_CEILING),
      ...PORTHOLES.flatMap(at => createPorthole(...at)),
      ...PORTHOLES.map(at => createDust(...at)),
      ...createSwingingChains(UPRIGHT_CEILING, [13.6, 'Small'], [24.4, 'Big']),
      ...things,
    ]),
    floor,
    ...lanterns,
  ]);
  return {
    scenery,
    getLamps: () => lanterns.map(({ lamp }) => lamp),
    room: createRoom(SCENERY.left, UPRIGHT_CEILING - 3),
    solid: [...layer(things), floor],
  };
}

const WIDE_FOCUS = area(0.3, 3.7, 25, 14);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale' | 'trail'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: belowBoard(scaled(...WIDE_BOARD), PAGE),
  menuButton: spot(14, 17.05, [0, 0.5]),
  levelName: spot(24.9, 17.5, [1, 1]),
  menuArea: WIDE_FOCUS,
};
/** Among the guns */
const WIDE_GUIDE = {
  x: 6.6 * TILE,
  y: ROOM.css * TILE,
  balloon: area(2.6, 13.15, 9.6, 1.8),
};
const UPRIGHT_FOCUS = area(12.4, -5.7, 13.2, 25.2);
/** For the teacher on the board */
const UPRIGHT_SKY = 1.1;

/** The last fight before the treasure: two floors with four rows each */
export function createGunDeck(): LevelPlace {
  const variants = createVariants(createWideScenery, createUprightScenery);
  const { scenery, adapt } = variants;
  return {
    light: createRoomLight(variants, {
      portholes: PORTHOLES.map(at => portholeLight(...at)),
    }),
    html: createPlatforms(ROOM.html, [13, 14, 13, 14]),
    css: createPlatforms(ROOM.css, [14, 13, 14, 13]),
    platformLook: 'beam',
    sides: [
      {
        size: scaled(ROOM.right - ROOM.left, 5.5),
        html: scaled(ROOM.left, ROOM.html - 5.5),
        css: scaled(ROOM.left, ROOM.css - 5.5),
      },
    ],
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      createWallsOfFloors(ROOM).forEach(wall => scene.addChild(wall));
    },
    arrangements: {
      computer: {
        ...WIDE,
        trail: { ...spot(2.6, 17.3, [0, 0.5]), width: 8.7 * TILE },
        controlScale: 1.6,
        menuScale: 1.6,
        guide: { ...WIDE_GUIDE, scale: 1.6 },
      },
      sideways: {
        ...WIDE,
        trail: { ...spot(2.6, 17.3, [0, 0.5]), width: 8.7 * TILE },
        controlScale: 1.9,
        menuScale: 1.9,
        guide: { ...WIDE_GUIDE, scale: 1.7 },
      },
      upright: {
        focus: area(12.4, -5.7 - UPRIGHT_SKY, 13.2, 25.2 + UPRIGHT_SKY),
        board: scaled(...UPRIGHT_BOARD),
        tabs: belowBoard(scaled(...UPRIGHT_BOARD), PAGE),
        menuButton: spot(25.1, 17.9, [1, 0]),
        levelName: spot(25.1, -4.5, [1, 1]),
        trail: { ...spot(12.9, 17.6, [0, 0.5]), width: 8 * TILE },
        controlScale: 1.6,
        menuScale: 1.6,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 15 * TILE,
          y: onTopOf(scaled(...UPRIGHT_BOARD)),
          balloon: area(15.95, -6.5, 5.9, 2.05),
          scale: 1.6,
        },
      },
    },
  };
}
