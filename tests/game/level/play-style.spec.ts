import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Scene } from '@engine/core';
import { CharacterSelectionManager } from '@game';
import { Tag } from '@game/entities';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene, GameMenus, LEVELS } from '@game/scenes';
import { AuthStateManager, SettingsService } from '@game/services';
import { DeviceSettings } from '@game/settings';
import { LevelBuilder } from '@src/game/scenes/level/LevelBuilder';
import type { LevelData } from '@src/game/scenes/level/LevelData';
import { createPlace } from '@src/game/scenes/level/places';
import { WinConditionChecker } from '@src/game/scenes/level/WinConditionChecker';
import { APPWRITE_CONFIG } from '@src/game/services/appwrite/AppwriteConfig';
import { Autopilot } from '@tests/helpers/autopilot';
import { server } from '@tests/helpers/fakeAppwrite';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { nameOf } from '@tests/helpers/gui';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const PLAYER = { email: 'player@example.test', password: 'password' };
const STYLES = ['story', 'minimal'] as const;
const MODES: GameMode[] = ['html', 'css'];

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
  seedRandom(7);
  server.reset();
  server.users.push({ $id: 'u1', name: '', ...PLAYER });
});
afterEach(async () => {
  GlobalContext.set('deviceInfo', { isMobile: false });
  await AuthStateManager.logout();
  localStorage.clear();
  forget();
});

/** A level that was opened from the main menu, like a player does it */
async function open(mode: GameMode, level: number) {
  const finish = (of: GameMode, count: number) => {
    for (let i = 1; i <= count; i += 1) {
      (server.collections[APPWRITE_CONFIG.collections.levelProgression] ??=
        []).push({
        $id: `${of}${i}`,
        mode: of,
        level: i,
        userEmail: PLAYER.email,
        isLatestRun: true,
      });
    }
  };
  if (mode === 'css') finish('html', LEVELS.htmlLevels.length);
  finish(mode, level - 1);
  await AuthStateManager.login(PLAYER.email, PLAYER.password);
  AuthStateManager['_isInitialized'] = false;

  const game = new Game().withoutDrawing();
  let scene: Scene | undefined;
  const menus = new GameMenus((next, hasPhysics) => {
    scene = game.load(next, hasPhysics);
    game.step(2);
  });
  await menus.start();
  menus['play'](mode, level, 'main');
  const buttons = () => [...game.root.querySelectorAll('button')];
  const names = () => buttons().map(nameOf);
  const press = (label: string) => {
    expect(names()).toContain(label);
    buttons()
      .find(b => nameOf(b) === label)!
      .click();
    game.step(2);
  };
  game.step(60);
  return {
    game,
    names,
    press,
    isPressed: (label: string) =>
      buttons()
        .find(b => nameOf(b) === label)!
        .getAttribute('aria-pressed') === 'true',
    get scene() {
      return scene as GameLevelScene;
    },
    get pilot() {
      return new Autopilot(game, scene as GameLevelScene);
    },
    get code() {
      const checker = (scene as GameLevelScene)['winChecker']!;
      return [checker.getCurrentHtml(), checker.getCurrentCss()];
    },
    openSettings() {
      game.tap('Escape');
      press('Settings');
    },
  };
}

/** Buttons get it a moment later */
const hasFocus = (label: string) =>
  vi.waitFor(() => expect(nameOf(document.activeElement!)).toBe(label));

describe('Story or minimal, chosen in a level', () => {
  it('changes the place at once, and the settings stay open', async () => {
    const level = await open('html', 25);
    const before = level.scene;
    const { code } = level;
    level.openSettings();
    expect(level.isPressed('Story')).toBe(true);
    level.press('Minimal');

    expect(DeviceSettings.getInstance().playStyle).toBe('minimal');
    expect(level.scene).not.toBe(before);
    expect(level.scene['place'].isCalm).toBe(true);
    expect(level.isPressed('Minimal')).toBe(true);
    await hasFocus('Minimal');
    expect(level.scene.paused).toBe(true);
    expect(level.code).toEqual(code);

    // And back, with the keyboard
    level.press('Story');
    expect(level.scene['place'].isCalm).toBeFalsy();
    await hasFocus('Story');
    level.game.tap('Escape');
    level.press('Continue - HTML level 25');
    expect(level.scene.paused).toBe(false);
    level.game.step(120);
    expect(level.code).toEqual(code);
    expect(level.pilot.won).toBe(false);
  });

  it('keeps what the player has done, and it can be won then', async () => {
    const level = await open('html', 1);
    const { tags } = LEVELS.htmlLevels[0].html;
    const { pilot, scene } = level;
    const [first] = Query.childrenByType(Tag, scene).filter(
      ({ text }) => text === tags[tags.length - 1]
    );
    pilot.carry(first, 0, pilot.player.position.x);
    const { code } = level;
    level.openSettings();
    level.press('Minimal');
    level.game.tap('Escape');
    level.game.tap('Escape');
    level.game.step(60);
    expect(level.code).toEqual(code);
    if (!level.pilot.won) level.pilot.solveInLines(tags, 'html');
    expect(level.pilot.won).toBe(true);
  }, 60_000);

  it('counts a tag in the hands of the character as let go', async () => {
    const level = await open('html', 5);
    const { pilot, game } = level;
    const [tag] = Query.childrenByType(Tag, level.scene);
    pilot.carry(tag, 1, pilot.player.position.x);
    game.tap(' ');
    expect(pilot.grabbed).toBeDefined();
    const { code } = level;
    level.openSettings();
    level.press('Minimal');
    expect(level.pilot.grabbed).toBeUndefined();
    expect(level.code).toEqual(code);
  }, 60_000);

  it('goes on with the same character, and the time', async () => {
    const level = await open('css', 12);
    const progression = LevelProgressionManager.getInstance();
    const start = progression['currentLevelStartTime'];
    expect(start).toBeDefined();
    level.game.tap('Shift');
    level.openSettings();
    level.press('Minimal');
    const { scene } = level;
    expect(scene['activePlayer']).toBe(scene['player2']);
    expect(progression['currentLevelStartTime']).toBe(start);
    level.game.tap('Escape');
    level.game.tap('Escape');
    expect(scene['player2']!.enabled).toBe(true);
    expect(scene['player1']!.enabled).toBe(false);
  });

  it('does nothing when it is chosen already', async () => {
    const level = await open('html', 3);
    const before = level.scene;
    level.openSettings();
    level.press('Story');
    expect(level.scene).toBe(before);
    expect(level.isPressed('Story')).toBe(true);
  });

  it('still leads to the next level and out of it', async () => {
    const level = await open('html', 3);
    level.openSettings();
    level.press('Minimal');
    vi.spyOn(level.scene['winChecker']!, 'isCorrect').mockReturnValue(true);
    level.game.tap('Escape');
    level.game.tap('Escape');
    level.game.step(5);
    level.press('Next level');
    expect(level.scene['currentLevel'].id).toBe(4);
    level.game.tap('Escape');
    level.press('Exit');
    await vi.waitFor(() => expect(level.names()).toContain('Log out'));
  });
});

describe('Tags in another place', () => {
  it.each([
    ['computer', false],
    ['phone', true],
  ])(
    'are read in the same order, in all levels (%s)',
    (_, isMobile) => {
      GlobalContext.set('deviceInfo', { isMobile });
      for (const mode of MODES) {
        for (const level of LEVELS[`${mode}Levels`] as LevelData[]) {
          const build = (
            style: (typeof STYLES)[number],
            rows?: ConstructorParameters<typeof LevelBuilder>[4]
          ) => {
            const scene = new Scene();
            const place = createPlace(mode, level.id, style);
            new LevelBuilder(scene, level, mode, place, rows).build();
            const checker = new WinConditionChecker(scene, level, mode);
            return {
              code: [checker.getCurrentHtml(), checker.getCurrentCss()],
              rows: {
                html: checker.getRows('html'),
                css: checker.getRows('css'),
              },
            };
          };
          for (const [from, to] of [STYLES, [...STYLES].reverse()] as const) {
            for (let seed = 1; seed <= 4; seed += 1) {
              seedRandom(level.id * 100 + seed);
              const start = build(from);
              const name = `${mode} ${level.id} to ${to}`;
              const moved = build(to, start.rows);
              expect(moved.code, name).toEqual(start.code);
              // And as often as one likes
              expect(build(from, moved.rows).code, name).toEqual(start.code);
            }
            // Nearly solved, all in one line after the other
            const solved = {
              html: [level.html.tags],
              css: [level.css?.tags ?? []],
            };
            expect(build(to, solved).code).toEqual([
              level.html.tags.join(' '),
              level.css?.tags.join(' ') ?? '',
            ]);
          }
        }
      }
    },
    60_000
  );
});
