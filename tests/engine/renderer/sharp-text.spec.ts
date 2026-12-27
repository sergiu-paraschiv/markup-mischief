import { beforeEach, describe, expect, it } from 'vitest';
import { Scene, Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createTexture, Magnifier, Text, Window } from '@gui';
import { setUpGui, useDevice } from '@tests/helpers/gui';
import { readRGBA } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

beforeEach(async () => {
  await setUpGui();
  useDevice('computer');
});

interface Options {
  scale?: number;
  zoom?: number;
  /** Of the screen. Without it, nothing is told to the renderer. */
  ratio?: number;
}

function show(node: Node2D, { scale = 1, zoom = 1, ratio }: Options): Stage {
  const magnifier = new Magnifier(node, scale);
  magnifier.position = v(7, 5);
  const stage = new Stage(300, 200, { scene: new Scene([magnifier]), zoom });
  if (ratio) stage.renderer.setDevicePixelRatio(ratio);
  return stage.render(2);
}

/** What is shown over the canvas */
const picturesOf = ({ root, canvas }: Stage) =>
  [...root.querySelectorAll('canvas')].filter(other => other !== canvas);
const isEmpty = (canvas: HTMLCanvasElement) =>
  readRGBA(canvas).every(value => value === 0);
/** How big its pixels are on the screen */
const pixelSize = (picture: HTMLCanvasElement, ratio: number) =>
  (picture.getBoundingClientRect().width / picture.width) * ratio;

describe('Text where pixels would not be equally big', () => {
  it.each([
    // The place asks for the first number, and gets the second one
    [{ scale: 1.25, zoom: 2.4, ratio: 1.25 }, 3.75, 4],
    [{ scale: 1.25, zoom: 4.04, ratio: 1 }, 5.05, 5],
    [{ scale: 1.25, zoom: 2.94, ratio: 1 }, 3.675, 3],
    [{ scale: 1.5, zoom: 1.1, ratio: 2.625 }, 4.33, 4],
    [{ scale: 1.6, zoom: 0.8, ratio: 1 }, 1.28, 1],
    [{ scale: 1, zoom: 2.5, ratio: 1 }, 2.5, 2],
    [{ scale: 1.5, zoom: 2, ratio: 1 }, 3, 3],
  ])('gets whole pixels of the screen (%o)', (options, wanted, size) => {
    const text = new Text('Ahoy');
    const { scale, zoom, ratio } = options;
    expect(scale * zoom * ratio).toBeCloseTo(wanted, 1);
    const stage = show(text, options);
    expect(isEmpty(stage.canvas)).toBe(true);
    const [picture, ...others] = picturesOf(stage);
    expect(others).toHaveLength(0);
    expect(pixelSize(picture, ratio)).toBeCloseTo(size, 2);

    // All edges are between two pixels, and it stays in the middle
    const box = picture.getBoundingClientRect();
    for (const edge of [box.left, box.top]) {
      const pixels = edge * ratio;
      expect(Math.abs(pixels - Math.round(pixels))).toBeLessThan(0.05);
    }
    const middle = (7 + (text.width * scale) / 2) * zoom;
    expect(Math.abs(box.left + box.width / 2 - middle)).toBeLessThan(1);
    const line = (5 + text.middle * scale) * zoom;
    const shownLine = box.top + (text.middle * size) / ratio;
    expect(Math.abs(shownLine - line)).toBeLessThan(1);
  });

  it('looks the same as on the canvas', () => {
    const normal = new Stage(60, 20, { scene: new Scene([new Text('Ahoy')]) });
    normal.render(2);
    const stage = show(new Text('Ahoy'), { scale: 1.25, ratio: 1 });
    const [picture] = picturesOf(stage);
    const { width, height } = picture;
    expect(isEmpty(picture)).toBe(false);
    expect([...readRGBA(picture)]).toEqual([
      ...readRGBA(normal.canvas, 0, 0, width, height),
    ]);
    expect(picture.style.imageRendering).toBe('pixelated');
    // Neither for the mouse nor for screen readers
    expect(picture.style.pointerEvents).toBe('none');
    expect(picture.getAttribute('aria-hidden')).toBe('true');
  });

  it('is drawn on the canvas where everything fits', () => {
    for (const options of [
      { scale: 2, zoom: 3, ratio: 1 },
      { scale: 1, zoom: 4 / 3, ratio: 1.5 },
      // Too small for any whole size
      { scale: 1.2, zoom: 0.5, ratio: 1 },
      // Nobody has asked for it
      { scale: 1.25, zoom: 2.4 },
    ]) {
      const stage = show(new Text('Ahoy'), options);
      expect(picturesOf(stage), JSON.stringify(options)).toHaveLength(0);
      expect(isEmpty(stage.canvas)).toBe(false);
    }
  });

  it('stays in a picture that it is a part of', () => {
    const text = new Text('Ahoy');
    text.isAlwaysPixels = true;
    const stage = show(text, { scale: 1.25, ratio: 1 });
    expect(picturesOf(stage)).toHaveLength(0);
    expect(isEmpty(stage.canvas)).toBe(false);
  });

  it('changes and disappears with its node', () => {
    const text = new Text('Ahoy');
    const stage = show(text, { scale: 1.25, ratio: 1 });
    const [picture] = picturesOf(stage);
    const before = [...readRGBA(picture)];
    text.fillColor = '#ff0000';
    stage.render();
    expect(picturesOf(stage)).toEqual([picture]);
    expect([...readRGBA(picture)]).not.toEqual(before);

    const { width } = picture;
    text.setText('Ahoy there');
    text.opacity = 0.5;
    stage.render();
    expect(picture.width).toBeGreaterThan(width);
    expect(picture.style.opacity).toBe('0.5');

    text.isVisible = false;
    stage.render();
    expect(picturesOf(stage)).toHaveLength(0);
    text.isVisible = true;
    stage.render();
    expect(picturesOf(stage)).toEqual([picture]);
    text.remove();
    stage.render();
    expect(picturesOf(stage)).toHaveLength(0);
  });

  it('can still be read aloud', () => {
    const text = new Text('Ahoy');
    text.isReadAloud = true;
    const stage = show(text, { scale: 1.25, ratio: 1 });
    expect(picturesOf(stage)).toHaveLength(1);
    expect(text.attachedDOM!.isConnected).toBe(true);
    expect(stage.root.textContent).toBe('Ahoy');
  });

  it('is cut where a window is in front, but not in the window', () => {
    const root = new Node2D();
    const behind = new Text('A long text behind');
    behind.position = v(10, 40);
    root.addChild(behind);
    root.addChild(new Window(v(50, 14), v(70, 80), { title: 'HI' }), 5);
    const pictures = picturesOf(show(root, { scale: 1.25, ratio: 1 }));
    const [first, ...others] = pictures;
    expect(first.style.clipPath).toContain('polygon');
    expect(others.length).toBeGreaterThan(0);
    others.forEach(other => expect(other.style.clipPath).toBe(''));
  });
});

describe('Pictures at a scale between two whole numbers', () => {
  it('have no blurred edges and no gaps between them', () => {
    const square = (color: string) =>
      createTexture(3, 3, context => {
        context.fillStyle = color;
        context.fillRect(0, 0, 3, 3);
      });
    const red = square('#ff0000');
    const row = new Node2D(
      v(1, 1),
      [0, 3, 6, 9].map(x => new Sprite(red, v(x, 0)))
    );
    const { canvas } = show(row, { scale: 1.35 });
    const pixels = new Uint32Array(
      new Uint8ClampedArray(readRGBA(canvas)).buffer
    );
    expect(new Set(pixels).size).toBe(2);
    const [left, right] = [1, 13].map(x => 7 + Math.round(x * 1.35));
    const [top, bottom] = [1, 4].map(y => 5 + Math.round(y * 1.35));
    const filled = pixels.filter(pixel => pixel !== 0).length;
    expect(filled).toBe((right - left) * (bottom - top));
  });
});
