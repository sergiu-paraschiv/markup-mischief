import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import {
  BANNER_HEIGHT,
  createRibbonPicture,
  type Direction,
  type Place,
  type RibbonEnd,
  type RibbonStyle,
} from '../art/ribbons';
import { crop, shade } from '../art/sheets';
import Icon, { type IconName } from '../text/Icon';
import Text from '../text/Text';
import ArtButton from './ArtButton';
import { TEXT_DISABLED } from './Button';

export interface RibbonSection {
  text: string;
  /** Below the text. Only for scrolls. */
  icon?: IconName;
  /** In pixels of the art. By default it fits the text. */
  width?: number;
  /** Whether it is higher or lower than the section before it */
  step?: Direction;
  /** Whether it lies over the section before it, instead of under it */
  isInFront?: boolean;
  /** Makes the section a button */
  onClick?: () => void;
  isDisabled?: boolean;
  /** What screen readers say. By default the text. */
  label?: string;
  /** Darker, for one that is behind the others. Only for buttons. */
  isShaded?: boolean;
}

export interface RibbonOptions {
  /** `banner` has one line. `scroll` is a tall piece of paper. */
  style?: RibbonStyle;
  start?: RibbonEnd;
  end?: RibbonEnd;
  /** Where the tails of folded ends are */
  tails?: Direction;
  /** Only for scrolls */
  height?: number;
  /** Needed in cached pictures, which cannot show words in the crisp font */
  isAlwaysPixels?: boolean;
}

/** A part of the ribbon with words on it */
class SectionButton extends ArtButton {
  private readonly words: Text[] = [];

  public addWords(words: Text): void {
    this.words.push(words);
    this.addChild(words);
    this.updateVisualState();
  }

  protected override updateVisualState(): void {
    super.updateVisualState();
    this.words.forEach(words => {
      words.fillColor = this.isDisabled ? TEXT_DISABLED : undefined;
    });
  }
}

const PADDING = 6;
/** Where the words on a scroll start */
const SCROLL_TOP = 9;
const ICON_DISTANCE = 8;
const BEHIND_SHADE = 'rgba(91, 40, 50, 0.3)';

/**
 * A ribbon with a title, or with more than one section at different heights.
 * Each section can be a button.
 */
export default class Ribbon extends Node2D {
  private readonly picture: Sprite;
  private readonly buttons: (SectionButton | undefined)[];

  constructor(
    position: Vector,
    content: string | RibbonSection[],
    options: RibbonOptions = {}
  ) {
    super(position);
    const {
      style = 'banner',
      start = 'folded',
      end = 'folded',
      tails = 'down',
      height = 50,
      isAlwaysPixels = false,
    } = options;
    const sections =
      typeof content === 'string' ? [{ text: content }] : content;
    const texts = sections.map(({ text }) => new Text(text, 1, 'caps'));
    if (isAlwaysPixels) {
      texts.forEach(text => (text.isAlwaysPixels = true));
    }

    const { texture, places } = createRibbonPicture({
      style,
      start,
      end,
      tails,
      height,
      sections: sections.map(({ width, step, isInFront }, i) => ({
        width: width ?? texts[i].width + 2 * PADDING,
        step: step ?? 'down',
        isInFront: isInFront ?? false,
      })),
    });
    this.picture = new Sprite(texture);
    this.addChild(this.picture);

    this.buttons = sections.map((section, i) => {
      const place = places[i];
      const button = section.onClick && this.createButton(section, place);
      const origin = button ? new Vector() : new Vector(place.x, place.y);

      const contents = [texts[i], section.icon && new Icon(section.icon)];
      const top = style === 'scroll' ? SCROLL_TOP : (BANNER_HEIGHT - 6) / 2;
      contents.forEach((line, row) => {
        if (!line) {
          return;
        }
        line.isReadAloud = !button && row === 0;
        line.position = origin.add(
          new Vector(
            Math.ceil((place.width - line.width) / 2),
            top + row * ICON_DISTANCE
          )
        );
        if (button) {
          button.addWords(line);
        } else {
          this.addChild(line);
        }
      });
      return button;
    });
  }

  private createButton(section: RibbonSection, place: Place): SectionButton {
    const { x, y, width, height } = place;
    const paper = crop(this.picture.texture, x, y, width, height);
    const button = new SectionButton(
      new Vector(x, y),
      section.isShaded ? shade(paper, BEHIND_SHADE) : paper,
      section.label ?? section.text
    );
    button.action = section.onClick;
    button.setDisabled(section.isDisabled ?? false);
    this.addChild(button);
    return button;
  }

  /** The button of a section, if it is one */
  public getButton(section: number): ArtButton | undefined {
    return this.buttons[section];
  }

  override get width(): number {
    return this.picture.width;
  }

  override get height(): number {
    return this.picture.height;
  }
}
