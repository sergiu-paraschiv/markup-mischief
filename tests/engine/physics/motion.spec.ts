import { describe, expect, it } from 'vitest';
import { Vector } from '@engine/core';
import { DynamicBody } from '@engine/physics';
import { FRAME, FrameClock } from '@tests/helpers/frameClock';
import { NO_GRAVITY, World } from '@tests/helpers/world';

const push = (body: DynamicBody, x: number, y: number, dt = FRAME) =>
  body.applyImpulse(new Vector(x, y), dt);

describe('Free fall', () => {
  it('follows the worked-out path for the first ticks', () => {
    // Per tick: impulse += 1024 / 60, move = impulse / 60, impulse -= move
    const world = new World();
    const body = world.body(0, 0);
    const path: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      world.step();
      path.push(body.position.y);
    }
    [0.284444, 0.848593, 1.687783, 2.797431].forEach((y, i) =>
      expect(path[i]).toBeCloseTo(y, 6)
    );
    expect(body.position.x).toBe(0);
  });

  it('matches an independent integration for two seconds', () => {
    const world = new World();
    const body = world.body(0, 0);
    const dt = FRAME / 1000;
    let [y, impulse] = [0, 0];
    for (let i = 0; i < 120; i += 1) {
      world.step();
      impulse += 1024 * dt;
      y += impulse * dt;
      impulse -= impulse * dt;
      expect(body.position.y).toBeCloseTo(y, 6);
    }
  });

  it('uses the gravity it is given, in any direction', () => {
    const world = new World(new FrameClock(), new Vector(0, -1024));
    const body = world.body(0, 0);
    world.step(10);
    expect(body.position.y).toBeLessThan(0);
  });

  it('does not move while paused or without a scene', () => {
    const world = new World();
    const body = world.body(0, 0);
    world.sim.pause = true;
    world.step(10);
    expect(body.position.y).toBe(0);
    world.sim.pause = false;
    world.step(10);
    expect(body.position.y).toBeGreaterThan(0);
  });
});

describe('Horizontal movement', () => {
  it('slows down by drag, tick by tick', () => {
    // Per tick: impulse *= 0.85, move = impulse / 60, impulse -= move
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    push(body, 60, 0);
    const steps: number[] = [];
    let previous = 0;
    for (let i = 0; i < 4; i += 1) {
      world.step();
      steps.push(body.position.x - previous);
      previous = body.position.x;
    }
    [0.85, 0.710458, 0.593825, 0.496339].forEach((d, i) =>
      expect(steps[i]).toBeCloseTo(d, 5)
    );
  });

  it('comes to a complete stop', () => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    push(body, -100, 0);
    world.step(60);
    const { x } = body.position;
    expect(x).toBeLessThan(0);
    world.step(60);
    expect(body.position.x).toBe(x);
  });

  it('drops a push once it is below one pixel per second', () => {
    for (let push = 20; push < 60; push += 1) {
      const world = new World(undefined, NO_GRAVITY);
      const body = world.body(0, 0);
      body.applyImpulse(new Vector(push, 0), FRAME);
      world.step(60);

      let [x, impulse] = [0, push];
      for (let i = 0; i < 60; i += 1) {
        impulse *= 0.85;
        if (impulse < 1) break;
        const move = (impulse * FRAME) / 1000;
        x += move;
        impulse -= move;
      }
      expect(body.position.x, `push of ${push}`).toBeCloseTo(x, 10);
    }
  });

  it('adds up impulses on both axes', () => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    push(body, 60, 0);
    push(body, 60, -30);
    world.step();
    expect(body.position.x).toBeCloseTo(1.7, 6);
    expect(body.position.y).toBeCloseTo(-0.5, 6);
  });

  it('reports the average of recent moves', () => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    push(body, 100, 0);
    world.step(3);
    expect(body.avgVelocity().x).toBeCloseTo(body.position.x / 3, 9);
    // At most nine samples are averaged.
    expect(body.avgVelocity(50).x).toBeCloseTo(body.position.x / 9, 9);
  });

  it('converts speed to distance per tick', () => {
    const body = new DynamicBody();
    expect(body.velocityDelta(new Vector(100, -50), 20)).toEqual(
      new Vector(2, -1)
    );
  });
});

describe('Frame rate', () => {
  const distanceAfterPush = (dt: number) => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    push(body, 1000, 0, dt);
    world.step(Math.round(2000 / dt), dt);
    return Math.round(body.position.x);
  };

  it('goes equally far at every frame rate', () => {
    expect([120, 60, 30].map(fps => distanceAfterPush(1000 / fps))).toEqual([
      86, 86, 86,
    ]);
  });
});
