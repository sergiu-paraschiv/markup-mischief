import { Vector } from '@engine/core';
import type { FrameStyle } from '../art/frames';
import { getControlScale } from '../scale';
import Text, { type TextStyle } from '../text/Text';
import Panel from './Panel';

export interface SignOptions {
  /** In pixels of the art. By default it fits the text. */
  width?: number;
  height?: number;
  style?: FrameStyle;
  textStyle?: TextStyle;
}

const PADDING = 9;

/** A short text on a piece of paper */
export default class Sign extends Panel {
  private readonly words: Text;

  constructor(position: Vector, text: string, options: SignOptions = {}) {
    const { width, height = 14, style = 'paper', textStyle = 'caps' } = options;
    const words = new Text(text, 1, textStyle);
    // The art of paper stays as it is on phones, only the space is bigger
    const scale = getControlScale();
    super(
      position,
      new Vector(width ?? words.width + 2 * PADDING, height).mul(scale),
      style
    );
    this.words = words;
    words.scale = new Vector(scale, scale);
    words.isReadAloud = true;
    this.center();
    this.addChild(words);
  }

  private center(): void {
    this.words.position = new Vector(
      Math.floor((this.width - this.words.width) / 2),
      Math.floor(this.height / 2 - this.words.middle)
    );
  }

  /** The paper stays as big as it is */
  public setText(text: string): void {
    this.words.setText(text);
    this.center();
  }
}
