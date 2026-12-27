import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { animation, palm, PIECE, TILE, TRAPS } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createFireflies, createGlitter } from './life';
import {
  area,
  createEdges,
  createGround,
  createLight,
  createMast,
  createSky,
  createVariants,
  layer,
  onTopOf,
  post,
  scaled,
  spot,
} from './parts';

/** Everything here is in tiles, unless it says otherwise */
const TEMPLE = { left: 3, right: 13, y: 16 };
/** The top of the pillars, as high as the highest platform */
const PILLARS = 10;

/** Six long rows, from pillar to pillar. The first one is the lowest. */
const PLATFORMS: PlatformConfig = {
  platforms: [15, 14, 13, 12, 11, PILLARS].map(y => ({
    x: TEMPLE.left,
    y,
    width: TEMPLE.right - TEMPLE.left,
  })),
  gridConfig: {
    xMin: 0,
    xMax: 9,
    yMin: 0,
    yMax: 5,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 4, y: 0 },
};

const PAGE = new Vector(300, 260);
/** How wide the board is, with its frame */
const BOARD_WIDTH = (PAGE.width + 8) / TILE;

const DUSK = 'rgba(92, 40, 74, 0.34)';

/** Two pillars, the left one with steps */
const isAir: TileTest = (x, y) => {
  if (x === 2 || x === TEMPLE.right) return y < PILLARS;
  return y < (x < 1 ? 14 : x === 1 ? 12 : TEMPLE.y);
};

const head = (id: 1 | 2 | 3, x: number, y: number) =>
  animation(
    TRAPS,
    `Head ${id}`,
    x * TILE - PIECE.center,
    Math.round(y * TILE) - PIECE.feet,
    0.3
  );

/** @param board The upper left corner of the board */
function createScenery(board: Vector, isWide: boolean): Node2D {
  const top = Math.ceil(board.y / TILE) + 1;
  const left = board.x / TILE;
  return new Node2D(undefined, [
    createSky(TEMPLE.y + 1),
    ...createGlitter(),
    createLight(DUSK),
    ...layer([
      ...palm('back', 0.4, 14 * TILE, 3, 0.3),
      ...palm('back', 24.6, TEMPLE.y * TILE, 4, 0.25),
      ...(isWide ? [createMast(8, 8.7, TEMPLE.y), head(1, 8, 8.8)] : []),
      ...post(left + 0.5, top, TEMPLE.y),
      ...post(left + BOARD_WIDTH - 1.1, top, TEMPLE.y),
      ...createGround(isAir),
      head(2, 2.5, PILLARS),
      // On wide screens the captain stands there
      ...(isWide ? [] : [head(3, 13.5, PILLARS)]),
      createFireflies(-2, 28, TEMPLE.y),
    ]),
  ]);
}

const WIDE_FOCUS = area(1.8, 6.5, 22.4, 11.4);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(14.4, 6.9),
  tabs: spot(14.5, 15.4, [0, 0]),
  menuButton: spot(24, 15.4, [1, 0]),
  levelName: spot(24, 17.8, [1, 1]),
  trail: { ...spot(2.2, 17.3, [0, 0.5]), width: 13 * TILE },
  menuArea: WIDE_FOCUS,
};
/** On the right pillar */
const WIDE_CAPTAIN = {
  x: 13.69 * TILE,
  y: PILLARS * TILE,
  balloon: area(2.2, 6.7, 12.1, 2.32),
};
const UPRIGHT_FOCUS = area(1.9, -0.55, 12.2, 19.5);
const UPRIGHT_BOARD = scaled(3.2, 0.4);
/** For the captain on the board */
const UPRIGHT_SKY = 1.1;

/** The golden skull is near: long rows for long levels, at dusk */
export function createTemple(): LevelPlace {
  const { scenery, adapt } = createVariants(
    () => createScenery(WIDE.board, true),
    // The board is where the head of the totem pole would be
    () => createScenery(UPRIGHT_BOARD, false)
  );
  return {
    html: PLATFORMS,
    platformLook: 'beam',
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      const { left, right, y } = TEMPLE;
      createEdges(left, right, y).forEach(edge => scene.addChild(edge));
      scene.addChild(
        makeEdgeWall(scaled(left - 1, y), scaled(right - left + 2, 1))
      );
    },
    arrangements: {
      computer: {
        ...WIDE,
        controlScale: 1.5,
        menuScale: 1.5,
        captain: { ...WIDE_CAPTAIN, scale: 1.5 },
      },
      sideways: {
        ...WIDE,
        controlScale: 1.9,
        menuScale: 1.8,
        captain: { ...WIDE_CAPTAIN, scale: 1.7 },
      },
      upright: {
        focus: area(1.9, -0.55 - UPRIGHT_SKY, 12.2, 19.5 + UPRIGHT_SKY),
        // Above the platforms
        board: UPRIGHT_BOARD,
        tabs: spot(2.2, 17.7, [0, 0]),
        menuButton: spot(13.8, 17.4, [1, 0]),
        levelName: spot(13.8, 0.3, [1, 1]),
        trail: { ...spot(2.2, 17.25, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
        captain: {
          x: 4 * TILE,
          y: onTopOf(UPRIGHT_BOARD),
          balloon: area(4.75, -1.6, 5.4, 1.95),
          scale: 1.5,
        },
      },
    },
  };
}
