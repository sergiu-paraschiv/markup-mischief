import { afterEach, describe, expect, it, vi } from 'vitest';
import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import EnlargedImages from '@src/engine/renderer/EnlargedImages';
import { canvasFrom, readPixels, textureFrom } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const ROWS = ['RGB', 'YWK'];

/** A stage with a picture in a part of the scene that is drawn bigger */
function magnified(scale: number, x = 0) {
  const stage = new Stage(12, 8);
  const parent = new Node2D(new Vector(), [
    new Sprite(textureFrom(ROWS), new Vector(x, 0)),
  ]);
  parent.contentScale = scale;
  stage.scene.addChild(parent);
  const context = stage.canvas.getContext('2d') as CanvasRenderingContext2D;
  return { stage, drawImage: vi.spyOn(context, 'drawImage') };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Pictures at sizes in between', () => {
  // Firefox with a graphics card takes another pixel in every frame where the
  // middle of a big pixel is exactly between two small ones
  it.each([1.25, 1.5, 1.75, 2.5])(
    'leaves nothing for the browser to round at %s times the size',
    scale => {
      for (const x of [0, 1, 2]) {
        const { stage, drawImage } = magnified(scale, x);
        stage.render();
        expect(drawImage).toHaveBeenCalledTimes(1);
        const [image, left, top, width, height] = drawImage.mock
          .calls[0] as unknown as [OffscreenCanvas, ...number[]];
        expect(width * scale).toBeCloseTo(image.width, 9);
        expect(height * scale).toBeCloseTo(image.height, 9);
        expect(left * scale).toBeCloseTo(Math.round(left * scale), 9);
        expect(top * scale).toBeCloseTo(Math.round(top * scale), 9);
      }
    }
  );

  it('takes the second pixel where the middle is between two', () => {
    const enlarged = new EnlargedImages();
    const picture = enlarged.get(canvasFrom(['RGB']), 3, 1, 5, 1);
    expect(readPixels(picture)).toEqual(['RRGBB']);
    // The middle of the second of three is between R and G
    const tie = enlarged.get(canvasFrom(['RG', 'BW']), 2, 2, 3, 3);
    expect(readPixels(tie)).toEqual(['RGG', 'BWW', 'BWW']);
  });

  it('keeps what is see-through', () => {
    const picture = new EnlargedImages().get(canvasFrom(['R.']), 2, 1, 5, 2);
    expect(readPixels(picture)).toEqual(['RR...', 'RR...']);
  });

  it('draws the same picture in every frame', () => {
    const { stage, drawImage } = magnified(1.5);
    const first = stage.render().pixels();
    expect(stage.render(3).pixels()).toEqual(first);
    const images = new Set(drawImage.mock.calls.map(([image]) => image));
    expect(images.size).toBe(1);
  });

  it('makes each size only once, also when many are needed', () => {
    const enlarged = new EnlargedImages();
    const image = canvasFrom(ROWS);
    const sizes = [4, 5, 6, 7].flatMap(w => [3, 4].map(h => [w, h]));
    const make = () => sizes.map(([w, h]) => enlarged.get(image, 3, 2, w, h));
    const first = make();
    make().forEach((picture, i) => expect(picture).toBe(first[i]));
  });

  it('draws at whole sizes without making a picture of its own', () => {
    const { stage, drawImage } = magnified(2);
    expect(stage.render().pixels(0, 0, 6, 4)).toEqual([
      'RRGGBB',
      'RRGGBB',
      'YYWWKK',
      'YYWWKK',
    ]);
    const [image] = drawImage.mock.calls[0] as unknown as [{ width: number }];
    expect(image.width).toBe(3);
  });
});
