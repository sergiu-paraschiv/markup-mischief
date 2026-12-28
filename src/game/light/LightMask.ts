import { Query, type Scene, type Vector } from '@engine/core';
import { type Node2D, Sprite } from '@engine/elements';
import type { CanvasRenderer } from '@engine/renderer';
import { Character, Platform, Tag } from '@game/entities';
import { Magnifier } from '@gui';
import LevelGuide from '../scenes/level/LevelGuide';
import type { PlaceLight } from '../scenes/level/places';
import SolutionBoard from '../scenes/level/SolutionBoard';
import Sky from '../scenes/menu/island/Sky';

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

/** What can be seen of the scene */
export interface View {
  width: number;
  height: number;
  origin: Vector;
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

/** A small picture of what is where, in a few colours */
export default class LightMask {
  private readonly layers = Object.fromEntries(
    LAYERS.map(name => [name, createLayer()])
  ) as Record<LayerName, ReturnType<typeof createLayer>>;
  /** Of what the layers show that never change */
  private view: (View & { scene: Scene }) | undefined;
  private controls: string | undefined;
  private restedSince = 0;

  constructor(private readonly renderer: CanvasRenderer) {}

  get canvas(): HTMLCanvasElement {
    return this.layers.all.canvas;
  }

  /** @param now In seconds */
  update(scene: Scene, light: PlaceLight, view: View, now: number): void {
    const isNew = this.resize(scene, view);
    const { origin } = view;
    if (isNew) {
      const pictures = light.solid.filter(node => node instanceof Sprite);
      this.paint('still', origin, COLORS.thing, [
        ...pictures,
        ...Query.childrenByType(Platform, scene),
      ]);
    }

    const controls: Node2D[] = [
      ...Query.childrenByType(Magnifier, scene),
      ...Query.childrenByType(SolutionBoard, scene),
    ];
    // A balloon can come and go at any time
    const summary = controls
      .map(({ position: { x, y }, width, height, isVisible }) =>
        [x, y, width, height, isVisible].join()
      )
      .join(';');
    const hasRested = now - this.restedSince >= REST;
    if (isNew || hasRested || summary !== this.controls) {
      this.controls = summary;
      this.paint('controls', origin, COLORS.control, controls);
    }
    if (isNew || hasRested) {
      this.restedSince = now;
      this.paint('clouds', origin, COLORS.cloud, context =>
        Query.childrenByType(Sky, scene).forEach(sky => sky.drawClouds(context))
      );
    }

    const characters = Query.childrenByType(Character, scene);
    this.paint(
      'effects',
      origin,
      COLORS.control,
      characters.flatMap(({ effects }) => effects)
    );
    this.paint('all', origin, COLORS.thing, [
      ...light.solid.filter(node => !(node instanceof Sprite)),
      ...characters.map(({ figure }) => figure),
      ...Query.childrenByType(LevelGuide, scene).map(({ figure }) => figure),
    ]);
    this.paint('tags', origin, COLORS.tag, [
      ...Query.childrenByType(Tag, scene),
    ]);
    this.combine();
  }

  /** @returns Whether everything has to be drawn again */
  private resize(scene: Scene, { width, height, origin }: View): boolean {
    const { view } = this;
    if (
      view?.scene === scene &&
      view.width === width &&
      view.height === height &&
      view.origin.x === origin.x &&
      view.origin.y === origin.y
    ) {
      return false;
    }
    this.view = { scene, width, height, origin };
    for (const name of LAYERS) {
      const { canvas } = this.layers[name];
      canvas.width = width;
      canvas.height = height;
    }
    return true;
  }

  /** Draws in positions of the scene, and then makes all of it one colour */
  private paint(
    name: LayerName,
    origin: Vector,
    color: string,
    content: Node2D[] | ((context: CanvasRenderingContext2D) => void)
  ): void {
    const { canvas, context } = this.layers[name];
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.translate(-origin.x, -origin.y);
    if (typeof content === 'function') {
      content(context);
    } else {
      content.forEach(node => this.renderer.drawInPlace(context, node));
    }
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
