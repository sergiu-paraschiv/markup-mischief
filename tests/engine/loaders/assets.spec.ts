import { describe, expect, it, vi } from 'vitest';
import {
  AsepriteAnimationMeta,
  AsepriteTextureMeta,
  AssetsLoader,
  Char,
  LoadingProgress,
  Texture,
} from '@engine/loaders';
import {
  asepriteUrl,
  cel,
  layer,
  tags,
  tileset,
} from '@tests/helpers/asepriteFile';
import { canvasFrom, imageDataFrom, readPixels } from '@tests/helpers/pixels';

const rgba = (rows: string[]) => imageDataFrom(rows).data;

describe('AssetsLoader', () => {
  const heroUrl = () =>
    asepriteUrl({
      width: 1,
      height: 1,
      frames: [
        {
          chunks: [
            tags({ name: 'Idle', from: 0, to: 0 }),
            tileset('T', 1, 1, [rgba(['.']), rgba(['R'])]),
            layer('Tiles', { tileset: 0 }),
            layer('Grid'),
            cel(1, 1, 1, rgba(['K'])),
          ],
        },
      ],
    });
  const lettersUrl = () =>
    asepriteUrl({
      width: 1,
      height: 1,
      frames: [
        {
          chunks: [
            tileset('T', 1, 1, [rgba(['.']), rgba(['G']), rgba(['B'])]),
            layer('Letters', { tileset: 0 }),
          ],
        },
      ],
    });

  it('loads animations, tilemaps and characters and reports progress', async () => {
    const loader = new AssetsLoader();
    const progress: LoadingProgress[] = [];
    await loader.init(
      { Hero: { path: heroUrl() } },
      {
        Letters: {
          path: lettersUrl(),
          map: { [Char.UNKNOWN]: 0, a: 1, b: 2, c: 99 },
        },
      },
      p => progress.push(p)
    );

    const hero = loader.assets['Hero'];
    expect(Object.keys(hero.animations)).toEqual(['Idle']);
    expect(readPixels(hero.tilemaps['Tiles'].get(1)!.toCanvas())).toEqual([
      'R',
    ]);
    // The Grid guide layer is never drawn.
    expect(
      readPixels(hero.animations['Idle'].frames[0].texture.toCanvas())
    ).toEqual(['.']);

    const { a, b, c } = loader.chars['Letters'];
    expect(readPixels(a!.toCanvas())).toEqual(['G']);
    expect(readPixels(b!.toCanvas())).toEqual(['B']);
    expect(c).toBeUndefined();
    expect(loader.chars['Letters'][Char.UNKNOWN]).toBeDefined();

    expect(progress).toEqual([
      { current: 1, total: 2, percentage: 50, currentFile: 'Hero' },
      { current: 2, total: 2, percentage: 100, currentFile: 'Letters' },
    ]);
  });

  it('loads layers as pictures, without the other layers', async () => {
    const loader = new AssetsLoader();
    await loader.init({ Hero: { path: heroUrl(), layers: ['Grid'] } });
    const { pictures, animations } = loader.assets['Hero'];
    expect(readPixels(pictures!['Grid'].toCanvas())).toEqual(['K']);
    expect(readPixels(animations['Idle'].frames[0].texture.toCanvas())).toEqual(
      ['.']
    );
  });

  it('works without characters', async () => {
    const loader = new AssetsLoader();
    await loader.init({});
    expect(loader.assets).toEqual({});
    expect(loader.chars).toEqual({});
  });
});

describe('Texture', () => {
  it('starts empty and has a unique id', () => {
    const [a, b] = [Texture.empty(), Texture.empty()];
    expect([a.width, a.height]).toEqual([0, 0]);
    expect(a.id).not.toBe(b.id);
  });

  it('loads an image file', async () => {
    const blob = await canvasFrom(['RG', 'B.']).convertToBlob();
    const texture = Texture.load(URL.createObjectURL(blob));
    await vi.waitFor(() => expect(texture.width).toBe(2));
    expect(texture.height).toBe(2);
    expect(readPixels(texture.toCanvas())).toEqual(['RG', 'B.']);
  });
});

describe('Aseprite metadata', () => {
  it('serialises to plain objects', () => {
    expect(new AsepriteTextureMeta('Ship', 'Hull', 7).toObject()).toEqual({
      asset: 'Ship',
      tileset: 'Hull',
      tileId: 7,
    });
    expect(new AsepriteAnimationMeta('Ship', 'Sail').toObject()).toEqual({
      asset: 'Ship',
      animationName: 'Sail',
    });
  });
});
