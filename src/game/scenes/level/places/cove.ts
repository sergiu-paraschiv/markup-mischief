import { Vector, type Scene } from '@engine/core';
import { SpriteMash, type SpriteMashData } from '@engine/elements';
import type { GameMode } from '@game/progression';
import BOARD_BACKGROUND_DATA from '../Board_Background.json';
import BOARD_CSS_BACKGROUND_OVERLAY_DATA from '../Board_CSS_BackgroundOverlay.json';
import {
  CSS_LEFT_PLATFORM_CONFIG,
  CSS_RIGHT_PLATFORM_CONFIG,
  HTML_PLATFORM_CONFIG,
} from '../LevelData';
import { makeEdgeWall } from '../walls';
import type { Arrangement, LevelPlace } from './LevelPlace';

const WIDTH = 24;
const HEIGHT = 16;
const TILE = 32;

function buildBackground(scene: Scene, mode: GameMode): void {
  const add = (data: unknown, name: string) =>
    scene.addChild(
      SpriteMash.fromData(data as SpriteMashData).mergeStaticSprites(name)
    );
  add(BOARD_BACKGROUND_DATA, 'board');
  if (mode === 'css') {
    add(BOARD_CSS_BACKGROUND_OVERLAY_DATA, 'board-css');
  }
}

function buildWalls(scene: Scene, mode: GameMode): void {
  const walls = [
    [0, 0, 1, HEIGHT], // Left
    [WIDTH - 1, 0, 1, HEIGHT], // Right
    [1, 0, WIDTH, 1], // Top
    [1, HEIGHT - 1, WIDTH, 1], // Bottom
    [WIDTH - 4, HEIGHT - 3, 3, 2], // The rock in the corner
  ];
  if (mode === 'css') {
    walls.push([11, 0, 1, HEIGHT - 1]); // Between the characters
  }
  for (const [x, y, width, height] of walls) {
    scene.addChild(
      makeEdgeWall(
        new Vector(x * TILE, y * TILE),
        new Vector(width * TILE, height * TILE)
      )
    );
  }
}

const ARRANGEMENT: Arrangement = {
  // Everything but the outermost rocks
  focus: { x: 8, y: 4, width: 752, height: 504 },
  board: new Vector(440, 0),
  // Below the board they would cover tags. Beside it is only sky.
  tabs: { x: 432, y: 12, anchor: [1, 0] },
  menuButton: { x: 748, y: 470, anchor: [1, 1] },
  levelName: { x: 748, y: 504, anchor: [1, 1] },
  // In the rock below the floor, where no tag and no character can be
  trail: { x: 44, y: 498, anchor: [0, 0.5], width: 500 },
  controlScale: 2,
  menuScale: 2,
  menuArea: { x: 0, y: 0, width: 768, height: 512 },
};

/** The first place there was, with room for every level */
export function createCove(mode: GameMode): LevelPlace {
  return {
    html: mode === 'html' ? HTML_PLATFORM_CONFIG : CSS_LEFT_PLATFORM_CONFIG,
    css: mode === 'css' ? CSS_RIGHT_PLATFORM_CONFIG : undefined,
    sides: [
      {
        size: new Vector(320, 220),
        html: new Vector(34, 260),
        css: new Vector(384, 260),
      },
    ],
    page: new Vector(300, 260),
    build: scene => {
      buildBackground(scene, mode);
      buildWalls(scene, mode);
    },
    arrangements: {
      computer: ARRANGEMENT,
      sideways: ARRANGEMENT,
      // Everything is even smaller there
      upright: { ...ARRANGEMENT, menuScale: 3 },
    },
  };
}
