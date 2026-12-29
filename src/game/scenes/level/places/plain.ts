import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createPlatformPicture } from '@game/entities';
import type { GameMode } from '@game/progression';
import { createTexture } from '@gui';
import { TILE } from '../../menu/island/pieces';
import {
  CSS_LEFT_PLATFORM_CONFIG,
  CSS_RIGHT_PLATFORM_CONFIG,
  HTML_PLATFORM_CONFIG,
} from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';
import { belowBoard } from './parts';

const PAGE = new Vector(300, 260);
/** High enough for the tabs, and for somebody on the platforms */
const BOARD = new Vector(388, -44);

/** All of it in pixels. The platforms are in `LevelData`. */
const ROOM = { left: TILE, right: 22 * TILE, top: -46, floor: 15 * TILE };
/** Between the two characters */
const DIVIDER = { left: 11 * TILE, right: 12 * TILE };

const COLORS = {
  wall: '#8e9cc2',
  edge: '#5f6a93',
  /** Of the page around the room */
};
const EDGE = 2;

/** One flat colour, with a thin line around it */
function createWall(left: number, right: number): Sprite {
  const [width, height] = [right - left, ROOM.floor - ROOM.top];
  const picture = createTexture(width, height, context => {
    context.fillStyle = COLORS.edge;
    context.fillRect(0, 0, width, height);
    context.fillStyle = COLORS.wall;
    context.fillRect(EDGE, EDGE, width - 2 * EDGE, height - EDGE);
  });
  return new Sprite(picture, new Vector(left, ROOM.top));
}

function createFloor(left: number, right: number): Node2D {
  const floor = createPlatformPicture(right - left, 'beam');
  floor.position = new Vector(left, ROOM.floor - 1);
  return floor;
}

function createSolid(mode: GameMode) {
  const { left, right, top, floor } = ROOM;
  const height = floor - top;
  const walls = [
    [left - TILE, top, TILE, height],
    [right, top, TILE, height],
    [left - TILE, top - TILE, right - left + 2 * TILE, TILE],
    [left - TILE, floor, right - left + 2 * TILE, TILE],
  ];
  if (mode === 'css') {
    walls.push([DIVIDER.left, top, DIVIDER.right - DIVIDER.left, height]);
  }
  return walls.map(([x, y, w, h]) =>
    makeEdgeWall(new Vector(x, y), new Vector(w, h))
  );
}

const FOCUS = { x: 24, y: -52, width: 688, height: 544 };
const ARRANGEMENT: Arrangement = {
  focus: FOCUS,
  board: BOARD,
  tabs: belowBoard(BOARD, PAGE, 0),
  menuButton: { x: 40, y: -38, anchor: [0, 0] },
  levelName: { x: 344, y: -32, anchor: [1, 0] },
  // There is none in minimal mode
  trail: { x: 40, y: 40, anchor: [0, 0], width: 300 },
  controlScale: 2,
  menuScale: 2,
  menuArea: FOCUS,
};

/**
 * Where all levels are in minimal mode: nothing to look at but the task, and
 * nothing that moves by itself. With CSS there is a wall in the middle, and
 * everything else is where it is without.
 */
export function createPlainRoom(mode: GameMode): LevelPlace {
  const rooms =
    mode === 'css'
      ? [
          [ROOM.left, DIVIDER.left],
          [DIVIDER.right, ROOM.right],
        ]
      : [[ROOM.left, ROOM.right]];
  return {
    html: mode === 'html' ? HTML_PLATFORM_CONFIG : CSS_LEFT_PLATFORM_CONFIG,
    css: mode === 'css' ? CSS_RIGHT_PLATFORM_CONFIG : undefined,
    isCalm: true,
    sides: [
      {
        size: new Vector(320, 220),
        html: new Vector(ROOM.left, 260),
        css: new Vector(DIVIDER.right, 260),
      },
    ],
    page: PAGE,
    build: scene => {
      rooms.forEach(([left, right]) => {
        scene.addChild(createWall(left, right));
        scene.addChild(createFloor(left, right));
      });
      createSolid(mode).forEach(wall => scene.addChild(wall));
    },
    arrangements: {
      computer: ARRANGEMENT,
      sideways: ARRANGEMENT,
      // Everything is even smaller there
      upright: { ...ARRANGEMENT, menuScale: 3 },
    },
  };
}
