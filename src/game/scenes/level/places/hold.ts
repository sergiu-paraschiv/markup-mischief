import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { TILE } from '../../menu/island/pieces';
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
import { ToyDoor } from './toys';

/** Everything here is in tiles, unless it says otherwise */
const ROOM = { left: 3, right: 15, ceiling: 4, html: 11, css: 16 };

/** Three rows on each floor. The first one is the lowest. */
const createPlatforms = (floor: number): PlatformConfig => ({
  platforms: [
    { x: 3, y: floor - 1, width: 12 },
    { x: 4, y: floor - 2, width: 11 },
    { x: 3, y: floor - 3, width: 12 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 2,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 5, y: 0 },
});

const PAGE = new Vector(300, 256);

/** The board is next to the platforms, with the teacher below it */
const WIDE_BOARD = [15.7, 4.1] as const;
const isRoomWide: TileTest = (x, y) =>
  y >= ROOM.ceiling && y < ROOM.css && x >= ROOM.left && x < 26;
/** The board is above the platforms */
const UPRIGHT_BOARD = [4.2, -3] as const;
const UPRIGHT_CEILING = -6;
const WIDTH = SCENERY.right - SCENERY.left;
const isRoomUpright: TileTest = (x, y) =>
  y >= UPRIGHT_CEILING && y < ROOM.css && x >= ROOM.left && x < ROOM.right;

/** On each floor there is one of each */
const PORTHOLES: At[] = [
  [9.4, 7.5],
  [9.4, 12.6],
];
const CANDLES: At[] = [
  [3.5, 8.6],
  [3.5, 13.6],
];

/** Hangs downstairs, below the floor of the others */
const createLowLantern = () => Lantern.hanging(6.4, ROOM.html + 0.2, 0.2);
const createWideLanterns = () => [
  Lantern.hanging(11.4, ROOM.ceiling, 1.7),
  createLowLantern(),
  // Next to the teacher
  Lantern.standing(15.6, ROOM.css),
];
const createUprightLanterns = () => [
  // Its chain starts behind the board
  Lantern.hanging(11.4, 4.4, 1.4),
  createLowLantern(),
  Lantern.hanging(3.2, UPRIGHT_CEILING, 2),
];

/** Between the two. It looks like a platform, but nobody drops through it. */
function createFloor(): Node2D {
  const width = (ROOM.right - ROOM.left) * TILE;
  const floor = createPlatformPicture(width, 'beam');
  floor.position = scaled(ROOM.left, ROOM.html).sub(new Vector(0, 1));
  return floor;
}

function createScenery(
  isRoom: TileTest,
  board: readonly [x: number, y: number],
  ceiling: number,
  lanterns: Lantern[],
  chains: Parameters<typeof createSwingingChains>[1][]
): Omit<LitRoom, 'solid'> {
  const scenery = new Node2D(undefined, [
    ...layer([
      ...createShipWall(isRoom),
      ...createGround(isRoom, () => true),
      ...createBoardChains(PAGE, board, ceiling),
      ...createSwingingChains(ceiling, ...chains),
      ...PORTHOLES.flatMap(at => createPorthole(...at)),
      // One on each floor
      new ToyDoor(13.5, ROOM.html),
      new ToyDoor(13.5, ROOM.css),
      ...PORTHOLES.map(at => createDust(...at)),
      ...CANDLES.flatMap(at => candle(...at)),
    ]),
    ...lanterns,
  ]);
  // The planks around the room get dark, too
  const top = ceiling === ROOM.ceiling ? ceiling - 0.6 : ceiling - 3;
  return {
    scenery,
    getLamps: () => [
      ...lanterns.map(({ lamp }) => lamp),
      ...CANDLES.map(at => candleLamp(...at)),
    ],
    room: area(SCENERY.left, top, WIDTH, ROOM.css + 0.2 - top),
  };
}

const WIDE_FOCUS = area(2.4, 3.8, 23.4, 13.9);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: belowBoard(scaled(...WIDE_BOARD), PAGE),
  // Above the platforms
  menuButton: spot(14.7, 4.6, [1, 0]),
  levelName: spot(25.35, 17.5, [1, 1]),
  trail: { ...spot(3.4, 17.3, [0, 0.5]), width: 13 * TILE },
  menuArea: WIDE_FOCUS,
};
const WIDE_GUIDE = {
  x: 16.7 * TILE,
  y: ROOM.css * TILE,
  balloon: area(17.7, 13.5, 7.6, 2.35),
};
const UPRIGHT_FOCUS = area(2.4, -4.4, 13.2, 24);
/** For the teacher on the board */
const UPRIGHT_SKY = 1.1;

/** Below deck: the two are on different floors, and nobody can leave theirs */
export function createHold(): LevelPlace {
  const floor = createFloor();
  const solid = [floor];
  const variants = createVariants<LitRoom>(
    () => ({
      ...createScenery(
        isRoomWide,
        WIDE_BOARD,
        ROOM.ceiling,
        createWideLanterns(),
        [
          [5.6, 'Big'],
          [6.3, 'Small'],
          [13.4, 'Small'],
        ]
      ),
      solid,
    }),
    () => ({
      ...createScenery(
        isRoomUpright,
        UPRIGHT_BOARD,
        UPRIGHT_CEILING,
        createUprightLanterns(),
        [
          [3.6, 'Small'],
          [14.4, 'Big'],
        ]
      ),
      solid,
    })
  );
  const { scenery, adapt } = variants;
  return {
    html: createPlatforms(ROOM.html),
    css: createPlatforms(ROOM.css),
    platformLook: 'beam',
    sides: [
      {
        size: scaled(ROOM.right - ROOM.left, 4.6),
        html: scaled(ROOM.left, ROOM.html - 4.6),
        css: scaled(ROOM.left, ROOM.css - 4.6),
      },
    ],
    page: PAGE,
    light: createRoomLight(variants, {
      portholes: PORTHOLES.map(at => portholeLight(...at)),
    }),
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      scene.addChild(floor);
      createWallsOfFloors(ROOM).forEach(wall => scene.addChild(wall));
    },
    arrangements: {
      computer: {
        ...WIDE,
        controlScale: 1.5,
        menuScale: 1.5,
        guide: { ...WIDE_GUIDE, scale: 1.5 },
      },
      sideways: {
        ...WIDE,
        controlScale: 1.9,
        menuScale: 1.9,
        guide: { ...WIDE_GUIDE, scale: 1.7 },
      },
      upright: {
        focus: area(2.4, -4.4 - UPRIGHT_SKY, 13.2, 24 + UPRIGHT_SKY),
        // Above the platforms
        board: scaled(...UPRIGHT_BOARD),
        tabs: belowBoard(scaled(...UPRIGHT_BOARD), PAGE),
        menuButton: spot(15.1, 17.9, [1, 0]),
        levelName: spot(15.1, -3.1, [1, 1]),
        trail: { ...spot(2.9, 17.6, [0, 0.5]), width: 8 * TILE },
        controlScale: 1.6,
        menuScale: 1.6,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 5 * TILE,
          y: onTopOf(scaled(...UPRIGHT_BOARD)),
          balloon: area(5.95, -5.1, 5.9, 2.05),
          scale: 1.6,
        },
      },
    },
  };
}
