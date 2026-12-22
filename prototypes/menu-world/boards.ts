import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import type { AnyContext2D } from '@engine/utils';
import {
  Board,
  Button,
  FormLayout,
  Layout3Slice,
  Layout9Slice,
  SpriteButton,
  Text,
  type ButtonVariant,
} from '@game/entities';

/** Only drawn while it is not in use: one picture, without any real buttons */
export abstract class PlaceBoard extends Node2D {
  readonly buttons: SpriteButton[] = [];
  autofocus: SpriteButton | undefined;
  back: (() => void) | undefined;
  private static nextId = 0;
  private readonly id = PlaceBoard.nextId++;
  isClosed = false;

  set isInUse(isInUse: boolean) {
    this.cacheable = !isInUse;
  }

  /** Until the captain comes there, a place only has a sign with its name */
  close(title: string): void {
    const size = this.size;
    this.removeAllChildren();
    this.addChild(new Board(new Vector(0, 0), size, 'primary', true, 'none'));
    const text = new Text(title, 1, 'hero');
    text.position = size.sub(text.size).div(2);
    this.addChild(text);
    this.cacheable = true;
    this.isClosed = true;
  }

  override get cacheKey() {
    return `place-board:${this.id}:${this.isClosed}`;
  }

  get hasFocus(): boolean {
    return this.buttons.some(
      item => item.getButtonElement() === document.activeElement
    );
  }

  focus(): void {
    // Without preventScroll the browser would move the page to the button.
    // Safari 14 does not know it, the game would have to scroll back there.
    this.autofocus?.getButtonElement().focus({ preventScroll: true });
  }
}

const animations = (asset: string) =>
  GlobalContext.get<AssetsMap>('assets')[asset].animations;
const boardTiles = () =>
  GlobalContext.get<AssetsMap>('assets')['Wood and Paper UI - Boards'].tilemaps[
    'Wood and Paper'
  ];
const isPhone = () => !!GlobalContext.get('deviceInfo')?.isMobile;

/** A frame of an animation, cut to what is on it */
export class Picture extends Node2D {
  constructor(
    asset: string,
    name: string,
    private box: { x: number; y: number; width: number; height: number },
    options: { scale?: number; color?: string } = {}
  ) {
    super();
    const sprite = new AnimatedSprite(animations(asset)[name]);
    sprite.position = new Vector(-box.x, -box.y);
    if (options.color) sprite.fillColor = options.color;
    this.addChild(sprite);
  }
  override get width() {
    return this.box.width;
  }
  override get height() {
    return this.box.height;
  }
}

/** Text as big as the buttons, in several lines if it is too long for one */
export class Words extends Node2D {
  private readonly lines: Text[] = [];
  constructor(content: string, maxWidth: number) {
    super();
    const create = (line: string) => {
      const text = new Text();
      if (isPhone()) text.scale = new Vector(2, 2);
      text.setText(line);
      return text;
    };
    let line = '';
    for (const word of content.split(' ')) {
      const longer = line ? `${line} ${word}` : word;
      if (line && create(longer).width > maxWidth) {
        this.lines.push(create(line));
        line = word;
      } else {
        line = longer;
      }
    }
    this.lines.push(create(line));
    this.lines.forEach((text, i) => {
      text.position = new Vector(
        Math.floor((this.width - text.width) / 2),
        i * (text.height + 4)
      );
      this.addChild(text);
    });
  }
  override get width() {
    return Math.max(...this.lines.map(line => line.width));
  }
  override get height() {
    return this.lines.length * (this.lines[0].height + 4) - 4;
  }
}

export function button(
  label: string,
  action: () => void,
  variant: ButtonVariant = 'primary',
  isPressed?: boolean
): Button {
  const result = new Button(new Vector(0, 0), new Text(label), variant);
  result.action = action;
  if (isPressed !== undefined) {
    result.getButtonElement().setAttribute('aria-pressed', `${isPressed}`);
  }
  return result;
}

const BUTTON_TILES = {
  primary: [14, 15, 16, 23, 24, 25, 32, 33, 34],
  secondary: [18, 19, 20, 27, 28, 29, 36, 37, 38],
  primaryHover: [52, 53, 54, 23, 24, 25, 60, 61, 62],
  secondaryHover: [56, 57, 58, 27, 28, 29, 64, 65, 66],
};

/** A button of any size with something on it */
export class PictureButton extends SpriteButton {
  constructor(
    size: Vector,
    content: Node2D | undefined,
    variant: 'primary' | 'secondary',
    name: string,
    action: () => void
  ) {
    const tiles =
      GlobalContext.get<AssetsMap>('assets')['Wood and Paper UI - Buttons']
        .tilemaps['Wood and Paper'];
    const slice = (ids: number[], by = 0) => {
      const [a, b, c, d, e, f, g, h, i] = ids.map(id => tiles.get(id));
      const result = new Layout9Slice(
        size.add(new Vector(by * 2, by * 2)),
        a,
        b,
        c,
        d,
        e,
        f,
        g,
        h,
        i
      );
      result.position = new Vector(-by, -by);
      return result;
    };
    const outline = slice(BUTTON_TILES[variant], 1);
    outline.fillColor = 'rgba(0, 0, 0, 0.3)';
    super(
      new Vector(0, 0),
      outline,
      slice(BUTTON_TILES[variant]),
      slice(BUTTON_TILES[`${variant}Hover`])
    );
    if (content) {
      content.position = new Vector(
        Math.floor((size.x - content.width) / 2),
        Math.floor((size.y - content.height) / 2)
      );
      this.addChild(content);
    }
    this.getButtonElement().setAttribute('aria-label', name);
    this.action = action;
  }
}

/** How much of something is done */
export class ProgressBar extends Node2D {
  constructor(
    private _width: number,
    private share: number
  ) {
    super();
  }
  override get width() {
    return this._width;
  }
  override get height() {
    return 9;
  }
  override draw(context: AnyContext2D) {
    const { x, y } = this.position;
    const fill = (
      color: string,
      left: number,
      top: number,
      width: number,
      height: number
    ) => {
      context.fillStyle = color;
      context.fillRect(x + left, y + top, width, height);
    };
    fill('#33323d', 1, 0, this._width - 2, 9);
    fill('#33323d', 0, 1, this._width, 7);
    fill('#a3605a', 2, 2, this._width - 4, 5);
    const done = Math.round((this._width - 4) * this.share);
    fill('#5a9c62', 2, 2, done, 5);
    fill('#8cc27a', 2, 2, done, 2);
  }
}

export interface BoardOptions {
  title: string;
  rows: Node2D[][];
  maxWidth: number;
  /** Two items at most: left and right */
  back?: () => void;
  autofocus?: SpriteButton;
}

const GAP = 8;
const PADDING = { x: 24, top: 24, bottom: 22 };

/** Title, rows of controls, and an arrow to go back */
export class MenuBoard extends PlaceBoard {
  private readonly area: Vector;

  constructor({ title, rows, maxWidth, back, autofocus }: BoardOptions) {
    super();
    this.back = back;
    this.autofocus = autofocus;
    const content = new Node2D();
    const titleText = new Text(title, 1, 'hero');
    const gap = isPhone() ? 10 : GAP;

    // Rows that are too long go on in the next line
    const lines: Node2D[][] = [];
    for (const row of rows) {
      let line: Node2D[] = [];
      let width = -gap;
      for (const item of row) {
        if (line.length > 0 && width + gap + item.width > maxWidth) {
          lines.push(line);
          line = [];
          width = -gap;
        }
        line.push(item);
        width += gap + item.width;
      }
      lines.push(line);
    }
    const lineWidth = (line: Node2D[]) =>
      line.reduce((sum, item) => sum + item.width + gap, -gap);
    const width = Math.max(titleText.width, ...lines.map(lineWidth));

    titleText.position = new Vector(
      Math.floor((width - titleText.width) / 2),
      0
    );
    content.addChild(titleText);
    let y = titleText.height + 12;
    for (const line of lines) {
      const height = Math.max(...line.map(item => item.height));
      let x = Math.floor((width - lineWidth(line)) / 2);
      for (const item of line) {
        item.position = new Vector(
          x,
          Math.floor(y + (height - item.height) / 2)
        );
        content.addChild(item);
        x += item.width + gap;
        if (item instanceof SpriteButton) this.buttons.push(item);
      }
      y += height + gap;
    }
    this.area = new Vector(
      width + 2 * PADDING.x,
      y - gap + PADDING.top + PADDING.bottom
    );
    this.addChild(new Board(new Vector(0, 0), this.area, 'primary', true));
    content.position = new Vector(PADDING.x, PADDING.top);
    this.addChild(content);
    this.addBackButton();
  }

  private addBackButton(): void {
    if (this.back) {
      const backButton = createBackButton(this.back);
      this.addChild(backButton);
      this.buttons.push(backButton);
      this.autofocus ??= backButton;
    }
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

function createBackButton(action: () => void): Button {
  const text = new Text();
  text.setTextFromCodes([53]);
  const result = new Button(new Vector(0, 0), text, 'secondary');
  result.getButtonElement().setAttribute('aria-label', 'Back');
  result.action = action;
  return result;
}

/** The form the game has today */
export class FormBoard extends PlaceBoard {
  private readonly area: Vector;
  constructor(private readonly form: FormLayout) {
    super();
    this.area = form.size;
    this.addChild(form);
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
  /** It waits for its input by itself */
  private wasFocused = false;
  override get hasFocus() {
    return this.wasFocused;
  }
  override focus() {
    this.wasFocused = true;
    if (!isPhone()) this.form.triggerAutofocus();
  }
}

/** A dashed line from level to level, like on the paper itself */
class Trail extends Node2D {
  constructor(
    private points: Vector[],
    private color: string
  ) {
    super();
  }
  override draw(context: AnyContext2D) {
    const { x, y } = this.position;
    context.fillStyle = this.color;
    for (let i = 1; i < this.points.length; i += 1) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const length = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      for (let at = 0; at < length; at += 6) {
        const px = Math.round(x + a.x + ((b.x - a.x) * at) / length);
        const py = Math.round(y + a.y + ((b.y - a.y) * at) / length);
        context.fillRect(
          px - 1,
          py - 1,
          a.y === b.y ? 4 : 2,
          a.y === b.y ? 2 : 4
        );
      }
    }
  }
}

export interface MapOptions {
  levels: number;
  /** The first level that is not finished yet */
  next: number;
  columns: number;
  isClosed: boolean;
  header: Node2D[];
  play: (level: number) => void;
  back: () => void;
}

export class MapBoard extends PlaceBoard {
  private readonly area: Vector;

  constructor({
    levels,
    next,
    columns,
    isClosed,
    header,
    play,
    back,
  }: MapOptions) {
    super();
    this.back = back;
    // Big enough for a finger on a phone
    const cell = isPhone()
      ? new Vector(columns > 5 ? 44 : 56, 44)
      : new Vector(columns > 5 ? 30 : 44, 30);
    const node = new Vector(cell.x - 5, cell.y - 6);
    const rows = Math.ceil(levels / columns);
    const headerHeight = Math.max(...header.map(item => item.height));
    const margin = { x: 26, top: 22, bottom: 22 };
    this.area = new Vector(
      columns * cell.x + 2 * margin.x,
      margin.top + headerHeight + 10 + rows * cell.y + margin.bottom
    );
    this.addChild(new Board(new Vector(0, 0), this.area, 'primary', true));

    let x = Math.floor(
      (this.area.x -
        header.reduce((sum, item) => sum + item.width + GAP, -GAP)) /
        2
    );
    for (const item of header) {
      item.position = new Vector(
        x,
        margin.top + Math.floor((headerHeight - item.height) / 2)
      );
      this.addChild(item);
      x += item.width + GAP;
      if (item instanceof SpriteButton) this.buttons.push(item);
    }

    const place = (level: number) => {
      const row = Math.floor((level - 1) / columns);
      const column = (level - 1) % columns;
      return new Vector(
        margin.x + (row % 2 === 0 ? column : columns - 1 - column) * cell.x,
        margin.top + headerHeight + 10 + row * cell.y
      );
    };
    const centers = Array.from({ length: levels }, (_, n) =>
      place(n + 1).add(
        new Vector(Math.floor(cell.x / 2), Math.floor(cell.y / 2))
      )
    );
    this.addChild(
      new Trail(centers.slice(Math.max(0, next - 1)), 'rgba(91, 40, 50, 0.45)')
    );
    this.addChild(new Trail(centers.slice(0, next), '#5b2832'));

    for (let level = 1; level <= levels; level += 1) {
      const text = new Text();
      if (isPhone()) text.scale = new Vector(2, 2);
      text.setText(`${level}`);
      const at = place(level).add(
        new Vector(Math.floor((cell.x - node.x) / 2), 3)
      );
      if (level > next || isClosed) {
        // Not a button: only a number on the map
        text.position = at.add(
          new Vector(
            Math.floor((node.x - text.width) / 2),
            Math.floor((node.y - text.height) / 2)
          )
        );
        this.addChild(new Patch(text.position, text.size));
        text.opacity = 0.7;
        this.addChild(text);
        continue;
      }
      const isNext = level === next;
      const entry = new PictureButton(
        node,
        text,
        isNext ? 'secondary' : 'primary',
        isNext ? `Level ${level}, next` : `Level ${level}, finished`,
        () => play(level)
      );
      entry.position = at;
      this.addChild(entry);
      this.buttons.push(entry);
      if (isNext) {
        this.autofocus = entry;
        const coin = new AnimatedSprite(
          animations('Pirate Treasure')['Gold Coin']
        );
        coin.position = at.add(new Vector(node.x - 33, -32));
        this.addChild(coin, 1);
      }
    }
    this.autofocus ??= this.buttons[this.buttons.length - 1];
    const backButton = createBackButton(back);
    this.addChild(backButton);
    this.buttons.push(backButton);
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

/** Paper behind a number, so that the trail does not cross it out */
class Patch extends Node2D {
  constructor(
    position: Vector,
    private readonly _size: Vector
  ) {
    super(position);
  }
  override draw(context: AnyContext2D) {
    const { x, y } = this.position;
    context.fillStyle = '#efbd89';
    context.fillRect(x - 2, y - 1, this._size.x + 4, this._size.y + 2);
  }
}

/** What the captain says. A first idea made of paper: the real balloon is still to draw. */
export class Balloon extends Node2D {
  private readonly paper: Layout3Slice;
  constructor(text: string) {
    super();
    const tiles = boardTiles();
    const content = new Text(text);
    this.paper = new Layout3Slice(
      content.width + 40,
      tiles.get(69),
      tiles.get(70),
      tiles.get(71)
    );
    this.addChild(this.paper);
    content.position = new Vector(20, 13);
    this.addChild(content);
  }
  override get width() {
    return this.paper.width;
  }
  override get height() {
    return 32;
  }
}
