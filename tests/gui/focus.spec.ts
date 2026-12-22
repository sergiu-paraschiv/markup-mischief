import { beforeEach, describe, expect, it } from 'vitest';
import { Vector } from '@engine/core';
import {
  Button,
  Group,
  Input,
  moveFocus,
  Text,
  type FocusDirection,
  type SpriteButton,
} from '@gui';
import { mount, setUpGui, useDevice } from '@tests/helpers/gui';

beforeEach(async () => {
  await setUpGui();
  useDevice('computer');
});

const at = (x: number, y: number, label: string) =>
  new Button(new Vector(x, y), new Text(label), 'secondary');

/**
 * A        B
 * [ name     ]
 *      C
 */
function setup() {
  const [a, b, c] = [at(0, 0, 'A'), at(100, 2, 'B'), at(50, 90, 'C')];
  const name = new Input(new Vector(0, 35), {
    width: 140,
    placeholder: 'name',
  });
  const root = new Group(new Vector(), new Vector(150, 120), [c, b, a, name]);
  mount(root, 220, 200);
  const elements = new Map<Element, string>([
    [a.getButtonElement(), 'A'],
    [b.getButtonElement(), 'B'],
    [c.getButtonElement(), 'C'],
    [name.getInputElement(), 'name'],
  ]);
  const go = (from: SpriteButton | Input, ...way: FocusDirection[]) => {
    (from instanceof Input
      ? from.getInputElement()
      : from.getButtonElement()
    ).focus();
    return way.map(direction => {
      expect(moveFocus(root, direction)).toBe(true);
      return elements.get(document.activeElement!);
    });
  };
  return { root, a, b, c, name, go };
}

describe('moveFocus', () => {
  it('goes along a row, and stops at its ends', () => {
    const { a, go } = setup();
    expect(go(a, 'right', 'right', 'left', 'left')).toEqual([
      'B',
      'B',
      'A',
      'A',
    ]);
  });

  it('goes to the next row, and stops at the last one', () => {
    const { a, go } = setup();
    expect(go(a, 'up', 'down', 'down', 'down', 'up')).toEqual([
      'A',
      'name',
      'C',
      'C',
      'name',
    ]);
  });

  it('goes to the nearest in the row', () => {
    const { b, name, go } = setup();
    name.isVisible = false;
    expect(go(b, 'down', 'up')[0]).toBe('C');
  });

  it('leaves the sides to the cursor in a text', () => {
    const { name, go } = setup();
    expect(go(name, 'left', 'right')).toEqual(['name', 'name']);
  });

  it('skips what is disabled', () => {
    const { a, b, go } = setup();
    b.setDisabled(true);
    expect(go(a, 'right')).toEqual(['A']);
  });

  it('tells when nothing had the focus', () => {
    const { root } = setup();
    (document.activeElement as HTMLElement).blur();
    expect(moveFocus(root, 'down')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to what is beside it on another board, and down its column', () => {
    // [      ]  X
    // [ main ]  Y
    //   low     Z
    //             out
    const size = (width: number, height: number) => ({
      size: new Vector(width, height),
    });
    const sized = (x: number, y: number, name: string, w = 30, h = 20) =>
      new Button(new Vector(x, y), new Text(name), 'primary', size(w, h));
    const main = sized(0, 5, 'main', 100, 50);
    const low = sized(30, 62, 'low');
    const others = [
      sized(110, 0, 'X'),
      sized(110, 30, 'Y'),
      sized(110, 60, 'Z'),
      sized(125, 90, 'out'),
    ];
    const root = new Group(new Vector(), new Vector(160, 120), [
      main,
      low,
      ...others,
    ]);
    mount(root, 220, 200);
    const go = (from: Button, ...way: FocusDirection[]) => {
      from.getButtonElement().focus();
      return way.map(direction => {
        moveFocus(root, direction);
        return document.activeElement!.getAttribute('aria-label');
      });
    };
    expect(go(main, 'down', 'right', 'left', 'up')).toEqual([
      'low',
      'Z',
      'low',
      'main',
    ]);
    // Neither is in its row, and the second one is nearer
    expect(go(main, 'right', 'left')).toEqual(['Y', 'main']);
    expect(go(others[0], 'down', 'down', 'down', 'down')).toEqual([
      'Y',
      'Z',
      'out',
      'out',
    ]);
    expect(go(others[0], 'right', 'up')).toEqual(['X', 'X']);
  });
});
