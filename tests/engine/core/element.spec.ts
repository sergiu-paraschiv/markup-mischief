import { describe, expect, it, vi } from 'vitest';
import {
  Element,
  ElementAddedEvent,
  ElementAttachedEvent,
  ElementRemovedEvent,
  Event,
  Scene,
} from '@engine/core';

class Ping extends Event {}
class Broadcast extends Event {
  constructor() {
    super();
    super.target = null;
  }
}

describe('Element tree', () => {
  it('links children and parents', () => {
    const child = new Element();
    const parent = new Element([child]);
    const root = new Scene([parent]);
    expect(parent.children).toEqual([child]);
    expect(child.parent).toBe(parent);
    expect(child.rootElement).toBe(root);
    expect(root.rootElement).toBe(root);
    expect(root.parent).toBeUndefined();
  });

  it('refuses a second parent', () => {
    const child = new Element();
    new Element([child]);
    expect(() => new Element().addChild(child)).toThrow('Cannot set parent');
  });

  it('leaves both parents alone when a move is refused', () => {
    const child = new Element();
    const parent = new Element([child]);
    const second = new Element();
    expect(() => second.addChild(child)).toThrow('Cannot set parent');
    second.removeChild(child);
    expect(second.children).toEqual([]);
    expect(parent.children).toEqual([child]);
    expect(child.parent).toBe(parent);
  });

  it('removes a child', () => {
    const [a, b] = [new Element(), new Element()];
    const parent = new Element([a, b]);
    parent.removeChild(a);
    expect(parent.children).toEqual([b]);
    expect(a.parent).toBeUndefined();
    b.remove();
    expect(parent.children).toEqual([]);
    expect(() => b.remove()).toThrow('no parent set');
  });

  it('removes a whole subtree', () => {
    const leaf = new Element();
    const branch = new Element([leaf]);
    const root = new Element([branch]);
    root.removeAllChildren();
    expect(root.children).toEqual([]);
    expect(branch.parent).toBeUndefined();
    expect(branch.children).toEqual([]);
    expect(leaf.parent).toBeUndefined();
  });

  it('is visible only when all its ancestors are', () => {
    const leaf = new Element();
    const branch = new Element([leaf]);
    const root = new Element([branch]);
    expect(leaf.isVisible).toBe(true);
    root.isVisible = false;
    expect(leaf.isVisible).toBe(false);
    root.isVisible = true;
    leaf.isVisible = false;
    expect(leaf.isVisible).toBe(false);
    expect(branch.isVisible).toBe(true);
  });
});

describe('Element depth order', () => {
  it('sorts by depth and keeps insertion order for ties', () => {
    const root = new Element();
    const [a, b, c] = [new Element(), new Element(), new Element()];
    root.addChild(a, 5);
    root.addChild(b, 1);
    root.addChild(c, 5);
    expect(root.depthSortedChildren).toEqual([b, a, c]);
    expect(root.children).toEqual([a, b, c]);
  });

  it('re-sorts after a depth change, an add and a remove', () => {
    const root = new Element();
    const [a, b, c] = [new Element(), new Element(), new Element()];
    root.addChild(a, 1);
    root.addChild(b, 2);
    expect(root.depthSortedChildren).toBe(root.depthSortedChildren);
    a.depth = 3;
    expect(root.depthSortedChildren).toEqual([b, a]);
    root.addChild(c, 0);
    expect(root.depthSortedChildren).toEqual([c, b, a]);
    root.removeChild(b);
    expect(root.depthSortedChildren).toEqual([c, a]);
  });

  it('keeps its cached order when the depth is set to the same value', () => {
    const root = new Element();
    const a = new Element();
    root.addChild(a, 1);
    const sorted = root.depthSortedChildren;
    a.depth = 1;
    expect(root.depthSortedChildren).toBe(sorted);
    const orphan = new Element();
    orphan.depth = 4;
    expect(orphan.depth).toBe(4);
  });
});

describe('Element events', () => {
  it('broadcasts an untargeted event to every element, parents first', () => {
    const order: string[] = [];
    const named = (name: string, children: Element[] = []) => {
      const element = new Element(children);
      element.on(Broadcast, () => void order.push(name));
      return element;
    };
    const root = named('root', [named('a', [named('a1')]), named('b')]);
    root.dispatchEvent(new Broadcast());
    expect(order).toEqual(['root', 'a', 'a1', 'b']);
  });

  it('stops a broadcast when a handler stops propagation', () => {
    const [a, b] = [new Element(), new Element()];
    const root = new Element([a, b]);
    const onB = vi.fn();
    a.on(Broadcast, e => e.stopPropagation());
    b.on(Broadcast, onB);
    root.dispatchEvent(new Broadcast());
    expect(onB).not.toHaveBeenCalled();
  });

  it('delivers a targeted event through the root, not below the target', () => {
    const below = new Element();
    const target = new Element([below]);
    const root = new Element([target]);
    const [onRoot, onBelow] = [vi.fn(), vi.fn()];
    root.on(Ping, e => onRoot(e.target));
    below.on(Ping, onBelow);
    target.dispatchEvent(new Ping());
    expect(onRoot).toHaveBeenCalledExactlyOnceWith(target);
    expect(onBelow).not.toHaveBeenCalled();
  });

  it('stops a targeted event at the target', () => {
    const target = new Element();
    const second = vi.fn();
    target.on(Ping, e => {
      second();
      e.stopPropagation();
    });
    new Element([target]).dispatchEvent(new Ping());
    target.dispatchEvent(new Ping());
    expect(second).toHaveBeenCalled();
  });

  it('announces attached, added and removed elements to the root', () => {
    const log: string[] = [];
    const root = new Element();
    root.on(ElementAttachedEvent, () => void log.push('attached'));
    root.on(ElementAddedEvent, () => void log.push('added'));
    root.on(ElementRemovedEvent, () => void log.push('removed'));
    const child = new Element();
    root.addChild(child);
    root.removeChild(child);
    expect(log).toEqual(['attached', 'added', 'removed']);
  });

  it('visits only the path to the target, once, with its target set', () => {
    const order: string[] = [];
    const named = (name: string, children: Element[] = []) => {
      const element = new Element(children);
      element.on(Ping, e => {
        expect(e.target).toBe(target);
        order.push(name);
      });
      return element;
    };
    const target: Element = named('target', [named('below')]);
    named('root', [named('sibling'), named('parent', [target]), named('last')]);
    target.dispatchEvent(new Ping());
    expect(order).toEqual(['root', 'parent', 'target']);
  });
});
