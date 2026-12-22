import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LevelProgressionManager } from '@game/progression';
import { LEVELS } from '@game/scenes';
import {
  AuthStateManager,
  DatabaseService,
  SettingsService,
} from '@game/services';
import {
  APPWRITE_CONFIG,
  getAppwriteClient,
} from '@src/game/services/appwrite/AppwriteConfig';
import { AuthService } from '@src/game/services/appwrite/AuthService';
import { AuthStateChangeEvent } from '@src/game/services/auth/AuthStateManager';
import { AppwriteException, server } from '@tests/helpers/fakeAppwrite';

const EMAIL = 'player@example.test';
const PASSWORD = 'password';
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  server.reset();
  localStorage.clear();
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  LevelProgressionManager['instance'] = undefined as never;
  SettingsService.clearCache();
  AuthStateManager['_isInitialized'] = false;
});
afterEach(async () => {
  server.failWith = undefined;
  await AuthStateManager.logout();
});

const signUp = () => AuthStateManager.register(EMAIL, PASSWORD, 'Player');
const failing = (error: Error, ...methods: string[]) => {
  server.failWith = method =>
    methods.length === 0 || methods.includes(method) ? error : undefined;
};

describe('Appwrite client', () => {
  it('is one shared client for the configured project', () => {
    const client = getAppwriteClient() as unknown as {
      endpoint: string;
      project: string;
    };
    expect(getAppwriteClient()).toBe(client);
    expect([client.endpoint, client.project]).toEqual([
      APPWRITE_CONFIG.endpoint,
      APPWRITE_CONFIG.projectId,
    ]);
  });
});

describe('Accounts', () => {
  it('registers, logs in, and logs out, announcing each change once', async () => {
    const seen: [boolean, string | undefined][] = [];
    const listener = (e: AuthStateChangeEvent) =>
      void seen.push([e.isAuthenticated, e.user?.email]);
    AuthStateManager.on(AuthStateChangeEvent, listener);

    expect(await signUp()).toEqual({ success: true });
    expect(AuthStateManager.isAuthenticated).toBe(true);
    expect(AuthStateManager.userEmail).toBe(EMAIL);
    await AuthStateManager.logout();
    expect([
      AuthStateManager.isAuthenticated,
      AuthStateManager.currentUser,
      AuthStateManager.userEmail,
    ]).toEqual([false, null, null]);
    expect(await AuthStateManager.login(EMAIL, PASSWORD)).toEqual({
      success: true,
    });
    await AuthStateManager.login(EMAIL, PASSWORD);

    expect(seen).toEqual([
      [true, EMAIL],
      [false, undefined],
      [true, EMAIL],
    ]);
    AuthStateManager.off(AuthStateChangeEvent, listener);
  });

  it('restores an existing session once at startup', async () => {
    await signUp();
    AuthStateManager['updateAuthState'](false, null);
    await AuthStateManager.initialize();
    expect([
      AuthStateManager.isAuthenticated,
      AuthStateManager.isInitialized,
    ]).toEqual([true, true]);
    const calls = server.calls.length;
    await AuthStateManager.initialize();
    expect(server.calls).toHaveLength(calls);
  });

  it('starts logged out without a session', async () => {
    await AuthStateManager.initialize();
    expect(AuthStateManager.isAuthenticated).toBe(false);
    expect(await AuthService.getCurrentUser()).toBeNull();
  });

  it('knows the current user', async () => {
    await signUp();
    expect(await AuthService.getCurrentUser()).toMatchObject({
      email: EMAIL,
      name: 'Player',
    });
  });

  const MESSAGES: [string, Error, string][] = [
    ['400', new AppwriteException('x', 400), 'Invalid email or password'],
    ['401', new AppwriteException('x', 401), 'Invalid email or password'],
    [
      '409',
      new AppwriteException('x', 409),
      'An account with this email already exists',
    ],
    [
      '429',
      new AppwriteException('x', 429),
      'Too many requests. Please try again later',
    ],
    ['500', new AppwriteException('Server on fire', 500), 'Server on fire'],
    [
      'no message',
      new AppwriteException('', 500),
      'An error occurred during authentication',
    ],
    ['a network error', new TypeError('Failed to fetch'), 'Failed to fetch'],
    [
      'something odd',
      'odd' as unknown as Error,
      'An unexpected error occurred',
    ],
  ];
  for (const [what, error, message] of MESSAGES) {
    it(`explains ${what} to the player`, async () => {
      failing(error);
      expect(await AuthStateManager.login(EMAIL, PASSWORD)).toEqual({
        success: false,
        error: message,
      });
      expect(await AuthStateManager.register(EMAIL, PASSWORD)).toEqual({
        success: false,
        error: message,
      });
    });
  }

  it('reports a failed logout', async () => {
    failing(new Error('offline'));
    expect(await AuthService.logout()).toEqual({
      success: false,
      error: 'offline',
    });
  });

  it('tells a new player to log in when only that part failed', async () => {
    failing(
      new AppwriteException('x', 429),
      'account.createEmailPasswordSession'
    );
    expect(await AuthStateManager.register(EMAIL, PASSWORD)).toEqual({
      success: false,
      error: 'Account created. Please log in',
    });
    server.failWith = undefined;
    expect(await AuthStateManager.login(EMAIL, PASSWORD)).toEqual({
      success: true,
    });
  });

  it('stays logged in when the session could not be ended', async () => {
    await signUp();
    failing(new Error('offline'), 'account.deleteSession');
    expect(await AuthStateManager.logout()).toEqual({
      success: false,
      error: 'offline',
    });
    expect(AuthStateManager.isAuthenticated).toBe(true);
  });

  it('logs out when the session had already ended', async () => {
    await signUp();
    server.loggedIn = undefined;
    expect(await AuthStateManager.logout()).toEqual({ success: true });
    expect(AuthStateManager.isAuthenticated).toBe(false);
  });
});

describe('Settings', () => {
  const store = (settings: Record<string, string | null>) =>
    (server.collections['settings'] = Object.entries(settings).map(
      ([name, value], i) => ({ $id: `s${i}`, name, value })
    ));

  it('loads everything once', async () => {
    store({ a: 'x', empty: null });
    expect(await SettingsService.getSetting('a')).toBe('x');
    expect(await SettingsService.getSetting('empty')).toBeNull();
    expect(await SettingsService.getSetting('missing')).toBeNull();
    await SettingsService.initialize();
    expect(server.calls).toEqual(['databases.listDocuments']);
  });

  it('reads yes/no settings however they are written', async () => {
    store({ a: 'true', b: ' YES ', c: '1', d: 'false', e: 'no' });
    const read = await Promise.all(
      ['a', 'b', 'c', 'd', 'e', 'f'].map(k =>
        SettingsService.getBooleanSetting(k)
      )
    );
    expect(read).toEqual([true, true, true, false, false, false]);
    expect(await SettingsService.getBooleanSetting('f', true)).toBe(true);
  });

  it('always allows playing and registering on localhost', async () => {
    store({ playEnabled: 'false', registrationEnabled: 'false' });
    expect(location.hostname).toBe('localhost');
    expect(await SettingsService.isPlayEnabled()).toBe(true);
    expect(await SettingsService.isRegistrationEnabled()).toBe(true);
    store({ playEnabled: 'true', registrationEnabled: 'true' });
    await SettingsService.refreshAll();
    expect(await SettingsService.isPlayEnabled()).toBe(true);
    expect(await SettingsService.isRegistrationEnabled()).toBe(true);
  });

  it('refreshes a single setting, also when it was deleted', async () => {
    store({ a: 'old' });
    await SettingsService.initialize();
    store({ a: 'new' });
    expect(await SettingsService.getSetting('a')).toBe('old');
    await SettingsService.refreshSetting('a');
    expect(await SettingsService.getSetting('a')).toBe('new');
    store({});
    await SettingsService.refreshSetting('a');
    expect(await SettingsService.getSetting('a')).toBeNull();
  });

  it('uses defaults while the server is down, and tries again later', async () => {
    failing(new Error('offline'));
    expect(await SettingsService.getSetting('a')).toBeNull();
    await SettingsService.refreshSetting('a');
    expect(errors).toHaveBeenCalledTimes(2);
    expect(SettingsService.isLoaded).toBe(false);
    server.failWith = undefined;
    store({ a: 'x' });
    expect(await SettingsService.getSetting('a')).toBe('x');
    expect(SettingsService.isLoaded).toBe(true);
  });
});

describe('Saved levels', () => {
  const record = (level: number, over = {}) =>
    DatabaseService.createLevelRecord({
      mode: 'html',
      level,
      startTime: '',
      finishTime: '',
      userEmail: EMAIL,
      isLatestRun: true,
      ...over,
    });

  it('finds the highest level of this player, mode and run', async () => {
    await record(1);
    await record(3);
    await record(2);
    await record(9, { mode: 'css' });
    await record(9, { userEmail: 'other@example.test' });
    await record(9, { isLatestRun: false });
    expect(await DatabaseService.getHighestLevelForMode(EMAIL, 'html')).toBe(3);
    expect(
      await DatabaseService.getHighestLevelForMode('new@example.test', 'html')
    ).toBe(0);
    expect(
      (await DatabaseService.getLevelRecordsForMode(EMAIL, 'html')).map(
        r => r['level' as never]
      )
    ).toEqual([1, 2, 3]);
    expect(await DatabaseService.hasCompletedLevel(EMAIL, 'html', 3)).toBe(
      true
    );
    expect(await DatabaseService.hasCompletedLevel(EMAIL, 'html', 4)).toBe(
      false
    );
  });

  it('survives read errors but reports write errors', async () => {
    failing(new Error('offline'));
    await expect(
      DatabaseService.getHighestLevelForMode(EMAIL, 'html')
    ).rejects.toThrow('offline'); // not "no progress"
    expect(await DatabaseService.getLevelRecordsForMode(EMAIL, 'html')).toEqual(
      []
    );
    expect(await DatabaseService.hasCompletedLevel(EMAIL, 'html', 1)).toBe(
      false
    );
    await expect(record(1)).rejects.toThrow('offline');
    await expect(
      DatabaseService.markAllRecordsAsOld(EMAIL, 'html')
    ).rejects.toThrow('offline');
  });
});

describe('LevelProgressionManager', () => {
  const manager = () => LevelProgressionManager.getInstance();
  const reload = async () => {
    LevelProgressionManager['instance'] = undefined as never;
    await manager().initialize();
  };

  it('starts at level 1 in both modes', () => {
    expect(manager()).toBe(manager());
    expect([
      manager().getMode(),
      manager().getCurrentLevel(),
      manager().hasSavedProgress(),
    ]).toEqual(['html', 1, false]);
    manager().setMode('css');
    expect([manager().getMode(), manager().getCurrentLevel()]).toEqual([
      'css',
      1,
    ]);
  });

  it('advances per mode, saves with times, and picks up after a reload', async () => {
    await signUp();
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-01-01T10:00:00Z'),
    });
    manager().startLevel();
    vi.setSystemTime(new Date('2026-01-01T10:01:30Z'));
    await manager().advanceToNextLevel();
    await manager().advanceToNextLevel(); // never started: no duration
    expect(server.collections['level_progression']).toMatchObject([
      {
        level: 1,
        mode: 'html',
        startTime: '2026-01-01T10:00:00.000Z',
        finishTime: '2026-01-01T10:01:30.000Z',
      },
      {
        level: 2,
        startTime: '2026-01-01T10:01:30.000Z',
        finishTime: '2026-01-01T10:01:30.000Z',
      },
    ]);
    await reload();
    expect(manager().getCurrentLevelForMode('html')).toBe(3);
    expect(manager().getCurrentLevelForMode('css')).toBe(1);
    expect(manager().hasSavedProgressForMode('html')).toBe(true);
    expect(manager().hasSavedProgressForMode('css')).toBe(false);
  });

  it('starts over in one mode and keeps the other', async () => {
    await signUp();
    for (const mode of ['html', 'css'] as const) {
      manager().setMode(mode);
      await manager().advanceToNextLevel();
    }
    await manager().resetProgress(); // css
    await reload();
    expect([
      manager().getCurrentLevelForMode('html'),
      manager().getCurrentLevelForMode('css'),
    ]).toEqual([2, 1]);
    await manager().resetProgressForMode('css');
    await manager().resetProgressForMode('html');
    await reload();
    expect(manager().getCurrentLevelForMode('html')).toBe(1);
  });

  it('does nothing while logged out', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await manager().initialize();
    await manager().advanceToNextLevel();
    await manager().resetProgress();
    await manager().resetProgressForMode('css');
    expect(warn).toHaveBeenCalledTimes(4);
    expect(server.calls).toEqual([]);
    expect(manager().getCurrentLevel()).toBe(1);
  });

  it('keeps its progress when saving or resetting fails', async () => {
    await signUp();
    await manager().advanceToNextLevel();
    failing(new Error('offline'));
    expect(await manager().resetProgress()).toBe(false);
    expect(await manager().resetProgressForMode('html')).toBe(false);
    expect(manager().getCurrentLevel()).toBe(2);
  });

  it('can jump to a level', () => {
    manager().setCurrentLevel(12);
    expect(manager().getCurrentLevel()).toBe(12);
    expect(() => manager().setCurrentLevel(0)).toThrow(
      'Level must be at least 1'
    );
  });

  it.each([30, 100, 130])('"New Game" forgets all of %i levels', async n => {
    await signUp();
    for (let level = 1; level <= n; level += 1) {
      await manager().advanceToNextLevel();
    }
    expect(
      await DatabaseService.getLevelRecordsForMode(EMAIL, 'html')
    ).toHaveLength(n);
    expect(await manager().resetProgress()).toBe(true);
    await reload();
    expect(manager().getCurrentLevel()).toBe(1);
  });

  it('saves the level that was played, and catches up after a failed save', async () => {
    const saved = () =>
      (server.collections['level_progression'] ?? []).map(r => r['level']);
    await signUp();
    failing(new Error('offline'));
    await manager().advanceToNextLevel(1);
    expect(manager().getCurrentLevel()).toBe(2);
    expect(saved()).toEqual([]);
    server.failWith = undefined;
    await manager().advanceToNextLevel(2);
    expect(saved()).toEqual([1, 2]);
  });

  it('catches up after closing the page while offline', async () => {
    await signUp();
    failing(new Error('offline'));
    await manager().advanceToNextLevel();
    await reload();
    expect(manager().getCurrentLevel()).toBe(2);
    server.failWith = undefined;
    await reload();
    expect(manager().getCurrentLevel()).toBe(2);
    expect(server.collections['level_progression']).toMatchObject([
      { level: 1, userEmail: EMAIL },
    ]);
    await reload();
    expect(server.collections['level_progression']).toHaveLength(1);
  });

  it('does not let one refused record hold up the others', async () => {
    await signUp();
    failing(new Error('refused'));
    await manager().advanceToNextLevel();
    let first = true;
    server.failWith = method => {
      const refuse = first && method === 'databases.createDocument';
      first &&= !refuse;
      return refuse ? new Error('refused') : undefined;
    };
    await manager().advanceToNextLevel();
    expect(server.collections['level_progression']).toMatchObject([
      { level: 2 },
    ]);
  });

  it('keeps the known level when progress cannot be loaded', async () => {
    await signUp();
    await manager().advanceToNextLevel();
    failing(new Error('offline'));
    await reload();
    expect(manager().getCurrentLevel()).toBe(2);
  });

  it('never shows the progress of another player', async () => {
    await signUp();
    await manager().advanceToNextLevel();
    await AuthStateManager.logout();
    await AuthStateManager.register('other@example.test', PASSWORD);
    failing(new Error('offline'));
    await manager().initialize();
    expect(manager().getCurrentLevel()).toBe(1);
  });

  it('works without browser storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await signUp();
    await manager().advanceToNextLevel();
    await reload();
    expect(manager().getCurrentLevel()).toBe(2);
  });

  describe('playing a finished level again', () => {
    const records = () => server.collections['level_progression'] ?? [];
    const levels = () => [
      manager().getCurrentLevelForMode('html'),
      manager().getCurrentLevelForMode('css'),
    ];
    const finish = async (mode: 'html' | 'css', count: number) => {
      manager().setMode(mode);
      for (let level = 1; level <= count; level += 1) {
        await manager().advanceToNextLevel(level);
      }
    };

    it('changes nothing, in either mode, here or on the server', async () => {
      await signUp();
      await finish('css', 2);
      await finish('html', 4);
      const saved = records().map(record => ({ ...record }));
      const stored = { ...localStorage };
      server.calls = [];

      for (const level of [1, 3, 4]) {
        manager().startLevel();
        await manager().advanceToNextLevel(level);
        expect(levels()).toEqual([5, 3]);
      }
      expect(records()).toEqual(saved);
      expect({ ...localStorage }).toEqual(stored);
      expect(server.calls).toEqual([]);

      await reload();
      expect(levels()).toEqual([5, 3]);
    });

    it('compares with the level of its own mode', async () => {
      await signUp();
      await finish('html', 4);
      await finish('css', 1);
      await manager().advanceToNextLevel(2); // css: the current level
      expect(levels()).toEqual([5, 3]);
      await manager().advanceToNextLevel(1); // css: an old one
      expect(levels()).toEqual([5, 3]);
      expect(records().map(r => [r['mode'], r['level']])).toEqual([
        ['html', 1],
        ['html', 2],
        ['html', 3],
        ['html', 4],
        ['css', 1],
        ['css', 2],
      ]);
    });

    it('adds no record while an older win is still unsaved', async () => {
      await signUp();
      await finish('html', 2);
      failing(new Error('offline'));
      await manager().advanceToNextLevel(3);
      const stored = { ...localStorage };

      await manager().advanceToNextLevel(1);
      expect(levels()).toEqual([4, 1]);
      expect({ ...localStorage }).toEqual(stored);
      await reload(); // still offline: only this browser knows about level 3
      expect(levels()).toEqual([4, 1]);

      server.failWith = undefined;
      await manager().advanceToNextLevel(1); // catches up with level 3 only
      expect(records().map(r => r['level'])).toEqual([1, 2, 3]);
      await reload();
      expect(levels()).toEqual([4, 1]);
      expect(records()).toHaveLength(3);
    });

    it('keeps a finished mode finished', async () => {
      const last = LEVELS.htmlLevels.length;
      await signUp();
      await finish('html', last);
      for (const level of [last, 1]) {
        await manager().advanceToNextLevel(level);
        expect(manager().getCurrentLevel()).toBe(last + 1);
      }
      expect(records()).toHaveLength(last);
      await reload();
      expect(manager().getCurrentLevel()).toBe(last + 1);
    });

    it('does not lend its start time to the next level', async () => {
      await signUp();
      await finish('html', 2);
      vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-01-01T10:00:00Z'),
      });
      manager().startLevel();
      vi.setSystemTime(new Date('2026-01-01T10:05:00Z'));
      await manager().advanceToNextLevel(1);
      vi.setSystemTime(new Date('2026-01-01T10:06:00Z'));
      await manager().advanceToNextLevel(3); // never started: no duration
      expect(records().at(-1)).toMatchObject({
        level: 3,
        startTime: '2026-01-01T10:06:00.000Z',
        finishTime: '2026-01-01T10:06:00.000Z',
      });
    });
  });
});
