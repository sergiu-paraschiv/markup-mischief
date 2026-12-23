import { Vector, type Scene } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createTexture } from '@gui';
import {
  animation,
  getAsset,
  ISLAND,
  palm,
  PIECE,
  TILE,
  TRAPS,
} from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import {
  area,
  createEdges,
  createGround,
  createLight,
  createSky,
  createVariants,
  layer,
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

/** A thick post, made of the thin one */
function createTotemPole(x: number, from: number): Sprite {
  const { data } = getAsset(ISLAND).tilemaps['Objects'].get(10)!;
  const columns = [5, 6, 6, 6, 6, 7, 7, 8];
  const top = Math.round(from * TILE);
  const height = TEMPLE.y * TILE - top;
  const picture = createTexture(columns.length, height, context =>
    columns.forEach((column, i) => {
      for (let y = 0; y < height; y += TILE) {
        context.drawImage(data, column, 0, 1, TILE, i, y, 1, TILE);
      }
    })
  );
  return new Sprite(picture, new Vector(x * TILE - columns.length / 2, top));
}

const head = (id: 1 | 2 | 3, x: number, y: number) =>
  animation(
    TRAPS,
    `Head ${id}`,
    x * TILE - PIECE.center,
    Math.round(y * TILE) - PIECE.feet,
    0.3
  );

/** @param board The upper left corner of the board */
function createScenery(board: Vector, hasTotemPole: boolean): Node2D {
  const top = Math.ceil(board.y / TILE) + 1;
  const left = board.x / TILE;
  return new Node2D(undefined, [
    createSky(TEMPLE.y + 1),
    createLight(DUSK),
    ...layer([
      ...palm('back', 0.4, 14 * TILE, 3, 0.3),
      ...palm('back', 24.6, TEMPLE.y * TILE, 4, 0.25),
      ...(hasTotemPole ? [createTotemPole(8, 8.7), head(1, 8, 8.8)] : []),
      ...post(left + 0.5, top, TEMPLE.y),
      ...post(left + BOARD_WIDTH - 1.1, top, TEMPLE.y),
      ...createGround(isAir),
      head(2, 2.5, PILLARS),
      head(3, 13.5, PILLARS),
    ]),
  ]);
}

const WIDE_FOCUS = area(1.8, 6.5, 22.4, 11.4);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(14.2, 6.9),
  tabs: spot(14.4, 15.4, [0, 0]),
  menuButton: spot(23.8, 15.4, [1, 0]),
  levelName: spot(23.8, 17.8, [1, 1]),
  trail: { ...spot(2.2, 17.3, [0, 0.5]), width: 13 * TILE },
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(1.9, -0.55, 12.2, 19.5);
const UPRIGHT_BOARD = scaled(3.2, 0.4);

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
      computer: { ...WIDE, controlScale: 1.5, menuScale: 1.5 },
      sideways: { ...WIDE, controlScale: 1.9, menuScale: 1.8 },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: UPRIGHT_BOARD,
        tabs: spot(2.2, 17.7, [0, 0]),
        menuButton: spot(13.8, 17.4, [1, 0]),
        levelName: spot(13.8, 0.3, [1, 1]),
        trail: { ...spot(2.2, 17.25, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
