import { Node2D } from '@engine/elements';

/**
 * Shows something bigger, with everything that belongs to it: the art, the
 * distances and what can be pressed. For controls over a scene that is itself
 * shown small, see getUiScale().
 */
export default class Magnifier extends Node2D {
  constructor(
    private readonly content: Node2D,
    scale: number
  ) {
    super();
    this.contentScale = scale;
    this.addChild(content);
  }

  override get width(): number {
    return this.content.width * this.contentScale;
  }

  override get height(): number {
    return this.content.height * this.contentScale;
  }
}
