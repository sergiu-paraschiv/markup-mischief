import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createFrame, type FrameStyle } from '../art/frames';

/**
 * A board of wood or a piece of paper that is exactly as big as it says.
 * Things in it are children, placed from its top left corner.
 */
export default class Panel extends Node2D {
  /** Stays the first child, so that the frame is always behind the others */
  private readonly back = new Node2D();
  private frame: Node2D;

  constructor(
    position: Vector,
    size: Vector,
    public readonly style: FrameStyle = 'green'
  ) {
    super(position);
    this.frame = createFrame(style, size);
    this.back.addChild(this.frame);
    this.addChild(this.back);
  }

  public setSize(size: Vector): void {
    this.back.removeChild(this.frame);
    this.frame = createFrame(this.style, size);
    this.back.addChild(this.frame);
  }

  override get width(): number {
    return this.frame.width;
  }

  override get height(): number {
    return this.frame.height;
  }
}
