import { Element, Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import type { ClipRegion } from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { AnyContext2D } from '@engine/utils';
import { createTexture } from './sheets';

/** Draws the sprites below an element, as far as they are visible */
function paint(context: AnyContext2D, element: Element, x: number, y: number) {
  if (element.isHidden) {
    return;
  }
  if (element instanceof Node2D) {
    x += element.ownPosition.x;
    y += element.ownPosition.y;
  }
  if (
    element instanceof Sprite &&
    element.width > 0 &&
    element.fillColor !== 'transparent'
  ) {
    const { texture, width, height, scale } = element;
    const clip = element.clipRegion as ClipRegion | undefined;
    context.save();
    if (clip) {
      context.beginPath();
      context.rect(
        x + clip.x * scale.x,
        y + clip.y * scale.y,
        clip.width * scale.x,
        clip.height * scale.y
      );
      context.clip();
    }
    context.drawImage(
      texture.data,
      Math.floor(x),
      Math.floor(y),
      width,
      height
    );
    context.restore();
  }
  for (const child of element.children) {
    paint(context, child, x, y);
  }
}

/**
 * The shape of some elements in one colour, and a pixel bigger on each side.
 * Behind the elements it is an outline. It starts at -1, -1.
 */
export function createSilhouette(
  elements: Node2D[],
  width: number,
  height: number,
  color = '#ffffff'
): Texture {
  const shape = createTexture(width, height, context =>
    elements.forEach(element => paint(context, element, 0, 0))
  );
  return createTexture(width + 2, height + 2, context => {
    // Not diagonally, which keeps the corners as round as in the art
    for (const [x, y] of [
      [0, 1],
      [2, 1],
      [1, 0],
      [1, 2],
      [1, 1],
    ]) {
      context.drawImage(shape.data, x, y);
    }
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, width + 2, height + 2);
  });
}

const OUTLINE_THICKNESS = new Vector(1, 1);

/** An outline around one element, to be coloured when it is needed */
export function createOutline(
  element: Node2D,
  width: number,
  height: number
): Sprite {
  const outline = new Sprite(createSilhouette([element], width, height));
  outline.position = element.ownPosition.sub(OUTLINE_THICKNESS);
  outline.fillColor = 'transparent';
  return outline;
}
