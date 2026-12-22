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

const BALLOON = { line: '#33323d', inside: '#ffffff', shade: '#c6c6c6' };
/** How far the tail of a balloon hangs down */
export const BALLOON_TAIL = 5;

/** @param tip Where the tail ends, from the left. It leans to the middle. */
export function drawBalloon(width: number, height: number, tip: number) {
  const bottom = height - BALLOON_TAIL - 1;
  return createTexture(width, height, context => {
    const fill = (
      color: string,
      x: number,
      y: number,
      w: number,
      h: number
    ) => {
      context.fillStyle = color;
      context.fillRect(x, y, w, h);
    };
    fill(BALLOON.line, 1, 0, width - 2, bottom + 1);
    fill(BALLOON.line, 0, 1, width, bottom - 1);
    fill(BALLOON.inside, 1, 1, width - 2, bottom - 1);
    fill(BALLOON.shade, 1, bottom - 1, width - 2, 1);

    const isLeaningLeft = tip >= width / 2;
    for (let row = 0; row <= BALLOON_TAIL; row += 1) {
      const size = BALLOON_TAIL + 2 - row;
      const left = isLeaningLeft ? tip - size + 1 : tip;
      fill(BALLOON.line, left, bottom + row, size, 1);
      if (size > 2) {
        fill(BALLOON.shade, left + 1, bottom + row, size - 2, 1);
      }
    }
  });
}
