import { Texture } from '@engine/loaders';
import { cut, enlarge } from './sheets';

/** The parts of a slider. The pack has its own art for upright ones. */
export function getSliderArt(isVertical: boolean, scale: number) {
  const parts = isVertical
    ? {
        start: cut(784, 2, 6, 10),
        middle: cut(784, 13, 6, 10),
        end: cut(784, 24, 6, 10),
        handle: cut(772, 9, 10, 9),
      }
    : {
        start: cut(737, 23, 10, 6),
        middle: cut(748, 23, 10, 6),
        end: cut(759, 23, 10, 6),
        handle: cut(751, 9, 7, 11),
      };
  const enlarged = Object.entries(parts).map(([name, texture]) => [
    name,
    enlarge(texture, scale),
  ]);
  return Object.fromEntries(enlarged) as Record<keyof typeof parts, Texture>;
}
