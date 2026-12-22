import { describe, expect, it, vi } from 'vitest';
import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { DynamicBody, PhysicsSimulation, StaticBody } from '@engine/physics';
import { FRAME, FrameClock } from '@tests/helpers/frameClock';
import { NO_GRAVITY, World } from '@tests/helpers/world';

describe('Landing', () => {
  it.each([5, 10, FRAME, 1000 / 30])(
    'touches the floor exactly and never enters it (%fms ticks)',
    dt => {
      const world = new World();
      const body = world.body(0, 0);
      world.wall(-50, 100, 100, 20);
      for (let i = 0; i < 2000 / dt; i += 1) {
        world.step(1, dt);
        expect(body.position.y + 10).toBeLessThanOrEqual(100);
      }
      expect(body.position.y + 10).toBe(100);
      expect(body.isGrounded()).toBe(true);
    }
  );

  it('is not grounded in mid-air', () => {
    const world = new World();
    const body = world.body(0, 0);
    world.wall(-50, 100, 100, 20);
    expect(body.isGrounded()).toBe(false);
  });

  it('stacks bodies on top of each other', () => {
    const world = new World();
    const lower = world.body(0, 50);
    const upper = world.body(0, 0);
    world.wall(-50, 100, 100, 20);
    world.step(180);
    expect(lower.position.y).toBe(90);
    expect(upper.position.y).toBe(80);
  });

  it('leaves no downward push behind, so a jump right after is full height', () => {
    const jumpHeight = (dropFrom: number) => {
      const world = new World();
      const body = world.body(0, dropFrom);
      world.wall(-50, 100, 200, 10);
      while (body.position.y !== 90) world.step();
      world.step();
      body.applyImpulse(new Vector(0, -288), FRAME);
      let top = 90;
      for (let i = 0; i < 60; i += 1) {
        world.step();
        top = Math.min(top, body.position.y);
      }
      return 90 - top;
    };
    expect(jumpHeight(0)).toBeCloseTo(jumpHeight(90), 10);
    expect(jumpHeight(0)).toBeGreaterThan(30);
  });

  it('misses a floor that is only level with its edge', () => {
    const world = new World();
    const body = world.body(0, 0);
    world.wall(10, 50, 100, 20); // starts where the body ends
    world.step(60);
    expect(body.position.y).toBeGreaterThan(50);
  });

  it('is stopped by a ceiling', () => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 100);
    world.wall(-50, 40, 100, 20);
    body.applyImpulse(new Vector(0, -600), FRAME);
    world.step(60);
    expect(body.position.y).toBe(60);
  });
});

describe('Walls', () => {
  it.each([
    ['right', 50, 1, 40],
    ['left', -50, -1, -40],
  ])('stops flush against a wall on the %s', (_side, wallX, direction, x) => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    world.wall(wallX, -50, 10, 100);
    for (let i = 0; i < 60; i += 1) {
      body.applyImpulse(new Vector(50 * direction, 0), FRAME);
      world.step();
    }
    expect(body.position.x).toBe(x);
  });

  it('keeps falling while pressed against a wall', () => {
    const world = new World();
    const free = world.body(-500, 0);
    const pressed = world.body(0, 0);
    world.wall(10, -100, 10, 1000);
    for (let i = 0; i < 30; i += 1) {
      pressed.applyImpulse(new Vector(16, 0), FRAME);
      world.step();
    }
    expect(pressed.position.x).toBe(0);
    expect(pressed.position.y).toBeCloseTo(free.position.y, 9);
  });

  it('slides along the floor', () => {
    const world = new World();
    const body = world.body(0, 90);
    world.wall(-500, 100, 1000, 20);
    body.applyImpulse(new Vector(200, 0), FRAME);
    world.step(30);
    expect(body.position.x).toBeGreaterThan(5);
    expect(body.position.y).toBe(90);
  });
});

describe('Colliders', () => {
  it('default to the largest child and can be overridden', () => {
    class Box extends Node2D {
      constructor(
        private w: number,
        private h: number
      ) {
        super();
      }
      override get width() {
        return this.w;
      }
      override get height() {
        return this.h;
      }
    }
    const body = new StaticBody(new Vector(5, 6));
    body.addChild(new Box(30, 4));
    body.addChild(new Box(8, 12));
    expect(body.collider).toEqual({
      position: new Vector(5, 6),
      dimensions: new Vector(30, 12),
    });
    expect(body.colliderOffset).toEqual(new Vector(0, 0));

    body.setColliderDimensions(new Vector(3, 3));
    body.setColliderOffset(new Vector(1, 2));
    expect(body.collider).toEqual({
      position: new Vector(6, 8),
      dimensions: new Vector(3, 3),
    });
    expect(body.colliderOffset).toEqual(new Vector(1, 2));
  });

  it('collide at their offset position', () => {
    const world = new World();
    const body = world.body(0, 0);
    body.setColliderOffset(new Vector(0, 4));
    world.wall(-50, 100, 100, 20);
    world.step(120);
    expect(body.position.y).toBe(86);
  });

  it('can filter collisions, for example for one-way platforms', () => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const platform = world.wall(-50, 50, 100, 5);
    const filter = vi.fn(({ velocity }) => velocity.y > 0);
    platform.filterCollisionFn = filter;

    const up = world.body(0, 80);
    up.applyImpulse(new Vector(0, -300), FRAME);
    world.step(30);
    expect(up.position.y).toBeLessThan(40);
    expect(filter.mock.calls[0][0]).toMatchObject({ collider: up });

    up.applyImpulse(new Vector(0, 900), FRAME);
    world.step(30);
    expect(up.position.y).toBe(40);

    platform.filterCollisionFn = undefined;
    expect(
      platform.filterCollision({ collider: up, velocity: new Vector() })
    ).toBe(true);
  });
});

describe('Intersection queries', () => {
  it('finds one or all bodies that would overlap', () => {
    const world = new World();
    const body = world.body(0, 0);
    const near = world.wall(12, 0, 10, 10);
    const other = world.wall(15, 5, 10, 10);
    const notSelf = (c: unknown) => c !== body;

    expect(body.checkCurrentIntersection(notSelf)).toBeUndefined();
    expect(body.checkAllCurrentIntersections(notSelf)).toEqual([]);
    expect(body.checkCurrentIntersection()).toBe(body);
    const move = new Vector(6, 0);
    expect(body.checkFutureIntersection(move, notSelf)).toBe(near);
    expect(body.checkAllFutureIntersections(move, notSelf)).toEqual([
      near,
      other,
    ]);
  });

  it('describes a hit: which body, which way and how far', () => {
    const world = new World();
    const body = world.body(0, 0);
    const wall = world.wall(15, -5, 10, 30);
    const { x, y } = body.checkHit(new Vector(8, 0), 1000);
    expect(x).toEqual({ collisionObject: wall, normal: 1, distance: 5 });
    expect(y).toBeUndefined();
    expect(
      body.checkHit(new Vector(8, 0), 1000, () => false).x
    ).toBeUndefined();
  });

  it('is safe without a scene', () => {
    const sim = new PhysicsSimulation();
    const body = new DynamicBody();
    expect(
      sim.checkFutureIntersection(
        new Vector(),
        new Vector(),
        new Vector(),
        body
      )
    ).toBe(false);
    expect(sim.checkFutureCollisionX(body, new Vector(1, 1))).toBeUndefined();
    expect(sim.checkFutureCollisionY(body, new Vector(1, 1))).toBeUndefined();
    expect(sim.getDebugInformation()).toEqual([]);
  });
});

describe('Collision bugs', () => {
  it('finds the nearest wall, whatever the order in the tree', () => {
    const world = new World(new FrameClock(), NO_GRAVITY);
    const body = world.body(0, 0);
    world.wall(19, -50, 10, 100); // further away, added first
    world.wall(14, -50, 2, 100);
    expect(body.checkHit(new Vector(12, 0), 1000).x?.distance).toBe(4);
  });

  it('does not fall through the floor in one long frame', () => {
    const world = new World();
    const body = world.body(0, 0);
    world.wall(-50, 60, 100, 1);
    world.step(15); // falling
    world.step(1, 400); // a hiccup: garbage collection, a busy machine...
    world.step(60);
    expect(body.position.y <= 50).toBe(true);
  });

  it('moves a body inside a container added later', () => {
    const world = new World();
    const body = new DynamicBody();
    body.setColliderDimensions(new Vector(10, 10));
    world.scene.addChild(new Node2D(new Vector(), [body]));
    world.step(10);
    expect(body.position.y > 0).toBe(true);
  });
});
