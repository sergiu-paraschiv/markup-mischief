import { describe, expect, it } from 'vitest';
import { Element, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import {
  AbsoluteLayout,
  Box,
  FixedSizeLayoutFlex,
  LayoutFlex,
  Wall,
} from '@game/entities';

const v = (x: number, y: number) => new Vector(x, y);
const item = (width: number, height: number) =>
  new Wall(v(0, 0), v(width, height));
const places = (parent: Element) =>
  parent.children.map(c => {
    const { x, y } = (c as Node2D).ownPosition;
    return [x, y];
  });

describe('Wall', () => {
  it('is a node with a fixed size', () => {
    expect(new Wall(v(1, 2), v(3, 4)).size).toEqual(v(3, 4));
    expect(new Wall().size).toEqual(v(0, 0));
  });
});

describe('AbsoluteLayout', () => {
  it('is as big as its biggest child and moves nothing', () => {
    const layout = new AbsoluteLayout();
    expect(layout.size).toEqual(v(0, 0));
    const a = new Wall(v(7, 7), v(10, 2));
    layout.addChild(a);
    layout.addChild(item(3, 20));
    layout.addChild(new Element());
    expect(layout.size).toEqual(v(10, 20));
    expect(a.position).toEqual(v(7, 7));
  });
});

describe('Box', () => {
  it('stacks children from top to bottom with padding and gap', () => {
    const box = new Box(
      v(100, 100),
      { left: 1, top: 2, right: 3, bottom: 4 },
      { left: 10, top: 20, right: 30, bottom: 40 },
      5
    );
    box.addChild(item(50, 10));
    box.addChild(item(20, 7));
    expect(places(box)).toEqual([
      [10, 20],
      [10, 35],
    ]);
    expect(box.contentSize).toEqual(v(50, 22));
    expect(box.innerSize).toEqual(v(90, 82));
    expect(box.size).toEqual(v(94, 88));
    expect(box.margin).toEqual({ left: 1, top: 2, right: 3, bottom: 4 });
    expect(box.padding).toEqual({ left: 10, top: 20, right: 30, bottom: 40 });
    expect(box.gap).toBe(5);
  });

  it('closes the hole when a child is removed', () => {
    const box = new Box();
    const [a, b] = [item(5, 5), item(5, 5)];
    box.addChild(a);
    box.addChild(b);
    box.removeChild(a);
    expect(places(box)).toEqual([[0, 0]]);
    box.removeChild(b);
    expect(box.size).toEqual(v(0, 0));
  });

  it('replaces its content', () => {
    const box = new Box(undefined, {}, { left: 3, top: 4 });
    const [a, b] = [item(5, 5), item(9, 9)];
    box.setContent(a);
    box.setContent(b);
    expect(box.children).toEqual([b]);
    expect(places(box)).toEqual([[3, 4]]);
  });

  it('uses new padding and gap for the next child', () => {
    const box = new Box();
    box.padding = { left: 1, top: 1, right: 1, bottom: 1 };
    box.gap = 2;
    box.addChild(item(4, 4));
    box.addChild(item(4, 4));
    expect(places(box)).toEqual([
      [1, 1],
      [1, 7],
    ]);
  });
});

describe('LayoutFlex', () => {
  it('lays out a row and shrinks to fit it', () => {
    const flex = new LayoutFlex(v(0, 0));
    flex.gap = 3;
    flex.addChild(item(10, 4));
    flex.addChild(item(20, 8));
    expect(places(flex)).toEqual([
      [0, 0],
      [13, 0],
    ]);
    expect(flex.size).toEqual(v(33, 8));
  });

  it('lays out a column and shrinks to fit it', () => {
    const flex = new LayoutFlex();
    flex.flexDirection = 'column';
    flex.gap = 3;
    flex.addChild(item(10, 4));
    flex.addChild(item(20, 8));
    expect(places(flex)).toEqual([
      [0, 0],
      [0, 7],
    ]);
    expect(flex.size).toEqual(v(20, 15));
  });

  it('moves the others up when a child is removed', () => {
    const flex = new LayoutFlex();
    const [a, b] = [item(10, 4), item(20, 8)];
    flex.addChild(a);
    flex.addChild(b);
    flex.removeChild(a);
    expect(places(flex)).toEqual([[0, 0]]);
    expect(flex.size).toEqual(v(20, 8));
    flex.removeChild(b);
    expect(flex.size).toEqual(v(0, 0));
  });

  it('applies changed settings after markLayoutDirty', () => {
    const flex = new LayoutFlex();
    flex.addChild(item(10, 4));
    flex.addChild(item(10, 4));
    flex.gap = 5;
    flex.markLayoutDirty();
    expect(flex.width).toBe(25);
    expect(places(flex)).toEqual([
      [0, 0],
      [15, 0],
    ]);
    flex.flexDirection = 'column';
    flex.markLayoutDirty();
    expect(flex.height).toBe(13);
    expect(places(flex)).toEqual([
      [0, 0],
      [0, 9],
    ]);
  });

  it('makes room when something inside a child changes size', () => {
    const flex = new LayoutFlex();
    flex.flexDirection = 'column';
    const box = new Box();
    flex.addChild(box);
    flex.addChild(item(10, 10));
    const content = item(30, 40);
    box.setContent(content);
    expect(places(flex)[1]).toEqual([0, 40]);
    expect(flex.height).toBe(50);
    box.removeChild(content);
    expect(places(flex)[1]).toEqual([0, 0]);
    expect(flex.height).toBe(10);
  });
});

describe('FixedSizeLayoutFlex', () => {
  // Two 10x10 items in 100x50, 5 apart: 75 left over in a row.
  const JUSTIFY = {
    'flex-start': [0, 15],
    'flex-end': [75, 90],
    center: [37.5, 52.5],
    'space-between': [0, 90],
    'space-around': [18.75, 71.25],
  } as const;

  for (const [justify, [first, second]] of Object.entries(JUSTIFY)) {
    it(`places items along the row with ${justify}`, () => {
      const flex = new FixedSizeLayoutFlex(v(0, 0), v(100, 50));
      flex.justifyContent = justify as keyof typeof JUSTIFY;
      flex.gap = 5;
      flex.addChild(item(10, 10));
      flex.addChild(item(10, 10));
      expect(places(flex)).toEqual([
        [first, 0],
        [second, 0],
      ]);
      expect(flex.size).toEqual(v(100, 50));
    });
  }

  const ALIGN = {
    'flex-start': 0,
    'flex-end': 90,
    center: 45,
    stretch: 45,
  } as const;
  for (const [align, x] of Object.entries(ALIGN)) {
    it(`places items across the column with ${align}`, () => {
      const flex = new FixedSizeLayoutFlex(v(0, 0), v(100, 50));
      flex.flexDirection = 'column';
      flex.alignItems = align as keyof typeof ALIGN;
      flex.addChild(item(10, 10));
      expect(places(flex)).toEqual([[x, 0]]);
    });
  }

  it('counts padding as part of its size', () => {
    const flex = new FixedSizeLayoutFlex(v(0, 0), v(100, 50));
    flex.padding = { top: 5, right: 20, bottom: 5, left: 10 };
    flex.justifyContent = 'flex-end';
    flex.alignItems = 'flex-end';
    flex.addChild(item(10, 10));
    expect(places(flex)).toEqual([[70, 35]]);
    expect(flex.size).toEqual(v(100, 50));
  });

  it('spreads a single item and centres content bigger than itself', () => {
    const flex = new FixedSizeLayoutFlex(v(0, 0), v(10, 10));
    flex.justifyContent = 'space-between';
    flex.addChild(item(4, 4));
    expect(places(flex)).toEqual([[0, 0]]);
    flex.justifyContent = 'center';
    flex.addChild(item(16, 4));
    expect(places(flex)).toEqual([
      [-5, 0],
      [-1, 0],
    ]);
  });

  it('can be resized', () => {
    const flex = new FixedSizeLayoutFlex(v(0, 0), v(10, 10));
    flex.justifyContent = 'flex-end';
    flex.addChild(item(4, 4));
    flex.setSize(v(50, 20));
    expect(flex.size).toEqual(v(50, 20));
    expect(places(flex)).toEqual([[46, 0]]);
  });
});
