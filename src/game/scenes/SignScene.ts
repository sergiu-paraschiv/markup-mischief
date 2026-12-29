import { GlobalContext, Scene, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import type { LitPlace } from '@game/light';
import { focusOnCenter, type Rect } from '@game/screen';
import { FixedSizeLayoutFlex } from '@gui';
import type { Island, Place } from './menu/island';

/** A scene with one sign: in the middle of a plain background, or outdoors */
export default class SignScene extends Scene {
  private layout: FixedSizeLayoutFlex | undefined;
  private sign!: Node2D;
  private margin = 0;
  private island: Island | undefined;

  /** @param margin Around the sign, on a plain background */
  protected setSign(sign: Node2D, margin: number): void {
    this.sign = sign;
    this.margin = margin;
    this.layout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      GlobalContext.get<Vector>('viewport')
    );
    this.layout.justifyContent = 'center';
    this.layout.alignItems = 'center';
    this.layout.addChild(sign);
    this.addChild(this.layout);
  }

  /**
   * Puts the sign on the island, instead of the plain background
   * @param line What the captain says there
   */
  public standOn(island: Island, place: Place, line?: string): void {
    this.layout?.removeChild(this.sign);
    this.layout?.remove();
    this.layout = undefined;

    if (island.parent) {
      island.remove();
    }
    this.island = island;
    this.addChild(island);
    island.open(this.sign, place, line);
  }

  /** What really is visible, which can be more than the focus */
  public set visibleArea(area: Rect) {
    if (this.island) {
      this.island.visibleArea = area;
    }
  }

  /** The island, if the sign is there and it has some light */
  get litPlace(): LitPlace | undefined {
    return this.island;
  }

  /** What has to be visible */
  get focus(): Rect {
    return (
      this.island?.focus ??
      focusOnCenter(GlobalContext.get('viewport'), this.sign, this.margin)
    );
  }
}
