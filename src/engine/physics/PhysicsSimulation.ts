import {
  Element,
  Query,
  Scene,
  Vector,
  WorkLoop,
  ElementAddedEvent,
} from '@engine/core';
import PhysicsTickEvent from './PhysicsTickEvent';
import CollisionObject from './CollisionObject';
import AfterPhysicsTickEvent from './AfterPhysicsTickEvent';
import DynamicBody from './DynamicBody';

export interface DebugLine {
  from: Vector;
  to: Vector;
  color: string;
}

interface Collider {
  position: Vector;
  dimensions: Vector;
}

interface Collision {
  collisionObject: CollisionObject;
  /** Direction of the movement: 1 or -1 */
  normal: number;
  /** How far the object can move until it touches */
  distance: number;
}

const STEP_MS = 1000 / 60;
/** After a longer hiccup the game slows down instead of jumping ahead */
const MAX_STEPS_PER_FRAME = 5;

export type ColliderCheckFn = (collider: CollisionObject) => boolean;

export default class PhysicsSimulation {
  private viewport?: Vector;
  private rootElement?: Element;
  private readonly workLoop: WorkLoop;
  private lastCollisionObjects: {
    x: { position: Vector; dimensions: Vector }[];
    y: { position: Vector; dimensions: Vector }[];
  } = { x: [], y: [] };
  private wakeUpInterval = 250; // Check sleeping objects every 250ms
  private timeSinceLastWakeUp = 0;
  private unsimulatedTime = 0;
  private lastColliders = new Map<CollisionObject, Collider>();
  public pause = true;

  constructor(public readonly gravity = new Vector(0, 1024)) {
    this.workLoop = new WorkLoop(this.step.bind(this));
  }

  setViewport(viewport: Vector): void {
    this.viewport = viewport;
  }

  setRootElement(element: Element): void {
    this.rootElement?.off(ElementAddedEvent, this.onElementAdded);
    this.rootElement = element;
    this.unsimulatedTime = 0;
    this.lastColliders = new Map();

    this.attach(element);
    element.on(ElementAddedEvent, this.onElementAdded);
  }

  private onElementAdded = (event: ElementAddedEvent) => {
    if (event.target) {
      this.attach(event.target);
    }
  };

  private attach(element: Element) {
    if (element instanceof CollisionObject) {
      element.attachToSimulation(this);
    }
    for (const co of Query.childrenByType(CollisionObject, element)) {
      co.attachToSimulation(this);
    }
  }

  start(maxFps: number): void {
    this.workLoop.start(maxFps);
  }

  getDebugInformation() {
    const lines: DebugLine[] = [];

    function drawBox(position: Vector, dimensions: Vector, color: string) {
      const topLeft = position;
      const bottomRight = position.add(dimensions);

      topLeft.x = Math.floor(topLeft.x);
      topLeft.y = Math.floor(topLeft.y);
      bottomRight.x = Math.floor(bottomRight.x);
      bottomRight.y = Math.floor(bottomRight.y);

      lines.push({
        from: topLeft,
        to: new Vector(bottomRight.x, topLeft.y),
        color,
      });
      lines.push({
        from: new Vector(bottomRight.x, topLeft.y),
        to: bottomRight,
        color,
      });
      lines.push({
        from: bottomRight,
        to: new Vector(topLeft.x, bottomRight.y),
        color,
      });
      lines.push({
        from: new Vector(topLeft.x, bottomRight.y),
        to: topLeft,
        color,
      });
    }

    if (this.rootElement) {
      for (const collisionObject of Query.childrenByType(
        CollisionObject,
        this.rootElement
      )) {
        drawBox(
          collisionObject.collider.position,
          collisionObject.collider.dimensions,
          collisionObject instanceof DynamicBody && collisionObject.sleeping
            ? `rgba(199, 194, 198, 0.5)`
            : `rgba(205, 93, 215, 0.5)`
        );
      }

      if (this.lastCollisionObjects.x.length === 2) {
        drawBox(
          this.lastCollisionObjects.x[0].position,
          this.lastCollisionObjects.x[0].dimensions,
          `rgba(3, 32, 252, 0.5)`
        );

        drawBox(
          this.lastCollisionObjects.x[1].position,
          this.lastCollisionObjects.x[1].dimensions,
          `rgba(49, 252, 3, 0.5)`
        );
      }

      if (this.lastCollisionObjects.y.length === 2) {
        drawBox(
          this.lastCollisionObjects.y[0].position,
          this.lastCollisionObjects.y[0].dimensions,
          `rgba(3, 32, 252, 0.5)`
        );

        drawBox(
          this.lastCollisionObjects.y[1].position,
          this.lastCollisionObjects.y[1].dimensions,
          `rgba(252, 3, 65, 0.5)`
        );
      }
    }

    return lines;
  }

  checkFutureIntersection(
    position: Vector,
    velocity: Vector,
    colliderDimensions: Vector,
    collisionObject: CollisionObject
  ) {
    if (!this.rootElement) {
      return false;
    }

    const futurePosition = position.add(velocity);
    const r1Left = futurePosition.x;
    const r1Top = futurePosition.y;
    const r1Right = futurePosition.x + colliderDimensions.x;
    const r1Bottom = futurePosition.y + colliderDimensions.y;

    const r2Left = collisionObject.collider.position.x;
    const r2Top = collisionObject.collider.position.y;
    const r2Right =
      collisionObject.collider.position.x +
      collisionObject.collider.dimensions.x;
    const r2Bottom =
      collisionObject.collider.position.y +
      collisionObject.collider.dimensions.y;

    const intersection =
      Math.max(r1Left, r2Left) < Math.min(r1Right, r2Right) &&
      Math.max(r1Top, r2Top) < Math.min(r1Bottom, r2Bottom);

    if (intersection) {
      return collisionObject;
    }

    return undefined;
  }

  checkFutureCollisionX(
    checkedObject: CollisionObject,
    velocity: Vector,
    colliderCheckFn?: ColliderCheckFn,
    disableOtherColliderChecks?: boolean
  ) {
    return this.checkFutureCollision(
      'x',
      checkedObject,
      velocity,
      disableOtherColliderChecks ? undefined : colliderCheckFn
    );
  }

  checkFutureCollisionY(
    checkedObject: CollisionObject,
    velocity: Vector,
    colliderCheckFn?: ColliderCheckFn,
    disableOtherColliderChecks?: boolean
  ) {
    return this.checkFutureCollision(
      'y',
      checkedObject,
      velocity,
      disableOtherColliderChecks ? undefined : colliderCheckFn
    );
  }

  /** Finds the nearest object in the way along one axis */
  private checkFutureCollision(
    axis: 'x' | 'y',
    checkedObject: CollisionObject,
    velocity: Vector,
    colliderCheckFn?: ColliderCheckFn
  ): Collision | undefined {
    this.lastCollisionObjects[axis] = [];

    const speed = velocity[axis];
    if (!this.rootElement || speed === 0) {
      return undefined;
    }

    const normal = speed > 0 ? 1 : -1;
    const checked = checkedObject.collider;
    const left = checked.position.x + velocity.x;
    const top = checked.position.y + velocity.y;
    const right = left + checked.dimensions.x;
    const bottom = top + checked.dimensions.y;

    let nearest: Collision | undefined;

    for (const collisionObject of Query.childrenByType(
      CollisionObject,
      this.rootElement
    )) {
      if (collisionObject === checkedObject) {
        continue;
      }

      const { position, dimensions } = collisionObject.collider;
      const otherRight = position.x + dimensions.x;
      const otherBottom = position.y + dimensions.y;
      if (
        Math.max(left, position.x) >= Math.min(right, otherRight) ||
        Math.max(top, position.y) >= Math.min(bottom, otherBottom)
      ) {
        continue;
      }

      let distance: number;
      if (axis === 'x') {
        distance =
          speed + (normal === 1 ? position.x - right : otherRight - left);
      } else {
        distance =
          speed + (normal === 1 ? position.y - bottom : otherBottom - top);
      }

      if (
        Math.abs(distance) >= Math.abs(speed) ||
        (nearest && distance * normal >= nearest.distance * normal)
      ) {
        continue;
      }

      if (
        (colliderCheckFn && !colliderCheckFn(collisionObject)) ||
        !collisionObject.filterCollision({ velocity, collider: checkedObject })
      ) {
        continue;
      }

      nearest = { collisionObject, normal, distance };
      this.lastCollisionObjects[axis] = [checked, { position, dimensions }];
    }

    return nearest;
  }

  /**
   * Physics always advances in steps of the same length, so that movement does
   * not depend on the frame rate. A frame normally takes one step.
   */
  private step(currentTime: number, deltaTime: number) {
    const isScenePaused =
      this.rootElement instanceof Scene && this.rootElement.paused;
    if (!this.rootElement || this.pause || isScenePaused) {
      this.unsimulatedTime = 0;
      return;
    }

    this.unsimulatedTime += deltaTime;
    let steps = Math.round(this.unsimulatedTime / STEP_MS);
    if (steps > MAX_STEPS_PER_FRAME) {
      // Too far behind to catch up: go on from here
      steps = MAX_STEPS_PER_FRAME;
      this.unsimulatedTime = 0;
    } else {
      this.unsimulatedTime -= steps * STEP_MS;
    }

    for (let i = steps - 1; i >= 0; i -= 1) {
      this.simulate(this.rootElement, currentTime - i * STEP_MS);
    }
  }

  private simulate(rootElement: Element, currentTime: number) {
    this.wakeDisturbedBodies(rootElement);

    rootElement.dispatchEvent(new PhysicsTickEvent(currentTime, STEP_MS, this));

    rootElement.dispatchEvent(
      new AfterPhysicsTickEvent(currentTime, STEP_MS, this)
    );
  }

  /**
   * Wakes sleeping bodies next to something that moved or disappeared since
   * the last step. Now and then also checks that they still stand on something,
   * in case that changed without any movement.
   */
  private wakeDisturbedBodies(rootElement: Element) {
    const colliders = new Map<CollisionObject, Collider>();
    for (const object of Query.childrenByType(CollisionObject, rootElement)) {
      colliders.set(object, object.collider);
    }

    const disturbed: Collider[] = [];
    for (const [object, before] of this.lastColliders) {
      const now = colliders.get(object);
      if (
        !now ||
        now.position.x !== before.position.x ||
        now.position.y !== before.position.y
      ) {
        disturbed.push(before);
      }
    }
    this.lastColliders = colliders;

    this.timeSinceLastWakeUp += STEP_MS;
    const checkAll = this.timeSinceLastWakeUp >= this.wakeUpInterval;
    if (checkAll) {
      this.timeSinceLastWakeUp = 0;
    }

    for (const [object, collider] of colliders) {
      if (
        object instanceof DynamicBody &&
        object.sleeping &&
        (disturbed.some(other => areTouching(collider, other)) ||
          (checkAll && !object.isGrounded()))
      ) {
        object.wakeUp();
      }
    }
  }
}

function areTouching(a: Collider, b: Collider) {
  return (
    a.position.x <= b.position.x + b.dimensions.x + 1 &&
    b.position.x <= a.position.x + a.dimensions.x + 1 &&
    a.position.y <= b.position.y + b.dimensions.y + 1 &&
    b.position.y <= a.position.y + a.dimensions.y + 1
  );
}
