import { beforeEach, describe, expect, it } from 'vitest';
import type { GameMode } from '@game/progression';
import { getTreasure, LEVELS_PER_TREASURE } from '@game/treasure';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { readRGBA } from '@tests/helpers/pixels';

const MODES: GameMode[] = ['html', 'css'];

beforeEach(loadGameAssets);

describe('Treasure', () => {
  it('is another piece for every ten levels', () => {
    const names = MODES.flatMap(mode =>
      Array.from({ length: 50 }, (_, i) => getTreasure(mode, i + 1).name)
    );
    expect(new Set(names).size).toBe(100 / LEVELS_PER_TREASURE);
    expect(getTreasure('html', 20).name).toBe(getTreasure('html', 11).name);
    expect(getTreasure('html', 21).name).toBe('Blue Diamond');
  });

  it('is cut out of its tile without empty edges', () => {
    for (const mode of MODES) {
      for (let level = 10; level <= 50; level += 10) {
        const { name, picture } = getTreasure(mode, level);
        const { width, height } = picture;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d')!.drawImage(picture.data, 0, 0);
        const data = readRGBA(canvas);
        const isPainted = (x: number, y: number) =>
          data[(y * width + x) * 4 + 3] > 0;
        const xs = Array.from({ length: width }, (_, x) => x);
        const ys = Array.from({ length: height }, (_, y) => y);
        const edges = [
          xs.some(x => isPainted(x, 0)),
          xs.some(x => isPainted(x, height - 1)),
          ys.some(y => isPainted(0, y)),
          ys.some(y => isPainted(width - 1, y)),
        ];
        expect({ name, edges }).toEqual({ name, edges: Array(4).fill(true) });
      }
    }
  });
});
