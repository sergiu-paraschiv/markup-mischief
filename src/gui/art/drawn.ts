import { Texture } from '@engine/loaders';
import { createTexture } from './sheets';

/** Art that the pack doesn't have, drawn here in its colours */
const COLORS: Record<string, string> = {
  '#': '#33323d',
  y: '#daab76',
  l: '#e8cf8e',
  s: '#b77357',
  w: '#fbf3e0',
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
/** For the buttons in the corners of windows. The icons are only half as big. */
const BACK = [
  '...##.....',
  '..#w#.....',
  '.#ww######',
  '#wwwwwwww#',
  '#wwwwwwww#',
  '.#ww######',
  '..#w#.....',
  '...##.....',
];
const CLOSE = [
  '.##..##.',
  '#ww##ww#',
  '#wwwwww#',
  '.#wwww#.',
  '.#wwww#.',
  '#wwwwww#',
  '#ww##ww#',
  '.##..##.',
];

const pictures = new Map<string, Texture>();

function draw(name: string, rows: string[]): Texture {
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
  return picture;
}

export const drawRadio = () => draw('radio', RADIO);
export const drawDot = () => draw('dot', DOT);
export const drawBack = () => draw('back', BACK);
export const drawClose = () => draw('close', CLOSE);
