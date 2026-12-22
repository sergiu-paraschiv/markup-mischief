import { Vector } from '@engine/core';
import { Texture } from '@engine/loaders';
import Layout9Slice from '../layout/Layout9Slice';
import { crop, cut, getTile, recolor, shade, type SheetName } from './sheets';

/**
 * A frame that fits any size. The pack has 16 pieces for each: 9 for the edges,
 * corners and middle, and more for frames as low as one piece, as narrow as one
 * piece, or both. Those are number 3 of the rows and columns here.
 */
interface FrameArt {
  piece: (row: number, column: number) => Texture;
  /** The size of the corners */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** The width of a frame of one column, if the pack has one */
  single?: { width: number; height: number };
}

interface TiledFrame {
  sheet: SheetName;
  tileSize: number;
  /** The tiles of each row: left, middle, right and single */
  rows: number[][];
  /** How many empty pixels there are around the frame */
  margin: { left: number; right: number; y: number };
  /** Where a single column (x) and a single row (y) are in their tiles */
  single?: { x: number; y: number; width: number; height: number };
}

function fromTiles(art: TiledFrame): FrameArt {
  const { sheet, tileSize, rows, margin, single } = art;
  const { left, right, y: edge } = margin;
  const columnRanges = [
    [left, tileSize - left],
    [0, tileSize],
    [0, tileSize - right],
    [single?.x ?? 0, single?.width ?? tileSize],
  ];
  const rowRanges = [
    [edge, tileSize - edge],
    [0, tileSize],
    [0, tileSize - edge],
    [single?.y ?? 0, single?.height ?? tileSize],
  ];

  return {
    piece: (row, column) => {
      const [x, width] = columnRanges[column];
      const [y, height] = rowRanges[row];
      return crop(getTile(sheet, rows[row][column]), x, y, width, height);
    },
    left: tileSize - left,
    right: tileSize - right,
    top: tileSize - edge,
    bottom: tileSize - edge,
    single,
  };
}

const grid = (first: number, stride: number, rows = 4) =>
  Array.from({ length: rows }, (_, row) =>
    [0, 1, 2, 3].map(column => first + row * stride + column)
  );

const paper = (first: number): TiledFrame => ({
  sheet: 'boards',
  tileSize: 32,
  rows: grid(first, 12),
  margin: { left: 13, right: 13, y: 15 },
  single: { x: 10, y: 11, width: 14, height: 14 },
});

const button = (rows: number[][]): TiledFrame => ({
  sheet: 'buttons',
  tileSize: 16,
  rows,
  margin: { left: 2, right: 2, y: 2 },
  single: { x: 1, y: 1, width: 14, height: 14 },
});

const SCROLL: FrameArt = {
  piece: (row, column) => {
    const x = [457, 513, 481][column];
    const width = [22, 32, 22][column];
    const isMiddle = column === 1;
    if (row === 0) return cut(x, isMiddle ? 85 : 80, width, 9);
    if (row === 1) return cut(x, 96, width, 32);
    return cut(x, isMiddle ? 135 : 130, width, 4);
  },
  left: 22,
  right: 22,
  top: 9,
  bottom: 4,
};

const TILED = {
  /** Green wooden board */
  green: {
    sheet: 'boards',
    tileSize: 32,
    rows: grid(1, 8),
    margin: { left: 1, right: 1, y: 3 },
    single: { x: 0, y: 0, width: 32, height: 32 },
  },
  /** Yellow wooden board */
  yellow: {
    sheet: 'boards',
    tileSize: 32,
    rows: grid(5, 8),
    margin: { left: 5, right: 5, y: 5 },
    single: { x: 2, y: 0, width: 28, height: 32 },
  },
  /** Yellow paper */
  paper: paper(33),
  /** Orange paper with a map on it */
  map: paper(37),
  /** White paper. The pack has no white pieces for single rows and columns. */
  white: {
    ...paper(41),
    margin: { left: 12, right: 14, y: 15 },
    single: undefined,
  },
  greenButton: button([
    [14, 15, 16, 13],
    [23, 24, 25, 22],
    [32, 33, 34, 31],
    [2, 3, 4, 1],
  ]),
  greenButtonDown: button([
    [52, 53, 54, 51],
    [23, 24, 25, 22],
    [60, 61, 62, 59],
    [44, 45, 46, 43],
  ]),
  yellowButton: button([
    [18, 19, 20, 17],
    [27, 28, 29, 26],
    [36, 37, 38, 35],
    [6, 7, 8, 5],
  ]),
  yellowButtonDown: button([
    [56, 57, 58, 55],
    [27, 28, 29, 26],
    [64, 65, 66, 63],
    [48, 49, 50, 47],
  ]),
} satisfies Record<string, TiledFrame>;
export type TiledFrameStyle = keyof typeof TILED;
/** The tiled ones, and `scroll`: plain orange paper */
export type FrameStyle = TiledFrameStyle | 'scroll';

const getArt = (style: FrameStyle): FrameArt =>
  style === 'scroll' ? SCROLL : fromTiles(TILED[style]);

/**
 * A frame of whole tiles, with the empty pixels that are around them in the
 * art. For sizes of at least one tile.
 */
export function createTiledFrame(
  style: TiledFrameStyle,
  size: Vector
): Layout9Slice {
  const { sheet, rows }: TiledFrame = TILED[style];
  const get = (row: number, column: number) =>
    getTile(sheet, rows[row][column]);
  return createNineSlice(size, get);
}

function createNineSlice(
  size: Vector,
  get: (row: number, column: number) => Texture | undefined
) {
  return new Layout9Slice(
    size,
    get(0, 0),
    get(0, 1),
    get(0, 2),
    get(1, 0),
    get(1, 1),
    get(1, 2),
    get(2, 0),
    get(2, 1),
    get(2, 2)
  );
}

/** Which pieces to use for one direction, and how much of the outer two */
function split(size: number, first: number, last: number, single?: number) {
  if (single !== undefined && size <= single) {
    return { pieces: [3], first: single, last: 0 };
  }
  if (size >= first + last) {
    return { pieces: [0, 1, 2], first, last };
  }
  // Too small for both corners, so each gives half of what is missing
  const start = Math.min(first, Math.max(size - last, Math.ceil(size / 2)));
  return { pieces: [0, 1, 2], first: start, last: size - start };
}

/** The smallest size that looks right */
export function getMinSize(style: FrameStyle): Vector {
  const { single } = getArt(style);
  return single ? new Vector(single.width, single.height) : new Vector(16, 14);
}

/**
 * A frame of exactly this size, without empty pixels around it. Can be any
 * size from getMinSize().
 */
export function createFrame(
  style: FrameStyle,
  size: Vector,
  shadeColor?: string,
  colors?: Record<string, string>
): Layout9Slice {
  const art = getArt(style);
  const min = getMinSize(style);
  const width = Math.max(min.width, Math.round(size.width));
  const height = Math.max(min.height, Math.round(size.height));
  const columns = split(width, art.left, art.right, art.single?.width);
  const rows = split(height, art.top, art.bottom, art.single?.height);

  const get = (row: number, column: number) => {
    const r = rows.pieces[row];
    const c = columns.pieces[column];
    if (r === undefined || c === undefined) {
      return undefined;
    }
    let piece = art.piece(r, c);
    // What is too much is cut away on the inner side
    const cutX = c === 0 ? columns.first : c === 2 ? columns.last : piece.width;
    const cutY = r === 0 ? rows.first : r === 2 ? rows.last : piece.height;
    piece = crop(
      piece,
      c === 2 ? piece.width - cutX : 0,
      r === 2 ? piece.height - cutY : 0,
      cutX,
      cutY
    );
    if (colors) {
      piece = recolor(piece, colors);
    }
    return shadeColor ? shade(piece, shadeColor) : piece;
  };

  return createNineSlice(new Vector(width, height), get);
}
