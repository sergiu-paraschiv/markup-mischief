import { describe, expect, it, vi } from 'vitest';
import { AnimationDirection, AnimationRepeat } from '@engine/elements';
import { Aseprite, Texture } from '@engine/loaders';
import AsepriteLoader from '@src/engine/loaders/aseprite/AsepriteLoader';
import {
  asepriteUrl,
  cel,
  externalTileset,
  layer,
  linkedCel,
  oldPalette,
  palette,
  tags,
  tilemapCel,
  tileset,
  unknownChunk,
} from '@tests/helpers/asepriteFile';
import { imageDataFrom, pixelAt, readPixels } from '@tests/helpers/pixels';

const rgba = (rows: string[]) => imageDataFrom(rows).data;
const see = (texture: Texture | undefined) =>
  readPixels(texture!.toOffscreenCanvas());

describe('Aseprite frames', () => {
  it('decodes a 32-bit image pixel by pixel', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 3,
        height: 2,
        frames: [
          {
            duration: 70,
            chunks: [layer('Art'), cel(0, 3, 2, rgba(['RGB', '.WK']))],
          },
        ],
      })
    );
    const frame = await file.getFrame(0);
    expect(frame.duration).toBe(70);
    expect([frame.texture.width, frame.texture.height]).toEqual([3, 2]);
    expect(see(frame.texture)).toEqual(['RGB', '.WK']);
  });

  it('places cels by offset and crops them to the image', async () => {
    const image = rgba(['RG', 'BW']);
    const file = await Aseprite.load(
      asepriteUrl({
        width: 3,
        height: 3,
        frames: [
          { chunks: [layer('Art'), cel(0, 2, 2, image, { x: 1, y: 1 })] },
          { chunks: [cel(0, 2, 2, image, { x: -1, y: -1 })] },
        ],
      })
    );
    const [inside, cropped] = await file.getFrames(0, 1);
    expect(see(inside.texture)).toEqual(['...', '.RG', '.BW']);
    expect(see(cropped.texture)).toEqual(['W..', '...', '...']);
  });

  it('stacks layers in order and leaves out hidden and ignored ones', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 4,
        height: 1,
        frames: [
          {
            chunks: [
              layer('Bottom'),
              layer('Top'),
              layer('Hidden', { visible: false }),
              layer('Grid'),
              cel(0, 4, 1, rgba(['RRRR'])),
              cel(1, 4, 1, rgba(['.GG.'])),
              cel(2, 4, 1, rgba(['K...'])),
              cel(3, 4, 1, rgba(['...K'])),
            ],
          },
        ],
      })
    );
    file.ignoreLayers(['Grid']);
    expect(see((await file.getFrame(0)).texture)).toEqual(['RGGR']);
  });

  it('multiplies cel and layer opacity', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [
          {
            chunks: [
              layer('Art', { opacity: 128 }),
              cel(0, 1, 1, rgba(['W']), { opacity: 128 }),
            ],
          },
        ],
      })
    );
    const { texture } = await file.getFrame(0);
    const [r, g, b, a] = pixelAt(texture.toOffscreenCanvas(), 0, 0);
    expect([r, g, b]).toEqual([255, 255, 255]);
    expect(a).toBeGreaterThanOrEqual(63);
    expect(a).toBeLessThanOrEqual(65);
  });

  it('decodes 16-bit grayscale', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 3,
        height: 1,
        colorDepth: 16,
        frames: [
          { chunks: [layer('Art'), cel(0, 3, 1, [0, 255, 255, 255, 9, 0])] },
        ],
      })
    );
    expect(see((await file.getFrame(0)).texture)).toEqual(['KW.']);
  });

  it('reuses the pixels of a linked frame', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 2,
        height: 1,
        frames: [
          { chunks: [layer('Art'), cel(0, 2, 1, rgba(['RB']))] },
          { duration: 40, chunks: [linkedCel(0, 0)] },
        ],
      })
    );
    const linked = await file.getFrame(1);
    expect(see(linked.texture)).toEqual(['RB']);
    expect(linked.duration).toBe(40);
  });

  it('skips a linked cel on an ignored layer', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [
          { chunks: [layer('Grid'), cel(0, 1, 1, rgba(['K']))] },
          { chunks: [linkedCel(0, 0)] },
        ],
      })
    );
    file.ignoreLayers(['Grid']);
    expect(see((await file.getFrame(1)).texture)).toEqual(['.']);
  });

  it('ignores chunks it does not know and reads old chunk counts', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [
          {
            oldCountOnly: true,
            chunks: [
              unknownChunk(),
              oldPalette([[1, 2, 3]]),
              externalTileset('Elsewhere'),
              layer('Art'),
              cel(0, 1, 1, rgba(['G'])),
            ],
          },
        ],
      })
    );
    expect(see((await file.getFrame(0)).texture)).toEqual(['G']);
  });

  it('decodes each frame only once', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [{ chunks: [layer('Art'), cel(0, 1, 1, rgba(['G']))] }],
      })
    );
    expect(await file.getFrame(0)).toBe(await file.getFrame(0));
  });

  it('keeps the opacity of indexed colours', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 3,
        height: 1,
        colorDepth: 8,
        transparentIndex: 0,
        frames: [
          {
            chunks: [
              palette(0, [
                { rgba: [0, 0, 0, 255] },
                { rgba: [255, 0, 0, 255], name: 'red' },
              ]),
              layer('Art'),
              cel(0, 3, 1, [0, 1, 9]),
            ],
          },
        ],
      })
    );
    const canvas = (await file.getFrame(0)).texture.toOffscreenCanvas();
    expect([0, 1, 2].map(x => pixelAt(canvas, x, 0)[3])).toEqual([0, 255, 0]);
  });

  it('shows the cel of its own layer for a linked cel', async () => {
    const file = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [
          {
            chunks: [
              layer('A'),
              layer('B'),
              cel(0, 1, 1, rgba(['.'])),
              cel(1, 1, 1, rgba(['K']), { opacity: 128 }),
            ],
          },
          { chunks: [linkedCel(0, 0), linkedCel(1, 0)] },
        ],
      })
    );
    const [original, linked] = await file.getFrames(0, 1);
    const alpha = (t: Texture) => pixelAt(t.toOffscreenCanvas(), 0, 0)[3];
    expect(alpha(linked.texture) - alpha(original.texture)).toBe(0);
  });
});

describe('Aseprite animations', () => {
  const file = () =>
    Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [
          {
            duration: 100,
            chunks: [
              tags(
                { name: 'Loop', from: 0, to: 2 },
                { name: 'Back', from: 1, to: 2, direction: 1, repeat: 1 },
                { name: 'Pong', from: 0, to: 1, direction: 2, repeat: 2 },
                { name: 'Five', from: 2, to: 2, direction: 3, repeat: 5 }
              ),
              layer('Art'),
              cel(0, 1, 1, rgba(['R'])),
            ],
          },
          { duration: 50, chunks: [cel(0, 1, 1, rgba(['G']))] },
          { duration: 200, chunks: [cel(0, 1, 1, rgba(['B']))] },
        ],
      })
    );

  it('lists tags and loads their frames and timing', async () => {
    const aseprite = await file();
    expect(aseprite.getAnimationNames()).toEqual([
      'Loop',
      'Back',
      'Pong',
      'Five',
    ]);
    const loop = await aseprite.getAnimation('Loop');
    expect(loop.frames.map(f => [see(f.texture)[0], f.duration])).toEqual([
      ['R', 100],
      ['G', 50],
      ['B', 200],
    ]);
    expect(loop).toMatchObject({
      duration: 350,
      direction: AnimationDirection.Forward,
      repeat: AnimationRepeat.Default,
      repeatTimes: 0,
    });
  });

  it.each([
    ['Back', AnimationDirection.Reverse, AnimationRepeat.Once, 0],
    ['Pong', AnimationDirection.PingPong, AnimationRepeat.Twice, 0],
    ['Five', AnimationDirection.PingPongReverse, AnimationRepeat.Fixed, 5],
  ])(
    'reads direction and repeat of %s',
    async (name, direction, repeat, times) => {
      expect(await (await file()).getAnimation(name)).toMatchObject({
        direction,
        repeat,
        repeatTimes: times,
      });
    }
  );

  it('explains what is missing', async () => {
    await expect((await file()).getAnimation('Nope')).rejects.toThrow(
      'Nope not found'
    );
    const untagged = await Aseprite.load(
      asepriteUrl({ width: 1, height: 1, frames: [{ chunks: [layer('A')] }] })
    );
    expect(untagged.getAnimationNames()).toEqual([]);
    await expect(untagged.getAnimation('Nope')).rejects.toThrow('no tags');
  });

  it('tells tags with the same name apart', async () => {
    // Merchant Ship, Shooter Traps and both Dialogue files do this.

    const aseprite = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [
          {
            duration: 10,
            chunks: [
              tags(
                { name: 'Idle', from: 0, to: 0 },
                { name: 'Idle', from: 1, to: 1 }
              ),
              layer('Art'),
            ],
          },
          { duration: 20, chunks: [] },
        ],
      })
    );
    const names = aseprite.getAnimationNames();
    const durations = [];
    for (const name of names) {
      durations.push((await aseprite.getAnimation(name)).duration);
    }
    expect(durations).toEqual([10, 20]);
  });
});

describe('Aseprite tilemaps', () => {
  const file = (baseIndex = 1) =>
    Aseprite.load(
      asepriteUrl({
        width: 4,
        height: 4,
        frames: [
          {
            chunks: [
              tileset(
                'Tiles',
                2,
                2,
                [rgba(['..', '..']), rgba(['RG', 'BW']), rgba(['KK', 'K.'])],
                baseIndex
              ),
              layer('Plain'),
              layer('Ground', { tileset: 0 }),
              tilemapCel(1),
            ],
          },
        ],
      })
    );

  it('cuts a tileset into textures keyed by tile id', async () => {
    const aseprite = await file();
    expect(aseprite.getTilemapNames()).toEqual(['Ground']);
    const map = await aseprite.getTilemap('Ground');
    expect([...map.keys()]).toEqual([0, 1, 2]);
    expect(see(map.get(1))).toEqual(['RG', 'BW']);
    expect(see(map.get(2))).toEqual(['KK', 'K.']);
    expect(await aseprite.getTilemap('Ground')).toBe(map);
  });

  it('respects the base index of the tileset', async () => {
    const map = await (await file(10)).getTilemap('Ground');
    expect([...map.keys()]).toEqual([9, 10, 11]);
  });

  it('rejects unknown layers and layers without tiles', async () => {
    const aseprite = await file();
    await expect(aseprite.getTilemap('Sky')).rejects.toThrow('Sky not found');
    await expect(aseprite.getTilemap('Plain')).rejects.toThrow('not a Tilemap');
  });
});

describe('Aseprite files', () => {
  it('rejects files with the wrong magic number', async () => {
    const url = asepriteUrl({
      width: 1,
      height: 1,
      magic: 0x1234,
      frames: [{ chunks: [] }],
    });
    await expect(Aseprite.load(url)).rejects.toThrow('magic number');
  });

  it('downloads the same file only once', async () => {
    const url = asepriteUrl({
      width: 1,
      height: 1,
      frames: [{ chunks: [layer('A')] }],
    });
    const fetchSpy = vi.spyOn(window, 'fetch');
    await Promise.all([Aseprite.load(url), Aseprite.load(url)]);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('rejects two chunks where only one is allowed', async () => {
    const aseprite = await Aseprite.load(
      asepriteUrl({
        width: 1,
        height: 1,
        frames: [{ chunks: [tags(), tags()] }],
      })
    );
    expect(() => aseprite.getAnimationNames()).toThrow('Multiple Chunks');
  });

  it('fails clearly when used before loading', async () => {
    const empty = new Aseprite(new AsepriteLoader());
    expect(() => empty.getAnimationNames()).toThrow('not loaded');
    expect(() => empty.getTilemapNames()).toThrow('not loaded');
    expect(() => new AsepriteLoader().findFrameChunks(0, 1)).toThrow(
      'not loaded'
    );
    await expect(empty.getFrame(0)).rejects.toThrow('not loaded');
    await expect(empty.getAnimation('A')).rejects.toThrow('not loaded');
    await expect(empty.getTilemap('A')).rejects.toThrow('not loaded');
  });

  it('tries a failed download again', async () => {
    const url = asepriteUrl({
      width: 1,
      height: 1,
      frames: [{ chunks: [layer('A')] }],
    });
    vi.spyOn(window, 'fetch').mockRejectedValueOnce(new Error('offline'));
    await Aseprite.load(url).catch(() => undefined);
    expect(
      await Aseprite.load(url).then(
        () => 'recovered',
        () => 'still failing'
      )
    ).toBe('recovered');
  });
});
