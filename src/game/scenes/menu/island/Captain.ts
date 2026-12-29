import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import { TickEvent } from '@engine/renderer';
import {
  findRoute,
  HEIGHTS,
  limitDuration,
  type Spot,
  type Step,
} from './route';

/** Where he waits, and where he looks then */
export interface WaitingPlace extends Spot {
  isLookingLeft: boolean;
}

type Stance = Step['stance'] | 'Idle';

/** Nobody waits for him, but he should not be on his way for long */
export const LONGEST_WALK_MS = 1100;
const JUMP_HEIGHT = 34;

/** The place of the feet in his pictures */
const FEET = new Vector(48, 64);
const DUST_FEET = new Vector(26, 20);
/** All pictures of a cloud of dust that can be seen */
const DUST_MS = 500;
/** How fast he goes when his legs move as they were drawn, in pixels per second */
const LEG_SPEED = 190;
/** Faster legs would only be a blur */
const FASTEST_LEGS = 2.5;

const isSameSpot = (a: Spot, b: Spot) => a.ground === b.ground && a.x === b.x;

/**
 * Walks from sign to sign, on a fixed route and without physics: a body of the
 * engine would need the speed of the levels, and could get stuck.
 */
export default class Captain extends Node2D {
  private readonly body = new Node2D();
  private readonly dust = new Node2D();
  private dustEnd = 0;
  private dustPlace = new Vector();
  private stance: Stance | undefined;

  /** Where he was before the current step */
  private at: Spot;
  private steps: Step[] = [];
  /** Not known before the first picture of a walk */
  private stepStart: number | undefined;
  private now = 0;

  constructor(private target: WaitingPlace) {
    super();
    this.addChild(this.dust);
    this.addChild(this.body);
    this.at = target;
    this.stand();
    this.on(TickEvent, ({ currentTime }) => this.update(currentTime));
  }

  /** Himself, without any dust */
  get figure(): Node2D {
    return this.sprites[0];
  }

  get effects(): Node2D[] {
    return [this.dust, ...this.sprites.slice(1)];
  }

  get isWalking(): boolean {
    return this.steps.length > 0;
  }

  /** Also changes the way if he is already going somewhere */
  public walkTo(target: WaitingPlace): void {
    const isNew = !isSameSpot(target, this.target);
    this.target = target;
    if (!isNew) return;

    const current = this.steps[0];
    if (current && current.stance !== 'Run') {
      // In the air he has to land first
      const left = current.duration * (1 - this.getProgress(current));
      const next = findRoute(current.to, target);
      this.steps = [current, ...limitDuration(next, LONGEST_WALK_MS - left)];
      return;
    }
    this.at = { ground: this.at.ground, x: this.ownPosition.x };
    this.steps = limitDuration(findRoute(this.at, target), LONGEST_WALK_MS);
    this.stepStart = undefined;
    if (!this.isWalking) {
      this.stand(); // He turned around right where he should be
    }
  }

  /** Is there at once, without a walk */
  public placeAt(target: WaitingPlace): void {
    this.target = target;
    this.dust.removeAllChildren();
    this.stand();
  }

  /** Ends the walk */
  public finish(): void {
    if (this.isWalking) {
      this.placeAt(this.target);
    }
  }

  private stand(): void {
    const { target } = this;
    this.steps = [];
    this.at = target;
    this.position = new Vector(target.x, HEIGHTS[target.ground]);
    this.show('Idle', target.isLookingLeft);
  }

  private getProgress({ duration }: Step): number {
    const { now, stepStart = now } = this;
    return Math.min(1, (now - stepStart) / duration);
  }

  private update(now: number): void {
    this.now = now;
    if (now >= this.dustEnd) {
      this.dust.removeAllChildren();
    }
    if (!this.isWalking) return;

    this.stepStart ??= now;
    while (this.steps.length > 0) {
      const [step] = this.steps;
      const progress = this.getProgress(step);
      if (progress < 1) {
        this.move(step, progress);
        this.keepDustInPlace();
        return;
      }
      this.stepStart += step.duration;
      this.at = step.to;
      this.steps.shift();
      if (step.stance === 'Fall') {
        this.raiseDust('Fall', now);
      }
      if (this.steps[0]?.stance === 'Jump') {
        this.raiseDust('Jump', now);
      }
    }
    this.stand();
    this.keepDustInPlace();
  }

  private move({ to, stance, duration }: Step, progress: number): void {
    const from = this.at;
    const distance = to.x - from.x;
    const fromY = HEIGHTS[from.ground];
    const height = HEIGHTS[to.ground] - fromY;
    const y =
      stance === 'Fall'
        ? height * progress ** 2
        : stance === 'Jump'
          ? height * progress - 4 * JUMP_HEIGHT * progress * (1 - progress)
          : 0;
    this.position = new Vector(
      Math.round(from.x + distance * progress),
      Math.round(fromY + y)
    );

    const speed = (Math.abs(distance) / duration) * 1000;
    this.show(
      stance,
      distance === 0 ? undefined : distance < 0,
      stance === 'Run' ? Math.min(FASTEST_LEGS, speed / LEG_SPEED) : 1
    );
  }

  /** @param isLookingLeft By default he looks where he did before */
  private show(
    stance: Stance,
    isLookingLeft = this.isLookingLeft,
    animationSpeed = 1
  ): void {
    if (stance !== this.stance) {
      this.stance = stance;
      this.body.removeAllChildren();
      this.body.addChild(createSprite('Captain Clown Nose', stance, FEET));
      if (stance === 'Run') {
        this.body.addChild(createDust('Run'));
      }
    }
    for (const sprite of this.sprites) {
      sprite.flipH = isLookingLeft;
      sprite.animationSpeed = animationSpeed;
    }
  }

  private get sprites(): AnimatedSprite[] {
    return this.body.children as AnimatedSprite[];
  }

  private get isLookingLeft(): boolean {
    return this.sprites[0]?.flipH ?? false;
  }

  /** A cloud that stays where he jumped or landed */
  private raiseDust(name: 'Jump' | 'Fall', now: number): void {
    this.dust.removeAllChildren();
    this.dust.addChild(createDust(name));
    this.dustEnd = now + DUST_MS;
    this.dustPlace = new Vector(this.at.x, HEIGHTS[this.at.ground]);
  }

  private keepDustInPlace(): void {
    this.dust.position = this.dustPlace.sub(this.ownPosition);
  }
}

function createSprite(asset: string, name: string, feet: Vector) {
  const { animations } = GlobalContext.get<AssetsMap>('assets')[asset];
  return new AnimatedSprite(animations[name], new Vector().sub(feet));
}

const createDust = (name: 'Run' | 'Jump' | 'Fall') =>
  createSprite('Captain Clown Nose Dust Particles', name, DUST_FEET);
