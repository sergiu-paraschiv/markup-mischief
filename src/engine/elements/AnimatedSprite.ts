import { Vector, Element } from '@engine/core';
import { TickEvent } from '@engine/renderer';
import { Texture } from '@engine/loaders';
import Node2D from './Node2D';

export interface AnimationFrame {
  texture: Texture;
  duration: number;
}

export enum AnimationDirection {
  Forward = 0,
  Reverse = 1,
  PingPong = 2,
  PingPongReverse = 3,
}

export enum AnimationRepeat {
  Default = 0,
  Once = 1,
  Twice = 2,
  Fixed = 3,
}

export interface Animation {
  duration: number;
  frames: AnimationFrame[];
  direction: AnimationDirection;
  repeat: AnimationRepeat;
  repeatTimes: number;
}

export default class AnimatedSprite extends Node2D {
  private _meta: object | undefined;
  public flipH = false;
  public flipV = false;
  private _frames: AnimationFrame[] = [];
  private frameIndex: number;
  private playedRepeat: string | undefined;
  private stopped = false;
  private previousTime: number;
  public animationSpeed = 1.0;

  constructor(
    private _animation: Animation,
    position?: Vector,
    children: Element[] = []
  ) {
    super(position, children);

    this.frameIndex = 0;
    this.previousTime = 0;

    this.on(TickEvent, this.onTick.bind(this));
  }

  get animation() {
    return this._animation;
  }

  get currentFrame(): AnimationFrame | undefined {
    return this.frames[this.frameIndex];
  }

  /**
   * Every frame to show, in order: all repeats, or one round if endless.
   * The animation is shared between sprites and must not be changed here.
   */
  private get frames(): AnimationFrame[] {
    const { frames, direction, repeat, repeatTimes } = this._animation;
    const played = `${repeat}:${repeatTimes}`;
    if (played === this.playedRepeat) {
      return this._frames;
    }
    this.playedRepeat = played;

    const isPingPong =
      direction === AnimationDirection.PingPong ||
      direction === AnimationDirection.PingPongReverse;
    const startsInReverse =
      direction === AnimationDirection.Reverse ||
      direction === AnimationDirection.PingPongReverse;
    const forth = startsInReverse ? [...frames].reverse() : frames;
    const back = [...forth].reverse();

    if (this.isEndless) {
      // The way back leaves out both ends, which are shown already
      this._frames = isPingPong ? [...forth, ...back.slice(1, -1)] : forth;
      return this._frames;
    }

    const times = { [AnimationRepeat.Once]: 1, [AnimationRepeat.Twice]: 2 };
    const rounds = times[repeat as keyof typeof times] ?? repeatTimes;
    this._frames = [...forth];
    for (let round = 1; round < rounds; round += 1) {
      this._frames.push(
        ...(!isPingPong ? forth : (round % 2 === 1 ? back : forth).slice(1))
      );
    }
    return this._frames;
  }

  private get isEndless() {
    return this._animation.repeat === AnimationRepeat.Default;
  }

  static empty() {
    return new AnimatedSprite({
      duration: 0,
      frames: [],
      direction: AnimationDirection.Forward,
      repeat: AnimationRepeat.Default,
      repeatTimes: 0,
    });
  }

  private onTick(event: TickEvent) {
    if (this.stopped) {
      return;
    }

    if (this.previousTime === 0) {
      this.previousTime = event.currentTime;
    }

    let deltaTime =
      (event.currentTime - this.previousTime) * this.animationSpeed;
    let currentFrame = this.currentFrame;

    let advancedFrames = 0;

    while (currentFrame && deltaTime >= currentFrame.duration) {
      deltaTime -= currentFrame.duration;
      this.advanceFrame();
      currentFrame = this.currentFrame;

      advancedFrames += 1;

      if (advancedFrames > 10) {
        deltaTime = 0;
        break;
      }
    }

    if (advancedFrames > 0 && !this.stopped) {
      // Time left over counts towards the next frame
      this.previousTime = event.currentTime - deltaTime / this.animationSpeed;
    }
  }

  play() {
    this.stopped = false;
    this.previousTime = 0;
    this.frameIndex = 0;
  }

  stop() {
    this.stopped = true;
    this.previousTime = 0;
  }

  private advanceFrame() {
    if (this.frameIndex < this.frames.length - 1) {
      this.frameIndex += 1;
    } else if (this.isEndless) {
      this.frameIndex = 0;
    } else {
      this.stop(); // Stay on the last frame
    }
  }

  override get width() {
    return this.frames[0]?.texture.width ?? 0;
  }

  override get height() {
    return this.frames[0]?.texture.height ?? 0;
  }

  get animationDuration() {
    return this._animation.duration;
  }

  withMeta(meta: object | undefined) {
    this._meta = meta;
  }

  getMeta() {
    return this._meta;
  }
}
