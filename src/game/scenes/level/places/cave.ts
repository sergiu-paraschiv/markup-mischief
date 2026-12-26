import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { piece, TILE } from '../../menu/island/pieces';
import { type TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createDrip, createShell } from './life';
import {
  area,
  candle,
  CAVE_COLOR,
  chain,
  createBoardChains,
  createCaveRock,
  createEdges,
  createVariants,
  layer,
  scaled,
  spot,
  treasure,
} from './parts';

/** Everything here is in tiles, unless it says otherwise */
const CAVE = { left: 3, right: 14, y: 16 };

/** Every other row has a gap in the middle. The first one is the lowest. */
const PLATFORMS: PlatformConfig = {
  platforms: [
    { x: 4, y: 15, width: 4 },
    { x: 9.5, y: 15, width: 4 },
    { x: 5, y: 14, width: 7.5 },
    { x: 4, y: 13, width: 4 },
    { x: 9.5, y: 13, width: 4 },
    { x: 5, y: 12, width: 7.5 },
    { x: 4, y: 11, width: 4 },
    { x: 9.5, y: 11, width: 4 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 6,
    yMin: 0,
    yMax: 7,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 1, y: 0 },
};
const HIGHEST = 11;

const PAGE = new Vector(200, 210);

/** The board is in a chamber of its own, next to the platforms */
const isAirWide: TileTest = (x, y) =>
  y < CAVE.y &&
  x >= CAVE.left &&
  x < 22 &&
  y >= (x < 5 ? 8 : x < CAVE.right ? 7 : 6);
/** The board is in a high shaft, above the platforms */
const isAirUpright: TileTest = (x, y) =>
  y < CAVE.y && y >= 1 && x >= CAVE.left && x < CAVE.right;

const diamond = (color: 'Blue' | 'Green' | 'Red', x: number, y: number) =>
  treasure(`${color} Diamond`, x, y);

const WIDE_BOARD = [14.7, 6.9] as const;
const UPRIGHT_BOARD = [5.25, 2.9] as const;

function createWideScenery(): Node2D {
  const ground = CAVE.y * TILE;
  return new Node2D(
    undefined,
    layer(
      [
        ...createCaveRock(isAirWide, HIGHEST + 1),
        ...chain(4.5, 8, HIGHEST),
        ...[7.5, 10, 13].flatMap(x => chain(x, 7, HIGHEST)),
        ...createBoardChains(PAGE, WIDE_BOARD, 6),
        createShell(16.2, CAVE.y),
        piece('roundBarrel', 17.6 * TILE, ground),
        ...[3.4, 14.6, 21.5].flatMap(x => candle(x, CAVE.y)),
        diamond('Blue', 3.5, 9.6),
        diamond('Blue', 3.5, 13.3),
        diamond('Green', 8.75, 8.4),
        diamond('Red', 13.9, 8.2),
        diamond('Blue', 14.1, 12.4),
        createDrip(8.7, 7, CAVE.y),
        createDrip(6.1, 7, CAVE.y, 9),
      ],
      CAVE_COLOR
    )
  );
}

function createUprightScenery(): Node2D {
  return new Node2D(
    undefined,
    layer(
      [
        ...createCaveRock(isAirUpright, HIGHEST + 1),
        ...[4.5, 7.5, 10, 13].flatMap(x => chain(x, 1, HIGHEST)),
        ...createBoardChains(PAGE, UPRIGHT_BOARD, 1),
        ...[3.4, 13.6].flatMap(x => candle(x, CAVE.y)),
        diamond('Blue', 3.6, 8.2),
        diamond('Blue', 3.5, 13.3),
        diamond('Green', 13.4, 5.6),
        diamond('Red', 3.7, 4.4),
        createDrip(8.7, 1, CAVE.y),
        createDrip(12.6, 1, CAVE.y, 9),
      ],
      CAVE_COLOR
    )
  );
}

const WIDE_FOCUS = area(2.9, 6.3, 18.9, 11.4);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: spot(18.07, 14.05, [0.5, 0]),
  menuButton: spot(21.4, 17.5, [1, 1]),
  levelName: spot(17.9, 17.5, [1, 1]),
  trail: { ...spot(3.3, 17.1, [0, 0.5]), width: 11 * TILE },
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(2.6, 2, 11.8, 17.4);

/** Rows with gaps: a tag that falls through one lands on the next row */
export function createCave(): LevelPlace {
  const { scenery, adapt } = createVariants(
    createWideScenery,
    createUprightScenery
  );
  return {
    html: PLATFORMS,
    platformLook: 'beam',
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      const { left, right, y } = CAVE;
      createEdges(left, right, y).forEach(edge => scene.addChild(edge));
      scene.addChild(
        makeEdgeWall(scaled(left - 1, y), scaled(right - left + 2, 1))
      );
    },
    arrangements: {
      computer: { ...WIDE, controlScale: 1.4, menuScale: 1.4 },
      sideways: { ...WIDE, controlScale: 1.7, menuScale: 1.6 },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: scaled(...UPRIGHT_BOARD),
        tabs: spot(2.9, 18.1, [0, 0]),
        menuButton: spot(14.1, 17.8, [1, 0]),
        levelName: spot(14.1, 2.8, [1, 1]),
        trail: { ...spot(2.9, 17.65, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
