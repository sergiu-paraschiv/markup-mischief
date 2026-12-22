import type { Texture } from '@engine/loaders';
import { createTexture } from '@gui';

/**
 * The pack only has a ship for the foreground. These are far away, so they are
 * small, and as pale as the clouds behind them.
 */
const COLORS: Record<string, string> = {
  m: '#7d6470',
  f: '#b0605c',
  s: '#ecd0ae',
  l: '#c4998a',
  h: '#8f6a6c',
  d: '#6f586a',
};

const BIG = [
  '.......mff.......mff......',
  '.......m.........m........',
  '.....sssss.....sssss......',
  '.....ssssss....ssssss.....',
  '.....sssssl....sssssl.....',
  '.....sllll.....sllll......',
  '.......m.........m......m.',
  '....sssssss...sssssss.mm..',
  '....ssssssss..ssssssssm...',
  '....ssssssss..ssssssss....',
  '....sssssssl..sssssssl....',
  '....sllllll...sllllll.....',
  'hh.....m.........m........',
  'hhh....m.........m.....hh.',
  'hhhhhhhhhhhhhhhhhhhhhhhhh.',
  '.hhhhhhhhhhhhhhhhhhhhhhh..',
  '..ddddddddddddddddddddd...',
  '...ddddddddddddddddddd....',
];
const SMALL = [
  '.....mf.......',
  '.....m........',
  '...sssss......',
  '...ssssss.....',
  '...sssssl.....',
  '...sllll......',
  'h....m......h.',
  'hhhhhhhhhhhhh.',
  '.hhhhhhhhhhh..',
  '..ddddddddd...',
];
const SHIPS = { big: BIG, small: SMALL };

/** @param isGoingLeft The wind comes from behind */
export function drawFarShip(
  size: keyof typeof SHIPS,
  isGoingLeft: boolean
): Texture {
  const rows = SHIPS[size];
  const width = rows[0].length;
  return createTexture(width, rows.length, context =>
    rows.forEach((row, y) =>
      [...row].forEach((color, i) => {
        if (color === '.') return;
        context.fillStyle = COLORS[color];
        context.fillRect(isGoingLeft ? width - 1 - i : i, y, 1, 1);
      })
    )
  );
}
