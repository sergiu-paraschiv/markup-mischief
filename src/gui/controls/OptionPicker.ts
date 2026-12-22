import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { FixedSizeLayoutFlex } from '../layout/LayoutFlex';
import Text from '../text/Text';
import Button from './Button';

export interface Option<T> {
  value: T;
  label: string;
}

const GAP = 8;

/** A row of buttons of which one is chosen */
export default class OptionPicker<T> extends Node2D {
  private readonly layout: FixedSizeLayoutFlex;

  constructor(
    private readonly options: Option<T>[],
    private selected: T,
    private readonly onSelect: (value: T) => void
  ) {
    super();

    const buttons = this.createButtons();
    const width = buttons.reduce((sum, button) => sum + button.width, 0);
    this.layout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      new Vector(width + GAP * (buttons.length - 1), buttons[0].height)
    );
    this.layout.justifyContent = 'center';
    this.layout.alignItems = 'center';
    this.layout.gap = GAP;
    buttons.forEach(button => this.layout.addChild(button));
    this.addChild(this.layout);
  }

  private createButtons(): Button[] {
    return this.options.map(({ value, label }) => {
      const isSelected = value === this.selected;
      const button = new Button(
        new Vector(0, 0),
        new Text(label),
        isSelected ? 'primary' : 'secondary'
      );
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
    const buttons = this.createButtons();
    buttons.forEach(button => this.layout.addChild(button));
    buttons[this.options.findIndex(o => o.value === value)].focus();
  }

  override get width() {
    return this.layout.width;
  }

  override get height() {
    return this.layout.height;
  }
}
