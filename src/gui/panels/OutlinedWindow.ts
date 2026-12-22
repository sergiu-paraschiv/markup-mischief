import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type CornerButton from '../controls/CornerButton';
import OutlineGroup from './OutlineGroup';
import Window, { type WindowOptions } from './Window';

export interface OutlinedWindowOptions extends WindowOptions {
  /** Stands on the upper edge, instead of a title */
  logo?: Node2D;
}

const OUTLINE_COLOR = '#fbf3e0';
const OUTLINE = 1;
/** How much of the logo is in front of the wood */
const LOGO_OVERLAP = 7;
/** Free space around the content */
const PADDING = new Vector(4, 5);

/**
 * A window with one light line around everything, so that it stands out from any
 * background. Its size includes all that sticks out of the window.
 */
export default class OutlinedWindow extends Node2D {
  private readonly window: Window;
  private readonly logo: Node2D | undefined;
  private readonly outlined: OutlineGroup;
  private readonly inside = new Node2D(PADDING);

  constructor(
    position: Vector,
    contentSize: Vector,
    { logo, ...options }: OutlinedWindowOptions = {}
  ) {
    super(position);
    this.logo = logo;
    this.window = Window.around(new Vector(), contentSize, options);
    this.window.content.addChild(this.inside);
    this.outlined = new OutlineGroup(
      new Vector(),
      new Vector(1, 1),
      logo ? [this.window, logo] : [this.window],
      OUTLINE_COLOR
    );
    this.addChild(this.outlined);
    this.setContentSize(contentSize);
  }

  public setContentSize(size: Vector): void {
    const { window, logo } = this;
    window.setContentSize(size.add(PADDING.mul(2)));

    const left = Math.max(
      window.overhang.x,
      Math.ceil(((logo?.width ?? 0) - window.width) / 2)
    );
    const top = logo ? logo.height - LOGO_OVERLAP : window.overhang.top;
    window.position = new Vector(left + OUTLINE, top + OUTLINE);
    if (logo) {
      logo.position = new Vector(
        left + OUTLINE + Math.floor((window.width - logo.width) / 2),
        OUTLINE
      );
    }
    this.outlined.setSize(
      window.size.add(new Vector(2 * (left + OUTLINE), top + 2 * OUTLINE))
    );
  }

  /** Things in here are placed from the corner of the content */
  public get content(): Node2D {
    return this.inside;
  }

  public get backButton(): CornerButton | undefined {
    return this.window.backButton;
  }

  override get width(): number {
    return this.outlined.width;
  }

  override get height(): number {
    return this.outlined.height;
  }
}
