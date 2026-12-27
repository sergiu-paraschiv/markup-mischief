import { Vector, GlobalContext } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { CharsMap, Char, AssetsMap } from '@engine/loaders';
import { Texture } from '@engine/loaders';
import { createCanvas } from '@engine/utils';
import { DeviceSettings } from '@game/settings';
import { getCapsGlyph } from './capsFont';
import { CAPITAL_MIDDLE, getGlyph, TEXT_COLOR } from './pixelFont';

/**
 * `regular` is for reading. `caps` are the small capitals of the art pack, for
 * short words on signs and buttons. `hero` is the big font for titles.
 */
export type TextStyle = 'regular' | 'caps' | 'hero';

/** Where the middle of capitals is, from the top of the text */
const MIDDLE = { regular: CAPITAL_MIDDLE, caps: 3, hero: 5.5 };

/** The big font for titles. It only has capitals. */
function getHeroGlyphs(text: string): Texture[] {
  const chars = GlobalContext.get<CharsMap>('chars')['CharsHero'];
  return [...text.toLowerCase()]
    .map(char => chars[char] ?? chars[Char.UNKNOWN])
    .filter(texture => texture !== undefined);
}

const CRISP_FONT = 'Verdana, "DejaVu Sans", sans-serif';
const CRISP_FONT_SIZE = 9;

/**
 * The biggest font size, up to the normal one, at which a text fits, and how
 * far down its letters stand to be in the middle of a button. Browsers would
 * place them by the line spacing of the font. The pixel font is half a pixel
 * lower than the middle, because it needs whole pixels.
 */
function getCrispFont(
  text: string,
  width: number,
  scale: number,
  capitalMiddle: number
) {
  const { context } = createCanvas(1, 1);
  context.font = `100px ${CRISP_FONT}`;
  const widthPerPixel = context.measureText(text).width / 100;
  const capitalHeight = context.measureText('H').actualBoundingBoxAscent / 100;
  const size = Math.min(CRISP_FONT_SIZE, width / widthPerPixel);
  const middle = capitalMiddle - 0.5 / scale;
  return { size, baseline: middle + (capitalHeight * size) / 2 };
}

/**
 * Text in one of the game's own fonts. If the player prefers a crisp font it is
 * shown by the browser instead, in exactly the same space.
 */
export default class Text extends Node2D {
  private _width = 0;
  private _height = 0;
  private letterSpacing: number;
  private style: TextStyle;
  private _text = '';
  private textures: Texture[] = [];
  private _padding = new Vector(0, 0);
  private crispElement: HTMLElement | undefined;
  private _isReadAloud: boolean | undefined;
  private _crispOverhang = 0;
  private _isAlwaysPixels = false;
  /** What screen readers say, if it is not the text itself */
  protected spokenText: string | undefined;

  constructor(text?: string, letterSpacing = 1, style: TextStyle = 'regular') {
    super();

    this.letterSpacing = letterSpacing;
    this.style = style;
    if (text) {
      this.setText(text);
    }

    this.cacheable = true;
  }

  override get cacheKey(): string | undefined {
    if (!this.cacheable || this.crispElement) {
      return undefined;
    }
    const color = this.fillColor || 'none';
    const content =
      this._text || this.textures.map(texture => texture.id).join('+');
    return `text:${content}:${this.style}:${this.letterSpacing}:${this.scale.x}:${this.scale.y}:${this._padding.x}:${this._padding.y}:${color}`;
  }

  /** Words in a picture are drawn into it, with everything else */
  override get sharpMiddle(): number | undefined {
    return this._isAlwaysPixels ? undefined : this.middle;
  }

  override get fillColor(): string | undefined {
    return super.fillColor;
  }

  override set fillColor(color: string | undefined) {
    super.fillColor = color;

    // Apply color to all existing child sprites
    for (const child of this.children) {
      if (child instanceof Sprite) {
        child.fillColor = color;
      }
    }
    if (this.crispElement) {
      this.crispElement.style.color = color ?? TEXT_COLOR;
    }
  }

  public get text(): string {
    return this._text;
  }

  /** Where the middle of its letters is, from the top. For lining things up. */
  public get middle(): number {
    return (this._padding.y + MIDDLE[this.style]) * this.scale.y;
  }

  /**
   * Whether screen readers can find this text. Pixels cannot be read aloud, so
   * `true` puts invisible words over them. Use `false` for text that is part of
   * a control, which has a name of its own.
   */
  public set isReadAloud(isReadAloud: boolean) {
    this._isReadAloud = isReadAloud;
    this.setTextFromTextures();
  }

  /**
   * How far the crisp font may stand out at both sides, if there is space. The
   * pixel font has a very narrow 1, so without this an 11 is smaller than a 20.
   */
  public set crispOverhang(crispOverhang: number) {
    this._crispOverhang = crispOverhang;
    this.setTextFromTextures();
  }

  /** Shows the text in the font that the player prefers now */
  public updateFont(): void {
    this.setTextFromTextures();
  }

  /**
   * Never uses the crisp font. For words in something that is drawn as a
   * picture, because crisp words are page elements and would be missing there.
   */
  public set isAlwaysPixels(isAlwaysPixels: boolean) {
    this._isAlwaysPixels = isAlwaysPixels;
    this.removeAllChildren();
    this.setTextFromTextures();
  }

  private setTextFromTextures(): void {
    const isCrisp =
      this.style !== 'hero' &&
      !this._isAlwaysPixels &&
      this._text.trim() !== '' &&
      DeviceSettings.getInstance().font === 'crisp';

    const left = this._padding.x * this.scale.x;
    const top = this._padding.y * this.scale.y;
    let x = left;
    const sprites = this.textures.map((texture, i) => {
      if (i > 0) {
        x += this.letterSpacing;
      }
      const charSprite = new Sprite(texture, new Vector(x, top));
      charSprite.scale = this.scale;
      charSprite.isVisible = !isCrisp;

      // Apply fillColor from parent if set
      if (this.fillColor) {
        charSprite.fillColor = this.fillColor;
      }

      x += charSprite.width;
      return charSprite;
    });

    // Before any letter changes: layouts around this text measure it then
    this._width = x + left;
    this._height = top + (this.textures[0]?.height ?? 0) * this.scale.y + top;

    this.crispElement = isCrisp ? this.createCrispElement() : undefined;
    this.attachedDOM = this.crispElement ?? this.createSpokenElement();
    this.attachedDOMOffset = new Vector(isCrisp ? -this._crispOverhang : 0, 0);

    [...this.children].forEach(child => this.removeChild(child));
    sprites.forEach(sprite => this.addChild(sprite));
  }

  private createSpokenElement(): HTMLElement | undefined {
    const words = this.spokenText ?? this._text;
    if (!this._isReadAloud || words.trim() === '') {
      return undefined;
    }
    const element = document.createElement('div');
    Object.assign(element.style, {
      width: `${this._width}px`,
      height: `${this._height}px`,
      overflow: 'hidden',
      color: 'transparent',
      font: `${this._height / 2}px ${CRISP_FONT}`,
      pointerEvents: 'none',
      userSelect: 'none',
      webkitUserSelect: 'none',
    });
    element.append(words);
    return element;
  }

  private createCrispElement(): HTMLElement {
    const { x, y } = this._padding;
    const width = this._width + 2 * this._crispOverhang;
    const { size, baseline } = getCrispFont(
      this._text,
      width / this.scale.x - 2 * x,
      this.scale.y,
      MIDDLE[this.style]
    );
    const element = document.createElement('div');
    Object.assign(element.style, {
      boxSizing: 'border-box',
      width: `${width}px`,
      height: `${this._height}px`,
      font: `${size * this.scale.y}px/0 ${CRISP_FONT}`,
      padding: `${y * this.scale.y}px 0`,
      color: this.fillColor ?? TEXT_COLOR,
      textAlign: 'center',
      whiteSpace: 'pre',
      pointerEvents: 'none',
      userSelect: 'none',
      webkitUserSelect: 'none',
    });

    // The letters stand on the same line as this invisible block
    const support = document.createElement('span');
    support.style.display = 'inline-block';
    support.style.height = `${baseline * this.scale.y}px`;
    element.append(support, this._text);
    if (this._isReadAloud === false) {
      element.setAttribute('aria-hidden', 'true');
    }
    return element;
  }

  public setText(text: string): void {
    this._text = text;
    const getGlyphs = {
      regular: () => [...text].map(getGlyph),
      caps: () => [...text].map(getCapsGlyph),
      hero: () => getHeroGlyphs(text),
    };
    this.textures = getGlyphs[this.style]();

    this.setTextFromTextures();
  }

  public setTextFromCodes(
    codes: number[],
    tilemapName = 'Chars',
    assetName = 'Chars'
  ): void {
    const assets = GlobalContext.get<AssetsMap>('assets');
    const tilemap = assets[assetName]?.tilemaps[tilemapName];

    if (!tilemap) {
      console.warn(
        `Tilemap "${tilemapName}" not found in asset "${assetName}"`
      );
      return;
    }

    const textures: Texture[] = [];
    for (const code of codes) {
      const texture = tilemap.get(code);
      if (!texture) {
        console.warn(`Texture at index ${code} not found in tilemap`);
        continue;
      }
      textures.push(texture);
    }

    this.setPictures(textures);
  }

  /** Shows pictures in a row, as if they were letters */
  protected setPictures(textures: Texture[]): void {
    this._text = '';
    this.textures = textures;
    this.setTextFromTextures();
  }

  public set padding(padding: Vector) {
    this._padding = padding;
    this.setTextFromTextures();
  }

  public get padding(): Vector {
    return this._padding;
  }

  public override set scale(scale: Vector) {
    super.scale = scale;
    this.setTextFromTextures();
  }

  public override get scale(): Vector {
    return super.scale;
  }

  override get width() {
    return this._width;
  }

  override get height() {
    return this._height;
  }
}
