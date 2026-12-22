import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Element, Event, Vector } from '@engine/core';
import {
  CursorManager,
  InputDevice,
  Keyboard,
  KeyAction,
  KeyboardInputEvent,
  Mouse,
  MouseButton,
  MouseButtonAction,
  MouseInputEvent,
  MouseMoveEvent,
  TouchButton,
} from '@engine/input';

let root: Element;
let container: HTMLElement;

beforeEach(() => {
  root = new Element([new Element()]);
  container = document.createElement('div');
});

describe('InputDevice', () => {
  it('does nothing without a root and broadcasts to it once set', () => {
    const device = new InputDevice();
    const onRoot = vi.fn();
    const onChild = vi.fn();
    root.on(Event, onRoot);
    root.children[0].on(Event, onChild);
    device.dispatchEvent(new Event());
    expect(onRoot).not.toHaveBeenCalled();
    device.setRootElement(root);
    device.dispatchEvent(new Event());
    expect(onRoot).toHaveBeenCalledOnce();
    expect(onChild).toHaveBeenCalledOnce();
  });
});

describe('Keyboard and TouchButton', () => {
  const record = () => {
    const seen: [string, KeyAction][] = [];
    root.on(KeyboardInputEvent, e => void seen.push([e.key, e.action]));
    return seen;
  };

  it('turns DOM key events into input events', () => {
    const seen = record();
    new Keyboard(container).setRootElement(root);
    container.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    container.dispatchEvent(new KeyboardEvent('keyup', { key: 'a' }));
    expect(seen).toEqual([
      ['a', KeyAction.DOWN],
      ['a', KeyAction.UP],
    ]);
  });

  it('emulates the same events from touch buttons', () => {
    const seen = record();
    const touch = new TouchButton();
    touch.setRootElement(root);
    touch.pressKey('ArrowLeft');
    touch.releaseKey('ArrowLeft');
    expect(seen).toEqual([
      ['ArrowLeft', KeyAction.DOWN],
      ['ArrowLeft', KeyAction.UP],
    ]);
  });
});

describe('Mouse', () => {
  const half = (p: Vector) => new Vector(p.x / 2, p.y / 2);

  it.each([
    [0, MouseButton.LEFT],
    [1, MouseButton.WHEEL],
    [2, MouseButton.RIGHT],
  ])('reports DOM button %i with local coordinates', (dom, button) => {
    const onInput = vi.fn();
    root.on(MouseInputEvent, e => onInput(e.button, e.action, e.point));
    new Mouse(container, half).setRootElement(root);
    const init = { button: dom, clientX: 40, clientY: 20 };
    container.dispatchEvent(new MouseEvent('mousedown', init));
    container.dispatchEvent(new MouseEvent('mouseup', init));
    expect(onInput.mock.calls).toEqual([
      [button, MouseButtonAction.DOWN, new Vector(20, 10)],
      [button, MouseButtonAction.UP, new Vector(20, 10)],
    ]);
  });

  it('ignores extra mouse buttons', () => {
    const onInput = vi.fn();
    root.on(MouseInputEvent, onInput);
    new Mouse(container, half).setRootElement(root);
    container.dispatchEvent(new MouseEvent('mousedown', { button: 4 }));
    expect(onInput).not.toHaveBeenCalled();
  });

  it('reports moves and remembers the last position', () => {
    const onMove = vi.fn();
    root.on(MouseMoveEvent, e => onMove(e.point));
    new Mouse(container, half).setRootElement(root);
    container.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 10, clientY: 8 })
    );
    expect(onMove).toHaveBeenCalledExactlyOnceWith(new Vector(5, 4));
    expect(Mouse.getLastPosition()).toEqual(new Vector(5, 4));
  });
});

describe('CursorManager', () => {
  it('sets and resets the canvas cursor', () => {
    const canvas = document.createElement('canvas');
    const cursor = new CursorManager(canvas);
    expect(cursor.getCursor()).toBe('default');
    cursor.setCursor('pointer');
    cursor.setCursor('pointer');
    expect(canvas.style.cursor).toBe('pointer');
    cursor.reset();
    expect(canvas.style.cursor).toBe('default');
    expect(cursor.getCursor()).toBe('default');
  });
});
