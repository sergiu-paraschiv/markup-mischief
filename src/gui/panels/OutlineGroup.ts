import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createSilhouette } from '../art/silhouette';

/**
 * Draws one outline around everything in it, so that it stands out from any
 * background. The things in it are placed from its top left corner and must
 * be inside its size.
 */
export default class OutlineGroup extends Node2D {
  private readonly outline = new Sprite(undefined, new Vector(-1, -1));

  constructor(
    position: Vector,
    private groupSize: Vector,
    private readonly members: Node2D[],
    private readonly color = '#ffffff'
  ) {
    super(position);
    this.addChild(this.outline);
    members.forEach(member => this.addChild(member));
    this.update();
  }

  public setSize(size: Vector): void {
    this.groupSize = size;
    this.update();
  }

  /** Must be called when something in it has another size or place */
  public update(): void {
    const { width, height } = this.groupSize;
    this.outline.texture = createSilhouette(
      this.members,
      width,
      height,
      this.color
    );
  }

  override get width(): number {
    return this.groupSize.width;
  }

  override get height(): number {
    return this.groupSize.height;
  }
}
