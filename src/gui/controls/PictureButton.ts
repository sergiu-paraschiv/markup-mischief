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

const TILE_GAP = 3;

/** An icon above a word, for a few choices of the same size */
export function createTileButton(
  position: Vector,
  iconName: IconName,
  size: Vector,
  options: PictureButtonOptions
): PictureButton {
  const icon = new Icon(iconName);
  const word = new Text(options.label);
  word.isReadAloud = false;
  const width = Math.max(icon.width, word.width);
  icon.position = new Vector(Math.floor((width - icon.width) / 2), 0);
  word.position = new Vector(
    Math.floor((width - word.width) / 2),
    icon.height + TILE_GAP
  );
  const content = new Vector(width, icon.height + TILE_GAP + word.height);
  return new PictureButton(
    position,
    new Group(new Vector(), content, [icon, word]),
    size,
    options
  );
}

const DETAIL_GAP = 5;

export interface MainButtonOptions extends PictureButtonOptions {
  icon: IconName;
  /** Says more in a second line */
  detail?: string;
}

/** The big one, for what most players want, in the letters of titles */
export function createMainButton(
  position: Vector,
  size: Vector,
  { icon: iconName, detail, label, ...options }: MainButtonOptions
): PictureButton {
  const icon = new Icon(iconName);
  const title = new Text(label.toUpperCase(), 0, 'hero');
  const titleWidth = icon.width + ICON_GAP + title.width;
  const line = detail ? new Text(detail) : undefined;
  const width = Math.max(titleWidth, line?.width ?? 0);

  const left = Math.floor((width - titleWidth) / 2);
  icon.position = new Vector(left, Math.floor(title.middle - icon.middle));
  title.position = new Vector(left + icon.width + ICON_GAP, 0);
  const lines: Text[] = [icon, title];
  let { height } = title;
  if (line) {
    line.position = new Vector(
      Math.floor((width - line.width) / 2),
      height + DETAIL_GAP
    );
    height += DETAIL_GAP + line.height;
    lines.push(line);
  }
  lines.forEach(text => (text.isReadAloud = false));
  return new PictureButton(
    position,
    new Group(new Vector(), new Vector(width, height), lines),
    size,
    { ...options, label: detail ? `${label} - ${detail}` : label }
  );
}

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
