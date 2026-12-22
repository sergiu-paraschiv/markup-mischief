import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import {
  globalCanvasPool,
  type CanvasPurpose,
} from '@src/engine/renderer/CanvasPool';
import { globalRenderCache } from '@src/engine/renderer/RenderCache';
import {
  canvasFrom,
  pixelAt,
  readPixels,
  solid,
  textureFrom,
} from '@tests/helpers/pixels';
import { OffscreenCanvas } from '@tests/helpers/oldBrowser';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

class Panel extends Node2D {
  constructor(
    position: Vector,
    private key: string,
    children: Node2D[],
    private w = 4,
    private h = 1
  ) {
    super(position, children);
    this.cacheable = true;
  }
  override get cacheKey() {
    return this.key;
  }
  override get width() {
    return this.w;
  }
  override get height() {
    return this.h;
  }
}

beforeEach(() => globalRenderCache.clear());

describe('Cached elements', () => {
  const panel = (position = v(1, 0)) =>
    new Panel(position, 'p', [
      new Sprite(solid('R', 1, 1)),
      new Sprite(solid('G', 1, 1), v(2, 0)),
    ]);

  it('looks the same on the first, drawn frame and on later, cached ones', () => {
    const stage = new Stage(6, 1);
    stage.scene.addChild(panel());
    expect(stage.render().pixels()).toEqual(['.R.G..']);
    expect(stage.render().pixels()).toEqual(['.R.G..']);
    expect(globalRenderCache.getStats()).toMatchObject({ size: 1 });
  });

  it('draws once and copies afterwards', () => {
    const stage = new Stage(6, 1);
    stage.scene.addChild(panel());
    stage.render(3);
    // Stats are for the frame before the last one: one copy, no drawing.
    expect(stage.renderer.getRenderStats()).toEqual({
      renderCount: 0,
      cacheHitCount: 1,
    });
  });

  it('follows its parent and its own position while cached', () => {
    const stage = new Stage(8, 1);
    const child = panel(v(1, 0));
    const parent = new Node2D(v(1, 0), [child]);
    stage.scene.addChild(parent);
    expect(stage.render().pixels()).toEqual(['..R.G...']);
    parent.position = v(2, 0);
    child.position = v(2, 0);
    expect(stage.render().pixels()).toEqual(['....R.G.']);
  });

  it('snaps to whole pixels like everything else', () => {
    const stage = new Stage(6, 2);
    stage.scene.addChild(panel(v(1.6, 0.6)));
    expect(stage.render().pixels()).toEqual(['.R.G..', '......']);
    expect(stage.render().pixels()).toEqual(['.R.G..', '......']);
  });

  it('draws again after its key changes', () => {
    const stage = new Stage(6, 1);
    const child = panel(v(0, 0));
    stage.scene.addChild(child);
    stage.render();
    child['key'] = 'q';
    child.addChild(new Sprite(solid('B', 1, 1), v(3, 0)));
    expect(stage.render().pixels()).toEqual(['R.GB..']);
  });

  it('is drawn normally without a key', () => {
    const stage = new Stage(6, 1);
    const child = panel(v(0, 0));
    child['key'] = '';
    stage.scene.addChild(child);
    expect(stage.render(2).pixels()).toEqual(['R.G...']);
    expect(globalRenderCache.getStats().size).toBe(0);
  });

  it('does not draw anything below a cached element, at any level', () => {
    const stage = new Stage(4, 1);
    const leaf = new Sprite(solid('R', 1, 1));
    const root = new Panel(v(0, 0), 'deep', [new Node2D(v(0, 0), [leaf])]);
    stage.scene.addChild(root);
    stage.render();
    leaf.texture = solid('G', 1, 1);
    expect(stage.render(2).pixels()).toEqual(['R...']);
    expect(stage.renderer.getRenderStats().renderCount).toBe(0);
  });

  it('works inside another cached element', () => {
    const stage = new Stage(6, 1);
    const outer = new Panel(v(1, 0), 'outer', [panel(v(1, 0))], 5);
    stage.scene.addChild(outer);
    expect(stage.render().pixels()).toEqual(['..R.G.']);
    expect(stage.render().pixels()).toEqual(['..R.G.']);
  });

  it('shows items that draw themselves in the right place', () => {
    class Dot extends Node2D {
      override draw(context: CanvasRenderingContext2D) {
        context.fillStyle = '#ff0000';
        context.fillRect(this.position.x, this.position.y, 1, 1);
      }
    }
    const stage = new Stage(6, 1);
    stage.scene.addChild(new Panel(v(2, 0), 'dot', [new Dot(v(1, 0))]));
    expect(stage.render().pixels()).toEqual(['...R..']);
    expect(stage.render().pixels()).toEqual(['...R..']);
  });

  it('applies the opacity of a cached element once', () => {
    const stage = new Stage(4, 1);
    const child = panel(v(0, 0));
    child.opacity = 0.5;
    stage.scene.addChild(child);
    expect(
      Math.round(pixelAt(stage.render().canvas, 0, 0)[3] / 64) * 0.25
    ).toBe(0.5);
  });

  it('keeps the depth order of children in the cache', () => {
    const stage = new Stage(4, 1);
    const child = new Panel(v(0, 0), 'depth', []);
    child.addChild(new Sprite(solid('G', 1, 1)), 5);
    child.addChild(new Sprite(solid('R', 1, 1)), 1);
    stage.scene.addChild(child);
    expect(stage.render().pixels()).toEqual(['G...']);
  });

  it('leaves a translated element where it is', () => {
    const stage = new Stage(6, 1);
    const child = panel(v(0, 0));
    child.translation = v(1, 0);
    stage.scene.addChild(child);
    stage.render();
    expect(stage.render().pixels()).toEqual(['.R.G..']);
  });
});

describe('RenderCache', () => {
  const image = canvasFrom(['RG']);

  it('keeps its own copy of the image', () => {
    const source = canvasFrom(['RG']);
    globalRenderCache.set('a', source, 2, 1);
    source.getContext('2d')!.clearRect(0, 0, 2, 1);
    expect(readPixels(globalRenderCache.get('a')!)).toEqual(['RG']);
    expect(globalRenderCache.get('b')).toBeNull();
  });

  it('renders once per key', () => {
    const first = globalRenderCache.renderAndCache('a', 2, 1, image);
    expect(
      globalRenderCache.renderAndCache('a', 2, 1, canvasFrom(['BB']))
    ).toBe(first);
    expect(readPixels(first)).toEqual(['RG']);
  });

  it('forgets one key or all of them', () => {
    globalRenderCache.set('a', image, 2, 1);
    globalRenderCache.set('b', image, 2, 1);
    globalRenderCache.invalidate('a');
    expect(globalRenderCache.get('a')).toBeNull();
    globalRenderCache.clear();
    expect(globalRenderCache.getStats()).toEqual({
      size: 0,
      totalHits: 0,
      averageAge: 0,
    });
  });

  it('builds keys from size and properties', () => {
    const { generateKey } = globalRenderCache.constructor as unknown as {
      generateKey: (
        id: string,
        w: number,
        h: number,
        ...p: unknown[]
      ) => string;
    };
    expect(generateKey('btn', 10, 20, 'red', true)).toBe('btn:10x20:red:true');
  });

  it('drops an entry unused for over five seconds when full', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    for (let i = 0; i < 100; i += 1)
      globalRenderCache.set(`k${i}`, image, 2, 1);
    now.mockReturnValue(6000);
    globalRenderCache.set('new', image, 2, 1);
    expect(globalRenderCache.getStats().size).toBe(100);
    expect(globalRenderCache.get('k0')).toBeNull();
  });

  it('holds at most 100 pictures', () => {
    // The first eviction score is Infinity / Infinity, and nothing beats NaN.

    vi.spyOn(performance, 'now').mockReturnValue(0);
    for (let i = 0; i < 150; i += 1)
      globalRenderCache.set(`k${i}`, image, 2, 1);
    expect(globalRenderCache.getStats().size).toBe(100);
  });
});

describe('CanvasPool', () => {
  beforeEach(() => globalCanvasPool.releaseAll());

  it.each<CanvasPurpose>([
    'default',
    'cache',
    'fill-color',
    'mask',
    'clip',
    'result',
  ])('hands back a clean canvas for "%s"', purpose => {
    const first = globalCanvasPool.getCanvas(3, 2, purpose);
    first.context.fillRect(0, 0, 3, 2);
    globalCanvasPool.releaseCanvas(first.canvas);
    const second = globalCanvasPool.getCanvas(3, 2, purpose);
    expect(second.canvas).toBe(first.canvas);
    expect(readPixels(second.canvas)).toEqual(['...', '...']);
    expect(second.context.imageSmoothingEnabled).toBe(false);
  });

  it('never hands out a canvas that is in use', () => {
    const a = globalCanvasPool.getCanvas(5, 5);
    const b = globalCanvasPool.getCanvas(5, 5);
    expect(a.canvas).not.toBe(b.canvas);
    globalCanvasPool.releaseAll();
    expect(globalCanvasPool.getCanvas(5, 5).canvas).toBe(a.canvas);
  });

  it('resets transforms and blend modes', () => {
    const { context } = globalCanvasPool.getCanvas(4, 4);
    context.scale(-1, 1);
    context.globalCompositeOperation = 'destination-in';
    globalCanvasPool.releaseAll();
    const again = globalCanvasPool.getCanvas(4, 4).context;
    expect(again).toBe(context);
    expect(again.getTransform().isIdentity).toBe(true);
    expect(again.globalCompositeOperation).toBe('source-over');
  });

  it('keeps at most ten canvases per size and counts them', () => {
    const before = globalCanvasPool.getStats();
    for (let i = 0; i < 12; i += 1) globalCanvasPool.getCanvas(7, 7);
    const after = globalCanvasPool.getStats();
    expect(after.totalCanvases - before.totalCanvases).toBe(10);
    expect(after.inUse).toBe(before.inUse + 10);
    expect(after.available).toBe(after.totalCanvases - after.inUse);
    globalCanvasPool.releaseCanvas(new OffscreenCanvas(1, 1));
  });

  it('is fully released after every frame', () => {
    const stage = new Stage(2, 1);
    const sprite = new Sprite(textureFrom(['RG']));
    sprite.clipRegion = { x: 0, y: 0, width: 1, height: 1 };
    stage.scene.addChild(sprite);
    stage.render();
    expect(globalCanvasPool.getStats().inUse).toBe(0);
  });
});
