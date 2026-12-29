import { Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { StaticBody } from '@engine/physics';
import type { AnyContext2D } from '@engine/utils';
import type { Lamp, LampLight, Point, SunLight } from '@game/light';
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
import Sky, { type FarShip } from '../../menu/island/Sky';
import { getFittingTile, type TileTest } from '../../menu/island/terrain';
import { makeEdgeWall } from '../walls';
import type { Spot } from './LevelPlace';

/** How far the scenery goes on, for screens of all shapes, in tiles */
export const SCENERY = { left: -20, right: 44, top: -24, bottom: 21 };

/** In tiles, too */
export type At = readonly [x: number, y: number];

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

/** Around the page */
const FRAME = 4;

/**
 * Where the tabs of a solution board are: right below it, in its middle. They
 * always have to be there, so that one finds them.
 *
 * @param board Its upper left corner, in pixels
 * @param gap For what is between them, in pixels
 */
export const belowBoard = (board: Vector, page: Vector, gap = 2): Spot => ({
  x: board.x + FRAME + page.width / 2,
  y: board.y + page.height + 2 * FRAME + gap,
  anchor: [0.5, 0],
});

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
  const isStill = (part: Node2D): part is Sprite => part instanceof Sprite;
  const still = parts.filter(isStill);
  const moving = parts.filter(part => !isStill(part));
  return still.length > 0 ? [merge(still, color), ...moving] : moving;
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

/** Of the wall behind everything in a cave */
export const CAVE_COLOR = '#453f52';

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

/**
 * No grass grows in caves: the ground is the ceiling, upside down.
 *
 * @param middle From there on down it is upside down
 * @param options.bottom Where it ends
 * @param options.ledge One more row that is upside down, further up
 */
export function createCaveRock(
  isAir: TileTest,
  middle: number,
  { bottom = SCENERY.bottom, ledge }: { bottom?: number; ledge?: number } = {}
): Sprite[] {
  const isRock: TileTest = (x, y) => !isAir(x, y);
  const isRockFlipped: TileTest = (x, y) => isRock(x, -y);
  const stones = [5, 6].map(createStones);
  const terrain = getAsset(ISLAND).tilemaps['Terrain'];
  const flipped = new Map<number, Texture>();
  const rock: Sprite[] = [];
  for (let y = SCENERY.top; y < bottom; y += 1) {
    for (let x = SCENERY.left; x < SCENERY.right; x += 1) {
      const add = (texture?: Texture) =>
        rock.push(new Sprite(texture, scaled(x, y)));
      if (isAir(x, y)) {
        if ((x * 5 + y * 3) % 7 < 3) add(stones[(x + y) % 2]);
      } else if (y >= middle || y === ledge) {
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

/** Where somebody stands on a board: its picture has a thin empty edge */
export const onTopOf = (board: Pick<Vector, 'y'>) => board.y + 5;

/**
 * What holds a solution board
 *
 * @param at The upper left corner of the board, in tiles
 */
export function createBoardChains(
  page: Vector,
  [x, y]: readonly [x: number, y: number],
  ceiling: number
): Sprite[] {
  const width = (page.width + 8) / TILE;
  return [
    ...chain(x + 0.9, ceiling, y + 0.2),
    ...chain(x + width - 0.9, ceiling, y + 0.2),
  ];
}

/** Something precious that shines */
export const treasure = (name: string, x: number, y: number) =>
  animation(
    'Pirate Treasure',
    name,
    Math.round(x * TILE) - 32,
    Math.round(y * TILE) - 38,
    0.4
  );

/** @param y What it stands on */
export function candle(x: number, y: number): AnimatedSprite[] {
  const left = Math.round(x * TILE) - PIECE.center;
  const top = Math.round(y * TILE) - PIECE.feet;
  return [
    animation(SHIP, 'Candle Light', left, top - 21, 0.5),
    animation(SHIP, 'Candle', left, top - 14, 0.5),
  ];
}

/** What a candle gives. The flame is not where one puts the candle. */
export const candleLamp = (x: number, y: number, reach = 95): Lamp => ({
  x: Math.round(x * TILE),
  y: Math.round(y * TILE) - 37,
  reach,
  brightness: 0.75,
});

/** Below deck: a window, and the light that falls through it */
export function createPorthole(x: number, y: number): AnimatedSprite[] {
  const at = scaled(x, y).sub(new Vector(PIECE.center, PIECE.feet));
  return [
    animation(SHIP, 'Window', at.x, at.y, 0.5),
    animation(SHIP, 'Window Light', at.x - 29, at.y + 17, 0.5),
  ];
}

/** The middle of that window, in pixels */
export const portholeLight = (x: number, y: number): Point => ({
  x: Math.round(x * TILE) + 2,
  y: Math.round(y * TILE) - 28,
});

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

/** Much of the sea is behind platforms, so there are more than in the menus */
const SHIPS: FarShip[] = [
  { size: 'small', x: -380 },
  { size: 'big', x: -60, isGoingLeft: true },
  { size: 'big', x: 120 },
  { size: 'small', x: 395 },
  { size: 'big', x: 640 },
  { size: 'small', x: 760, isGoingLeft: true },
  { size: 'small', x: 1120 },
];

/**
 * @param bottom Where it ends, in tiles. Something must cover its end.
 * @param sun In pixels. Without it, it is somewhere else.
 */
export function createSky(bottom: number, sun?: SunLight['sun']): Sky {
  const { left, right, top } = SCENERY;
  const place = area(left, top, right - left, bottom - top);
  return new Sky(place, true, SHIPS, sun);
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

/** Scenery, and what of it gets some light */
export interface Lit {
  scenery: Node2D;
  /** Not all of it has to be in the scenery just like that */
  solid: Node2D[];
}
/** A dark one */
export interface LitRoom extends Lit {
  getLamps(): Lamp[];
  /** In pixels. Around it nothing gets dark. */
  room: Rect;
}

/** The light of a room that is not the same on upright phones */
export const createRoomLight = (
  variants: { readonly current: LitRoom },
  options: Pick<LampLight, 'portholes' | 'darkness' | 'warmth'> = {}
): LampLight => ({
  ...options,
  kind: 'lamps',
  get lamps() {
    return variants.current.getLamps();
  },
  get room() {
    return variants.current.room;
  },
  get solid() {
    return variants.current.solid;
  },
});

/**
 * Scenery that is not the same on upright phones. Each is a big picture, and
 * most screens never need the other one, so it is made when it is needed.
 */
export function createVariants<T extends Lit>(
  createWide: () => T,
  createUpright: () => T
) {
  const scenery = new Node2D();
  let wide: T | undefined;
  let upright: T | undefined;
  let current: T;
  const adapt = (kind: ScreenKind) => {
    [...scenery.children].forEach(child => child.remove());
    current =
      kind === 'upright'
        ? (upright ??= createUpright())
        : (wide ??= createWide());
    scenery.addChild(current.scenery);
  };
  adapt(getScreenKind());
  return {
    scenery,
    adapt,
    /** The one that is shown */
    get current(): T {
      return current;
    },
  };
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
export const FLOOR_HEIGHT = 11;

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
