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
});
