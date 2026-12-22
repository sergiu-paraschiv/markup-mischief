import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { isPhone } from '../scale';

/**
 * The smallest area to hit with a finger, in pixels of the art. Menus on phones
 * show them about 1.7 times as big or more, which makes the usual 44 pixels.
 * More would reach into the next button of a menu.
 */
const TOUCH_SIZE = 26;

/**
 * Puts a real but invisible HTML element over the picture of a control. The
 * mouse, fingers, the keyboard and screen readers all work with that element.
 */
export function coverWithElement(
  node: Node2D,
  element: HTMLElement,
  size: Vector,
  growOnPhones = false
): void {
  const isGrown = growOnPhones && isPhone();
  const grow = (length: number) =>
    isGrown ? Math.max(0, Math.ceil((TOUCH_SIZE - length) / 2)) : 0;
  const x = grow(size.width);
  const y = grow(size.height);

  Object.assign(element.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: `${size.width + 2 * x}px`,
    height: `${size.height + 2 * y}px`,
    border: 'none',
    outline: 'none',
    background: 'transparent',
    padding: '0',
    margin: '0',
    boxSizing: 'border-box',
    zIndex: '1000',
    appearance: 'none',
    webkitAppearance: 'none',
  });
  // Page elements behind a menu are cut away, but controls never are
  element.setAttribute('data-interactive', 'true');
  node.attachedDOM = element;
  node.attachedDOMOffset = new Vector(-x, -y);
}

/** Reports when a control is held down, by any means, and let go again */
export function watchPress(
  element: HTMLElement,
  onChange: (isPressed: boolean) => void
): void {
  let isPressed = false;
  const set = (pressed: boolean) => {
    if (pressed !== isPressed) {
      isPressed = pressed;
      onChange(pressed);
    }
  };
  element.addEventListener('pointerdown', () => set(true));
  element.addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Enter') {
      set(true);
    }
  });
  for (const end of [
    'pointerup',
    'pointerleave',
    'pointercancel',
    'keyup',
    'blur',
  ]) {
    element.addEventListener(end, () => set(false));
  }
}
