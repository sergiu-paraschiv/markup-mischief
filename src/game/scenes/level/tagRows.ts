import { Vector } from '@engine/core';
import { getTagSize } from '@game/entities';
import type { PlatformConfig } from './LevelData';
import { groupInRows } from './readingOrder';

const TILE = 32;
/** A tag has to be above its platform, or it falls through */
export const ABOVE_PLATFORM = 4;
/** Between two tags. The smaller ones are for levels with many. */
const GAPS = [16, 8, 2];

/** The texts of all tags of one side, row by row */
export type TagRows = string[][];

interface PlacedTag {
  text: string;
  position: Vector;
}

function tryToPlace(
  rows: TagRows,
  { platforms }: PlatformConfig,
  gap: number,
  keepsRows: boolean
): PlacedTag[] | undefined {
  // In reading order, like the tags
  const shelves = groupInRows(
    platforms,
    ({ x, y }) => new Vector(x * TILE, y * TILE)
  ).flat();
  const placed: PlacedTag[] = [];
  let [shelf, used] = [0, 0];
  for (const row of rows) {
    if (keepsRows && used > 0) {
      shelf += 1;
      used = 0;
    }
    for (const text of row) {
      const { width, height } = getTagSize(text);
      while (
        shelf < shelves.length &&
        used + width > shelves[shelf].width * TILE
      ) {
        shelf += 1;
        used = 0;
      }
      if (shelf === shelves.length) return undefined;
      const { x, y } = shelves[shelf];
      placed.push({
        text,
        position: new Vector(
          x * TILE + used,
          y * TILE - height - ABOVE_PLATFORM
        ),
      });
      used += width + gap;
    }
  }
  return placed;
}

/**
 * Puts tags on other platforms, so that they are read in the same order. If
 * there is enough room, each row stays a row.
 *
 * @returns Nothing if there is not enough room at all
 */
export function placeTagRows(
  rows: TagRows,
  config: PlatformConfig
): PlacedTag[] | undefined {
  for (const keepsRows of [true, false]) {
    for (const gap of GAPS) {
      const placed = tryToPlace(rows, config, gap, keepsRows);
      if (placed) return placed;
    }
  }
  return undefined;
}
