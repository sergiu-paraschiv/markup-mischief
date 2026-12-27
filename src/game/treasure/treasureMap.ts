import { GlobalContext } from '@engine/core';
import type { AssetsMap, Texture } from '@engine/loaders';
import { crop } from '@gui';
import { recolor, toGrey } from './recolor';

/** Of each of the four pieces of the map, and of all together */
export const PIECE_SIZE = 15;
export const MAP_SIZE = 2 * PIECE_SIZE;

const PAPER: [number, number, number] = [222, 153, 112];
/** Nothing else on it is as red */
const isCross = ([red, green, blue]: number[]) =>
  red > 190 && green < 70 && blue < 110;

/** Nobody sees it before the last level: `display: none` */
export const hideCross = (texture: Texture) =>
  recolor(texture, 'no cross', color => (isCross(color) ? PAPER : color));

const getFrames = (name: string) =>
  GlobalContext.get<AssetsMap>('assets')['Pirate Treasure'].animations[name]
    .frames;

/** Where the open map and the four pieces are in their pictures */
const OPEN = 17;
const PIECE = 24;
/** The pictures of it opening are before this one, and here it is flat */
const FLAT = 8;

export interface MapPictures {
  /** All in grey, from the upper left one to the lower right one */
  pieces: Texture[];
  /** How the pieces become one map that opens. As big as a whole picture. */
  opening: Texture[];
  /** Where the map is in these */
  openingOffset: number;
  grey: Texture;
  /** The four parts of the map in color, without the cross */
  colored: Texture[];
  /** Only the cross, where it is on the whole map */
  cross: Texture;
}

export function getMapPictures(): MapPictures {
  const frames = getFrames('Big Map').map(({ texture }) => texture);
  const open = crop(frames[FLAT], OPEN, OPEN, MAP_SIZE, MAP_SIZE);
  const page = hideCross(open);
  return {
    pieces: [1, 2, 3, 4].map(i => {
      const [{ texture }] = getFrames(`Small Map ${i}`);
      const piece = crop(texture, PIECE, PIECE, PIECE_SIZE, PIECE_SIZE);
      return toGrey(hideCross(piece));
    }),
    opening: frames.slice(0, FLAT).map(texture => toGrey(hideCross(texture))),
    openingOffset: OPEN,
    grey: toGrey(page),
    colored: [0, 1, 2, 3].map(i => {
      const [x, y] = getPiecePlace(i);
      return crop(page, x, y, PIECE_SIZE, PIECE_SIZE);
    }),
    cross: recolor(open, 'only cross', color =>
      isCross(color) ? color : undefined
    ),
  };
}

/** On the whole map, for 0 to 3 */
export const getPiecePlace = (i: number): [x: number, y: number] => [
  i === 1 || i === 3 ? PIECE_SIZE : 0,
  i > 1 ? PIECE_SIZE : 0,
];
