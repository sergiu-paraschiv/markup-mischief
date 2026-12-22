import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type { FrameStyle } from '../art/frames';
import IconButton from '../controls/IconButton';
import Ribbon from '../controls/Ribbon';
import Group from '../layout/Group';
import { getControlScale } from '../scale';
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
/** How far the title and the buttons in the corners stick out */
const TITLE_OVERHANG = 8;
const CORNER = new Vector(4, 3);

/**
 * A board with everything a menu needs around its content. Put the content into
 * `content`, which is the free space inside.
 */
export default class Window extends Node2D {
  public readonly content: Group;
  public readonly closeButton: IconButton | undefined;
  public readonly backButton: IconButton | undefined;
  private readonly board: Panel;

  constructor(position: Vector, size: Vector, options: WindowOptions = {}) {
    super(position);
    const { style = 'green', title, paper, onClose, onBack } = options;
    const scale = getControlScale();
    this.board = new Panel(new Vector(), size, style);
    this.addChild(this.board);

    // Hides page elements that are behind the window, like texts
    const mask = document.createElement('div');
    mask.setAttribute('data-mask', 'true');
    mask.setAttribute('aria-hidden', 'true');
    mask.style.pointerEvents = 'none';
    this.attachedDOM = mask;

    const { left, top, right, bottom } = FRAMES[style];
    let start = new Vector(left, top);
    let end = new Vector(this.width - right, this.height - bottom);
    if (title) {
      // What sticks into the window needs space
      const banner = new Ribbon(new Vector(), title);
      banner.position = new Vector(
        Math.floor((this.width - banner.width) / 2),
        -TITLE_OVERHANG * scale
      );
      this.addChild(banner);
      const free = banner.ownPosition.y + banner.height + 1;
      start = new Vector(start.x, Math.max(start.y, free));
    }
    if (paper) {
      const margin = new Vector(PAPER_MARGIN, PAPER_MARGIN);
      start = start.add(margin);
      end = end.sub(margin);
      this.board.addChild(new Panel(start, end.sub(start), paper));
      const padding = new Vector(PAPER_PADDING, PAPER_PADDING);
      start = start.add(padding);
      end = end.sub(padding);
    }
    this.content = new Group(start, end.sub(start));
    this.addChild(this.content);

    const variant = style === 'green' ? 'primary' : 'secondary';
    const corner = CORNER.mul(scale);
    if (onBack) {
      this.backButton = new IconButton(
        new Vector(-corner.x, -corner.y),
        'left',
        {
          variant,
          label: 'Back',
          onClick: onBack,
        }
      );
      this.addChild(this.backButton);
    }
    if (onClose) {
      this.closeButton = new IconButton(new Vector(), 'close', {
        variant,
        onClick: onClose,
      });
      this.closeButton.position = new Vector(
        this.width - this.closeButton.width + corner.x,
        -corner.y
      );
      this.addChild(this.closeButton);
    }
  }

  override get width(): number {
    return this.board.width;
  }

  override get height(): number {
    return this.board.height;
  }
}
