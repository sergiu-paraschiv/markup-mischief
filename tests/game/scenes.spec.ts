import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Scene } from '@engine/core';
import { AnimatedSprite } from '@engine/elements';
import { FormLayout, Text } from '@game/entities';
import { AuthStateManager } from '@game/services';
import {
  LoadingScene,
  LoginScene,
  MenuItem,
  MenuScene,
  RegisterScene,
} from '@game/scenes';
import { AppwriteException, server } from '@tests/helpers/fakeAppwrite';
import { Game } from '@tests/helpers/game';
import {
  CHARS,
  DYNAMIC,
  LOADING,
  loadGameAssets,
} from '@tests/helpers/gameAssets';
import { getGlyph } from '@src/gui/text/pixelFont';
import { expectGolden } from '@tests/helpers/golden';

const EMAIL = 'player@example.test';

beforeEach(async () => {
  await loadGameAssets();
  server.reset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  server.failWith = undefined;
  return AuthStateManager.logout();
});

const buttons = (game: Game) => [...game.root.querySelectorAll('button')];

describe('MenuScene', () => {
  const ITEMS = (action = () => undefined as void): MenuItem[] => [
    { type: 'text', text: 'All Levels Complete!' },
    { type: 'button', label: 'New Game', action, autofocus: true },
    { type: 'button', label: 'Other', variant: 'secondary' },
  ];

  it('runs the action of the clicked button, and goes back', () => {
    const [action, back] = [vi.fn(), vi.fn()];
    const game = new Game();
    game.load(new MenuScene(ITEMS(action), { title: 'Menu', onBack: back }));
    game.step();
    expect(buttons(game)).toHaveLength(3);
    buttons(game).forEach(b => b.click());
    expect(action).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledTimes(1);
    game.tap('Escape');
    expect(back).toHaveBeenCalledTimes(2);
  });

  it('focuses its main button once loaded', () => {
    const game = new Game();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    game.load(new MenuScene(ITEMS()));
    game.step();
    vi.advanceTimersByTime(100);
    expect(buttons(game)).toContain(document.activeElement);
  });

  it('focuses nothing without a main button', () => {
    const game = new Game();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    game.load(new MenuScene([{ type: 'button', label: 'A' }]));
    game.step();
    vi.advanceTimersByTime(100);
    expect(document.activeElement).toBe(document.body);
  });

  it('is centred and drawn as designed', async () => {
    const game = new Game();
    game.load(new MenuScene(ITEMS()));
    game.step();
    await expectGolden(game.canvas, 'game/menu-main');
  });
});

describe('LoadingScene', () => {
  it('shows an animation and the progress while loading the real assets', async () => {
    const game = new Game();
    const scene = game.load(new LoadingScene(LOADING));
    await scene.run();
    const text = scene['progressText'] as Text;
    const seen: string[] = [];
    const setText = text.setText.bind(text);
    vi.spyOn(text, 'setText').mockImplementation(value => {
      seen.push(value);
      setText(value);
    });
    const layout = scene['contentLayout']!;
    expect(layout.children[0]).toBeInstanceOf(AnimatedSprite);

    GlobalContext.set('assets', undefined);
    await scene.loadAssets(DYNAMIC, CHARS);

    expect(seen.at(-1)).toBe('100%');
    const numbers = seen.map(s => parseInt(s, 10));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(GlobalContext.get('assets')['Pirate Ship']).toBeDefined();
    expect(text.ownPosition.x).toBeCloseTo((layout.width - text.width) / 2);
  });

  it('can report progress before it is set up', () => {
    const scene = new LoadingScene(LOADING);
    expect(() => scene['updateProgress'](50)).not.toThrow();
  });
});

describe('Login and registration', () => {
  function open(kind: 'login' | 'register') {
    const callbacks = { onSuccess: vi.fn(), onOther: vi.fn() };
    const scene =
      kind === 'login'
        ? new LoginScene({
            onLoginSuccess: callbacks.onSuccess,
            onRegisterRequest: callbacks.onOther,
          })
        : new RegisterScene({
            onRegisterSuccess: callbacks.onSuccess,
            onLoginRequest: callbacks.onOther,
          });
    const game = new Game();
    game.load(scene as Scene);
    game.step();
    const form = (scene as unknown as { formLayout: FormLayout }).formLayout;
    const isLoading = () =>
      (scene as unknown as { isLoading: boolean }).isLoading;
    const showError = vi.spyOn(form, 'showError');
    const submit = async (values: Record<string, string>) => {
      Object.entries(values).forEach(([k, v]) => form.setInputValue(k, v));
      const event = new SubmitEvent('submit', { cancelable: true });
      form.attachedDOM!.dispatchEvent(event);
      await vi.waitFor(() => expect(isLoading()).toBe(false));
      return showError.mock.lastCall?.[0];
    };
    return { isLoading, game, scene, form, submit, ...callbacks };
  }

  it('logs in, empties the form and moves on', async () => {
    server.users.push({
      $id: 'u',
      name: '',
      email: EMAIL,
      password: 'password',
    });
    const { submit, onSuccess, form } = open('login');
    expect(
      await submit({ email: ` ${EMAIL} `, password: 'password' })
    ).toBeUndefined();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(AuthStateManager.isAuthenticated).toBe(true);
    expect([
      form.getInputValue('email'),
      form.getInputValue('password'),
    ]).toEqual(['', '']);
  });

  const LOGIN_ERRORS: [Record<string, string>, string][] = [
    [{ email: '', password: '' }, 'Enter email and password'],
    [{ email: 'a@b.c', password: '' }, 'Enter email and password'],
    [{ email: 'a@b', password: 'x' }, 'Invalid email address'],
    [{ email: 'a@b.c', password: 'wrong' }, 'Invalid email or password'],
  ];
  for (const [values, message] of LOGIN_ERRORS) {
    it(`login with ${JSON.stringify(values)}: ${message}`, async () => {
      const { submit, onSuccess } = open('login');
      expect(await submit(values)).toBe(message);
      expect(onSuccess).not.toHaveBeenCalled();
    });
  }

  it('registers and is logged in at once', async () => {
    const { submit, onSuccess } = open('register');
    await submit({
      email: EMAIL,
      password: 'password',
      confirmPassword: 'password',
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(AuthStateManager.userEmail).toBe(EMAIL);
  });

  const REGISTER_ERRORS: [Record<string, string>, string][] = [
    [
      { email: 'a@b.c', password: 'password', confirmPassword: '' },
      'All fields are required',
    ],
    [
      { email: 'a', password: 'password', confirmPassword: 'password' },
      'Invalid email address',
    ],
    [
      { email: 'a@b.c', password: 'short', confirmPassword: 'short' },
      'Password must be at least 8 characters',
    ],
    [
      { email: 'a@b.c', password: 'password', confirmPassword: 'Password' },
      'Passwords do not match',
    ],
    [
      { email: EMAIL, password: 'password', confirmPassword: 'password' },
      'An account with this email already exists',
    ],
  ];
  for (const [values, message] of REGISTER_ERRORS) {
    it(`register with ${JSON.stringify(values)}: ${message}`, async () => {
      server.users.push({ $id: 'u', name: '', email: EMAIL, password: 'x' });
      const { submit, onSuccess } = open('register');
      expect(await submit(values)).toBe(message);
      expect(onSuccess).not.toHaveBeenCalled();
    });
  }

  for (const kind of ['login', 'register'] as const) {
    it(`${kind} ignores a second submit while waiting, with buttons off`, async () => {
      const { isLoading, form, onSuccess } = open(kind);
      server.users.push({
        $id: 'u',
        name: '',
        email: EMAIL,
        password: 'password',
      });
      const values = {
        email: kind === 'login' ? EMAIL : 'new@example.test',
        password: 'password',
        confirmPassword: 'password',
      };
      Object.entries(values).forEach(([k, v]) => {
        if (form['inputElements'].has(k)) form.setInputValue(k, v);
      });
      const submit = () =>
        form.attachedDOM!.dispatchEvent(
          new SubmitEvent('submit', { cancelable: true })
        );
      submit();
      expect(form['mainButton'].isDisabled).toBe(true);
      submit();
      await vi.waitFor(() => expect(isLoading()).toBe(false));
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(form['mainButton'].isDisabled).toBe(false);
    });

    it(`${kind} survives an unexpected error`, async () => {
      const { submit } = open(kind);
      vi.spyOn(AuthStateManager, kind).mockRejectedValue(new Error('boom'));
      const values = { email: EMAIL, password: 'password' };
      expect(
        await submit(
          kind === 'login' ? values : { ...values, confirmPassword: 'password' }
        )
      ).toBe('Unexpected error occurred');
    });

    it(`${kind} explains a refusal without a reason`, async () => {
      const { submit } = open(kind);
      vi.spyOn(AuthStateManager, kind).mockResolvedValue({ success: false });
      const values = { email: EMAIL, password: 'password' };
      expect(
        await submit(
          kind === 'login' ? values : { ...values, confirmPassword: 'password' }
        )
      ).toBe(kind === 'login' ? 'Login failed' : 'Registration failed');
    });

    it(`${kind} links to the other form`, () => {
      const { game, onOther } = open(kind);
      buttons(game)
        .filter(b => !b.closest('form'))
        .forEach(b => b.click());
      expect(onOther).toHaveBeenCalledTimes(1);
    });

    it(`${kind} does not open the keyboard of a phone`, () => {
      GlobalContext.set('deviceInfo', { isMobile: true });
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      open(kind);
      vi.advanceTimersByTime(100);
      expect(document.activeElement).toBe(document.body);
    });

    it(`${kind} shows long errors without leaving the screen`, () => {
      for (const isUpright of [false, true]) {
        GlobalContext.set('deviceInfo', { isMobile: true });
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(
          isUpright ? 390 : 844
        );
        vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(
          isUpright ? 664 : 390
        );
        const { form, scene } = open(kind);
        const before = (scene as LoginScene).focus;
        form.showError('Password must be at least 8 characters');
        const { x, y } = form.position;
        expect(x).toBeGreaterThanOrEqual(before.x);
        expect(x + form.width).toBeLessThanOrEqual(before.x + before.width);
        if (!isUpright) {
          expect(y).toBeGreaterThanOrEqual(before.y);
          expect(y + form.height).toBeLessThanOrEqual(before.y + before.height);
        }
        form.hideError();
        expect((scene as LoginScene).focus).toEqual(before);
      }
    });

    it(`${kind} focuses the email field`, () => {
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      open(kind);
      vi.advanceTimersByTime(100);
      expect((document.activeElement as HTMLInputElement).name).toBe('email');
    });
  }

  it('has a letter for every character in its messages', () => {
    for (const char of `.,?!'`) {
      expect(getGlyph(char), char).not.toBe(getGlyph('unknown'));
    }
  });

  it('shows the server being too busy', async () => {
    server.failWith = () => new AppwriteException('x', 429);
    const { submit } = open('login');
    expect(await submit({ email: EMAIL, password: 'password' })).toBe(
      'Too many requests. Please try again later'
    );
  });
});
