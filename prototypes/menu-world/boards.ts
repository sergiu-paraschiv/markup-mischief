import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import { Texture, type AssetsMap } from '@engine/loaders';
import { createCanvas, type AnyContext2D } from '@engine/utils';
import {
  Board,
  Button,
  FormLayout,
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
  private overhang = 0;

  /**
   * The picture of a board starts at its place, so nothing may stand out at
   * the left or at the top, like the ribbon and the white line do.
   */
  protected makeRoom(size: Vector): Vector {
    for (const child of this.children) {
      if (child instanceof Node2D) {
        child.position = child.ownPosition.add(
          new Vector(1, this.overhang + 1)
        );
      }
    }
    return size.add(new Vector(2, this.overhang + 2));
  }

  set isInUse(isInUse: boolean) {
    this.cacheable = !isInUse;
  }

  /** Until the captain comes there, a place only has a sign with its name */
  close(title: string): void {
    const size = this.size;
    this.removeAllChildren();
    this.addChild(new Board(new Vector(0, 0), size, 'primary', true, 'none'));
    const ribbon = new Ribbon(title);
    ribbon.position = new Vector(
      Math.floor((size.x - ribbon.width) / 2),
      Math.floor((size.y - ribbon.height) / 2)
    );
    this.addChild(ribbon);
    this.cacheable = true;
    this.isClosed = true;
  }

  /** The sign itself, with what sticks out at its top, and a line around it */
  protected addFrame(
    size: Vector,
    wood: 'primary' | 'secondary',
    head: Ribbon | Logo,
    overhang: number
  ): void {
    this.overhang = overhang;
    const at = new Vector(Math.floor((size.x - head.width) / 2), -overhang);
    const place = (copy: Ribbon | Logo) => {
      copy.position = at;
      return copy;
    };
    // The corners of the wood stand out a little
    const left = Math.min(0, at.x);
    const area = new Vector(
      Math.max(size.x, at.x + head.width) - left,
      size.y + overhang
    );
    const halo = createHalo(new Vector(left, -overhang), area, () => [
      new Board(new Vector(0, 0), size, wood, false, 'none'),
      place(head.copy()),
    ]);
    // One picture for all of it
    const board = new Board(new Vector(0, 0), size, wood);
    const by = new Vector(1 - left, 1 + overhang);
    for (const child of [halo, board, place(head)]) {
      child.position = child.ownPosition.add(by);
    }
    const frame = new Still(area.add(new Vector(2, 2)), [halo, board, head]);
    frame.position = new Vector(0, 0).sub(by);
    this.addChild(frame);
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
const isPhone = () => !!GlobalContext.get('deviceInfo')?.isMobile;

/**
 * The name a text of the game is cached under leaves out its padding and the
 * codes of its icons. So a title would get the picture of a button with the
 * same word, and all icons would look the same.
 */
class Label extends Text {
  private codes = '';
  override setTextFromCodes(...args: Parameters<Text['setTextFromCodes']>) {
    this.codes = args[0].join();
    super.setTextFromCodes(...args);
  }
  override get cacheKey() {
    const key = super.cacheKey;
    return key && `label:${this.codes}:${key}`;
  }
}

const uiTile = (id: number) =>
  GlobalContext.get<AssetsMap>('assets')['Wood and Paper UI'].tilemaps[
    'Wood and Paper'
  ].get(id)!;

/** Things that never change, drawn as one picture */
class Still extends Node2D {
  private static nextId = 0;
  private readonly id = Still.nextId++;
  constructor(
    private readonly area: Vector,
    children: Node2D[]
  ) {
    super(undefined, children);
    this.cacheable = true;
  }
  override get cacheKey() {
    return `still:${this.id}`;
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

/** The white line around everything that can be used, as in the pack's samples */
function createHalo(
  position: Vector,
  size: Vector,
  make: () => Node2D[]
): Node2D {
  const around = [-1, 0, 1].flatMap(x => [-1, 0, 1].map(y => new Vector(x, y)));
  const copies = around.map(by => {
    const copy = new Node2D(by.add(new Vector(1, 1)).sub(position));
    copy.fillColor = '#fbf3e0';
    for (const child of make()) {
      child.fillColor = '#fbf3e0';
      copy.addChild(child);
    }
    return copy;
  });
  const halo = new Still(size.add(new Vector(2, 2)), copies);
  halo.position = position.sub(new Vector(1, 1));
  return halo;
}

const RIBBON = { left: 23, right: 20, body: 12, height: 17 };

/** A title on a ribbon */
export class Ribbon extends Node2D {
  private readonly area: Vector;
  constructor(private readonly title: string) {
    super();
    const scale = isPhone() ? 2 : 1;
    const text = new Label();
    text.scale = new Vector(scale, scale);
    text.setText(title);
    const middle = text.width + 6 * scale;
    const add = (id: number, x: number, from: number, width: number) => {
      const sprite = new Sprite(cut(id, from, 11, width, RIBBON.height));
      sprite.position = new Vector(x, 0);
      sprite.scale = new Vector(scale, scale);
      this.addChild(sprite);
    };
    add(9, 0, 4, RIBBON.left);
    for (let x = 0; x < middle; x += 1) {
      if (x % (32 * scale) === 0) {
        const width = Math.min(32, Math.ceil((middle - x) / scale));
        add(15, RIBBON.left * scale + x, 0, width);
      }
    }
    const right = RIBBON.left * scale + Math.ceil(middle / scale) * scale;
    add(10, right, 0, RIBBON.right);
    text.position = new Vector(
      RIBBON.left * scale + 3 * scale,
      Math.round((RIBBON.body * scale - text.height) / 2)
    );
    this.addChild(text);
    this.area = new Vector(right + RIBBON.right * scale, RIBBON.height * scale);
  }
  copy(): Ribbon {
    return new Ribbon(this.title);
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

const cuts = new Map<string, Texture>();
/** A part of a tile of the big interface sheet */
function cut(id: number, x: number, y: number, width: number, height: number) {
  const key = [id, x, y, width, height].join();
  if (!cuts.has(key)) {
    const { canvas, context } = createCanvas(width, height);
    context.drawImage(uiTile(id).data, -x, -y);
    cuts.set(key, Texture.fromImage(canvas));
  }
  return cuts.get(key);
}

/** The name of the game in the big letters */
class Logo extends Node2D {
  private readonly area: Vector;
  constructor(private readonly lines: string[]) {
    super();
    const texts = lines.map(line => {
      const text = new Text(undefined, 1, 'hero');
      text.scale = new Vector(2, 2);
      text.setText(line);
      return text;
    });
    const width = Math.max(...texts.map(text => text.width));
    texts.forEach((text, i) => {
      text.position = new Vector(
        Math.floor((width - text.width) / 2),
        i * (text.height + 2)
      );
      this.addChild(text);
    });
    this.area = new Vector(width, lines.length * (texts[0].height + 2) - 2);
  }
  copy(): Logo {
    return new Logo(this.lines);
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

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
      const text = new Label();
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

function createSlice(ids: number[], size: Vector): Layout9Slice {
  const tiles =
    GlobalContext.get<AssetsMap>('assets')['Wood and Paper UI - Buttons']
      .tilemaps['Wood and Paper'];
  const [a, b, c, d, e, f, g, h, i] = ids.map(id => tiles.get(id));
  return new Layout9Slice(size, a, b, c, d, e, f, g, h, i);
}

/** Icons in the font of the pack */
export const ICONS = { map: 72, settings: 76, profile: 84, coin: 52 };

/** A small picture and a word */
class Labelled extends Node2D {
  private readonly parts: Text[];
  constructor(icon: number, label: string) {
    super();
    const scale = isPhone() ? 2 : 1;
    const picture = new Label();
    const text = new Label();
    picture.scale = text.scale = new Vector(scale, scale);
    picture.setTextFromCodes([icon]);
    text.setText(label);
    this.parts = [picture, text];
    picture.position = new Vector(
      0,
      Math.floor((text.height - picture.height) / 2)
    );
    text.position = new Vector(picture.width + 4 * scale, 0);
    this.addChild(picture);
    this.addChild(text);
  }
  override get width() {
    const [, text] = this.parts;
    return text.ownPosition.x + text.width;
  }
  override get height() {
    return this.parts[1].height;
  }
}

export function iconButton(
  icon: number,
  label: string,
  action: () => void
): PictureButton {
  const content = new Labelled(icon, label);
  // As big as the buttons that only have text
  const { height } = button(label, action, 'secondary');
  const size = new Vector(content.width + (isPhone() ? 28 : 14), height);
  return new PictureButton(size, content, 'secondary', label, action);
}

/** A button of any size with something on it */
export class PictureButton extends SpriteButton {
  constructor(
    size: Vector,
    content: Node2D | undefined,
    variant: 'primary' | 'secondary',
    name: string,
    action: () => void
  ) {
    const slice = (ids: number[], by = 0) => {
      const result = createSlice(ids, size.add(new Vector(by * 2, by * 2)));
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

type Wood = 'primary' | 'secondary';

export interface BoardOptions {
  title: string;
  rows: Node2D[][];
  maxWidth: number;
  /** Green wood outdoors, light wood in the ship */
  wood?: Wood;
  /** The big letters instead of a ribbon */
  hasLogo?: boolean;
  /** Two items at most: left and right */
  back?: () => void;
  autofocus?: SpriteButton;
}

const GAP = 8;
const PADDING = { x: 24, top: 18, bottom: 22 };

/** Title, rows of controls, and an arrow to go back */
export class MenuBoard extends PlaceBoard {
  private area: Vector;

  constructor({
    title,
    rows,
    maxWidth,
    back,
    autofocus,
    wood = 'primary',
    hasLogo = false,
  }: BoardOptions) {
    super();
    this.back = back;
    this.autofocus = autofocus;
    const content = new Node2D();
    const head = hasLogo ? new Logo(title.split(' ')) : new Ribbon(title);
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
    const width = Math.max(head.width - PADDING.x, ...lines.map(lineWidth));
    let y = hasLogo ? 8 : head.height - 12;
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
    this.addFrame(this.area, wood, head, hasLogo ? head.height - 12 : 7);
    content.position = new Vector(PADDING.x, PADDING.top);
    this.addChild(content);
    this.addBackButton();
    this.area = this.makeRoom(this.area);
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
  const text = new Label();
  text.setTextFromCodes([53]);
  const result = new Button(new Vector(0, 0), text, 'secondary');
  result.getButtonElement().setAttribute('aria-label', 'Back');
  result.action = action;
  return result;
}

/** The form the game has today */
export class FormBoard extends PlaceBoard {
  private area: Vector;
  constructor(
    private readonly form: FormLayout,
    title: string
  ) {
    super();
    this.area = form.size;
    this.addFrame(this.area, 'primary', new Ribbon(title), 7);
    // Its own wall is too dark for the words on it, the frame has paper
    form.children[0].isVisible = false;
    this.addChild(form, 1);
    this.area = this.makeRoom(this.area);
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
  /** One for every ten levels */
  treasure: string[];
  play: (level: number) => void;
  back: () => void;
}

export class MapBoard extends PlaceBoard {
  private area: Vector;
  private readonly stillPart: Still;
  private readonly slots: Node2D[] = [];

  constructor({
    levels,
    next,
    columns,
    isClosed,
    header,
    treasure,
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
    const head = new Ribbon('Map');
    const margin = { x: 26, top: head.height + 8, bottom: 22 };
    this.area = new Vector(
      columns * cell.x + 2 * margin.x,
      margin.top + headerHeight + 10 + rows * cell.y + margin.bottom
    );
    this.addFrame(this.area, 'primary', head, 7);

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
    // Everything that can't be used is one picture: drawing 50 numbers one by
    // one in every frame is too slow
    const still: Node2D[] = [
      new Trail(centers.slice(Math.max(0, next - 1)), 'rgba(91, 40, 50, 0.3)'),
      new Trail(centers.slice(0, next), '#5b2832'),
    ];
    this.stillPart = new Still(this.area, still);
    this.addChild(this.stillPart);

    for (let level = 1; level <= levels; level += 1) {
      const text = new Label();
      if (isPhone()) text.scale = new Vector(2, 2);
      text.setText(`${level}`);
      const at = place(level).add(
        new Vector(Math.floor((cell.x - node.x) / 2), 3)
      );
      const reward = level % 10 === 0 ? treasure[level / 10 - 1] : undefined;
      if (reward) {
        // Not turning: only the coin at the next level does
        const picture = new Sprite(
          animations('Pirate Treasure')[reward].frames[0].texture
        );
        picture.position = at.add(new Vector(node.x - 34, -33));
        if (level >= next) picture.fillColor = 'rgba(91, 40, 50, 0.55)';
        this.addChild(picture, 1);
      }
      if (level > next || isClosed) {
        // Not a button: only its place on the map
        const slot = createSlot(node);
        slot.position = at;
        text.position = at.add(
          new Vector(
            Math.floor((node.x - text.width) / 2),
            Math.floor((node.y - text.height) / 2)
          )
        );
        text.opacity = 0.55;
        this.slots.push(slot, text);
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
        if (!reward) {
          const coin = new AnimatedSprite(
            animations('Pirate Treasure')['Gold Coin']
          );
          coin.position = at.add(new Vector(node.x - 34, -33));
          this.addChild(coin, 1);
        }
      }
    }
    for (const slot of this.slots) this.stillPart.addChild(slot);
    this.autofocus ??= this.buttons[this.buttons.length - 1];
    const backButton = createBackButton(back);
    this.addChild(backButton);
    this.buttons.push(backButton);
    this.area = this.makeRoom(this.area);
  }
  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

/** The place of a level that can't be played yet */
function createSlot(size: Vector): Node2D {
  const slot = createSlice(BUTTON_TILES.secondary, size);
  slot.opacity = 0.35;
  return slot;
}

const BUBBLE = { light: '#fbf3e0', line: '#33323d', shade: '#b9adb0' };

/** What the captain says, in the style of the pack's small "!" and "?" */
export class Balloon extends Node2D {
  private readonly text: Text;
  constructor(
    content: string,
    private readonly pointsLeft: boolean
  ) {
    super();
    this.text = new Label(content);
    this.text.position = new Vector(8, 5);
    this.addChild(this.text);
  }
  override get width() {
    return this.text.width + 16;
  }
  override get height() {
    return this.text.height + 17;
  }
  override draw(context: AnyContext2D) {
    const { x, y } = this.position;
    const width = this.width;
    const height = this.height - 7;
    const fill = (
      color: string,
      l: number,
      t: number,
      w: number,
      h: number
    ) => {
      context.fillStyle = color;
      context.fillRect(x + l, y + t, w, h);
    };
    fill(BUBBLE.line, 2, 0, width - 4, height);
    fill(BUBBLE.line, 0, 2, width, height - 4);
    fill(BUBBLE.line, 1, 1, width - 2, height - 2);
    fill(BUBBLE.light, 2, 1, width - 4, height - 2);
    fill(BUBBLE.light, 1, 2, width - 2, height - 4);
    fill(BUBBLE.shade, 2, height - 3, width - 4, 2);
    // The tail, one row after the other
    for (let i = 0; i < 6; i += 1) {
      const left = this.pointsLeft ? 8 : width - 8 - (7 - i);
      fill(BUBBLE.line, left, height - 1 + i, 7 - i, 1);
      if (i < 5) fill(BUBBLE.shade, left + 1, height - 1 + i, 5 - i, 1);
    }
  }
}
