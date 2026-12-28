import type { Scene, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import type { StaticBody } from '@engine/physics';
import type { PlatformLook } from '@game/entities';
import type { Rect, ScreenKind } from '@game/screen';
import type { GuideSpot } from '../LevelGuide';
import type { PlatformConfig } from '../LevelData';

/** Where a control goes. What stays there if its size changes is `anchor`. */
export interface Spot {
  x: number;
  y: number;
  /** From 0, the left or upper side, to 1, the right or lower one */
  anchor: readonly [x: number, y: number];
}

/** Where everything around the platforms is, in pixels of the scene */
export interface Arrangement {
  /** What must be visible */
  focus: Rect;
  /**
   * Moves the side of the CSS: its platforms, tags, walls and character. All
   * other positions of that side are without it.
   */
  cssShift?: Vector;
  /** The upper left corner of the solution board */
  board: Vector;
  tabs: Spot;
  menuButton: Spot;
  levelName: Spot;
  trail: Spot & { width: number };
  /**
   * How much bigger than their art the controls are. The bigger the focus is,
   * the smaller is everything on the screen, and the bigger this has to be.
   */
  controlScale: number;
  /** The same for the pause menu and the win menu, if they fit */
  menuScale: number;
  /** The menus are in the middle of this */
  menuArea: Rect;
  /** Without this he is not there */
  guide?: GuideSpot;
}

/** Where the light comes from, and what is in its way besides who plays */
export interface PlaceLight {
  /** Its middle, in pixels of the scene */
  sun: { x: number; y: number };
  /** Water that is so near that one can see into it */
  pool: Rect;
  /** Pictures that stand still, and things that move */
  solid: Node2D[];
  /** Too thin for a shadow. They must not move. */
  thin: Node2D[];
}

/** The scenery of a level, and how everything in it is arranged */
export interface LevelPlace {
  html: PlatformConfig;
  /** Only for levels with CSS */
  css?: PlatformConfig;
  /**
   * Also only for levels with CSS: the area of each character, and where the
   * two are. A press on the other one's area switches to that character. An
   * area can have several parts.
   */
  sides?: { size: Vector; html: Vector; css: Vector }[];
  /** What stops the second character, if `cssShift` moves that side */
  cssWalls?: StaticBody[];
  /** By default planks */
  platformLook?: PlatformLook;
  /** The page on the solution board. All solutions must fit. */
  page: Vector;
  /** Adds the scenery and what stops the characters, but no platforms */
  build(scene: Scene): void;
  /** Changes the scenery, if it is not the same on all kinds of screens */
  adapt?(kind: ScreenKind): void;
  /** What holds the board. It moves with it, and is behind the ground. */
  holder?: Node2D;
  arrangements: Record<ScreenKind, Arrangement>;
  /** Without it there is no light and no shadow, see LevelLight */
  light?: PlaceLight;
}

export const anchored = (
  { x, y, anchor }: Spot,
  { width, height }: Pick<Rect, 'width' | 'height'>
) => ({ x: x - anchor[0] * width, y: y - anchor[1] * height });
