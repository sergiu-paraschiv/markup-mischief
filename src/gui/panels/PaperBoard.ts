import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createTiledFrame } from '../art/frames';

export type PaperBoardVariant = 'default' | 'white';

const FRAMES = { default: 'paper', white: 'white' } as const;

export default class PaperBoard extends Node2D {
  private board: Node2D | undefined;
  private variant: PaperBoardVariant;

  constructor(
    position: Vector,
    size: Vector,
    variant: PaperBoardVariant = 'default'
  ) {
    super(position);
    this.variant = variant;

    this.createBoard(size);
  }

  private createBoard(size: Vector): void {
    const style = FRAMES[this.variant];

    this.board = createTiledFrame(style, size);

    this.addChild(this.board);
  }

  override get width() {
    return this.board?.width ?? 0;
  }

  override get height() {
    return this.board?.height ?? 0;
  }

  /**
   * Update the paper board size by recreating the Layout9Slice
   */
  public setSize(newSize: Vector): void {
    // Remove old board if it exists
    if (this.board) {
      this.removeChild(this.board);
    }

    // Recreate board with new size
    this.createBoard(newSize);
  }
}
