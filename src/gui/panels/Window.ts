import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type { FrameStyle } from '../art/frames';
import CornerButton from '../controls/CornerButton';
import Ribbon from '../controls/Ribbon';
import Group from '../layout/Group';
import Panel from './Panel';

export interface WindowOptions {
  style?: 'green' | 'yellow';
  /** On a banner over the upper edge, which is 8 pixels of art higher */
  title?: string;
  /** Puts a piece of paper on the board, behind the content */
  paper?: Exclude<FrameStyle, 'green' | 'yellow'>;
  /** Shows a button in the upper right corner */
  onClose?: () => void;
  /** Shows a button in the upper left corner */
  onBack?: () => void;
}

/** How thick the wood is */
const FRAMES = {
  green: { left: 10, top: 11, right: 10, bottom: 12 },
  yellow: { left: 6, top: 9, right: 6, bottom: 9 },
};
const PAPER_MARGIN = 2;
const PAPER_PADDING = 4;
/** Where the beams of the frame cross, which is the middle of the button there */
const CORNERS = {
  green: new Vector(7, 6),
  yellow: new Vector(3, 4),
};
/** How far the title sticks out */
const TITLE_OVERHANG = 8;

/** Hides page elements that are behind something, like texts */
export function createMask(): HTMLElement {
  const mask = document.createElement('div');
  mask.setAttribute('data-mask', 'true');
  mask.setAttribute('aria-hidden', 'true');
  mask.style.pointerEvents = 'none';
  return mask;
}

/**
 * A board with everything a menu needs around its content. Put the content into
 * `content`, which is the free space inside.
 */
export default class Window extends Node2D {
  public readonly content = new Group(new Vector(), new Vector());
  public readonly closeButton: CornerButton | undefined;
  public readonly backButton: CornerButton | undefined;
  private readonly style: 'green' | 'yellow';
  private readonly board: Panel;
  private readonly banner: Ribbon | undefined;
  private readonly paper: Panel | undefined;

  constructor(position: Vector, size: Vector, options: WindowOptions = {}) {
    super(position);
    const { style = 'green', title, paper, onClose, onBack } = options;
    this.style = style;
    this.board = new Panel(new Vector(), size, style);
    this.addChild(this.board);
    this.attachedDOM = createMask();

    if (title) {
      this.banner = new Ribbon(new Vector(), title);
      this.banner.attachedDOM = createMask();
      this.addChild(this.banner);
    }
    if (paper) {
      this.paper = new Panel(new Vector(), size, paper);
      this.board.addChild(this.paper);
    }
    this.addChild(this.content);

    if (onBack) {
      this.backButton = new CornerButton('back', onBack);
      this.addChild(this.backButton);
    }
    if (onClose) {
      this.closeButton = new CornerButton('close', onClose);
      this.addChild(this.closeButton);
    }
    this.arrange();
  }

  /** How far the title and the buttons can stick out */
  public get overhang(): { x: number; top: number } {
    const { x, y } = CORNERS[this.style];
    const half = CornerButton.SIZE / 2;
    return { x: half - x, top: Math.max(TITLE_OVERHANG, half - y) };
  }

  /** A window with exactly this much space for its content */
  public static around(
    position: Vector,
    contentSize: Vector,
    options: WindowOptions = {}
  ): Window {
    const window = new Window(position, contentSize, options);
    window.setContentSize(contentSize);
    return window;
  }

  public setSize(size: Vector): void {
    this.board.setSize(size);
    this.arrange();
  }

  public setContentSize(size: Vector): void {
    // Whatever is around the content is as thick in every size
    this.setSize(new Vector(200, 200));
    this.setSize(this.size.sub(this.content.size).add(size));
  }

  private arrange(): void {
    const { left, top, right, bottom } = FRAMES[this.style];
    let start = new Vector(left, top);
    let end = new Vector(this.width - right, this.height - bottom);
    if (this.banner) {
      // What sticks into the window needs space
      this.banner.position = new Vector(
        Math.floor((this.width - this.banner.width) / 2),
        -TITLE_OVERHANG
      );
      const free = this.banner.ownPosition.y + this.banner.height + 1;
      start = new Vector(start.x, Math.max(start.y, free));
    }
    if (this.paper) {
      const margin = new Vector(PAPER_MARGIN, PAPER_MARGIN);
      start = start.add(margin);
      end = end.sub(margin);
      this.paper.position = start;
      this.paper.setSize(end.sub(start));
      const padding = new Vector(PAPER_PADDING, PAPER_PADDING);
      start = start.add(padding);
      end = end.sub(padding);
    }
    this.content.position = start;
    this.content.setSize(end.sub(start));

    const corner = CORNERS[this.style];
    const half = CornerButton.SIZE / 2;
    const y = corner.y - half;
    if (this.backButton) {
      this.backButton.position = new Vector(corner.x - half, y);
    }
    if (this.closeButton) {
      this.closeButton.position = new Vector(this.width - corner.x - half, y);
    }
  }

  override get width(): number {
    return this.board.width;
  }

  override get height(): number {
    return this.board.height;
  }
}
