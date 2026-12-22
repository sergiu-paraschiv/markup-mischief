type Side = 'T' | 'L' | 'R' | 'B' | 'tl' | 'tr' | 'bl' | 'br';
/** Whether something is at a place, counted in tiles */
export type TileTest = (x: number, y: number) => boolean;

/**
 * Which tile has which open sides (T, L, R, B) and open inner corners. The
 * numbers are those of the tilemap "Terrain".
 */
const TERRAIN: Record<string, number> = {
  '': 13,
  br: 5,
  bl: 6,
  'tl tr': 7,
  'tr br': 8,
  'tl tr bl': 9,
  'tl tr br': 10,
  'tl tr bl br': 11,
  tr: 16,
  tl: 17,
  'tl bl': 18,
  'bl br': 19,
  'tl bl br': 20,
  'tr bl br': 21,
  'tl br': 22,
  'tr bl': 23,
  T: 2,
  'T br': 30,
  'T bl': 31,
  'T bl br': 33,
  'T L': 1,
  'T L br': 34,
  'T R': 3,
  'T R bl': 35,
  'T L R': 4,
  L: 12,
  'L br': 28,
  'L tr br': 32,
  'L tr': 40,
  R: 14,
  'R bl': 29,
  'R tl': 41,
  'R tl bl': 45,
  B: 25,
  'B tr': 42,
  'B tl': 43,
  'B tl tr': 44,
  'L B': 24,
  'L B tr': 46,
  'R B': 26,
  'R B tl': 47,
  'L R B': 27,
  'L R': 15,
  'T L B': 36,
  'T B': 37,
  'T R B': 38,
  'T L R B': 39,
};

/** The tile that fits to its eight neighbours */
export function getFittingTile(x: number, y: number, isSame: TileTest): number {
  const open = (dx: number, dy: number) => !isSame(x + dx, y + dy);
  const T = open(0, -1);
  const L = open(-1, 0);
  const R = open(1, 0);
  const B = open(0, 1);
  const sides: [Side, boolean][] = [
    ['T', T],
    ['L', L],
    ['R', R],
    ['B', B],
    ['tl', !T && !L && open(-1, -1)],
    ['tr', !T && !R && open(1, -1)],
    ['bl', !B && !L && open(-1, 1)],
    ['br', !B && !R && open(1, 1)],
  ];
  const isOpen = sides.filter(([, is]) => is).map(([side]) => side);
  return TERRAIN[isOpen.join(' ')];
}

/**
 * The ship's planks and its back wall are pictures with all these tiles in the
 * same order. This is where each terrain tile is in that order.
 */
const SHEET = [
  [1, 2, 3, 0, 4, 0, 5, 6, 0, 7, 8, 0, 9, 10, 0, 11, 0],
  [12, 13, 14, 0, 15, 0, 16, 17, 0, 18, 19, 0, 20, 21, 0, 22, 23],
  [24, 25, 26, 0, 27, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 28, 29, 0, 30, 31, 0, 32, 33, 0, 34, 35],
  [36, 37, 38, 0, 39, 0, 40, 41, 0, 42, 43, 0, 44, 45, 0, 46, 47],
];

/** The column and row of a terrain tile in the pictures of the ship */
export function getPlaceInSheet(tile: number): { column: number; row: number } {
  const row = SHEET.findIndex(tiles => tiles.includes(tile));
  return { row, column: SHEET[row].indexOf(tile) };
}
