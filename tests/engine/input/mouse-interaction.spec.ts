import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Element, Event, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import {
  Mouse,
  MouseButton,
  MouseButtonAction,
  MouseClickEvent,
  MouseEnterEvent,
  MouseInputEvent,
  MouseInteractionManager,
  MouseLeaveEvent,
  MouseMoveEvent,
} from '@engine/input';

class Area extends Node2D {
  override get width() {
    return 20;
  }
  override get height() {
    return 10;
  }
}

function broadcast(root: Element, event: Event) {
  event.target = null;
  root.dispatchEvent(event);
}
const move = (root: Element, x: number, y: number) =>
  broadcast(root, new MouseMoveEvent(new Vector(x, y)));
const press = (root: Element, action: MouseButtonAction, x = 110, y = 55) =>
  broadcast(
    root,
    new MouseInputEvent(MouseButton.LEFT, action, new Vector(x, y))
  );

function setup() {
  const root = new Element();
  const area = new Area(new Vector(100, 50));
  const manager = new MouseInteractionManager(area);
  root.addChild(area);
  const log: string[] = [];
  manager.on(MouseEnterEvent, () => void log.push('enter'));
  manager.on(MouseLeaveEvent, () => void log.push('leave'));
  manager.on(MouseClickEvent, () => void log.push('click'));
  return { root, area, manager, log };
}

describe('MouseInteractionManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Forget the position left over from other tests.
    vi.spyOn(Mouse, 'getLastPosition').mockReturnValue(null);
  });

  it('reports enter and leave once each', () => {
    const { root, log, manager, area } = setup();
    expect(manager.target).toBe(area);
    move(root, 99, 50);
    move(root, 100, 50);
    move(root, 120, 60);
    move(root, 121, 60);
    move(root, 10, 10);
    expect(log).toEqual(['enter', 'leave']);
  });

  it('clicks when pressed and released on it', () => {
    const { root, log } = setup();
    press(root, MouseButtonAction.UP);
    press(root, MouseButtonAction.DOWN);
    press(root, MouseButtonAction.UP, 1, 1);
    press(root, MouseButtonAction.UP);
    expect(log).toEqual([]);
    press(root, MouseButtonAction.DOWN);
    press(root, MouseButtonAction.UP);
    expect(log).toEqual(['click']);
  });

  it('enters right away if added under a resting mouse', () => {
    vi.spyOn(Mouse, 'getLastPosition').mockReturnValue(new Vector(105, 55));
    const { log } = setup();
    expect(log).toEqual([]);
    vi.advanceTimersByTime(15);
    expect(log).toEqual(['enter']);
  });

  it('stops listening after destroy()', () => {
    const { root, manager, log } = setup();
    manager.destroy();
    move(root, 110, 55);
    expect(log).toEqual([]);
  });

  it('ignores a release of a press that started elsewhere', () => {
    const { root, log } = setup();
    press(root, MouseButtonAction.DOWN, 1, 1);
    move(root, 110, 55);
    press(root, MouseButtonAction.UP);
    expect(log.includes('click')).toBe(false);
  });

  it('ignores the mouse while hidden', () => {
    const { root, area, log } = setup();
    area.isVisible = false;
    move(root, 110, 55);
    press(root, MouseButtonAction.DOWN);
    press(root, MouseButtonAction.UP);
    expect(log).toEqual([]);
  });
});
