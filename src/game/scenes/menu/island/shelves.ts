import { Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { Platform } from '@game/entities';
import type { GameMode } from '@game/progression';
import { getTreasure, LEVELS_PER_TREASURE } from '@game/treasure';
import { Group } from '@gui';
import Still from './Still';

/** One shelf each, with the first one at the top */
const MODES: GameMode[] = ['html', 'css'];
const PIECES = 5;
/** The widest and the highest piece just fit */
const SLOT = { width: 18, height: 18 };
const SHELF_WIDTH = PIECES * SLOT.width + 2;
/** From one shelf to the next */
const ROW = 30;
/** The board and what holds it */
const BOARD = 6;
/** A piece that is not found yet is only a shadow on the wall */
const SHADOW = 'rgba(51, 50, 61, 0.35)';

/** @param finished How many levels of each mode */
export function createShelves(finished: Record<GameMode, number>): Still {
  const height = SLOT.height + ROW * (MODES.length - 1) + BOARD;
  const shelves = new Group(new Vector(), new Vector(SHELF_WIDTH, height));
  const found = MODES.map(mode =>
    Math.min(PIECES, Math.floor(finished[mode] / LEVELS_PER_TREASURE))
  );

  MODES.forEach((mode, row) => {
    const y = SLOT.height + row * ROW;
    shelves.addChild(
      new Platform(new Vector(0, y), new Vector(SHELF_WIDTH, 1))
    );
    for (let i = 0; i < PIECES; i += 1) {
      // The CSS levels bring back the colors of the map, one piece after another
      const isColored = mode === 'css' || i < found[1];
      const level = (i + 1) * LEVELS_PER_TREASURE;
      const { picture } = getTreasure(mode, level, isColored);
      const middle = 1 + (i + 0.5) * SLOT.width;
      const piece = new Sprite(
        picture,
        new Vector(Math.round(middle - picture.width / 2), y - picture.height)
      );
      if (i >= found[row]) {
        piece.fillColor = SHADOW;
      }
      shelves.addChild(piece);
    }
  });
  // The same picture until there is another piece
  return new Still(new Vector(), shelves, `shelves:${found.join()}`);
}
