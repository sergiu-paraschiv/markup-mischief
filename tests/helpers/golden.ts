import { createImageBitmap, OffscreenCanvas } from './oldBrowser';
import { commands } from 'vitest/browser';
import { readRGBA } from './pixels';

declare module 'vitest/browser' {
  interface BrowserCommands {
    readGolden: (name: string) => Promise<string | null>;
    writeImage: (
      target: 'golden' | 'output',
      name: string,
      base64: string
    ) => Promise<string>;
  }
}

/** Blending may round differently between Chrome versions; nothing else may. */
const CHANNEL_TOLERANCE = 2;

async function toBase64(canvas: OffscreenCanvas): Promise<string> {
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function fromBase64(base64: string): Promise<OffscreenCanvas> {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes]), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  return canvas;
}

export function copyCanvas(source: HTMLCanvasElement | OffscreenCanvas) {
  const copy = new OffscreenCanvas(source.width, source.height);
  copy.getContext('2d')!.drawImage(source, 0, 0);
  return copy;
}

/**
 * Compares a canvas with tests/goldens/<name>.png, pixel by pixel.
 * Missing goldens are an error unless run by "npm run test:goldens".
 */
export async function expectGolden(
  source: HTMLCanvasElement | OffscreenCanvas,
  name: string
): Promise<void> {
  // The copy goes through the same premultiply round trip as a decoded PNG.
  const actual = await fromBase64(await toBase64(copyCanvas(source)));

  if (import.meta.env['UPDATE_GOLDENS']) {
    await commands.writeImage('golden', name, await toBase64(actual));
    return;
  }

  const base64 = await commands.readGolden(name);
  if (base64 === null) {
    throw new Error(
      `No golden image "${name}". Run "npm run test:goldens" and review it.`
    );
  }

  const golden = await fromBase64(base64);
  if (golden.width !== actual.width || golden.height !== actual.height) {
    await commands.writeImage(
      'output',
      `${name}.actual`,
      await toBase64(actual)
    );
    throw new Error(
      `"${name}" is ${actual.width}x${actual.height}, golden is ${golden.width}x${golden.height}`
    );
  }

  const a = readRGBA(actual);
  const b = readRGBA(golden);
  const diff = new ImageData(actual.width, actual.height);
  let different = 0;
  let first = '';

  for (let i = 0; i < a.length; i += 4) {
    // Compare premultiplied: colour under near-zero alpha is not visible.
    let delta = Math.abs(a[i + 3] - b[i + 3]);
    for (let c = 0; c < 3; c += 1) {
      delta = Math.max(
        delta,
        Math.abs((a[i + c] * a[i + 3] - b[i + c] * b[i + 3]) / 255)
      );
    }
    if (delta > CHANNEL_TOLERANCE) {
      different += 1;
      diff.data.set([255, 0, 255, 255], i);
      const pixel = i / 4;
      first ||= `(${pixel % actual.width}, ${Math.floor(pixel / actual.width)})`;
    }
  }

  if (different > 0) {
    const diffCanvas = new OffscreenCanvas(actual.width, actual.height);
    diffCanvas.getContext('2d')!.putImageData(diff, 0, 0);
    await commands.writeImage(
      'output',
      `${name}.actual`,
      await toBase64(actual)
    );
    await commands.writeImage(
      'output',
      `${name}.diff`,
      await toBase64(diffCanvas)
    );
    throw new Error(
      `"${name}" differs from its golden in ${different} pixels, first at ${first}. See tests/output/${name}.diff.png`
    );
  }
}
