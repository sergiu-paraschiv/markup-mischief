import { describe, expect, it } from 'vitest';
import { Vector } from '@engine/core';

describe('Vector', () => {
  it('defaults to 0,0', () => {
    expect(new Vector()).toMatchObject({ x: 0, y: 0 });
    expect(new Vector(5)).toMatchObject({ x: 5, y: 0 });
  });

  it('exposes x/y as width/height and left/top', () => {
    const v = new Vector(3, 4);
    expect([v.width, v.height, v.left, v.top]).toEqual([3, 4, 3, 4]);
    v.width = 10;
    v.height = 20;
    expect([v.x, v.y]).toEqual([10, 20]);
  });

  it('does arithmetic without changing its operands', () => {
    const a = new Vector(6, 8);
    const b = new Vector(1, 2);
    expect(a.add(b)).toEqual(new Vector(7, 10));
    expect(a.sub(b)).toEqual(new Vector(5, 6));
    expect(a.mul(2)).toEqual(new Vector(12, 16));
    expect(a.div(2)).toEqual(new Vector(3, 4));
    expect([a.x, a.y, b.x, b.y]).toEqual([6, 8, 1, 2]);
  });

  it('clones into an independent vector', () => {
    const a = new Vector(1, 2);
    const b = a.clone();
    b.x = 99;
    expect(a.x).toBe(1);
  });

  it('has a length', () => {
    expect(new Vector(3, 4).length()).toBe(5);
    expect(new Vector().length()).toBe(0);
  });

  it('reduces to the sign of each axis', () => {
    expect(new Vector(12, -0.5).normal).toEqual(new Vector(1, -1));
    expect(new Vector(0, 7).normal).toEqual(new Vector(0, 1));
  });
});
