import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { isUprightPhone } from '@game/screen';
import {
  Button,
  createIconWordButton,
  isPhone,
  OutlinedWindow,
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
      /** Before the label. Only for buttons of wood. */
      icon?: IconName;
      /** For what most players want. Only without an icon. */
      isLarge?: boolean;
      autofocus?: boolean;
    }
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'custom';
      element: Node2D;
      /** What has the focus first, if it is in this element */
      autofocus?: () => SpriteButton;
    }
  | {
      /** Next to each other, as far as there is space */
      type: 'row';
      items: Exclude<MenuItem, { type: 'row' }>[];
    };
type SingleItem = Exclude<MenuItem, { type: 'row' }>;

export interface MenuOptions {
  /** On a ribbon. Without one, the menu has the name of the game. */
  title?: string;
  /** Green outdoors, yellow for what is about the player */
  style?: 'green' | 'yellow';
  onBack?: () => void;
  /** What is narrower is shown bigger on an upright phone */
  isNarrow?: boolean;
  paper?: 'paper' | 'map';
}

const GAME_NAME = 'Markup Mischief';
const MAX_WIDTH = 260;
const MAX_WIDTH_ON_PHONES = 138;
const GAP = 8;
/** A finger needs a little more between the rows */
const GAP_ON_PHONES = 9;
const LINE_GAP = 4;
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

/** A sign with rows of texts, buttons and other controls */
export default class Menu extends Node2D {
  private readonly window: OutlinedWindow;
  private readonly buttons: SpriteButton[] = [];
  private getAutofocus: (() => SpriteButton) | undefined;

  constructor(position: Vector, items: MenuItem[], options: MenuOptions = {}) {
    super(position);
    const { title, style, onBack, paper = 'paper' } = options;
    const { isNarrow = isUprightPhone() } = options;
    const maxWidth = isNarrow ? MAX_WIDTH_ON_PHONES : MAX_WIDTH;
    const gap = isPhone() ? GAP_ON_PHONES : GAP;

    const lines = items.flatMap(item => {
      const row = item.type === 'row' ? item.items : [item];
      const elements = row.map(single => this.createItem(single, maxWidth));
      return breakRow(elements, gap, maxWidth);
    });

    const content = new Node2D();
    const width = Math.max(0, ...lines.map(line => getWidth(line, gap)));
    let y = title ? 0 : SPACE_FOR_LOGO;
    for (const line of lines) {
      const height = Math.max(...line.map(element => element.height));
      let x = Math.floor((width - getWidth(line, gap)) / 2);
      for (const element of line) {
        element.position = new Vector(
          x,
          y + Math.floor((height - element.height) / 2)
        );
        content.addChild(element);
        x += element.width + gap;
      }
      y += height + gap;
    }

    this.window = new OutlinedWindow(
      new Vector(),
      new Vector(width, Math.max(0, y - gap)),
      {
        paper,
        style,
        title: title?.toUpperCase(),
        logo: title ? undefined : createLogo(),
        onBack,
      }
    );
    this.window.content.addChild(content);
    this.addChild(this.window);

    useArrowKeys(this, () => this.firstButton?.getButtonElement().focus());
  }

  private createItem(item: SingleItem, maxWidth: number): Node2D {
    if (item.type === 'text') {
      return createWords(item.text, maxWidth);
    }
    if (item.type === 'custom') {
      this.getAutofocus ??= item.autofocus;
      return item.element;
    }

    const { label, action, variant = 'primary', icon, isLarge } = item;
    const button =
      icon && variant !== 'text'
        ? createIconWordButton(new Vector(), icon, { label, variant })
        : new Button(new Vector(), new Text(label), variant, { isLarge });
    button.action = action;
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
