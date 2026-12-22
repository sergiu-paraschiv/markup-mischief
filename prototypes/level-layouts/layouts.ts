/**
 * Ten places for levels, one for every ten of them. All numbers are tiles of 32
 * pixels unless they say otherwise. Rows are always one tile apart, because the
 * characters can only jump a little higher than that.
 */
export type Screen = 'wide' | 'upright';
export type Mode = 'html' | 'css';
type Row = [x: number, y: number, width: number];
type Area = [x: number, y: number, width: number, height: number];
export type Test = (x: number, y: number) => boolean;

export interface Field {
  mode: Mode;
  rows: Row[];
  /** What the character stands on at the start */
  floor: Row;
}

export interface Layout {
  id: string;
  name: string;
  mode: Mode;
  /** The first of the ten levels */
  first: number;
  /** The one in the picture */
  level: number;
  fields: Field[];
  /** What must be visible */
  focus: Area;
  /** What is not solid */
  isOpen: Test;
  /** Drawn as planks of the ship instead of rock */
  isPlanks?: Test;
  /** Open, with a wall behind it instead of the sky */
  isRoom?: Test;
  wall?: 'ship' | 'cave';
  platforms?: 'planks' | 'beams';
  /** Solid floors that are only a beam */
  beams?: Row[];
  /** Solid, and nothing to see */
  walls: Area[];
  board: {
    x: number;
    y: number;
    /** Of the page on it, in pixels. A bit more than these ten levels need. */
    page: [number, number];
    hangs: 'posts' | 'chains' | 'sail' | 'wall';
    /** Where the posts end, or the chains start */
    until?: number;
  };
  /** The upper left corners */
  tabs: [number, number];
  menu: [number, number];
  /** How wide the tabs can be */
  tabsSpace?: number;
  /** The lower right corner of the sign with the number */
  sign: [number, number];
  trail: Row;
  /** Colour over the background, for another time of day */
  light?: string;
  isGrassy?: boolean;
}

const rows = (y: number, list: [x: number, width: number][]): Row[] =>
  list.map(([x, width], i) => [x, y - i, width]);
/** Two rows of planks at the same height count as one line of code */
const split = (y: number, lines: [number, number][][]): Row[] =>
  lines.flatMap((line, i) => line.map(([x, width]): Row => [x, y - i, width]));
const between = (value: number, from: number, to: number) =>
  value >= from && value < to;
const FLOOR = 16;

export const createLayouts = (screen: Screen): Layout[] => {
  const isUpright = screen === 'upright';
  /** The part that is different on upright phones */
  const pick = <T>(wide: T, upright: T) => (isUpright ? upright : wide);

  return [
    {
      id: 'html-1',
      name: 'The jetty',
      mode: 'html',
      first: 1,
      level: 9,
      fields: [
        {
          mode: 'html',
          floor: [4, FLOOR, 11],
          rows: rows(15, [
            [5, 8],
            [6, 8],
            [7, 8],
          ]),
        },
      ],
      focus: pick([3.2, 7.9, 17.6, 9.9], [3.7, 6.2, 11.7, 13]),
      isOpen: (x, y) => (x < 3 ? y < 14 : x < 15 ? y < 17 : y < FLOOR),
      platforms: 'planks',
      walls: [
        [2, 0, 1.2, 17],
        [15, 13, 0.1, 3],
      ],
      board: pick(
        { x: 15.1, y: 8.4, page: [160, 100], hangs: 'posts', until: FLOOR },
        { x: 6.6, y: 7, page: [160, 100], hangs: 'posts', until: FLOOR }
      ),
      tabs: pick([15.5, 11.95], [4, 18]),
      menu: pick([18, 14.2], [11.6, 17.5]),
      sign: pick([20.6, 17.6], [15.2, 7]),
      trail: pick([3.6, 17.5, 11], [4, 17.4, 7]),
      isGrassy: true,
    },
    {
      id: 'html-2',
      name: 'The beach',
      mode: 'html',
      first: 11,
      level: 19,
      fields: [
        {
          mode: 'html',
          floor: [11, FLOOR, 11],
          rows: rows(15, [
            [11.5, 10],
            [12.5, 8],
            [13.5, 6],
            [14.5, 4],
          ]),
        },
      ],
      focus: [3.4, 7, 18.9, 10.6],
      isOpen: (x, y) => y < FLOOR && !(x >= 23 && y > 9) && !(x < 2 && y > 13),
      platforms: 'planks',
      walls: [
        [10.6, 12, 0.1, 4],
        [22.4, 8, 0.6, 8],
      ],
      board: {
        x: 4,
        y: 7.5,
        page: [200, 150],
        hangs: 'posts',
        until: FLOOR,
      },
      tabs: [4.9, 12.6],
      menu: [5.9, 14.1],
      sign: [22, 17.5],
      trail: [4, 17.3, 13],
      isGrassy: true,
    },
    {
      id: 'html-3',
      name: 'The cave',
      mode: 'html',
      first: 21,
      level: 28,
      fields: [
        {
          mode: 'html',
          floor: [4, FLOOR, 10],
          rows: split(15, [
            [
              [4, 4],
              [9.5, 4],
            ],
            [[5, 7.5]],
            [
              [4, 4],
              [9.5, 4],
            ],
            [[5, 7.5]],
            [
              [4, 4],
              [9.5, 4],
            ],
          ]),
        },
      ],
      focus: [2.9, 6.3, 18.9, 11.2],
      isOpen: (x, y) =>
        y < FLOOR &&
        x >= 3 &&
        x < 22 &&
        y >= (x < 5 ? 8 : between(x, 9, 11) ? 7 : x < 14 ? 7 : 6),
      isRoom: () => true,
      wall: 'cave',
      platforms: 'beams',
      walls: [[14, 8, 0.1, 8]],
      board: {
        x: 14.7,
        y: 6.9,
        page: [200, 210],
        hangs: 'chains',
        until: 6,
      },
      tabs: [15.6, 13.85],
      menu: [18.9, 14.9],
      sign: [21.6, 17.4],
      trail: [3.6, 17.2, 13],
    },
    {
      id: 'html-4',
      name: 'The lookout',
      mode: 'html',
      first: 31,
      level: 34,
      fields: [
        {
          mode: 'html',
          floor: [3, 11, 11.5],
          rows: rows(10, [
            [4, 8],
            [6, 8],
            [4, 8],
            [6, 8],
            [4, 8],
          ]),
        },
      ],
      focus: [3, 1.6, 21.3, 11],
      isOpen: (x, y) =>
        y < 11 ||
        (between(x, 8, 11) && y < 20) ||
        ((x < -1 || x > 26) && y < 20) ||
        (between(x, 7, 12) && y > 12 && y < 20),
      platforms: 'planks',
      beams: [[7.8, 11, 3.4]],
      walls: [
        [2.6, 0, 0.4, 11],
        [14.6, 4, 0.1, 7],
      ],
      board: { x: 14.4, y: 2.1, page: [300, 200], hangs: 'posts', until: 11 },
      tabs: [15, 8.75],
      menu: [21.8, 9.6],
      sign: [24.1, 12.5],
      trail: [11.6, 12.2, 9],
      isGrassy: true,
    },
    {
      id: 'html-5',
      name: 'The temple of the golden skull',
      mode: 'html',
      first: 41,
      level: 47,
      fields: [
        {
          mode: 'html',
          floor: [3, FLOOR, 10],
          rows: rows(
            15,
            Array.from({ length: 6 }, (): [number, number] => [3, 10])
          ),
        },
      ],
      focus: pick([1.8, 6.5, 22.4, 11], [1.9, -3.2, 12.2, 23.4]),
      isOpen: (x, y) =>
        y < FLOOR &&
        !(x === 2 && y >= 10) &&
        !(x === 13 && y >= 10) &&
        !(x === 1 && y >= 12) &&
        !(x < 1 && y >= 14),
      platforms: 'beams',
      walls: [
        [2, 0, 1, 16],
        [13, 0, 0.5, 16],
      ],
      board: pick(
        { x: 14.2, y: 6.9, page: [300, 260], hangs: 'posts', until: FLOOR },
        { x: 3.2, y: -1.2, page: [300, 260], hangs: 'chains', until: -1.2 }
      ),
      tabs: pick([14.9, 15.4], [2.4, 17.8]),
      menu: pick([21, 15.3], [10, 18.4]),
      sign: pick([23.8, 17.4], [13.8, -1.6]),
      trail: pick([2.4, 17.2, 13], [2.4, 17.2, 11]),
      light: 'rgba(92, 40, 74, 0.34)',
      isGrassy: true,
    },
    {
      id: 'css-1',
      name: 'Two sandbanks',
      mode: 'css',
      first: 1,
      level: 9,
      fields: [
        {
          mode: 'html',
          floor: [3, FLOOR, 8],
          rows: rows(15, [
            [3, 8],
            [3, 7.5],
            [3, 7],
          ]),
        },
        {
          mode: 'css',
          floor: [14, FLOOR, 8],
          rows: rows(15, [
            [14, 8],
            [14.5, 7.5],
            [15, 7],
          ]),
        },
      ],
      focus: [2.7, 6.9, 19.6, 10.7],
      isOpen: (x, y) =>
        between(x, 11, 14)
          ? y < 17 && !(x === 12 && y >= 13)
          : y < FLOOR && !(x < 1 && y > 12) && !(x > 24 && y > 11),
      platforms: 'planks',
      walls: [
        [2.6, 0, 0.4, 16],
        [22, 0, 0.4, 16],
        [11.9, 0, 1.2, 16],
      ],
      board: { x: 7.7, y: 7.3, page: [300, 128], hangs: 'posts', until: 13 },
      tabs: [10.4, 11.65],
      menu: [18.6, 7.3],
      sign: [22, 17.5],
      trail: [3.1, 17.3, 7.4],
      isGrassy: true,
    },
    {
      id: 'css-2',
      name: 'On deck',
      mode: 'css',
      first: 11,
      level: 18,
      fields: [
        {
          mode: 'html',
          floor: [3, FLOOR, 9],
          rows: rows(15, [
            [3, 9],
            [3, 9],
            [3, 8],
            [3, 4.5],
          ]),
        },
        {
          mode: 'css',
          floor: [13, FLOOR, 9],
          rows: rows(15, [
            [13, 9],
            [13, 9],
            [14, 8],
            [17.5, 4.5],
          ]),
        },
      ],
      focus: [2.5, 5.1, 20, 12.6],
      isOpen: (x, y) =>
        (x >= 0 && x < 25 ? y < FLOOR : y < 20) &&
        !((x === 0 || x === 24) && y >= 14),
      isPlanks: () => true,
      platforms: 'planks',
      walls: [
        [2.5, 0, 0.5, 16],
        [22, 0, 0.5, 16],
        [12.1, 0, 0.8, 16],
      ],
      board: { x: 7.7, y: 5.7, page: [300, 160], hangs: 'sail', until: 0 },
      tabs: [2.7, 5.75],
      tabsSpace: 4.9,
      menu: [18.6, 6],
      sign: [22, 17.4],
      trail: [3.2, 17.25, 13],
    },
    {
      id: 'css-3',
      name: "The ship's hold",
      mode: 'css',
      first: 21,
      level: 30,
      fields: [
        {
          mode: 'html',
          floor: [3, 11, 12],
          rows: rows(10, [
            [3, 12],
            [4, 11],
            [3, 12],
          ]),
        },
        {
          mode: 'css',
          floor: [3, FLOOR, 12],
          rows: rows(15, [
            [3, 12],
            [4, 11],
            [3, 12],
          ]),
        },
      ],
      focus: pick([2.4, 5.6, 23.4, 12.1], [2.4, -5.2, 13.2, 25.2]),
      isOpen: (x, y) =>
        y < FLOOR && y >= pick(6, -5) && x >= 3 && x < pick(26, 15),
      isPlanks: () => true,
      isRoom: () => true,
      wall: 'ship',
      platforms: 'beams',
      beams: [[3, 11, 12]],
      walls: [
        [15, 0, 0.2, 16],
        [2.5, 0, 0.5, 16],
        [3, 5, 12, 1],
      ],
      board: pick(
        { x: 15.7, y: 6.5, page: [300, 256], hangs: 'chains', until: 6 },
        { x: 4.2, y: -3, page: [300, 256], hangs: 'chains', until: -5 }
      ),
      tabs: pick([15.7, 15], [3.2, 17.7]),
      menu: pick([23, 14.9], [11.6, 18.2]),
      sign: pick([25.6, 17.3], [15.2, -4]),
      trail: pick([3.4, 17.3, 13], [3.4, 17.3, 11]),
    },
    {
      id: 'css-4',
      name: 'The gun deck',
      mode: 'css',
      first: 31,
      level: 39,
      fields: [
        {
          mode: 'html',
          floor: [13, 10, 12],
          rows: rows(9, [
            [13, 11],
            [14, 11],
            [13, 11],
            [14, 11],
          ]),
        },
        {
          mode: 'css',
          floor: [13, FLOOR, 12],
          rows: rows(15, [
            [14, 11],
            [13, 11],
            [14, 11],
            [13, 11],
          ]),
        },
      ],
      focus: [0.3, 3.7, 25, 14],
      // The sea is behind the wall on the left, and the cannon looks at it
      isOpen: (x, y) =>
        x < 1
          ? y < 19
          : (x < 25 && x >= 2 && y < FLOOR && y >= 4) || (x === 1 && y === 15),
      isPlanks: x => x > 0,
      isRoom: x => x > 1,
      wall: 'ship',
      platforms: 'beams',
      beams: [[12, 10, 13]],
      walls: [
        [12.8, 0, 0.2, 16],
        [25, 0, 0.5, 16],
        [13, 3, 12, 1],
      ],
      board: { x: 2.6, y: 4.5, page: [300, 245], hangs: 'chains', until: 4 },
      tabs: [2.7, 12.6],
      menu: [9.7, 12.6],
      sign: [25, 17.5],
      trail: [2.6, 17.3, 13],
    },
    {
      id: 'css-5',
      name: 'The treasure chamber',
      mode: 'css',
      first: 41,
      level: 49,
      fields: [
        {
          mode: 'html',
          floor: [3, FLOOR, 11],
          rows: rows(15, [
            [3, 11],
            [3, 11],
            [3, 6],
            [3, 6],
            [3, 6],
            [3, 6],
            [3, 6],
            [3, 6],
          ]),
        },
        {
          mode: 'css',
          floor: [15, FLOOR, 11],
          rows: rows(15, [
            [15, 11],
            [15, 11],
            [20, 6],
            [20, 6],
            [20, 6],
            [20, 6],
            [20, 6],
            [20, 6],
          ]),
        },
      ],
      focus: [2.4, 3.6, 24.2, 13.8],
      isOpen: (x, y) =>
        y < FLOOR &&
        x >= 3 &&
        x < 26 &&
        y >= (between(x, 9, 20) ? 3 : 5) - 1 &&
        !(x === 14 && y >= 13),
      isRoom: () => true,
      wall: 'cave',
      platforms: 'beams',
      walls: [
        [2.5, 0, 0.5, 16],
        [26, 0, 0.5, 16],
        [14, 12.4, 1, 4],
        [3, 3, 23, 1],
      ],
      board: { x: 9.65, y: 4, page: [300, 260], hangs: 'chains', until: 2 },
      tabs: [3.9, 4.3],
      menu: [20.6, 4.3],
      tabsSpace: 5.7,
      sign: [26, 17.4],
      trail: [3.4, 17.2, 13],
    },
  ];
};
