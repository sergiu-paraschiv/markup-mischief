import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import { GROUND, HATCH, HILL_START, PLANKS, type Ground } from './world';

type Stance = 'Idle' | 'Run' | 'Jump' | 'Fall';
interface Step {
  to: Vector;
  stance: Stance;
  duration: number;
  /** Where he is afterwards. Undefined on the way between two grounds. */
  ground?: Ground;
}
export interface Spot {
  ground: Ground;
  x: number;
}

const SPRITE = { center: 48, feet: 64 };
const JUMP_MS = 280;
const JUMP_HEIGHT = 34;
const FALL_GRAVITY = 2600;

/**
 * Goes to a place along a fixed route. No physics: a body of the engine runs
 * at the speed of the levels, which is far too slow here, and could get stuck.
 */
export class Captain extends Node2D {
  private steps: Step[] = [];
  private stepStart = 0;
  private from: Vector;
  private speedUp = 1;
  private stance: Stance | undefined;
  private isFacingLeft = false;
  private target: Spot;
  public runSpeed = 480;
  public longestWalk = 1100;

  constructor(
    private ground: Ground,
    x: number
  ) {
    super(new Vector(x, GROUND[ground]));
    this.from = this.ownPosition;
    this.target = { ground, x };
    this.show('Idle');
  }

  get isWalking(): boolean {
    return this.steps.length > 0;
  }

  get feet(): Vector {
    return this.ownPosition;
  }

  /** Also works on the way to somewhere else. Returns how long it takes. */
  walkTo(spot: Spot, now: number): number {
    this.target = spot;
    // In the air he first lands, everything else can be changed at any time
    const current = this.steps[0];
    const landing =
      current && current.stance !== 'Run' && current.ground
        ? current
        : undefined;
    if (current && !landing && !current.ground) {
      // Between the planks: finish the whole climb or fall
      const last = this.steps.findIndex(step => step.ground);
      const rest = this.steps.slice(0, last + 1);
      const end = rest[last];
      this.steps = [
        ...rest,
        ...this.route({ ground: end.ground!, x: end.to.x }, spot),
      ];
    } else if (landing) {
      this.steps = [
        landing,
        ...this.route({ ground: landing.ground!, x: landing.to.x }, spot),
      ];
    } else {
      this.steps = this.route(
        { ground: this.ground, x: this.ownPosition.x },
        spot
      );
      this.from = this.ownPosition;
      this.stepStart = now;
    }
    const total = this.steps.reduce((sum, step) => sum + step.duration, 0);
    this.speedUp = Math.max(1, total / this.longestWalk);
    return total / this.speedUp;
  }

  jumpToEnd(): void {
    this.steps = [];
    this.ground = this.target.ground;
    this.position = new Vector(this.target.x, GROUND[this.ground]);
    this.show('Idle');
  }

  private route(from: Spot, to: Spot): Step[] {
    const steps: Step[] = [];
    let { ground, x } = from;
    const run = (toX: number) => {
      if (toX === x) return;
      steps.push({
        to: new Vector(toX, GROUND[ground]),
        stance: 'Run',
        duration: (Math.abs(toX - x) / this.runSpeed) * 1000,
        ground,
      });
      x = toX;
    };
    const fall = (toGround: Ground, toX = x) => {
      const height = GROUND[toGround] - GROUND[ground];
      steps.push({
        to: new Vector(toX, GROUND[toGround]),
        stance: 'Fall',
        duration: Math.sqrt((2 * height) / FALL_GRAVITY) * 1000,
        ground: toGround,
      });
      ground = toGround;
      x = toX;
    };
    const jump = (y: number, toGround?: Ground, toX = x) => {
      steps.push({
        to: new Vector(toX, y),
        stance: 'Jump',
        duration: JUMP_MS,
        ground: toGround,
      });
      if (toGround) ground = toGround;
      x = toX;
    };

    if (ground === 'hill' && to.ground !== 'hill') {
      run(HILL_START + 8);
      fall('beach', to.ground === 'hold' ? HATCH.x : HILL_START - 16);
    }
    if (ground === 'hold' && to.ground !== 'hold') {
      run(HATCH.x);
      PLANKS.forEach(y => jump(y));
      jump(GROUND.beach, 'beach');
    }
    if (ground === 'beach' && to.ground === 'hold') {
      run(HATCH.x);
      fall('hold');
    }
    if (ground === 'beach' && to.ground === 'hill') {
      run(HILL_START - 16);
      jump(GROUND.hill, 'hill', HILL_START + 14);
    }
    run(to.x);
    return steps;
  }

  update(now: number): void {
    while (this.steps.length > 0) {
      const step = this.steps[0];
      const duration = step.duration / this.speedUp;
      const progress = Math.min(1, (now - this.stepStart) / duration);
      this.show(step.stance, step.to.x - this.from.x);
      this.position = this.between(step, progress);
      if (progress < 1) return;

      this.stepStart += duration;
      this.from = step.to;
      this.ground = step.ground ?? this.ground;
      this.steps.shift();
    }
    if (this.stance !== 'Idle') {
      this.show('Idle');
    }
  }

  private between({ to, stance }: Step, progress: number): Vector {
    const x = this.from.x + (to.x - this.from.x) * progress;
    const height = to.y - this.from.y;
    if (stance === 'Fall') {
      return new Vector(x, this.from.y + height * progress ** 2);
    }
    if (stance === 'Jump') {
      const arc = 4 * JUMP_HEIGHT * progress * (1 - progress);
      return new Vector(x, this.from.y + height * progress - arc);
    }
    return new Vector(x, this.from.y + height * progress);
  }

  face(left: boolean): void {
    this.isFacingLeft = left;
    this.show(this.stance ?? 'Idle');
  }

  private show(stance: Stance, direction = 0): void {
    if (direction !== 0) {
      this.isFacingLeft = direction < 0;
    }
    if (stance !== this.stance) {
      this.stance = stance;
      const assets = GlobalContext.get<AssetsMap>('assets');
      this.removeAllChildren();
      const sprite = new AnimatedSprite(
        assets['Captain Clown Nose'].animations[stance]
      );
      sprite.position = new Vector(-SPRITE.center, -SPRITE.feet);
      // His legs should keep up with him, but not blur
      sprite.animationSpeed =
        stance === 'Run' ? Math.min(2.5, this.runSpeed / 190) : 1;
      this.addChild(sprite);
      if (stance === 'Run') {
        const dust = new AnimatedSprite(
          assets['Captain Clown Nose Dust Particles'].animations['Run']
        );
        dust.position = new Vector(-26, -20);
        this.addChild(dust);
      }
    }
    for (const child of this.children) {
      (child as AnimatedSprite).flipH = this.isFacingLeft;
    }
  }
}
