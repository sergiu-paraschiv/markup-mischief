import { Vector, Event } from '@engine/core';
import { KeyboardInputEvent, InputState, KeyAction } from '@engine/input';
import { DynamicBody, PhysicsTickEvent } from '@engine/physics';
import AfterPhysicsTickEvent from 'engine/physics/AfterPhysicsTickEvent';

export enum CharacterInput {
  UP = 0,
  LEFT = 1,
  RIGHT = 2,
  DROP = 3,
  GRAB = 4,
}

/** Keys in lower case, so that Shift and caps lock make no difference */
const CONTROLS: [CharacterInput, string[]][] = [
  [CharacterInput.UP, ['arrowup', 'w']],
  [CharacterInput.DROP, ['arrowdown', 's']],
  [CharacterInput.LEFT, ['arrowleft', 'a']],
  [CharacterInput.RIGHT, ['arrowright', 'd']],
  [CharacterInput.GRAB, [' ']],
];

export class CharacterDropEvent extends Event {
  constructor(public readonly start: boolean) {
    super();
  }
}

export class CharacterGrabEvent extends Event {}

export default class CharacterController extends DynamicBody {
  protected input: InputState;
  private _enabled = true;
  private _dropping = false;

  constructor(initialPosition: Vector) {
    super(initialPosition);

    // this.setMaxVelocity(new Vector(96, 0));

    this.input = new InputState(this);
    for (const [input, keys] of CONTROLS) {
      for (const key of keys) {
        this.input.setOn(input).when({
          type: KeyboardInputEvent,
          condition: event =>
            event.action === KeyAction.DOWN && event.key.toLowerCase() === key,
        });
        this.input.setOff(input).when({
          type: KeyboardInputEvent,
          condition: event =>
            event.action === KeyAction.UP && event.key.toLowerCase() === key,
        });
      }
    }

    let jumping = false;
    let grabHeld = false;
    this.input.onChange(newState => {
      // Holding the key must not grab again whenever another key changes
      const grabPressed = !!newState.get(CharacterInput.GRAB) && !grabHeld;
      grabHeld = !!newState.get(CharacterInput.GRAB);

      if (!this._enabled) return;

      if (newState.get(CharacterInput.UP) && this.isGrounded()) {
        jumping = true;
      }

      if (newState.get(CharacterInput.DROP) && this.isGrounded()) {
        this._dropping = true;
        this.dispatchEvent(new CharacterDropEvent(true));
      } else if (this._dropping) {
        this._dropping = false;
        this.dispatchEvent(new CharacterDropEvent(false));
      }

      if (grabPressed && this.isGrounded()) {
        this.dispatchEvent(new CharacterGrabEvent());
      }
    });

    this.on(PhysicsTickEvent, e => {
      if (!this._enabled) return;

      if (
        !(
          this.input.state.get(CharacterInput.LEFT) &&
          this.input.state.get(CharacterInput.RIGHT)
        )
      ) {
        if (this.input.state.get(CharacterInput.LEFT)) {
          this.applyImpulse(new Vector(-16, 0), e.deltaTime);
        }
        if (this.input.state.get(CharacterInput.RIGHT)) {
          this.applyImpulse(new Vector(16, 0), e.deltaTime);
        }
      }

      if (jumping) {
        jumping = false;
        this.applyImpulse(new Vector(0, -32 * 9), e.deltaTime);
      }

      if (this._dropping) {
        this.applyImpulse(new Vector(0, 3), e.deltaTime);
      }
    });

    this.on(AfterPhysicsTickEvent, e => {
      this.switchStance(e.currentTime);
    });
  }

  get enabled(): boolean {
    return this._enabled;
  }

  set enabled(value: boolean) {
    this._enabled = value;
  }

  get isDropping(): boolean {
    return this._dropping;
  }

  protected switchStance(currentTime: number) {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    currentTime;
  }
}
