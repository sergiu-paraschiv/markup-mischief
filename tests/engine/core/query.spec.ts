import { describe, expect, it } from 'vitest';
import { Element, GlobalContext, Query, Scene } from '@engine/core';

class Apple extends Element {}
class Pear extends Element {}

describe('Query.childrenByType', () => {
  it('finds matches at any level in tree order, without the root', () => {
    const [a1, a2, a3] = [new Apple(), new Apple(), new Apple()];
    a1.addChild(a2);
    const root = new Apple([a1, new Pear([a3])]);
    expect(Query.childrenByType(Apple, root)).toEqual([a1, a2, a3]);
    expect(Query.childrenByType(Scene, root)).toEqual([]);
  });

  it('notices every later change, however deep', () => {
    const [leaf, branch] = [new Element(), new Element()];
    const root = new Scene([branch]);
    const search = () => [...Query.childrenByType(Element, root)];
    expect(search()).toEqual([branch]);
    branch.addChild(leaf);
    expect(search()).toEqual([branch, leaf]);
    branch.removeChild(leaf);
    expect(search()).toEqual([branch]);
    branch.addChild(leaf);
    expect(search()).toEqual([branch, leaf]);
    branch.removeAllChildren();
    expect(search()).toEqual([branch]);
    root.removeAllChildren();
    expect(search()).toEqual([]);
  });

  it('keeps results of different types apart', () => {
    const [plain, scene] = [new Element(), new Scene()];
    const root = new Element([plain, scene]);
    expect(Query.childrenByType(Scene, root)).toEqual([scene]);
    expect(Query.childrenByType(Element, root)).toEqual([plain, scene]);
    expect(Query.childrenByType(Scene, root)).toEqual([scene]);
  });

  it('sorts by depth added up along the path', () => {
    const root = new Element();
    const [low, high, nested] = [new Apple(), new Apple(), new Apple()];
    const branch = new Pear();
    root.addChild(high, 10);
    root.addChild(low, 1);
    root.addChild(branch, 4);
    branch.addChild(nested, 4);
    expect(Query.childrenByType(Apple, root, true)).toEqual([
      low,
      nested,
      high,
    ]);
  });

  it('keeps tree order for equal depths', () => {
    const [a, b, c] = [new Apple(), new Apple(), new Apple()];
    const root = new Element([a, b, c]);
    expect(Query.childrenByType(Apple, root, true)).toEqual([a, b, c]);
  });

  it('skips hidden branches only when asked', () => {
    const hiddenChild = new Apple();
    const hidden = new Apple([hiddenChild]);
    const shown = new Apple();
    const root = new Element([hidden, shown]);
    hidden.isVisible = false;
    expect(Query.childrenByType(Apple, root, true, true)).toEqual([shown]);
    expect(Query.childrenByType(Apple, root, true)).toHaveLength(3);
  });
});

describe('Query.parentByType', () => {
  it('finds the nearest matching ancestor', () => {
    const leaf = new Apple();
    const near = new Pear([leaf]);
    const far = new Pear([new Element([near])]);
    expect(Query.parentByType(Pear, leaf)).toBe(near);
    expect(Query.parentByType(Pear, near)).toBe(far);
    expect(Query.parentByType(Pear, far)).toBeUndefined();
    expect(Query.parentByType(Scene, leaf)).toBeUndefined();
  });
});

describe('GlobalContext', () => {
  it('stores values by key', () => {
    GlobalContext.set('test-key', 42);
    expect(GlobalContext.get('test-key')).toBe(42);
    expect(GlobalContext.get('missing-key')).toBeUndefined();
  });
});
