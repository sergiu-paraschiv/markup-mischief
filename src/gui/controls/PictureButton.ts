import { Query, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import Group from '../layout/Group';
import Icon, { type IconName } from '../text/Icon';
import Text from '../text/Text';
import Button, { LIP, TEXT_DISABLED, type ButtonVariant } from './Button';
import { OUTLINE_DEFAULT } from './SpriteButton';

export interface PictureButtonOptions {
  /** What screen readers say */
  label: string;
  variant?: Exclude<ButtonVariant, 'text'>;
  onClick?: () => void;
}

/** A button with anything on it, always in the middle */
export default class PictureButton extends Button {
  private readonly picture: Node2D;
  private readonly place: Vector;

  constructor(
    position: Vector,
    picture: Node2D,
    size: Vector,
    { label, variant = 'secondary', onClick }: PictureButtonOptions
  ) {
    super(position, new Text(), variant, { size, label });
    this.action = onClick;
    this.picture = picture;
    this.place = new Vector(
      Math.floor((size.width - picture.width) / 2),
      Math.floor((size.height - LIP - picture.height) / 2)
    );
    this.addChild(picture);
    // The same shadow as the buttons that fit their text
    this.restOutline = OUTLINE_DEFAULT;
    this.updateVisualState();
  }

  protected override updateVisualState(): void {
    super.updateVisualState();
    if (!this.picture) {
      return; // Still being made
    }
    const isDown =
      !this._isDisabled &&
      (this._isFocused || this._isHovered || this._isPressed);
    this.picture.position = this.place.add(new Vector(0, isDown ? 1 : 0));
    const { picture } = this;
    [
      ...(picture instanceof Text ? [picture] : []),
      ...Query.childrenByType(Text, picture),
    ].forEach(text => {
      text.fillColor = this._isDisabled ? TEXT_DISABLED : undefined;
    });
  }
}

const ICON_GAP = 4;
/** The same as around the text of a button */
const PADDING = new Vector(7, 5);

/** An icon and a word, as high as the buttons that only have a word */
export function createIconWordButton(
  position: Vector,
  iconName: IconName,
  options: PictureButtonOptions
): PictureButton {
  const icon = new Icon(iconName);
  const word = new Text(options.label);
  word.isReadAloud = false;
  // Icons have 6 pixels and capitals 7. Both stand on the same line.
  icon.position = new Vector(0, Math.ceil(word.middle - icon.middle));
  word.position = new Vector(icon.width + ICON_GAP, 0);
  const size = new Vector(icon.width + ICON_GAP + word.width, word.height);
  return new PictureButton(
    position,
    new Group(new Vector(), size, [icon, word]),
    size.add(PADDING.mul(2)),
    options
  );
}
