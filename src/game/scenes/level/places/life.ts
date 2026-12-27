import { Vector } from '@engine/core';
import {
  AnimatedSprite,
  Node2D,
  Sprite,
  type Animation,
  type AnimationFrame,
} from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { TickEvent } from '@engine/renderer';
import type { AnyContext2D } from '@engine/utils';
import { createTexture } from '@gui';
import {
  animation,
  getAsset,
  ISLAND,
  MERCHANT,
  SHIP,
  TILE,
  TRAPS,
} from '../../menu/island/pieces';
import { HORIZON, wrap } from '../../menu/island/Sky';
import { SCENERY } from './parts';

/*
 * What moves in a level without a reason, so that the place is alive. All of it
 * is behind the tags, small and slow or rare: it must not distract anybody who
 * is thinking. All positions are in tiles, unless something else is said.
 */

const LEFT = SCENERY.left * TILE;
const WIDTH = (SCENERY.right - SCENERY.left) * TILE;

/** Something that knows how long it has been there */
export abstract class Living extends Node2D {
  protected seconds = 0;

  constructor(children?: Node2D[]) {
    super(undefined, children);
    let start: number | undefined;
    this.on(TickEvent, ({ currentTime }) => {
      start ??= currentTime;
      this.seconds = (currentTime - start) / 1000;
      this.live();
    });
  }

  /** Only for what has to change something. The rest just draws itself. */
  protected live(): void {
    // Nothing by default
  }
}

/** Spreads things without a pattern one can see. From 0 to 1. */
const spread = (i: number, seed = 0) => wrap(i * 0.618 + seed * 0.37, 1);

// On the sea

/** Light on the far water that stands still, one long strip of it */
function createStreak(): Texture {
  const tiles = getAsset(ISLAND).tilemaps['Clouds'];
  const ids = [49, 50, 0, 51, 52, 53, 54, 55, 56, 57];
  return createTexture(ids.length * TILE, TILE, context =>
    ids.forEach((id, i) => {
      const tile = id && tiles.get(id);
      if (tile) context.drawImage(tile.data, i * TILE, 0);
    })
  );
}

/** Goes along to the left, and starts again on the right */
export class Passing extends Living {
  /** Pixels it is further on its way than by itself */
  public ahead = 0;
  private readonly starts: number[];

  constructor(
    private readonly parts: Node2D[],
    /** Pixels per second */
    private readonly speed: number
  ) {
    super(parts);
    this.starts = parts.map(part => part.ownPosition.x);
  }

  protected override live(): void {
    // Everything is out of view before it starts again
    const way = WIDTH + 10 * TILE;
    const start = LEFT - 10 * TILE;
    this.parts.forEach((part, i) => {
      const x = this.starts[i] - start - this.speed * this.seconds - this.ahead;
      part.position = new Vector(start + wrap(x, way), part.ownPosition.y);
    });
  }
}

/** What shines on the far water */
function createLights(): Node2D[] {
  const streak = createStreak();
  const parts: Node2D[] = [-600, -190, 70, 420, 880, 1250].map(
    x => new Sprite(streak, new Vector(x, HORIZON + 4))
  );
  for (const [size, x, y] of [
    ['Medium', -520, 40],
    ['Big', -330, 62],
    ['Small', -160, 36],
    ['Medium', 60, 58],
    ['Small', 190, 78],
    ['Big', 300, 34],
    ['Medium', 470, 70],
    ['Small', 590, 46],
    ['Big', 700, 84],
    ['Medium', 860, 38],
    ['Small', 1010, 64],
    ['Big', 1140, 44],
    ['Medium', 1270, 74],
  ] as const) {
    parts.push(animation(`${ISLAND} Water Reflect`, size, x, HORIZON + y));
  }
  return parts;
}

/**
 * What shines on the far water
 *
 * @param speed Of a ship that looks at it, in pixels per second
 */
export const createGlitter = (speed = 0): Node2D[] =>
  speed ? [createPassingGlitter(speed)] : createLights();
export const createPassingGlitter = (speed: number) =>
  new Passing(createLights(), speed);

/** Light in the near water. `y` is its surface. */
export const createShimmer = (y: number, ...xs: number[]) =>
  xs.map((x, i) =>
    animation(
      MERCHANT,
      i % 2 ? 'Reflexes 2' : 'Reflexes 1',
      Math.round(x * TILE),
      Math.round(y * TILE) - 44,
      i % 2 ? 0.2 : 0.15
    )
  );

// In the sky

const GULL = {
  up: ['dd.....dd', '..d...d..', '...ddd...', '....d....'],
  flat: ['.........', '.ddd.ddd.', 'd...d...d', '.........'],
  down: ['.........', '...ddd...', '.dd.d.dd.', 'd.......d'],
};
/** One of the colours of the far ships */
const GULL_COLOR = '#6f586a';
/** Where the others of a flock are, behind the first one, in pixels */
const FLOCK = [
  [0, 0],
  [17, 6],
  [13, -9],
] as const;
interface Flight {
  x: number;
  y: number;
  /** Pixels per second, to the left if negative */
  speed: number;
  /** How many fly together */
  count: number;
}

const drawGull = (rows: string[]) =>
  createTexture(rows[0].length, rows.length, context => {
    context.fillStyle = GULL_COLOR;
    rows.forEach((row, y) =>
      [...row].forEach((color, x) => {
        if (color !== '.') context.fillRect(x, y, 1, 1);
      })
    );
  });

class Gulls extends Living {
  private readonly up = drawGull(GULL.up);
  private readonly flat = drawGull(GULL.flat);
  private readonly down = drawGull(GULL.down);

  constructor(private readonly flights: Flight[]) {
    super();
  }

  /** Mostly they glide. Now and then they flap their wings. */
  private getPicture(seconds: number): Texture {
    const time = wrap(seconds, 5);
    if (time > 1.8) return this.flat;
    const step = Math.floor(time / 0.15) % 4;
    return step === 1 ? this.up : step === 3 ? this.down : this.flat;
  }

  override draw(context: AnyContext2D): void {
    for (const { x, y, speed, count } of this.flights) {
      const at = wrap(x * TILE - LEFT + speed * this.seconds, WIDTH) + LEFT;
      for (const [i, [behind, below]] of FLOCK.slice(0, count).entries()) {
        const seconds = this.seconds + x + i * 1.7;
        const glide = Math.sin(seconds * 0.8) * 3;
        context.drawImage(
          this.getPicture(seconds).data,
          Math.floor(at - Math.sign(speed) * behind),
          Math.round(y * TILE + below + glide)
        );
      }
    }
  }
}

/** @param y How high the highest ones fly */
export const createGulls = (y: number): Node2D =>
  new Gulls([
    { x: 6, y: y + 0.3, speed: 13, count: 2 },
    { x: 24, y: y + 1.5, speed: -10, count: 1 },
    { x: -12, y, speed: 16, count: 3 },
  ]);

// In the air

interface Speck {
  color: string;
  /** In pixels */
  size: number;
  /** How far up each goes in its life, in pixels */
  rise: number;
  /** In seconds */
  life: number;
  /** Around each, faintly, in pixels */
  glow?: number;
}

/** Small lights that appear, wander about a bit, and are gone again */
class Specks extends Living {
  constructor(
    private readonly places: Vector[],
    private readonly speck: Speck
  ) {
    super();
  }

  override draw(context: AnyContext2D): void {
    const { color, size, rise, life, glow } = this.speck;
    context.fillStyle = color;
    this.places.forEach(({ x, y }, i) => {
      const age = wrap(this.seconds / life + spread(i, 1), 1);
      const wander = Math.sin(this.seconds * 0.7 + i * 2) * 5;
      const light = Math.sin(age * Math.PI);
      const left = Math.round(x + wander);
      const top = Math.round(y - age * rise);
      if (glow) {
        context.globalAlpha = light * 0.25;
        const all = size + 2 * glow;
        context.fillRect(left - glow, top - glow, all, all);
      }
      context.globalAlpha = light;
      context.fillRect(left, top, size, size);
    });
    context.globalAlpha = 1;
  }
}

/** Dust in the light of a porthole, which falls down to the left */
export function createDust(x: number, y: number): Node2D {
  const places = Array.from({ length: 11 }, (_, i) => {
    const down = 14 + spread(i) * 44;
    const aside = (spread(i, 3) - 0.5) * down * 0.6;
    return new Vector(x * TILE - down + aside, y * TILE - 14 + down + aside);
  });
  return new Specks(places, { color: '#fffbe8', size: 1, rise: 8, life: 7 });
}

/** Fireflies over the ground */
export function createFireflies(
  left: number,
  right: number,
  ground: number
): Node2D {
  const count = Math.round((right - left) / 0.8);
  const places = Array.from(
    { length: count },
    (_, i) =>
      new Vector(
        (left + ((i + spread(i, 2)) / count) * (right - left)) * TILE,
        (ground - 0.4 - spread(i) * 3) * TILE
      )
  );
  return new Specks(places, {
    color: '#ffe27a',
    size: 2,
    rise: 14,
    life: 5,
    glow: 1,
  });
}

const DRIP = { gravity: 500, color: '#a9c6e8' };

/** Water that drips from the ceiling of a cave */
class Drip extends Living {
  constructor(
    private readonly x: number,
    private readonly from: number,
    private readonly to: number,
    /** Seconds between two drops */
    private readonly every: number
  ) {
    super();
  }

  override draw(context: AnyContext2D): void {
    const [x, from, to] = [this.x, this.from, this.to].map(value =>
      Math.round(value * TILE)
    );
    const time = wrap(this.seconds + this.every * 0.6, this.every);
    const falling = Math.sqrt((2 * (to - from)) / DRIP.gravity);
    context.fillStyle = DRIP.color;
    if (time < falling) {
      const y = Math.floor(from + (DRIP.gravity * time * time) / 2);
      context.fillRect(x, y, 1, 3);
    } else if (time < falling + 0.3) {
      // It hits the ground
      const spray = 1 + Math.floor((time - falling) / 0.1);
      const height = spray === 2 ? 3 : 2;
      context.fillRect(x - spray, to - height, 1, 1);
      context.fillRect(x + spray, to - height, 1, 1);
    } else if (time > this.every - 1.5) {
      // The next one gets bigger
      context.fillRect(x, from, 1, time > this.every - 0.7 ? 2 : 1);
    }
  }
}
/** @param from The ceiling */
export const createDrip = (x: number, from: number, to: number, every = 6) =>
  new Drip(x, from, to, every);

// Things that do something now and then

/** Rests on the first of the frames, then plays them all */
function sometimes(
  [first, ...frames]: AnimationFrame[],
  rest: number,
  at: Vector
): AnimatedSprite {
  const all = [{ ...first, duration: rest * 1000 }, ...frames];
  const played: Animation = {
    ...getAsset(TRAPS).animations['Idle'],
    duration: all.reduce((sum, { duration }) => sum + duration, 0),
    frames: all,
  };
  return new AnimatedSprite(played, at);
}

/** In the middle of a picture of a piece, see `piece()` */
const placePiece = (x: number, y: number) =>
  new Vector(Math.round(x * TILE) - 48, Math.round(y * TILE) - 64);

/** It opens to have a look, and shuts */
export function createShell(x: number, y: number, rest = 9): AnimatedSprite {
  const { animations } = getAsset(TRAPS);
  const frames = ['Idle 2', 'Open ', 'Bite'].flatMap(
    name => animations[name].frames
  );
  return sometimes(frames, rest, placePiece(x, y));
}

/** Nobody has to hold it. `y` is what it stands on. */
export function createHelm(x: number, y: number): AnimatedSprite {
  const { animations } = getAsset(`${ISLAND} Ship Helm`);
  const [still] = animations['Idle'].frames;
  const turn = animations['Turn'].frames;
  const back = [...turn].reverse();
  return sometimes(
    [still, ...turn, ...turn, still, still, ...back, ...back],
    6,
    new Vector(Math.round(x * TILE) - 32, Math.round(y * TILE) - 49)
  );
}

/** A small star, of which each line is this long on both sides */
const drawStar = (length: number) =>
  createTexture(7, 7, context => {
    context.fillStyle = '#fffbe8';
    if (length < 0) return;
    context.fillRect(3 - length, 3, 2 * length + 1, 1);
    context.fillRect(3, 3 - length, 1, 2 * length + 1);
  });

/** Gold that sparkles for a moment, exactly there */
export function createSparkle(
  x: number,
  y: number,
  rest: number
): AnimatedSprite {
  const frames = [-1, 0, 1, 2, 3, 2, 1, 0].map(length => ({
    texture: drawStar(length),
    duration: 90,
  }));
  return sometimes(
    frames,
    rest,
    new Vector(Math.round(x * TILE) - 3, Math.round(y * TILE) - 3)
  );
}

/** They hang from the ceiling and swing with the ship */
export const createSwingingChains = (
  ceiling: number,
  ...chains: (readonly [x: number, size: 'Big' | 'Small'])[]
) =>
  chains.map(([x, size]) =>
    animation(
      SHIP,
      size,
      Math.round(x * TILE) - 48,
      ceiling * TILE - (size === 'Big' ? 20 : 32),
      0.6
    )
  );
