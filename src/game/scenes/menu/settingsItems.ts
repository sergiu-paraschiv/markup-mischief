import { Element, GlobalContext, Query, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import { DeviceSettings, type FontStyle, type PlayStyle } from '@game/settings';
import { Group, OptionPicker, Text, type Option } from '@gui';
import CharacterSelectionManager, {
  AVAILABLE_CHARACTERS,
  type CharacterType,
} from '../../CharacterSelectionManager';
import { CHARACTER_ASSET_MAP } from '../../entities/characters/Player1';
import type { MenuItem } from './Menu';

const FONTS: Option<FontStyle>[] = [
  { value: 'pixel', label: 'Pixel' },
  { value: 'crisp', label: 'Crisp' },
];
const PLAY_STYLES: Option<PlayStyle>[] = [
  { value: 'story', label: 'Story' },
  { value: 'minimal', label: 'Minimal' },
];

const PICTURE_BUTTON = new Vector(64, 42);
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

function createCharacterPicture(type: CharacterType): Node2D {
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

export interface SettingsItemsOptions {
  /** In a level, for what cannot change there */
  isInLevel?: boolean;
  /** Below each other, for upright phones */
  isNarrow?: boolean;
  onCharacterChange?: () => void;
  onPlayStyleChange?: () => void;
  /** After choosing another style, to choose again */
  isPlayStyleFocused?: boolean;
}

/** The settings of this device, for the main menu and for levels */
export function createSettingsItems({
  isInLevel = false,
  isNarrow = false,
  onCharacterChange,
  onPlayStyleChange,
  isPlayStyleFocused = false,
}: SettingsItemsOptions): MenuItem[] {
  const characters = CharacterSelectionManager.getInstance();
  const settings = DeviceSettings.getInstance();

  const characterPicker = new OptionPicker(
    AVAILABLE_CHARACTERS.map(({ type, name }) => ({
      value: type,
      label: name,
      picture: {
        size: PICTURE_BUTTON,
        create: () => createCharacterPicture(type),
      },
    })),
    characters.getSelectedCharacterType(),
    type => {
      characters.setSelectedCharacterType(type);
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
    {
      type: 'row',
      items: [
        { type: 'text', text: 'Font' },
        { type: 'custom', element: fontPicker },
      ],
    },
  ];
  if (!isInLevel) {
    const stylePicker = new OptionPicker(
      PLAY_STYLES,
      settings.playStyle,
      style => {
        settings.playStyle = style;
        onPlayStyleChange?.();
      }
    );
    items.push({
      type: 'row',
      items: [
        { type: 'text', text: 'Game' },
        {
          type: 'custom',
          element: stylePicker,
          autofocus: isPlayStyleFocused
            ? () => stylePicker.selectedButton
            : undefined,
        },
      ],
    });
  }
  return items;
}

/** Changes the font of everything that is on screen with this element */
function updateFonts(element: Element): void {
  let root = element;
  while (root.parent) {
    root = root.parent;
  }
  Query.childrenByType(Text, root).forEach(text => text.updateFont());
}
