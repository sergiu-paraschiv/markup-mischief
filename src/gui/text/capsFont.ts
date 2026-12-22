import { Texture } from '@engine/loaders';
import { crop, getTile } from '../art/sheets';

/** The order of the letters on the sheet, starting at tile 1 */
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890-+×/=()#@!?.,:'$";
const WIDTH = 5;
const SPACE_WIDTH = 3;
export const CAPS_HEIGHT = 6;

/** A small capital from the art pack. Letters it doesn't have become "?". */
export function getCapsGlyph(char: string): Texture {
  const index = CHARS.indexOf(char.toUpperCase());
  const tile = char === ' ' ? 0 : (index < 0 ? CHARS.indexOf('?') : index) + 1;
  return crop(
    getTile('chars', tile),
    0,
    0,
    char === ' ' ? SPACE_WIDTH : WIDTH,
    CAPS_HEIGHT
  );
}
