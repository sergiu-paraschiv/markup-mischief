import { Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { createTexture } from '../art/sheets';
import { createOutline } from '../art/silhouette';
import { getSliderArt } from '../art/slider';
import Group from '../layout/Group';
import Layout3Slice from '../layout/Layout3Slice';
import { getControlScale } from '../scale';
import CheckControl, { type CheckOptions } from './CheckControl';

const WIDTH = 22;
const ON_COLOR = '#639d6d';

/** Turns something on or off at once. Made from the parts of a slider. */
export default class Switch extends CheckControl {
  private readonly picture: Group;
  private readonly onColor: Sprite;
  private readonly handle: Sprite;

  constructor(position: Vector, options: CheckOptions) {
    super(position, 'checkbox', options);
    this.input.setAttribute('role', 'switch');

    const scale = getControlScale();
    const { start, middle, end, handle } = getSliderArt(false, scale);
    const width = WIDTH * scale;

    const track = new Layout3Slice(width, start, middle, end);
    track.position = new Vector(0, Math.floor((handle.height - 6 * scale) / 2));
    this.onColor = new Sprite(
      createTexture(width - 4 * scale, 2 * scale, context => {
        context.fillStyle = ON_COLOR;
        context.fillRect(0, 0, width, 2 * scale);
      }),
      track.ownPosition.add(new Vector(2, 2).mul(scale))
    );
    this.handle = new Sprite(handle);

    const size = new Vector(width, handle.height);
    this.picture = new Group(new Vector(), size, [
      track,
      this.onColor,
      this.handle,
    ]);
    this.outline = createOutline(track, width, handle.height);
    this.outline.position = new Vector(-1, -1);
    this.addChild(this.outline);
    this.addChild(this.picture);
    this.finish(size, handle.height / 2);
  }

  protected override updateLook(): void {
    super.updateLook();
    const { isChecked, handle } = this;
    const right = this.picture.width - handle.width;
    handle.position = new Vector(isChecked ? right : 0, 0);
    this.onColor.isVisible = isChecked;
    this.picture.opacity = this.isDisabled ? 0.5 : 1;
  }
}
