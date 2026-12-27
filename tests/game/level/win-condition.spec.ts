import { beforeEach, describe, expect, it } from 'vitest';
import { Scene, Vector } from '@engine/core';
import { getTagSize, Platform, Tag } from '@game/entities';
import { LEVELS } from '@game/scenes';
import { LevelData } from '@src/game/scenes/level/LevelData';
import { WinConditionChecker } from '@src/game/scenes/level/WinConditionChecker';
import { loadGameAssets } from '@tests/helpers/gameAssets';

type Placed = [text: string, x: number, y: number, type?: 'html' | 'css'];

beforeEach(() => loadGameAssets());

function check(
  level: Partial<LevelData>,
  tags: Placed[],
  mode: 'html' | 'css' = 'html'
) {
  const scene = new Scene();
  tags.forEach(([text, x, y, type]) =>
    scene.addChild(new Tag(new Vector(x, y), text, type ?? 'html'))
  );
  // Tags lie on platforms
  for (const y of new Set(tags.map(([, , y]) => y))) {
    const top = y + getTagSize('').height;
    scene.addChild(new Platform(new Vector(0, top), new Vector(640, 1)));
  }
  return new WinConditionChecker(scene, level as LevelData, mode);
}
/** Tags in the given order, 5 per row, as a player could place them. */
const inOrder = (tags: string[], type: 'html' | 'css' = 'html'): Placed[] =>
  tags.map((t, i) => [t, 50 * (i % 5), 32 * Math.floor(i / 5), type]);

/** The first tag moved to the end. Some solutions read the same backwards. */
const rotated = (tags: string[]) => [...tags.slice(1), tags[0]];

describe('Reading order', () => {
  const read = (tags: Placed[]) =>
    check({ html: { tags: [] } }, tags).getCurrentHtml();

  it('goes row by row from the top, left to right', () => {
    expect(
      read([
        ['d', 50, 32],
        ['b', 50, 0],
        ['c', 0, 32],
        ['a', 0, 0],
      ])
    ).toBe('a b c d');
  });

  it('treats less than 16 px of height difference as the same row', () => {
    expect(
      read([
        ['a', 0, 15],
        ['b', 50, 0],
      ])
    ).toBe('a b');
    expect(
      read([
        ['a', 0, 16],
        ['b', 50, 0],
      ])
    ).toBe('b a');
  });

  it('keeps HTML and CSS apart', () => {
    const checker = check({ html: { tags: [] } }, [
      ['<p>', 0, 0],
      ['p{', 9, 0, 'css'],
      ['</p>', 20, 0],
    ]);
    expect(checker.getCurrentHtml()).toBe('<p> </p>');
    expect(checker.getCurrentCss()).toBe('p{');
  });

  it('does not depend on the order in which tags were created', () => {
    // Each is within 16 px of the next, but the first and last are not.

    const [a, b, c]: Placed[] = [
      ['a', 20, 0],
      ['b', 10, 10],
      ['c', 0, 20],
    ];
    const orders = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ].map(read);
    expect(new Set(orders).size).toBe(1);
  });
});

describe('Every level', () => {
  for (const level of LEVELS.htmlLevels as LevelData[]) {
    it(`HTML ${level.id} is won by its solutions only`, () => {
      const { tags } = level.html;
      expect(check(level, inOrder(tags)).isCorrect()).toBe(true);
      expect(check(level, inOrder(rotated(tags))).isCorrect()).toBe(false);
      expect(check(level, inOrder(tags.slice(1))).isCorrect()).toBe(false);
      for (const other of level.html.alternativeSolutions ?? []) {
        expect(check(level, inOrder(other)).isCorrect()).toBe(true);
      }
    });
  }

  it.each([
    [13, '<a> text <br/> </a> text'],
    [23, '<a> text <br/> </a> <img/>'],
    [30, '<a> <h2> text </h2> </a> <strong> text </strong>'],
  ])('HTML %i accepts what looks the same and is right', (id, html) => {
    const level = LEVELS.htmlLevels[id - 1] as LevelData;
    expect(check(level, inOrder(html.split(' '))).isCorrect()).toBe(true);
  });

  it.each([
    ['an empty paragraph', 16, 'text <p> </p> text'],
    [
      'a paragraph in a bold text',
      19,
      'text <strong> <p> text text text </p> </strong>',
    ],
    ['an item in an item', 41, '<ul> <li> text <li> text </li> </li> </ul>'],
    ['something in the wrong place', 13, 'text <br/> <a> text </a>'],
  ])('does not accept %s (HTML %i)', (_, id, html) => {
    const level = LEVELS.htmlLevels[id - 1] as LevelData;
    const tags = html.split(' ');
    expect([...tags].sort()).toEqual([...level.html.tags].sort());
    expect(check(level, inOrder(tags)).isCorrect()).toBe(false);
  });

  for (const level of LEVELS.cssLevels as LevelData[]) {
    it(`CSS ${level.id} needs both halves right`, () => {
      const won = (h: string[], c: string[]) =>
        check(level, [...inOrder(h), ...inOrder(c, 'css')], 'css').isCorrect();
      const [h, c] = [level.html.tags, level.css!.tags];
      expect(won(h, c)).toBe(true);
      expect(won(rotated(h), c)).toBe(false);
      expect(won(h, rotated(c))).toBe(false);
      for (const other of level.html.alternativeSolutions ?? []) {
        expect(won(other, c)).toBe(true);
      }
    });
  }
});

describe('CSS comparison', () => {
  const won = (css: string, solution: string, alternatives?: string[]) =>
    check(
      {
        html: { tags: ['<p>'] },
        css: {
          tags: solution.split(' '),
          alternativeSolutions: alternatives?.map(a => a.split(' ')),
        },
      },
      [['<p>', 0, 0], ...inOrder(css.split(' ').filter(Boolean), 'css')],
      'css'
    ).isCorrect();
  const SOLUTION = 'p{ color: red; width: 100%; } a{ color: green; }';

  it('does not care about the order of rules and properties', () => {
    expect(
      won('a{ color: green; } p{ width: 100%; color: red; }', SOLUTION)
    ).toBe(true);
  });

  const WRONG = {
    'swapped values': 'p{ color: 100%; width: red; } a{ color: green; }',
    'swapped selectors': 'a{ color: red; width: 100%; } p{ color: green; }',
    'a missing rule': 'p{ color: red; width: 100%; }',
    'a missing property': 'p{ color: red; } a{ color: green; }',
    'a missing brace at the end':
      'p{ color: red; width: 100%; } a{ color: green;',
    'a missing brace in the middle':
      'p{ color: red; width: 100%; a{ color: green; } }',
    'a brace instead of a value':
      'p{ color: a{ red; width: 100%; } color: green; }',
    'a property without value': 'p{ color: } a{ color: green; }',
    'a stray closing brace': '} p{ color: red; width: 100%; } a{ color: green;',
    'something outside a rule':
      'color: p{ red; width: 100%; } a{ color: green; }',
    'a strange closing brace': 'p{ color: red; width: 100%; x}',
    'nothing at all': '',
  };
  for (const [what, css] of Object.entries(WRONG)) {
    it(`rejects ${what}`, () => expect(won(css, SOLUTION)).toBe(false));
  }

  it('accepts alternative solutions', () => {
    expect(won('b{ x: 1; }', SOLUTION, ['c{ x: 1; }', 'b{ x: 1; }'])).toBe(
      true
    );
    expect(won('d{ x: 1; }', SOLUTION, ['c{ x: 1; }', 'b{ x: 1; }'])).toBe(
      false
    );
  });

  it('needs no CSS when the level has none', () => {
    const checker = check({ html: { tags: ['<p>'] } }, [['<p>', 0, 0]], 'css');
    expect(checker.isCorrect()).toBe(true);
    expect(checker.getCssSolution()).toBe('');
  });
});
