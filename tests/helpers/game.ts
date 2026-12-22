import { Engine } from '@engine';
import { Scene, Vector } from '@engine/core';
import { Keyboard, Mouse } from '@engine/input';
import { PhysicsSimulation } from '@engine/physics';
import { CanvasRenderer } from '@engine/renderer';
import { FRAME, FrameClock } from './frameClock';

/** The whole engine wired up like app.component.ts, on a hand-cranked clock. */
export class Game {
  readonly clock = new FrameClock();
  readonly root = document.createElement('div');
  readonly canvas = document.createElement('canvas');
  readonly renderer: CanvasRenderer;
  readonly physics = new PhysicsSimulation();
  readonly engine: Engine;

  constructor(readonly viewport = new Vector(768, 512)) {
    this.root.style.cssText = 'position: absolute; left: 0; top: 0';
    this.root.appendChild(this.canvas);
    document.body.appendChild(this.root);
    this.canvas.getContext('2d', { willReadFrequently: true });

    this.renderer = new CanvasRenderer(this.canvas, this.root, 1);
    this.engine = new Engine(viewport, this.renderer, this.physics, [
      new Keyboard(this.root),
      new Mouse(
        this.canvas,
        this.renderer.globalToLocalPoint.bind(this.renderer)
      ),
    ]);
    this.engine.start(100_000, 100_000);
    this.clock.frameAt(1000);
  }

  /** Loads a scene; with physics, skips the half second before it starts. */
  load<T extends Scene>(scene: T, physics = false): T {
    this.engine.loadScene(scene, physics);
    if (physics) {
      this.physics.pause = false;
    }
    return scene;
  }

  step(frames = 1, dt = FRAME) {
    this.clock.tick(frames, dt);
    return this;
  }

  /** Stops painting pixels, for long runs. Everything else still happens. */
  withoutDrawing() {
    Object.assign(this.renderer, { drawAll: () => undefined });
    return this;
  }

  press(key: string) {
    this.root.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true })
    );
  }

  release(key: string) {
    this.root.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
  }

  tap(key: string) {
    this.press(key);
    this.step();
    this.release(key);
    this.step();
  }
}
