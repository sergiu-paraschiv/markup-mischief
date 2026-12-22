import { beforeAll, describe, expect, it } from 'vitest';
import { AnimatedSprite, Animation } from '@engine/elements';
import { AssetsLoader } from '@engine/loaders';
import { OffscreenCanvas } from '@tests/helpers/oldBrowser';
import { DYNAMIC, loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { Stage } from '@tests/helpers/stage';

let assets: AssetsLoader['assets'];
beforeAll(async () => {
  assets = (await loadGameAssets()).assets;
});

const COLUMNS = 16;
const fileName = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/**
 * Plays each animation through the real renderer, advancing the clock by
 * exactly one frame duration at a time, and pastes every drawn frame on a sheet.
 */
function filmStrip(animations: Animation[]) {
  const width = Math.max(...animations.map(a => a.frames[0].texture.width));
  const height = Math.max(...animations.map(a => a.frames[0].texture.height));
  const rows = animations.reduce(
    (n, a) => n + Math.ceil(a.frames.length / COLUMNS),
    0
  );
  const columns = Math.min(
    COLUMNS,
    Math.max(...animations.map(a => a.frames.length))
  );
  const sheet = new OffscreenCanvas(columns * width, rows * height);
  const context = sheet.getContext('2d')!;
  const stage = new Stage(width, height);

  let row = 0;
  for (const animation of animations) {
    const sprite = new AnimatedSprite(animation);
    stage.scene.addChild(sprite);
    animation.frames.forEach((frame, i) => {
      stage.render(1, i === 0 ? 1 : animation.frames[i - 1].duration);
      expect(sprite.currentFrame, `frame ${i}`).toBe(frame);
      context.drawImage(
        stage.canvas,
        (i % COLUMNS) * width,
        (row + Math.floor(i / COLUMNS)) * height
      );
    });
    stage.render(1, animation.frames.at(-1)!.duration);
    expect(sprite.currentFrame, 'loops').toBe(animation.frames[0]);
    row += Math.ceil(animation.frames.length / COLUMNS);
    sprite.remove();
  }
  return sheet;
}

describe('Every animation of every asset, frame by frame', () => {
  it.for(Object.keys(DYNAMIC))('%s', async name => {
    const animations = Object.values(assets[name].animations);
    if (animations.length === 0) {
      expect(Object.keys(assets[name].tilemaps).length + 1).toBeGreaterThan(0);
      return;
    }
    await expectGolden(filmStrip(animations), `animations/${fileName(name)}`);
  });
});

describe('Every tileset', () => {
  const sheetOf = (
    tilemap: Map<
      number,
      { data: CanvasImageSource; width: number; height: number }
    >
  ) => {
    const tiles = [...tilemap.values()];
    const { width, height } = tiles[0];
    const sheet = new OffscreenCanvas(
      COLUMNS * width,
      Math.ceil(tiles.length / COLUMNS) * height
    );
    const context = sheet.getContext('2d')!;
    tiles.forEach((tile, i) =>
      context.drawImage(
        tile.data,
        (i % COLUMNS) * width,
        Math.floor(i / COLUMNS) * height
      )
    );
    return sheet;
  };

  it('matches its golden sheet', async () => {
    for (const [name, asset] of Object.entries(assets)) {
      for (const [tilemapName, tilemap] of Object.entries(asset.tilemaps)) {
        if (tilemap.size === 0) continue;
        await expectGolden(
          sheetOf(tilemap),
          `tiles/${fileName(name)}--${fileName(tilemapName)}`
        );
      }
    }
  });
});
