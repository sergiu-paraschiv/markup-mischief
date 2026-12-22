import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query } from '@engine/core';
import { AnimatedSprite } from '@engine/elements';
import { CharacterSelectionManager } from '@game';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene, GameMenus, MenuScene } from '@game/scenes';
import { AuthStateManager, SettingsService } from '@game/services';
import { DeviceSettings } from '@game/settings';
import { ProgressBar, StepTrail, Text } from '@gui';
import { APPWRITE_CONFIG } from '@src/game/services/appwrite/AppwriteConfig';
import { server } from '@tests/helpers/fakeAppwrite';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const PLAYER = { email: 'player@example.test', password: 'password' };
const STORED_SETTINGS = 'markup-mischief:settings';
const progression = () => LevelProgressionManager.getInstance();

const forget = () => {
  DeviceSettings['instance'] = undefined;
  CharacterSelectionManager['instance'] = undefined as never;
  LevelProgressionManager['instance'] = undefined as never;
  SettingsService.clearCache();
  AuthStateManager['_isInitialized'] = false;
};

beforeEach(async () => {
  localStorage.clear();
  forget();
  await loadGameAssets();
  // About the menus themselves. The island behind them has its own tests.
  DeviceSettings.getInstance().isSceneryTooSlow = true;
  server.reset();
  server.users.push({ $id: 'u1', name: '', ...PLAYER });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.useRealTimers();
  server.failWith = undefined;
  await AuthStateManager.logout();
  localStorage.clear();
  forget();
});

const store = (settings: Record<string, string>) => {
  server.collections[APPWRITE_CONFIG.collections.settings] = Object.entries(
    settings
  ).map(([name, value]) => ({ $id: name, name, value }));
};

/** Levels that are in the database already */
const finish = (mode: GameMode, level: number) => {
  (server.collections[APPWRITE_CONFIG.collections.levelProgression] ??=
    []).push({
    $id: `${mode}${level}`,
    mode,
    level,
    userEmail: PLAYER.email,
    isLatestRun: true,
  });
};
const offline = (...methods: string[]) => {
  server.failWith = method =>
    methods.length === 0 || methods.includes(method)
      ? new Error('offline')
      : undefined;
};

/** The game, used by what is written on its buttons */
function createMenus() {
  const game = new Game();
  let scene: unknown;
  let count = 0;
  const menus = new GameMenus(next => {
    scene = game.load(next as MenuScene);
    count += 1;
    game.step(2);
  });
  const buttons = () => [...game.root.querySelectorAll('button')];
  const names = () => buttons().map(nameOf);
  const find = (label: string) => buttons().find(b => nameOf(b) === label);
  const press = (label: string) => {
    expect(names()).toContain(label);
    find(label)!.click();
    game.step(2);
  };
  return {
    game,
    menus,
    names,
    find,
    press,
    texts: () =>
      Query.childrenByType(Text, scene as MenuScene).map(t => t['_text']),
    sees: (label: string) =>
      vi.waitFor(() => {
        game.step();
        expect([...names(), ...texts()]).toContain(label);
      }),
    get scene() {
      return scene as MenuScene;
    },
    /** How many scenes there were so far */
    get count() {
      return count;
    },
  };
  function texts() {
    return Query.childrenByType(Text, scene as MenuScene).map(t => t['_text']);
  }
}

async function start() {
  const page = createMenus();
  await page.menus.start();
  return page;
}

async function startLoggedIn() {
  await AuthStateManager.login(PLAYER.email, PLAYER.password);
  AuthStateManager['_isInitialized'] = false;
  return start();
}

const input = (game: Game, name: string) =>
  game.root.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;

/** Wins the level that is open, with everything that follows */
function win(page: ReturnType<typeof createMenus>) {
  const level = page.scene as unknown as GameLevelScene;
  vi.spyOn(level['winChecker']!, 'isCorrect').mockReturnValue(true);
  page.game.step(2);
}
const levelOf = (page: ReturnType<typeof createMenus>) =>
  (page.scene as unknown as GameLevelScene)['currentLevel'].id;

describe('Before logging in', () => {
  it('starts with the login, and goes on to the main menu', async () => {
    const page = await start();
    expect(page.names()).toEqual(['Login', 'Register', 'Settings']);
    input(page.game, 'email').value = PLAYER.email;
    input(page.game, 'password').value = PLAYER.password;
    page.press('Login');
    await page.sees('Start HTML');
    expect(page.names()).toEqual([
      'Start HTML',
      'Start CSS',
      'Map',
      'Settings',
      'Profile',
      'Log out',
    ]);
  });

  it('keeps the email on the way to the registration and back', async () => {
    const page = await start();
    input(page.game, 'email').value = 'me@example.test';
    page.press('Register');
    await page.sees('Login');
    expect(input(page.game, 'email').value).toBe('me@example.test');
    input(page.game, 'email').value = 'you@example.test';
    page.game.tap('Escape');
    await page.sees('Settings');
    expect(input(page.game, 'email').value).toBe('you@example.test');
  });

  it('has settings, which lead back to the login', async () => {
    const page = await start();
    input(page.game, 'email').value = 'me@example.test';
    page.press('Settings');
    expect(page.names()).toContain('Crisp');
    page.press('Back');
    await page.sees('Register');
    expect(input(page.game, 'email').value).toBe('me@example.test');
  });

  it('registers a new player', async () => {
    const page = await start();
    page.press('Register');
    const form = page.game.root.querySelector('form')!;
    form.querySelectorAll('input').forEach(element => {
      element.value =
        element.name === 'email' ? 'new@example.test' : 'password';
    });
    page.press('Register');
    await page.sees('Start HTML');
    expect(AuthStateManager.userEmail).toBe('new@example.test');
  });

  it('has no registration while it is closed', async () => {
    vi.spyOn(SettingsService, 'isRegistrationEnabled').mockResolvedValue(false);
    const page = await start();
    expect(page.names()).toEqual(['Login', 'Settings']);
  });
});

describe('Main menu', () => {
  it('goes on with the level that is next, in one click', async () => {
    finish('html', 22);
    finish('css', 4);
    const page = await startLoggedIn();
    expect(page.names()).toEqual([
      'Continue - HTML level 23',
      'CSS level 5',
      'Map',
      'Settings',
      'Profile',
      'Log out',
    ]);
    expect(page.texts()).toContain(PLAYER.email);
    await expectGolden(page.game.canvas, 'game/menu-start');
    page.press('Continue - HTML level 23');
    expect(page.scene).toBeInstanceOf(GameLevelScene);
    expect((page.scene as unknown as GameLevelScene)['currentLevel'].id).toBe(
      23
    );
  });

  it('starts with the mode that was played last, also after a reload', async () => {
    finish('html', 22);
    finish('css', 4);
    const page = await startLoggedIn();
    page.press('CSS level 5');
    page.game.tap('Escape');
    page.press('Exit');
    await page.sees('Continue - CSS level 5');
    expect(page.names()[1]).toBe('HTML level 23');
    forget();
    expect((await start()).names()[0]).toBe('Continue - CSS level 5');
  });

  it('leads from one level to the next, and from the last one to the map', async () => {
    finish('html', 48);
    const page = await startLoggedIn();
    page.press('Continue - HTML level 49');
    win(page);
    expect(page.texts()).toContain('HTML 49 DONE');
    expect(page.texts()).toContain('1 more level to the Golden Skull');
    page.press('Next level');
    expect((page.scene as unknown as GameLevelScene)['currentLevel'].id).toBe(
      50
    );
    win(page);
    expect(page.texts()).toContain('You found the Golden Skull!');
    expect(page.names()).not.toContain('Next level');
    await vi.waitFor(() => expect(progression().getCurrentLevel()).toBe(51));
    page.press('Show the map');
    await page.sees('HTML 50/50');
    expect(page.names()).toContain('Level 50, finished');
  });

  it('has no button for a mode that is finished', async () => {
    finish('html', 50);
    finish('css', 4);
    const page = await startLoggedIn();
    expect(page.names()[0]).toBe('Continue - CSS level 5');
    expect(page.names()[1]).toBe('Map');
  });

  it('celebrates when everything is finished', async () => {
    finish('html', 50);
    finish('css', 50);
    const page = await startLoggedIn();
    expect(page.texts()).toContain('All 100 levels finished!');
    expect(page.names()).toEqual(['Map', 'Settings', 'Profile', 'Log out']);
  });

  it('shortens very long email addresses', async () => {
    server.users[0].email = `${'long'.repeat(20)}@example.test`;
    await AuthStateManager.login(server.users[0].email, PLAYER.password);
    const page = await start();
    const shown = page.texts().find(text => text.startsWith('long'))!;
    expect(shown).toHaveLength(40);
    expect(shown.endsWith('...')).toBe(true);
    expect(page.scene.focus.width).toBeLessThan(768);
  });

  it('can be used with the arrow keys', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const page = await startLoggedIn();
    vi.advanceTimersByTime(100);
    const focused = () => nameOf(document.activeElement!);
    expect(focused()).toBe('Start HTML');
    const press = (...keys: string[]) =>
      keys.map(key => {
        page.game.tap(`Arrow${key}`);
        return focused();
      });
    // To the second board and back, and down to the ribbon
    expect(press('Down', 'Right', 'Left')).toEqual([
      'Start CSS',
      'Settings',
      'Start CSS',
    ]);
    expect(press('Up', 'Right', 'Down', 'Down', 'Down')).toEqual([
      'Start HTML',
      'Map',
      'Settings',
      'Profile',
      'Log out',
    ]);

    // Nothing has the focus after a click next to the menu
    (document.activeElement as HTMLElement).blur();
    page.game.tap('ArrowDown');
    vi.advanceTimersByTime(100);
    expect(focused()).toBe('Start HTML');
  });
});

describe('Map', () => {
  const openMap = async (html: number, css = 0) => {
    if (html > 0) finish('html', html);
    if (css > 0) finish('css', css);
    const page = await startLoggedIn();
    page.press('Map');
    await page.sees(`HTML ${html}/50`);
    return page;
  };
  const levels = (page: Awaited<ReturnType<typeof openMap>>) =>
    page.names().filter(name => name.startsWith('Level'));
  /** The one at the next level turns */
  const coins = (page: Awaited<ReturnType<typeof openMap>>) =>
    Query.childrenByType(AnimatedSprite, page.scene).length;

  it('has every finished level and the next one', async () => {
    const page = await openMap(22, 4);
    expect(levels(page)).toHaveLength(23);
    expect(levels(page)[21]).toBe('Level 22, finished');
    expect(levels(page)[22]).toBe('Level 23, next');
    expect(coins(page)).toBe(1);
    await expectGolden(page.game.canvas, 'game/menu-map');
    page.press('Level 23, next');
    expect(levelOf(page)).toBe(23);
  });

  it('has a tab for each mode, and remembers what was played', async () => {
    const page = await openMap(22, 4);
    page.press('CSS 4/50');
    await page.sees('Level 5, next');
    expect(levels(page)).toHaveLength(5);
    expect(page.find('CSS 4/50')!.getAttribute('aria-pressed')).toBe('true');
    // Only looking changes nothing
    page.press('Back');
    await page.sees('Continue - HTML level 23');
    page.press('Map');
    await page.sees('Level 23, next');
    page.press('CSS 4/50');
    await page.sees('Level 5, next');
    page.press('Level 5, next');
    page.game.tap('Escape');
    page.press('Exit');
    await page.sees('Level 5, next');
    page.game.tap('Escape');
    await page.sees('Continue - CSS level 5');
  });

  it('starts with the next level, but stays on a tab after choosing it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    finish('html', 22);
    const page = await startLoggedIn();
    const focused = async () => {
      page.game.step();
      await vi.advanceTimersByTimeAsync(100);
      return nameOf(document.activeElement!);
    };
    const settle = () => vi.advanceTimersByTimeAsync(20);
    page.press('Map');
    await settle();
    expect(await focused()).toBe('Level 23, next');
    page.press('CSS 0/50');
    await settle();
    expect(await focused()).toBe('CSS 0/50');
    page.game.tap('ArrowDown');
    expect(nameOf(document.activeElement!)).toBe('Level 1, next');
  });

  it('plays an old level again without changing the progress', async () => {
    const page = await openMap(22);
    page.press('Level 3, finished');
    win(page);
    expect(page.texts()).toContain('You finished this one before.');
    expect(progression().getCurrentLevelForMode('html')).toBe(23);
    page.press('Next level');
    expect(levelOf(page)).toBe(4);
    win(page);
    page.press('Map');
    await page.sees('Level 23, next');
    expect(
      server.collections[APPWRITE_CONFIG.collections.levelProgression]
    ).toHaveLength(1);
  });

  it('comes after every tenth level, with the treasure', async () => {
    const page = await openMap(28);
    page.press('Level 29, next');
    win(page);
    page.press('Next level');
    win(page);
    page.press('Show the map');
    await page.sees('Level 31, next');
    page.press('Back');
    await page.sees('Continue - HTML level 31');
  });

  it('has no treasure in minimal mode', async () => {
    store({ defaultMode: 'minimal' });
    const page = await openMap(22);
    expect(coins(page)).toBe(0);
    await expectGolden(page.game.canvas, 'game/menu-map-minimal');
    page.press('Level 23, next');
    expect(Query.childrenByType(StepTrail, page.scene)).toHaveLength(0);
  });

  it('shows everything when all is finished', async () => {
    finish('css', 50);
    const page = await openMap(50);
    expect(levels(page)).toHaveLength(50);
    expect(coins(page)).toBe(0);
    page.press('CSS 50/50');
    await vi.waitFor(() =>
      expect(page.find('CSS 50/50')!.getAttribute('aria-pressed')).toBe('true')
    );
    page.game.step(2);
    await expectGolden(page.game.canvas, 'game/menu-map-done');
  });

  it('only shows the progress while the levels are closed', async () => {
    vi.spyOn(SettingsService, 'isPlayEnabled').mockResolvedValue(false);
    const page = await openMap(22);
    expect(page.texts()).toContain('The levels are closed right now.');
    expect(levels(page)).toEqual([]);
    await expectGolden(page.game.canvas, 'game/menu-map-closed');
  });

  it('shows all numbers in the crisp font too', async () => {
    DeviceSettings.getInstance().font = 'crisp';
    const page = await openMap(22);
    page.game.step();
    const words = [...page.game.root.querySelectorAll('div')].map(
      element => element.textContent
    );
    for (let level = 1; level <= 50; level += 1) {
      expect(words).toContain(`${level}`);
    }
    // All as big as each other
    const sizes = [...page.game.root.querySelectorAll('div')]
      .filter(element => /^\d+$/.test(element.textContent!))
      .map(element => element.style.fontSize);
    expect(new Set(sizes)).toEqual(new Set(['9px']));
    // Locked ones cannot be used here either
    const locked = page.find('Level 24, locked')! as HTMLButtonElement;
    expect(locked.disabled).toBe(true);
  });

  it.each([
    { name: 'upright', width: 390, height: 664, golden: true },
    { name: 'sideways', width: 844, height: 390, golden: false },
  ])('has space for fingers on a phone held $name', async options => {
    GlobalContext.set('deviceInfo', { isMobile: true });
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(options.width);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(options.height);
    const page = await openMap(50, 50);
    const { focus } = page.scene;
    const { width, height } = options;
    const zoom = Math.min(width / focus.width, height / focus.height);
    // Such screens have three pixels per pixel, and all must be equally big
    const shown = Math.floor(zoom * 3) / 3;
    const [one, two, , , , six] = page
      .names()
      .filter(name => name.startsWith('Level'))
      .map(name => page.find(name)!.getBoundingClientRect());
    const apart = Math.min(
      two.left - one.left,
      options.golden ? six.top - one.top : 44
    );
    expect(apart * shown).toBeGreaterThanOrEqual(44);
    if (options.golden) {
      await expectGolden(page.game.canvas, 'game/menu-map-upright');
    }
  });
});

describe('Unusual situations', () => {
  it('says that the levels are closed, until they are open', async () => {
    const isOpen = vi
      .spyOn(SettingsService, 'isPlayEnabled')
      .mockResolvedValue(false);
    const page = await startLoggedIn();
    expect(page.texts()).toContain('The levels are closed right now.');
    expect(page.names()).toEqual([
      'Check again',
      'Map',
      'Settings',
      'Profile',
      'Log out',
    ]);
    isOpen.mockResolvedValue(true);
    page.press('Check again');
    await page.sees('Start HTML');
  });

  it('says that the server cannot be reached', async () => {
    const isOpen = vi
      .spyOn(SettingsService, 'isPlayEnabled')
      .mockResolvedValue(false);
    offline('databases.listDocuments');
    const page = await startLoggedIn();
    expect(page.texts()).toContain('Could not reach the server.');
    server.failWith = undefined;
    isOpen.mockResolvedValue(true);
    page.press('Try again');
    await page.sees('Settings');
  });

  it('goes on with what the computer remembers', async () => {
    finish('html', 22);
    await startLoggedIn();
    forget();
    offline('databases.listDocuments');
    const page = await start();
    expect(page.texts()).toEqual(
      expect.arrayContaining([
        'Could not load your progress.',
        'This is what this computer remembers:',
      ])
    );
    expect(page.names().slice(0, 3)).toEqual([
      'Try again',
      'Continue - HTML level 23',
      'Start CSS',
    ]);
    server.failWith = undefined;
    page.press('Try again');
    await vi.waitFor(() => expect(page.names()).not.toContain('Try again'));
  });

  it('says how many levels are not saved, and saves them later', async () => {
    const page = await startLoggedIn();
    offline('databases.createDocument');
    progression().setMode('html');
    await progression().advanceToNextLevel();
    page.press('Settings');
    page.press('Back');
    await page.sees('1 level is not saved yet. Will try again.');
    await progression().advanceToNextLevel();
    page.press('Settings');
    page.press('Back');
    await page.sees('2 levels are not saved yet. Will try again.');
    await expectGolden(page.game.canvas, 'game/menu-unsaved');

    server.failWith = undefined;
    page.press('Settings');
    page.press('Back');
    await vi.waitFor(() => expect(progression().unsavedCount).toBe(0));
    await vi.waitFor(() => {
      expect(page.names()).toContain('Continue - HTML level 3');
      expect(page.texts().join()).not.toContain('not saved');
    });
  });

  it('does not replace a page that was opened meanwhile', async () => {
    const page = await startLoggedIn();
    offline('databases.createDocument');
    await progression().advanceToNextLevel();
    server.failWith = undefined;
    page.press('Settings');
    page.press('Back');
    await page.sees('Profile');
    page.press('Settings'); // before it is known that everything is saved
    const { count } = page;
    await progression().saveAgain();
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(page.count).toBe(count);
    expect(page.names()).toContain('Crisp');
  });
});

describe('How the game starts', () => {
  const stored = () =>
    JSON.parse(localStorage.getItem(STORED_SETTINGS) ?? '{}');
  const style = () => DeviceSettings.getInstance().playStyle;

  it('is decided by the server', async () => {
    store({ defaultMode: 'minimal' });
    await start();
    expect(style()).toBe('minimal');
    forget();
    store({});
    await start();
    expect(style()).toBe('story');
  });

  it('is what it was the last time while the server is away', async () => {
    store({ defaultMode: 'Minimal ' });
    await start();
    forget();
    offline();
    await start();
    expect(style()).toBe('minimal');
  });

  it('can be changed by the player, until they log out', async () => {
    store({ defaultMode: 'minimal' });
    const page = await startLoggedIn();
    page.press('Settings');
    expect(page.find('Minimal')!.getAttribute('aria-pressed')).toBe('true');
    page.press('Story');
    forget();
    const again = await start();
    expect(style()).toBe('story');
    again.press('Log out');
    await again.sees('Register');
    expect(style()).toBe('minimal');
    expect(stored().playStyle).toBeUndefined();
  });
});

describe('Settings', () => {
  it('are drawn as designed, and Escape goes back', async () => {
    const page = await startLoggedIn();
    page.press('Settings');
    await expectGolden(page.game.canvas, 'game/menu-settings');
    page.game.tap('Escape');
    await page.sees('Start HTML');
  });

  it('show and change the character', async () => {
    const page = await startLoggedIn();
    page.press('Settings');
    const chosen = () =>
      ['Pink Star', 'Crabby', 'Fierce Tooth'].filter(
        name => page.find(name)!.getAttribute('aria-pressed') === 'true'
      );
    expect(chosen()).toEqual(['Pink Star']);
    expect(page.texts()).toContain('PINK STAR');
    page.press('Crabby');
    expect(chosen()).toEqual(['Crabby']);
    expect(page.texts()).toContain('CRABBY');
    forget();
    expect(
      CharacterSelectionManager.getInstance().getSelectedCharacterType()
    ).toBe('Crabby');
  });

  it('change the font of the whole page, without moving anything', async () => {
    const page = await startLoggedIn();
    page.press('Settings');
    const places = () =>
      Query.childrenByType(Text, page.scene).map(({ position, size }) => [
        position,
        size,
      ]);
    const crisp = () =>
      [...page.game.root.querySelectorAll('div')]
        // Without the invisible words for screen readers
        .filter(element => element.style.color !== 'transparent')
        .map(element => element.textContent)
        .filter(text => text !== '')
        .sort();
    const before = places();
    expect(crisp()).toEqual([]);
    page.press('Crisp');
    expect(crisp()).toEqual(
      [
        'SETTINGS',
        'PINK STAR',
        'FONT',
        'Pixel',
        'Crisp',
        'GAME',
        'Story',
        'Minimal',
      ].sort()
    );
    expect(places()).toEqual(before);
    page.press('Pixel');
    expect(crisp()).toEqual([]);
  });

  it('put the characters below each other on upright phones', async () => {
    GlobalContext.set('deviceInfo', { isMobile: true });
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(664);
    const page = await startLoggedIn();
    page.press('Settings');
    expect(page.scene.focus.width).toBeLessThan(190);
    await expectGolden(page.game.canvas, 'game/menu-settings-upright');
  });
});

describe('Profile', () => {
  const openProfile = async () => {
    const page = await startLoggedIn();
    page.press('Profile');
    return page;
  };
  const levels = () => [
    progression().getCurrentLevelForMode('html'),
    progression().getCurrentLevelForMode('css'),
  ];

  it('says who is logged in and how far they are', async () => {
    finish('html', 22);
    finish('css', 4);
    const page = await openProfile();
    expect(page.texts()).toEqual(
      expect.arrayContaining([PLAYER.email, '22 of 50', '4 of 50'])
    );
    expect(Query.childrenByType(ProgressBar, page.scene)).toHaveLength(2);
    await expectGolden(page.game.canvas, 'game/menu-profile');
    page.press('Back');
    await page.sees('Continue - HTML level 23');
  });

  it('only offers to reset what there is', async () => {
    finish('css', 2);
    const page = await openProfile();
    expect(page.names()).toEqual(['Reset CSS', 'Back', 'Log out']);
  });

  it('asks before resetting, and Enter is the safe answer', async () => {
    finish('html', 1);
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const page = await openProfile();
    page.press('Reset HTML');
    vi.advanceTimersByTime(100);
    vi.useRealTimers();
    expect(page.texts()).toEqual(
      expect.arrayContaining([
        'You finished 1 HTML level.',
        'Going back to level 1 cannot be undone.',
      ])
    );
    expect(document.activeElement).toBe(page.find('Cancel'));
    await expectGolden(page.game.canvas, 'game/menu-reset');
    page.press('Cancel');
    page.press('Reset HTML');
    page.game.tap('Escape');
    expect(page.texts()).toContain('1 of 50');
    expect(levels()).toEqual([2, 1]);
  });

  it('resets one mode and keeps the other, also after a reload', async () => {
    finish('html', 2);
    finish('css', 1);
    const page = await openProfile();
    page.press('Reset HTML');
    page.press('Reset HTML');
    await page.sees('HTML starts at level 1 again.');
    forget();
    await AuthStateManager.initialize();
    await progression().initialize();
    expect(levels()).toEqual([1, 2]);
  });

  it('keeps everything and says so when resetting fails', async () => {
    finish('html', 2);
    const page = await openProfile();
    page.press('Reset HTML');
    offline();
    page.press('Reset HTML');
    await page.sees('Could not reset. Please try again');
    expect(page.texts()).toContain('2 of 50');
  });
});

describe('Logging out', () => {
  it('works from the main menu and the profile', async () => {
    const page = await startLoggedIn();
    page.press('Log out');
    await page.sees('Register');
    expect(AuthStateManager.isAuthenticated).toBe(false);

    const again = await startLoggedIn();
    again.press('Profile');
    again.press('Log out');
    await again.sees('Register');
  });

  it('says when it did not work', async () => {
    const page = await startLoggedIn();
    offline('account.deleteSession');
    page.press('Log out');
    await page.sees('Could not log out. Please try again');
    expect(page.names()).toContain('Start HTML');
    page.press('Profile');
    page.press('Log out');
    await page.sees('Could not log out. Please try again');
    expect(page.names()).toContain('Back');
  });

  it('asks first when levels are not saved', async () => {
    const page = await startLoggedIn();
    offline('databases.createDocument');
    await progression().advanceToNextLevel();
    page.press('Log out');
    await page.sees('1 level is not saved yet.');
    expect(AuthStateManager.isAuthenticated).toBe(true);
    page.press('Cancel');
    await page.sees('Profile');
    page.press('Log out');
    await page.sees('Cancel');
    page.press('Log out');
    await page.sees('Register');
    expect(AuthStateManager.isAuthenticated).toBe(false);

    // The next player on this computer has nothing to do with it
    const other = { email: 'other@example.test', password: 'password' };
    server.users.push({ $id: 'u2', name: '', ...other });
    await AuthStateManager.login(other.email, other.password);
    const next = await start();
    expect(next.names()[0]).toBe('Start HTML');
    expect(next.texts().join()).not.toContain('not saved');
    await AuthStateManager.logout();

    // But the first one still has the level
    server.failWith = undefined;
    const again = await startLoggedIn();
    expect(again.names()[0]).toBe('Continue - HTML level 2');
    await vi.waitFor(() =>
      expect(
        server.collections[APPWRITE_CONFIG.collections.levelProgression]
      ).toMatchObject([{ level: 1, userEmail: PLAYER.email }])
    );
  });
});
