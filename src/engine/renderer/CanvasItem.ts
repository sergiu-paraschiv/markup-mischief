import { Element } from '@engine/core';
import type { AnyContext2D } from '@engine/utils';

export default class CanvasItem extends Element {
  public attachedDOM: HTMLElement | undefined;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  draw(_context: AnyContext2D) {
    // do nothing
  }
}
