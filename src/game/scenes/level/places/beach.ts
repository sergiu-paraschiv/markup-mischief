import { Vector, type Scene } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { getAsset, ISLAND, palm, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createGlitter, createGulls, createShell } from './life';
import {
  area,
  createEdges,
  createGround,
  createHolder,
  createSky,
  layer,
  onTopOf,
  scaled,
  spot,
} from './parts';

/** Everything here is in tiles, unless it says otherwise */
const BEACH = { left: 11, right: 22, y: 16 };

/** A pyramid. The first one is the lowest. */
const PLATFORMS: PlatformConfig = {
  platforms: [
    { x: 11.5, y: 15, width: 10 },
    { x: 12.5, y: 14, width: 8 },
    { x: 13.5, y: 13, width: 6 },
    { x: 14.5, y: 12, width: 4 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 9,
    yMin: 0,
    yMax: 3,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 4, y: 0 },
};

const PAGE = new Vector(200, 150);

/** Between a low rock on the left and a high one on the right */
const isAir: TileTest = (x, y) =>
  x < 2 ? y < 14 : x < BEACH.right ? y < BEACH.y : y < 10;

function createScenery(holder: Node2D): Node2D {
  const ground = BEACH.y * TILE;
  const [closed] = getAsset(`${ISLAND} Chest`).animations['Close'].frames;
  const chest = new Sprite(
    closed.texture,
    new Vector(5.8 * TILE - 32, ground - 51)
  );
  return new Node2D(undefined, [
    createSky(BEACH.y + 1),
    ...createGlitter(),
    createGulls(7.5),
    ...layer([
      ...palm('back', 11, ground, 5, 0.3),
      ...palm('back', 10.2, ground, 2, 0.35),
      ...palm('back', 19.6, ground, 5, 0.25),
      ...palm('back', 0.6, ground, 5, 0.3),
    ]),
    holder,
    ...layer([
      ...createGround(isAir),
      ...palm('front', 2.4, ground, 3, 0.4),
      chest,
      createShell(10.4, BEACH.y),
      ...palm('front', 24.6, 10 * TILE, 2, 0.35),
    ]),
  ]);
}

const WIDE_FOCUS = area(3.4, 7, 18.9, 10.7);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(4, 7.5),
  // Both are in the sky, because the captain talks below the board
  tabs: spot(10.8, 7.6, [0, 0]),
  menuButton: spot(22, 7.5, [1, 0]),
  levelName: spot(22, 17.5, [1, 1]),
  trail: { ...spot(4, 17.3, [0, 0.5]), width: 13 * TILE },
  menuArea: WIDE_FOCUS,
};
/** On the sand, below the board */
const WIDE_CAPTAIN = {
  x: 8.1 * TILE,
  y: BEACH.y * TILE,
  balloon: area(4, 12.75, 6.8, 2.25),
};
const UPRIGHT_FOCUS = area(10.65, 3.7, 11.7, 15.5);
const UPRIGHT_BOARD = scaled(13.25, 4.6);
/** There is a lot of space above the board, because upright phones are high */
const UPRIGHT_SKY = 2.2;

/** More room for tags and for the page than on the jetty */
export function createBeach(): LevelPlace {
  const holder = createHolder(PAGE, 11);
  return {
    html: PLATFORMS,
    page: PAGE,
    holder,
    build: (scene: Scene) => {
      scene.addChild(createScenery(holder));
      const { left, right, y } = BEACH;
      createEdges(left, right, y).forEach(edge => scene.addChild(edge));
      scene.addChild(
        makeEdgeWall(scaled(left - 1, y), scaled(right - left + 2, 1))
      );
    },
    arrangements: {
      computer: {
        ...WIDE,
        controlScale: 1.35,
        menuScale: 1.35,
        captain: { ...WIDE_CAPTAIN, scale: 1.35 },
      },
      sideways: {
        ...WIDE,
        controlScale: 1.8,
        menuScale: 1.6,
        captain: { ...WIDE_CAPTAIN, scale: 1.5 },
      },
      upright: {
        focus: area(10.65, 3.7 - UPRIGHT_SKY, 11.7, 15.5 + UPRIGHT_SKY),
        // Above the platforms
        board: UPRIGHT_BOARD,
        tabs: spot(10.95, 18, [0, 0]),
        menuButton: spot(22.15, 17.7, [1, 0]),
        levelName: spot(22.15, 4.6, [1, 1]),
        trail: { ...spot(10.95, 17.6, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
        // The sand is full of platforms there
        captain: {
          x: 14.6 * TILE,
          y: onTopOf(UPRIGHT_BOARD),
          balloon: area(10.95, 1.7, 11.1, 1.93),
          scale: 1.5,
        },
      },
    },
  };
}
