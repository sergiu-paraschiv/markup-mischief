import type { Node2D } from '@engine/elements';

export type State = 'normal' | 'hover' | 'focus' | 'pressed' | 'disabled';
export const STATES: State[] = [
  'normal',
  'hover',
  'focus',
  'pressed',
  'disabled',
];

const EVENTS: Partial<Record<State, () => Event>> = {
  hover: () => new MouseEvent('mouseenter'),
  focus: () => new FocusEvent('focus'),
  pressed: () => new Event('pointerdown'),
};

/**
 * Keeps a control in a state, to look at it. It tells the control the same as
 * the browser would, and then takes it away from the mouse and the keyboard.
 */
export function freeze<T extends Node2D>(control: T, state: State): T {
  const dom = control.attachedDOM;
  const element = dom?.querySelector('input') ?? dom;
  if (!element) {
    return control;
  }
  if (state === 'disabled') {
    (control as unknown as { setDisabled(is: boolean): void }).setDisabled(
      true
    );
  }
  if (state === 'pressed') {
    element.dispatchEvent(new MouseEvent('mouseenter'));
  }
  const event = EVENTS[state]?.();
  if (event) {
    element.dispatchEvent(event);
  }
  element.style.pointerEvents = 'none';
  element.tabIndex = -1;
  element.setAttribute('aria-hidden', 'true');
  return control;
}
