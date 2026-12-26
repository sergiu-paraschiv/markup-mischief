import { Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import { StaticBody } from '@engine/physics';
import type { AnyContext2D } from '@engine/utils';
import { getScreenKind, type Rect, type ScreenKind } from '@game/screen';
import { createTexture, crop } from '@gui';
import {
  animation,
  getAsset,
  ISLAND,
  PIECE,
  SHIP,
  shipTile,
  tile,
  TILE,
} from '../../menu/island/pieces';
import Sky from '../../menu/island/Sky';
import { getFittingTile, type TileTest } from '../../menu/island/terrain';
import { makeEdgeWall } from '../walls';
import type { LevelPlace, Spot } from './LevelPlace';

/** How far the scenery goes on, for screens of all shapes, in tiles */
export const SCENERY = { left: -20, right: 44, top: -24, bottom: 21 };

/** From tiles to pixels */
export const scaled = (x: number, y: number) =>
  new Vector(Math.round(x * TILE), Math.round(y * TILE));

export function area(
  x: number,
  y: number,
  width: number,
  height: number
): Rect {
  const [start, size] = [scaled(x, y), scaled(width, height)];
  return { x: start.x, y: start.y, width: size.width, height: size.height };
}

export function spot(x: number, y: number, anchor: Spot['anchor']): Spot {
  const at = scaled(x, y);
  return { x: at.x, y: at.y, anchor };
}

/**
 * One picture of everything that stands still, as big as it has to be
 *
 * @param color Behind everything
 */
function merge(sprites: Sprite[], color?: string): Sprite {
  const places = sprites.map(sprite => sprite.ownPosition);
  const left = Math.min(...places.map(({ x }) => x));
  const top = Math.min(...places.map(({ y }) => y));
  const right = Math.max(...sprites.map((s, i) => places[i].x + s.width));
  const bottom = Math.max(...sprites.map((s, i) => places[i].y + s.height));
  const picture = createTexture(right - left, bottom - top, context => {
    if (color) {
      context.fillStyle = color;
      context.fillRect(0, 0, right - left, bottom - top);
    }
    sprites.forEach(({ texture }, i) =>
      context.drawImage(texture.data, places[i].x - left, places[i].y - top)
    );
  });
  return new Sprite(picture, new Vector(left, top));
}

/**
 * What moves is drawn over what stands still
 *
 * @param color Behind everything
 */
export function layer(parts: Node2D[], color?: string): Node2D[] {
  const isMoving = (part: Node2D) => part instanceof AnimatedSprite;
  const still = parts.filter(
    (part): part is Sprite => part instanceof Sprite && !isMoving(part)
  );
  return [merge(still, color), ...parts.filter(isMoving)];
}

export function post(x: number, from: number, to: number): Sprite[] {
  const parts: Sprite[] = [];
  for (let y = from; y < to; y += 1) {
    parts.push(tile(ISLAND, 'Objects', 10, Math.round(x * TILE), y * TILE));
  }
  return parts;
}

export function chain(x: number, from: number, to: number): Sprite[] {
  const { texture } = getAsset(SHIP).animations['Big'].frames[0];
  const parts: Sprite[] = [];
  const end = Math.round(to * TILE);
  for (let y = from * TILE; y < end; y += 48) {
    const part = crop(texture, 40, 18, 16, Math.min(48, end - y));
    parts.push(new Sprite(part, new Vector(Math.round(x * TILE) - 8, y)));
  }
  return parts;
}

/** @param y What it stands on */
export function candle(x: number, y: number): AnimatedSprite[] {
  const left = Math.round(x * TILE) - PIECE.center;
  const top = Math.round(y * TILE) - PIECE.feet;
  return [
    animation(SHIP, 'Candle Light', left, top - 21, 0.5),
    animation(SHIP, 'Candle', left, top - 14, 0.5),
  ];
}

/** Below deck: a window, and the light that falls through it */
export function createPorthole(x: number, y: number): AnimatedSprite[] {
  const at = scaled(x, y).sub(new Vector(PIECE.center, PIECE.feet));
  return [
    animation(SHIP, 'Window', at.x, at.y, 0.5),
    animation(SHIP, 'Window Light', at.x - 29, at.y + 17, 0.5),
  ];
}

/** A thick post, made of the thin one. `x` is its middle. */
export function createMast(x: number, from: number, to: number): Sprite {
  const { data } = getAsset(ISLAND).tilemaps['Objects'].get(10)!;
  const columns = [5, 6, 6, 6, 6, 7, 7, 8];
  const top = Math.round(from * TILE);
  const height = Math.round(to * TILE) - top;
  const picture = createTexture(columns.length, height, context =>
    columns.forEach((column, i) => {
      for (let y = 0; y < height; y += TILE) {
        context.drawImage(data, column, 0, 1, TILE, i, y, 1, TILE);
      }
    })
  );
  return new Sprite(picture, new Vector(x * TILE - columns.length / 2, top));
}

/**
 * The solid ground, with grass on it. Everything is counted in tiles.
 *
 * @param isShip Where it is made of planks, and has no grass
 */
export function createGround(
  isAir: TileTest,
  isShip: TileTest = () => false
): Node2D[] {
  const isRock: TileTest = (x, y) => !isAir(x, y);
  const ground: Node2D[] = [];
  for (let y = SCENERY.top; y < SCENERY.bottom; y += 1) {
    for (let x = SCENERY.left; x < SCENERY.right; x += 1) {
      if (isAir(x, y)) continue;
      const [left, top] = [x * TILE, y * TILE];
      const id = getFittingTile(x, y, isRock);
      if (isShip(x, y)) {
        ground.push(shipTile('planks', id, left, top));
        continue;
      }
      ground.push(tile(ISLAND, 'Terrain', id, left, top));
      if (isAir(x, y - 1) && Math.abs(x * 7) % 5 < 3) {
        const grass = 1 + Math.abs(x % 2);
        ground.push(tile(ISLAND, 'Grass', grass, left, top - TILE));
      }
    }
  }
  return ground;
}

/** What is behind a room in the ship. Around it there should be planks. */
export function createShipWall(isRoom: TileTest): Sprite[] {
  const wall: Sprite[] = [];
  for (let y = SCENERY.top; y < SCENERY.bottom; y += 1) {
    for (let x = SCENERY.left; x < SCENERY.right; x += 1) {
      if (!isRoom(x, y)) continue;
      const id = getFittingTile(x, y, isRoom);
      wall.push(shipTile('wall', id, x * TILE, y * TILE));
    }
  }
  return wall;
}

/** @param bottom Where it ends, in tiles. Something must cover its end. */
export function createSky(bottom: number): Sky {
  const { left, right, top } = SCENERY;
  return new Sky(area(left, top, right - left, bottom - top), true);
}

/** One see-through colour over everything behind it, for the time of day */
class Light extends Node2D {
  constructor(private readonly color: string) {
    super(scaled(SCENERY.left, SCENERY.top));
  }

  override get width() {
    return (SCENERY.right - SCENERY.left) * TILE;
  }

  override get height() {
    return (SCENERY.bottom - SCENERY.top) * TILE;
  }

  override draw(context: AnyContext2D) {
    context.fillStyle = this.color;
    context.fillRect(this.position.x, this.position.y, this.width, this.height);
  }
}
export const createLight = (color: string): Node2D => new Light(color);

/**
 * Two posts for the solution board, from behind it to somewhere in the ground
 *
 * @param page The size of the page on the board, in pixels
 * @param length In tiles
 */
export function createHolder(page: Vector, length: number): Node2D {
  const frame = 8;
  const posts = merge([
    ...post(0.5, 1, 1 + length),
    ...post((page.width + frame) / TILE - 1.1, 1, 1 + length),
  ]);
  return new Node2D(undefined, [posts]);
}

/**
 * Scenery that is not the same on upright phones. Each is a big picture, and
 * most screens never need the other one, so it is made when it is needed.
 */
export function createVariants(
  createWide: () => Node2D,
  createUpright: () => Node2D
): { scenery: Node2D } & Required<Pick<LevelPlace, 'adapt'>> {
  const scenery = new Node2D();
  let wide: Node2D | undefined;
  let upright: Node2D | undefined;
  const adapt = (kind: ScreenKind) => {
    [...scenery.children].forEach(child => child.remove());
    scenery.addChild(
      kind === 'upright'
        ? (upright ??= createUpright())
        : (wide ??= createWide())
    );
  };
  adapt(getScreenKind());
  return { scenery, adapt };
}

/** Invisible, so that nobody and nothing leaves the place. In tiles. */
export function createEdges(
  left: number,
  right: number,
  bottom: number
): StaticBody[] {
  const height = bottom - SCENERY.top;
  return [left - 1, right].map(x => {
    const edge = new StaticBody(scaled(x, SCENERY.top));
    edge.setColliderDimensions(scaled(1, height));
    return edge;
  });
}

/** Two floors for the two characters. Everything is in tiles. */
interface Floors {
  left: number;
  right: number;
  ceiling: number;
  /** What the first one stands on, upstairs */
  html: number;
  /** What the second one stands on, downstairs */
  css: number;
}
/** Of the floor between them, in pixels. As thick as a beam looks. */
const FLOOR_HEIGHT = 11;

/** Invisible, so that nobody and nothing changes floors or leaves */
export function createWallsOfFloors(floors: Floors): StaticBody[] {
  const { left, right, ceiling, html, css } = floors;
  const { width } = scaled(right - left + 2, 0);
  const createWall = (y: number, height: number) =>
    makeEdgeWall(scaled(left - 1, y), new Vector(width, height));
  return [
    ...createEdges(left, right, css),
    createWall(ceiling - 1, TILE),
    createWall(html, FLOOR_HEIGHT),
    createWall(css, TILE),
  ];
}
