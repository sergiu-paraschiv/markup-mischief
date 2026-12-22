import { describe, expect, it, vi } from 'vitest';
import { Scene, Vector } from '@engine/core';
import {
  DynamicBody,
  PhysicsSimulation,
  PhysicsTickEvent,
} from '@engine/physics';
import AfterPhysicsTickEvent from '@src/engine/physics/AfterPhysicsTickEvent';
import { FRAME, FrameClock } from '@tests/helpers/frameClock';
import { World } from '@tests/helpers/world';

function resting() {
  const world = new World();
  const body = world.body(0, 90);
  const floor = world.wall(-50, 100, 100, 20);
  return { world, body, floor };
}

function stepUntilAsleep(world: World, body: DynamicBody) {
  let ticks = 0;
  while (!body.sleeping && ticks < 200) {
    world.step();
    ticks += 1;
  }
  return ticks;
}

describe('Sleeping', () => {
  it('falls asleep after about a second at rest', () => {
    const { world, body } = resting();
    const ticks = stepUntilAsleep(world, body);
    expect(ticks).toBeGreaterThanOrEqual(60);
    expect(ticks).toBeLessThan(75);
  });

  it('needs nine quiet ticks, then exactly a second', () => {
    const world = new World();
    const body = world.body(0, 50);
    world.wall(-50, 100, 200, 10);
    while (body.position.y !== 90) world.step();
    let ticks = 0;
    while (!body.sleeping && ticks < 200) {
      world.step();
      ticks += 1;
    }
    // The ninth quiet tick starts the countdown, which takes 60 more, and
    // one for rounding: sixty times 1000 / 60 is a little less than 1000.
    expect(ticks).toBe(9 + 61);
  });

  it('falls as soon as its floor is removed', () => {
    const { world, body, floor } = resting();
    stepUntilAsleep(world, body);
    floor.remove();
    world.step();
    expect(body.sleeping).toBe(false);
    expect(body.position.y).toBeGreaterThan(90);
  });

  it('falls as soon as its floor moves away', () => {
    const { world, body, floor } = resting();
    stepUntilAsleep(world, body);
    floor.position = new Vector(500, 100);
    world.step();
    expect(body.position.y).toBeGreaterThan(90);
  });

  it('sleeps on when something far away moves', () => {
    const { world, body } = resting();
    const other = world.wall(300, 100, 10, 10);
    stepUntilAsleep(world, body);
    other.position = new Vector(500, 100);
    world.step(30);
    expect(body.sleeping).toBe(true);
  });

  it('notices within 250ms that its floor lets it through', () => {
    const { world, body, floor } = resting();
    stepUntilAsleep(world, body);
    floor.filterCollisionFn = () => false;
    world.step(16);
    expect(body.position.y).toBeGreaterThan(90);
  });

  it('is woken by an impulse or by hand, and then waits a full second again', () => {
    const { world, body } = resting();
    stepUntilAsleep(world, body);
    body.applyImpulse(new Vector(0, 0), FRAME, false);
    expect(body.sleeping).toBe(true);
    body.applyImpulse(new Vector(0, 0), FRAME);
    expect(body.sleeping).toBe(false);
    expect(stepUntilAsleep(world, body)).toBeGreaterThanOrEqual(60);
    body.wakeUp();
    expect(body.sleeping).toBe(false);
  });

  it('can be turned off', () => {
    const { world, body } = resting();
    body.canSleep = false;
    expect(body.canSleep).toBe(false);
    expect(stepUntilAsleep(world, body)).toBe(200);
  });
});

describe('Simulation', () => {
  it('sends a tick, then an after-tick, with time and itself', () => {
    const world = new World();
    const log: unknown[] = [];
    world.scene.on(
      PhysicsTickEvent,
      e =>
        void log.push([
          'tick',
          e.currentTime,
          e.deltaTime,
          e.simulation === world.sim,
        ])
    );
    world.scene.on(
      AfterPhysicsTickEvent,
      e =>
        void log.push([
          'after',
          e.currentTime,
          e.deltaTime,
          e.simulation === world.sim,
        ])
    );
    world.step();
    expect(log).toEqual([
      ['tick', 1000 + FRAME, FRAME, true],
      ['after', 1000 + FRAME, FRAME, true],
    ]);
  });

  it('takes steps of the same length, whatever the frame rate', () => {
    const world = new World();
    let steps = 0;
    world.scene.on(PhysicsTickEvent, e => {
      expect(e.deltaTime).toBe(FRAME);
      steps += 1;
    });
    const count = (frames: number, dt: number) => {
      steps = 0;
      world.step(frames, dt);
      return steps;
    };
    expect(count(144, 1000 / 144)).toBe(60);
    expect(count(30, 1000 / 30)).toBe(60);
    // The game slows down rather than jump ahead after a hiccup.
    expect(count(1, 1000)).toBe(5);
    expect(count(1, FRAME)).toBe(1);
  });

  it('starts paused and picks up bodies already in the scene', () => {
    const clock = new FrameClock();
    const body = new DynamicBody();
    body.setColliderDimensions(new Vector(5, 5));
    const sim = new PhysicsSimulation();
    sim.setViewport(new Vector(100, 100));
    sim.start(100_000);
    clock.frameAt(1000);
    sim.setRootElement(new Scene([body]));
    clock.tick(5);
    expect(body.position.y).toBe(0);
    sim.pause = false;
    clock.tick(5);
    expect(body.position.y).toBeGreaterThan(0);
  });

  it('ignores a push on a body without a simulation', () => {
    const body = new DynamicBody();
    const spy = vi.fn();
    body.on(PhysicsTickEvent, spy);
    body.applyImpulse(new Vector(10, 10), FRAME);
    expect(body.checkHit(new Vector(1, 1), FRAME)).toEqual({
      x: undefined,
      y: undefined,
    });
    expect(body.position).toEqual(new Vector(0, 0));
  });
});

describe('Debug lines', () => {
  const AWAKE = 'rgba(205, 93, 215, 0.5)';
  const ASLEEP = 'rgba(199, 194, 198, 0.5)';

  it('outlines every collider with whole-pixel lines', () => {
    const world = new World();
    world.wall(10.7, 20.2, 30, 5);
    const p = (x: number, y: number) => new Vector(x, y);
    expect(world.sim.getDebugInformation()).toEqual([
      { from: p(10, 20), to: p(40, 20), color: AWAKE },
      { from: p(40, 20), to: p(40, 25), color: AWAKE },
      { from: p(40, 25), to: p(10, 25), color: AWAKE },
      { from: p(10, 25), to: p(10, 20), color: AWAKE },
    ]);
  });

  it('marks sleeping bodies and the last collision on each axis', () => {
    const { world, body } = resting();
    stepUntilAsleep(world, body);
    world.wall(10, 0, 10, 200);
    body.checkHit(new Vector(5, 5), 1000);
    const colors = world.sim.getDebugInformation().map(l => l.color);
    // 3 colliders, then both boxes of the x hit and of the y hit
    expect(colors).toHaveLength((3 + 4) * 4);
    expect(colors[0]).toBe(ASLEEP);
    expect(colors).toContain('rgba(49, 252, 3, 0.5)');
    expect(colors).toContain('rgba(252, 3, 65, 0.5)');
  });
});
