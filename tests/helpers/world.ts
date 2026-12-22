import { Scene, Vector } from '@engine/core';
import { DynamicBody, PhysicsSimulation, StaticBody } from '@engine/physics';
import { FRAME, FrameClock } from './frameClock';

/** A scene with running physics that only advances when told to. */
export class World {
  readonly scene = new Scene();
  readonly sim: PhysicsSimulation;

  constructor(
    readonly clock = new FrameClock(),
    gravity?: Vector
  ) {
    this.sim = new PhysicsSimulation(gravity);
    this.sim.setRootElement(this.scene);
    this.sim.pause = false;
    // The cap is far above any dt used here, so one step is one physics tick.
    this.sim.start(100_000);
    this.clock.frameAt(1000);
  }

  step(ticks = 1, dt = FRAME) {
    this.clock.tick(ticks, dt);
  }

  body(x: number, y: number, width = 10, height = 10): DynamicBody {
    const body = new DynamicBody(new Vector(x, y));
    body.setColliderDimensions(new Vector(width, height));
    this.scene.addChild(body);
    return body;
  }

  wall(x: number, y: number, width: number, height: number): StaticBody {
    const wall = new StaticBody(new Vector(x, y));
    wall.setColliderDimensions(new Vector(width, height));
    this.scene.addChild(wall);
    return wall;
  }
}

export const NO_GRAVITY = new Vector(0, 0);
