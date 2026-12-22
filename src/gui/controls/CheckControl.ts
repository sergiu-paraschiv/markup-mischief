import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { getControlScale } from '../scale';
import Text from '../text/Text';
import { TEXT_DISABLED } from './Button';
import InputControl, { type InputControlOptions } from './InputControl';
import { OUTLINE_FOCUSED } from './SpriteButton';

export interface CheckOptions extends InputControlOptions {
  isChecked?: boolean;
  onChange?: (isChecked: boolean) => void;
  /** Leaves out the text next to it. Then only screen readers get the label. */
  hideLabel?: boolean;
}

const GAP = 6;
const OUTLINE_HOVER = 'rgba(255, 255, 255, 0.5)';

/** What checkboxes, switches and radio buttons share: a picture and a label */
export default abstract class CheckControl extends InputControl {
  private readonly text: Text | undefined;
  private controlSize = new Vector();
  /** Is behind the picture and shows focus and hover */
  protected outline: Node2D | undefined;

  constructor(
    position: Vector,
    type: 'checkbox' | 'radio',
    private readonly options: CheckOptions
  ) {
    super(position, type, options);
    this.input.checked = options.isChecked ?? false;
    this.input.addEventListener('change', () => {
      this.updateLook();
      options.onChange?.(this.input.checked);
    });
    if (!options.hideLabel) {
      this.text = new Text(options.label);
      this.text.isReadAloud = false;
    }
  }

  /** Adds the label and the input to a picture of this size */
  protected finish(picture: Vector, middle: number): void {
    const scale = getControlScale();
    let { width, height } = picture;
    if (this.text) {
      this.text.scale = new Vector(scale, scale);
      this.text.position = new Vector(
        picture.width + GAP * scale,
        Math.max(0, Math.floor(middle - this.text.middle))
      );
      this.addChild(this.text);
      width += GAP * scale + this.text.width;
      height = Math.max(height, this.text.ownPosition.y + this.text.height);
    }
    this.controlSize = new Vector(width, height);
    this.coverWithInput(this.controlSize);
  }

  protected updateLook(): void {
    if (this.outline) {
      this.outline.fillColor =
        this.isDisabled || !this.isActive
          ? 'transparent'
          : this.isFocused
            ? OUTLINE_FOCUSED
            : OUTLINE_HOVER;
    }
    if (this.text) {
      this.text.fillColor = this.isDisabled ? TEXT_DISABLED : undefined;
    }
  }

  public get isChecked(): boolean {
    return this.input.checked;
  }

  /** Does not call `onChange`, which is only for what the player does */
  public set isChecked(isChecked: boolean) {
    this.input.checked = isChecked;
    this.updateLook();
  }

  public get label(): string {
    return this.options.label;
  }

  override get width(): number {
    return this.controlSize.width;
  }

  override get height(): number {
    return this.controlSize.height;
  }
}
