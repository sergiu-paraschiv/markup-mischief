import { AnyCanvas, createCanvas } from '@engine/utils';

/**
 * One scale alone can need four: 5 pixels, 1.5 times as big, are 7 or 8 pixels
 * wide and high, depending on where they start. Others are on the screen at the
 * same time, and more come when the window changes.
 */
const MOST_SIZES = 16;
/**
 * Which pixel is shown where the middle of a big one is exactly between two:
 * the second. All browsers have to agree with that, in every frame.
 */
const TIE = 1e-6;

/**
 * Keeps pictures in other sizes.
 *
 * Where a picture is drawn, say, 1.5 times as big, some pixels of the canvas
 * are exactly between two of its pixels. Firefox takes one of them in one
 * frame, and the other one in the next, so that all borders shimmer. That is
 * why the picture is made bigger only once, and then drawn as it is.
 */
export default class EnlargedImages {
  private readonly sizes = new WeakMap<
    CanvasImageSource,
    Map<string, AnyCanvas>
  >();

  /** @param image Must not change. All sizes are whole numbers. */
  get(
    image: CanvasImageSource,
    width: number,
    height: number,
    newWidth: number,
    newHeight: number
  ): AnyCanvas {
    let known = this.sizes.get(image);
    if (!known) {
      known = new Map();
      this.sizes.set(image, known);
    }
    const key = `${newWidth}x${newHeight}`;
    let enlarged = known.get(key);
    if (!enlarged) {
      enlarged = enlarge(image, width, height, newWidth, newHeight);
      if (known.size >= MOST_SIZES) {
        const [oldest] = known.keys();
        known.delete(oldest);
      }
      known.set(key, enlarged);
    }
    return enlarged;
  }
}

/** Column by column and then row by row, each of them as it is */
function enlarge(
  image: CanvasImageSource,
  width: number,
  height: number,
  newWidth: number,
  newHeight: number
): AnyCanvas {
  const wide = createCanvas(newWidth, height);
  for (let x = 0; x < newWidth; x += 1) {
    const from = Math.floor(((x + 0.5) * width) / newWidth + TIE);
    wide.context.drawImage(image, from, 0, 1, height, x, 0, 1, height);
  }
  const big = createCanvas(newWidth, newHeight);
  for (let y = 0; y < newHeight; y += 1) {
    const from = Math.floor(((y + 0.5) * height) / newHeight + TIE);
    big.context.drawImage(wide.canvas, 0, from, newWidth, 1, 0, y, newWidth, 1);
  }
  return big.canvas;
}
