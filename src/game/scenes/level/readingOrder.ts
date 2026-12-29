import { Vector } from '@engine/core';

/**
 * Items within this many pixels of the highest one in a row belong to it. A
 * small tag on top of another one is 16 pixels higher, give or take a rounding
 * error, and is a row of its own.
 */
const ROW_TOLERANCE = 15.5;

/** Rows from the top, and in each of them from left to right */
export function groupInRows<T>(
  items: readonly T[],
  getPosition: (item: T) => Vector
): T[][] {
  const placed = items
    .map(item => ({ item, position: getPosition(item) }))
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

  const rows: (typeof placed)[] = [];
  for (const entry of placed) {
    const row = rows[rows.length - 1];
    if (row && entry.position.y - row[0].position.y < ROW_TOLERANCE) {
      row.push(entry);
    } else {
      rows.push([entry]);
    }
  }

  return rows.map(row =>
    row.sort((a, b) => a.position.x - b.position.x).map(({ item }) => item)
  );
}

/** Sorts row by row from the top, and from left to right in each row */
export const sortInReadingOrder = <T>(
  items: readonly T[],
  getPosition: (item: T) => Vector
): T[] => groupInRows(items, getPosition).flat();
