import { beforeEach, describe, expect, it } from 'vitest';
import { Vector } from '@engine/core';
import { Balloon, type Text } from '@gui';
import { mount, setUpGui } from '@tests/helpers/gui';
import { readRGBA } from '@tests/helpers/pixels';

const here = () => new Vector();
/** Where the lowest line of the tail is, from the left of the balloon */
function findTip(balloon: Balloon): number[] {
  const { width, height } = balloon;
  const rgba = readRGBA(balloon['picture'].texture.toCanvas());
  return Array.from({ length: width }, (_, x) => x).filter(
    x => rgba[((height - 1) * width + x) * 4 + 3] > 0
  );
}

describe('Balloon', () => {
  beforeEach(() => setUpGui());

  it('is as big as its words need', () => {
    const short = new Balloon(here(), 'Ahoy!');
    const long = new Balloon(here(), 'Ahoy, my friend!');
    expect(long.width).toBeGreaterThan(short.width);
    expect(long.height).toBe(short.height);
    const { texture } = long['picture'];
    expect([texture.width, texture.height]).toEqual([long.width, long.height]);
  });

  it('gets more lines instead of too wide', () => {
    const balloon = new Balloon(here(), 'The coin marks the next one', {
      maxWidth: 80,
    });
    expect(balloon.width).toBeLessThanOrEqual(80);
    expect(balloon.lines.length).toBeGreaterThan(1);
    expect(balloon.lines.join(' ')).toBe('The coin marks the next one');
  });

  it('leaves no word alone if its lines are balanced', () => {
    const text = 'Read the board from the left: bold, then a link.';
    const lines = (maxWidth: number, isBalanced: boolean) =>
      new Balloon(here(), text, { maxWidth, isBalanced }).lines;
    expect(lines(238, false)[1]).toBe('link.');
    expect(lines(238, true)).toEqual([
      'Read the board from the',
      'left: bold, then a link.',
    ]);
    // It has as many lines as before, and one line stays as it is
    expect(lines(100, true)).toHaveLength(lines(100, false).length);
    expect(lines(1000, true)).toEqual([text]);
    // One word on every line is as narrow as it gets
    expect(lines(10, true)).toEqual(text.split(' '));
  });

  it('points at who speaks, but never next to the balloon', () => {
    const balloon = new Balloon(here(), 'Where to?');
    const { width } = balloon;
    balloon.pointTo(10);
    expect(findTip(balloon)).toEqual([10, 11]);
    balloon.pointTo(width - 12);
    expect(findTip(balloon)).toEqual([width - 13, width - 12]);
    balloon.pointTo(-50);
    expect(findTip(balloon)[0]).toBe(5);
    balloon.pointTo(9999);
    expect(findTip(balloon)[1]).toBe(width - 6);
  });

  it.each(['left', 'right'] as const)('can have its tail %s', tail => {
    const below = new Balloon(here(), 'Where to, my friend?');
    const balloon = new Balloon(here(), 'Where to, my friend?', { tail });
    const { width, height } = balloon;
    expect([width, height]).toEqual([below.width + 5, below.height - 5]);
    /** Where the tail ends, from the top */
    const tip = () => {
      const { texture } = balloon['picture'];
      expect([texture.width, texture.height]).toEqual([width, height]);
      const rgba = readRGBA(texture.toCanvas());
      const x = tail === 'left' ? 0 : width - 1;
      return Array.from({ length: height }, (_, y) => y).filter(
        y => rgba[(y * width + x) * 4 + 3] > 0
      );
    };
    balloon.pointTo(-50);
    expect(tip()).toEqual([5, 6]);
    balloon.pointTo(999);
    expect(tip()).toEqual([height - 7, height - 6]);
    // The words are in the balloon and not in its tail
    const [, text] = balloon.children as Text[];
    const left = tail === 'left' ? 5 : 0;
    expect(text.position.x).toBeGreaterThan(left);
    expect(text.position.x + text.width).toBeLessThan(left + width - 5);
    // The tail takes some of the space
    const narrow = new Balloon(here(), 'Where to, my friend?', {
      tail,
      maxWidth: 80,
    });
    expect(narrow.width).toBeLessThanOrEqual(80);
  });

  it.each(['pixel', 'crisp'] as const)(
    'can be read by screen readers with the %s font',
    async font => {
      await setUpGui(font);
      const stage = mount(
        new Balloon(new Vector(10, 10), 'Follow the coin!', { maxWidth: 66 })
      );
      const words = [...stage.root.querySelectorAll('div')]
        .filter(({ children }) => children.length < 2)
        .map(({ textContent }) => textContent)
        .filter(text => text);
      expect(words.join(' ')).toContain('Follow the coin!');
    }
  );
});
