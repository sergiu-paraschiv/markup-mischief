import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { BALLOON_TAIL, drawBalloon } from '../art/drawn';
import Text from '../text/Text';
import { wrapWords } from '../text/wrapWords';

const PADDING = new Vector(7, 4);
/** The least space between the tail and the round corners */
const CORNER = 5;

export interface BalloonOptions {
  /** Longer texts get more lines. One long word can still be wider. */
  maxWidth?: number;
  /** Makes all lines about equally long, so that no word is left alone */
  isBalanced?: boolean;
}

/** The narrowest way to have as many lines */
function balance(lines: string[], measure: (line: string) => number): string[] {
  const text = lines.join(' ');
  let best = lines;
  for (;;) {
    const width = Math.max(...best.map(measure)) - 1;
    const narrower = wrapWords(text, width, measure);
    const isWorse = Math.max(...narrower.map(measure)) > width;
    if (isWorse || narrower.length > lines.length) return best;
    best = narrower;
  }
}

/** What somebody says, in the style of the small "!" and "?" of the art pack */
export default class Balloon extends Node2D {
  private readonly picture = new Sprite();
  private readonly area: Vector;
  public readonly lines: string[];

  constructor(
    position: Vector,
    text: string,
    { maxWidth = Infinity, isBalanced = false }: BalloonOptions = {}
  ) {
    super(position);
    this.addChild(this.picture);

    const measure = (line: string) => new Text(line).width;
    this.lines = wrapWords(text, maxWidth - 2 * PADDING.x, measure);
    if (isBalanced) {
      this.lines = balance(this.lines, measure);
    }
    const texts = this.lines.map(line => new Text(line));
    const width = Math.max(...texts.map(line => line.width));
    let { y } = PADDING;
    for (const line of texts) {
      line.isReadAloud = true;
      line.position = new Vector(
        PADDING.x + Math.floor((width - line.width) / 2),
        y
      );
      this.addChild(line);
      y += line.height;
    }
    this.area = new Vector(width + 2 * PADDING.x, y + PADDING.y + BALLOON_TAIL);
    this.pointTo(0);
  }

  /** Moves the tail to who is speaking. From the left side of the balloon. */
  public pointTo(x: number): void {
    const { width, height } = this;
    const tip = Math.min(Math.max(Math.round(x), CORNER), width - 1 - CORNER);
    this.picture.texture = drawBalloon(width, height, tip);
  }

  override get width(): number {
    return this.area.x;
  }

  override get height(): number {
    return this.area.y;
  }
}
