import { beforeEach, describe, expect, it } from 'vitest';
import type { GameMode } from '@game/progression';
import { getTreasure, LEVELS_PER_TREASURE } from '@game/treasure';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { readRGBA } from '@tests/helpers/pixels';

const MODES: GameMode[] = ['html', 'css'];

beforeEach(loadGameAssets);

describe('Treasure', () => {
  it.each(['html', 'css'] as const)(
    'has a dark edge all around, also where the light falls on it: %s',
    mode => {
      for (let level = 5; level < 50; level += LEVELS_PER_TREASURE) {
        const { name, picture } = getTreasure(mode, level);
        const { width, height } = picture;
        const rgba = readRGBA(picture.toCanvas());
        const at = (x: number, y: number) =>
          x < 0 || y < 0 || x >= width || y >= height
            ? [0, 0, 0, 0]
            : [...rgba.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
        const light: string[] = [];
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const [red, green, blue, alpha] = at(x, y);
            const isAtEdge = [
              at(x - 1, y),
              at(x + 1, y),
              at(x, y - 1),
              at(x, y + 1),
            ].some(neighbour => neighbour[3] === 0);
            if (alpha > 0 && isAtEdge && red + green + blue > 300) {
              light.push(`${name} ${x},${y}`);
            }
          }
        }
        expect(light).toEqual([]);
      }
    }
  );

  it('is another piece for every ten levels', () => {
    const names = MODES.flatMap(mode =>
      Array.from({ length: 50 }, (_, i) => getTreasure(mode, i + 1).name)
    );
    expect(new Set(names).size).toBe(100 / LEVELS_PER_TREASURE);
    expect(getTreasure('html', 20).name).toBe(getTreasure('html', 11).name);
    expect(getTreasure('html', 21).name).toBe('3rd Map Piece');
    expect(getTreasure('css', 41).name).toBe('Golden Skull');
  });

  it('is grey if it is made with HTML only, and never tells where the cross is', () => {
    const colorsOf = (level: number, isColored: boolean) => {
      const rgba = readRGBA(
        getTreasure('html', level, isColored).picture.toCanvas()
      );
      return Array.from({ length: rgba.length / 4 }, (_, i) => [
        ...rgba.slice(i * 4, i * 4 + 3),
      ]);
    };
    for (let level = 10; level <= 50; level += 10) {
      const isGrey = ([red, green, blue]: number[]) =>
        red === green && green === blue;
      expect(colorsOf(level, false).every(isGrey)).toBe(true);
      expect(colorsOf(level, true).every(isGrey)).toBe(false);
      const isCross = ([red, green]: number[]) => red > 190 && green < 70;
      expect(colorsOf(level, true).some(isCross)).toBe(false);
    }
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
