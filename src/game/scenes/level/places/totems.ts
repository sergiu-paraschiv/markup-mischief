import type { AnyContext2D } from '@engine/utils';
import type { Texture } from '@engine/loaders';
import { createTexture } from '@gui';
import { getAsset, PIECE, TILE, TRAPS } from '../../menu/island/pieces';
import { wrap } from '../../menu/island/Sky';
import { scaled } from './parts';
import { Toy } from './toys';

/*
 * The heads of the totems in the temple. Like all toys, they change nothing for
 * the tags. All positions are in tiles, unless something else is said.
 */

/**
 * Only these are good for a calm place. "Head 1" to "Head 3" have everything,
 * also how the heads are hit and fall to pieces.
 */
const ANIMATIONS = {
  eagle: ['Idle 1', 'Attack 1'],
  face: ['Idle 1 2', 'Attack 1 2'],
  tube: ['Idle 1 3', 'Attack 1 3'],
} as const;

/** Of each head, in this order */
enum Look {
  Idle,
  /** The next three get ready, with closed eyes */
  Shut,
  Ready,
  StillReady,
  Open,
  StillOpen,
  Closing,
}

/** They blink now and then, in seconds */
const BLINK = { every: 6.3, time: 0.15 };

function mirror({ data, width, height }: Texture): Texture {
  return createTexture(width, height, context => {
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(data, 0, 0);
  });
}

abstract class ToyHead extends Toy {
  private readonly looks: Texture[];
  /** The upper left corner of its picture, in pixels */
  protected readonly corner: { x: number; y: number };

  /**
   * @param x Its middle
   * @param width Of what can be pressed, in pixels
   * @param ground Where one stands next to it
   */
  constructor(
    kind: keyof typeof ANIMATIONS,
    x: number,
    y: number,
    width: number,
    ground = y,
    looksRight = false
  ) {
    const feet = scaled(x, y);
    super(
      { x: feet.x - width / 2, y: feet.y - 34, width, height: 34 },
      { x: feet.x - 36, y: (ground - 1) * TILE, width: 72, height: TILE }
    );
    this.corner = {
      x: Math.round(feet.x) - PIECE.center,
      y: Math.round(feet.y) - PIECE.feet,
    };
    const { animations } = getAsset(TRAPS);
    this.looks = ANIMATIONS[kind]
      .flatMap(name => animations[name].frames)
      .map(({ texture }) => (looksRight ? mirror(texture) : texture));
  }

  /** What it looks like now, unless it does nothing */
  protected abstract get look(): Look | undefined;

  /** Pixels above where it stands */
  protected getLift(): number {
    return 0;
  }

  override draw(context: AnyContext2D): void {
    const { x, y } = this.corner;
    const isBlinking =
      wrap(this.seconds + BLINK.every / 2, BLINK.every) < BLINK.time;
    const look = this.look ?? (isBlinking ? Look.Ready : Look.Idle);
    context.drawImage(this.looks[look].data, x, y - this.getLift());
  }
}

// Eagle

/** It crouches, flies up, comes down again, and crouches. In seconds. */
const FLIGHT = { start: 0.2, end: 2, land: 2.15, height: 30, flap: 0.12 };

export class ToyEagle extends ToyHead {
  private leftAt: number | undefined;

  /** @param ground Below its pole, where one can reach it from */
  constructor(x: number, y: number, ground: number) {
    super('eagle', x, y, 60, ground);
  }

  public get isHome(): boolean {
    return this.leftAt === undefined;
  }

  public override play(): void {
    if (this.isHome) this.leftAt = this.seconds;
  }

  protected override live(): void {
    if (this.time >= FLIGHT.land) this.leftAt = undefined;
  }

  private get time(): number {
    return this.seconds - (this.leftAt ?? this.seconds);
  }

  private get isFlying(): boolean {
    return this.time >= FLIGHT.start && this.time < FLIGHT.end;
  }

  private get flaps(): number {
    return Math.floor((this.time - FLIGHT.start) / FLIGHT.flap);
  }

  protected override get look(): Look | undefined {
    if (this.isHome) return undefined;
    // The wings are up in one of them, and down in the other
    return this.isFlying && this.flaps % 2 ? Look.Open : Look.Ready;
  }

  protected override getLift(): number {
    if (!this.isFlying) return 0;
    const way = (this.time - FLIGHT.start) / (FLIGHT.end - FLIGHT.start);
    // Wings that go down push it up
    const push = this.flaps % 2 ? 0 : 2;
    return Math.round(FLIGHT.height * Math.sin(way * Math.PI)) + push;
  }
}

// Face

/** The middle of the open mouth, in pictures of the face that looks right */
const MOUTH = { x: 53, y: 57 };
/** It breathes in, then out, and then it can do it again. In seconds. */
const BREATH = { start: 0.3, end: 1.2, shut: 1.35 };
const SWARM = { count: 12, life: 2.6, color: '#ffe27a' };
const CHEW = { seconds: 0.9, each: 0.13 };

export class ToyFace extends ToyHead {
  /** When it started to breathe. All of them still have fireflies in the air. */
  private breaths: number[] = [];
  private gapesUntil = 0;
  private swallowedAt: number | undefined;

  constructor(x: number, y: number) {
    super('face', x, y, 40, y, true);
  }

  public get isBreathing(): boolean {
    return this.breath < BREATH.shut;
  }

  /** Seconds since it started the last time */
  private get breath(): number {
    if (!this.breaths.length) return Infinity;
    return this.seconds - this.breaths[this.breaths.length - 1];
  }

  /** Where something ends that flies into its mouth, in pixels */
  public get mouth(): { x: number; y: number } {
    return { x: this.corner.x + MOUTH.x, y: this.corner.y + MOUTH.y };
  }

  public override play(): void {
    if (!this.isBreathing) this.breaths.push(this.seconds);
  }

  /** Something comes */
  public gape(): void {
    this.gapesUntil = this.seconds + 0.1;
  }

  public swallow(): void {
    this.gapesUntil = 0;
    this.swallowedAt = this.seconds;
  }

  protected override live(): void {
    this.breaths = this.breaths.filter(
      start => this.seconds - start < BREATH.end + SWARM.life
    );
  }

  protected override get look(): Look | undefined {
    if (this.seconds < this.gapesUntil) return Look.Open;
    if (this.isBreathing) {
      const time = this.breath;
      if (time < BREATH.start) return Look.Ready;
      if (time >= BREATH.end) return Look.Closing;
      return Math.floor(time * 10) % 2 ? Look.StillOpen : Look.Open;
    }
    const chewed = this.seconds - (this.swallowedAt ?? -Infinity);
    if (chewed >= CHEW.seconds) return undefined;
    return Math.floor(chewed / CHEW.each) % 2 ? Look.Idle : Look.Ready;
  }

  override draw(context: AnyContext2D): void {
    super.draw(context);
    context.fillStyle = SWARM.color;
    this.breaths.forEach(start => this.drawSwarm(context, start));
    context.globalAlpha = 1;
  }

  /** Fireflies, which are fast at first, and then get lost in the air */
  private drawSwarm(context: AnyContext2D, start: number): void {
    const { x, y } = this.mouth;
    const between = (BREATH.end - BREATH.start) / SWARM.count;
    for (let i = 0; i < SWARM.count; i += 1) {
      const time = this.seconds - start - BREATH.start - i * between;
      const age = time / SWARM.life;
      if (age < 0 || age >= 1) continue;
      const way = 1 - (1 - age) * (1 - age);
      const far = 45 + wrap(i * 0.618, 1) * 95;
      const high = -4 + wrap(i * 0.382 + 0.2, 1) * 40;
      const wander = Math.sin(time * 4 + i * 2) * 5 * way;
      const left = Math.round(x + far * way);
      const top = Math.round(y - high * way + wander);
      const light = Math.min(1, (1 - age) * 2);
      context.globalAlpha = light * 0.25;
      context.fillRect(left - 1, top - 1, 4, 4);
      context.globalAlpha = light;
      context.fillRect(left, top, 2, 2);
    }
  }
}

// Tube

/** The end of the tube when it shoots, and the peg, in their pictures */
const TUBE = { x: 33, y: 58 };
const PEG = { x: 48, y: 51 };
/** In seconds, and pixels per second */
const SHOT = { start: 0.3, end: 0.65, speed: 340 };
const TUBE_LOOKS = [Look.Shut, Look.Ready, Look.StillReady, Look.Open];

export class ToyTube extends ToyHead {
  private readonly peg: Texture;
  private firedAt: number | undefined;

  /** @param target Has to be on its left, and as high */
  constructor(
    x: number,
    y: number,
    private readonly target: ToyFace
  ) {
    super('tube', x, y, 40);
    this.peg = getAsset(TRAPS).animations['Spike'].frames[0].texture;
  }

  public get isLoaded(): boolean {
    return this.firedAt === undefined;
  }

  public override play(): void {
    if (this.isLoaded) this.firedAt = this.seconds;
  }

  private get time(): number {
    return this.seconds - (this.firedAt ?? this.seconds);
  }

  /** Where the peg is, in pixels */
  private get pegX(): number {
    const flight = this.time - SHOT.start;
    return Math.round(this.corner.x + TUBE.x - SHOT.speed * flight);
  }

  protected override live(): void {
    if (this.isLoaded) return;
    const left = (this.pegX - this.target.mouth.x) / SHOT.speed;
    if (left <= 0) {
      this.firedAt = undefined;
      this.target.swallow();
    } else if (left < 0.3) {
      this.target.gape();
    }
  }

  protected override get look(): Look | undefined {
    if (this.isLoaded || this.time >= SHOT.end) return undefined;
    if (this.time >= SHOT.end - 0.1) return Look.Closing;
    const step = Math.floor(this.time * 10);
    return TUBE_LOOKS[step] ?? Look.StillOpen;
  }

  override draw(context: AnyContext2D): void {
    // The peg comes out of it, so it is behind it
    if (!this.isLoaded && this.time >= SHOT.start) {
      const y = this.corner.y + TUBE.y - PEG.y;
      context.drawImage(this.peg.data, this.pegX - PEG.x, y);
    }
    super.draw(context);
  }
}
