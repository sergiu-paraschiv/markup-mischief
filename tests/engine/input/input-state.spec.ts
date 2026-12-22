import { describe, expect, it, vi } from 'vitest';
import { Element } from '@engine/core';
import {
  InputMapper,
  InputState,
  KeyAction,
  KeyboardInputEvent,
  MappedInputEvent,
} from '@engine/input';

const down = (key: string) => new KeyboardInputEvent(key, KeyAction.DOWN);
const up = (key: string) => new KeyboardInputEvent(key, KeyAction.UP);

describe('InputMapper', () => {
  it('maps an input event to an output when the condition holds', () => {
    const element = new Element();
    const mapper = new InputMapper(element);
    const mapped = vi.fn();
    mapper.on(MappedInputEvent, e => mapped(e.type, e.meta));
    mapper
      .trigger('jump', { power: 2 })
      .when({ type: KeyboardInputEvent, condition: e => e.key === 'w' })
      .when({ type: KeyboardInputEvent, condition: e => e.key === 'ArrowUp' });

    element.handleEvent(down('w'));
    element.handleEvent(down('x'));
    element.handleEvent(down('ArrowUp'));
    expect(mapped.mock.calls).toEqual([
      ['jump', { power: 2 }],
      ['jump', { power: 2 }],
    ]);
  });
});

describe('InputState', () => {
  const create = () => {
    const element = new Element();
    const state = new InputState(element);
    state.setOn('left').when({
      type: KeyboardInputEvent,
      condition: e => e.action === KeyAction.DOWN && e.key === 'a',
    });
    state.setOff('left').when({
      type: KeyboardInputEvent,
      condition: e => e.action === KeyAction.UP && e.key === 'a',
    });
    return { element, state };
  };

  it('follows the key', () => {
    const { element, state } = create();
    expect(state.state.get('left')).toBeUndefined();
    element.handleEvent(down('a'));
    expect(state.state.get('left')).toBe(true);
    element.handleEvent(up('a'));
    expect(state.state.get('left')).toBe(false);
  });

  it('reports changes only, not keyboard auto-repeat', () => {
    const { element, state } = create();
    const seen: (boolean | undefined)[] = [];
    state.onChange(s => void seen.push(s.get('left')));
    element.handleEvent(down('a'));
    element.handleEvent(down('a'));
    element.handleEvent(down('a'));
    element.handleEvent(up('a'));
    expect(seen).toEqual([true, false]);
  });
});
