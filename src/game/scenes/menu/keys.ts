import type { Element } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { KeyAction, KeyboardInputEvent } from '@engine/input';
import { ARROW_KEYS, moveFocus } from '@gui';

function onKeyDown(element: Element, handle: (key: string) => void): void {
  element.on(KeyboardInputEvent, ({ key, action }) => {
    if (action === KeyAction.DOWN) {
      handle(key);
    }
  });
}

/** Lets the arrow keys move between everything in a menu */
export function useArrowKeys(menu: Node2D, focusFirst: () => void): void {
  onKeyDown(menu, key => {
    const direction = ARROW_KEYS[key];
    if (direction && !moveFocus(menu, direction)) {
      focusFirst();
    }
  });
}

export function useEscapeKey(scene: Element, goBack: () => void): void {
  onKeyDown(scene, key => {
    if (key === 'Escape') {
      goBack();
    }
  });
}
