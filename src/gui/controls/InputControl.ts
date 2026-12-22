import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { coverWithElement, watchPress } from './overlay';

export interface InputControlOptions {
  /** What screen readers say */
  label: string;
  isDisabled?: boolean;
}

/**
 * A control that is an HTML input underneath: that decides what the mouse,
 * fingers and keys do, and this shows it.
 */
export default abstract class InputControl extends Node2D {
  protected readonly input = document.createElement('input');
  protected isHovered = false;
  protected isFocused = false;
  protected isPressed = false;

  constructor(
    position: Vector,
    type: 'checkbox' | 'radio' | 'range',
    { label, isDisabled = false }: InputControlOptions
  ) {
    super(position);
    const { input } = this;
    input.type = type;
    input.setAttribute('aria-label', label);
    input.disabled = isDisabled;
    input.style.opacity = '0';
    input.style.cursor = isDisabled ? 'not-allowed' : 'pointer';

    const listen = (event: string, change: () => void) =>
      input.addEventListener(event, () => {
        change();
        this.updateLook();
      });
    listen('mouseenter', () => (this.isHovered = true));
    listen('mouseleave', () => (this.isHovered = false));
    listen('focus', () => (this.isFocused = true));
    listen('blur', () => (this.isFocused = false));
    watchPress(input, isPressed => {
      this.isPressed = isPressed;
      this.updateLook();
    });
  }

  /** Must be called once the size is known */
  protected coverWithInput(size: Vector): void {
    coverWithElement(this, this.input, size, true);
    this.updateLook();
  }

  /** Shows the state of the input */
  protected abstract updateLook(): void;

  public get isDisabled(): boolean {
    return this.input.disabled;
  }

  public setDisabled(isDisabled: boolean): void {
    this.input.disabled = isDisabled;
    this.input.style.cursor = isDisabled ? 'not-allowed' : 'pointer';
    this.updateLook();
  }

  protected get isActive(): boolean {
    return (
      !this.isDisabled && (this.isHovered || this.isFocused || this.isPressed)
    );
  }

  /** Waits until the element is on the page, like SpriteButton */
  public focus(): void {
    setTimeout(() => this.input.focus(), 100);
  }

  /** To put it into a form, or for a test */
  public getInputElement(): HTMLInputElement {
    return this.input;
  }
}
