import { Element, Query } from '@engine/core';
import { Text } from '@game/entities';
import { isUprightPhone } from '@game/screen';
import { DeviceSettings, type FontStyle } from '@game/settings';
import CharacterSelectionManager, {
  AVAILABLE_CHARACTERS,
} from '../../CharacterSelectionManager';
import type { MenuItem } from './MainMenu';
import { OptionPicker, type Option } from '@gui';

const FONTS: Option<FontStyle>[] = [
  { value: 'pixel', label: 'Pixel' },
  { value: 'crisp', label: 'Crisp' },
];

/** The settings that can be changed anywhere, also in the middle of a level */
export function createSettingsItems(
  onCharacterChange?: () => void
): MenuItem[] {
  const characters = CharacterSelectionManager.getInstance();
  const settings = DeviceSettings.getInstance();

  const characterPicker = new OptionPicker(
    AVAILABLE_CHARACTERS.map(({ type, name }) => ({
      value: type,
      label: name,
    })),
    characters.getSelectedCharacterType(),
    type => {
      characters.setSelectedCharacterType(type);
      onCharacterChange?.();
    },
    // Names next to each other would make the menu too wide to be shown big
    isUprightPhone() ? 'column' : 'row'
  );
  const fontPicker = new OptionPicker(FONTS, settings.font, font => {
    settings.font = font;
    updateFonts(fontPicker);
  });

  return [
    { type: 'text', text: 'Character' },
    { type: 'custom', element: characterPicker },
    { type: 'text', text: 'Font' },
    { type: 'custom', element: fontPicker },
  ];
}

/** Changes the font of everything that is on screen with this element */
function updateFonts(element: Element): void {
  let root = element;
  while (root.parent) {
    root = root.parent;
  }
  Query.childrenByType(Text, root).forEach(text => text.updateFont());
}
