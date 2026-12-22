import { Texture } from '@engine/loaders';
import { createTexture, cut } from './sheets';

/** The signs at the start of a bar. Hearts and skulls have a thicker bar. */
const ICONS = {
  heart: { x: 257, y: 393, isThick: true },
  skull: { x: 257, y: 425, isThick: true },
  drop: { x: 175, y: 394, isThick: false },
  bolt: { x: 175, y: 426, isThick: false },
  leaf: { x: 207, y: 426, isThick: false },
};
export type BarIcon = keyof typeof ICONS;
export const BAR_ICONS = Object.keys(ICONS) as BarIcon[];

/** The colours of the art pack */
export const BAR_COLORS = {
  red: '#dc4949',
  blue: '#66a2d8',
  yellow: '#f7ec9b',
  green: '#4fbd65',
};
export type BarColor = keyof typeof BAR_COLORS;

interface BarArt {
  start: Texture;
  middle: Texture;
  end: Texture;
  /** How far below the top of the sign the bar is */
  top: number;
  /** Where the part starts and ends that can be filled, and its thickness */
  fillStart: number;
  fillEnd: number;
  fillHeight: number;
}

function getBarArt(icon: BarIcon | undefined, isRound: boolean): BarArt {
  if (!icon) {
    const y = isRound ? 460 : 450;
    return {
      start: cut(257, y, 11, 7),
      middle: cut(270, 450, 11, 7),
      end: cut(isRound ? 270 : 283, y, 10, 7),
      top: 0,
      fillStart: 3,
      fillEnd: 3,
      fillHeight: 1,
    };
  }
  const { x, y, isThick } = ICONS[icon];
  return isThick
    ? {
        start: cut(x, y, 32, 17),
        middle: cut(291, 397, 32, 10),
        end: cut(325, 397, 32, 10),
        top: 4,
        fillStart: 17,
        fillEnd: 4,
        fillHeight: 2,
      }
    : {
        start: cut(x, y, 18, 15),
        middle: cut(195, 398, 32, 9),
        end: cut(229, 398, 18, 9),
        top: 4,
        fillStart: 15,
        fillEnd: 3,
        fillHeight: 1,
      };
}

/** An empty bar, and the place in it that can be filled */
export function createBar(
  length: number,
  icon: BarIcon | undefined,
  isRound: boolean
) {
  const { start, middle, end, top, ...fill } = getBarArt(icon, isRound);
  const width = Math.max(length, start.width + end.width);
  const last = width - end.width;
  return {
    frame: createTexture(width, start.height, context => {
      for (let x = start.width; x < last; x += middle.width) {
        const part = Math.min(middle.width, last - x);
        const { height } = middle;
        context.drawImage(
          middle.data,
          0,
          0,
          part,
          height,
          x,
          top,
          part,
          height
        );
      }
      context.drawImage(start.data, 0, 0);
      context.drawImage(end.data, last, top);
    }),
    fill: {
      x: fill.fillStart,
      y: top + 3,
      width: width - fill.fillStart - fill.fillEnd,
      height: fill.fillHeight,
    },
  };
}
