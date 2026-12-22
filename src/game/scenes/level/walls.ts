import type { Vector } from '@engine/core';
import { StaticBody } from '@engine/physics';
import { Wall } from '@game/entities';

/** A solid wall that nothing passes. The picture of it is in the scenery. */
export function makeEdgeWall(position: Vector, size: Vector): StaticBody {
  const body = new StaticBody(position);
  body.addChild(new Wall(position, size));
  body.setColliderDimensions(size);

  return body;
}
