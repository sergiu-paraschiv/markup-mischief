import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { animation, MERCHANT, piece, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { SunLight } from '@game/light';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createGulls, createPassingGlitter } from './life';
import {
  area,
  belowBoard,
  createEdges,
  createGround,
  createMast,
  createSky,
  layer,
  post,
  scaled,
  SCENERY,
  spot,
} from './parts';
import { ToyCannon, ToyFlag, ToyHelm, type Shot } from './toys';

/** Everything here is in tiles, unless it says otherwise */
const DECK = 16;
const SEA_BED = 20;
const SHIP = { left: 0, right: 24 };
/** On both sides of the mast */
const HTML = { left: 3, right: 12 };
const CSS = { left: 13, right: 22 };
const MAST = 12.5;

const createPlatforms = (
  platforms: PlatformConfig['platforms']
): PlatformConfig => ({
  platforms,
  gridConfig: {
    xMin: 0,
    xMax: 8,
    yMin: 0,
    yMax: 3,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 4, y: 0 },
});
/** Shorter and shorter, away from the sail. The first ones are the lowest. */
const HTML_PLATFORMS = createPlatforms([
  { x: 3, y: 15, width: 9 },
  { x: 3, y: 14, width: 9 },
  { x: 3, y: 13, width: 8 },
  { x: 3, y: 12, width: 4.5 },
]);
const CSS_PLATFORMS = createPlatforms([
  { x: 13, y: 15, width: 9 },
  { x: 13, y: 14, width: 9 },
  { x: 14, y: 13, width: 8 },
  { x: 17.5, y: 12, width: 4.5 },
]);

const PAGE = new Vector(300, 160);
const BOARD = scaled(7.7, 5.7);
/** The board with its frame */
const [BOARD_WIDTH, BOARD_HEIGHT] = [PAGE.width + 8, PAGE.height + 8];

const isShip: TileTest = x => x >= SHIP.left && x <= SHIP.right;
/** The ship has a low wall at both ends */
const isAir: TileTest = (x, y) => {
  if (!isShip(x, y)) return y < SEA_BED;
  return y < (x === SHIP.left || x === SHIP.right ? 14 : DECK);
};

/** Around the ship. Each picture is 3 wide, its surface is 50 pixels down. */
function createWaves(): Node2D[] {
  const top = Math.round(17.6 * TILE) - 50;
  return [-12, -9, -6, -3, 25, 28, 31, 34].map(x =>
    animation(MERCHANT, 'Water', x * TILE, top, 0.3)
  );
}

/**
 * The solution board is the sail, between these two. The teacher can stand on
 * each of them: the lower one is longer, and there he is beside the sail.
 */
const YARDS = [
  { y: BOARD.y - 9, longer: 3 },
  { y: BOARD.y + BOARD_HEIGHT, longer: 3.2 * TILE },
];

function createYards(): Node2D[] {
  return YARDS.map(({ y, longer }) => {
    const width = Math.round(BOARD_WIDTH + 2 * longer);
    const yard = createPlatformPicture(width, 'beam');
    yard.position = new Vector(Math.round(BOARD.x - longer), y);
    return yard;
  });
}

/** Over the end of the ship, out to the sea */
const SHOT: Shot = {
  speed: new Vector(370, -260),
  gravity: 300,
  end: { y: 17.6 },
  effect: 'splash',
};

/** To the right of the sail */
const SUN = { x: 620, y: 306 };

/** Pixels that the far sea moves when somebody turns the wheel */
const TURN = 90;

function createScenery(): { scenery: Node2D; light: SunLight } {
  const deck = DECK * TILE;
  const supports = [3.95, 7.3, 10.65, 14, 17.35, 20.7];
  // The ship sails to the right
  const glitter = createPassingGlitter(9);
  const back = layer([
    ...supports.flatMap(x => post(x, 14.875, DECK)),
    ...post(21.33, 11.375, DECK),
    new ToyFlag(
      new Vector(Math.round(21.6 * TILE) - 24, Math.round(11.4 * TILE) - 109),
      DECK
    ),
  ]);
  // It goes on above every screen
  const sail = [createMast(MAST, SCENERY.top, DECK), ...createYards()];
  const front = layer([
    ...createGround(isAir, isShip),
    new ToyHelm(3.7, DECK, course => (glitter.ahead = course * TURN)),
    piece('strongBarrel', Math.round(11.2 * TILE), deck),
    piece('crate', Math.round(13.9 * TILE), deck),
    new ToyCannon(20.9, DECK, SHOT),
  ]);
  const scenery = new Node2D(undefined, [
    createSky(SEA_BED + 1, SUN),
    glitter,
    createGulls(7.6),
    ...back,
    ...createWaves(),
    ...sail,
    ...front,
  ]);
  const light: SunLight = {
    kind: 'sun',
    sun: SUN,
    bottom: SEA_BED * TILE,
    solid: [...back, ...sail, ...front],
  };
  return { scenery, light };
}

const WIDE_FOCUS = area(2.3, 5.1, 20.2, 12.6);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale' | 'trail'> = {
  focus: WIDE_FOCUS,
  board: BOARD,
  // Below the yard that holds the board
  tabs: belowBoard(BOARD, PAGE, 10),
  menuButton: spot(22, 5.9, [1, 0]),
  levelName: spot(22, 17.5, [1, 1]),
  menuArea: WIDE_FOCUS,
};
const WIDE_GUIDE = {
  x: 6 * TILE,
  y: YARDS[1].y,
  balloon: area(2.5, 6.95, 5, 3),
};
const UPRIGHT_FOCUS = area(2.5, 4.1, 20, 16);
/** For the teacher on the upper yard */
const UPRIGHT_SKY = 3;

/** On the way to the treasure: a side of the mast for each of the two */
export function createDeck(): LevelPlace {
  const { scenery, light } = createScenery();
  return {
    light,
    html: HTML_PLATFORMS,
    css: CSS_PLATFORMS,
    sides: [
      // Beside the tabs of the board, and below them
      {
        size: scaled(5.5, 0.9),
        html: scaled(HTML.left, 11.3),
        css: scaled(CSS.right - 5.5, 11.3),
      },
      {
        size: scaled(9, 3.8),
        html: scaled(HTML.left, 12.2),
        css: scaled(CSS.left, 12.2),
      },
    ],
    page: PAGE,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      for (const { left, right } of [HTML, CSS]) {
        createEdges(left, right, DECK).forEach(edge => scene.addChild(edge));
      }
      scene.addChild(
        makeEdgeWall(
          scaled(HTML.left - 1, DECK),
          scaled(CSS.right - HTML.left + 2, 1)
        )
      );
    },
    arrangements: {
      computer: {
        ...WIDE,
        trail: { ...spot(3.2, 17.25, [0, 0.5]), width: 13 * TILE },
        controlScale: 1.45,
        menuScale: 1.45,
        guide: { ...WIDE_GUIDE, scale: 1.45 },
      },
      sideways: {
        ...WIDE,
        trail: { ...spot(3.2, 17.25, [0, 0.5]), width: 12 * TILE },
        controlScale: 1.55,
        menuScale: 1.7,
        guide: { ...WIDE_GUIDE, scale: 1.5 },
      },
      // Both sides have to be on the screen, so everything is small there
      upright: {
        focus: area(2.5, 4.1 - UPRIGHT_SKY, 20, 16 + UPRIGHT_SKY),
        board: BOARD,
        // On the yard, because they are bigger
        tabs: belowBoard(BOARD, PAGE, 0),
        menuButton: spot(22, 18.2, [1, 0]),
        levelName: spot(22, 5.3, [1, 1]),
        trail: { ...spot(3, 17.55, [0, 0.5]), width: 12 * TILE },
        controlScale: 2.2,
        menuScale: 2.4,
        menuArea: UPRIGHT_FOCUS,
        guide: {
          x: 9 * TILE,
          y: YARDS[0].y,
          balloon: area(4, 1.2, 12.6, 3.1),
          scale: 2.4,
        },
      },
    },
  };
}
