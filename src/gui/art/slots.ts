import { Texture } from '@engine/loaders';
import { createTexture, cut } from './sheets';

export const SLOT_SIZE = 24;
/** Where the first slot is */
export const SLOT_START = { x: 7, y: 9 };

/** The pieces for the first, the middle, the last and a single column or row */
const COLUMNS = [
  { x: 2, width: 31 },
  { x: 33, width: 24 },
  { x: 63, width: 31 },
  { x: 98, width: 38 },
];
const SINGLE_ROW_COLUMNS = [2, 35, 61, 96];
const ROWS = [
  { y: 288, height: 33 },
  { y: 324, height: 24 },
  { y: 350, height: 33 },
  { y: 423, height: 42 },
];

const getPiece = (index: number, count: number) =>
  count === 1 ? 3 : index === 0 ? 0 : index === count - 1 ? 2 : 1;

/** A wooden box with places for things */
export function createSlots(columns: number, rows: number): Texture {
  const width = 2 * SLOT_START.x + columns * SLOT_SIZE;
  const height = 2 * SLOT_START.y + rows * SLOT_SIZE;
  return createTexture(width, height, context => {
    for (let row = 0; row < rows; row += 1) {
      const rowPiece = getPiece(row, rows);
      const { y, height: pieceHeight } = ROWS[rowPiece];
      const top = row === 0 ? 0 : SLOT_START.y + row * SLOT_SIZE;
      for (let column = 0; column < columns; column += 1) {
        const columnPiece = getPiece(column, columns);
        const { x, width: pieceWidth } = COLUMNS[columnPiece];
        const left = column === 0 ? 0 : SLOT_START.x + column * SLOT_SIZE;
        const from = rows === 1 ? SINGLE_ROW_COLUMNS[columnPiece] : x;
        const piece = cut(from, y, pieceWidth, pieceHeight);
        context.drawImage(piece.data, left, top);
      }
    }
  });
}
