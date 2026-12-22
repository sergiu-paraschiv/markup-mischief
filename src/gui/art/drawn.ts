import { Texture } from '@engine/loaders';
import { createTexture, enlarge } from './sheets';

/** Art that the pack doesn't have, drawn here in its colours */
const COLORS: Record<string, string> = {
  '#': '#33323d',
  y: '#daab76',
  l: '#e8cf8e',
  s: '#b77357',
};

const RADIO = [
  '...######...',
  '.##yyyyyy##.',
  '.#yyyyyyyy#.',
  '#lyyyyyyyys#',
  '#lyyyyyyyys#',
  '#lyyyyyyyys#',
  '#lyyyyyyyys#',
  '#lyyyyyyyys#',
  '.#llyyyyss#.',
  '.##llllll##.',
  '.#s######s#.',
  '..#ssssss#..',
  '...######...',
];
const DOT = ['.##.', '####', '####', '.##.'];

const pictures = new Map<string, Texture>();

function draw(name: string, rows: string[], scale: number): Texture {
  let picture = pictures.get(name);
  if (!picture) {
    picture = createTexture(rows[0].length, rows.length, context =>
      rows.forEach((row, y) =>
        [...row].forEach((letter, x) => {
          if (letter in COLORS) {
            context.fillStyle = COLORS[letter];
            context.fillRect(x, y, 1, 1);
          }
        })
      )
    );
    pictures.set(name, picture);
  }
  return enlarge(picture, scale);
}

export const drawRadio = (scale: number) => draw('radio', RADIO, scale);
export const drawDot = (scale: number) => draw('dot', DOT, scale);
