import { Texture } from '@engine/loaders';
import type { AnyCanvas } from '@engine/utils';
import { isOldBrowser, OffscreenCanvas } from './oldBrowser';

export type RGBA = [number, number, number, number];

/** One letter per colour, so an image can be written as rows of text. */
export const PALETTE: Record<string, RGBA> = {
  '.': [0, 0, 0, 0],
  K: [0, 0, 0, 255],
  W: [255, 255, 255, 255],
  R: [255, 0, 0, 255],
  G: [0, 255, 0, 255],
  B: [0, 0, 255, 255],
  Y: [255, 255, 0, 255],
  M: [255, 0, 255, 255],
  C: [0, 255, 255, 255],
};

export function readRGBA(
  canvas: AnyCanvas,
  x = 0,
  y = 0,
  width = canvas.width,
  height = canvas.height
): Uint8ClampedArray {
  const context = canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D;
  return context.getImageData(x, y, width, height).data;
}

export function pixelAt(canvas: AnyCanvas, x: number, y: number): RGBA {
  return [...readRGBA(canvas, x, y, 1, 1)] as RGBA;
}

/** Reads real canvas pixels back as rows of palette letters ('?' = other). */
export function readPixels(
  canvas: AnyCanvas,
  x = 0,
  y = 0,
  width = canvas.width,
  height = canvas.height
): string[] {
  const data = readRGBA(canvas, x, y, width, height);
  const letters = new Map(
    Object.entries(PALETTE).map(([letter, c]) => [c.join(), letter])
  );
  const rows: string[] = [];
  for (let row = 0; row < height; row += 1) {
    let line = '';
    for (let col = 0; col < width; col += 1) {
      const i = (row * width + col) * 4;
      line += letters.get([...data.slice(i, i + 4)].join()) ?? '?';
    }
    rows.push(line);
  }
  return rows;
}

export function imageDataFrom(rows: string[]): ImageData {
  const width = rows[0].length;
  const image = new ImageData(width, rows.length);
  rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`Row ${y} is ${row.length} wide, expected ${width}`);
    }
    [...row].forEach((letter, x) => {
      image.data.set(PALETTE[letter], (y * width + x) * 4);
    });
  });
  return image;
}

export function canvasFrom(rows: string[]) {
  const image = imageDataFrom(rows);
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext('2d')!.putImageData(image, 0, 0);
  return canvas;
}

/** Builds an engine Texture from rows of palette letters. */
export function textureFrom(rows: string[]): Texture {
  const canvas = canvasFrom(rows);
  return Texture.fromImage(
    isOldBrowser ? canvas : canvas.transferToImageBitmap()
  );
}

/** A single-colour texture. */
export function solid(letter: string, width: number, height: number): Texture {
  return textureFrom(Array(height).fill(letter.repeat(width)));
}
