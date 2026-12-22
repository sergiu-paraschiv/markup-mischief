import { Element, Scene, Vector } from '@engine/core';
import { CanvasRenderer } from '@engine/renderer';
import { FRAME, FrameClock } from './frameClock';
import { readPixels } from './pixels';

/** A real CanvasRenderer on a real canvas, drawing only when told to. */
export class Stage {
  readonly scene: Element;
  readonly canvas = document.createElement('canvas');
  readonly root = document.createElement('div');
  readonly renderer: CanvasRenderer;

  constructor(
    width: number,
    height: number,
    options: {
      scene?: Element;
      zoom?: number;
      clock?: FrameClock;
    } = {}
  ) {
    this.clock = options.clock ?? new FrameClock();
    this.scene = options.scene ?? new Scene();
    this.root.style.cssText = 'position: absolute; left: 0; top: 0';
    this.root.appendChild(this.canvas);
    document.body.appendChild(this.root);

    // Software canvas from the first call: the tests read pixels constantly.
    this.canvas.getContext('2d', { willReadFrequently: true });
    this.renderer = new CanvasRenderer(
      this.canvas,
      this.root,
      options.zoom ?? 1
    );
    this.renderer.setViewport(new Vector(width, height));
    this.renderer.setRootElement(this.scene);
    this.renderer.start(100_000);
    this.clock.frameAt(this.clock.now || 1000);
  }

  readonly clock: FrameClock;

  render(frames = 1, dt = FRAME) {
    this.clock.tick(frames, dt);
    return this;
  }

  pixels(x?: number, y?: number, width?: number, height?: number) {
    return readPixels(this.canvas, x, y, width, height);
  }
}
