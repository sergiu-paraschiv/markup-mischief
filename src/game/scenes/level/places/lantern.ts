import type { AnyContext2D } from '@engine/utils';
import type { Lamp } from '@game/light';
import { createTexture } from '@gui';
import { TILE } from '../../menu/island/pieces';
import { Living } from './life';

/** The art has no lantern, so this one is drawn here in its colours */
const COLORS: Record<string, string> = {
  o: '#33323d',
  d: '#a57855',
  g: '#e8b46c',
  y: '#ffd66b',
  w: '#fff6cf',
  f: '#f2a03d',
  // The chain
  c: '#7681a8',
  l: '#8fb3cf',
};
const LANTERN = [
  '....ooo....',
  '....o.o....',
  '...ooooo...',
  '..ogggddo..',
  '.ooooooooo.',
  '..oyyyyyo..',
  '..oywwwyo..',
  '..oywwwyo..',
  '..oyywyyo..',
  '..oyfffyo..',
  '.ooooooooo.',
  '.oggggdddo.',
  '..ooooooo..',
];
/** Over and over again */
const LINKS = ['.cc.', 'c..c', 'c..c', '.cc.', '.ll.', '.ll.'];
/** From its top to the flame, in pixels */
const FLAME = 8;
/** How far its light reaches, in pixels */
const REACH = 215;

const draw = (rows: string[]) =>
  createTexture(rows[0].length, rows.length, context =>
    rows.forEach((row, y) =>
      [...row].forEach((letter, x) => {
        if (!(letter in COLORS)) return;
        context.fillStyle = COLORS[letter];
        context.fillRect(x, y, 1, 1);
      })
    )
  );

/** Hangs on a chain and sways a little, as the ship does */
export class Lantern extends Living {
  private readonly body = draw(LANTERN);
  private readonly chain;

  /** Everything is in pixels. Without a chain it stands. */
  private constructor(
    private readonly x: number,
    private readonly top: number,
    private readonly length: number,
    private readonly swing = 1
  ) {
    super();
    const rows = Array.from({ length }, (_, y) => LINKS[y % LINKS.length]);
    this.chain = length > 0 ? draw(rows) : undefined;
  }

  /**
   * In tiles, down from `top`
   *
   * @param swing How much it sways. In a ship it is 1.
   */
  static hanging(x: number, top: number, length: number, swing = 1): Lantern {
    const [left, from, down] = [x, top, length].map(at =>
      Math.round(at * TILE)
    );
    return new Lantern(left, from, down, swing);
  }

  /** In tiles, too */
  static standing(x: number, ground: number): Lantern {
    const top = Math.round(ground * TILE) - LANTERN.length;
    return new Lantern(Math.round(x * TILE), top, 0);
  }

  /** What it gives, wherever it is right now */
  get lamp(): Lamp {
    const down = this.length + FLAME;
    return {
      x: this.x + this.sway * down,
      y: this.top + down,
      reach: REACH,
      brightness: 1 + Math.sin(this.seconds * 1.9 + this.x) * 0.02,
    };
  }

  /** How far aside it is, for each pixel down. Back and forth takes 6 seconds. */
  private get sway(): number {
    if (!this.chain) return 0;
    const time = this.seconds + this.x;
    const aside = Math.sin(time * 1.05) * 0.05 + Math.sin(time * 0.63) * 0.02;
    return aside * this.swing;
  }

  override draw(context: AnyContext2D): void {
    const { x, top, length, sway, chain, body } = this;
    const asideAt = (y: number) => Math.round(x + sway * y);
    const { position } = this;
    context.save();
    context.translate(position.x, position.y);
    // Parts of the chain that are equally far aside, all at once
    for (let from = 0, to = 1; chain && from < length; to += 1) {
      if (to < length && asideAt(to) === asideAt(from)) continue;
      const height = to - from;
      const left = asideAt(from) - 2;
      context.drawImage(
        ...([chain.data, 0, from, 4, height] as const),
        ...([left, top + from, 4, height] as const)
      );
      from = to;
    }
    context.drawImage(body.data, asideAt(length + FLAME) - 5, top + length);
    context.restore();
  }
}
