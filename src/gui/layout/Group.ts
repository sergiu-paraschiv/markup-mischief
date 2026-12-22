import { Element, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';

/** Elements at fixed places, which count as one of a known size for layouts */
export default class Group extends Node2D {
  constructor(
    position: Vector,
    private groupSize: Vector,
    children: Element[] = []
  ) {
    super(position, children);
  }

  public setSize(size: Vector): void {
    this.groupSize = size;
  }

  override get width(): number {
    return this.groupSize.width;
  }

  override get height(): number {
    return this.groupSize.height;
  }
}
