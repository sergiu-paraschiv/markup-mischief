import { describe, expect, it } from 'vitest';
import { Vector } from '@engine/core';
import { LEVELS } from '@game/scenes';
import {
  CSS_LEFT_PLATFORM_CONFIG,
  CSS_RIGHT_PLATFORM_CONFIG,
  generateRandomTagPositions,
  gridToPixel,
  HTML_PLATFORM_CONFIG,
  LevelData,
  PlatformConfig,
} from '@src/game/scenes/level/LevelData';
import { seedRandom } from '@tests/helpers/random';

const html = LEVELS.htmlLevels as LevelData[];
const css = LEVELS.cssLevels as LevelData[];
const tagWidth = (text: string) => text.length * 7.2 + 4;
const CONFIGS = {
  HTML_PLATFORM_CONFIG,
  CSS_LEFT_PLATFORM_CONFIG,
  CSS_RIGHT_PLATFORM_CONFIG,
};

/** Can the tags be laid out in reading order on these platforms, top to bottom? */
function fits(tags: string[], config: PlatformConfig) {
  const rows = [...config.platforms].reverse().map(p => p.width * 32);
  let [row, used] = [0, 0];
  for (const width of tags.map(tagWidth)) {
    if (used + width > rows[row]) {
      row += 1;
      used = 0;
    }
    if (row === rows.length) return false;
    used += width;
  }
  return true;
}

describe('Level list', () => {
  it('has 50 levels per mode, numbered without gaps', () => {
    for (const levels of [html, css]) {
      expect(levels.map(l => l.id)).toEqual(
        Array.from({ length: 50 }, (_, i) => i + 1)
      );
      expect(levels.every(l => l.name.length > 0)).toBe(true);
    }
    expect(html.every(l => l.css === undefined)).toBe(true);
    expect(css.every(l => l.css !== undefined)).toBe(true);
  });

  it('only uses tags without spaces, which the solution check relies on', () => {
    const all = [...html, ...css].flatMap(l => [
      ...l.html.tags,
      ...(l.css?.tags ?? []),
    ]);
    expect(all.filter(t => t.includes(' ') || t === '')).toEqual([]);
  });

  it('has alternatives made of exactly the same tags', () => {
    for (const level of [...html, ...css]) {
      for (const section of [level.html, level.css]) {
        for (const other of section?.alternativeSolutions ?? []) {
          expect([...other].sort(), `level ${level.id}`).toEqual(
            [...section!.tags].sort()
          );
        }
      }
    }
  });

  it('has room for every solution on the platforms', () => {
    const tight = [
      ...html
        .filter(l => !fits(l.html.tags, HTML_PLATFORM_CONFIG))
        .map(l => `html ${l.id}`),
      ...css
        .filter(l => !fits(l.html.tags, CSS_LEFT_PLATFORM_CONFIG))
        .map(l => `css ${l.id} left`),
      ...css
        .filter(l => !fits(l.css!.tags, CSS_RIGHT_PLATFORM_CONFIG))
        .map(l => `css ${l.id} right`),
    ];
    expect(tight).toEqual([]);
  });

  it('has well-formed HTML in every solution', () => {
    const VOID = ['<br/>', '<img/>', '<hr/>'];
    for (const level of [...html, ...css]) {
      for (const tags of [
        level.html.tags,
        ...(level.html.alternativeSolutions ?? []),
      ]) {
        const open: string[] = [];
        for (const tag of tags) {
          if (VOID.includes(tag) || !tag.startsWith('<')) continue;
          if (tag.startsWith('</')) {
            expect(open.pop(), `level ${level.id}: ${tags.join('')}`).toBe(
              tag.replace('/', '')
            );
          } else {
            open.push(tag);
          }
        }
        expect(open).toEqual([]);
      }
    }
  });
});

describe('gridToPixel', () => {
  it('counts rows from the bottom platform up, just above its surface', () => {
    expect(gridToPixel({ x: 0, y: 0 }, HTML_PLATFORM_CONFIG)).toEqual(
      new Vector(160, 428)
    );
    expect(gridToPixel({ x: 9, y: 5 }, HTML_PLATFORM_CONFIG)).toEqual(
      new Vector(448, 268)
    );
    expect(gridToPixel({ x: 1, y: 2 }, CSS_RIGHT_PLATFORM_CONFIG)).toEqual(
      new Vector(416, 364)
    );
  });

  it('refuses rows without a platform', () => {
    expect(() => gridToPixel({ x: 0, y: 6 }, HTML_PLATFORM_CONFIG)).toThrow(
      'No platform found'
    );
  });
});

describe('generateRandomTagPositions', () => {
  for (const [name, config] of Object.entries(CONFIGS)) {
    it(`stays inside the grid and never reuses a cell (${name})`, () => {
      const { xMin, xMax, yMin, yMax } = config.gridConfig;
      const texts = ['<p>', '<strong>', 'text-align:', '</p>', 'a{', 'normal;'];
      const cells = (t: string) => Math.ceil((tagWidth(t) - 1) / 32);
      for (let seed = 1; seed <= 200; seed += 1) {
        seedRandom(seed);
        const used = generateRandomTagPositions(
          texts.length,
          config,
          texts
        ).flatMap(({ x, y }, i) => {
          expect(x).toBeGreaterThanOrEqual(xMin);
          expect(x + cells(texts[i]) - 1).toBeLessThanOrEqual(xMax);
          expect(y).toBeGreaterThanOrEqual(yMin);
          expect(y).toBeLessThanOrEqual(yMax);
          return Array.from(
            { length: cells(texts[i]) },
            (_, c) => `${x + c},${y}`
          );
        });
        expect(new Set(used).size).toBe(used.length);
      }
    });
  }

  it('can fill the whole grid, but not more', () => {
    seedRandom(1);
    expect(generateRandomTagPositions(60, HTML_PLATFORM_CONFIG)).toHaveLength(
      60
    );
    expect(() => generateRandomTagPositions(61, HTML_PLATFORM_CONFIG)).toThrow(
      'Cannot place 61 tags in a 10x6 grid'
    );
  });

  it('always finds room in the fullest level', () => {
    const tags = css[48].css!.tags;
    for (let seed = 1; seed <= 2000; seed += 1) {
      seedRandom(seed);
      expect(
        generateRandomTagPositions(tags.length, CSS_RIGHT_PLATFORM_CONFIG, tags)
      ).toHaveLength(tags.length);
    }
  });

  it('gives up with a clear error when wide tags do not fit', () => {
    seedRandom(1);
    const wide = Array(25).fill('text-align:');
    expect(() =>
      generateRandomTagPositions(25, HTML_PLATFORM_CONFIG, wide)
    ).toThrow(/Could not place tag \d+ of 25 \(text: "text-align:"\)/);
  });

  it('starts neighbouring tags side by side', () => {
    const lists = [
      ...html.map(l => [l.html.tags, HTML_PLATFORM_CONFIG] as const),
      ...css.map(l => [l.html.tags, CSS_LEFT_PLATFORM_CONFIG] as const),
      ...css.map(l => [l.css!.tags, CSS_RIGHT_PLATFORM_CONFIG] as const),
    ];
    for (const [tags, config] of lists) {
      for (let seed = 1; seed <= 20; seed += 1) {
        seedRandom(seed);
        const placed = generateRandomTagPositions(tags.length, config, tags)
          .map((position, i) => ({ ...position, tag: tags[i] }))
          .sort((a, b) => a.y - b.y || a.x - b.x);
        placed.slice(1).forEach((right, i) => {
          const left = placed[i];
          if (left.y === right.y) {
            const gap = (right.x - left.x) * 32 - tagWidth(left.tag);
            expect(gap, `${left.tag} ${right.tag}`).toBeGreaterThan(-1);
          }
        });
      }
    }
  });
});
