import { Vector } from '@engine/core';
import Icon, { type IconName } from '../text/Icon';
import Button, { type ButtonVariant } from './Button';

export interface IconButtonOptions {
  variant?: ButtonVariant;
  /** The width and height. 14 by default. */
  size?: number;
  /** What screen readers say. By default the name of the icon. */
  label?: string;
  onClick?: () => void;
}

/** A square button with an icon */
export default class IconButton extends Button {
  constructor(
    position: Vector,
    icon: IconName,
    { variant, size = 14, label, onClick }: IconButtonOptions = {}
  ) {
    super(position, new Icon(icon), variant, {
      size: new Vector(size, size),
      label,
    });
    this.action = onClick;
  }
}
