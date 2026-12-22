import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { isUprightPhone } from '@game/screen';
import {
  Button,
  Group,
  createIconWordButton,
  createMainButton,
  createTileButton,
  isPhone,
  OutlinedWindow,
  Panel,
  Sign,
  Text,
  wrapWords,
  type ButtonVariant,
  type IconName,
  type SpriteButton,
} from '@gui';
import { useArrowKeys } from './keys';

export type MenuItem =
  | {
      type: 'button';
      label: string;
      action?: () => void;
      variant?: ButtonVariant;
      /** With the label. Only for buttons of wood. */
      icon?: IconName;
      /**
       * `main` is the big one, for what most players want. `tile` has its icon
       * above the label. Both need an icon.
       */
      look?: 'main' | 'tile';
      /** A second line, only on the main button */
      detail?: string;
      autofocus?: boolean;
    }
  | {
      type: 'text';
      text: string;
    }
  | {
      /** A short heading on a piece of paper, in capitals */
      type: 'sign';
      text: string;
    }
  | {
      type: 'custom';
      element: Node2D;
      /** What has the focus first, if it is in this element */
      autofocus?: () => SpriteButton;
    }
  | {
      /** A piece of paper on the wood. Alone in its row, it is as wide as that. */
      type: 'card';
      items: MenuItem[];
    }
  | {
      /** Below each other, as one item of a row */
      type: 'column';
      items: MenuItem[];
    }
  | {
      /** Next to each other, as far as there is space */
      type: 'row';
      items: Exclude<MenuItem, { type: 'row' }>[];
    };
export type SingleItem = Exclude<MenuItem, { type: 'row' }>;

export interface MenuOptions {
  /** On a ribbon. Without one, the menu has the name of the game. */
  title?: string;
  /** Green outdoors, yellow for what is about the player */
  style?: 'green' | 'yellow';
  onBack?: () => void;
  /** What is narrower is shown bigger on an upright phone */
  isNarrow?: boolean;
  /** On the whole board. With `none` everything is on the wood. */
  paper?: 'paper' | 'map' | 'none';
  /** On a second board */
  second?: { items: MenuItem[]; place: 'right' | 'below' };
  /** On a ribbon over the lower right corner, for ways out */
  ways?: { label: string; action?: () => void }[];
}

const GAME_NAME = 'Markup Mischief';
const MAX_WIDTH = 260;
const MAX_WIDTH_ON_PHONES = 138;
const GAP = 8;
/** A finger needs a little more between the rows */
const GAP_ON_PHONES = 9;
const LINE_GAP = 4;
/** What is free without paper on the whole board */
const WIDTH_WITHOUT_PAPER = 12;
/** The second board can be a bit wider, because it has nothing on its corners */
const SPACE_WITHOUT_BACK = 8;
const CARD_PADDING = new Vector(8, 7);
const MAIN_BUTTON = new Vector(150, 42);
/** At least. It grows with long words. */
const TILE = new Vector(52, 32);
const TILE_PADDING = 5;
const TILE_NARROW = new Vector(46, 32);
/** Three of them have to fit next to each other */
const GAP_NARROW = 6;
/** Below the letters of the logo, which are in front of the board */
const SPACE_FOR_LOGO = 7;

/** Lines of text below each other, all in the middle */
class Lines extends Node2D {
  constructor(
    private readonly texts: Text[],
    private readonly gap: number
  ) {
    super();
    texts.forEach((text, i) => {
      text.isReadAloud = true;
      text.position = new Vector(
        Math.floor((this.width - text.width) / 2),
        i * (text.height + gap)
      );
      this.addChild(text);
    });
  }

  override get width(): number {
    return Math.max(...this.texts.map(text => text.width));
  }

  override get height(): number {
    const [{ height }] = this.texts;
    return this.texts.length * (height + this.gap) - this.gap;
  }
}

const createWords = (text: string, maxWidth: number) =>
  new Lines(
    wrapWords(text, maxWidth, line => new Text(line).width).map(
      line => new Text(line)
    ),
    LINE_GAP
  );

/** The name of the game, in letters twice as big as other titles */
const createLogo = () =>
  new Lines(
    GAME_NAME.split(' ').map(word => {
      const text = new Text(word, 1, 'hero');
      text.scale = new Vector(2, 2);
      return text;
    }),
    2
  );

const getWidth = (items: Node2D[], gap: number) =>
  items.reduce((sum, item) => sum + item.width + gap, -gap);

/** Rows that are too long go on in the next line */
function breakRow(row: Node2D[], gap: number, maxWidth: number): Node2D[][] {
  const lines: Node2D[][] = [];
  for (const item of row) {
    const line = lines[lines.length - 1];
    if (line && getWidth([...line, item], gap) <= maxWidth) {
      line.push(item);
    } else {
      lines.push([item]);
    }
  }
  return lines;
}

function createButton(
  {
    label,
    variant = 'primary',
    icon,
    look,
    detail,
  }: Extract<MenuItem, { type: 'button' }>,
  isNarrow: boolean
): SpriteButton {
  const here = new Vector();
  if (!icon || variant === 'text') {
    return new Button(here, new Text(label), variant);
  }
  if (look === 'main') {
    return createMainButton(here, MAIN_BUTTON, {
      label,
      variant,
      icon,
      detail,
    });
  }
  if (look === 'tile') {
    const needed = new Text(label).width + 2 * TILE_PADDING;
    const size = isNarrow
      ? TILE_NARROW
      : new Vector(Math.max(TILE.x, needed), TILE.y);
    return createTileButton(here, icon, size, { label, variant });
  }
  return createIconWordButton(here, icon, { label, variant });
}

/** Paper with something in its middle */
class Card extends Panel {
  constructor(private readonly inside: Node2D) {
    super(new Vector(), inside.size.add(CARD_PADDING.mul(2)), 'paper');
    this.addChild(inside);
    this.setWidth(this.width);
  }

  public setWidth(width: number): void {
    this.setSize(new Vector(width, this.height));
    this.inside.position = new Vector(
      Math.floor((width - this.inside.width) / 2),
      CARD_PADDING.y
    );
  }
}

/** A sign with rows of texts, buttons and other controls */
export default class Menu extends Node2D {
  private readonly window: OutlinedWindow;
  private readonly isNarrow: boolean;
  private readonly buttons: SpriteButton[] = [];
  private getAutofocus: (() => SpriteButton) | undefined;

  constructor(position: Vector, items: MenuItem[], options: MenuOptions = {}) {
    super(position);
    const { title, style, onBack, paper = 'paper', second, ways } = options;
    const { isNarrow = isUprightPhone() } = options;
    this.isNarrow = isNarrow;
    const maxWidth =
      (isNarrow ? MAX_WIDTH_ON_PHONES : MAX_WIDTH) +
      (paper === 'none' ? WIDTH_WITHOUT_PAPER : 0);

    const content = this.arrange(items, maxWidth);
    const top = title ? 0 : SPACE_FOR_LOGO;
    content.position = new Vector(0, top);

    this.window = new OutlinedWindow(
      new Vector(),
      content.size.add(new Vector(0, top)),
      {
        paper: paper === 'none' ? undefined : paper,
        style,
        title: title?.toUpperCase(),
        logo: title ? undefined : createLogo(),
        onBack,
        second: second && {
          content: this.arrange(
            second.items,
            maxWidth + SPACE_WITHOUT_BACK,
            isNarrow ? GAP_NARROW : undefined
          ),
          place: second.place,
        },
        ribbon: ways?.map(({ label, action }) => ({
          text: label.toUpperCase(),
          label,
          onClick: () => action?.(),
        })),
      }
    );
    this.window.content.addChild(content);
    this.addChild(this.window);

    useArrowKeys(this, () => this.firstButton?.getButtonElement().focus());
  }

  /** Puts items below each other, all in the middle */
  private arrange(
    items: MenuItem[],
    maxWidth: number,
    gap = isPhone() ? GAP_ON_PHONES : GAP
  ): Group {
    const lines = items.flatMap(item => {
      const row = item.type === 'row' ? item.items : [item];
      const elements = row.map(single => this.createItem(single, maxWidth));
      return breakRow(elements, gap, maxWidth);
    });

    const width = Math.max(0, ...lines.map(line => getWidth(line, gap)));
    const group = new Group(new Vector(), new Vector());
    let y = 0;
    for (const line of lines) {
      const [first] = line;
      if (line.length === 1 && first instanceof Card) {
        first.setWidth(width);
      }
      const height = Math.max(...line.map(element => element.height));
      let x = Math.floor((width - getWidth(line, gap)) / 2);
      for (const element of line) {
        element.position = new Vector(
          x,
          y + Math.floor((height - element.height) / 2)
        );
        group.addChild(element);
        x += element.width + gap;
      }
      y += height + gap;
    }
    group.setSize(new Vector(width, Math.max(0, y - gap)));
    return group;
  }

  private createItem(item: SingleItem, maxWidth: number): Node2D {
    if (item.type === 'text') {
      return createWords(item.text, maxWidth);
    }
    if (item.type === 'sign') {
      return new Sign(new Vector(), item.text.toUpperCase(), { style: 'map' });
    }
    if (item.type === 'card') {
      const inside = maxWidth - 2 * CARD_PADDING.x;
      return new Card(this.arrange(item.items, inside));
    }
    if (item.type === 'column') {
      return this.arrange(item.items, maxWidth);
    }
    if (item.type === 'custom') {
      this.getAutofocus ??= item.autofocus;
      return item.element;
    }

    const button = createButton(item, this.isNarrow);
    button.action = item.action;
    this.buttons.push(button);
    if (item.autofocus) {
      this.getAutofocus = () => button;
    }
    return button;
  }

  private get firstButton(): SpriteButton | undefined {
    return this.getAutofocus?.() ?? this.buttons[0] ?? this.window.backButton;
  }

  /**
   * Triggers autofocus on the button marked with autofocus.
   * Should be called after the scene is loaded and DOM elements are attached.
   */
  public triggerAutofocus(): void {
    this.getAutofocus?.().focus();
  }

  override get width() {
    return this.window.width;
  }

  override get height() {
    return this.window.height;
  }
}
