import { Element, GlobalContext, Query, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import { DeviceSettings, type FontStyle, type PlayStyle } from '@game/settings';
import { Group, OptionPicker, Sign, Text, type Option } from '@gui';
import CharacterSelectionManager, {
  AVAILABLE_CHARACTERS,
  type CharacterType,
} from '../../CharacterSelectionManager';
import { CHARACTER_ASSET_MAP } from '../../entities/characters/Player1';
import type { MenuItem, MenuOptions, SingleItem } from './Menu';

const FONTS: Option<FontStyle>[] = [
  { value: 'pixel', label: 'Pixel' },
  { value: 'crisp', label: 'Crisp' },
];
const PLAY_STYLES: Option<PlayStyle>[] = [
  { value: 'story', label: 'Story' },
  { value: 'minimal', label: 'Minimal' },
];

const LIGHT: Option<boolean>[] = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' },
];

const PICTURE_BUTTON = new Vector(64, 42);
const PICTURE_BUTTON_ON_PHONES = new Vector(64, 38);
/** As wide as the longest name needs */
const NAME_WIDTH = 92;
/** How far down in their pictures the characters stand */
const GROUND = 64;
/** How big they are, in the middle of their pictures */
const CHARACTER_SIZES: Record<
  CharacterType,
  { width: number; height: number }
> = {
  PinkStar: { width: 34, height: 32 },
  Crabby: { width: 60, height: 34 },
  FierceTooth: { width: 33, height: 32 },
};

export function createCharacterPicture(type: CharacterType): Node2D {
  const asset = CHARACTER_ASSET_MAP[type];
  const animation =
    GlobalContext.get<AssetsMap>('assets')[asset].animations['Idle'];
  const { texture } = animation.frames[0];
  const { width, height } = CHARACTER_SIZES[type];
  const character = new AnimatedSprite(
    animation,
    new Vector(-Math.floor((texture.width - width) / 2), height - GROUND)
  );
  return new Group(new Vector(), new Vector(width, height), [character]);
}

export interface SettingsOptions {
  /** In a level, for what cannot change there */
  isInLevel?: boolean;
  /** There is light that can be switched */
  hasLight?: boolean;
  /** Below each other, for upright phones */
  isNarrow?: boolean;
  onCharacterChange?: () => void;
  onPlayStyleChange?: () => void;
  /** After choosing another style, to choose again */
  isPlayStyleFocused?: boolean;
}

/** The settings of this device, for the main menu and for levels */
export function createSettings({
  isInLevel = false,
  hasLight = false,
  isNarrow = false,
  onCharacterChange,
  onPlayStyleChange,
  isPlayStyleFocused = false,
}: SettingsOptions): { items: MenuItem[] } & Pick<MenuOptions, 'second'> {
  const characters = CharacterSelectionManager.getInstance();
  const settings = DeviceSettings.getInstance();

  const getName = () =>
    AVAILABLE_CHARACTERS.find(
      ({ type }) => type === characters.getSelectedCharacterType()
    )!.name.toUpperCase();
  const name = new Sign(new Vector(), getName(), { width: NAME_WIDTH });
  const characterPicker = new OptionPicker(
    AVAILABLE_CHARACTERS.map(({ type, name }) => ({
      value: type,
      label: name,
      picture: {
        size: isNarrow ? PICTURE_BUTTON_ON_PHONES : PICTURE_BUTTON,
        create: () => createCharacterPicture(type),
      },
    })),
    characters.getSelectedCharacterType(),
    type => {
      characters.setSelectedCharacterType(type);
      name.setText(getName());
      onCharacterChange?.();
    },
    isNarrow ? 'column' : 'row'
  );
  const fontPicker = new OptionPicker(FONTS, settings.font, font => {
    settings.font = font;
    updateFonts(fontPicker);
  });

  const items: MenuItem[] = [
    {
      type: 'custom',
      element: characterPicker,
      autofocus: isPlayStyleFocused
        ? undefined
        : () => characterPicker.selectedButton,
    },
    { type: 'custom', element: name },
  ];
  const choices: [string, SingleItem][] = [
    ['Font', { type: 'custom', element: fontPicker }],
  ];
  if (hasLight) {
    const lightPicker = new OptionPicker(LIGHT, settings.hasLight, isOn => {
      settings.hasLight = isOn;
    });
    choices.push(['Light', { type: 'custom', element: lightPicker }]);
  }
  if (!isInLevel) {
    const stylePicker = new OptionPicker(
      PLAY_STYLES,
      settings.playStyle,
      style => {
        settings.playStyle = style;
        onPlayStyleChange?.();
      }
    );
    choices.push([
      'Game',
      {
        type: 'custom',
        element: stylePicker,
        autofocus: isPlayStyleFocused
          ? () => stylePicker.selectedButton
          : undefined,
      },
    ]);
  }

  const rows = choices.map(
    ([text, picker]): MenuItem => ({
      type: 'row',
      items: [{ type: 'sign', text }, picker],
    })
  );
  if (isNarrow) {
    // There is not enough height for a second board
    return { items: [...items, ...rows] };
  }
  if (rows.length === 1) {
    return { items, second: { items: rows, place: 'below' } };
  }
  const columns = choices.map(
    ([text, picker]): SingleItem => ({
      type: 'column',
      items: [{ type: 'sign', text }, picker],
    })
  );
  return {
    items,
    second: { items: [{ type: 'row', items: columns }], place: 'below' },
  };
}

/** Changes the font of everything that is on screen with this element */
function updateFonts(element: Element): void {
  let root = element;
  while (root.parent) {
    root = root.parent;
  }
  Query.childrenByType(Text, root).forEach(text => text.updateFont());
}
