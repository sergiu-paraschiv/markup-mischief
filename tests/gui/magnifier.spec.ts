import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Scene, Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import {
  Mouse,
  MouseEnterEvent,
  MouseInteractionManager,
  MouseLeaveEvent,
  MouseMoveEvent,
} from '@engine/input';
import {
  Button,
  FormLayout,
  IconButton,
  Magnifier,
  OptionPicker,
  Panel,
  SlotGrid,
  Text,
  Window,
  wrapWords,
} from '@gui';
import { isUprightPhone } from '@game/screen';
import { cut } from '@src/gui/art/sheets';
import { setUpGui, useDevice } from '@tests/helpers/gui';
import { readRGBA } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);
const SIZE = v(150, 120);

beforeEach(async () => {
  await setUpGui();
  useDevice('computer');
});

/** Shows something at a place, `scale` times as big as normal */
function show(node: Node2D, scale: number, zoom = 1): Stage {
  const magnifier = new Magnifier(node, scale);
  const scene = new Scene([magnifier]);
  const { width, height } = SIZE.mul(scale);
  return new Stage(width, height, { scene, zoom }).render(2);
}

/** Every pixel of a picture as a number */
function getColors({ canvas }: Stage): Uint32Array {
  return new Uint32Array(new Uint8ClampedArray(readRGBA(canvas)).buffer);
}

/** A picture that is only visible where a button is */
function createMasked(): Node2D {
  const group = new Node2D(v(6, 5));
  const shape = new IconButton(v(10, 4), 'settings');
  const picture = new Sprite(cut(512, 11, 32, 12));
  picture.clipRegion = { item: shape, position: v(0, 0) };
  group.addChild(shape);
  group.addChild(picture);
  return group;
}

const NODES: Record<string, () => Node2D> = {
  'a button': () => new Button(v(5, 6), new Text('Start')),
  'item slots': () => new SlotGrid(v(3, 3), { columns: 2, rows: 1 }),
  'a window': () =>
    new Window(v(8, 14), v(110, 80), { title: 'HI', onClose: vi.fn() }),
  'a form': () =>
    new FormLayout(v(2, 2), {
      title: 'A',
      inputs: [],
      mainAction: { label: 'Go', onAction: vi.fn() },
      backAction: vi.fn(),
    }),
  'a clip mask': createMasked,
};

describe('Magnifier', () => {
  it.each(Object.entries(NODES))(
    'shows %s with every pixel bigger, and nothing else changed',
    (_, create) => {
      const normal = getColors(show(create(), 1));
      const bigStage = show(create(), 3);
      const big = getColors(bigStage);
      const { width, height } = bigStage.canvas;
      let different = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const same = Math.floor(y / 3) * SIZE.x + Math.floor(x / 3);
          different += big[y * width + x] === normal[same] ? 0 : 1;
        }
      }
      expect(new Set(normal).size).toBeGreaterThan(3);
      expect(different).toBe(0);
    }
  );

  it('is as big as what it shows', () => {
    const magnifier = new Magnifier(new Panel(v(0, 0), v(30, 20), 'map'), 2);
    expect([magnifier.width, magnifier.height]).toEqual([60, 40]);
  });

  it('says where things are in the scene, also inside of another one', () => {
    const inner = new Node2D(v(3, 4));
    const outer = new Node2D(v(10, 20));
    outer.addChild(inner);
    const magnifier = new Magnifier(outer, 2);
    magnifier.position = v(100, 100);
    expect(outer.position).toEqual(v(120, 140));
    expect(inner.position).toEqual(v(126, 148));
    expect([magnifier.globalScale, inner.globalScale]).toEqual([1, 2]);

    const top = new Magnifier(magnifier, 2);
    expect(inner.position).toEqual(v(252, 296));
    expect(inner.globalScale).toBe(4);
    expect(top.globalScale).toBe(1);
  });

  it('puts page elements exactly over the picture', async () => {
    const button = new Button(v(5, 6), new Text('Start'));
    button.action = vi.fn();
    const stage = show(button, 2, 1.5);
    const element = button.getButtonElement();
    const canvas = stage.canvas.getBoundingClientRect();
    const place = element.getBoundingClientRect();
    expect([
      place.left - canvas.left,
      place.top - canvas.top,
      place.width,
      place.height,
    ]).toEqual([5 * 3, 6 * 3, button.width * 3, button.height * 3]);
    await userEvent.click(element);
    expect(button.action).toHaveBeenCalledTimes(1);
  });

  it('is hit by the mouse where it is seen', () => {
    vi.spyOn(Mouse, 'getLastPosition').mockReturnValue(null);
    const panel = new Panel(v(10, 10), v(20, 20), 'map');
    const manager = new MouseInteractionManager(panel);
    let isHovered = false;
    manager.on(MouseEnterEvent, () => void (isHovered = true));
    manager.on(MouseLeaveEvent, () => void (isHovered = false));
    const { scene } = show(panel, 2);
    const isOver = (x: number, y: number) => {
      const event = new MouseMoveEvent(v(x, y));
      event.target = null;
      scene.dispatchEvent(event);
      return isHovered;
    };
    expect(isOver(19, 30)).toBe(false);
    expect(isOver(21, 30)).toBe(true);
    expect(isOver(59, 59)).toBe(true);
    expect(isOver(61, 59)).toBe(false);
  });

  it('cuts texts of the browser where a window is in front', async () => {
    await setUpGui('crisp');
    const holes = [1, 2].map(scale => {
      const text = new Text('A long text behind');
      text.position = v(10, 40);
      const root = new Node2D();
      root.addChild(text);
      root.addChild(new Window(v(50, 14), v(70, 80)), 5);
      show(root, scale);
      return text.attachedDOM!.style.clipPath;
    });
    expect(holes[0]).toContain('polygon');
    // In the pixels of the element, so it is the same hole
    expect(holes[1]).toBe(holes[0]);
  });
});

describe('Upright phones', () => {
  const turn = (width: number, height: number) => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
  };

  it('are phones that are higher than wide', () => {
    turn(390, 780);
    expect(isUprightPhone()).toBe(false);
    useDevice('phone');
    expect(isUprightPhone()).toBe(true);
    turn(780, 390);
    expect(isUprightPhone()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('break texts between words', () => {
    const wrap = (text: string) => wrapWords(text, 9, line => line.length);
    expect(wrap('one two three four')).toEqual(['one two', 'three', 'four']);
    expect(wrap('unbreakable text')).toEqual(['unbreakable', 'text']);
    expect(wrap('')).toEqual(['']);
  });

  it('can have options below each other', () => {
    const options = ['One', 'Two', 'Three'].map(label => ({
      value: label,
      label,
    }));
    const row = new OptionPicker(options, 'One', vi.fn());
    const column = new OptionPicker(options, 'One', vi.fn(), 'column');
    expect(column.width).toBeLessThan(row.width / 2);
    expect(column.height).toBe(3 * row.height + 2 * 8);
  });
});
