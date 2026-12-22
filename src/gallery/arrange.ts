import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { getControlScale, Text } from '@gui';
import type { Example } from './Page';

const MARGIN = 10;
const GAP = 14;
const CAPTION_GAP = 5;

/** Puts examples next to each other, and into new lines when it is full */
export function arrange(examples: Example[], width: number) {
  const page = new Node2D();
  const scale = getControlScale();
  const captionHeight = new Text('X').height * scale;
  let x = MARGIN;
  let y = MARGIN;
  let lineHeight = 0;

  for (const { caption, node, isFirst } of examples) {
    const text = new Text(caption);
    text.isReadAloud = true;
    text.scale = new Vector(scale, scale);
    text.fillColor = 'rgba(51, 50, 61, 0.7)';
    const top = captionHeight + CAPTION_GAP * scale;
    const itemWidth = Math.max(node.width, caption ? text.width : 0);
    const isFull = x + itemWidth > width - MARGIN;
    if (x > MARGIN && (isFull || isFirst)) {
      x = MARGIN;
      y += lineHeight + GAP;
      lineHeight = 0;
    }
    if (caption) {
      text.position = new Vector(x, y);
      page.addChild(text);
    }
    node.position = new Vector(x, y + top);
    page.addChild(node);
    x += itemWidth + GAP;
    lineHeight = Math.max(lineHeight, top + node.height);
  }

  return { page, height: Math.ceil(y + lineHeight + MARGIN) };
}
