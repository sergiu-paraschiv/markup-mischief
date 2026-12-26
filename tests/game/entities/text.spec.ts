import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { GlobalContext, Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { FixedSizeLayoutFlex, HighResText, Text } from '@game/entities';
import { DeviceSettings } from '@game/settings';
import { getGlyph } from '@src/gui/text/pixelFont';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { readPixels, readRGBA } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);
const letters = (text: Text) => text.children as Sprite[];

describe('Text', () => {
  beforeEach(() => loadGameAssets());

  it('places one sprite per letter, side by side', () => {
    const glyphs = ['a', 'l', '1'].map(getGlyph);
    const [a, l, one] = glyphs.map(({ width }) => width);
    const text = new Text('al1', 2);
    expect(letters(text).map(({ texture }) => texture)).toEqual(glyphs);
    expect(letters(text).map(({ ownPosition }) => ownPosition.x)).toEqual([
      0,
      a + 2,
      a + 2 + l + 2,
    ]);
    expect(text.size).toEqual(v(a + l + one + 4, 10));
  });

  it('has small letters, capitals and a box for unknown characters', () => {
    const texture = (text: string) => letters(new Text(text))[0].texture;
    expect(texture('A')).not.toBe(texture('a'));
    expect(texture('漢')).toBe(texture('é'));
    expect(texture('漢')).not.toBe(texture('a'));
    // Names that every object has are not letters
    expect(getGlyph('constructor')).toBe(texture('漢'));
  });

  it('has only capitals in the font for titles', () => {
    const chars = GlobalContext.get('chars')['CharsHero'];
    const textures = (text: string) =>
      letters(new Text(text, 0, 'hero')).map(l => l.texture);
    expect(textures('Aa')).toEqual([chars['a'], chars['a']]);
    expect(textures('漢')).toEqual([chars['__unknown__']]);
  });

  it('has a different picture for every character on a keyboard', () => {
    const chars = [
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
      ...`.,:;!?'"-+=/()<>{}#%&*@_$^~[]|`,
      '\\',
      '`',
    ];
    const pictures = chars.map(char => {
      const canvas = getGlyph(char).toCanvas();
      const { width, height } = canvas;
      const data = readRGBA(canvas);
      const rows = Array.from({ length: height }, (_, y) =>
        Array.from({ length: width }, (_, x) =>
          data[(y * width + x) * 4 + 3] ? '#' : '.'
        ).join('')
      );
      // Nothing empty at the sides, or letters would stand apart
      expect(
        rows.some(r => r.startsWith('#')),
        char
      ).toBe(true);
      expect(
        rows.some(r => r.endsWith('#')),
        char
      ).toBe(true);
      expect(height, char).toBe(10);
      return rows.join('/');
    });
    expect(new Set(pictures).size).toBe(chars.length);
  });

  it('draws letters pixel by pixel', () => {
    const text = new Text('gi');
    text.fillColor = '#ff0000';
    const stage = new Stage(7, 10);
    stage.scene.addChild(text);
    expect(readPixels(stage.render().canvas)).toEqual([
      '.......',
      '......R',
      '.......',
      '.RRRR.R',
      'R...R.R',
      'R...R.R',
      'R...R.R',
      '.RRRR.R',
      '....R..',
      '.RRR...',
    ]);
  });

  it('adds padding on every side', () => {
    const plain = new Text('ab');
    const padded = new Text('ab');
    padded.padding = v(6, 4);
    expect(padded.padding).toEqual(v(6, 4));
    expect(padded.size).toEqual(plain.size.add(v(12, 8)));
    expect(letters(padded)[0].ownPosition).toEqual(v(6, 4));
  });

  it('already has its new size when the layout around it hears of a change', () => {
    const text = new Text('abc');
    const layout = new FixedSizeLayoutFlex(v(0, 0), v(100, 50));
    layout.justifyContent = 'flex-end';
    layout.alignItems = 'flex-end';
    layout.addChild(text);
    text.setText('a longer text');
    expect(text.ownPosition).toEqual(v(100, 50).sub(text.size));
    text.updateFont();
    expect(text.ownPosition).toEqual(v(100, 50).sub(text.size));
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
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      'abcdefghijklmnopqrstuvwxyz',
      '0123456789 !?.,:;-+=<>/(){}',
      `The "quick" brown_fox's 50% & #1 @*`,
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

describe('Text in a crisp font', () => {
  beforeEach(async () => {
    await loadGameAssets();
    localStorage.clear();
    DeviceSettings['instance'] = undefined;
    DeviceSettings.getInstance().font = 'crisp';
    return () => {
      localStorage.clear();
      DeviceSettings['instance'] = undefined;
    };
  });
  const dom = (text: Text) => text.attachedDOM as HTMLElement;

  it('is shown by the browser, in the space of the pixel font', () => {
    const text = new Text('Fierce Tooth');
    text.padding = v(7, 5);
    text.scale = v(2, 2);
    const { size } = text;
    expect(letters(text).some(letter => letter.isVisible)).toBe(false);
    expect(text.cacheKey).toBeUndefined();
    const stage = new Stage(300, 100);
    stage.scene.addChild(text);
    stage.render();
    const box = dom(text).getBoundingClientRect();
    expect([box.width, box.height]).toEqual([size.x, size.y]);

    DeviceSettings.getInstance().font = 'pixel';
    text.updateFont();
    expect(text.size).toEqual(size);
    expect(letters(text).every(letter => letter.isVisible)).toBe(true);
    const old = dom(text);
    stage.render();
    expect(old).toBeUndefined();
    expect(stage.root.querySelector('div')).toBeNull();
  });

  it.each([
    'Continue - Level 50',
    'WWWWWWWW',
    'iiiiiiii',
    'Going back to level 1 cannot be undone.',
    'player@example.test',
  ])('fits: %s', label => {
    const text = new Text(label);
    const stage = new Stage(300, 100);
    stage.scene.addChild(text);
    stage.render();
    expect(dom(text).textContent).toBe(label);
    const range = document.createRange();
    range.selectNodeContents(dom(text));
    expect(range.getBoundingClientRect().width).toBeLessThanOrEqual(
      text.width + 0.5
    );
  });

  it('can use free space, so that narrow numbers are as big as others', () => {
    const sizeOf = (text: Text) => parseFloat(dom(text).style.fontSize);
    const text = new Text('11');
    const { size } = text;
    expect(sizeOf(text)).toBeLessThan(sizeOf(new Text('20')));
    text.crispOverhang = 3;
    expect(sizeOf(text)).toBe(9);
    expect(text.size).toEqual(size);
    const stage = new Stage(100, 40);
    text.position = v(20, 10);
    stage.scene.addChild(text);
    stage.render();
    const { left, width } = dom(text).getBoundingClientRect();
    expect([left, width]).toEqual([17, size.x + 6]);

    DeviceSettings.getInstance().font = 'pixel';
    text.updateFont();
    expect(text.attachedDOMOffset.x).toBe(0);
  });

  it.each([
    // The face of a button, without its border and shadow: rows 3 to 14 on
    // computers, 3 to 34 on phones
    [1, 9],
    [2, 19],
  ])('is in the middle of a button (scale %i)', async (scale, middle) => {
    const zoom = 10;
    // On a real screenshot, because the canvas does not have this text
    const text = new Text('H');
    text.padding = v(7, 5);
    text.scale = v(scale, scale);
    const stage = new Stage(60, 40, { zoom });
    stage.root.style.background = 'white';
    stage.scene.addChild(text);
    stage.render(2);
    const image = new Image();
    image.src = `data:image/png;base64,${await page.screenshot({
      element: stage.canvas,
      base64: true,
      save: false,
    })}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    const data = readRGBA(canvas);
    const rows: number[] = [];
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (data[(y * canvas.width + x) * 4] < 128) {
          rows.push(y);
          break;
        }
      }
    }
    const perPixel = canvas.height / 40;
    const crisp = (rows[0] + rows[rows.length - 1] + 1) / 2 / perPixel;
    expect(Math.abs(crisp - middle), `${crisp}`).toBeLessThan(0.6);
  });

  it('has the colour of the text', () => {
    const text = new Text('a');
    expect(dom(text).style.color).toBe('rgb(51, 50, 61)');
    text.fillColor = 'red';
    expect(dom(text).style.color).toBe('red');
    text.setText('b');
    expect(dom(text).style.color).toBe('red');
    text.fillColor = undefined;
    expect(dom(text).style.color).toBe('rgb(51, 50, 61)');
  });

  it('leaves titles, symbols and empty texts as they are', () => {
    const symbol = new Text('a');
    symbol.setTextFromCodes([53]);
    const texts = [new Text('Title', 1, 'hero'), symbol, new Text(' ')];
    texts.forEach(text => expect(text.attachedDOM).toBeUndefined());
    expect(letters(symbol)).toHaveLength(1);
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

  it('has bigger cells for a bigger font', () => {
    const text = new HighResText('<a>', { fontSize: 20 });
    expect([text.width, text.height]).toEqual([36, 20]);
    expect(dom(text).style.fontSize).toBe('20px');
    text.updateStyle({ fontSize: 10 });
    expect([text.width, text.height]).toEqual([18, 10]);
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
