import { beforeAll, expect, it } from 'vitest';
import { SpriteMash, SpriteMashData } from '@engine/elements';
import BOARD from '@src/game/scenes/level/Board_Background.json';
import CSS_BOARD from '@src/game/scenes/level/Board_CSS_BackgroundOverlay.json';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { Stage } from '@tests/helpers/stage';

beforeAll(() => loadGameAssets());

const pixels = (mash: SpriteMash, frames: number) => {
  const stage = new Stage(768, 512);
  stage.scene.addChild(mash);
  stage.render(frames);
  const { data } = stage.canvas.getContext('2d')!.getImageData(0, 0, 768, 512);
  return data;
};

it.each([
  ['board', BOARD],
  ['CSS overlay', CSS_BOARD],
])('merging the tiles of the %s does not change the picture', (name, json) => {
  const data = json as SpriteMashData;
  for (const frames of [1, 2, 30]) {
    const separate = pixels(SpriteMash.fromData(data), frames);
    const merged = pixels(
      SpriteMash.fromData(data).mergeStaticSprites(name),
      frames
    );
    let difference = 0;
    separate.forEach((value, i) => {
      difference = Math.max(difference, Math.abs(value - merged[i]));
    });
    expect(difference).toBeLessThanOrEqual(2);
  }
});
