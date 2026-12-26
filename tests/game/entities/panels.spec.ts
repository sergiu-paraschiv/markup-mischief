import { beforeEach, describe, expect, it } from 'vitest';
import { GlobalContext, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { Texture } from '@engine/loaders';
import { StaticBody } from '@engine/physics';
import {
  Board,
  HighResText,
  Layout3Slice,
  Layout9Slice,
  PaperBoard,
  Platform,
  Tag,
} from '@game/entities';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { solid } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

beforeEach(() => loadGameAssets());

function draw(node: Node2D, width: number, height: number) {
  const stage = new Stage(width, height);
  stage.scene.addChild(node);
  return stage.render().pixels();
}

describe('Layout3Slice', () => {
  const slices = (width: number, size = 4) =>
    new Layout3Slice(
      width,
      solid('R', size, 1),
      solid('G', size, 1),
      solid('B', size, 1)
    );

  it('repeats the middle and cuts the last piece to fit', () => {
    expect(draw(slices(12), 16, 1)).toEqual(['RRRRGGGGBBBB....']);
    expect(draw(slices(14), 16, 1)).toEqual(['RRRRGGGGGGBBBB..']);
    expect(draw(slices(18), 18, 1)).toEqual(['RRRRGGGGGGGGGGBBBB']);
    expect(draw(slices(11), 16, 1)).toEqual(['RRRRGGGBBBB.....']);
  });

  it('hides the left part of the right cap when it is narrow', () => {
    // Right cap starts at x=4; its first 7 pixels are cut away.
    expect(draw(slices(14, 10), 16, 1)).toEqual(['RRRRRRRRRR.BBB..']);
  });

  it('reports its size, scaled', () => {
    const node = slices(14);
    expect(node.size).toEqual(v(14, 1));
    node.scale = v(2, 3);
    expect(node.size).toEqual(v(28, 3));
    expect(new Layout3Slice(0, undefined, undefined, undefined).height).toBe(0);
  });

  it('leaves the middle empty when its tile is missing', () => {
    const nothing = Texture.empty();
    for (const middle of [undefined, nothing]) {
      const slice = new Layout3Slice(50, undefined, middle, undefined);
      expect([slice.width, slice.children.length]).toEqual([50, 2]);
    }
  });

  it('has a cache key covering size, textures and colour', () => {
    const [l, c, r] = ['R', 'G', 'B'].map(k => solid(k, 4, 1));
    const key = (width: number, right = r, colour?: string) => {
      const node = new Layout3Slice(width, l, c, right);
      node.fillColor = colour;
      return node.cacheKey;
    };
    expect(key(10)).toBe(key(10));
    expect(
      new Set([key(10), key(11), key(10, l), key(10, r, 'red')]).size
    ).toBe(4);
    const off = new Layout3Slice(1, l, c, r);
    off.cacheable = false;
    expect(off.cacheKey).toBeUndefined();
  });
});

describe('Layout9Slice', () => {
  const tiles = ['R', 'G', 'B', 'C', 'K', 'M', 'Y', 'W', 'R'].map(k =>
    solid(k, 4, 4)
  );
  type Tile = (typeof tiles)[number];
  type Nine = [Tile, Tile, Tile, Tile, Tile, Tile, Tile, Tile, Tile];
  const panel = (width: number, height: number) =>
    new Layout9Slice(v(width, height), ...(tiles as Nine));

  it('keeps corners, repeats edges and fills the centre', () => {
    const top = 'RRRRGGGGGGBBBB';
    const middle = 'CCCCKKKKKKMMMM';
    const bottom = 'YYYYWWWWWWRRRR';
    expect(draw(panel(14, 13), 14, 13)).toEqual([
      ...Array(4).fill(top),
      ...Array(5).fill(middle),
      ...Array(4).fill(bottom),
    ]);
  });

  it('is only corners when there is no room for more', () => {
    expect(draw(panel(8, 8), 8, 8)).toEqual([
      ...Array(4).fill('RRRRBBBB'),
      ...Array(4).fill('YYYYRRRR'),
    ]);
  });

  it('cuts overlapping corners when it is smaller than two tiles', () => {
    // Right and bottom corners start at 2 and lose their first 3 pixels.
    expect(draw(panel(6, 6), 6, 6)).toEqual([
      'RRRR.B',
      'RRRR.B',
      'RRRR.B',
      'RRRR.B',
      '......',
      'YYYY.R',
    ]);
  });

  it('works with missing textures', () => {
    const none = undefined;
    const node = new Layout9Slice(
      v(8, 8),
      tiles[0],
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      none
    );
    expect(draw(node, 8, 8)[0]).toBe('RRRR....');
    expect(node.size).toEqual(v(8, 8));
    expect(node.cacheKey).toContain('none');
    node.cacheable = false;
    expect(node.cacheKey).toBeUndefined();
  });
});

describe('Boards and platforms', () => {
  it('draw as designed', async () => {
    const stage = new Stage(400, 260);
    stage.scene.addChild(new Board(v(10, 10), v(180, 110)));
    stage.scene.addChild(
      new Board(v(210, 10), v(180, 110), 'secondary', true, 'white')
    );
    stage.scene.addChild(
      new Board(v(10, 135), v(110, 90), 'primary', false, 'none')
    );
    stage.scene.addChild(new PaperBoard(v(135, 135), v(110, 90)));
    stage.scene.addChild(new PaperBoard(v(260, 135), v(110, 90), 'white'));
    stage.scene.addChild(new Platform(v(10, 240), v(320, 1)));
    await expectGolden(stage.render().canvas, 'ui/boards');
  });

  it('a board has its size, an outline and paper only when asked', () => {
    const plain = new Board(v(0, 0), v(100, 80), 'primary', false, 'none');
    expect(plain.size).toEqual(v(100, 80));
    expect(plain.paper).toBeUndefined();
    expect(plain.children).toHaveLength(1);
    const full = new Board(v(0, 0), v(100, 80), 'primary', true);
    expect(full.paper).toBeInstanceOf(PaperBoard);
    expect(full.children).toHaveLength(3);
    expect((full.children[0] as Node2D).size).toEqual(v(102, 84));
  });

  it('a resized board looks like a new one of that size', async () => {
    const build = (resize: boolean) => {
      const stage = new Stage(200, 150);
      const board = new Board(
        v(5, 5),
        resize ? v(80, 70) : v(180, 130),
        'primary',
        true,
        'none'
      );
      const overlay = new Tag(v(10, 10), 'top');
      board.addOverlay(overlay);
      stage.scene.addChild(board);
      stage.render();
      if (resize) {
        board.setSize(v(180, 130));
      }
      expect(board.children.at(-1)).toBe(overlay);
      expect(board.size).toEqual(v(180, 130));
      return stage.render().canvas.toDataURL();
    };
    expect(build(true)).toBe(build(false));
  });

  it('resizes its paper too', () => {
    const board = new Board(v(0, 0), v(80, 70));
    board.setSize(v(100, 90));
    expect(board.paper!.size).toEqual(v(100, 90));
  });

  it('a platform is a thin static body', () => {
    const platform = new Platform(v(32, 64), v(320, 1));
    expect(platform).toBeInstanceOf(StaticBody);
    expect(platform.collider.position).toEqual(v(32, 64));
    expect(platform.size).toEqual(v(320, 1));
  });
});

describe('Tag', () => {
  it('is as wide as its text', () => {
    const tag = new Tag(v(5, 6), '<em>', 'html');
    expect(tag.width).toBeCloseTo(4 * 7.2 + 4);
    expect(tag.text).toBe('<em>');
    expect(tag.tagType).toBe('html');
    expect(tag.children[1]).toBeInstanceOf(HighResText);
    expect(tag.position).toEqual(v(5, 6));
  });

  it('lights up and comes forward when highlighted, and goes back', () => {
    const stage = new Stage(10, 10);
    const tag = new Tag(v(0, 0), 'a');
    stage.scene.addChild(tag, 800);
    const paper = tag.children[0] as Node2D;
    tag.setHighlight(true);
    expect([tag.depth, paper.opacity, paper.fillColor]).toEqual([
      805,
      0.8,
      '#ffffff',
    ]);
    tag.setHighlight(true);
    expect(tag.depth).toBe(805);
    tag.setHighlight(false);
    expect([tag.depth, paper.opacity, paper.fillColor]).toEqual([
      800,
      1,
      undefined,
    ]);
  });

  it('is bigger on phones, but not too high to be carried', () => {
    GlobalContext.set('deviceInfo', { isMobile: true });
    const tag = new Tag(v(0, 0), 'ab');
    const text = tag.children[1] as HighResText;
    expect(text.height).toBe(18);
    expect(tag.width).toBeCloseTo(1.5 * (2 * 7.2 + 4));
    expect(tag.height).toBe(24);
    expect(tag.collider.dimensions).toEqual(v(tag.width, 24));
    // The same space on all sides
    expect(text.position).toEqual(v(3, 3));
    expect(tag.width - text.width).toBeCloseTo(6);
  });

  it('paper is as sharp on phones', async () => {
    GlobalContext.set('deviceInfo', { isMobile: true });
    const stage = new Stage(220, 60);
    stage.scene.addChild(new Tag(v(5, 4), '}'));
    stage.scene.addChild(new Tag(v(40, 4), '</button>'));
    stage.scene.addChild(new Tag(v(5, 32), 'text-align:'));
    await expectGolden(stage.render().canvas, 'ui/tags-phone');
  });

  it('paper draws at every length used in the levels', async () => {
    const stage = new Stage(260, 130);
    [
      '}',
      '<p>',
      '</a>',
      'text',
      '40px;',
      '</em>',
      '<br/>',
      '<strong>',
      '</button>',
      'font-size:',
      'background:',
      'text-align:',
    ].forEach((text, i) =>
      stage.scene.addChild(
        new Tag(v(5 + (i % 2) * 120, 4 + Math.floor(i / 2) * 20), text)
      )
    );
    const lit = new Tag(v(215, 4), 'lit');
    lit.setHighlight(true);
    stage.scene.addChild(lit);
    await expectGolden(stage.render().canvas, 'ui/tags');
  });
});
