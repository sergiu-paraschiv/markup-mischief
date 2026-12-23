import { Vector, type Scene } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { getScreenKind, type ScreenKind } from '@game/screen';
import { createTexture, crop } from '@gui';
import {
  animation,
  getAsset,
  ISLAND,
  piece,
  PIECE,
  SHIP,
  TILE,
} from '../../menu/island/pieces';
import { getFittingTile, type TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { area, createEdges, layer, scaled, SCENERY, spot } from './parts';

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
/** How wide the board is, with its frame */
const BOARD_WIDTH = (PAGE.width + 8) / TILE;

/** The board is in a chamber of its own, next to the platforms */
const isAirWide: TileTest = (x, y) =>
  y < CAVE.y &&
  x >= CAVE.left &&
  x < 22 &&
  y >= (x < 5 ? 8 : x < CAVE.right ? 7 : 6);
/** The board is in a high shaft, above the platforms */
const isAirUpright: TileTest = (x, y) =>
  y < CAVE.y && y >= 1 && x >= CAVE.left && x < CAVE.right;

const WALL_COLOR = '#453f52';

/** A few stones in the wall, without the darker rock around them */
function createStones(id: number): Texture {
  const { data } = getAsset(ISLAND).tilemaps['Terrain'].get(id)!;
  const stones = createTexture(TILE, TILE, context => {
    context.drawImage(data, 0, 0);
    const image = context.getImageData(0, 0, TILE, TILE);
    const pixels = image.data;
    const [red, green, blue] = [pixels[0], pixels[1], pixels[2]];
    for (let i = 0; i < pixels.length; i += 4) {
      const isRock =
        pixels[i] === red && pixels[i + 1] === green && pixels[i + 2] === blue;
      if (isRock) pixels[i + 3] = 0;
    }
    context.putImageData(image, 0, 0);
  });
  return createTexture(TILE, TILE, context => {
    context.globalAlpha = 0.4;
    context.drawImage(stones.data, 0, 0);
  });
}

const flip = ({ data, width, height }: Texture): Texture =>
  createTexture(width, height, context => {
    context.translate(0, height);
    context.scale(1, -1);
    context.drawImage(data, 0, 0);
  });

/** No grass grows here: the ground is the ceiling, upside down */
function createRock(isAir: TileTest): Sprite[] {
  const isRock: TileTest = (x, y) => !isAir(x, y);
  const isRockFlipped: TileTest = (x, y) => isRock(x, -y);
  const stones = [5, 6].map(createStones);
  const terrain = getAsset(ISLAND).tilemaps['Terrain'];
  const flipped = new Map<number, Texture>();
  const rock: Sprite[] = [];
  for (let y = SCENERY.top; y < SCENERY.bottom; y += 1) {
    for (let x = SCENERY.left; x < SCENERY.right; x += 1) {
      const add = (texture?: Texture) =>
        rock.push(new Sprite(texture, scaled(x, y)));
      if (isAir(x, y)) {
        if ((x * 5 + y * 3) % 7 < 3) add(stones[(x + y) % 2]);
      } else if (y > HIGHEST) {
        const id = getFittingTile(x, -y, isRockFlipped);
        if (!flipped.has(id)) flipped.set(id, flip(terrain.get(id)!));
        add(flipped.get(id));
      } else {
        add(terrain.get(getFittingTile(x, y, isRock)));
      }
    }
  }
  return rock;
}

function chain(x: number, from: number, to: number): Sprite[] {
  const { texture } = getAsset(SHIP).animations['Big'].frames[0];
  const parts: Sprite[] = [];
  const end = Math.round(to * TILE);
  for (let y = from * TILE; y < end; y += 48) {
    const part = crop(texture, 40, 18, 16, Math.min(48, end - y));
    parts.push(new Sprite(part, new Vector(Math.round(x * TILE) - 8, y)));
  }
  return parts;
}

function candle(x: number): AnimatedSprite[] {
  const [left, ground] = [Math.round(x * TILE) - PIECE.center, CAVE.y * TILE];
  return [
    animation(SHIP, 'Candle Light', left, ground - 21 - PIECE.feet, 0.5),
    animation(SHIP, 'Candle', left, ground - 14 - PIECE.feet, 0.5),
  ];
}

const diamond = (color: 'Blue' | 'Green' | 'Red', x: number, y: number) =>
  animation(
    'Pirate Treasure',
    `${color} Diamond`,
    Math.round(x * TILE) - 32,
    Math.round(y * TILE) - 38,
    0.4
  );

/** What holds a board whose upper left corner is there */
const boardChains = (x: number, y: number, ceiling: number) => [
  ...chain(x + 0.9, ceiling, y + 0.2),
  ...chain(x + BOARD_WIDTH - 0.9, ceiling, y + 0.2),
];

const WIDE_BOARD = [14.7, 6.9] as const;
const UPRIGHT_BOARD = [5.25, 2.9] as const;

function createWideScenery(): Node2D {
  const ground = CAVE.y * TILE;
  return new Node2D(
    undefined,
    layer(
      [
        ...createRock(isAirWide),
        ...chain(4.5, 8, HIGHEST),
        ...[7.5, 10, 13].flatMap(x => chain(x, 7, HIGHEST)),
        ...boardChains(...WIDE_BOARD, 6),
        piece('crate', 16.2 * TILE, ground),
        piece('roundBarrel', 17.6 * TILE, ground),
        ...[3.4, 14.6, 21.5].flatMap(candle),
        diamond('Blue', 3.5, 9.6),
        diamond('Blue', 3.5, 13.3),
        diamond('Green', 8.75, 8.4),
        diamond('Red', 13.9, 8.2),
        diamond('Blue', 14.1, 12.4),
      ],
      WALL_COLOR
    )
  );
}

function createUprightScenery(): Node2D {
  return new Node2D(
    undefined,
    layer(
      [
        ...createRock(isAirUpright),
        ...[4.5, 7.5, 10, 13].flatMap(x => chain(x, 1, HIGHEST)),
        ...boardChains(...UPRIGHT_BOARD, 1),
        ...[3.4, 13.6].flatMap(candle),
        diamond('Blue', 3.6, 8.2),
        diamond('Blue', 3.5, 13.3),
        diamond('Green', 13.4, 5.6),
        diamond('Red', 3.7, 4.4),
      ],
      WALL_COLOR
    )
  );
}

const WIDE_FOCUS = area(2.9, 6.3, 18.9, 11.4);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: spot(18.07, 14.05, [0.5, 0]),
  menuButton: spot(21.4, 17.5, [1, 1]),
  levelName: spot(17.9, 17.5, [1, 1]),
  trail: { ...spot(3.3, 17.1, [0, 0.5]), width: 11 * TILE },
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(2.6, 2, 11.8, 17.4);

/** Rows with gaps: a tag that falls through one lands on the next row */
export function createCave(): LevelPlace {
  const scenery = new Node2D();
  const pictures: Partial<Record<'wide' | 'upright', Node2D>> = {};
  const adapt = (kind: ScreenKind) => {
    [...scenery.children].forEach(child => child.remove());
    // Each is a big picture, and most screens never need the other one
    scenery.addChild(
      kind === 'upright'
        ? (pictures.upright ??= createUprightScenery())
        : (pictures.wide ??= createWideScenery())
    );
  };
  return {
    html: PLATFORMS,
    platformLook: 'beam',
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      adapt(getScreenKind());
      scene.addChild(scenery);
      const { left, right, y } = CAVE;
      createEdges(left, right, y).forEach(edge => scene.addChild(edge));
      scene.addChild(
        makeEdgeWall(scaled(left - 1, y), scaled(right - left + 2, 1))
      );
    },
    arrangements: {
      computer: { ...WIDE, controlScale: 1.4, menuScale: 1.4 },
      sideways: { ...WIDE, controlScale: 1.7, menuScale: 1.6 },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: scaled(...UPRIGHT_BOARD),
        tabs: spot(2.9, 18.1, [0, 0]),
        menuButton: spot(14.1, 17.8, [1, 0]),
        levelName: spot(14.1, 2.8, [1, 1]),
        trail: { ...spot(2.9, 17.65, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
