import { Vector, type Scene } from '@engine/core';
import { Node2D } from '@engine/elements';
import { Platform } from '@game/entities';
import type { SunLight } from '@game/light';
import {
  animation,
  MERCHANT,
  palm,
  piece,
  TILE,
} from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { createGlitter, createGulls, createShimmer } from './life';
import {
  area,
  belowBoard,
  createEdges,
  createGround,
  createHolder,
  createSky,
  layer,
  onTopOf,
  post,
  scaled,
  spot,
} from './parts';
import { ToyChest } from './toys';

/** Everything here is in tiles, unless it says otherwise */
const JETTY = { left: 4, right: 15, y: 16 };
const SEA_BED = 17;
/** The surface */
const WATER = 16.5;
/** Left of the board, with its glitter in front of the platforms' ends */
const SUN = { x: 214, y: 316 };

/** Like stairs. The first one is the lowest. */
const PLATFORMS: PlatformConfig = {
  platforms: [
    { x: 5, y: 15, width: 8 },
    { x: 6, y: 14, width: 8 },
    { x: 7, y: 13, width: 8 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 7,
    yMin: 0,
    yMax: 2,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 3, y: 0 },
};

const PAGE = new Vector(160, 100);

const isAir: TileTest = (x, y) =>
  x < 3 ? y < 14 : x < JETTY.right ? y < SEA_BED : y < JETTY.y;

function createWater(): Node2D[] {
  const water: Node2D[] = [];
  // Each picture is three tiles wide, and its surface is 50 pixels down
  for (let x = 1; x <= JETTY.right; x += 3) {
    const top = WATER * TILE - 50;
    water.push(animation(MERCHANT, 'Water', x * TILE, top, 0.3));
  }
  return water;
}

function createScenery(holder: Node2D): {
  scenery: Node2D;
  light: SunLight;
} {
  const ground = JETTY.y * TILE;
  const back = layer([
    ...palm('back', 22.4, ground, 5, 0.25),
    ...[4.6, 8.4, 12.2].flatMap(x => post(x, JETTY.y, SEA_BED + 1)),
  ]);
  const front = layer([
    ...createGround(isAir),
    new ToyChest(22, JETTY.y),
    piece('crate', 14.1 * TILE, ground),
    piece('strongBarrel', 17.1 * TILE, ground),
    ...palm('front', 23.9, ground, 4, 0.4),
    ...palm('front', -3, 14 * TILE, 3, 0.35),
  ]);
  const scenery = new Node2D(undefined, [
    createSky(SEA_BED + 1, SUN),
    ...createGlitter(),
    createGulls(8.4),
    ...back,
    holder,
    ...createWater(),
    ...createShimmer(WATER, 5.5, 9, 12),
    ...front,
  ]);
  const light: SunLight = {
    kind: 'sun',
    sun: SUN,
    bottom: (SEA_BED + 1) * TILE,
    pool: area(1, WATER, 14, SEA_BED + 1 - WATER),
    solid: [...back, holder, ...front],
  };
  return { scenery, light };
}

const WIDE_FOCUS = area(3.2, 7.9, 17.6, 10.1);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(15.1, 8.4),
  tabs: spot(17.73, 11.95, [0.5, 0]),
  // Both are in the rock, because the captain talks above it
  menuButton: spot(17.35, 17.8, [1, 1]),
  levelName: spot(20.6, 17.8, [1, 1]),
  trail: { ...spot(3.6, 17.62, [0, 0.5]), width: 10.4 * TILE },
  menuArea: WIDE_FOCUS,
};
/** On the land, right where the jetty ends */
const WIDE_GUIDE = {
  x: 16.2 * TILE,
  y: JETTY.y * TILE,
  balloon: area(15.1, 13.1, 5.5, 1.92),
};
const UPRIGHT_FOCUS = area(3.7, 6.2, 11.7, 13);
const UPRIGHT_BOARD = scaled(6.6, 7);
/** There is a lot of space above the board, because upright phones are high */
const UPRIGHT_SKY = 2.2;

/** The first levels are short, so this place is small and everything is big */
export function createJetty(): LevelPlace {
  const holder = createHolder(PAGE, 10);
  const { scenery, light } = createScenery(holder);
  return {
    light,
    html: PLATFORMS,
    page: PAGE,
    holder,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      const { left, right, y } = JETTY;
      // Nobody leaves the jetty, and nothing falls into the water
      createEdges(left, right, y).forEach(edge => scene.addChild(edge));
      scene.addChild(
        new Platform(scaled(left, y), new Vector((right - left) * TILE, 1))
      );
    },
    arrangements: {
      computer: {
        ...WIDE,
        controlScale: 1.25,
        menuScale: 1.25,
        guide: { ...WIDE_GUIDE, scale: 1.25 },
      },
      sideways: {
        ...WIDE,
        // They are wider than the board here
        tabs: spot(20.75, 11.95, [1, 0]),
        menuButton: spot(16.95, 17.8, [1, 1]),
        controlScale: 1.7,
        menuScale: 1.5,
        guide: { ...WIDE_GUIDE, scale: 1.4 },
      },
      upright: {
        focus: area(3.7, 6.2 - UPRIGHT_SKY, 11.7, 13 + UPRIGHT_SKY),
        // Above the platforms
        board: UPRIGHT_BOARD,
        tabs: belowBoard(UPRIGHT_BOARD, PAGE),
        menuButton: spot(15.2, 17.7, [1, 0]),
        levelName: spot(15.2, 7, [1, 1]),
        trail: { ...spot(4, 17.6, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
        // There is no land for him, so he keeps a lookout from the board
        guide: {
          x: 8.2 * TILE,
          y: onTopOf(UPRIGHT_BOARD),
          balloon: area(4, 4.1, 11.1, 1.93),
          scale: 1.5,
        },
      },
    },
  };
}
