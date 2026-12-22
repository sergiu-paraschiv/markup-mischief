import { SceneLoadedEvent } from '@engine';
import { Vector } from '@engine/core';
import { isPhone } from '@gui';
import { useEscapeKey } from './menu/keys';
import Menu, { type MenuItem, type MenuOptions } from './menu/Menu';
import SignScene from './SignScene';

/** One menu */
export default class MenuScene extends SignScene {
  constructor(menuItems: MenuItem[], options: MenuOptions = {}) {
    super();

    const menu = new Menu(new Vector(0, 0), menuItems, options);
    this.setSign(menu, isPhone() ? 2 : 16);

    if (options.onBack) {
      useEscapeKey(this, options.onBack);
    }

    // Listen for scene loaded event to trigger autofocus
    this.on(SceneLoadedEvent, () => {
      menu.triggerAutofocus();
    });
  }
}
