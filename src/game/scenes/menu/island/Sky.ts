import { GlobalContext, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type { AssetsMap, Texture } from '@engine/loaders';
import { TickEvent } from '@engine/renderer';
import type { AnyContext2D } from '@engine/utils';
import type { Rect } from '@game/screen';
import { createTexture } from '@gui';
import { drawFarShip } from './farShips';

const TILE = 32;
/** The line between the sky and the sea */
export const HORIZON = 12 * TILE + 22;
export const SUN_RADIUS = 17;

/** Where each colour starts. The same as the tiles of "Sky and Water". */
export const COLORS: readonly (readonly [y: number, color: string])[] = [
  [-Infinity, '#ddc6a1'],
  [362, '#d1aa9d'],
  [363, '#ddc6a1'],
  [364, '#d1aa9d'],
  [366, '#ddc6a1'],
  [368, '#d1aa9d'],
  [HORIZON, '#ffffff'],
  [HORIZON + 1, '#92a9ce'],
];

interface Clouds {
  tiles: number[][];
  /**
   * Some tiles hold pieces of two clouds. This is where the wrong ones are,
   * in pixels: x, y, width and height.
   */
  strays?: [number, number, number, number][];
}

/** The clouds on the horizon. They fit to themselves on both sides. */
const BANK_TILES = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 18, 19, 0, 0, 0],
  [0, 20, 21, 22, 0, 0, 0, 0, 26, 27, 28, 29, 0, 0],
  [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 39, 40, 41, 42],
  [39, 39, 39, 39, 43, 44, 45, 46, 39, 39, 39, 39, 47, 48],
];
const CLOUD_BANK: Clouds = {
  tiles: BANK_TILES,
  strays: [[8 * TILE, TILE, TILE + 4, 8]],
};
const CLOUDS = {
  big: {
    tiles: [
      [1, 2, 3, 0, 0],
      [4, 5, 6, 7, 0],
      [11, 12, 12, 12, 13],
    ],
  },
  medium: {
    tiles: [
      [14, 15, 16, 17],
      [24, 25, 25, 26],
    ],
    strays: [[3 * TILE, TILE + 8, TILE, TILE - 8]],
  },
  small: { tiles: [[8, 9, 10]] },
} satisfies Record<string, Clouds>;

/** Far away on the sea */
export interface FarShip {
  size: 'big' | 'small';
  x: number;
  isGoingLeft?: boolean;
}
const SHIPS: FarShip[] = [
  { size: 'big', x: 640 },
  { size: 'small', x: 1000, isGoingLeft: true },
  { size: 'small', x: 1120 },
];

/**
 * Pixels per second. What is nearer is faster, and everything is so slow that
 * it doesn't distract from the menu.
 */
const SPEED = { bank: 1, small: 2, medium: 3, big: 4, ship: 5 };

function drawClouds({ tiles, strays = [] }: Clouds): Texture {
  const { tilemaps } =
    GlobalContext.get<AssetsMap>('assets')['Palm Tree Island'];
  const [width, height] = [tiles[0].length * TILE, tiles.length * TILE];
  return createTexture(width, height, context => {
    tiles.forEach((row, y) =>
      row.forEach((id, x) => {
        const tile = id && tilemaps['Clouds'].get(id);
        if (tile) context.drawImage(tile.data, x * TILE, y * TILE);
      })
    );
    strays.forEach(stray => context.clearRect(...stray));
  });
}

function drawSun(): Texture {
  return createTexture(2 * SUN_RADIUS, 2 * SUN_RADIUS, context => {
    for (const [radius, color] of [
      [SUN_RADIUS, '#ffe9b0'],
      [SUN_RADIUS - 3, '#fff8dc'],
    ] as const) {
      context.fillStyle = color;
      for (let y = -radius; y < radius; y += 1) {
        const half = Math.round(Math.sqrt(radius ** 2 - (y + 0.5) ** 2));
        context.fillRect(SUN_RADIUS - half, SUN_RADIUS + y, 2 * half, 1);
      }
    }
  });
}

/** Something that goes along, and starts again on the other side */
interface Traveller {
  picture: Texture;
  /** Where it is at first */
  x: number;
  y: number;
  /** Pixels per second, to the left if negative */
  speed: number;
}

/**
 * Not with `%`: many fractions with it stopped all drawing for good in a
 * WebKit from January 2021, as soon as the engine had optimized the code.
 */
export const wrap = (value: number, by: number) =>
  value - Math.floor(value / by) * by;

/**
 * Sky and sea, with clouds and ships that move. It draws itself behind the one
 * big picture of the island: a second big picture would be slow without a GPU.
 */
export default class Sky extends Node2D {
  private readonly clouds: Traveller[];
  private readonly ships: Traveller[];
  private readonly bank = drawClouds(CLOUD_BANK);
  private readonly sunPicture: Texture | undefined;
  private start: number | undefined;
  private seconds = 0;

  /**
   * @param area What can be seen of it, or is behind the edges of the rock
   * @param isMoving Clouds and ships go along
   * @param sun Where its middle is. It is behind the clouds.
   */
  constructor(
    private readonly area: Rect,
    isMoving: boolean,
    ships = SHIPS,
    private readonly sun?: Pick<Vector, 'x' | 'y'>
  ) {
    super(new Vector(area.x, area.y));
    this.clouds = (
      [
        ['big', 260, 250],
        ['medium', 930, 235],
        ['big', 1330, 190],
        ['medium', 560, 130],
        ['big', 1180, 40],
        ['medium', 1480, -60],
        ['small', 1290, -150],
        ['small', 120, 180],
      ] as const
    )
      .map(([size, x, y]) => ({
        picture: drawClouds(CLOUDS[size]),
        x,
        y,
        speed: SPEED[size],
      }))
      .filter(({ y, picture }) => y + picture.height > area.y);
    this.sunPicture = sun && drawSun();
    this.ships = ships.map(({ size, x, isGoingLeft = false }) => {
      const picture = drawFarShip(size, isGoingLeft);
      return {
        picture,
        x,
        y: HORIZON + 1 - picture.height,
        speed: isGoingLeft ? -SPEED.ship : SPEED.ship,
      };
    });

    if (isMoving) {
      this.on(TickEvent, ({ currentTime }) => {
        this.start ??= currentTime;
        this.seconds = (currentTime - this.start) / 1000;
      });
    }
  }

  override get width(): number {
    return this.area.width;
  }

  override get height(): number {
    return this.area.height;
  }

  /** Where it is now, on the island. It is out of view when it starts again. */
  private getX({ picture, x, speed }: Traveller): number {
    const start = this.area.x - picture.width;
    const way = this.area.width + picture.width;
    return start + wrap(Math.floor(x - start + speed * this.seconds), way);
  }

  /** Only the clouds, where they are now */
  public drawClouds(context: AnyContext2D): void {
    this.clouds.forEach(cloud => this.drawTraveller(context, cloud));
    const { x, width } = this.area;
    const moved = Math.floor(this.seconds * SPEED.bank) % this.bank.width;
    for (
      let left = x + moved - this.bank.width;
      left < x + width;
      left += this.bank.width
    ) {
      context.drawImage(this.bank.data, left, HORIZON - this.bank.height);
    }
  }

  private drawTraveller(context: AnyContext2D, traveller: Traveller): void {
    const { picture, y } = traveller;
    context.drawImage(picture.data, this.getX(traveller), y);
  }

  override draw(context: AnyContext2D): void {
    const { x, y, width, height } = this.area;
    const bottom = y + height;
    const { position } = this;
    context.save();
    context.translate(position.x - x, position.y - y);
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();

    COLORS.forEach(([start, color], i) => {
      const from = Math.max(start, y);
      const to = Math.min(COLORS[i + 1]?.[0] ?? bottom, bottom);
      context.fillStyle = color;
      context.fillRect(x, from, width, to - from);
    });

    if (this.sun && this.sunPicture) {
      context.drawImage(
        this.sunPicture.data,
        this.sun.x - SUN_RADIUS,
        this.sun.y - SUN_RADIUS
      );
    }
    this.drawClouds(context);
    this.ships.forEach(ship => this.drawTraveller(context, ship));
    context.restore();
  }
}
