import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { createFrame, createTiledFrame } from '../art/frames';
import { getTile } from '../art/sheets';
import { createOutline } from '../art/silhouette';
import Layout3Slice from '../layout/Layout3Slice';
import Icon from '../text/Icon';
import Text from '../text/Text';
import { coverWithElement } from './overlay';
import SpriteButton, { OUTLINE_DEFAULT } from './SpriteButton';

/** `danger` is red, for leaving. Only for buttons with a size. */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'text';

export interface ButtonOptions {
  /**
   * Makes the button exactly this big, with its content in the middle and
   * without a shadow, like in the art pack. The smallest is 14 by 14. Without
   * a size the button fits its text.
   */
  size?: Vector;
  /** More space around the text, for what matters most. Only without a size. */
  isLarge?: boolean;
  /** What screen readers say. By default the text, or the name of the icon. */
  label?: string;
  /** Faded and disabled, for what comes later. Only with a size. */
  isLocked?: boolean;
}

/** Around the text */
const PADDING = new Vector(7, 5);
const PADDING_LARGE = new Vector(9, 8);

const LOCKED_OPACITY = 0.5;

export const TEXT_DISABLED = 'rgba(51, 50, 61, 0.5)';
export const PRESSED_SHADE = 'rgba(51, 50, 61, 0.2)';
/** The lower edge of a button, on which nothing can be written */
export const LIP = 2;

/** The pack has no red buttons, so these are green ones in other colours */
const RED = {
  '#639d6d': '#cf5656',
  '#7ab17a': '#e58a76',
  '#407769': '#a33f4d',
  '#315b5d': '#6d2f42',
};

const FRAMES = {
  primary: { up: 'greenButton', down: 'greenButtonDown', colors: undefined },
  secondary: {
    up: 'yellowButton',
    down: 'yellowButtonDown',
    colors: undefined,
  },
  danger: { up: 'greenButton', down: 'greenButtonDown', colors: RED },
} as const;

/** The pictures of a button for all its states */
interface Face {
  outline: Node2D;
  up: Node2D;
  down: Node2D;
  pressed?: Node2D;
}

/** The exact art of the pack. The outline is only there with focus or mouse. */
export function createFace(
  variant: Exclude<ButtonVariant, 'text'>,
  size: Vector
): Required<Face> {
  const { up: upStyle, down: downStyle, colors } = FRAMES[variant];
  const up = createFrame(upStyle, size, undefined, colors);
  return {
    up,
    down: createFrame(downStyle, size, undefined, colors),
    pressed: createFrame(downStyle, size, PRESSED_SHADE, colors),
    outline: createOutline(up, up.width, up.height),
  };
}

/** Whole tiles overlap in smaller buttons, which tears their corners */
const SMALLEST_TILED = 19;

function createShadowedFace(
  variant: Exclude<ButtonVariant, 'text'>,
  size: Vector
): Face {
  const { up: upStyle, down: downStyle } = FRAMES[variant];
  const isSmall = Math.min(size.width, size.height) < SMALLEST_TILED;
  const create = isSmall ? createFrame : createTiledFrame;
  const outline = create(upStyle, size.add(new Vector(2, 2)));
  outline.position = new Vector(-1, -1);
  outline.fillColor = OUTLINE_DEFAULT;
  return {
    outline,
    up: create(upStyle, size),
    down: create(downStyle, size),
  };
}

/** Where to put a text so that its letters are in the middle of a button */
export function centerOnFace(content: Text, size: Vector): Vector {
  return new Vector(
    Math.ceil((size.width - content.width) / 2),
    Math.floor((size.height - LIP) / 2 - content.middle)
  );
}

export default class Button extends SpriteButton {
  private textDefaultPosition: Vector;
  private textComponent: Text;
  private variant: ButtonVariant;
  private underline: Layout3Slice | undefined;

  constructor(
    initialPosition: Vector,
    textComponent: Text,
    variant: ButtonVariant = 'primary',
    { size, isLarge = false, label, isLocked = false }: ButtonOptions = {}
  ) {
    const isSized = size !== undefined && variant !== 'text';
    textComponent.padding = isSized
      ? new Vector()
      : isLarge
        ? PADDING_LARGE
        : PADDING;

    let face: Face | undefined;
    if (variant !== 'text') {
      face = isSized
        ? createFace(variant, size)
        : createShadowedFace(variant, textComponent.size);
    }
    super(initialPosition, face?.outline, face?.up, face?.down);

    this.variant = variant;
    this.textComponent = textComponent;
    if (isSized) {
      this.restOutline = 'transparent';
      textComponent.position = centerOnFace(textComponent, this.size);
    }
    if (face?.pressed) {
      this.pressedBackground = face.pressed;
      this.pressedBackground.isVisible = false;
      this.addChild(this.pressedBackground);
    }
    this.addChild(textComponent);

    if (variant === 'text') {
      // No background, just a line under the text when it is active
      const line = getTile('chars', 90);
      this.underline = new Layout3Slice(textComponent.width, line, line, line);
      this.underline.position = new Vector(
        0,
        textComponent.height - textComponent.padding.y + 1
      );
      this.underline.isVisible = false;
      this.addChild(this.underline);
    }

    this.textDefaultPosition = textComponent.ownPosition;
    textComponent.isReadAloud = false;
    this.label =
      label ??
      (textComponent instanceof Icon
        ? textComponent.label
        : textComponent.text);
    coverWithElement(this, this.buttonElement, this.size, true);

    if (isLocked && face) {
      face.up.opacity = LOCKED_OPACITY;
      this.setDisabled(true);
    }
  }

  protected override updateVisualState(): void {
    super.updateVisualState();

    const isActive =
      !this._isDisabled &&
      (this._isFocused || this._isHovered || this._isPressed);
    this.textComponent.fillColor = this._isDisabled ? TEXT_DISABLED : undefined;

    if (this.underline) {
      this.underline.isVisible = isActive;
    } else {
      // The face is lower while it is active
      this.textComponent.position = this.textDefaultPosition.add(
        new Vector(0, isActive ? 1 : 0)
      );
    }
  }

  override get width() {
    return this.background?.width || this.textComponent?.width || 0;
  }

  override get height() {
    return this.background?.height || this.textComponent?.height || 0;
  }
}
