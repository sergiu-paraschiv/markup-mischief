import { Texture } from '@engine/loaders';
import { createTexture, getTile } from '../art/sheets';
import Text from './Text';

/**
 * The tiles of each icon, how many empty pixels are before it, and its width.
 * An icon is 6 pixels high. `label` is what screen readers say.
 */
const ICONS = {
  left: { tiles: [53], start: 0, width: 6, label: 'Left' },
  right: { tiles: [54], start: 0, width: 6, label: 'Right' },
  down: { tiles: [55], start: 0, width: 6, label: 'Down' },
  up: { tiles: [56], start: 0, width: 6, label: 'Up' },
  close: { tiles: [57], start: 0, width: 6, label: 'Close' },
  check: { tiles: [58, 59], start: 2, width: 8, label: 'Check' },
  info: { tiles: [60], start: 2, width: 2, label: 'Info' },
  home: { tiles: [61], start: 0, width: 6, label: 'Home' },
  trophy: { tiles: [62], start: 0, width: 6, label: 'Trophy' },
  money: { tiles: [63], start: 0, width: 6, label: 'Money' },
  shop: { tiles: [64, 65], start: 2, width: 8, label: 'Shop' },
  controller: { tiles: [66, 67], start: 2, width: 8, label: 'Controls' },
  skull: { tiles: [68, 69], start: 2, width: 8, label: 'Skull' },
  speech: { tiles: [70, 71], start: 2, width: 8, label: 'Speech' },
  levels: { tiles: [72], start: 0, width: 6, label: 'Levels' },
  play: { tiles: [73], start: 1, width: 4, label: 'Play' },
  pause: { tiles: [74], start: 0, width: 6, label: 'Pause' },
  next: { tiles: [75], start: 0, width: 6, label: 'Next' },
  settings: { tiles: [76], start: 0, width: 6, label: 'Settings' },
  muted: { tiles: [77, 78], start: 2, width: 8, label: 'Sound off' },
  sound: { tiles: [79, 80], start: 2, width: 7, label: 'Sound on' },
  hourglass: { tiles: [81], start: 0, width: 6, label: 'Time' },
  potion: { tiles: [82], start: 0, width: 6, label: 'Potion' },
  search: { tiles: [83, 71], start: 3, width: 7, label: 'Search' },
  tree: { tiles: [84], start: 0, width: 6, label: 'Skills' },
};
export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

const HEIGHT = 6;
const TILE = 6;
const pictures = new WeakMap<Texture, Texture>();

function getPicture(name: IconName): Texture {
  const { tiles, start, width } = ICONS[name];
  const parts = tiles.map(tile => getTile('chars', tile));
  let picture = pictures.get(parts[0]);
  if (!picture) {
    picture = createTexture(width, HEIGHT, context =>
      parts.forEach((part, i) =>
        context.drawImage(part.data, i * TILE - start, 0)
      )
    );
    pictures.set(parts[0], picture);
  }
  return picture;
}

/** A small picture. It can be used wherever a text can, like in a button. */
export default class Icon extends Text {
  constructor(public readonly name: IconName) {
    super('', 0, 'caps');
    this.setPictures([getPicture(name)]);
  }

  get label(): string {
    return ICONS[this.name].label;
  }

  /** What screen readers say about an icon that stands on its own */
  public describe(description = this.label): this {
    this.spokenText = description;
    this.isReadAloud = true;
    return this;
  }
}
