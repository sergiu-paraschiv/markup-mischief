import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createDust, createSwingingChains } from './life';
import {
  area,
  candle,
  createBoardChains,
  createGround,
  createPorthole,
  createShipWall,
  createVariants,
  createWallsOfFloors,
  layer,
  onTopOf,
  scaled,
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
const WIDE_BOARD = [15.7, 4.5] as const;
const isRoomWide: TileTest = (x, y) =>
  y >= ROOM.ceiling && y < ROOM.css && x >= ROOM.left && x < 26;
/** The board is above the platforms */
const UPRIGHT_BOARD = [4.2, -3] as const;
const UPRIGHT_CEILING = -6;
const isRoomUpright: TileTest = (x, y) =>
  y >= UPRIGHT_CEILING && y < ROOM.css && x >= ROOM.left && x < ROOM.right;

function createScenery(
  isRoom: TileTest,
  board: readonly [x: number, y: number],
  ceiling: number,
  chains: Parameters<typeof createSwingingChains>[1][]
): Node2D {
  const width = (ROOM.right - ROOM.left) * TILE;
  const floor = createPlatformPicture(width, 'beam');
  floor.position = scaled(ROOM.left, ROOM.html).sub(new Vector(0, 1));
  return new Node2D(undefined, [
    ...layer([
      ...createShipWall(isRoom),
      ...createGround(isRoom, () => true),
      ...createBoardChains(PAGE, board, ceiling),
      ...createSwingingChains(ceiling, ...chains),
      ...createPorthole(9.4, 7.5),
      ...createPorthole(9.4, 12.6),
      // One on each floor
      new ToyDoor(13.5, ROOM.html),
      new ToyDoor(13.5, ROOM.css),
      createDust(9.4, 7.5),
      createDust(9.4, 12.6),
      ...candle(3.5, 8.6),
      ...candle(3.5, 13.6),
    ]),
    floor,
  ]);
}

const WIDE_FOCUS = area(2.4, 3.8, 23.4, 13.9);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  // Both are above the platforms
  tabs: spot(3.4, 4.7, [0, 0]),
  menuButton: spot(14.7, 4.6, [1, 0]),
  levelName: spot(25.35, 17.5, [1, 1]),
  trail: { ...spot(3.4, 17.3, [0, 0.5]), width: 13 * TILE },
  menuArea: WIDE_FOCUS,
};
const WIDE_GUIDE = {
  x: 16.7 * TILE,
  y: ROOM.css * TILE,
  balloon: area(17.7, 13.05, 7.6, 2.8),
};
const UPRIGHT_FOCUS = area(2.4, -4.4, 13.2, 24);
/** For the teacher on the board */
const UPRIGHT_SKY = 1.1;

/** Below deck: the two are on different floors, and nobody can leave theirs */
export function createHold(): LevelPlace {
  const { scenery, adapt } = createVariants(
    () =>
      createScenery(isRoomWide, WIDE_BOARD, ROOM.ceiling, [
        [5.6, 'Big'],
        [6.3, 'Small'],
        [13.4, 'Small'],
      ]),
    () =>
      createScenery(isRoomUpright, UPRIGHT_BOARD, UPRIGHT_CEILING, [
        [3.6, 'Small'],
        [14.4, 'Big'],
      ])
  );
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
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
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
        tabs: spot(2.9, 18.1, [0, 0]),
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
