import { Vector, type Scene } from '@engine/core';
import { Node2D, type AnimatedSprite } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import { animation, PIECE, SHIP, TILE } from '../../menu/island/pieces';
import type { TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import {
  area,
  candle,
  chain,
  createEdges,
  createGround,
  createShipWall,
  createVariants,
  layer,
  scaled,
  spot,
} from './parts';

/** Everything here is in tiles, unless it says otherwise */
const ROOM = { left: 3, right: 15, ceiling: 6 };
/** What each of the two stands on: HTML is upstairs, CSS downstairs */
const FLOORS = { html: 11, css: 16 };
/** Of the floor between them, in pixels. As thick as it looks. */
const FLOOR_HEIGHT = 11;

/** Three rows on each floor. The first one is the lowest. */
const createPlatforms = (floor: number): PlatformConfig => ({
  platforms: [
    { x: 3, y: floor - 1, width: 12 },
    { x: 4, y: floor - 2, width: 11 },
    { x: 3, y: floor - 3, width: 12 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 2,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 5, y: 0 },
});

const PAGE = new Vector(300, 256);
/** How wide the board is, with its frame */
const BOARD_WIDTH = (PAGE.width + 8) / TILE;

/** The board is next to the platforms */
const WIDE_BOARD = [15.7, 6.5] as const;
const isRoomWide: TileTest = (x, y) =>
  y >= ROOM.ceiling && y < FLOORS.css && x >= ROOM.left && x < 26;
/** The board is above the platforms */
const UPRIGHT_BOARD = [4.2, -3] as const;
const UPRIGHT_CEILING = -5;
const isRoomUpright: TileTest = (x, y) =>
  y >= UPRIGHT_CEILING && y < FLOORS.css && x >= ROOM.left && x < ROOM.right;

/** A porthole, and the light that falls through it */
function createWindow(x: number, y: number): AnimatedSprite[] {
  const { x: left, y: top } = scaled(x, y).sub(
    new Vector(PIECE.center, PIECE.feet)
  );
  return [
    animation(SHIP, 'Window', left, top, 0.5),
    animation(SHIP, 'Window Light', left - 29, top + 17, 0.5),
  ];
}

function createScenery(
  isRoom: TileTest,
  [x, y]: readonly [x: number, y: number],
  ceiling: number
): Node2D {
  const width = (ROOM.right - ROOM.left) * TILE;
  const floor = createPlatformPicture(width, 'beam');
  floor.position = scaled(ROOM.left, FLOORS.html).sub(new Vector(0, 1));
  return new Node2D(undefined, [
    ...layer([
      ...createShipWall(isRoom),
      ...createGround(isRoom, () => true),
      ...chain(x + 0.9, ceiling, y + 0.2),
      ...chain(x + BOARD_WIDTH - 0.9, ceiling, y + 0.2),
      ...createWindow(9.4, 7.5),
      ...createWindow(9.4, 12.6),
      ...candle(3.5, 8.6),
      ...candle(3.5, 13.6),
    ]),
    floor,
  ]);
}

const WIDE_FOCUS = area(2.4, 5.6, 23.4, 12.1);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(...WIDE_BOARD),
  tabs: spot(15.7, 14.95, [0, 0]),
  menuButton: spot(25.35, 14.95, [1, 0]),
  levelName: spot(25.35, 17.5, [1, 1]),
  trail: { ...spot(3.4, 17.3, [0, 0.5]), width: 13 * TILE },
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(2.4, -4.4, 13.2, 24);

/** Below deck: the two are on different floors, and nobody can leave theirs */
export function createHold(): LevelPlace {
  const { scenery, adapt } = createVariants(
    () => createScenery(isRoomWide, WIDE_BOARD, ROOM.ceiling),
    () => createScenery(isRoomUpright, UPRIGHT_BOARD, UPRIGHT_CEILING)
  );
  return {
    html: createPlatforms(FLOORS.html),
    css: createPlatforms(FLOORS.css),
    platformLook: 'beam',
    sides: {
      size: scaled(ROOM.right - ROOM.left, 4.6),
      html: scaled(ROOM.left, FLOORS.html - 4.6),
      css: scaled(ROOM.left, FLOORS.css - 4.6),
    },
    page: PAGE,
    adapt,
    build: (scene: Scene) => {
      scene.addChild(scenery);
      const { left, right, ceiling } = ROOM;
      createEdges(left, right, FLOORS.css).forEach(edge =>
        scene.addChild(edge)
      );
      const { width } = scaled(right - left + 2, 0);
      const addWall = (y: number, height: number) =>
        scene.addChild(
          makeEdgeWall(scaled(left - 1, y), new Vector(width, height))
        );
      addWall(ceiling - 1, TILE);
      addWall(FLOORS.html, FLOOR_HEIGHT);
      addWall(FLOORS.css, TILE);
    },
    arrangements: {
      computer: { ...WIDE, controlScale: 1.5, menuScale: 1.5 },
      sideways: { ...WIDE, controlScale: 1.8, menuScale: 1.8 },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: scaled(...UPRIGHT_BOARD),
        tabs: spot(2.9, 18.1, [0, 0]),
        menuButton: spot(15.1, 17.9, [1, 0]),
        levelName: spot(15.1, -3.1, [1, 1]),
        trail: { ...spot(2.9, 17.6, [0, 0.5]), width: 8 * TILE },
        controlScale: 1.6,
        menuScale: 1.6,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
