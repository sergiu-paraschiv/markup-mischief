import { describe, expect, it, vi } from 'vitest';
import { Vector } from '@engine/core';
import { CanvasItem, Node2D } from '@engine/elements';
import { CanvasRenderer } from '@engine/renderer';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

class Overlay extends Node2D {
  constructor(
    position: Vector,
    private w = 20,
    private h = 10,
    attributes: string[] = []
  ) {
    super(position);
    const div = document.createElement('div');
    div.style.width = `${w}px`;
    div.style.height = `${h}px`;
    attributes.forEach(name => div.setAttribute(name, 'true'));
    this.attachedDOM = div;
  }
  get dom() {
    return this.attachedDOM!;
  }
  override get width() {
    return this.w;
  }
  override get height() {
    return this.h;
  }
}

describe('Canvas setup', () => {
  it('sizes the canvas by viewport and its box by zoom', () => {
    const { canvas, renderer, root } = new Stage(100, 50, { zoom: 2 });
    expect([canvas.width, canvas.height]).toEqual([100, 50]);
    expect([canvas.style.width, canvas.style.height]).toEqual([
      '200px',
      '100px',
    ]);
    expect(canvas.style.imageRendering).toBe('pixelated');
    expect(root.style.isolation).toBe('isolate');
    expect(renderer.getElement()).toBe(canvas);
    renderer.setZoom(3);
    renderer.setViewport(v(100, 50));
    expect(canvas.style.width).toBe('300px');
  });

  it('converts between page and game coordinates', () => {
    const { canvas, renderer, root } = new Stage(100, 50, { zoom: 2 });
    root.style.left = '30px';
    root.style.top = '10px';
    expect(canvas.getBoundingClientRect().left).toBe(30);
    expect(renderer.globalToLocalPoint(v(50, 31))).toEqual(v(10, 11));
    expect(renderer.localToGlobalPoint(v(10, 10))).toEqual(v(20, 20));
  });

  it('needs a 2D context', () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(null);
    expect(
      () => new CanvasRenderer(canvas, document.createElement('div'), 1)
    ).toThrow('could not be obtained');
  });
});

describe('Attached DOM elements', () => {
  it('sit exactly over their node on the page', () => {
    const stage = new Stage(200, 100, { zoom: 2 });
    stage.root.style.left = '30px';
    const overlay = new Overlay(v(15, 7));
    stage.scene.addChild(new Node2D(v(10, 5), [overlay]));
    stage.render();
    expect(overlay.dom.parentElement).toBe(stage.root);
    const box = overlay.dom.getBoundingClientRect();
    expect([box.left, box.top, box.width, box.height]).toEqual([
      30 + 25 * 2,
      12 * 2,
      20 * 2,
      10 * 2,
    ]);
    overlay.position = v(0, 0);
    stage.render();
    expect(overlay.dom.getBoundingClientRect().left).toBe(30 + 10 * 2);
  });

  it('leave the page when hidden or removed, and come back', () => {
    const stage = new Stage(100, 100);
    const overlay = new Overlay(v(0, 0));
    stage.scene.addChild(overlay);
    stage.render();
    overlay.isVisible = false;
    stage.render();
    expect(overlay.dom.isConnected).toBe(false);
    overlay.isVisible = true;
    stage.render();
    expect(overlay.dom.isConnected).toBe(true);
    overlay.remove();
    stage.render();
    expect(overlay.dom.isConnected).toBe(false);
  });

  it('stay inside a parent element they already have', () => {
    const stage = new Stage(100, 100);
    const form = document.createElement('form');
    document.body.appendChild(form);
    const overlay = new Overlay(v(5, 5));
    form.appendChild(overlay.dom);
    stage.scene.addChild(overlay);
    stage.render();
    expect(overlay.dom.parentElement).toBe(form);
    overlay.remove();
    stage.render();
    expect(overlay.dom.parentElement).toBe(form);
  });

  it('are not moved with data-no-auto-position', () => {
    const stage = new Stage(100, 100);
    const overlay = new Overlay(v(40, 40), 20, 10, ['data-no-auto-position']);
    stage.scene.addChild(overlay);
    stage.render(2);
    expect(overlay.dom.style.left).toBe('');
    expect(overlay.dom.style.display).toBe('block');
  });

  it('work for items without a position', () => {
    const stage = new Stage(100, 100);
    const item = new CanvasItem();
    item.attachedDOM = document.createElement('p');
    stage.scene.addChild(item);
    stage.render();
    expect(item.attachedDOM.style.left).toBe('0px');
  });

  it('follow cached elements too', () => {
    class CachedOverlay extends Overlay {
      override cacheable = true;
      override get cacheKey() {
        return 'cached-overlay';
      }
    }
    const stage = new Stage(100, 100);
    const overlay = new CachedOverlay(v(8, 9));
    stage.scene.addChild(overlay);
    stage.render(2);
    expect(overlay.dom.style.left).toBe('8px');
  });
});

describe('Masking DOM elements behind menus', () => {
  const visibleAt = (
    stage: Stage,
    element: HTMLElement,
    x: number,
    y: number
  ) =>
    document.elementsFromPoint(x, y).includes(element) &&
    stage.root.contains(element);

  const setup = (maskAt: Vector, zoom = 1) => {
    const stage = new Stage(200, 100, { zoom });
    const text = new Overlay(v(10, 10), 60, 20);
    const button = new Overlay(v(10, 40), 60, 20, ['data-interactive']);
    const mask = new Overlay(maskAt, 100, 60, ['data-mask']);
    mask.dom.style.pointerEvents = 'none';
    [text, button, mask].forEach(o => stage.scene.addChild(o));
    stage.render(2);
    return { stage, text, button, mask };
  };

  it.each([1, 2])('hides only the covered part (zoom %i)', zoom => {
    const { stage, text, button } = setup(v(40, 0), zoom);
    expect(visibleAt(stage, text.dom, 20 * zoom, 20 * zoom)).toBe(true);
    expect(visibleAt(stage, text.dom, 60 * zoom, 20 * zoom)).toBe(false);
    expect(button.dom.style.clipPath).toBe('');
  });

  it.each([1, 2])('can hide just the top (zoom %i)', zoom => {
    const { stage, text } = setup(v(0, -45), zoom);
    expect(visibleAt(stage, text.dom, 20 * zoom, 12 * zoom)).toBe(false);
    expect(visibleAt(stage, text.dom, 20 * zoom, 18 * zoom)).toBe(true);
  });

  it('leaves elements outside the mask alone', () => {
    const { text } = setup(v(100, 0));
    expect(text.dom.style.clipPath).toBe('');
  });

  it('shows everything again once the mask is gone', () => {
    const { stage, text, mask } = setup(v(40, 0));
    expect(text.dom.style.clipPath).toContain('polygon');
    mask.remove();
    stage.render(2);
    expect(text.dom.style.clipPath).toBe('');
  });

  it('is hidden behind every mask that covers it', () => {
    const { stage, text } = setup(v(50, 0));
    const second = new Overlay(v(10, 0), 20, 60, ['data-mask']);
    second.dom.style.pointerEvents = 'none';
    stage.scene.addChild(second);
    stage.render(2);
    expect([15, 40, 60].map(x => visibleAt(stage, text.dom, x, 20))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('is not hidden in front of the mask, like the text of a menu', () => {
    const { stage, text, mask } = setup(v(0, 0));
    const front = new Overlay(v(20, 15), 30, 10);
    mask.addChild(front);
    stage.render(2);
    expect(front.dom.style.clipPath).toBe('');
    expect(visibleAt(stage, front.dom, 30, 20)).toBe(true);
    expect(visibleAt(stage, text.dom, 30, 20)).toBe(false);
  });

  it('hide everything they cover, also where they overlap', () => {
    const stage = new Stage(100, 60);
    const text = new Overlay(v(0, 0), 100, 60);
    const masks = [
      [v(10, 10), 40, 30],
      [v(30, 20), 40, 30],
      [v(35, 5), 10, 50],
    ] as const;
    stage.scene.addChild(text);
    masks.forEach(([position, w, h]) => {
      const mask = new Overlay(position, w, h, ['data-mask']);
      mask.dom.style.pointerEvents = 'none';
      stage.scene.addChild(mask);
    });
    stage.render(2);
    for (let x = 2.5; x < 100; x += 5) {
      for (let y = 2.5; y < 60; y += 5) {
        const covered = masks.some(
          ([p, w, h]) => x > p.x && x < p.x + w && y > p.y && y < p.y + h
        );
        expect(visibleAt(stage, text.dom, x, y), `${x},${y}`).toBe(!covered);
      }
    }
  });
});

describe('Render loop', () => {
  it('counts drawn items of the previous frame', () => {
    const stage = new Stage(10, 10);
    stage.scene.addChild(new Node2D(v(0, 0), [new Node2D()]));
    stage.render(2);
    expect(stage.renderer.getRenderStats()).toEqual({
      renderCount: 2,
      cacheHitCount: 0,
    });
  });

  it('renders an empty canvas without a scene', () => {
    const canvas = document.createElement('canvas');
    const stage = new Stage(2, 1);
    const renderer = new CanvasRenderer(canvas, stage.root, 1);
    renderer.setViewport(v(2, 1));
    renderer.start(100_000);
    expect(() => stage.render(3)).not.toThrow();
  });
});
