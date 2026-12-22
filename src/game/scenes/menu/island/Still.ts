import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { globalRenderCache } from '@engine/renderer';

/** Drawn once, and then only a picture: it gets no input and has no buttons */
export default class Still extends Node2D {
  private static nextId = 0;

  /** @param id The same for things that look the same */
  constructor(
    position: Vector,
    private readonly content: Node2D,
    private readonly id = `${Still.nextId++}`
  ) {
    super(position);
    content.position = new Vector();
    this.addChild(content);
    this.cacheable = true;
  }

  override get cacheKey(): string {
    return `island-still:${this.id}`;
  }

  /** For pictures that nothing else will show again */
  public forget(): void {
    this.remove();
    globalRenderCache.invalidate(this.cacheKey);
  }

  /** Nothing in it hears about keys, clicks or time */
  override dispatchEvent(): void {
    return;
  }

  override get width(): number {
    return this.content.width;
  }

  override get height(): number {
    return this.content.height;
  }
}
