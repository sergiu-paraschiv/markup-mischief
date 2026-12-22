import { Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { drawDot, drawRadio } from '../art/drawn';
import { shade } from '../art/sheets';
import { createOutline } from '../art/silhouette';
import LayoutFlex from '../layout/LayoutFlex';
import { getControlScale } from '../scale';
import { PRESSED_SHADE, TEXT_DISABLED } from './Button';
import CheckControl, { type CheckOptions } from './CheckControl';
import type { Option } from './OptionPicker';

/** One of the choices. Only useful in a group. */
class RadioButton extends CheckControl {
  private readonly circle: Sprite;
  private readonly dot: Sprite;

  constructor(name: string, options: CheckOptions) {
    super(new Vector(), 'radio', options);
    this.input.name = name;

    const scale = getControlScale();
    this.circle = new Sprite(drawRadio(scale));
    const { width, height } = this.circle;
    this.outline = createOutline(this.circle, width, height);
    this.dot = new Sprite(
      drawDot(scale),
      new Vector((width - 4 * scale) / 2, 4 * scale)
    );
    [this.outline, this.circle, this.dot].forEach(part => this.addChild(part));
    this.finish(new Vector(width, height), 6 * scale);
  }

  protected override updateLook(): void {
    super.updateLook();
    const circle = drawRadio(getControlScale());
    this.circle.texture = this.isPressed
      ? shade(circle, PRESSED_SHADE)
      : circle;
    this.circle.opacity = this.isDisabled ? 0.6 : 1;
    this.dot.isVisible = this.isChecked;
    this.dot.fillColor = this.isDisabled ? TEXT_DISABLED : undefined;
  }

  /** The browser turns off the others in a group without saying so */
  public refresh(): void {
    this.updateLook();
  }
}

export interface RadioGroupOptions<T> {
  options: Option<T>[];
  selected: T;
  onSelect?: (value: T) => void;
  direction?: 'row' | 'column';
  isDisabled?: boolean;
}

let groups = 0;

/** A list of choices of which one is chosen */
export default class RadioGroup<T> extends LayoutFlex {
  private readonly buttons: RadioButton[];
  private readonly values: T[];

  constructor(position: Vector, config: RadioGroupOptions<T>) {
    super(position);
    const { options, selected, onSelect, direction, isDisabled } = config;
    const scale = getControlScale();
    this.flexDirection = direction ?? 'column';
    this.gap = (direction === 'row' ? 12 : 5) * scale;

    groups += 1;
    const name = `radio-group-${groups}`;
    this.values = options.map(({ value }) => value);
    this.buttons = options.map(({ value, label }) => {
      return new RadioButton(name, {
        label,
        isDisabled,
        isChecked: value === selected,
        onChange: () => {
          this.buttons.forEach(button => button.refresh());
          onSelect?.(value);
        },
      });
    });
    this.buttons.forEach(button => this.addChild(button));
  }

  public get selected(): T | undefined {
    return this.values[this.buttons.findIndex(button => button.isChecked)];
  }

  /** Does not call `onSelect`, which is only for what the player does */
  public set selected(value: T | undefined) {
    this.buttons.forEach((button, i) => {
      button.isChecked = this.values[i] === value;
    });
  }

  public setDisabled(isDisabled: boolean): void {
    this.buttons.forEach(button => button.setDisabled(isDisabled));
  }
}
