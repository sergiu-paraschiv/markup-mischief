import { EventEmitter, Vector, ElementAttachedEvent } from '@engine/core';
import { Node2D } from '@engine/elements';
import Mouse, {
  MouseInputEvent,
  MouseMoveEvent,
  MouseButtonAction,
} from './Mouse';
import {
  MouseEnterEvent,
  MouseLeaveEvent,
  MouseClickEvent,
} from './MouseInteractionEvent';

export default class MouseInteractionManager extends EventEmitter {
  private isHovered = false;
  private isPressed = false;
  private hasCheckedInitialPosition = false;

  constructor(private readonly _target: Node2D) {
    super();
    this.setupListeners();
  }

  get target(): Node2D {
    return this._target;
  }

  private setupListeners(): void {
    // Listen for when the element is added to the tree
    this.target.on(ElementAttachedEvent, this.handleElementAdded);

    // Input events are broadcast to every element
    this.target.on(MouseMoveEvent, this.handleMouseMove);
    this.target.on(MouseInputEvent, this.handleMouseInput);
  }

  private handleElementAdded = (): void => {
    // Check initial position once when element is added to tree
    if (!this.hasCheckedInitialPosition) {
      this.hasCheckedInitialPosition = true;
      setTimeout(() => {
        this.checkInitialPosition();
      }, 15);
    }
  };

  private checkInitialPosition(): void {
    // Check if mouse is already over the target when initialized
    const lastPosition = Mouse.getLastPosition();
    if (lastPosition && this.isPointInBounds(lastPosition)) {
      this.isHovered = true;
      this.handleEvent(new MouseEnterEvent(lastPosition));
    }
  }

  private handleMouseMove = (event: MouseMoveEvent): void => {
    const isIntersecting = this.isPointInBounds(event.point);

    // Handle enter/leave state changes
    if (isIntersecting && !this.isHovered) {
      this.isHovered = true;
      this.handleEvent(new MouseEnterEvent(event.point));
    } else if (!isIntersecting && this.isHovered) {
      this.isHovered = false;
      this.handleEvent(new MouseLeaveEvent(event.point));
    }
  };

  private handleMouseInput = (event: MouseInputEvent): void => {
    if (event.action === MouseButtonAction.DOWN) {
      this.isPressed = this.isPointInBounds(event.point);
      return;
    }

    // A click is a press and a release, both on the target
    const isClick = this.isPressed && this.isPointInBounds(event.point);
    this.isPressed = false;
    if (isClick) {
      this.handleEvent(new MouseClickEvent(event.button, event.point));
    }
  };

  private isPointInBounds(point: Vector): boolean {
    if (!this.target.isVisible) {
      return false;
    }

    const pos = this.target.position;
    const width = this.target.width * this.target.globalScale;
    const height = this.target.height * this.target.globalScale;

    return (
      point.x >= pos.x &&
      point.x <= pos.x + width &&
      point.y >= pos.y &&
      point.y <= pos.y + height
    );
  }

  public destroy(): void {
    this.target.off(ElementAttachedEvent, this.handleElementAdded);
    this.target.off(MouseMoveEvent, this.handleMouseMove);
    this.target.off(MouseInputEvent, this.handleMouseInput);
  }
}
