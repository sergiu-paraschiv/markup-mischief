import { Vector, type Scene } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { crop } from '@gui';
import { getAsset, ISLAND, palm, piece, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createGlitter, createGulls } from './life';
import {
  area,
  belowBoard,
  createEdges,
  createGround,
  createSky,
  createVariants,
  layer,
  type Lit,
  onTopOf,
  post,
  scaled,
  spot,
} from './parts';
import { ToyCannon, ToyFlag, type Shot } from './toys';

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

/** On the left of the platforms, high over the sea */
const SUN = { x: 158, y: 222 };

const PAGE = new Vector(300, 200);
/** How wide the board is, with its frame */
const BOARD_WIDTH = (PAGE.width + 8) / TILE;

/** The mast with the flag. Everything is in pixels of its picture. */
const MAST = {
  x: 13.4 * TILE - 24,
  center: 22,
  height: 109,
  /** The floor of the crow's nest, and its rim, which is in front of him */
  floor: 70,
  rim: { x: 7, y: 57, width: 31, height: 6 },
};
/** Where the captain stands on wide screens: up in the crow's nest */
const NEST = 6.1 * TILE;

/** The rim again, so that he is in the crow's nest and not in front of it */
function createRim(): Node2D {
  const { center, floor, rim } = MAST;
  const { texture } = getAsset(`${ISLAND} Flag`).animations['Flag'].frames[0];
  return new Sprite(
    crop(texture, rim.x, rim.y, rim.width, rim.height),
    new Vector(rim.x - center, rim.y - floor)
  );
}

/** Over the whole cliff, down into the sea */
const SHOT: Shot = {
  speed: new Vector(-370, -260),
  gravity: 300,
  end: { y: SEA_BED },
};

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
 * @param mast Where its picture ends. It gets longer to reach the ground.
 */
function createScenery(
  gorge: number,
  board: Vector,
  gulls: number,
  mast = LOOKOUT.y * TILE
): Lit {
  const { y } = LOOKOUT;
  const ground = y * TILE;
  const bridge = createPlatformPicture(3.5 * TILE, 'beam');
  bridge.position = new Vector((gorge - 0.25) * TILE, ground - 1);
  const top = Math.ceil(board.y / TILE) + 1;
  const left = board.x / TILE;
  const front = layer([
    ...palm('back', -1, ground, 3, 0.3),
    ...post((MAST.x + MAST.center) / TILE - 0.22, Math.floor(mast / TILE), y),
    ...post(left + 0.5, top, y),
    ...post(left + BOARD_WIDTH - 1.1, top, y),
    ...createGround(createAirTest(gorge)),
    ...palm('front', 1, ground, 4, 0.4),
    ...palm('front', 25.2, ground, 3, 0.35),
    piece('strongBarrel', 16.4 * TILE, ground),
    new ToyCannon(17.9, y, SHOT),
    piece('crate', 19.6 * TILE, ground),
    new ToyFlag(new Vector(Math.floor(MAST.x), mast - MAST.height), y),
  ]);
  const scenery = new Node2D(undefined, [
    createSky(SEA_BED + 1, SUN),
    ...createGlitter(),
    createGulls(gulls),
    ...front,
    bridge,
  ]);
  return { scenery, solid: [...front, bridge] };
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
const WIDE_GUIDE = {
  x: MAST.x + MAST.center,
  y: NEST,
  balloon: area(3.3, 1.9, 10.9, 3.2),
};
const UPRIGHT_FOCUS = area(2.65, -3.35, 11.95, 17.6);
const UPRIGHT_BOARD = scaled(3.8, -2.35);
/** For the captain on the board */
const UPRIGHT_SKY = 1.15;

/** High above the sea. The board is wide, for lines from side to side. */
export function createLookout(): LevelPlace {
  const variants = createVariants(
    () =>
      createScenery(
        8,
        WIDE.board,
        2.3,
        Math.round(NEST) + MAST.height - MAST.floor
      ),
    // Under the bridge there is only the Menu button
    () => createScenery(11, UPRIGHT_BOARD, 5)
  );
  const cover = createRim();
  const { scenery, adapt } = variants;
  return {
    light: {
      kind: 'sun',
      sun: SUN,
      bottom: SEA_BED * TILE,
      get solid() {
        return variants.current.solid;
      },
    },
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
        guide: { ...WIDE_GUIDE, scale: 1.45, cover },
      },
      sideways: {
        ...WIDE,
        trail: { ...spot(11.8, 12.15, [0, 0.5]), width: 8 * TILE },
        controlScale: 1.9,
        menuScale: 1.7,
        guide: { ...WIDE_GUIDE, scale: 1.7, cover },
      },
      upright: {
        focus: area(2.65, -3.35 - UPRIGHT_SKY, 11.95, 17.6 + UPRIGHT_SKY),
        // Above the platforms
        board: UPRIGHT_BOARD,
        tabs: belowBoard(UPRIGHT_BOARD, PAGE),
        menuButton: spot(14.3, 12.7, [1, 0]),
        levelName: spot(14.3, -2.45, [1, 1]),
        trail: { ...spot(2.9, 12.55, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 4.6 * TILE,
          y: onTopOf(UPRIGHT_BOARD),
          balloon: area(5.35, -4.45, 5.4, 2.05),
          scale: 1.5,
        },
      },
    },
  };
}
