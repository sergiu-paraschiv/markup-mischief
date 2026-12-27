import { Query, Scene, Vector } from '@engine/core';
import { CollisionObject } from '@engine/physics';
import { Character, Tag } from '@game/entities';

/** Things that touch can be a tiny bit inside of each other */
const TOUCHING = 0.5;

/**
 * Where all tags are once they have landed. The one in the hands of the
 * character counts as let go, so that the order does not change as it falls.
 */
export function getLandedTags(scene: Scene): Map<Tag, Vector> {
  const landed = new Map<Tag, Vector>();
  const tags = Query.childrenByType(Tag, scene);
  if (tags.every(tag => tag.sleeping)) {
    tags.forEach(tag => landed.set(tag, tag.position));
    return landed;
  }

  const supports = Query.childrenByType(CollisionObject, scene)
    .filter(object => !(object instanceof Tag || object instanceof Character))
    .map(({ collider: { position, dimensions } }) => ({
      left: position.x,
      right: position.x + dimensions.x,
      top: position.y,
    }));

  // From the lowest one up, as the others can land on it
  const bottomOf = (tag: Tag) => tag.position.y + tag.height;
  for (const tag of [...tags].sort((a, b) => bottomOf(b) - bottomOf(a))) {
    const left = tag.position.x;
    const right = left + tag.width;
    const bottom = bottomOf(tag);
    let floor = Infinity;
    for (const support of supports) {
      if (
        support.left < right &&
        support.right > left &&
        support.top > bottom - TOUCHING
      ) {
        floor = Math.min(floor, support.top);
      }
    }
    const top = floor === Infinity ? tag.position.y : floor - tag.height;
    landed.set(tag, new Vector(left, top));
    supports.push({ left, right, top });
  }
  return landed;
}
