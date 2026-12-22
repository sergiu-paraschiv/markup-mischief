import { Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { drawBack, drawClose } from '../art/drawn';
import PictureButton from './PictureButton';

const PICTURES = {
  back: { draw: drawBack, label: 'Back' },
  close: { draw: drawClose, label: 'Close' },
};

/** Red, so that the way out of a window is easy to find */
export default class CornerButton extends PictureButton {
  public static readonly SIZE = 18;

  constructor(kind: keyof typeof PICTURES, onClick: () => void) {
    const { draw, label } = PICTURES[kind];
    const size = new Vector(CornerButton.SIZE, CornerButton.SIZE);
    super(new Vector(), new Sprite(draw()), size, {
      variant: 'danger',
      label,
      onClick,
    });
    // It lies on the frame, which has an edge already
    this.restOutline = 'transparent';
    this.updateVisualState();
  }
}
