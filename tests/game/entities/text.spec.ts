import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { HighResText, Text } from '@game/entities';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { readRGBA } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);
const letters = (text: Text) => text.children as Sprite[];

describe('Text', () => {
  beforeEach(() => loadGameAssets());

  it('places one sprite per letter, side by side', () => {
    const chars = GlobalContext.get('chars')['Chars'];
    const text = new Text('ab1', 2);
    const width = chars['a'].width;
    expect(letters(text).map(l => l.texture)).toEqual([
      chars['a'],
      chars['b'],
      chars['1'],
    ]);
    expect(letters(text).map(l => l.ownPosition.x)).toEqual([
      0,
      width + 2,
      2 * (width + 2),
    ]);
    expect(text.size).toEqual(v(3 * width + 4, chars['a'].height));
  });

  it('ignores case and shows a placeholder for unknown characters', () => {
    const chars = GlobalContext.get('chars')['Chars'];
    expect(letters(new Text('A'))[0].texture).toBe(chars['a']);
    const unknown = letters(new Text('漢'))[0].texture;
    expect(unknown).toBeDefined();
    expect(unknown).not.toBe(chars['a']);
  });

  it('adds padding on every side', () => {
    const plain = new Text('ab');
    const padded = new Text('ab');
    padded.padding = v(6, 4);
    expect(padded.padding).toEqual(v(6, 4));
    expect(padded.size).toEqual(plain.size.add(v(12, 8)));
    expect(letters(padded)[0].ownPosition).toEqual(v(6, 4));
  });

  it('replaces its letters', () => {
    const text = new Text('abc');
    text.setText('d');
    expect(letters(text)).toHaveLength(1);
    expect(text.size).toEqual(new Text('d').size);
  });

  it('colours existing and future letters', () => {
    const text = new Text('ab');
    text.fillColor = '#ff0000';
    expect(letters(text).map(l => l.fillColor)).toEqual(['#ff0000', '#ff0000']);
    text.setText('c');
    expect(letters(text)[0].fillColor).toBe('#ff0000');
    text.fillColor = undefined;
    expect(letters(text)[0].fillColor).toBeUndefined();
  });

  it('can be built from tile numbers', () => {
    const tilemap = GlobalContext.get('assets')['Chars'].tilemaps['Chars'];
    const text = new Text();
    text.setTextFromCodes([53, 90]);
    expect(letters(text).map(l => l.texture)).toEqual([
      tilemap.get(53),
      tilemap.get(90),
    ]);
  });

  it('warns about tiles and tilemaps that do not exist', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const text = new Text('a');
    text.setTextFromCodes([53, 999_999]);
    expect(letters(text)).toHaveLength(1);
    text.setTextFromCodes([53], 'nope');
    expect(warn.mock.calls.flat()).toEqual([
      'Texture at index 999999 not found in tilemap',
      'Tilemap "nope" not found in asset "Chars"',
    ]);
  });

  it('has a cache key that covers everything visible about it', () => {
    const make = (change: (t: Text) => void = () => undefined) => {
      const text = new Text('ab');
      change(text);
      return text.cacheKey;
    };
    expect(make()).toBe(make());
    const keys = [
      make(),
      make(t => t.setText('ac')),
      make(t => (t.fillColor = 'red')),
      make(t => (t.scale = v(2, 1))),
      make(t => (t.scale = v(1, 2))),
      new Text('ab', 2).cacheKey,
      new Text('ab', 1, 'hero').cacheKey,
    ];
    expect(new Set(keys).size).toBe(keys.length);
    expect(make(t => (t.cacheable = false))).toBeUndefined();
  });

  it('keeps the letter spacing when scaled', () => {
    const text = new Text('ab', 1);
    text.scale = v(2, 2);
    const [a, b] = letters(text);
    expect(b.ownPosition.x - (a.ownPosition.x + a.width)).toBe(1);
  });

  it('can be empty', () => {
    const text = new Text('a');
    text.setText('');
    expect([text.width, text.height, letters(text).length]).toEqual([0, 0, 0]);
    const stage = new Stage(2, 1);
    stage.scene.addChild(text);
    expect(stage.render().pixels()).toEqual(['..']);
  });

  it('draws every character of both fonts', async () => {
    const stage = new Stage(300, 150);
    const lines = [
      'abcdefghijklm',
      'nopqrstuvwxyz',
      '0123456789',
      '!?.,:;-<>/()',
    ];
    lines.forEach((line, i) => {
      const regular = new Text(line);
      regular.position = v(2, 2 + i * 16);
      stage.scene.addChild(regular);
    });
    const hero = new Text('Markup 123', 0, 'hero');
    hero.position = v(2, 80);
    stage.scene.addChild(hero);
    const red = new Text('red text');
    red.fillColor = '#ff0000';
    red.position = v(2, 125);
    stage.scene.addChild(red);
    await expectGolden(stage.render().canvas, 'ui/text');
  });

  it('draws coloured text in exactly that colour', () => {
    const stage = new Stage(40, 20);
    const text = new Text('ab');
    text.fillColor = '#ff0000';
    stage.scene.addChild(text);
    const data = readRGBA(stage.render().canvas);
    const colours = new Set<string>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 255) {
        colours.add([data[i], data[i + 1], data[i + 2]].join());
      }
    }
    expect([...colours]).toEqual(['255,0,0']);
  });
});

describe('HighResText', () => {
  const dom = (text: HighResText) => text.attachedDOM as HTMLDivElement;

  it('puts every character in its own fixed-width cell', () => {
    const text = new HighResText('<a>');
    const cells = [...dom(text).children] as HTMLElement[];
    expect(cells.map(c => c.textContent)).toEqual(['<', 'a', '>']);
    expect(cells.map(c => parseFloat(c.style.width))).toEqual([7.2, 7.2, 7.2]);
    expect(text.width).toBeCloseTo(21.6);
    expect(text.height).toBe(12);
    expect(text.text).toBe('<a>');
  });

  it('replaces its text without ever treating it as HTML', () => {
    const text = new HighResText('abc');
    text.setText('<b>x</b>');
    expect(dom(text).textContent).toBe('<b>x</b>');
    expect(dom(text).querySelector('b')).toBeNull();
    expect(new HighResText().width).toBe(0);
  });

  it('is styled, and restyled, through the DOM', () => {
    const text = new HighResText('a', {
      color: 'rgb(1, 2, 3)',
      fontWeight: '700',
    });
    expect(dom(text).style.color).toBe('rgb(1, 2, 3)');
    expect(dom(text).style.fontWeight).toBe('700');
    expect(dom(text).style.pointerEvents).toBe('none');
    text.fillColor = 'red';
    expect([text.fillColor, dom(text).style.color]).toEqual(['red', 'red']);
    text.fillColor = undefined;
    expect(text.fillColor).toBe('red');
    text.updateStyle({ color: 'blue' });
    expect(dom(text).style.color).toBe('blue');
  });
});
