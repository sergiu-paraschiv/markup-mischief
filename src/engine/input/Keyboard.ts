import InputEvent from './InputEvent';
import InputDevice from './InputDevice';

export enum KeyAction {
  DOWN = 0,
  UP = 1,
}

export class KeyboardInputEvent extends InputEvent {
  constructor(
    public readonly key: string,
    public readonly action: KeyAction
  ) {
    super();
  }
}

export default class Keyboard extends InputDevice {
  private pressedKeys = new Map<string, string>();

  constructor(container: HTMLElement) {
    super();

    // Keys released while another window has the focus are never reported
    window.addEventListener('blur', this.releaseAll.bind(this));

    container.addEventListener('keydown', this.eventHandler.bind(this));
    container.addEventListener('keyup', this.eventHandler.bind(this));
  }

  private eventHandler(event: KeyboardEvent) {
    // event.preventDefault();

    const isDown = event.type === 'keydown';
    // Shift or caps lock can change the case between press and release
    const id = event.key.toLowerCase();
    if (isDown) {
      this.pressedKeys.set(id, event.key);
    } else {
      this.pressedKeys.delete(id);
    }

    this.dispatchEvent(
      new KeyboardInputEvent(event.key, isDown ? KeyAction.DOWN : KeyAction.UP)
    );
  }

  private releaseAll() {
    const keys = [...this.pressedKeys.values()];
    this.pressedKeys.clear();
    for (const key of keys) {
      this.dispatchEvent(new KeyboardInputEvent(key, KeyAction.UP));
    }
  }
}
