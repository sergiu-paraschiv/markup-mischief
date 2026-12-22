import { describe, expect, it } from 'vitest';
import { WorkLoop } from '@engine/core';
import {
  AnimatedSprite,
  Animation,
  AnimationDirection,
  AnimationRepeat,
} from '@engine/elements';
import { TickEvent } from '@engine/renderer';
import { FrameClock } from '@tests/helpers/frameClock';
import { solid } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

/** Three frames: Red 30ms, Green 20ms, Blue 10ms. */
function animation(overrides: Partial<Animation> = {}): Animation {
  return {
    duration: 60,
    frames: [
      { texture: solid('R', 2, 3), duration: 30 },
      { texture: solid('G', 2, 3), duration: 20 },
      { texture: solid('B', 2, 3), duration: 10 },
    ],
    direction: AnimationDirection.Forward,
    repeat: AnimationRepeat.Default,
    repeatTimes: 0,
    ...overrides,
  };
}

/** Draws the sprite on a real canvas every `dt` ms: one letter per frame. */
function film(
  sprite: AnimatedSprite,
  count: number,
  dt = 10,
  stage = new Stage(2, 3)
) {
  if (!sprite.parent) stage.scene.addChild(sprite);
  let letters = '';
  for (let i = 0; i < count; i += 1) {
    letters += stage.render(1, dt).pixels(0, 0, 1, 1)[0];
  }
  return letters;
}

describe('Playback, drawn frame by frame', () => {
  it('holds each frame for its own duration and loops', () => {
    expect(film(new AnimatedSprite(animation()), 15)).toBe('RRRGGBRRRGGBRRR');
  });

  it('changes speed', () => {
    const fast = new AnimatedSprite(animation());
    fast.animationSpeed = 2;
    expect(film(fast, 7, 5)).toBe('RRRGGBR');
    const slow = new AnimatedSprite(animation());
    slow.animationSpeed = 0.5;
    expect(film(slow, 13)).toBe('RRRRRRGGGGBBR');
  });

  it('skips frames when drawing is slower than the animation', () => {
    expect(film(new AnimatedSprite(animation()), 4, 50)).toBe('RBGG');
  });

  it('skips at most eleven frames after a long pause', () => {
    // From frame 0, eleven steps through three frames end on the last one.
    expect(film(new AnimatedSprite(animation()), 2, 10_000)).toBe('RB');
  });

  it('plays once and stays on the last frame', () => {
    const once = new AnimatedSprite(
      animation({ repeat: AnimationRepeat.Once })
    );
    expect(film(once, 12)).toBe('RRRGGBBBBBBB');
  });

  it('plays a fixed number of times', () => {
    const fixed = new AnimatedSprite(
      animation({ repeat: AnimationRepeat.Fixed, repeatTimes: 2 })
    );
    const seen = film(fixed, 24);
    expect(seen.slice(0, 12)).toBe('RRRGGBRRRGGB');
    expect(new Set(seen.slice(12)).size).toBe(1);
  });

  it('stops and starts over', () => {
    const stage = new Stage(2, 3);
    const sprite = new AnimatedSprite(animation());
    expect(film(sprite, 4, 10, stage)).toBe('RRRG');
    sprite.stop();
    expect(film(sprite, 5, 10, stage)).toBe('GGGGG');
    sprite.play();
    expect(film(sprite, 7, 10, stage)).toBe('RRRGGBR');
  });

  it.each([AnimationRepeat.Once, AnimationRepeat.Twice, AnimationRepeat.Fixed])(
    'play() goes back to the first frame (repeat mode %i)',
    repeat => {
      const stage = new Stage(2, 3);
      const sprite = new AnimatedSprite(animation({ repeat, repeatTimes: 2 }));
      film(sprite, 4, 10, stage);
      sprite.play();
      expect(sprite.currentFrame).toBe(sprite.animation.frames[0]);
    }
  );

  it('plays the frames backwards in reverse direction', () => {
    const reverse = new AnimatedSprite(
      animation({ direction: AnimationDirection.Reverse })
    );
    expect(film(reverse, 7)).toBe('BGGRRRB');
  });

  it('stops on an unknown repeat mode', () => {
    const odd = new AnimatedSprite(animation({ repeat: 9 as AnimationRepeat }));
    odd.play();
    odd['advanceFrame']();
    odd['advanceFrame']();
    odd['advanceFrame']();
    expect(odd['stopped']).toBe(true);
  });

  it('has the size and duration of the animation, and metadata', () => {
    const sprite = new AnimatedSprite(animation());
    expect([sprite.width, sprite.height, sprite.animationDuration]).toEqual([
      2, 3, 60,
    ]);
    const meta = { a: 1 };
    sprite.withMeta(meta);
    expect(sprite.getMeta()).toBe(meta);
    sprite.handleEvent(new TickEvent(5));
    AnimatedSprite.empty().handleEvent(new TickEvent(5));
  });
});

describe('Animation bugs', () => {
  it('plays at the right speed on a 144 Hz display', () => {
    // Time left over after a frame change is thrown away. At 60 Hz nothing is
    // left over: 6 draws are exactly 100ms. Result: speed in percent.

    const frames = Array.from({ length: 1000 }, () => ({
      texture: solid('R', 1, 1),
      duration: 100,
    }));
    const sprite = new AnimatedSprite(animation({ frames }));
    const clock = new FrameClock();
    new WorkLoop(time => sprite.handleEvent(new TickEvent(time))).start(60);
    const seconds = 20;
    for (let i = 0; i <= seconds * 144; i += 1) {
      clock.frameAt(1000 + (i * 1000) / 144);
    }
    const shown = frames.indexOf(sprite.currentFrame!) * 100;
    expect(Math.round(shown / seconds / 50) * 5).toBe(100);
  });

  it('plays twice', () => {
    const sprite = new AnimatedSprite(
      animation({ repeat: AnimationRepeat.Twice })
    );
    sprite.play();
    expect(film(sprite, 14)).toBe('RRRGGBRRRGGBBB');
  });

  it('plays a fixed number of times and stays on the last frame', () => {
    expect(
      film(
        new AnimatedSprite(
          animation({ repeat: AnimationRepeat.Fixed, repeatTimes: 1 })
        ),
        9
      )
    ).toBe('RRRGGBBBB');
  });

  it('plays ping-pong forth and back', () => {
    expect(
      film(
        new AnimatedSprite(
          animation({ direction: AnimationDirection.PingPong })
        ),
        9
      )
    ).toBe('RRRGGBGGR');
  });

  it('plays every sprite of a reverse animation in reverse', () => {
    // The constructor reverses the frame list shared by all sprites, in place.

    const shared = animation({ direction: AnimationDirection.Reverse });
    expect(
      [new AnimatedSprite(shared), new AnimatedSprite(shared)].map((s, i) =>
        i === 0 ? '' : film(s, 6)
      )[1]
    ).toBe('BGGRRR');
  });

  it('replays a finished one-shot from the start', () => {
    const stage = new Stage(2, 3);
    const sprite = new AnimatedSprite(
      animation({ repeat: AnimationRepeat.Once })
    );
    film(sprite, 10, 10, stage);
    film(sprite, 1, 1000, stage);
    sprite.play();
    expect(film(sprite, 6, 10, stage)).toBe('RRRGGB');
  });

  it('does not get stuck on frames without a duration', () => {
    const frame = { texture: solid('R', 1, 1), duration: 0 };
    const sprite = new AnimatedSprite(animation({ frames: [frame, frame] }));
    expect(film(sprite, 3)).toBe('RRR');
  });

  it('has no size and draws nothing without frames', () => {
    const empty = AnimatedSprite.empty();
    expect([empty.width, empty.height]).toEqual([0, 0]);
    expect(film(empty, 2)).toBe('..');
  });
});
