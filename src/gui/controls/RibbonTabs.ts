import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type SpriteButton from './SpriteButton';
import Ribbon from './Ribbon';

export interface Tab<T> {
  value: T;
  /** On the ribbon, in capitals */
  label: string;
  /** What screen readers say, if that is not enough */
  description?: string;
}

/** Two parts of a ribbon. The chosen one is in front of the other. */
export default class RibbonTabs<T> extends Node2D {
  private ribbon: Ribbon;

  constructor(
    position: Vector,
    private readonly tabs: readonly [Tab<T>, Tab<T>],
    private chosen: T,
    private readonly onSelect: (value: T) => void,
    /** Off in a level, where the keys are for the character */
    private readonly keepsFocus = true
  ) {
    super(position);
    this.ribbon = this.createRibbon();
    this.addChild(this.ribbon);
  }

  private get chosenIndex(): 0 | 1 {
    return this.tabs[1].value === this.chosen ? 1 : 0;
  }

  private createRibbon(): Ribbon {
    const { chosenIndex } = this;
    const ribbon = new Ribbon(
      new Vector(),
      this.tabs.map(({ value, label, description }, i) => ({
        text: label.toUpperCase(),
        label: description ?? label,
        // The one in front is higher
        step: chosenIndex === 0 ? 'down' : 'up',
        isInFront: chosenIndex === 1,
        isShaded: i !== chosenIndex,
        onClick: () => this.select(value),
      })),
      { start: 'cut', end: 'cut' }
    );
    this.tabs.forEach((_, i) =>
      ribbon
        .getButton(i)!
        .getButtonElement()
        .setAttribute('aria-pressed', `${i === chosenIndex}`)
    );
    return ribbon;
  }

  private select(value: T): void {
    this.selected = value;
    if (this.keepsFocus) {
      this.selectedButton.focus();
    }
    this.onSelect(value);
  }

  public get selected(): T {
    return this.chosen;
  }

  /** Does not call `onSelect`, which is only for what the player does */
  public set selected(value: T) {
    if (value === this.chosen) return;
    this.chosen = value;
    this.removeChild(this.ribbon);
    this.ribbon = this.createRibbon();
    this.addChild(this.ribbon);
  }

  /** The button of the chosen tab. It is another one after each choice. */
  public get selectedButton(): SpriteButton {
    return this.ribbon.getButton(this.chosenIndex)!;
  }

  override get width(): number {
    return this.ribbon.width;
  }

  override get height(): number {
    return this.ribbon.height;
  }
}
