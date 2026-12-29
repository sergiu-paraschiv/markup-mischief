import type { Vector } from '@engine/core';
import type { ShaderOverlay } from '@engine/renderer';
import type { GameLight } from '@game/light';
import type { Game } from './game';
import { copyCanvas } from './golden';
import { pixelAt } from './pixels';

export interface Lit {
  game: Game;
  light: GameLight;
}
type Point = Pick<Vector, 'x' | 'y'>;

/** What lies over the game now, of all kinds that do */
export const overlaysOf = ({ light }: Pick<Lit, 'light'>) =>
  [...light['overlays'].values()].filter(
    (overlay): overlay is ShaderOverlay =>
      overlay !== 'impossible' && overlay.canvas.isConnected
  );
export const overlayOf = (lit: Pick<Lit, 'light'>): ShaderOverlay | undefined =>
  overlaysOf(lit)[0];

/** What the player sees, without the elements of the page */
export function getLitPicture(lit: Lit) {
  const picture = copyCanvas(lit.game.canvas);
  const context = picture.getContext('2d')!;
  overlaysOf(lit).forEach(({ canvas }) => context.drawImage(canvas, 0, 0));
  return picture;
}

/**
 * Reads what lies over a point of the scene, right after drawing it: the light
 * it adds, and how much it covers. Light alone covers nothing, and see-through
 * pixels have no colour when they are read, so that needs something below it.
 */
export function readLight(lit: Lit) {
  const { game } = lit;
  game.step();
  const { canvas } = overlayOf(lit)!;
  const cover = copyCanvas(canvas);
  const onBlack = copyCanvas(canvas);
  const context = onBlack.getContext('2d')!;
  context.fillStyle = '#000';
  context.fillRect(0, 0, onBlack.width, onBlack.height);
  context.drawImage(canvas, 0, 0);
  const { x, y } = game.renderer['origin'];
  return (at: Point) => [
    ...pixelAt(onBlack, at.x - x, at.y - y).slice(0, 3),
    pixelAt(cover, at.x - x, at.y - y)[3],
  ];
}

/** The same for the picture that the shader gets */
export function readMask({ game, light }: Lit) {
  game.step();
  const copy = copyCanvas(light['mask'].canvas);
  const { x, y } = game.renderer['origin'];
  return (at: Point) =>
    pixelAt(copy, Math.floor(at.x - x), Math.floor(at.y - y))
      .slice(0, 3)
      .join();
}

export const middleOf = ({
  position,
  width,
  height,
}: {
  position: Point;
  width: number;
  height: number;
}) => ({ x: position.x + width / 2, y: position.y + height / 2 });

/** Average of an area, because the light has patterns */
export function average(
  read: (at: Point) => number[],
  left: number,
  top: number,
  channel: number
) {
  let sum = 0;
  for (let y = 0; y < 12; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      sum += read({ x: left + x, y: top + y })[channel];
    }
  }
  return sum / 144;
}
export const RED = 0;
export const ALPHA = 3;
