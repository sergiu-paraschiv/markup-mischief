import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { piece, TILE } from '../../menu/island/pieces';
import { type TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import { Lantern } from './lantern';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createDrip } from './life';
import {
  area,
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
  layer,
  type LitRoom,
  scaled,
  SCENERY,
  spot,
  treasure,
} from './parts';
import { ToyShell } from './toys';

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
/** A ledge for the captain, high above the platforms */
const LEDGE = { left: 12, y: 7, height: 2 };
const LEDGE_BOTTOM = LEDGE.y + LEDGE.height;
/** The board is in a high shaft, above the platforms */
const isAirUpright: TileTest = (x, y) =>
  y < CAVE.y &&
  y >= 1 &&
  x >= CAVE.left &&
  x < (y >= LEDGE.y && y < LEDGE_BOTTOM ? LEDGE.left : CAVE.right);

const diamond = (color: 'Blue' | 'Green' | 'Red', x: number, y: number) =>
  treasure(`${color} Diamond`, x, y);

const WIDE_BOARD = [14.7, 6.15] as const;
const UPRIGHT_BOARD = [3.15, 2.25] as const;

/** In a cave there is only a little wind */
const SWING = 0.4;
/** Between the rocks there is nothing else that makes light */
const CANDLE_REACH = 130;

function createRoom(
  scenery: Node2D[],
  things: Node2D[],
  lanterns: Lantern[],
  candles: number[],
  top: number
): LitRoom {
  return {
    scenery: new Node2D(undefined, [...scenery, ...lanterns]),
    solid: layer(things),
    getLamps: () => [
      ...lanterns.map(({ lamp }) => lamp),
      ...candles.map(x => candleLamp(x, CAVE.y, CANDLE_REACH)),
    ],
    room: area(SCENERY.left, top, SCENERY.right - SCENERY.left, CAVE.y - top),
  };
}

function createWideScenery(): LitRoom {
  const ground = CAVE.y * TILE;
  const things = [
    new ToyShell(17.4, CAVE.y),
    piece('roundBarrel', 18.8 * TILE, ground),
    diamond('Blue', 3.5, 9.6),
    diamond('Blue', 3.5, 13.3),
    diamond('Green', 8.75, 8.4),
    diamond('Red', 13.9, 9.3),
    diamond('Blue', 14.1, 12.4),
  ];
  const candles = [3.4, 14.6, 21.5];
  const scenery = layer(
    [
      ...createCaveRock(isAirWide, HIGHEST + 1),
      ...chain(4.5, 8, HIGHEST),
      ...[7.5, 10, 13].flatMap(x => chain(x, 7, HIGHEST)),
      ...createBoardChains(PAGE, WIDE_BOARD, 6),
      ...candles.flatMap(x => candle(x, CAVE.y)),
      ...things,
      createDrip(8.7, 7, CAVE.y),
      createDrip(6.1, 7, CAVE.y, 9),
    ],
    CAVE_COLOR
  );
  const lanterns = [Lantern.hanging(6.8, 7, 1.8, SWING)];
  return createRoom(scenery, things, lanterns, candles, 5);
}

function createUprightScenery(): LitRoom {
  const things = [
    new ToyShell(11.5, CAVE.y),
    diamond('Blue', 3.6, 10.2),
    diamond('Blue', 3.5, 13.3),
    diamond('Green', 11.2, 8.4),
    diamond('Red', 10.5, 5.2),
  ];
  const candles = [3.4, 13.6];
  const scenery = layer(
    [
      ...createCaveRock(isAirUpright, HIGHEST + 1, { ledge: LEDGE.y }),
      ...[4.5, 7.5, 10].flatMap(x => chain(x, 1, HIGHEST)),
      ...chain(13, LEDGE_BOTTOM, HIGHEST),
      ...createBoardChains(PAGE, UPRIGHT_BOARD, 1),
      ...candles.flatMap(x => candle(x, CAVE.y)),
      ...things,
      createDrip(8.7, 1, CAVE.y),
      createDrip(12.6, 1, CAVE.y, 9),
    ],
    CAVE_COLOR
  );
  const lanterns = [Lantern.hanging(11.5, 1, 5.6, SWING)];
  return createRoom(scenery, things, lanterns, candles, -1);
}

const WIDE_FOCUS = area(2.9, 5.9, 18.9, 11.8);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: belowBoard(scaled(...WIDE_BOARD), PAGE),
  menuButton: spot(21.4, 17.5, [1, 1]),
  levelName: spot(17.9, 17.5, [1, 1]),
  trail: { ...spot(3.3, 17.1, [0, 0.5]), width: 11 * TILE },
  menuArea: WIDE_FOCUS,
};
/** On the ground beside the platforms. The board is too low to talk above him. */
const WIDE_GUIDE = {
  x: 15.1 * TILE,
  y: CAVE.y * TILE,
  balloon: area(15.85, 13.97, 5.85, 1.95),
};
const UPRIGHT_FOCUS = area(2.6, 2, 11.8, 17.4);

/** Rows with gaps: a tag that falls through one lands on the next row */
export function createCave(): LevelPlace {
  const variants = createVariants(createWideScenery, createUprightScenery);
  const { scenery, adapt } = variants;
  return {
    light: createRoomLight(variants, { darkness: 0.4, warmth: 0.26 }),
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
      computer: {
        ...WIDE,
        controlScale: 1.4,
        menuScale: 1.4,
        guide: { ...WIDE_GUIDE, scale: 1.4 },
      },
      sideways: {
        ...WIDE,
        controlScale: 1.7,
        menuScale: 1.6,
        guide: { ...WIDE_GUIDE, scale: 1.5 },
      },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: scaled(...UPRIGHT_BOARD),
        tabs: belowBoard(scaled(...UPRIGHT_BOARD), PAGE),
        menuButton: spot(14.1, 17.8, [1, 0]),
        levelName: spot(14.1, 2.8, [1, 1]),
        trail: { ...spot(2.9, 17.65, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 13.1 * TILE,
          y: LEDGE.y * TILE,
          balloon: area(9.95, 3, 4.15, 3),
          scale: 1.5,
        },
      },
    },
  };
}
