import type { Node2D } from '@engine/elements';
import type { CanvasRenderer } from '@engine/renderer';
import type { LitPlace, LitThings } from './LitScene';
import type { Point } from './types';

/** The shader tells by them what is where. Only clouds stop light. */
const COLORS = {
  cloud: '#730000',
  thing: '#ff0000',
  /** Has a text on it, so it stays as it is, except for its edge */
  tag: '#ffff00',
  /** Gets no light: the board, buttons, balloons, menus, and dust */
  control: '#0000ff',
};
/** How often the clouds and the controls are drawn again, in seconds */
const REST = 0.25;

/** What can be seen of the place */
export interface View {
  width: number;
  height: number;
  /** Its upper left corner, without the shift of the place */
  origin: Point;
}

const LAYERS = [
  'all',
  'still',
  'clouds',
  'tags',
  'effects',
  'controls',
] as const;
type LayerName = (typeof LAYERS)[number];

function createLayer() {
  const canvas = document.createElement('canvas');
  return { canvas, context: canvas.getContext('2d')! };
}
type Draw = (context: CanvasRenderingContext2D) => void;

/** A small picture of what is where, in a few colours */
export default class LightMask {
  private readonly layers = Object.fromEntries(
    LAYERS.map(name => [name, createLayer()])
  ) as Record<LayerName, ReturnType<typeof createLayer>>;
  /** Of what the layers show that never change */
  private view: (View & { place: LitPlace }) | undefined;
  private shift: Point = { x: 0, y: 0 };
  private controls: string | undefined;
  private restedSince = 0;

  constructor(private readonly renderer: CanvasRenderer) {}

  get canvas(): HTMLCanvasElement {
    return this.layers.all.canvas;
  }

  /** @param now In seconds */
  update(place: LitPlace, things: LitThings, view: View, now: number): void {
    this.shift = things.shift;
    const isNew = this.resize(place, view);
    if (isNew) {
      this.paint('still', COLORS.thing, things.still, things.drawStill);
    }

    const { controls } = things;
    // A balloon can come and go at any time
    const summary = controls
      .map(({ position: { x, y }, width, height, isVisible }) =>
        [x, y, width, height, isVisible].join()
      )
      .join(';');
    // On the way to another place it is always new, and some time passes
    const hasRested = now < this.restedSince || now - this.restedSince >= REST;
    if (isNew || hasRested || summary !== this.controls) {
      this.controls = summary;
      this.paint('controls', COLORS.control, controls);
    }
    if (isNew || hasRested) {
      this.restedSince = now;
      this.paint('clouds', COLORS.cloud, [], context =>
        things.skies.forEach(sky => sky.drawClouds(context))
      );
    }

    this.paint('effects', COLORS.control, things.effects);
    this.paint('all', COLORS.thing, things.moving);
    this.paint('tags', COLORS.tag, things.tags);
    this.combine();
  }

  /** @returns Whether everything has to be drawn again */
  private resize(place: LitPlace, view: View): boolean {
    const { width, height, origin } = view;
    const old = this.view;
    if (
      old?.place === place &&
      old.width === width &&
      old.height === height &&
      old.origin.x === origin.x &&
      old.origin.y === origin.y
    ) {
      return false;
    }
    if (old?.width !== width || old.height !== height) {
      for (const name of LAYERS) {
        const { canvas } = this.layers[name];
        canvas.width = width;
        canvas.height = height;
      }
    }
    this.view = { place, width, height, origin };
    return true;
  }

  /**
   * Draws things where they are, and then makes all of it one colour
   *
   * @param draw More of them, in positions without the shift
   */
  private paint(
    name: LayerName,
    color: string,
    content: readonly Node2D[],
    draw?: Draw
  ): void {
    const { canvas, context } = this.layers[name];
    const { origin } = this.view!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.translate(-origin.x, -origin.y);
    draw?.(context);
    context.translate(-this.shift.x, -this.shift.y);
    content.forEach(node => this.renderer.drawInPlace(context, node));
    context.restore();
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'source-over';
  }

  /** From the clouds in the back to the controls in front */
  private combine(): void {
    const { all, still, clouds, tags, effects, controls } = this.layers;
    const { context } = all;
    context.drawImage(still.canvas, 0, 0);
    context.globalCompositeOperation = 'destination-over';
    context.drawImage(clouds.canvas, 0, 0);
    context.globalCompositeOperation = 'source-over';
    context.drawImage(tags.canvas, 0, 0);
    context.drawImage(effects.canvas, 0, 0);
    context.drawImage(controls.canvas, 0, 0);
  }
}
