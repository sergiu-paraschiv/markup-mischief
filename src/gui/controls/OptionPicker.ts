import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { FixedSizeLayoutFlex } from '../layout/LayoutFlex';
import Text from '../text/Text';
import Button from './Button';
import PictureButton from './PictureButton';
import type SpriteButton from './SpriteButton';

export interface Option<T> {
  value: T;
  label: string;
  /** Shown instead of the label, which is then only for screen readers */
  picture?: { size: Vector; create: () => Node2D };
}

const GAP = 8;

/** Buttons in a row or a column, of which one is chosen */
export default class OptionPicker<T> extends Node2D {
  private readonly layout: FixedSizeLayoutFlex;
  private buttons: SpriteButton[];

  constructor(
    private readonly options: Option<T>[],
    private selected: T,
    private readonly onSelect: (value: T) => void,
    direction: 'row' | 'column' = 'row'
  ) {
    super();

    const buttons = this.createButtons();
    this.buttons = buttons;
    const widths = buttons.map(button => button.width);
    const heights = buttons.map(button => button.height);
    const addUp = (sizes: number[]) =>
      sizes.reduce((sum, size) => sum + size, GAP * (sizes.length - 1));
    this.layout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      direction === 'row'
        ? new Vector(addUp(widths), Math.max(...heights))
        : new Vector(Math.max(...widths), addUp(heights))
    );
    this.layout.flexDirection = direction;
    this.layout.justifyContent = 'center';
    this.layout.alignItems = 'center';
    this.layout.gap = GAP;
    buttons.forEach(button => this.layout.addChild(button));
    this.addChild(this.layout);
  }

  private createButtons(): SpriteButton[] {
    return this.options.map(({ value, label, picture }) => {
      const isSelected = value === this.selected;
      const variant = isSelected ? 'primary' : 'secondary';
      const button = picture
        ? new PictureButton(new Vector(), picture.create(), picture.size, {
            label,
            variant,
          })
        : new Button(new Vector(), new Text(label), variant);
      button.getButtonElement().setAttribute('aria-pressed', `${isSelected}`);
      button.action = () => this.select(value);
      return button;
    });
  }

  private select(value: T): void {
    this.selected = value;
    this.onSelect(value);

    // The look of a button cannot change, so there are new ones
    this.layout.removeAllChildren();
    this.buttons = this.createButtons();
    this.buttons.forEach(button => this.layout.addChild(button));
    this.selectedButton.focus();
  }

  /** The button of the chosen option. It is another one after each choice. */
  public get selectedButton(): SpriteButton {
    const index = this.options.findIndex(o => o.value === this.selected);
    return this.buttons[Math.max(0, index)];
  }

  override get width() {
    return this.layout.width;
  }

  override get height() {
    return this.layout.height;
  }
}
