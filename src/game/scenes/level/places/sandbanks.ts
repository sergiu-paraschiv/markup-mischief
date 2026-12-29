import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import {
  animation,
  ISLAND,
  MERCHANT,
  palm,
  tile,
  TILE,
} from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createGlitter, createGulls, createShimmer } from './life';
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
import { ToyShell } from './toys';

/** Everything here is in tiles, unless it says otherwise */
const GROUND = 16;
const SEA_BED = 17;
/** The surface */
const WATER = 16.4;
/** The captain comes to help, and has a sandbank for the CSS */
const HTML = { left: 3, right: 11 };
const CSS = { left: 14, right: 22 };
/** Between them, with the board on it */
const ROCK = { x: 12, y: 13 };

const createPlatforms = (
  platforms: PlatformConfig['platforms']
): PlatformConfig => ({
  platforms,
  gridConfig: {
    xMin: 0,
    xMax: 7,
    yMin: 0,
    yMax: 2,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 4, y: 0 },
});
/** Stairs up to the board from both sides. The first ones are the lowest. */
const HTML_PLATFORMS = createPlatforms([
  { x: 3, y: 15, width: 8 },
  { x: 3, y: 14, width: 7.5 },
  { x: 3, y: 13, width: 7 },
]);
const CSS_PLATFORMS = createPlatforms([
  { x: 14, y: 15, width: 8 },
  { x: 14.5, y: 14, width: 7.5 },
  { x: 15, y: 13, width: 7 },
]);

/** On the right of the board */
const SUN = { x: 628, y: 326 };

const PAGE = new Vector(300, 128);

const isAir: TileTest = (x, y) => {
  if (x === ROCK.x) return y < ROCK.y;
  if (x >= HTML.right && x < CSS.left) return y < SEA_BED;
  return y < (x < 1 ? 13 : x > 24 ? 12 : GROUND);
};

/** Where the teacher stands on wide screens, higher than anybody can jump */
const DESK = { x: 3.4, y: 11.7, width: 3 };

/** Not on upright phones, where he is on the board */
function createDesk(): Node2D {
  const { x, y, width } = DESK;
  const board = createPlatformPicture(width * TILE, 'planks');
  board.position = scaled(x, y);
  return new Node2D(undefined, [
    ...layer(post(x + width / 2 - 0.5, y, GROUND)),
    board,
  ]);
}

function createScenery(isWide: boolean): Lit {
  const ground = GROUND * TILE;
  const back = [
    ...layer([
      ...(isWide
        ? palm('back', 8, ground, 3, 0.3)
        : palm('back', 2.4, ground, 6, 0.3)),
      ...palm('back', 21, ground, 6, 0.25),
      ...post(ROCK.x + 0.3, 8, ROCK.y),
    ]),
    ...(isWide ? [createDesk()] : []),
  ];
  // Its surface is 50 pixels down in the picture
  const top = Math.round(WATER * TILE) - 50;
  const water = animation(MERCHANT, 'Water', HTML.right * TILE, top, 0.3);
  const front = layer([
    ...createGround(isAir),
    // One on each side
    new ToyShell(9.6, GROUND, 11),
    new ToyShell(15.6, GROUND, 14),
    // Spears, so that nobody wants to climb over it
    tile(ISLAND, 'Objects', 5, ROCK.x * TILE, (ROCK.y - 1) * TILE),
    ...palm('front', -0.8, 13 * TILE, 3, 0.4),
    ...palm('front', 25.2, 12 * TILE, 3, 0.35),
  ]);
  const scenery = new Node2D(undefined, [
    createSky(SEA_BED + 1, SUN),
    ...createGlitter(),
    createGulls(6.8),
    ...back,
    water,
    ...createShimmer(WATER, 10.2, 12.4),
    ...front,
  ]);
  return { scenery, solid: [...back, ...front] };
}

const BOARD = scaled(7.7, 6.6);
const WIDE_FOCUS = area(2.7, 6.3, 19.6, 11.3);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: BOARD,
  tabs: spot(12.5, 10.95, [0.5, 0]),
  menuButton: spot(21.9, 7, [1, 0]),
  levelName: spot(22, 17.4, [1, 1]),
  trail: { ...spot(3.1, 17.1, [0, 0.5]), width: 7.6 * TILE },
  menuArea: WIDE_FOCUS,
};
const WIDE_GUIDE = {
  x: Math.round((DESK.x + DESK.width / 2) * TILE),
  y: Math.round(DESK.y * TILE),
  balloon: area(2.95, 6.5, 4.6, 4.1),
};
const UPRIGHT_FOCUS = area(2.7, 5.3, 19.6, 14.8);
/** For the teacher on the board */
const UPRIGHT_SKY = 2.8;

/** The first place for two: everybody has a side, and the board is between */
export function createSandbanks(): LevelPlace {
  const variants = createVariants(
    () => createScenery(true),
    () => createScenery(false)
  );
  const { scenery, adapt } = variants;
  return {
    light: {
      kind: 'sun',
      sun: SUN,
      bottom: (SEA_BED + 1) * TILE,
      pool: area(HTML.right, WATER, CSS.left - HTML.right, SEA_BED + 1 - WATER),
      get solid() {
        return variants.current.solid;
      },
    },
    html: HTML_PLATFORMS,
    css: CSS_PLATFORMS,
    sides: [
      {
        size: scaled(8, 3.7),
        html: scaled(HTML.left, 12.3),
        css: scaled(CSS.left, 12.3),
      },
    ],
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      for (const { left, right } of [HTML, CSS]) {
        createEdges(left, right, GROUND).forEach(edge => scene.addChild(edge));
      }
      scene.addChild(
        makeEdgeWall(
          scaled(HTML.left - 1, GROUND),
          scaled(CSS.right - HTML.left + 2, 1)
        )
      );
    },
    arrangements: {
      computer: {
        ...WIDE,
        controlScale: 1.35,
        menuScale: 1.35,
        guide: { ...WIDE_GUIDE, scale: 1.35 },
      },
      sideways: {
        ...WIDE,
        controlScale: 1.7,
        menuScale: 1.6,
        guide: { ...WIDE_GUIDE, scale: 1.5 },
      },
      // Both sides have to be on the screen, so everything is small there
      upright: {
        focus: area(2.7, 5.3 - UPRIGHT_SKY, 19.6, 14.8 + UPRIGHT_SKY),
        board: BOARD,
        // There is just enough room above the platforms
        tabs: belowBoard(BOARD, PAGE, 0),
        menuButton: spot(22, 18.2, [1, 0]),
        levelName: spot(22, 6.45, [1, 1]),
        trail: { ...spot(3, 17.55, [0, 0.5]), width: 12 * TILE },
        controlScale: 2.4,
        menuScale: 2.4,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 9 * TILE,
          y: onTopOf(BOARD),
          balloon: area(4, 2.6, 12.6, 3.1),
          scale: 2.4,
        },
      },
    },
  };
}
