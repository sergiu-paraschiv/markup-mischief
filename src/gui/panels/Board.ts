import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createTiledFrame } from '../art/frames';

import PaperBoard, { PaperBoardVariant } from './PaperBoard';

type BoardVariant = 'primary' | 'secondary';

const FRAMES = { primary: 'green', secondary: 'yellow' } as const;

export default class Board extends Node2D {
  private outline?: Node2D;
  private board: Node2D | undefined;
  public readonly paper: Node2D | undefined;
  private variant: BoardVariant;
  private outlined: boolean;
  private paperVariant: PaperBoardVariant | 'none';
  private overlayElements: Node2D[] = [];

  constructor(
    position: Vector,
    size: Vector,
    variant: BoardVariant = 'primary',
    outlined = false,
    paperVariant: PaperBoardVariant | 'none' = 'default'
  ) {
    super(position);
    this.variant = variant;
    this.outlined = outlined;
    this.paperVariant = paperVariant;

    this.createBoard(size);

    if (paperVariant !== 'none') {
      // Create paper overlay
      this.paper = new PaperBoard(new Vector(0, 0), size, paperVariant);
      this.addChild(this.paper);
    }
  }

  private createBoard(size: Vector): void {
    const style = FRAMES[this.variant];

    // Create outline if requested
    if (this.outlined) {
      const outlineThicknessX = 1;
      const outlineThicknessY = 2;
      const scaledSize = new Vector(
        size.width + outlineThicknessX * 2,
        size.height + outlineThicknessY * 2
      );
      const outlineOffset = new Vector(-outlineThicknessX, -outlineThicknessY);

      this.outline = createTiledFrame(style, scaledSize);
      this.outline.position = outlineOffset;
      this.outline.fillColor = 'rgba(0, 0, 0, 0.3)';

      this.addChild(this.outline);
    }

    // Create main board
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
   * Add an overlay element that will always render on top of the board
   */
  public addOverlay(element: Node2D): void {
    this.overlayElements.push(element);
    this.addChild(element);
  }

  /**
   * Update the board size by recreating the Layout9Slice
   */
  public setSize(newSize: Vector): void {
    // Remove old board and outline if they exist
    if (this.board) {
      this.removeChild(this.board);
    }
    if (this.outline) {
      this.removeChild(this.outline);
    }

    // Recreate board with new size
    this.createBoard(newSize);

    // Resize paper if it exists
    if (this.paper && this.paper instanceof PaperBoard) {
      this.paper.setSize(newSize);
    }

    // Re-add overlay elements to ensure they render on top
    for (const overlay of this.overlayElements) {
      this.removeChild(overlay);
      this.addChild(overlay);
    }
  }
}
