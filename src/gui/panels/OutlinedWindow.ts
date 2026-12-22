import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type CornerButton from '../controls/CornerButton';
import Ribbon, { type RibbonSection } from '../controls/Ribbon';
import OutlineGroup from './OutlineGroup';
import Window, { createMask, type WindowOptions } from './Window';

export interface OutlinedWindowOptions extends WindowOptions {
  /** Stands on the upper edge, instead of a title */
  logo?: Node2D;
  /** On a second board of the same wood */
  second?: {
    content: Node2D;
    /** The two boards become equally high, or equally wide if it is below */
    place: 'right' | 'below';
  };
  /** Hangs over the lower right corner, usually with ways out as buttons */
  ribbon?: RibbonSection[];
}

const OUTLINE_COLOR = '#fbf3e0';
const OUTLINE = 1;
/** How much of the logo is in front of the wood */
const LOGO_OVERLAP = 7;
/** Free space around the content */
const PADDING = new Vector(4, 5);
/** Between two boards */
const GAP = 1;
/** How far the ribbon sticks out */
const RIBBON_OUT = new Vector(3, 5);

/**
 * A window with one light line around everything, so that it stands out from any
 * background. Its size includes all that sticks out of the window.
 */
export default class OutlinedWindow extends Node2D {
  /** On its lower right corner, if there is one */
  public readonly ribbon: Ribbon | undefined;
  private readonly window: Window;
  private readonly second: Window | undefined;
  private readonly secondContent: Node2D | undefined;
  private readonly place: 'right' | 'below' | undefined;
  private readonly logo: Node2D | undefined;
  private readonly outlined: OutlineGroup;
  private readonly inside = new Node2D(PADDING);

  constructor(
    position: Vector,
    contentSize: Vector,
    { logo, second, ribbon, ...options }: OutlinedWindowOptions = {}
  ) {
    super(position);
    this.logo = logo;
    this.window = Window.around(new Vector(), contentSize, options);
    this.window.content.addChild(this.inside);
    this.place = second?.place;
    this.secondContent = second?.content;
    if (second) {
      const { style } = options;
      this.second = Window.around(new Vector(), second.content.size, { style });
      this.second.content.addChild(second.content);
    }
    if (ribbon) {
      this.ribbon = new Ribbon(new Vector(), ribbon, { start: 'torn' });
      this.ribbon.attachedDOM = createMask();
    }
    this.outlined = new OutlineGroup(
      new Vector(),
      new Vector(1, 1),
      [this.window, this.second, logo, this.ribbon].filter(
        (part): part is Window | Node2D | Ribbon => part !== undefined
      ),
      OUTLINE_COLOR
    );
    this.addChild(this.outlined);
    this.setContentSize(contentSize);
  }

  public setContentSize(size: Vector): void {
    const { window, logo, ribbon } = this;
    window.setContentSize(size.add(PADDING.mul(2)));
    const boards = this.arrangeSecond(size);

    const left = Math.max(
      window.overhang.x,
      Math.ceil(((logo?.width ?? 0) - window.width) / 2)
    );
    const right = Math.max(left, ribbon ? RIBBON_OUT.x : 0);
    const top = logo ? logo.height - LOGO_OVERLAP : window.overhang.top;
    const bottom = ribbon ? RIBBON_OUT.y : 0;
    const start = new Vector(left + OUTLINE, top + OUTLINE);
    window.position = start;
    if (this.second) {
      this.second.position = start.add(
        this.place === 'right'
          ? new Vector(window.width + GAP, 0)
          : new Vector(0, window.height + GAP)
      );
    }
    if (logo) {
      logo.position = new Vector(
        left + OUTLINE + Math.floor((window.width - logo.width) / 2),
        OUTLINE
      );
    }
    if (ribbon) {
      ribbon.position = start.add(boards).add(RIBBON_OUT).sub(ribbon.size);
    }
    this.outlined.setSize(
      boards.add(
        new Vector(left + right + 2 * OUTLINE, top + bottom + 2 * OUTLINE)
      )
    );
  }

  /**
   * Makes both boards fit together
   * @returns How big they are
   */
  private arrangeSecond(size: Vector): Vector {
    const { window, second, secondContent } = this;
    this.inside.position = PADDING;
    if (!second || !secondContent) {
      return window.size;
    }
    second.setContentSize(secondContent.size.add(PADDING.mul(2)));

    const isBelow = this.place === 'below';
    const grow = (board: Window, content: Node2D, contentSize: Vector) => {
      board.setSize(
        isBelow
          ? new Vector(Math.max(window.width, second.width), board.height)
          : new Vector(board.width, Math.max(window.height, second.height))
      );
      const free = board.content.size.sub(contentSize);
      content.position = new Vector(
        Math.floor(free.x / 2),
        Math.floor(free.y / 2)
      );
    };
    grow(window, this.inside, size);
    grow(second, secondContent, secondContent.size);
    return isBelow
      ? new Vector(window.width, window.height + GAP + second.height)
      : new Vector(window.width + GAP + second.width, window.height);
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
