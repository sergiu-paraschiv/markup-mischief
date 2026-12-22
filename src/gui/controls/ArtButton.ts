import { Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { shade } from '../art/sheets';
import { createOutline } from '../art/silhouette';
import { PRESSED_SHADE } from './Button';
import { coverWithElement } from './overlay';
import SpriteButton from './SpriteButton';

const ACTIVE_SHADE = 'rgba(255, 255, 255, 0.25)';

/** Any picture as a button. It becomes lighter or darker to show its state. */
export default class ArtButton extends SpriteButton {
  constructor(position: Vector, picture: Texture, label: string) {
    const up = new Sprite(picture);
    super(
      position,
      createOutline(up, picture.width, picture.height),
      up,
      new Sprite(shade(picture, ACTIVE_SHADE))
    );
    this.restOutline = 'transparent';
    this.pressedBackground = new Sprite(shade(picture, PRESSED_SHADE));
    this.pressedBackground.isVisible = false;
    this.addChild(this.pressedBackground);
    this.label = label;
    coverWithElement(this, this.buttonElement, this.size, true);
  }

  protected override updateVisualState(): void {
    super.updateVisualState();
    if (this.outline && this.isDisabled) {
      this.outline.fillColor = 'transparent';
    }
  }
}
