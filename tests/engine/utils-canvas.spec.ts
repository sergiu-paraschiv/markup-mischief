import { expect, it, vi } from 'vitest';
import { createCanvas, createImage } from '@engine/utils';
import { isOldBrowser } from '@tests/helpers/oldBrowser';
import { imageDataFrom, readPixels } from '@tests/helpers/pixels';

const cases = isOldBrowser ? ['without'] : ['with', 'without'];

it.each(cases)('draws %s OffscreenCanvas and image bitmaps', async support => {
  if (support === 'without') {
    vi.stubGlobal('OffscreenCanvas', undefined);
    vi.stubGlobal('createImageBitmap', undefined);
  }
  const image = await createImage(imageDataFrom(['RG', 'B.']));
  const { canvas, context } = createCanvas(4, 2);
  expect(canvas instanceof HTMLCanvasElement).toBe(support === 'without');
  expect(image instanceof HTMLCanvasElement).toBe(support === 'without');

  context.drawImage(image, 0, 0, 4, 2);
  expect(readPixels(canvas)).toEqual(['RRGG', 'BB..']);
});

it('needs a 2D context', () => {
  vi.stubGlobal('OffscreenCanvas', undefined);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  expect(() => createCanvas(1, 1)).toThrow('Failed to get 2D context');
});

it.runIf(isOldBrowser)('really runs without newer features', () => {
  expect(typeof OffscreenCanvas).toBe('undefined');
  expect(typeof ImageBitmap).toBe('undefined');
  expect(typeof structuredClone).toBe('undefined');
});
