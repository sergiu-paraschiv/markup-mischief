import { GlobalContext, Query, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import type { AnyContext2D } from '@engine/utils';
import { wrapWords } from '@game/screen';
import {
  Button,
  FormLayout,
  Icon,
  isPhone,
  OutlineGroup,
  Panel,
  Ribbon,
  SpriteButton,
  Text,
  Window,
  type ButtonVariant,
  type IconName,
  type WindowOptions,
} from '@gui';

export const animations = (asset: string) =>
  GlobalContext.get<AssetsMap>('assets')[asset].animations;

/** How far the title and the back button of a window stand out */
const OVERHANG = { x: 5, top: 9, bottom: 1 };
/** Free space around everything in a window */
const PADDING = new Vector(4, 5);

const middle = (space: number, size: number) => Math.floor((space - size) / 2);

/** Only drawn while it is not in use: one picture, without any real buttons */
export abstract class PlaceBoard extends Node2D {
  autofocus: SpriteButton | undefined;
  back: (() => void) | undefined;
  isClosed = false;
  private area = new Vector();
  private static nextId = 0;
  private readonly id = PlaceBoard.nextId++;

  /**
   * A window of the library around content of a known size, with one white line
   * around everything. The picture of a board starts at its place, so nothing
   * may stand out at the left or at the top.
   */
  protected addWindow(
    content: Vector,
    options: WindowOptions,
    logo?: Logo
  ): Node2D {
    const space = content.add(PADDING.mul(2));
    const probe = new Window(new Vector(), new Vector(200, 200), options);
    const border = probe.size.sub(probe.content.size);
    const window = new Window(new Vector(), space.add(border), options);
    if (window.backButton) this.autofocus ??= window.backButton;

    // Without this, the solution picture of a level shines through the title
    const ribbon = window.children.find(child => child instanceof Ribbon);
    if (ribbon) ribbon.attachedDOM = createMask();

    const side = logo ? middle(logo.width - window.width, 0) + 1 : 0;
    const left = Math.max(OVERHANG.x, side);
    const top = logo ? logo.height - 6 : OVERHANG.top;
    window.position = new Vector(left, top);
    if (logo) logo.position = new Vector(middle(window.width, logo.width), 0);
    if (logo) logo.position = logo.ownPosition.add(new Vector(left, 1));

    this.area = window.size.add(new Vector(2 * left, top + OVERHANG.bottom));
    this.addChild(
      new OutlineGroup(
        new Vector(),
        this.area,
        logo ? [window, logo] : [window],
        '#fbf3e0'
      )
    );
    const inside = new Node2D(PADDING);
    window.content.addChild(inside);
    return inside;
  }

  get buttons(): readonly SpriteButton[] {
    return Query.childrenByType(SpriteButton, this);
  }

  set isInUse(isInUse: boolean) {
    this.cacheable = !isInUse;
  }

  /** Until the captain comes there, a place only has a sign with its name */
  close(title: string): void {
    const size = this.size.sub(new Vector(2 * OVERHANG.x, OVERHANG.top));
    this.removeAllChildren();
    const panel = new Panel(new Vector(OVERHANG.x, OVERHANG.top), size);
    const ribbon = new Ribbon(new Vector(), title.toUpperCase());
    ribbon.position = new Vector(
      middle(size.x, ribbon.width),
      middle(size.y, ribbon.height)
    );
    panel.addChild(ribbon);
    this.addChild(panel);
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

  override get width() {
    return this.area.x;
  }
  override get height() {
    return this.area.y;
  }
}

/** Hides page elements that are behind something, like `Window` does */
function createMask(): HTMLElement {
  const mask = document.createElement('div');
  mask.setAttribute('data-mask', 'true');
  mask.setAttribute('aria-hidden', 'true');
  mask.style.pointerEvents = 'none';
  return mask;
}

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

/** Lines of text below each other, all in the middle */
class Lines extends Node2D {
  constructor(
    private readonly texts: Text[],
    private readonly gap: number
  ) {
    super();
    texts.forEach((text, i) => {
      text.position = new Vector(
        middle(this.width, text.width),
        i * (text.height + gap)
      );
      this.addChild(text);
    });
  }
  override get width() {
    return Math.max(...this.texts.map(text => text.width));
  }
  override get height() {
    const [{ height }] = this.texts;
    return this.texts.length * (height + this.gap) - this.gap;
  }
}

/** The name of the game in the big letters */
class Logo extends Lines {
  constructor(title: string) {
    const texts = title.split(' ').map(word => {
      const text = new Text(word, 1, 'hero');
      text.scale = new Vector(2, 2);
      return text;
    });
    super(texts, 2);
  }
}

/** Text as big as the buttons, in several lines if it is too long for one */
export class Words extends Lines {
  constructor(content: string, maxWidth: number) {
    const lines = wrapWords(content, maxWidth, line => new Text(line).width);
    const texts = lines.map(line => {
      const text = new Text(line);
      text.isReadAloud = true;
      return text;
    });
    super(texts, 4);
  }
}

/** A frame of an animation, cut to what is on it */
export class Picture extends Node2D {
  constructor(
    asset: string,
    name: string,
    private box: { x: number; y: number; width: number; height: number }
  ) {
    super();
    const sprite = new AnimatedSprite(animations(asset)[name]);
    sprite.position = new Vector(-box.x, -box.y);
    this.addChild(sprite);
  }
  override get width() {
    return this.box.width;
  }
  override get height() {
    return this.box.height;
  }
}

export function button(
  label: string,
  action: () => void,
  variant: ButtonVariant = 'primary'
): Button {
  const result = new Button(new Vector(), new Text(label), variant);
  result.action = action;
  return result;
}

/** A button of any size with something on it. The library only has texts. */
export class PictureButton extends Button {
  private place: Vector | undefined;
  constructor(
    size: Vector,
    private readonly picture: Node2D,
    variant: 'primary' | 'secondary',
    label: string,
    action: () => void
  ) {
    super(new Vector(), new Text(), variant, { size, label });
    this.action = action;
    this.place = new Vector(
      middle(size.x, picture.width),
      middle(size.y - 2, picture.height)
    );
    picture.position = this.place;
    this.addChild(picture);
    // The same shadow as the buttons that fit their text
    this.restOutline = 'rgba(0, 0, 0, 0.3)';
    this.updateVisualState();
  }
  protected override updateVisualState(): void {
    super.updateVisualState();
    const isDown = this._isFocused || this._isHovered || this._isPressed;
    if (this.place)
      this.picture.position = this.place.add(new Vector(0, isDown ? 1 : 0));
  }
}

/** An icon and a word, as big as the buttons that only have a word */
export function iconButton(
  name: IconName,
  label: string,
  action: () => void
): PictureButton {
  const icon = new Icon(name);
  const word = new Text(label);
  word.isReadAloud = false;
  icon.position = new Vector(0, Math.floor(word.middle - icon.middle));
  word.position = new Vector(icon.width + 4, 0);
  const both = new Still(
    new Vector(word.ownPosition.x + word.width, word.height),
    [icon, word]
  );
  const { height } = button(label, action);
  const size = new Vector(both.width + 14, height);
  return new PictureButton(size, both, 'secondary', label, action);
}

export interface BoardOptions {
  title: string;
  rows: Node2D[][];
  maxWidth: number;
  /** Green wood outdoors, yellow wood in the ship */
  style?: 'green' | 'yellow';
  /** The big letters instead of a ribbon */
  hasLogo?: boolean;
  back?: () => void;
  autofocus?: SpriteButton;
}

const GAP = 8;
/** A finger needs a little more between the rows */
const getGap = () => (isPhone() ? 9 : GAP);
const addUp = (items: Node2D[], gap: number) =>
  items.reduce((sum, item) => sum + item.width + gap, -gap);

/** Title, rows of controls, and an arrow to go back */
export class MenuBoard extends PlaceBoard {
  constructor(options: BoardOptions) {
    super();
    const { title, rows, maxWidth, back, autofocus } = options;
    this.back = back;
    this.autofocus = autofocus;
    const gap = getGap();

    // Rows that are too long go on in the next line
    const lines: Node2D[][] = [];
    for (const row of rows) {
      let line: Node2D[] = [];
      for (const item of row) {
        if (line.length > 0 && addUp([...line, item], gap) > maxWidth) {
          lines.push(line);
          line = [];
        }
        line.push(item);
      }
      lines.push(line);
    }
    const width = Math.max(...lines.map(line => addUp(line, gap)));
    let y = options.hasLogo ? 7 : 0;
    for (const line of lines) {
      const height = Math.max(...line.map(item => item.height));
      let x = middle(width, addUp(line, gap));
      for (const item of line) {
        item.position = new Vector(x, y + middle(height, item.height));
        x += item.width + gap;
      }
      y += height + gap;
    }
    const inside = this.addWindow(
      new Vector(width, y - gap),
      {
        style: options.style,
        paper: 'paper',
        title: options.hasLogo ? undefined : title.toUpperCase(),
        onBack: back,
      },
      options.hasLogo ? new Logo(title) : undefined
    );
    for (const item of lines.flat()) inside.addChild(item);
  }
}

/** The space the form keeps free around its content */
const FORM_PADDING = 16;

/** The form of the library, with its title on a ribbon like everywhere else */
export class FormBoard extends PlaceBoard {
  constructor(
    private readonly form: FormLayout,
    title: string
  ) {
    super();
    const free = new Vector(FORM_PADDING, FORM_PADDING);
    const inside = this.addWindow(form.size.sub(free.mul(2)), {
      paper: 'paper',
      title: title.toUpperCase(),
    });
    // Its own board has no paper
    form.children[0].isVisible = false;
    form.position = new Vector().sub(free);
    inside.addChild(form);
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

/** A dashed line from point to point, like on the paper with the map */
export class Trail extends Node2D {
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
  header: Node2D;
  /** One for every ten levels */
  treasure: string[];
  play: (level: number) => void;
  back: () => void;
}

export class MapBoard extends PlaceBoard {
  constructor(options: MapOptions) {
    super();
    const { levels, next, columns, isClosed, header, treasure } = options;
    this.back = options.back;
    // Big enough for a finger on a phone. Upright, all of it is shown bigger.
    const isNarrow = isPhone() && columns === 5;
    const cell = isNarrow
      ? new Vector(26, 24)
      : new Vector(30, isPhone() ? 30 : 28);
    const face = new Vector(cell.x - 6, cell.y - 7);
    const top = header.height + 7;
    const width = Math.max(columns * cell.x, header.width);
    const left = middle(width, columns * cell.x);
    const rows = Math.ceil(levels / columns);
    const area = new Vector(width, top + rows * cell.y - 4);
    const inside = this.addWindow(area, {
      paper: 'map',
      title: 'MAP',
      onBack: options.back,
    });
    this.autofocus = undefined;
    header.position = new Vector(middle(width, header.width), 0);
    inside.addChild(header);

    const place = (level: number) => {
      const row = Math.floor((level - 1) / columns);
      const column = (level - 1) % columns;
      return new Vector(
        left + (row % 2 === 0 ? column : columns - 1 - column) * cell.x + 3,
        top + row * cell.y
      );
    };
    const centers = Array.from({ length: levels }, (_, n) =>
      place(n + 1).add(new Vector(middle(face.x, 0), middle(face.y, 0)))
    );
    // Everything that can't be used is one picture: drawing 50 numbers one by
    // one in every frame is too slow
    const still = new Still(area, [
      new Trail(centers.slice(Math.max(0, next - 1)), 'rgba(91, 40, 50, 0.3)'),
      new Trail(centers.slice(0, next), '#5b2832'),
    ]);
    inside.addChild(still);

    for (let level = 1; level <= levels; level += 1) {
      const at = place(level);
      const reward = level % 10 === 0 ? treasure[level / 10 - 1] : undefined;
      const isNext = level === next;
      const isLocked = level > next || isClosed;
      const entry = new Button(
        at,
        new Text(`${level}`),
        level < next ? 'primary' : 'secondary',
        {
          size: face,
          label: `Level ${level}, ${isNext ? 'next' : 'finished'}`,
        }
      );
      if (isLocked) {
        // Not a button: only its place on the map
        entry.opacity = 0.5;
        still.addChild(entry);
      } else {
        entry.action = () => options.play(level);
        inside.addChild(entry);
        if (isNext) this.autofocus = entry;
      }
      const corner = at.add(new Vector(face.x - 34, -36));
      if (reward) {
        // Not turning: only the coin at the next level does
        const picture = new Sprite(
          animations('Pirate Treasure')[reward].frames[0].texture,
          corner
        );
        if (level >= next) picture.fillColor = 'rgba(91, 40, 50, 0.55)';
        inside.addChild(picture, 1);
      } else if (isNext && !isLocked) {
        inside.addChild(
          new AnimatedSprite(
            animations('Pirate Treasure')['Gold Coin'],
            corner
          ),
          1
        );
      }
    }
    this.autofocus ??= Query.childrenByType(SpriteButton, header)[0];
  }
}

const BUBBLE = { light: '#fbf3e0', line: '#33323d', shade: '#b9adb0' };

/**
 * What the captain says, in the style of the pack's small "!" and "?". The
 * library has no speech balloon.
 */
export class Balloon extends Node2D {
  private readonly text: Text;
  constructor(
    content: string,
    private readonly pointsLeft: boolean
  ) {
    super();
    this.text = new Text(content);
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
