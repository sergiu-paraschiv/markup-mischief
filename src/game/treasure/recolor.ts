import type { Texture } from '@engine/loaders';
import { createTexture } from '@gui';

type Color = [red: number, green: number, blue: number];
type Change = (color: Color, x: number, y: number) => Color | undefined;

const known = new WeakMap<Texture, Map<string, Texture>>();

/**
 * The same picture in other colors, which is drawn only once
 *
 * @param key What the change is called
 * @param change Without a color nothing is left there
 */
export function recolor(
  texture: Texture,
  key: string,
  change: Change
): Texture {
  const { width, height } = texture;
  if (width === 0) return texture;
  const versions = known.get(texture) ?? new Map<string, Texture>();
  known.set(texture, versions);
  let result = versions.get(key);
  if (!result) {
    result = createTexture(width, height, context => {
      context.drawImage(texture.data, 0, 0);
      const image = context.getImageData(0, 0, width, height);
      const { data } = image;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const at = i / 4;
        const y = Math.floor(at / width);
        const old: Color = [data[i], data[i + 1], data[i + 2]];
        const color = change(old, at - y * width, y);
        if (color) {
          [data[i], data[i + 1], data[i + 2]] = color;
        } else {
          data[i + 3] = 0;
        }
      }
      context.putImageData(image, 0, 0);
    });
    versions.set(key, result);
  }
  return result;
}

/** How the page looks without CSS */
export const toGrey = (texture: Texture) =>
  recolor(texture, 'grey', ([red, green, blue]) => {
    const grey = Math.round(0.3 * red + 0.59 * green + 0.11 * blue);
    return [grey, grey, grey];
  });
