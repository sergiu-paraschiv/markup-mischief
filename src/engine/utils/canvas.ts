export type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
export type AnyContext2D =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;

/**
 * A canvas that is not on the page, with sharp scaling. Safari before 16.4 and
 * Firefox before 105 have no OffscreenCanvas; a normal canvas does the same.
 */
export function createCanvas(
  width: number,
  height: number
): { canvas: AnyCanvas; context: AnyContext2D } {
  let canvas: AnyCanvas;
  if (typeof OffscreenCanvas === 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
  } else {
    canvas = new OffscreenCanvas(width, height);
  }

  const context = canvas.getContext('2d') as AnyContext2D | null;
  if (!context) {
    throw new Error('Failed to get 2D context for canvas');
  }
  context.imageSmoothingEnabled = false;

  return { canvas, context };
}

/** Turns pixels into something that can be drawn. Safari 15 added bitmaps. */
export async function createImage(
  pixels: ImageData
): Promise<ImageBitmap | AnyCanvas> {
  if (typeof createImageBitmap !== 'undefined') {
    return createImageBitmap(pixels);
  }

  const { canvas, context } = createCanvas(pixels.width, pixels.height);
  context.putImageData(pixels, 0, 0);
  return canvas;
}
