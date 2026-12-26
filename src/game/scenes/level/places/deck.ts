import { Vector, type Scene } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import {
  animation,
  getAsset,
  ISLAND,
  MERCHANT,
  piece,
  TILE,
} from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import {
  area,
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

/** The solution board is the sail, between these two */
function createYards(): Node2D[] {
  return [BOARD.y - 9, BOARD.y + BOARD_HEIGHT].map(y => {
    const yard = createPlatformPicture(BOARD_WIDTH + 6, 'beam');
    yard.position = new Vector(BOARD.x - 3, y);
    return yard;
  });
}

function createHelm(x: number): Sprite {
  const { frames } = getAsset(`${ISLAND} Ship Helm`).animations['Idle'];
  return new Sprite(
    frames[0].texture,
    new Vector(Math.round(x * TILE) - 32, DECK * TILE - 49)
  );
}

function createScenery(): Node2D {
  const deck = DECK * TILE;
  const supports = [3.95, 7.3, 10.65, 14, 17.35, 20.7];
  return new Node2D(undefined, [
    createSky(SEA_BED + 1),
    ...layer([
      ...supports.flatMap(x => post(x, 14.875, DECK)),
      ...post(21.33, 11.5, DECK),
      animation(
        `${ISLAND} Flag`,
        'Flag',
        Math.round(21.6 * TILE) - 24,
        Math.round(11.4 * TILE) - 109,
        0.8
      ),
      ...createWaves(),
    ]),
    // It goes on above every screen
    createMast(MAST, SCENERY.top, DECK),
    ...createYards(),
    ...layer([
      ...createGround(isAir, isShip),
      createHelm(3.7),
      piece('strongBarrel', Math.round(11.2 * TILE), deck),
      piece('crate', Math.round(13.9 * TILE), deck),
      piece('cannon', Math.round(20.9 * TILE), deck),
    ]),
  ]);
}

const WIDE_FOCUS = area(2.3, 5.1, 20.2, 12.6);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale' | 'trail'> = {
  focus: WIDE_FOCUS,
  board: BOARD,
  tabs: spot(2.4, 5.9, [0, 0]),
  menuButton: spot(22, 5.9, [1, 0]),
  levelName: spot(22, 17.5, [1, 1]),
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(2.5, 4.1, 20, 16);

/** On the way to the treasure: a side of the mast for each of the two */
export function createDeck(): LevelPlace {
  return {
    html: HTML_PLATFORMS,
    css: CSS_PLATFORMS,
    sides: [
      {
        size: scaled(9, 4.7),
        html: scaled(HTML.left, 11.3),
        css: scaled(CSS.left, 11.3),
      },
    ],
    page: PAGE,
    build: (scene: Scene) => {
      scene.addChild(createScenery());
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
      },
      sideways: {
        ...WIDE,
        trail: { ...spot(3.2, 17.25, [0, 0.5]), width: 12 * TILE },
        controlScale: 1.55,
        menuScale: 1.7,
      },
      // Both sides have to be on the screen, so everything is small there
      upright: {
        focus: UPRIGHT_FOCUS,
        board: BOARD,
        tabs: spot(3, 18.1, [0, 0]),
        menuButton: spot(22, 18.2, [1, 0]),
        levelName: spot(22, 5.3, [1, 1]),
        trail: { ...spot(3, 17.55, [0, 0.5]), width: 12 * TILE },
        controlScale: 2.4,
        menuScale: 2.4,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
