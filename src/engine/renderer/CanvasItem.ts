import { Element, Vector } from '@engine/core';
import type { AnyContext2D } from '@engine/utils';

export default class CanvasItem extends Element {
  public attachedDOM: HTMLElement | undefined;
  /** Where the element starts, for one that is bigger than its picture */
  public attachedDOMOffset = new Vector();

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  draw(_context: AnyContext2D) {
    // do nothing
  }
}
