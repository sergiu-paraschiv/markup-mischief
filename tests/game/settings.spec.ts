import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Query, type Scene } from '@engine/core';
import { CharacterSelectionManager } from '@game';
import { Button, Text } from '@game/entities';
import { LevelProgressionManager } from '@game/progression';
import {
  createResetScene,
  type MainMenuScene,
  SettingsMenus,
} from '@game/scenes';
import { AuthStateManager } from '@game/services';
import { DeviceSettings } from '@game/settings';
import { server } from '@tests/helpers/fakeAppwrite';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';

const PLAYER = { email: 'player@example.test', password: 'password' };
const progression = () => LevelProgressionManager.getInstance();

const forget = () => {
  DeviceSettings['instance'] = undefined;
  CharacterSelectionManager['instance'] = undefined as never;
  LevelProgressionManager['instance'] = undefined as never;
};

beforeEach(async () => {
  localStorage.clear();
  forget();
  await loadGameAssets();
  server.reset();
  server.users.push({ $id: 'u1', name: '', ...PLAYER });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  server.failWith = undefined;
  await AuthStateManager.logout();
  localStorage.clear();
  forget();
});

const signIn = () => AuthStateManager.login(PLAYER.email, PLAYER.password);

/** The menus on screen, used by clicking on what they say */
function open() {
  const game = new Game();
  const onClose = vi.fn();
  let scene: Scene | undefined;
  const menus = new SettingsMenus(next => {
    scene = game.load(next);
    game.step(2);
  }, onClose);
  menus.open();

  const texts = () =>
    Query.childrenByType(Text, scene!).map(text => text['_text']);
  const find = (label: string) =>
    Query.childrenByType(Button, scene!).find(
      button => button['textComponent']['_text'] === label
    );
  const press = (label: string) => {
    find(label)!.getButtonElement().click();
    game.step(2);
  };
  /** The arrow has no text */
  const back = () => press('');
  return {
    game,
    onClose,
    texts,
    find,
    press,
    back,
    get scene() {
      return scene as MainMenuScene;
    },
  };
}

describe('DeviceSettings', () => {
  it('starts with the pixel font and remembers another choice', () => {
    expect(DeviceSettings.getInstance().font).toBe('pixel');
    DeviceSettings.getInstance().font = 'crisp';
    forget();
    expect(DeviceSettings.getInstance().font).toBe('crisp');
  });

  it.each(['{', 'null', '{"font":"wingdings"}', '7'])(
    'ignores damaged storage: %s',
    stored => {
      localStorage.setItem('markup-mischief:settings', stored);
      expect(DeviceSettings.getInstance().font).toBe('pixel');
    }
  );

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    DeviceSettings.getInstance().font = 'crisp';
    expect(DeviceSettings.getInstance().font).toBe('crisp');
  });
});

describe('Settings page', () => {
  it('shows and changes the character', async () => {
    const page = open();
    const chosen = () =>
      ['Pink Star', 'Crabby', 'Fierce Tooth'].filter(
        name =>
          page.find(name)!.getButtonElement().getAttribute('aria-pressed') ===
          'true'
      );
    expect(chosen()).toEqual(['Pink Star']);
    page.press('Crabby');
    expect(chosen()).toEqual(['Crabby']);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        page.find('Crabby')!.getButtonElement()
      )
    );
    forget();
    expect(
      CharacterSelectionManager.getInstance().getSelectedCharacterType()
    ).toBe('Crabby');
  });

  it('changes the font of the whole page, without moving anything', () => {
    const page = open();
    const places = () =>
      [
        ...Query.childrenByType(Button, page.scene),
        ...Query.childrenByType(Text, page.scene),
      ].map(({ position, size }) => [position, size]);
    const crispTexts = () =>
      [...page.game.root.querySelectorAll('div')]
        .map(element => element.textContent)
        .filter(text => text !== '');
    const before = places();
    expect(crispTexts()).toEqual([]);

    page.press('Crisp');
    expect(crispTexts().sort()).toEqual(
      [
        'Character',
        'Pink Star',
        'Crabby',
        'Fierce Tooth',
        'Font',
        'Pixel',
        'Crisp',
      ].sort()
    );
    expect(places()).toEqual(before);

    page.press('Pixel');
    expect(crispTexts()).toEqual([]);
    expect(DeviceSettings.getInstance().font).toBe('pixel');
  });

  it('has a profile only for players who are logged in', async () => {
    expect(open().find('Profile')).toBeUndefined();
    await signIn();
    expect(open().find('Profile')).toBeDefined();
  });

  it('closes with the arrow', () => {
    const page = open();
    page.back();
    expect(page.onClose).toHaveBeenCalledTimes(1);
  });

  it('is drawn as designed', async () => {
    await signIn();
    await expectGolden(open().game.canvas, 'game/menu-settings');
  });
});

describe('Profile page', () => {
  const openProfile = async (html = 0, css = 0) => {
    await signIn();
    await progression().initialize();
    for (const [mode, count] of [
      ['html', html],
      ['css', css],
    ] as const) {
      progression().setMode(mode);
      for (let i = 0; i < count; i += 1) {
        await progression().advanceToNextLevel();
      }
    }
    const page = open();
    page.press('Profile');
    return page;
  };
  const levels = () => [
    progression().getCurrentLevelForMode('html'),
    progression().getCurrentLevelForMode('css'),
  ];

  it('says who is logged in and how far they are', async () => {
    const page = await openProfile(3, 1);
    expect(page.texts()).toEqual(
      expect.arrayContaining([
        PLAYER.email,
        'HTML: 3 of 50 done',
        'CSS: 1 of 50 done',
      ])
    );
    await expectGolden(page.game.canvas, 'game/menu-profile');
    page.back();
    expect(page.find('Crisp')).toBeDefined();
  });

  it('shortens very long email addresses', async () => {
    server.users[0].email = `${'long'.repeat(20)}@example.test`;
    await AuthStateManager.login(server.users[0].email, PLAYER.password);
    const page = open();
    page.press('Profile');
    const shown = page.texts().find(text => text.startsWith('long'))!;
    expect(shown).toHaveLength(40);
    expect(shown.endsWith('...')).toBe(true);
    expect(page.scene.focus.width).toBeLessThan(768);
  });

  it('only offers to reset what there is', async () => {
    const page = await openProfile(0, 2);
    expect(page.find('Reset HTML')).toBeUndefined();
    expect(page.find('Reset CSS')).toBeDefined();
  });

  it('asks before resetting, and Enter is the safe answer', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const page = await openProfile(2, 1);
    page.press('Reset HTML');
    vi.advanceTimersByTime(100);
    vi.useRealTimers();
    expect(page.texts()).toEqual(
      expect.arrayContaining([
        'You finished 2 HTML levels.',
        'Going back to level 1 cannot be undone.',
      ])
    );
    expect(document.activeElement).toBe(
      page.find('Cancel')!.getButtonElement()
    );
    await expectGolden(page.game.canvas, 'game/menu-reset');
    page.press('Cancel');
    expect(page.texts()).toContain('HTML: 2 of 50 done');
    page.press('Reset HTML');
    page.back();
    expect(page.texts()).toContain('HTML: 2 of 50 done');
    expect(levels()).toEqual([3, 2]);
  });

  it('resets one mode and keeps the other, also after a reload', async () => {
    const page = await openProfile(2, 1);
    page.press('Reset HTML');
    page.press('Reset HTML');
    await vi.waitFor(() =>
      expect(page.texts()).toContain('HTML starts at level 1 again.')
    );
    expect(page.texts()).toContain('CSS: 1 of 50 done');
    forget();
    await progression().initialize();
    expect(levels()).toEqual([1, 2]);
  });

  it('keeps everything and says so when resetting fails', async () => {
    const page = await openProfile(2);
    page.press('Reset HTML');
    server.failWith = () => new Error('offline');
    page.press('Reset HTML');
    await vi.waitFor(() =>
      expect(page.texts()).toContain('Could not reset. Please try again')
    );
    expect(page.texts()).toContain('HTML: 2 of 50 done');
  });

  it('logs out, or says that it could not', async () => {
    const page = await openProfile();
    server.failWith = () => new Error('offline');
    page.press('Log out');
    await vi.waitFor(() =>
      expect(page.texts()).toContain('Could not log out. Please try again')
    );
    expect(page.onClose).not.toHaveBeenCalled();
    server.failWith = undefined;
    page.press('Log out');
    await vi.waitFor(() => expect(page.onClose).toHaveBeenCalledTimes(1));
    expect(AuthStateManager.isAuthenticated).toBe(false);
  });
});

describe('Starting over', () => {
  it('counts one level properly', async () => {
    await signIn();
    progression().setMode('css');
    await progression().advanceToNextLevel();
    const scene = createResetScene('css', 'New Game', vi.fn(), vi.fn());
    const texts = Query.childrenByType(Text, scene).map(t => t['_text']);
    expect(texts).toContain('You finished 1 CSS level.');
  });
});
