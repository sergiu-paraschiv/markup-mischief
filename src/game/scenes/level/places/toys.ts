import { Vector } from '@engine/core';
import {
  AnimatedSprite,
  AnimationRepeat,
  Node2D,
  Sprite,
} from '@engine/elements';
import type { Texture } from '@engine/loaders';
import type { AnyContext2D } from '@engine/utils';
import type { Rect } from '@game/screen';
import { createTexture } from '@gui';
import Chest from '../../menu/island/Chest';
import {
  getAsset,
  ISLAND,
  MERCHANT,
  PIECE,
  SHIP,
  TILE,
  TRAPS,
} from '../../menu/island/pieces';
import { wrap } from '../../menu/island/Sky';
import { createHelm, createShell, createSparkle, Living } from './life';
import { scaled, SCENERY } from './parts';

/*
 * Things to play with. They change nothing for the tags, and all of them are
 * behind the tags. All positions are in tiles, unless something else is said.
 */

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/** Something that can be pressed, or used by who stands next to it */
export class Toy extends Living {
  /**
   * @param reach What can be pressed, in pixels
   * @param base Where one has to stand to use it, in pixels
   */
  constructor(
    public readonly reach: Rect,
    private readonly base = reach,
    children?: Node2D[]
  ) {
    super(children);
  }

  public play(): void {
    // Each one does something else
  }

  public isAt({ x, y }: Vector): boolean {
    return overlap(this.reach, { x, y, width: 1, height: 1 });
  }

  public isNextTo(body: Rect): boolean {
    return overlap(this.base, body);
  }
}

/** An animation of the art pack, played only once */
const playOnce = (asset: string, name: string, x: number, y: number) =>
  new AnimatedSprite(
    { ...getAsset(asset).animations[name], repeat: AnimationRepeat.Once },
    new Vector(Math.round(x), Math.round(y))
  );

// Chest

/** A coin jumps out of the chest and falls back into it */
const COIN = { from: 14, speed: 150, gravity: 460 };

export class ToyChest extends Toy {
  private readonly chest: Chest;
  private readonly sparkle: Node2D | undefined;
  private readonly coin: AnimatedSprite;
  private openedAt: number | undefined;

  /** @param rest Seconds between two sparkles of its gold, if it has any */
  constructor(x: number, y: number, isOpen = false, rest?: number) {
    const feet = scaled(x, y);
    super({ x: feet.x - 20, y: feet.y - 34, width: 40, height: 34 });
    this.chest = new Chest(feet.add(new Vector(1, 0)), isOpen);
    this.addChild(this.chest);
    if (rest !== undefined) {
      this.sparkle = createSparkle(x + 0.04, y - 0.65, rest);
      this.addChild(this.sparkle);
    }
    this.coin = new AnimatedSprite(
      getAsset('Pirate Treasure').animations['Gold Coin']
    );
    this.coin.isVisible = false;
    this.addChild(this.coin);
    this.updateSparkle();
  }

  public get isOpen(): boolean {
    return this.chest.isOpen;
  }

  public override play(): void {
    this.chest.toggle();
    this.openedAt = this.isOpen ? this.seconds : undefined;
    this.updateSparkle();
    this.live();
  }

  private updateSparkle(): void {
    if (this.sparkle) this.sparkle.isVisible = this.isOpen;
  }

  protected override live(): void {
    // The lid needs a moment
    const time = this.seconds - (this.openedAt ?? this.seconds) - 0.2;
    const height = COIN.speed * time - (COIN.gravity * time * time) / 2;
    this.coin.isVisible = time > 0 && height > 0;
    if (!this.coin.isVisible) return;
    const { x, y, width } = this.reach;
    this.coin.position = new Vector(
      x + width / 2 - 32,
      Math.round(y + this.reach.height - COIN.from - height) - 32
    );
  }
}

// Flag

/** In the picture of the flag, in pixels */
const CLOTH = { x: 25, y: 12, width: 39, height: 36 };
const POLE = 22;
/** Down, it hangs limp on the pole, right above the crow's nest */
const LIMP = { y: 27, width: 13 };
/** To take it down or up */
const FLAG_SECONDS = 0.7;
const FLAG_FRAME_SECONDS = 0.125;

export class ToyFlag extends Toy {
  private readonly frames: Texture[];
  private isUp = true;
  /** From 0, down, to 1, up */
  private raised = 1;
  private lastSeconds = 0;

  /**
   * @param at The upper left corner of its picture, in pixels
   * @param ground Where one stands next to it
   */
  constructor(
    private readonly at: Vector,
    ground: number
  ) {
    const { frames } = getAsset(`${ISLAND} Flag`).animations['Flag'];
    const [{ texture }] = frames;
    const pole = createTexture(texture.width, texture.height, context => {
      context.drawImage(texture.data, 0, 0);
      const { x, y, width, height } = CLOTH;
      context.clearRect(x, y, width, height);
    });
    const center = at.x + POLE;
    super(
      { x: center - 6, y: at.y + 14, width: 42, height: 46 },
      { x: center - 14, y: ground * TILE - TILE, width: 28, height: TILE },
      [new Sprite(pole, at)]
    );
    this.frames = frames.map(frame => frame.texture);
    this.addChild(new Cloth(this));
  }

  public override play(): void {
    this.isUp = !this.isUp;
  }

  protected override live(): void {
    const change = (this.seconds - this.lastSeconds) / FLAG_SECONDS;
    this.lastSeconds = this.seconds;
    this.raised = this.isUp
      ? Math.min(this.raised + change, 1)
      : Math.max(this.raised - change, 0);
  }

  public drawCloth(context: AnyContext2D): void {
    const { x, y, width, height } = CLOTH;
    const between = (down: number, up: number) =>
      Math.round(down + (up - down) * this.raised);
    // There is no wind down there
    const time = this.raised > 0 ? this.seconds / FLAG_FRAME_SECONDS : 0;
    const { data } = this.frames[Math.floor(time) % this.frames.length];
    context.drawImage(
      data,
      x,
      y,
      width,
      height,
      this.at.x + x,
      this.at.y + between(LIMP.y, y),
      between(LIMP.width, width),
      height
    );
  }
}

/** Above the pole */
class Cloth extends Node2D {
  constructor(private readonly flag: ToyFlag) {
    super();
  }

  override draw(context: AnyContext2D): void {
    this.flag.drawCloth(context);
  }
}

// Cannon

/** Where things are in pictures of the traps, in pixels */
const MUZZLE = { x: 48, y: 48 };
/** The cannon is on the right of the middle of its picture */
const CANNON_WIDTH = 30;
/** Until the ball comes out, and until it can fire again */
const FUSE_SECONDS = 0.33;
const RELOAD_SECONDS = 1.1;

export interface Shot {
  /** Pixels per second. Up is negative. */
  speed: Vector;
  gravity: number;
  /** Where it ends */
  end: { x: number } | { y: number };
  effect?: 'explosion' | 'splash';
}

const EFFECTS = {
  explosion: { asset: TRAPS, name: 'Ball Explosion', y: 48 },
  splash: { asset: MERCHANT, name: 'Water Splash 1', y: 62 },
};
const EFFECT_SECONDS = 1;

export class ToyCannon extends Toy {
  private cannon: AnimatedSprite;
  private readonly ball: Sprite;
  private effect: AnimatedSprite | undefined;
  private readonly corner: Vector;
  private firedAt: number | undefined;
  private endedAt: number | undefined;

  /**
   * @param x Its left side
   * @param shot Without one, there is only smoke
   */
  constructor(
    x: number,
    ground: number,
    private readonly shot?: Shot
  ) {
    const left = Math.round(x * TILE);
    const y = Math.round(ground * TILE);
    super({ x: left - 6, y: y - 30, width: CANNON_WIDTH + 12, height: 30 });
    this.corner = new Vector(left - PIECE.center, y - PIECE.feet);
    this.ball = new Sprite(
      getAsset(TRAPS).animations['Ball'].frames[0].texture
    );
    this.ball.isVisible = false;
    this.addChild(this.ball);
    this.cannon = this.show('Idle');
  }

  private get pointsRight(): boolean {
    return !!this.shot && this.shot.speed.x > 0;
  }

  private show(name: 'Idle' | 'Fire'): AnimatedSprite {
    const { x, y } = this.corner;
    // Turned around, it would stand on the other side of the middle
    const shift = this.pointsRight ? CANNON_WIDTH : 0;
    const cannon = playOnce(TRAPS, name, x + shift, y);
    cannon.flipH = this.pointsRight;
    this.addChild(cannon);
    return cannon;
  }

  public get isLoaded(): boolean {
    return this.firedAt === undefined;
  }

  public override play(): void {
    if (!this.isLoaded) return;
    this.firedAt = this.seconds;
    this.endedAt = undefined;
    this.cannon.remove();
    this.cannon = this.show('Fire');
  }

  protected override live(): void {
    if (this.firedAt === undefined) return;
    const time = this.seconds - this.firedAt;
    const isGone = this.shot ? this.moveBall(this.shot, time) : true;
    if (isGone && time >= RELOAD_SECONDS) {
      this.effect?.remove();
      this.effect = undefined;
      this.firedAt = undefined;
    }
  }

  /** @returns Whether nothing of it can be seen any more */
  private moveBall({ speed, gravity, end, effect }: Shot, time: number) {
    if (this.endedAt !== undefined) {
      return this.seconds - this.endedAt >= EFFECT_SECONDS;
    }
    const flight = time - FUSE_SECONDS;
    this.ball.isVisible = flight >= 0;
    if (flight < 0) return false;

    const muzzle = this.corner.add(
      new Vector(MUZZLE.x + (this.pointsRight ? CANNON_WIDTH : 0), MUZZLE.y)
    );
    let x = muzzle.x + speed.x * flight;
    let y = muzzle.y + speed.y * flight + (gravity * flight * flight) / 2;
    let hasEnded: boolean;
    if ('x' in end) {
      const wall = end.x * TILE;
      hasEnded = speed.x > 0 ? x >= wall : x <= wall;
      if (hasEnded) x = wall;
    } else {
      const surface = end.y * TILE;
      hasEnded = y >= surface;
      if (hasEnded) y = surface;
    }
    const isAway = x < SCENERY.left * TILE || x > SCENERY.right * TILE;
    this.ball.position = new Vector(
      Math.round(x) - MUZZLE.x,
      Math.round(y) - MUZZLE.y
    );
    if (hasEnded || isAway) {
      this.ball.isVisible = false;
      this.endedAt = this.seconds;
      if (effect && !isAway) {
        const { asset, name, y: middle } = EFFECTS[effect];
        this.effect = playOnce(asset, name, x - MUZZLE.x, y - middle);
        this.addChild(this.effect);
      }
    }
    return false;
  }
}

// Shell

/** Where the pearl is in pictures of the open shell, in pixels */
const PEARL = { x: 55, y: 47 };
/** The pearl jumps out of the shell, which shuts when it is back */
const TOSS = { start: 0.25, end: 1.15, gravity: 420 };

/** The same picture without the pearl, which is the only grey thing in it */
function withoutPearl({ data, width, height }: Texture): Texture {
  return createTexture(width, height, context => {
    context.drawImage(data, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    const rgba = pixels.data;
    for (let i = 0; i < rgba.length; i += 4) {
      const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
      if (r > 120 && Math.max(r, g, b) - Math.min(r, g, b) < 24) {
        // The dark inside of the shell
        [rgba[i], rgba[i + 1], rgba[i + 2]] = [51, 50, 61];
      }
    }
    context.putImageData(pixels, 0, 0);
  });
}

export class ToyShell extends Toy {
  private shell: AnimatedSprite;
  private readonly pearl: Sprite;
  private openedAt: number | undefined;

  /** @param rest Seconds until it opens by itself, to have a look */
  constructor(
    private readonly x: number,
    private readonly y: number,
    private readonly rest?: number
  ) {
    const feet = scaled(x, y);
    super({ x: feet.x - 22, y: feet.y - 28, width: 44, height: 28 });
    this.shell = createShell(x, y, rest);
    this.pearl = new Sprite(
      getAsset(TRAPS).animations['Pearl'].frames[0].texture
    );
    this.pearl.isVisible = false;
    this.addChild(this.shell);
    this.addChild(this.pearl);
  }

  public get isShut(): boolean {
    return this.openedAt === undefined;
  }

  public override play(): void {
    if (!this.isShut) return;
    this.openedAt = this.seconds;
    this.replaceShell(this.createToss());
  }

  private replaceShell(shell: AnimatedSprite): void {
    this.shell.remove();
    this.shell = shell;
    this.addChild(shell);
    // The pearl is in front of it
    this.pearl.remove();
    this.addChild(this.pearl);
  }

  private createToss(): AnimatedSprite {
    const { animations } = getAsset(TRAPS);
    const opening = animations['Open '].frames.slice(1);
    const biting = animations['Bite'].frames.slice(3);
    const each = 100;
    const open = opening.map(({ texture }, i) => ({
      // It has the pearl until it throws it
      texture: i * each < TOSS.start * 1000 ? texture : withoutPearl(texture),
      duration: each,
    }));
    open[open.length - 1].duration = TOSS.end * 1000 - (open.length - 1) * each;
    const frames = [
      ...open,
      ...biting.map(({ texture }) => ({ texture, duration: each })),
    ];
    return new AnimatedSprite(
      {
        ...animations['Bite'],
        frames,
        duration: frames.reduce((sum, { duration }) => sum + duration, 0),
        repeat: AnimationRepeat.Once,
      },
      this.shell.ownPosition
    );
  }

  protected override live(): void {
    if (this.openedAt === undefined) return;
    const time = this.seconds - this.openedAt;
    this.pearl.isVisible = time >= TOSS.start && time < TOSS.end;
    if (this.pearl.isVisible) {
      const [up, down] = [time - TOSS.start, TOSS.end - time];
      const { x, y } = this.shell.ownPosition;
      this.pearl.position = new Vector(
        x + PEARL.x - PIECE.center,
        Math.round(y + PEARL.y - (TOSS.gravity * up * down) / 2) - 48
      );
    } else if (time > TOSS.end + 0.3) {
      this.openedAt = undefined;
      this.replaceShell(createShell(this.x, this.y, this.rest));
    }
  }
}

// Helm

/** To turn it from one side to the other */
const HELM_SECONDS = 1.8;
/** In pictures of the wheel, of which four are one spoke */
const HELM_TURNS = 40;

export class ToyHelm extends Toy {
  private helm: AnimatedSprite | undefined;
  private readonly frames: Texture[];
  /** From 0 to 1, where it is and where it goes to */
  private course = 0;
  private target = 0;
  private start = { seconds: 0, course: 0 };

  /** @param onTurn Gets where it is, from 0 to 1 */
  constructor(
    private readonly x: number,
    private readonly y: number,
    private readonly onTurn: (course: number) => void
  ) {
    const feet = scaled(x, y);
    super({ x: feet.x - 20, y: feet.y - 36, width: 40, height: 36 });
    this.frames = getAsset(`${ISLAND} Ship Helm`).animations['Turn'].frames.map(
      ({ texture }) => texture
    );
    this.rest();
  }

  public get isTurning(): boolean {
    return !this.helm;
  }

  /** Another time, it turns back */
  public override play(): void {
    this.target = 1 - this.target;
    this.start = { seconds: this.seconds, course: this.course };
    this.helm?.remove();
    this.helm = undefined;
  }

  private rest(): void {
    this.helm = createHelm(this.x, this.y);
    this.addChild(this.helm);
  }

  protected override live(): void {
    if (!this.isTurning) return;
    const { seconds, course } = this.start;
    const left = Math.max(1 - (this.seconds - seconds) / HELM_SECONDS, 0);
    // Slower and slower
    this.course = this.target + (course - this.target) * left * left;
    this.onTurn(this.course);
    if (left === 0) this.rest();
  }

  override draw(context: AnyContext2D): void {
    if (!this.isTurning) return;
    const frame = Math.round(this.course * HELM_TURNS) % this.frames.length;
    const { x, y } = scaled(this.x, this.y);
    context.drawImage(
      this.frames[frame].data,
      Math.round(x) - 32,
      Math.round(y) - 49
    );
  }
}

// Door

/** The middle of what one sees of the dark room, from the middle of the door */
const EYES = { x: 6, y: -16 };
const LOOKS = [0, -1, -1, 0, 1, 0, 1, 1];

export class ToyDoor extends Toy {
  private door: AnimatedSprite;
  /** Keeps the door behind the eyes */
  private readonly frame = new Node2D();
  private openedAt: number | undefined;

  /** @param x Its middle */
  constructor(
    x: number,
    private readonly y: number
  ) {
    const feet = scaled(x, y);
    super(
      { x: feet.x - 20, y: feet.y - 49, width: 41, height: 49 },
      { x: feet.x - 16, y: feet.y - TILE, width: 32, height: TILE }
    );
    this.door = this.show('Openning');
    this.door.stop();
    this.addChild(this.frame);
    this.addChild(new Eyes(this));
  }

  public get isOpen(): boolean {
    return this.openedAt !== undefined;
  }

  public override play(): void {
    this.openedAt = this.isOpen ? undefined : this.seconds;
    this.door.remove();
    this.door = this.show(this.isOpen ? 'Openning' : 'Closing');
  }

  private show(name: 'Openning' | 'Closing'): AnimatedSprite {
    const { x, y, height } = this.reach;
    const door = playOnce(
      SHIP,
      name,
      x + 20 - PIECE.center,
      y + height - PIECE.feet
    );
    this.frame.addChild(door);
    return door;
  }

  /** Somebody is in there */
  public drawEyes(context: AnyContext2D): void {
    if (this.openedAt === undefined) return;
    const time = this.seconds - this.openedAt - 0.9;
    // Now and then, they blink
    if (time < 0 || wrap(time, 2.7) > 2.55) return;
    const x = Math.round(this.reach.x) + 20 + EYES.x;
    const y = Math.round(this.y * TILE) + EYES.y;
    const look = LOOKS[Math.floor(time / 0.9) % LOOKS.length];
    for (const left of [x - 5, x + 2]) {
      context.fillStyle = '#fffbe8';
      context.fillRect(left, y, 3, 4);
      context.fillStyle = '#33323d';
      context.fillRect(left + 1 + look, y + 1, 1, 2);
    }
  }
}

class Eyes extends Node2D {
  constructor(private readonly door: ToyDoor) {
    super();
  }

  override draw(context: AnyContext2D): void {
    this.door.drawEyes(context);
  }
}
