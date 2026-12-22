import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { TOUCH_KEYS, type TouchButtonPlace } from '@game/screen';

const LABELS: Record<string, { icon: string; name: string }> = {
  [TOUCH_KEYS.left]: { icon: '←', name: 'Move left' },
  [TOUCH_KEYS.right]: { icon: '→', name: 'Move right' },
  [TOUCH_KEYS.up]: { icon: '↑', name: 'Jump' },
  [TOUCH_KEYS.down]: { icon: '↓', name: 'Drop down' },
  [TOUCH_KEYS.grab]: { icon: 'GRAB', name: 'Grab or release' },
};

/**
 * On-screen buttons for devices without a keyboard. fitScreen() decides where
 * they go, so that they never cover the board.
 */
@Component({
  selector: 'app-touch-controls',
  standalone: true,
  template: `
    @for (button of buttons; track button.key) {
      <button
        type="button"
        class="touch-btn"
        tabindex="-1"
        [class.word]="labels[button.key].icon.length > 1"
        [class.pressed]="pressed.has(button.key)"
        [attr.aria-label]="labels[button.key].name"
        [style.left.px]="button.x"
        [style.top.px]="button.y"
        [style.width.px]="button.width"
        [style.height.px]="button.height"
        (pointerdown)="press(button.key)"
        (pointerup)="release(button.key)"
        (pointercancel)="release(button.key)"
        (lostpointercapture)="release(button.key)"
        (pointerleave)="release(button.key)"
        (mousedown)="$event.preventDefault()"
        (contextmenu)="$event.preventDefault()">
        {{ labels[button.key].icon }}
      </button>
    }
    @if (showTurnHint) {
      <p class="hint">Turn your device sideways for a bigger board</p>
    }
  `,
  styles: [
    `
      .touch-btn {
        position: fixed;
        z-index: 2000;
        padding: 0;
        box-sizing: border-box;
        font: bold 24px sans-serif;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.6);
        color: white;
        cursor: pointer;
        -webkit-user-select: none;
        user-select: none;
        -webkit-touch-callout: none;
        -webkit-tap-highlight-color: transparent;
        touch-action: none;
      }

      .touch-btn.word {
        font-size: 14px;
      }

      .touch-btn.pressed {
        background: rgba(100, 150, 255, 0.8);
      }

      .hint {
        position: fixed;
        top: 16px;
        left: 16px;
        right: 16px;
        margin: 0;
        text-align: center;
        font: 16px sans-serif;
        color: white;
        pointer-events: none;
      }
    `,
  ],
})
export class TouchControlsComponent {
  protected readonly labels = LABELS;
  protected readonly pressed = new Set<string>();
  protected buttons: TouchButtonPlace[] = [];
  protected showTurnHint = false;

  private onKey?: (key: string, pressed: boolean) => void;
  private readonly changeDetector = inject(ChangeDetectorRef);

  /** Called whenever a button is pressed or released */
  setCallback(callback: (key: string, pressed: boolean) => void): void {
    this.onKey = callback;
  }

  /** Shows exactly these buttons, so none if the list is empty */
  show(buttons: TouchButtonPlace[], showTurnHint: boolean): void {
    if (buttons.length === 0) {
      // A button that disappears never tells that it was released
      this.pressed.forEach(key => this.release(key));
    }
    this.buttons = buttons;
    this.showTurnHint = showTurnHint;
    this.changeDetector.markForCheck();
  }

  protected press(key: string): void {
    this.pressed.add(key);
    this.onKey?.(key, true);
  }

  protected release(key: string): void {
    if (this.pressed.delete(key)) {
      this.onKey?.(key, false);
    }
  }
}
