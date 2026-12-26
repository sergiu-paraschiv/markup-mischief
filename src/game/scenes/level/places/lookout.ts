import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { animation, ISLAND, palm, piece, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createGlitter, createGulls } from './life';
import {
  area,
  createEdges,
  createGround,
  createSky,
  createVariants,
  layer,
  post,
  scaled,
  spot,
} from './parts';

/** Everything here is in tiles, unless it says otherwise */
const LOOKOUT = { left: 3, right: 14.25, y: 11 };
const SEA_BED = 20;

/** Zigzag. The first one is the lowest. */
const PLATFORMS: PlatformConfig = {
  platforms: [
    { x: 4, y: 10, width: 8 },
    { x: 6, y: 9, width: 8 },
    { x: 4, y: 8, width: 8 },
    { x: 6, y: 7, width: 8 },
    { x: 4, y: 6, width: 8 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 7,
    yMin: 0,
    yMax: 4,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 4, y: 0 },
};

const PAGE = new Vector(300, 200);
/** How wide the board is, with its frame */
const BOARD_WIDTH = (PAGE.width + 8) / TILE;

/** The top of a cliff, with the sea around it and a gorge in it */
const createAirTest =
  (gorge: number): TileTest =>
  (x, y) => {
    if (y < LOOKOUT.y) return true;
    if (y >= SEA_BED) return false;
    const isGorge = x >= gorge && x < gorge + 3;
    const isCave = y > 12 && x >= gorge - 1 && x < gorge + 4;
    return isGorge || isCave || x < -1 || x > 26;
  };

/**
 * @param gorge Where the gorge starts
 * @param board The upper left corner of the board
 * @param gulls How high they fly
 */
function createScenery(gorge: number, board: Vector, gulls: number): Node2D {
  const { y } = LOOKOUT;
  const ground = y * TILE;
  const bridge = createPlatformPicture(3.5 * TILE, 'beam');
  bridge.position = new Vector((gorge - 0.25) * TILE, ground - 1);
  const top = Math.ceil(board.y / TILE) + 1;
  const left = board.x / TILE;
  return new Node2D(undefined, [
    createSky(SEA_BED + 1),
    ...createGlitter(),
    createGulls(gulls),
    ...layer([
      ...palm('back', -1, ground, 3, 0.3),
      ...post(left + 0.5, top, y),
      ...post(left + BOARD_WIDTH - 1.1, top, y),
      ...createGround(createAirTest(gorge)),
      ...palm('front', 1, ground, 4, 0.4),
      ...palm('front', 25.2, ground, 3, 0.35),
      piece('strongBarrel', 16.4 * TILE, ground),
      piece('cannon', 17.9 * TILE, ground),
      piece('crate', 19.6 * TILE, ground),
      animation(`${ISLAND} Flag`, 'Flag', 13.4 * TILE - 24, ground - 109, 0.8),
    ]),
    bridge,
  ]);
}

const WIDE_FOCUS = area(3, 1.6, 21.3, 11.2);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale' | 'trail'> = {
  focus: WIDE_FOCUS,
  board: scaled(14.4, 2.1),
  tabs: spot(14.6, 8.75, [0, 0]),
  menuButton: spot(24.1, 10.6, [1, 1]),
  levelName: spot(24.1, 12.6, [1, 1]),
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(2.65, -2.55, 11.95, 16.8);
const UPRIGHT_BOARD = scaled(3.8, -1.55);

/** High above the sea. The board is wide, for lines from side to side. */
export function createLookout(): LevelPlace {
  const { scenery, adapt } = createVariants(
    () => createScenery(8, WIDE.board, 2.3),
    // Under the bridge there is only the Menu button
    () => createScenery(11, UPRIGHT_BOARD, 5)
  );
  return {
    html: PLATFORMS,
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      const { left, right, y } = LOOKOUT;
      createEdges(left, right, y).forEach(edge => scene.addChild(edge));
      scene.addChild(
        makeEdgeWall(scaled(left - 1, y), scaled(right - left + 2, 1))
      );
    },
    arrangements: {
      computer: {
        ...WIDE,
        trail: { ...spot(11.8, 12.15, [0, 0.5]), width: 9 * TILE },
        controlScale: 1.45,
        menuScale: 1.45,
      },
      sideways: {
        ...WIDE,
        trail: { ...spot(11.8, 12.15, [0, 0.5]), width: 8 * TILE },
        controlScale: 1.9,
        menuScale: 1.7,
      },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: UPRIGHT_BOARD,
        tabs: spot(2.9, 13, [0, 0]),
        menuButton: spot(14.3, 12.7, [1, 0]),
        levelName: spot(14.3, -1.65, [1, 1]),
        trail: { ...spot(2.9, 12.55, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
