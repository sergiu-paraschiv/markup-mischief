import type { Scene } from '@engine/core';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { AuthStateManager } from '@game/services';
import { isUprightPhone } from '@game/screen';
import LEVELS from '../level/levels.json';
import MainMenuScene from '../MainMenuScene';
import type { MenuItem } from './MainMenu';
import { createSettingsItems } from './settingsItems';

const MODES: { mode: GameMode; name: string; levels: number }[] = [
  { mode: 'html', name: 'HTML', levels: LEVELS.htmlLevels.length },
  { mode: 'css', name: 'CSS', levels: LEVELS.cssLevels.length },
];

const MAX_EMAIL_LENGTH = 40;
/** So that the menu can be shown big on upright phones */
const MAX_EMAIL_LENGTH_ON_PHONES = 22;

/** Email addresses can be longer than a menu is wide */
function shorten(text: string): string {
  const max = isUprightPhone() ? MAX_EMAIL_LENGTH_ON_PHONES : MAX_EMAIL_LENGTH;
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

/** Asks before something is lost. The safe answer is the one for Enter. */
export function createConfirmScene(
  title: string,
  lines: string[],
  confirmLabel: string,
  onConfirm: () => void,
  onCancel: () => void
): Scene {
  return new MainMenuScene(
    [
      ...lines.map((text): MenuItem => ({ type: 'text', text })),
      {
        type: 'button',
        label: 'Cancel',
        autofocus: true,
        action: onCancel,
      },
      {
        type: 'button',
        label: confirmLabel,
        variant: 'secondary',
        action: onConfirm,
      },
    ],
    onCancel,
    title
  );
}

export function createResetScene(
  mode: GameMode,
  confirmLabel: string,
  onConfirm: () => void,
  onCancel: () => void
): Scene {
  const { name } = MODES.find(m => m.mode === mode)!;
  const level =
    LevelProgressionManager.getInstance().getCurrentLevelForMode(mode);
  return createConfirmScene(
    'Start over',
    [
      `You finished ${level - 1} ${name} level${level === 2 ? '' : 's'}.`,
      'Going back to level 1 cannot be undone.',
    ],
    confirmLabel,
    onConfirm,
    onCancel
  );
}

/** The settings page and everything behind it */
export class SettingsMenus {
  constructor(
    private readonly show: (scene: Scene) => void,
    private readonly onClose: () => void
  ) {}

  open(): void {
    const items = createSettingsItems();
    if (AuthStateManager.isAuthenticated) {
      items.push({
        type: 'button',
        label: 'Profile',
        action: () => this.openProfile(),
      });
    }
    this.show(new MainMenuScene(items, () => this.onClose(), 'Settings'));
  }

  private openProfile(message?: string): void {
    const progression = LevelProgressionManager.getInstance();
    const items: MenuItem[] = [];

    if (message) {
      items.push({ type: 'text', text: message });
    }
    items.push({
      type: 'text',
      text: shorten(AuthStateManager.userEmail ?? ''),
    });

    for (const { mode, name, levels } of MODES) {
      const done = progression.getCurrentLevelForMode(mode) - 1;
      items.push({ type: 'text', text: `${name}: ${done} of ${levels} done` });
    }
    for (const { mode, name } of MODES) {
      if (progression.hasSavedProgressForMode(mode)) {
        items.push({
          type: 'button',
          label: `Reset ${name}`,
          variant: 'secondary',
          action: () =>
            this.show(
              createResetScene(
                mode,
                `Reset ${name}`,
                () => this.reset(mode, name),
                () => this.openProfile()
              )
            ),
        });
      }
    }
    items.push({
      type: 'button',
      label: 'Log out',
      action: () => this.logOut(),
    });

    this.show(new MainMenuScene(items, () => this.open(), 'Profile'));
  }

  private async reset(mode: GameMode, name: string): Promise<void> {
    const progression = LevelProgressionManager.getInstance();
    const success = await progression.resetProgressForMode(mode);
    this.openProfile(
      success
        ? `${name} starts at level 1 again.`
        : 'Could not reset. Please try again'
    );
  }

  private async logOut(): Promise<void> {
    const { success } = await AuthStateManager.logout();
    if (success) {
      this.onClose();
    } else {
      this.openProfile('Could not log out. Please try again');
    }
  }
}
