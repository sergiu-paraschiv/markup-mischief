import { Query, Scene, Vector } from '@engine/core';
import { StaticBody } from '@engine/physics';
import { Character, Platform, Pointing, Tag } from '@game/entities';

/** Between a held tag and one that lies below it */
const LIFT_GAP = 2;

/**
 * Manages player-tag interaction mechanics (grabbing, dropping, ghost rendering)
 */
export class PlayerTagInteraction {
  private scene: Scene;
  private player: Character;
  private grabbedTag?: Tag;
  private highlightedTag?: Tag;
  private isOnTag = false;

  constructor(scene: Scene, player: Character) {
    this.scene = scene;
    this.player = player;
  }

  /**
   * Changes the active player (used when switching characters in CSS mode)
   */
  setPlayer(player: Character): void {
    // Release any currently grabbed tag when switching players
    this.releaseTag();
    this.player = player;
  }

  /** @returns Whether there was a tag to let go or to pick up */
  handleGrab(): boolean {
    const wasHolding = this.grabbedTag !== undefined;
    if (wasHolding) {
      this.releaseTag();
    } else {
      // Try to grab the closest tag among all intersecting tags
      const closestTag = this.findClosestIntersectingTag();
      if (closestTag) {
        this.grabbedTag = closestTag;
        this.isOnTag = false;
      }
    }

    // Wake up all tags to ensure physics updates
    Query.childrenByType(Tag, this.scene).forEach(tag => tag.wakeUp());
    return wasHolding || this.grabbedTag !== undefined;
  }

  /**
   * Finds the closest tag to the player's center among all intersecting tags
   */
  private findClosestIntersectingTag(): Tag | undefined {
    // Check for future intersection (one frame ahead)
    const intersectingTags = this.player.checkAllFutureIntersections(
      new Vector(0, 1),
      collider => collider instanceof Tag
    ) as Tag[];

    if (intersectingTags.length === 0) {
      return undefined;
    }

    if (intersectingTags.length === 1) {
      return intersectingTags[0];
    }

    // Find the tag closest to the player's center
    const playerCenter = this.player.position
      .add(this.player.colliderOffset)
      .add(
        new Vector(
          this.player.collider.dimensions.width / 2,
          this.player.collider.dimensions.height / 2
        )
      );

    let closestTag = intersectingTags[0];
    let closestDistance = this.getTagCenterDistance(
      intersectingTags[0],
      playerCenter
    );

    for (let i = 1; i < intersectingTags.length; i++) {
      const tag = intersectingTags[i];
      const distance = this.getTagCenterDistance(tag, playerCenter);

      if (distance < closestDistance) {
        closestDistance = distance;
        closestTag = tag;
      }
    }

    return closestTag;
  }

  /**
   * Calculates the distance from a tag's center to a point
   */
  private getTagCenterDistance(tag: Tag, point: Vector): number {
    const tagCenter = tag.position.add(
      new Vector(tag.width / 2, tag.height / 2)
    );
    return tagCenter.sub(point).length();
  }

  /**
   * Updates grabbed tag position and ghost rendering
   * Should be called every frame
   */
  update(hasWon: boolean): void {
    if (this.grabbedTag && !hasWon) {
      const { height } = this.player.collider.dimensions;
      const top = height - this.lift - this.grabbedTag.height;
      // Else it would fall faster and faster in the hands of the character
      this.grabbedTag.stop();
      // Update grabbed tag position to follow player
      this.grabbedTag.position = this.player.position
        .add(this.player.colliderOffset)
        .add(new Vector(this.player.collider.dimensions.width / 2, 0))
        .sub(new Vector(this.grabbedTag.width / 2, 0))
        .add(new Vector(this.player.pointing === Pointing.LEFT ? -6 : 6, top));
      this.keepBelowCeiling(this.grabbedTag);
    }

    this.player.updateGhostPosition();
    this.updateGhostVisibility();
    this.updateHighlight();
  }

  /**
   * How far the held tag is above the feet. It has to land on top of a tag that
   * lies on the same floor, but not on the next platform.
   */
  private get lift(): number {
    const oneDown = this.player.checkHit(new Vector(0, 1), 1000).y;
    // In the air it stays as it was
    if (oneDown) {
      const { collisionObject } = oneDown;
      this.isOnTag =
        collisionObject instanceof Tag && collisionObject !== this.grabbedTag;
    }
    // On a tag, the feet are high enough already
    return LIFT_GAP + (this.isOnTag ? 0 : this.grabbedTag!.height);
  }

  /** A held tag is higher than the head, which alone would stop at a ceiling */
  private keepBelowCeiling(tag: Tag): void {
    const { x, y } = tag.position;
    const head = this.player.collider.position.y;
    let highest = y;
    for (const body of Query.childrenByType(StaticBody, this.scene)) {
      if (body instanceof Platform) continue;
      const { position, dimensions } = body.collider;
      const bottom = position.y + dimensions.y;
      if (
        bottom <= head + 1 &&
        position.x < x + tag.width &&
        position.x + dimensions.x > x
      ) {
        highest = Math.max(highest, bottom);
      }
    }
    tag.position = new Vector(x, highest);
  }

  /**
   * Updates the highlight on the tag that would be picked up when pressing space
   */
  private updateHighlight(): void {
    // Clear previous highlight
    if (this.highlightedTag) {
      this.highlightedTag.setHighlight(false);
      this.highlightedTag = undefined;
    }

    // Don't highlight if already holding a tag
    if (this.grabbedTag) {
      return;
    }

    // Find the closest intersecting tag that would be picked up
    const closestTag = this.findClosestIntersectingTag();

    if (closestTag) {
      this.highlightedTag = closestTag;
      this.highlightedTag.setHighlight(true);
    }
  }

  /**
   * Updates the ghost (outline) visibility based on tag overlap
   */
  private updateGhostVisibility(): void {
    const overlappingTags = this.player.checkAllCurrentIntersections(
      collider => collider instanceof Tag
    );

    if (overlappingTags.length > 0) {
      this.player.ghostGraphics.clipRegion = overlappingTags.map(tag => {
        const tagBox = tag.collider;

        return {
          item: tag,
          position: new Vector(tagBox.position.x, tagBox.position.y),
        };
      });
      this.player.ghostGraphics.isVisible = true;
    } else {
      this.player.ghostGraphics.clipRegion = undefined;
      this.player.ghostGraphics.isVisible = false;
    }
  }

  /** Whether there is a tag to pick up right now */
  get isAtTag(): boolean {
    return this.highlightedTag !== undefined;
  }

  getGrabbedTag(): Tag | undefined {
    return this.grabbedTag;
  }

  releaseTag(): void {
    this.grabbedTag = undefined;
  }
}
