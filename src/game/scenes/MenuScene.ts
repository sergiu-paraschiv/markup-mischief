import { SceneLoadedEvent } from '@engine';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { FixedSizeLayoutFlex } from '@game/entities';
import { focusOnCenter, Rect } from '@game/screen';
import { isPhone } from '@gui';
import { useEscapeKey } from './menu/keys';
import Menu, { type MenuItem, type MenuOptions } from './menu/Menu';

/** One menu in the middle of a plain background */
export default class MenuScene extends Scene {
  private menu: Menu;

  constructor(menuItems: MenuItem[], options: MenuOptions = {}) {
    super();

    const viewport = GlobalContext.get<Vector>('viewport');
    this.menu = new Menu(new Vector(0, 0), menuItems, options);

    const mainLayout = new FixedSizeLayoutFlex(new Vector(0, 0), viewport);
    mainLayout.justifyContent = 'center';
    mainLayout.alignItems = 'center';
    mainLayout.addChild(this.menu);

    this.addChild(mainLayout);

    if (options.onBack) {
      useEscapeKey(this, options.onBack);
    }

    // Listen for scene loaded event to trigger autofocus
    this.on(SceneLoadedEvent, () => {
      this.menu.triggerAutofocus();
    });
  }

  get focus(): Rect {
    const margin = isPhone() ? 4 : 16;
    return focusOnCenter(GlobalContext.get('viewport'), this.menu, margin);
  }
}
