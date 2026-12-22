import { Vector } from '@engine/core';
import { getControlScale } from '../scale';
import Icon, { type IconName } from '../text/Icon';
import {
  centerOnFace,
  createFace,
  LIP,
  TEXT_DISABLED,
  type ButtonVariant,
} from './Button';
import CheckControl, { type CheckOptions } from './CheckControl';

export interface CheckboxOptions extends CheckOptions {
  /** What to show while it is off, like `close` for a cross. Else nothing. */
  offIcon?: IconName;
  variant?: Exclude<ButtonVariant, 'text'>;
}

const SIZE = 14;

/** A small button that is on or off */
export default class Checkbox extends CheckControl {
  private readonly face;
  private readonly onIcon = new Icon('check');
  private readonly offIcon: Icon | undefined;
  private readonly places = new Map<Icon, Vector>();

  constructor(position: Vector, options: CheckboxOptions) {
    super(position, 'checkbox', options);
    const scale = getControlScale();
    const size = new Vector(SIZE, SIZE).mul(scale);

    this.face = createFace(options.variant ?? 'secondary', size);
    this.outline = this.face.outline;
    const { outline, up, down, pressed } = this.face;
    [outline, up, down, pressed].forEach(part => this.addChild(part));

    this.offIcon = options.offIcon && new Icon(options.offIcon);
    for (const icon of [this.onIcon, this.offIcon]) {
      if (icon) {
        icon.scale = new Vector(scale, scale);
        this.places.set(icon, centerOnFace(icon, size));
        this.addChild(icon);
      }
    }
    this.finish(size, (size.height - LIP) / 2);
  }

  protected override updateLook(): void {
    super.updateLook();
    const { up, down, pressed } = this.face;
    up.isVisible = !this.isActive;
    up.opacity = this.isDisabled ? 0.6 : 1;
    down.isVisible = this.isActive && !this.isPressed;
    pressed.isVisible = this.isActive && this.isPressed;

    this.onIcon.isVisible = this.isChecked;
    if (this.offIcon) {
      this.offIcon.isVisible = !this.isChecked;
    }
    for (const [icon, place] of this.places) {
      icon.position = place.add(new Vector(0, this.isActive ? 1 : 0));
      icon.fillColor = this.isDisabled ? TEXT_DISABLED : undefined;
    }
  }
}
