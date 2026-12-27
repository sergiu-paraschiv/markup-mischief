import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, AnimationRepeat, Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';

/** Where the chest stands in its pictures, which also have coins beside it */
const FEET = { x: 33, y: 51 };
/** A bit more than the closed chest, for fingers */
const REACH = { width: 40, height: 34 };

/** Opens and closes when somebody presses it. That is all it does. */
export default class Chest extends Node2D {
  private sprite: AnimatedSprite;

  /** @param feet The middle of its bottom */
  constructor(
    private readonly feet: Vector,
    private _isOpen = false
  ) {
    super(new Vector(feet.x - FEET.x, feet.y - FEET.y));
    // The way to open it starts with a closed one, and the other way round
    this.sprite = this.show(_isOpen ? 'Close' : 'Open');
    this.sprite.stop();
  }

  public get isOpen(): boolean {
    return this._isOpen;
  }

  public toggle(): void {
    this._isOpen = !this._isOpen;
    this.sprite.remove();
    this.sprite = this.show(this._isOpen ? 'Open' : 'Close');
  }

  /** @param point On the island */
  public isAt({ x, y }: Vector): boolean {
    return (
      Math.abs(x - this.feet.x) <= REACH.width / 2 &&
      y <= this.feet.y &&
      y > this.feet.y - REACH.height
    );
  }

  private show(name: 'Open' | 'Close'): AnimatedSprite {
    const { animations } =
      GlobalContext.get<AssetsMap>('assets')['Palm Tree Island Chest'];
    // The one from the file would start again and again
    const sprite = new AnimatedSprite({
      ...animations[name],
      repeat: AnimationRepeat.Once,
    });
    this.addChild(sprite);
    return sprite;
  }
}
